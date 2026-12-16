const mongoose = require('mongoose');

// ─── In-App Notification ───────────────────────────────────────────────────────
const notificationSchema = new mongoose.Schema({
  college_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'College' },
  to_user:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  from_user:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  type: {
    type: String,
    enum: [
      'leave_submitted', 'leave_approved', 'leave_rejected', 'leave_late_return',
      'outing_submitted', 'outing_approved', 'outing_rejected', 'outing_overdue',
      'outing_staff_verified', 'outing_returned',
      'complaint_raised', 'complaint_assigned', 'complaint_resolved',
      'fine_imposed', 'invoice_created', 'payment_received',
      'ai_flag', 'attendance_absent', 'mess_no_show', 'general'
    ],
    required: true
  },
  title:   { type: String, required: true },
  body:    { type: String, required: true },
  link:    { type: String },               // frontend route e.g. /leave
  read:    { type: Boolean, default: false },
  meta:    { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

notificationSchema.index({ to_user: 1, read: 1, createdAt: -1 });
const Notification = mongoose.model('Notification', notificationSchema);

// ─── Outing Request ────────────────────────────────────────────────────────────
// Short-term outings: library, medical, college office, etc.
const outingRequestSchema = new mongoose.Schema({
  student_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },

  purpose:      { type: String, required: true },
  destination:  { type: String, required: true },   // e.g. "Central Library"
  destination_type: {
    type: String,
    enum: ['library', 'medical', 'college_office', 'sports', 'lab', 'other'],
    default: 'other'
  },
  assigned_staff_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // staff at destination

  expected_out:    { type: Date, required: true },
  expected_return: { type: Date, required: true },

  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'out', 'returned', 'overdue'],
    default: 'pending'
  },

  // Approval
  approved_by:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // warden or security
  approved_at:   { type: Date },
  rejected_reason: { type: String },

  // Staff verification at destination
  staff_arrival_time:   { type: Date },
  staff_departure_time: { type: Date },
  staff_verified_by:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  staff_notes:          { type: String },

  // Actual gate times
  actual_out_time:    { type: Date },
  actual_return_time: { type: Date },
  is_late:            { type: Boolean, default: false },
  late_by_minutes:    { type: Number, default: 0 },

}, { timestamps: true });

const OutingRequest = mongoose.model('OutingRequest', outingRequestSchema);

// ─── Staff Profile ─────────────────────────────────────────────────────────────
// Staff members: librarian, medical officer, sports coach, lab assistant, etc.
const staffProfileSchema = new mongoose.Schema({
  user_id:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  college_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  designation:  { type: String, required: true },   // "Librarian", "Medical Officer"
  department:   { type: String },
  location:     { type: String, required: true },   // "Central Library", "Medical Room"
  location_type: {
    type: String,
    enum: ['library', 'medical', 'college_office', 'sports', 'lab', 'other'],
    default: 'other'
  },
  can_verify_outings: { type: Boolean, default: true },
  working_hours: { type: String, default: '9:00 AM – 5:00 PM' },
}, { timestamps: true });

const StaffProfile = mongoose.model('StaffProfile', staffProfileSchema);

module.exports = { Notification, OutingRequest, StaffProfile };
