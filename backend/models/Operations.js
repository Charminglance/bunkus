const mongoose = require('mongoose');

// ─── Mess Menu ───────────────────────────────────────────────────────────────
const messMenuSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  date: { type: String, required: true },  // "YYYY-MM-DD"
  meal: { type: String, enum: ['breakfast', 'lunch', 'snacks', 'dinner'], required: true },
  menu_text: { type: String, required: true },
  is_special: { type: Boolean, default: false },
}, { timestamps: true });
const MessMenu = mongoose.model('MessMenu', messMenuSchema);

// ─── Mess Attendance ─────────────────────────────────────────────────────────
const messAttendanceSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  date: { type: String, required: true },
  meal: { type: String, enum: ['breakfast', 'lunch', 'snacks', 'dinner'], required: true },
  present: { type: Boolean, default: true },
  source: { type: String, enum: ['qr_scan', 'manual'], default: 'manual' },
}, { timestamps: true });
const MessAttendance = mongoose.model('MessAttendance', messAttendanceSchema);

// ─── Accounts Ledger ─────────────────────────────────────────────────────────
const ledgerSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  name: { type: String, required: true },  // "Room Fee", "Mess Fee", "Electricity"
  type: { type: String, enum: ['income', 'expense'], default: 'income' },
  is_active: { type: Boolean, default: true },
}, { timestamps: true });
const AccountsLedger = mongoose.model('AccountsLedger', ledgerSchema);

// ─── Invoice ─────────────────────────────────────────────────────────────────
const invoiceSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  ledger_id: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountsLedger' },
  invoice_no: { type: String, unique: true },
  description: { type: String },
  amount: { type: Number, required: true },
  laundry_amount: { type: Number, default: 0 },
  due_date: { type: Date },
  status: { type: String, enum: ['unpaid', 'paid', 'partial', 'overdue', 'waived'], default: 'unpaid' },
  period: { type: String },  // "June 2024"
  razorpay_order_id: { type: String },
  paid_amount: { type: Number, default: 0 },
}, { timestamps: true });
invoiceSchema.pre('save', async function(next) {
  if (!this.invoice_no) {
    const count = await this.constructor.countDocuments();
    this.invoice_no = `INV-${Date.now()}-${count + 1}`;
  }
  next();
});
const Invoice = mongoose.model('Invoice', invoiceSchema);

// ─── Transaction ─────────────────────────────────────────────────────────────
const transactionSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  invoice_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
  amount: { type: Number, required: true },
  method: { type: String, enum: ['razorpay', 'cash', 'bank_transfer', 'cheque', 'dd'], required: true },
  razorpay_payment_id: { type: String },
  razorpay_order_id: { type: String },
  razorpay_signature: { type: String },
  reference_no: { type: String },
  status: { type: String, enum: ['success', 'failed', 'pending', 'refunded'], default: 'success' },
  remarks: { type: String },
  collected_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
const Transaction = mongoose.model('Transaction', transactionSchema);

// ─── Fine ────────────────────────────────────────────────────────────────────
const fineSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  reason: { type: String, required: true },
  category: { type: String, enum: ['late_return', 'damage', 'discipline', 'mess', 'other'], default: 'other' },
  amount: { type: Number, required: true },
  paid: { type: Boolean, default: false },
  paid_at: { type: Date },
  imposed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
const Fine = mongoose.model('Fine', fineSchema);

// ─── Complaint ────────────────────────────────────────────────────────────────
const complaintSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  category: { type: String, enum: ['maintenance', 'cleanliness', 'food', 'security', 'harassment', 'electrical', 'plumbing', 'other'], required: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  status: { type: String, enum: ['open', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened'], default: 'open' },
  images: [String],
  resolved_at: { type: Date },
  resolution_note: { type: String },
  assigned_to: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rating: { type: Number, min: 1, max: 5 },
  ai_tags: { type: [String], default: [] },
  ai_note: { type: String },
}, { timestamps: true });
const Complaint = mongoose.model('Complaint', complaintSchema);

// ─── Visitor ──────────────────────────────────────────────────────────────────
const visitorSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  visiting_for_student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  name: { type: String, required: true },
  relation: { type: String },
  phone: { type: String, required: true },
  id_type: { type: String, enum: ['aadhaar', 'driving_license', 'voter_id', 'passport', 'other'] },
  id_number: { type: String },
  purpose: { type: String },
  time_in: { type: Date, default: Date.now },
  time_out: { type: Date },
  logged_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  photo: { type: String },
}, { timestamps: true });
const Visitor = mongoose.model('Visitor', visitorSchema);

// ─── AI Flags ─────────────────────────────────────────────────────────────────
const aiFlagSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
  type: {
    type: String,
    enum: ['late_return_pattern', 'frequent_absence', 'unusual_visitor', 'mess_skip_pattern', 'multiple_complaints', 'fee_overdue', 'discipline_escalation'],
    required: true
  },
  title: { type: String },
  payload: { type: mongoose.Schema.Types.Mixed },
  severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
  status: { type: String, enum: ['open', 'acknowledged', 'resolved', 'dismissed'], default: 'open' },
  acknowledged_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
const AIFlag = mongoose.model('AIFlag', aiFlagSchema);

// ─── Audit Log ────────────────────────────────────────────────────────────────
const auditLogSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College' },
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  entity: { type: String },
  entity_id: { type: mongoose.Schema.Types.ObjectId },
  detail: { type: mongoose.Schema.Types.Mixed },
  ip: { type: String },
}, { timestamps: true });
const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = {
  MessMenu, MessAttendance,
  AccountsLedger, Invoice, Transaction, Fine,
  Complaint, Visitor, AIFlag, AuditLog
};
