const express = require('express');
const router  = express.Router();
const { MonthlyBill }  = require('../models/MonthlyBill');
const { Invoice, Transaction } = require('../models/Operations');
const { Student }      = require('../models/Student');
const College          = require('../models/College');
const { Hostel }       = require('../models/Infrastructure');
const { protect, tenantGuard, collegeScope } = require('../middleware/auth');

router.use(protect, tenantGuard);

// Generate fee receipt as HTML (browser can print/save as PDF)
router.get('/receipt/:invoiceId', async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.invoiceId)
      .populate({ path: 'student_id', populate: [{ path: 'user_id', select: 'name email phone' }, { path: 'hostel_id', select: 'name' }, { path: 'room_id', select: 'room_number' }], select: 'reg_no hostel_admission_no user_id hostel_id room_id department year college_id' })
      .populate('ledger_id', 'name');

    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

    const student  = invoice.student_id;

    // Access control: college scope for staff, own-invoice only for students.
    if (req.user.user_type === 'student') {
      const own = await Student.findOne({ user_id: req.user._id }).select('_id');
      if (!own || own._id.toString() !== student._id.toString()) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this receipt' });
      }
    } else if (req.user.user_type !== 'super_admin' && req.college_id && student.college_id?.toString() !== req.college_id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this receipt' });
    }

    const college  = await College.findById(student.college_id || req.college_id);
    const txns     = await Transaction.find({ invoice_id: invoice._id, status: 'success' }).sort({ createdAt: -1 });

    // Try to find monthly bill for detailed breakdown
    const monthlyBill = await MonthlyBill.findOne({ invoice_id: invoice._id });

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<title>Fee receipt ${invoice.invoice_no}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Arial', sans-serif; font-size: 13px; color: #1a1a1a; background: #fff; }
  .page { max-width: 700px; margin: 0 auto; padding: 30px; }
  .header { text-align: center; border-bottom: 3px double #7c3aed; padding-bottom: 16px; margin-bottom: 20px; }
  .college-name { font-size: 20px; font-weight: bold; color: #7c3aed; }
  .college-sub  { font-size: 12px; color: #555; margin-top: 4px; }
  .receipt-title { font-size: 16px; font-weight: bold; background: #7c3aed; color: #fff; text-align: center; padding: 8px; margin: 16px 0; border-radius: 4px; }
  .meta { display: flex; justify-content: space-between; margin-bottom: 16px; }
  .meta-box { flex: 1; }
  .meta-box p { margin: 3px 0; }
  .meta-label { color: #666; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
  .meta-val { font-weight: bold; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; }
  th { background: #f3e8ff; color: #4c1d95; padding: 8px 10px; text-align: left; font-size: 12px; }
  td { padding: 7px 10px; border-bottom: 1px solid #f0f0f0; font-size: 12px; }
  tr:hover td { background: #faf5ff; }
  .total-row td { font-weight: bold; font-size: 14px; background: #f3e8ff; border-top: 2px solid #7c3aed; }
  .status-paid   { color: #059669; font-weight: bold; }
  .status-unpaid { color: #dc2626; font-weight: bold; }
  .footer { margin-top: 30px; border-top: 1px solid #e5e7eb; padding-top: 16px; display: flex; justify-content: space-between; }
  .sig-box { text-align: center; width: 150px; }
  .sig-line { border-top: 1px solid #333; margin-top: 40px; padding-top: 4px; font-size: 11px; }
  .notice { background: #fffbeb; border: 1px solid #fcd34d; padding: 10px; border-radius: 6px; margin-top: 16px; font-size: 11px; color: #92400e; }
  @media print { .no-print { display: none; } body { font-size: 12px; } .page { padding: 10px; } }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div class="college-name">${college?.name || 'Hostel Management System'}</div>
    <div class="college-sub">${college?.address || ''}</div>
    ${college?.phone ? `<div class="college-sub">Phone: ${college.phone} | Email: ${college.email || "Not provided"}</div>` : ''}
  </div>

  <div class="receipt-title">HOSTEL FEE RECEIPT</div>

  <div class="meta">
    <div class="meta-box">
      <p class="meta-label">Student Name</p>
      <p class="meta-val">${student.user_id?.name || 'Not provided'}</p>
      <p style="margin-top:8px" class="meta-label">Admission / Reg No.</p>
      <p class="meta-val">${student.hostel_admission_no || student.reg_no}</p>
      <p style="margin-top:8px" class="meta-label">Department / Year</p>
      <p class="meta-val">${student.department || 'Not provided'} / ${student.year || 'Not provided'}</p>
    </div>
    <div class="meta-box" style="text-align:right">
      <p class="meta-label">Receipt No.</p>
      <p class="meta-val">${invoice.invoice_no}</p>
      <p style="margin-top:8px" class="meta-label">Hostel / Room</p>
      <p class="meta-val">${student.hostel_id?.name || 'Not provided'} / ${student.room_id?.room_number || 'Not provided'}</p>
      <p style="margin-top:8px" class="meta-label">Period</p>
      <p class="meta-val">${invoice.period || 'Not provided'}</p>
    </div>
  </div>

  ${monthlyBill ? `
  <table>
    <thead>
      <tr><th>Code</th><th>Description</th><th>Days/Qty</th><th style="text-align:right">Amount (₹)</th></tr>
    </thead>
    <tbody>
      ${monthlyBill.HEF_extra_fine > 0 ? `<tr><td>HEF</td><td>Hostel Extra Fine</td><td></td><td style="text-align:right;color:#dc2626">${monthlyBill.HEF_extra_fine}</td></tr>` : ''}
      <tr><td>HCE</td><td>Common Expense</td><td></td><td style="text-align:right">${monthlyBill.HCE_common_expense}</td></tr>
      <tr><td>HEC</td><td>Establishment Charges</td><td></td><td style="text-align:right">${monthlyBill.HEC_establishment}</td></tr>
      <tr><td>HMCH</td><td>Mess Charge</td><td>${monthlyBill.attendance} days</td><td style="text-align:right">${monthlyBill.HMCH_mess_charge}</td></tr>
      ${monthlyBill.HGCH_guest_charge > 0 ? `<tr><td>HGCH</td><td>Guest Charge</td><td></td><td style="text-align:right">${monthlyBill.HGCH_guest_charge}</td></tr>` : ''}
      ${monthlyBill.HTC_telephone > 0 ? `<tr><td>HTC</td><td>Telephone Charges</td><td></td><td style="text-align:right">${monthlyBill.HTC_telephone}</td></tr>` : ''}
      <tr><td>HRR</td><td>Room Rent</td><td></td><td style="text-align:right">${monthlyBill.HRR_room_rent}</td></tr>
      <tr><td>HSW</td><td>Staff Wages</td><td></td><td style="text-align:right">${monthlyBill.HSW_staff_wages}</td></tr>
      <tr><td>HELC</td><td>Electricity Charges</td><td></td><td style="text-align:right">${monthlyBill.HELC_electricity}</td></tr>
      ${monthlyBill.laundry_amount > 0 ? `<tr><td></td><td>Laundry</td><td></td><td style="text-align:right">${monthlyBill.laundry_amount.toLocaleString('en-IN')}</td></tr>` : ''}
      <tr class="total-row"><td colspan="3"><strong>TOTAL</strong></td><td style="text-align:right">₹${invoice.amount?.toLocaleString('en-IN')}</td></tr>
    </tbody>
  </table>` : `
  <table>
    <thead><tr><th>Description</th><th style="text-align:right">Amount (₹)</th></tr></thead>
    <tbody>
      <tr><td>${invoice.description}</td><td style="text-align:right">${invoice.amount?.toLocaleString('en-IN')}</td></tr>
      <tr class="total-row"><td><strong>TOTAL</strong></td><td style="text-align:right">₹${invoice.amount?.toLocaleString('en-IN')}</td></tr>
    </tbody>
  </table>`}

  <div style="margin:16px 0; padding:12px; background:#f9fafb; border-radius:6px; display:flex; justify-content:space-between; align-items:center">
    <div>
      <p class="meta-label">Payment Status</p>
      <p class="${invoice.status === 'paid' ? 'status-paid' : 'status-unpaid'}" style="font-size:16px">
        ${invoice.status === 'paid' ? 'PAID' : invoice.status === 'partial' ? 'PARTIALLY PAID' : 'UNPAID'}
      </p>
    </div>
    <div style="text-align:right">
      <p class="meta-label">Amount Due</p>
      <p style="font-size:18px; font-weight:bold; color:#7c3aed">₹${(invoice.amount - invoice.paid_amount).toLocaleString('en-IN')}</p>
    </div>
  </div>

  ${txns.length > 0 ? `
  <p style="font-weight:bold;margin-bottom:6px;font-size:12px;">Payment Transactions:</p>
  <table>
    <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>
      ${txns.map(t => `<tr><td>${new Date(t.createdAt).toLocaleDateString('en-IN')}</td><td class="meta-val">${t.method?.replace('_',' ')?.toUpperCase()}</td><td>${t.razorpay_payment_id || t.reference_no || 'Not provided'}</td><td style="text-align:right;color:#059669">₹${t.amount?.toLocaleString('en-IN')}</td></tr>`).join('')}
    </tbody>
  </table>` : ''}

  <div class="notice">
    <strong>Due Dates:</strong> See hostel rules for deadlines and late fees.<br/>
    This is a computer-generated receipt. No signature required.
  </div>

  <div class="footer">
    <div class="sig-box"><div class="sig-line">Student Signature</div></div>
    <div class="sig-box"><div class="sig-line">Mess Secretary</div></div>
    <div class="sig-box"><div class="sig-line">Warden</div></div>
  </div>

  <p style="text-align:center;margin-top:20px;font-size:10px;color:#999">Generated on ${new Date().toLocaleString('en-IN')} by Bunkus</p>

  <div class="no-print" style="text-align:center;margin-top:20px">
    <button onclick="window.print()" style="background:#7c3aed;color:#fff;padding:10px 24px;border:none;border-radius:8px;font-size:14px;cursor:pointer">Print or save as PDF</button>
  </div>
</div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Monthly bill receipt (by bill ID)
router.get('/bill-receipt/:billId', async (req, res) => {
  try {
    const bill = await MonthlyBill.findOne({ _id: req.params.billId, ...collegeScope(req) })
      .populate({ path: 'student_id', select: 'user_id college_id' });
    if (!bill) return res.status(404).json({ success: false, message: 'Bill not found' });
    if (req.user.user_type === 'student' && String(bill.student_id?.user_id) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this receipt' });
    }

    // Find the linked invoice
    const invoice = bill.invoice_id
      ? await Invoice.findOne({ _id: bill.invoice_id, college_id: bill.college_id }).select('_id')
      : null;
    if (invoice) {
      return res.redirect(`/api/receipts/receipt/${invoice._id}`);
    }

    // Fallback: render bill without invoice
    res.redirect(`/api/receipts/receipt/notfound`);
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
