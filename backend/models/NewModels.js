const mongoose = require('mongoose');

// ─── Announcement / Notice Board ──────────────────────────────────────────────
const announcementSchema = new mongoose.Schema({
  college_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' }, // null = all hostels
  posted_by:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title:       { type: String, required: true, trim: true },
  body:        { type: String, required: true },
  type: {
    type: String,
    enum: ['general', 'urgent', 'mess', 'maintenance', 'holiday', 'event', 'fees'],
    default: 'general',
  },
  pinned:         { type: Boolean, default: false },
  visible_to:     { type: [String], enum: ['student', 'warden', 'staff', 'all'], default: ['all'] },
  expires_at:     { type: Date },          // null = never expires
  attachment_url: { type: String },
}, { timestamps: true });

announcementSchema.index({ college_id: 1, createdAt: -1 });
const Announcement = mongoose.model('Announcement', announcementSchema);

// ─── Room Change Request ───────────────────────────────────────────────────────
const roomChangeRequestSchema = new mongoose.Schema({
  student_id:     { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id:     { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },

  // Current allocation
  current_hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  current_room_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  current_bed_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },

  // Requested
  preferred_hostel_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  preferred_room_type_id: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomType' },
  preferred_room_id:      { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },

  reason: { type: String, required: true },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'completed'],
    default: 'pending',
  },
  reviewed_by:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewed_at:       { type: Date },
  rejection_reason:  { type: String },
  new_room_id:       { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  new_bed_id:        { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },
}, { timestamps: true });

const RoomChangeRequest = mongoose.model('RoomChangeRequest', roomChangeRequestSchema);

// ─── Monthly Hostel Feedback ───────────────────────────────────────────────────
// Students rate hostel quality monthly (mess, cleanliness, maintenance, overall)
const monthlyFeedbackSchema = new mongoose.Schema({
  student_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  month:       { type: Number, required: true }, // 1-12
  year:        { type: Number, required: true },

  // Ratings (1-5)
  rating_mess:         { type: Number, min: 1, max: 5 },
  rating_cleanliness:  { type: Number, min: 1, max: 5 },
  rating_maintenance:  { type: Number, min: 1, max: 5 },
  rating_security:     { type: Number, min: 1, max: 5 },
  rating_overall:      { type: Number, min: 1, max: 5 },

  // Comments
  comments_mess:        { type: String, trim: true },
  comments_cleanliness: { type: String, trim: true },
  comments_maintenance: { type: String, trim: true },
  general_feedback:     { type: String, trim: true },
  suggestion:           { type: String, trim: true },

  // Anonymous option
  is_anonymous: { type: Boolean, default: false },
}, { timestamps: true });

// One feedback per student per month
monthlyFeedbackSchema.index({ student_id: 1, month: 1, year: 1 }, { unique: true });
const MonthlyFeedback = mongoose.model('MonthlyFeedback', monthlyFeedbackSchema);

// ─── Room Application (student applies for a room from scratch) ───────────────
// For new admissions or students without a room
const roomApplicationSchema = new mongoose.Schema({
  student_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },

  preferred_hostel_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  preferred_room_type_id: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomType' },
  preferred_room_id:      { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },

  academic_year:   { type: String },    // e.g. "2024-25"
  joining_date:    { type: Date },
  special_needs:   { type: String },    // medical/physical requirements
  roommate_preference: { type: String },// preferred roommate reg_no

  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'waitlisted', 'allocated'],
    default: 'pending',
  },
  reviewed_by:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewed_at:      { type: Date },
  rejection_reason: { type: String },

  // Allocated room (set when approved)
  allocated_room_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  allocated_bed_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },
}, { timestamps: true });

// One active application per student per college at the database boundary.
roomApplicationSchema.index(
  { college_id: 1, student_id: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['pending', 'approved', 'waitlisted'] } } }
);

const RoomApplication = mongoose.model('RoomApplication', roomApplicationSchema);

module.exports = { Announcement, RoomChangeRequest, MonthlyFeedback, RoomApplication };
