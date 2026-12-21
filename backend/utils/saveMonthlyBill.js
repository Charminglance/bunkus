const { Invoice } = require('../models/Operations');
const { MonthlyBill } = require('../models/MonthlyBill');
const { LaundryRequest } = require('../models/Laundry');
const { finalizeLaundry } = require('./laundry');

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
      if (String(existing.invoice_id) === String(existing._id)) {
        const invoiceCreated = await ensureInvoice(existing, ledgerId, dueDate);
        if (invoiceCreated || existing.laundry_amount > 0) {
          return { result: 'skipped', invoiceCreated, bill: existing };
        }
      }

      // Unpaid bills without laundry retain their existing regeneration behavior.
      if (!existing.paid) {
        await MonthlyBill.findOneAndUpdate({ ...filter, _id: existing._id, paid: false }, { $set: data });
        return { result: 'updated' };
      }
      return { result: 'skipped' };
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

module.exports = { saveMonthlyBill };
