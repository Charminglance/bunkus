const mongoose = require('mongoose');

// ─── Attendance QR (rotating, displayed by security guard) ───────────────────
// Guard generates → displays QR on screen → students scan it (anti-cheat)
const attendanceQRSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College' },
  hostel_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel',  required: true },
  token:      { type: String, required: true, unique: true },
  location:   { type: String, default: 'Main Gate' },
  direction:  { type: String, enum: ['in', 'out'], default: 'in' },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  expires_at: { type: Date, required: true },   // createdAt + 2 minutes
  is_active:  { type: Boolean, default: true },
}, { timestamps: true });

attendanceQRSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 }); // TTL auto-delete
const AttendanceQR = mongoose.model('AttendanceQR', attendanceQRSchema);

// ─── Meal Opt-Out ─────────────────────────────────────────────────────────────
// Student opts out of a meal for tomorrow (or auto-opted on leave approval)
const mealOptOutSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  date:       { type: String, required: true },  // "YYYY-MM-DD"
  meal:       { type: String, enum: ['breakfast', 'lunch', 'snacks', 'dinner'], required: true },
  reason:     { type: String, enum: ['not_needed', 'going_home', 'sick', 'other', 'on_leave'], default: 'not_needed' },
  auto_opted: { type: Boolean, default: false }, // true = triggered by leave approval
  leave_request_id: { type: mongoose.Schema.Types.ObjectId, ref: 'LeaveRequest' },
}, { timestamps: true });

mealOptOutSchema.index({ student_id: 1, date: 1, meal: 1 }, { unique: true });
const MealOptOut = mongoose.model('MealOptOut', mealOptOutSchema);

// ─── Mess Entry QR (rotating, displayed at mess hall) ────────────────────────
const messQRSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  token:      { type: String, required: true, unique: true },
  meal:       { type: String, enum: ['breakfast', 'lunch', 'snacks', 'dinner'], required: true },
  date:       { type: String, required: true },  // "YYYY-MM-DD"
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  expires_at: { type: Date, required: true },
  is_active:  { type: Boolean, default: true },
}, { timestamps: true });
messQRSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
const MessQR = mongoose.model('MessQR', messQRSchema);

// ─── Student Checkout Log ──────────────────────────────────────────────────────
const checkoutLogSchema = new mongoose.Schema({
  student_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  checkout_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reason:      { type: String, enum: ['graduated', 'transferred', 'disciplinary', 'voluntary'], required: true },
  remarks:     { type: String },
  had_dues:    { type: Boolean, default: false },
  dues_amount: { type: Number, default: 0 },
  override_reason: { type: String },
  checkout_date: { type: Date, default: Date.now },
}, { timestamps: true });
const CheckoutLog = mongoose.model('CheckoutLog', checkoutLogSchema);

module.exports = { AttendanceQR, MealOptOut, MessQR, CheckoutLog };
