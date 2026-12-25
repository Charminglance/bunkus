const { Invoice } = require('../models/Operations');
const { MonthlyBill } = require('../models/MonthlyBill');
const { LaundryRequest } = require('../models/Laundry');
const { finalizeLaundry } = require('./laundry');
const { serialize } = require('./serialize');

const withInvoice = (id, action) => serialize(`invoice:${id}`, action);
const pendingInvoice = {
  status: { $in: ['unpaid', 'overdue'] },
  $or: [{ paid_amount: 0 }, { paid_amount: null }],
  razorpay_order_id: { $in: [null, ''] },
};

async function ensureInvoice(bill, ledgerId, dueDate) {
  if (await Invoice.exists({ _id: bill.invoice_id, college_id: bill.college_id, student_id: bill.student_id })) return false;
  try {
    await Invoice.create({
      _id: bill.invoice_id, invoice_no: 'MB-' + bill._id, college_id: bill.college_id,
      student_id: bill.student_id, ledger_id: ledgerId, description: 'Hostel bill for ' + bill.month_label,
      amount: bill.total, laundry_amount: bill.laundry_amount, period: bill.month_label, due_date: dueDate,
    });
    return true;
  } catch (error) {
    if (error.code === 11000 &&
        await Invoice.exists({ _id: bill.invoice_id, college_id: bill.college_id, student_id: bill.student_id })) return false;
    throw error;
  }
}

async function saveMonthlyBill(data, ledgerId, dueDate) {
  const { college_id, student_id, month, year } = data;
  const filter = { college_id, student_id, month, year };
  await MonthlyBill.init();

  const requestFilter = { college_id, student_id, returned_period: { $lte: year + '-' + String(month).padStart(2, '0') } };
  for (let attempt = 0; attempt < 4; attempt++) {
    const existing = await MonthlyBill.findOne(filter).lean();
    if (existing) {
      return withInvoice(existing.invoice_id || existing._id, async () => {
        const bill = await MonthlyBill.findOne(filter);
        if (bill.paid) return { result: 'skipped', bill };
        if (!bill.invoice_id) {
          bill.invoice_id = bill._id;
          await bill.save();
        }
        const invoiceCreated = await ensureInvoice(bill, ledgerId, dueDate);
        if (bill.laundry_amount > 0) return { result: 'skipped', invoiceCreated, bill };
        const invoice = await Invoice.findOneAndUpdate({
          _id: bill.invoice_id, college_id, student_id, ...pendingInvoice,
        }, { amount: data.total, due_date: dueDate }, { new: true });
        if (!invoice) return { result: 'skipped', bill };
        bill.set(data);
        await bill.save();
        return { result: 'updated', invoiceCreated, bill };
      });
    }

    await finalizeLaundry(requestFilter);
    const ready = await LaundryRequest.find({
      ...requestFilter, finalized_at: { $ne: null }, charge_paise: { $gt: 0 },
    }).select('charge_paise').lean();
    const included = ready.length ? await MonthlyBill.find({
      college_id, student_id, laundry_request_ids: { $in: ready.map(job => job._id) },
    }).select('laundry_request_ids').lean() : [];
    const billed = new Set(included.flatMap(bill => bill.laundry_request_ids.map(String)));
    const jobs = ready.filter(job => !billed.has(String(job._id)));
    const laundryPaise = jobs.reduce((sum, job) => sum + job.charge_paise, 0);

    const bill = new MonthlyBill({
      ...data, laundry_amount: laundryPaise / 100,
      ...(jobs.length ? { laundry_request_ids: jobs.map(job => job._id) } : {}),
      total: laundryPaise ? (Math.round(data.total * 100) + laundryPaise) / 100 : data.total,
    });
    // Using the bill ID for its linked invoice makes an interrupted generation retryable.
    bill.invoice_id = bill._id;
    try {
      await bill.save();
    } catch (error) {
      // Another run may have issued either this bill or a bill containing one of its laundry jobs.
      if (error.code === 11000) continue;
      throw error;
    }

    const invoiceCreated = await ensureInvoice(bill, ledgerId, dueDate);
    return { result: 'created', invoiceCreated, bill };
  }
  throw new Error('Concurrent bill generation. Retry after the other run finishes.');
}

function readBillInvoice(bill) {
  const invoice = bill.invoice_id;
  if (!invoice?._id) return bill;
  const { _id, status, amount, paid_amount } = invoice;
  return {
    ...bill, invoice_id: _id, invoice_status: status, paid: status === 'paid', paid_amount,
    ...(amount === bill.total ? {} : { breakdown_total: bill.total, total: amount }),
  };
}

module.exports = { saveMonthlyBill, withInvoice, readBillInvoice };
