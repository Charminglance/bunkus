const mongoose = require('mongoose');

// ─── Campus ────────────────────────────────────────────────────────────────
const campusSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  name: { type: String, required: true, trim: true },
  address: { type: String },
}, { timestamps: true });
const Campus = mongoose.model('Campus', campusSchema);

// ─── Hostel ────────────────────────────────────────────────────────────────
const hostelSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  campus_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Campus', required: true },
  name: { type: String, required: true, trim: true },
  gender: { type: String, enum: ['female', 'male', 'co-ed'], default: 'female' },
  warden_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  total_capacity: { type: Number, default: 0 },
}, { timestamps: true });
const Hostel = mongoose.model('Hostel', hostelSchema);

// ─── Block ─────────────────────────────────────────────────────────────────
const blockSchema = new mongoose.Schema({
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  name: { type: String, required: true, trim: true },
}, { timestamps: true });
const Block = mongoose.model('Block', blockSchema);

// ─── Floor ─────────────────────────────────────────────────────────────────
const floorSchema = new mongoose.Schema({
  block_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Block', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  floor_no: { type: Number, required: true },
}, { timestamps: true });
const Floor = mongoose.model('Floor', floorSchema);

// ─── Room Type ─────────────────────────────────────────────────────────────
const roomTypeSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  name: { type: String, required: true },       // e.g. "Single AC", "Triple Non-AC"
  default_fee: { type: Number, required: true }, // per semester/month
  amenities: [String],
}, { timestamps: true });
const RoomType = mongoose.model('RoomType', roomTypeSchema);

// ─── Room ──────────────────────────────────────────────────────────────────
const roomSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
  block_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Block', required: true },
  floor_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Floor', required: true },
  room_type_id: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomType' },
  room_number: { type: String, required: true },
  capacity: { type: Number, default: 1 },
  occupied: { type: Number, default: 0 },
  status: { type: String, enum: ['available', 'full', 'maintenance', 'reserved'], default: 'available' },
  amenities: [String],
  floor_no: { type: Number },
}, { timestamps: true });
const Room = mongoose.model('Room', roomSchema);

// ─── Bed ───────────────────────────────────────────────────────────────────
const bedSchema = new mongoose.Schema({
  room_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  bed_label: { type: String, required: true }, // e.g., "A", "B", "1", "2"
  occupied: { type: Boolean, default: false },
}, { timestamps: true });
const Bed = mongoose.model('Bed', bedSchema);

module.exports = { Campus, Hostel, Block, Floor, RoomType, Room, Bed };
