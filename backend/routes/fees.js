const XLSX = require('xlsx');
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const mongoose = require('mongoose');
const razorpay = require('../config/razorpay');
const { AccountsLedger, Invoice, Transaction, Fine } = require('../models/Operations');
const { MonthlyBill } = require('../models/MonthlyBill');
const { Student } = require('../models/Student');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');

const { withInvoice } = require('../utils/saveMonthlyBill');

// ─── Public per-college Razorpay webhook (raw body HMAC verified) ───────────
router.post('/webhooks/razorpay/:collegeId', async (req, res) => {
  try {
    const { collegeId } = req.params;
    if (!mongoose.isValidObjectId(collegeId)) {
      return res.status(400).json({ success: false, message: 'Invalid college ID' });
    }
    const signature = req.get('x-razorpay-signature');
    if (!signature || !req.rawBody) {
      return res.status(400).json({ success: false, message: 'Missing webhook signature or payload' });
    }
    const creds = await razorpay.getCollegePaymentSecrets(collegeId);
    if (!creds.webhook_secret) {
      return res.status(400).json({ success: false, message: 'Webhook secret is not configured for this college.' });
    }
    if (!razorpay.verifySignature(req.rawBody, signature, creds.webhook_secret)) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    const event = req.body?.event;
    if (!['payment.captured', 'order.paid'].includes(event)) {
      return res.json({ success: true, ignored: true });
    }

    const payment = req.body?.payload?.payment?.entity;
    const order = req.body?.payload?.order?.entity;
    const razorpay_order_id = payment?.order_id || order?.id;
    const razorpay_payment_id = payment?.id;
    if (!razorpay_order_id || !razorpay_payment_id) {
      return res.status(400).json({ success: false, message: 'Missing payment or order reference' });
    }

    const invoiceRef = await Invoice.findOne({ college_id: collegeId, razorpay_order_id }).select('_id').lean();
    if (!invoiceRef) {
      return res.json({ success: true, ignored: true, reason: 'invoice_not_found' });
    }

    await withInvoice(invoiceRef._id, async () => {
      const invoice = await Invoice.findOne({ _id: invoiceRef._id, college_id: collegeId });
      if (!invoice) return;

      const existing = await Transaction.findOne({ invoice_id: invoice._id, razorpay_payment_id, status: 'success' });
      if (!existing) {
        const capturedAmount = typeof payment?.amount === 'number'
          ? payment.amount / 100
          : Math.max(0, invoice.amount - (invoice.paid_amount || 0));
        await Transaction.create({
          college_id: invoice.college_id,
          invoice_id: invoice._id,
          student_id: invoice.student_id,
          amount: capturedAmount,
          method: 'razorpay',
          razorpay_payment_id,
          razorpay_order_id,
          status: 'success',
          remarks: `Webhook ${event}`,
        });
        const newPaid = (invoice.paid_amount || 0) + capturedAmount;
        invoice.paid_amount = Math.min(invoice.amount, newPaid);
        invoice.status = invoice.paid_amount >= invoice.amount ? 'paid' : 'partial';
        await invoice.save();
      } else if (invoice.status !== 'paid' && invoice.paid_amount >= invoice.amount) {
        invoice.status = 'paid';
        await invoice.save();
      }

      if (invoice.status === 'paid') {
        await MonthlyBill.updateOne(
          { invoice_id: invoice._id, college_id: invoice.college_id },
          { paid: true, paid_at: new Date() }
        );
      }
    });

    return res.json({ success: true, received: true });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

router.use(protect, tenantGuard);

// ─── Ledgers ─────────────────────────────────────────────────────────────────
router.get('/ledgers', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    const ledgers = await AccountsLedger.find(filter);
    res.json({ success: true, data: ledgers });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/ledgers', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const ledger = await AccountsLedger.create({ ...req.body, college_id: req.college_id || req.body.college_id });
    res.status(201).json({ success: true, data: ledger });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ─── Invoices ─────────────────────────────────────────────────────────────────
router.get('/invoices', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.student_id) filter.student_id = req.query.student_id;
    if (req.query.status) filter.status = req.query.status;

    if (req.user.user_type === 'student') {
      const student = await Student.findOne({ user_id: req.user._id, college_id: req.college_id });
      if (!student) return res.json({ success: true, data: [] });
      filter.student_id = student._id;
    }

    const invoices = await Invoice.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name' }, select: 'reg_no user_id' })
      .populate('ledger_id', 'name')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: invoices });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/invoices', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.body.student_id, ...collegeScope(req) }).select('college_id');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (req.body.ledger_id && !await AccountsLedger.exists({ _id: req.body.ledger_id, college_id: student.college_id })) {
      return res.status(400).json({ success: false, message: 'Choose a ledger from this college' });
    }
    const invoice = await Invoice.create({ ...req.body, student_id: student._id, college_id: student.college_id, laundry_amount: 0 });
    res.status(201).json({ success: true, data: invoice });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Bulk generate invoices ───────────────────────────────────────────────────
router.post('/invoices/bulk', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const { student_ids, ledger_id, amount, description, due_date, period } = req.body;
    if (!req.college_id) return res.status(400).json({ success: false, message: 'Select a college first' });
    const students = await Student.countDocuments({ _id: { $in: student_ids }, college_id: req.college_id });
    const ledger = !ledger_id || await AccountsLedger.exists({ _id: ledger_id, college_id: req.college_id });
    if (students !== new Set(student_ids).size || !ledger) {
      return res.status(400).json({ success: false, message: 'Choose students and a ledger from this college' });
    }
    const invoices = student_ids.map(sid => ({
      college_id: req.college_id,
      student_id: sid, ledger_id, amount, description, due_date, period, status: 'unpaid'
    }));
    const result = await Invoice.insertMany(invoices);
    res.status(201).json({ success: true, data: result, count: result.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ─── Razorpay: Create order ───────────────────────────────────────────────────
router.post('/invoices/:id/create-order', async (req, res) => {
  try {
    return await withInvoice(req.params.id, async () => {
      const invoice = await Invoice.findById(req.params.id);
      if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
      if (req.user.user_type === 'student') {
        const own = await Student.findOne({ user_id: req.user._id }).select('_id');
        if (!own || invoice.student_id?.toString() !== own._id.toString()) {
          return res.status(403).json({ success: false, message: 'Not authorized to pay this invoice' });
        }
      } else if (req.user.user_type !== 'super_admin' && req.college_id && invoice.college_id?.toString() !== req.college_id.toString()) {
        return res.status(403).json({ success: false, message: 'Not authorized to pay this invoice' });
      }

      const amountToPay = Math.round((invoice.amount - invoice.paid_amount) * 100);
      if (amountToPay <= 0) return res.status(409).json({ success: false, message: 'This invoice is already paid.' });
      const { instance, key_id } = await razorpay.getRazorpayForCollege(invoice.college_id);
      const order = await instance.orders.create({
        amount: amountToPay,
        currency: 'INR',
        receipt: invoice.invoice_no,
        notes: { invoice_id: invoice._id.toString(), college_id: invoice.college_id.toString() }
      });

      invoice.razorpay_order_id = order.id;
      await invoice.save();

      res.json({
        success: true,
        data: {
          order_id: order.id,
          amount: order.amount,
          currency: order.currency,
          key_id,
          invoice_no: invoice.invoice_no
        }
      });
    });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
});

// ─── Razorpay: Verify payment ─────────────────────────────────────────────────
router.post('/invoices/:id/verify-payment', async (req, res) => {
  try {
    return await withInvoice(req.params.id, async () => {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
      const invoice = await Invoice.findById(req.params.id);
      if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
      if (req.user.user_type === 'student') {
        const own = await Student.findOne({ user_id: req.user._id }).select('_id');
        if (!own || invoice.student_id?.toString() !== own._id.toString()) {
          return res.status(403).json({ success: false, message: 'Not authorized to pay this invoice' });
        }
      } else if (req.user.user_type !== 'super_admin' && req.college_id && invoice.college_id?.toString() !== req.college_id.toString()) {
        return res.status(403).json({ success: false, message: 'Not authorized to pay this invoice' });
      }

      const creds = await razorpay.getCollegePaymentSecrets(invoice.college_id);
      const body = razorpay_order_id + '|' + razorpay_payment_id;
      if (!razorpay.verifySignature(body, razorpay_signature, creds.key_secret)) {
        return res.status(400).json({ success: false, message: 'Payment verification failed' });
      }

      const existing = await Transaction.findOne({ invoice_id: invoice._id, razorpay_payment_id, status: 'success' });
      if (existing) {
        if (invoice.status !== 'paid') {
          invoice.paid_amount = invoice.amount;
          invoice.status = 'paid';
          await invoice.save();
          await MonthlyBill.updateOne({ invoice_id: invoice._id, college_id: invoice.college_id }, { paid: true, paid_at: new Date() });
        }
        return res.json({ success: true, data: existing, invoice });
      }
      if (invoice.status === 'paid' || invoice.razorpay_order_id !== razorpay_order_id) {
        return res.status(409).json({ success: false, message: 'This payment no longer matches the current invoice. Contact the accounts office.' });
      }

      // Create transaction
      const txn = await Transaction.create({
        college_id: invoice.college_id,
        invoice_id: invoice._id,
        student_id: invoice.student_id,
        amount: invoice.amount - invoice.paid_amount,
        method: 'razorpay',
        razorpay_payment_id,
        razorpay_order_id,
        razorpay_signature,
        status: 'success'
      });

      // Update invoice
      const newPaid = invoice.paid_amount + txn.amount;
      invoice.paid_amount = newPaid;
      invoice.status = newPaid >= invoice.amount ? 'paid' : 'partial';
      await invoice.save();
      if (invoice.status === 'paid') {
        await MonthlyBill.updateOne({ invoice_id: invoice._id, college_id: invoice.college_id }, { paid: true, paid_at: new Date() });
      }

      res.json({ success: true, data: txn, invoice });
    });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ─── Manual transaction (cash/bank) ──────────────────────────────────────────
router.post('/transactions', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    return await withInvoice(req.body.invoice_id, async () => {
      const { invoice_id, method, reference_no, remarks } = req.body;
      const amount = Number(req.body.amount);
      const invoice = await Invoice.findOne({ _id: invoice_id, ...collegeScope(req) });
      if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

      if (invoice.status === 'paid' || !Number.isFinite(amount) || amount <= 0 || amount > invoice.amount - (invoice.paid_amount || 0)) {
        return res.status(400).json({ success: false, message: 'Enter an amount within the outstanding balance.' });
      }

      const txn = await Transaction.create({
        college_id: invoice.college_id,
        invoice_id, student_id: invoice.student_id,
        amount, method, reference_no, remarks,
        status: 'success',
        collected_by: req.user._id
      });

      const newPaid = invoice.paid_amount + amount;
      invoice.paid_amount = newPaid;
      invoice.status = newPaid >= invoice.amount ? 'paid' : 'partial';
      await invoice.save();
      if (invoice.status === 'paid') {
        await MonthlyBill.updateOne({ invoice_id: invoice._id, college_id: invoice.college_id }, { paid: true, paid_at: new Date() });
      }

      res.status(201).json({ success: true, data: txn });
    });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ─── Fines ────────────────────────────────────────────────────────────────────
router.get('/fines', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.student_id) filter.student_id = req.query.student_id;
    if (req.query.paid !== undefined) filter.paid = req.query.paid === 'true';

    if (req.user.user_type === 'student') {
      const student = await Student.findOne({ user_id: req.user._id });
      if (student) filter.student_id = student._id;
    }

    const fines = await Fine.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name' }, select: 'reg_no user_id' })
      .populate('imposed_by', 'name')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: fines });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/fines', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.body.student_id, ...collegeScope(req) }).select('college_id');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const fine = await Fine.create({ ...req.body, student_id: student._id, college_id: student.college_id, imposed_by: req.user._id });
    res.status(201).json({ success: true, data: fine });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/fines/:id/pay', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const fine = await Fine.findOneAndUpdate({ _id: req.params.id, ...collegeScope(req) }, { paid: true, paid_at: new Date() }, { new: true });
    if (!fine) return res.status(404).json({ success: false, message: 'Fine not found' });
    res.json({ success: true, data: fine });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ─── Fee summary ──────────────────────────────────────────────────────────────
router.get('/summary', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    const [invoiceSummary, fineSummary, recentTxns] = await Promise.all([
      Invoice.aggregate([
        { $match: filter },
        { $group: { _id: '$status', total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]),
      Fine.aggregate([
        { $match: filter },
        { $group: { _id: '$paid', total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]),
      Transaction.find({ ...filter, status: 'success' })
        .sort({ createdAt: -1 }).limit(10)
        .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name' } })
    ]);
    res.json({ success: true, data: { invoiceSummary, fineSummary, recentTxns } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;

// ── Export invoices as Excel ──────────────────────────────────────────────────
router.get('/invoices/export', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id:req.college_id } : {};
    if (req.query.status) filter.status = req.query.status;
    const invoices = await Invoice.find(filter)
      .populate({ path:'student_id', populate:{ path:'user_id', select:'name' }, select:'reg_no user_id' })
      .populate('ledger_id','name').sort({ createdAt:-1 });
    const rows = invoices.map(inv => ({
      'Invoice No': inv.invoice_no, 'Student': inv.student_id?.user_id?.name, 'Reg No': inv.student_id?.reg_no,
      'Ledger': inv.ledger_id?.name, 'Description': inv.description, 'Amount': inv.amount,
      'Paid': inv.paid_amount, 'Balance': inv.amount - inv.paid_amount,
      'Status': inv.status, 'Due Date': inv.due_date ? new Date(inv.due_date).toLocaleDateString('en-IN') : '',
      'Period': inv.period, 'Created': new Date(inv.createdAt).toLocaleDateString('en-IN'),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Invoices');
    const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition','attachment; filename="invoices.xlsx"');
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});
