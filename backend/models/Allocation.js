const mongoose = require('mongoose');

// ─── Room Request ────────────────────────────────────────────────────────────
const roomRequestSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  preferred_hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  preferred_room_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  preferred_room_type_id: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomType' },
  preferred_bed_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },
  remarks: { type: String },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'waitlisted'], default: 'pending' },
  reviewed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewed_at: { type: Date },
}, { timestamps: true });
const RoomRequest = mongoose.model('RoomRequest', roomRequestSchema);

// ─── Room Allocation ─────────────────────────────────────────────────────────
const roomAllocationSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
  room_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  bed_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },
  allocated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  allocation_date: { type: Date, default: Date.now },
  academic_year: { type: String },  // e.g., "2024-25"
  active: { type: Boolean, default: true },
}, { timestamps: true });
const RoomAllocation = mongoose.model('RoomAllocation', roomAllocationSchema);

// ─── Hostel History ──────────────────────────────────────────────────────────
const hostelHistorySchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  block_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Block' },
  room_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  bed_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },
  move_in: { type: Date },
  move_out: { type: Date },
}, { timestamps: true });
const HostelHistory = mongoose.model('HostelHistory', hostelHistorySchema);

// ─── Temporary Stay ──────────────────────────────────────────────────────────
const tempStaySchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  room_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  bed_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },
  reason: { type: String },
  start_datetime: { type: Date, required: true },
  end_datetime: { type: Date, required: true },
  approved_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
const TemporaryStay = mongoose.model('TemporaryStay', tempStaySchema);

module.exports = { RoomRequest, RoomAllocation, HostelHistory, TemporaryStay };
