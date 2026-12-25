const mongoose = require('mongoose');

// ─── Attendance Log ──────────────────────────────────────────────────────────
const attendanceLogSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  timestamp: { type: Date, default: Date.now },
  direction: { type: String, enum: ['in', 'out'], required: true },
  source: { type: String, enum: ['qr_scan', 'manual', 'biometric', 'security'], default: 'manual' },
  recorded_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  location: { type: String }, // gate/checkpoint name
  date_only: { type: String }, // "YYYY-MM-DD" for easy querying
}, { timestamps: true });

attendanceLogSchema.pre('save', function(next) {
  this.date_only = new Date(this.timestamp).toISOString().split('T')[0];
  next();
});

const AttendanceLog = mongoose.model('AttendanceLog', attendanceLogSchema);

// ─── Daily Attendance (roll call) ────────────────────────────────────────────
const dailyAttendanceSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  date: { type: String, required: true }, // "YYYY-MM-DD"
  status: { type: String, enum: ['present', 'absent', 'on_leave', 'outing'], default: 'present' },
  marked_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  leave_request_id: { type: mongoose.Schema.Types.ObjectId, ref: 'LeaveRequest' },
  remarks: { type: String },
}, { timestamps: true });
const DailyAttendance = mongoose.model('DailyAttendance', dailyAttendanceSchema);

// ─── Leave Request ───────────────────────────────────────────────────────────
const leaveRequestSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  leave_type: { type: String, enum: ['home', 'medical', 'emergency', 'outing', 'festival'], required: true },
  reason: { type: String, required: true },
  destination: { type: String },
  contact_at_destination: { type: String },
  start_datetime: { type: Date, required: true },
  end_datetime: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'departed', 'returned', 'extended'], default: 'pending' },
  warden_approved_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  warden_approved_at: { type: Date },
  parent_notified: { type: Boolean, default: false },
  actual_out_time: { type: Date },
  actual_return: { type: Date },
  late_return: { type: Boolean, default: false },
  late_by_minutes: { type: Number },
  leave_pass_qr: { type: String },
  leave_pass_token: { type: String },
  rejection_reason: { type: String },
}, { timestamps: true });
const LeaveRequest = mongoose.model('LeaveRequest', leaveRequestSchema);

module.exports = { AttendanceLog, DailyAttendance, LeaveRequest };
