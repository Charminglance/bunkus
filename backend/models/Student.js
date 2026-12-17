const mongoose = require('mongoose');

// ─── Student ───────────────────────────────────────────────────────────────
const studentSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  reg_no: { type: String, required: true, unique: true, trim: true },
  hostel_admission_no: { type: String, trim: true },  // e.g. MESCEKT18133
  course: { type: String },
  department: { type: String },
  year: { type: String },
  blood_group: { type: String, enum: ['A+','A-','B+','B-','AB+','AB-','O+','O-','unknown'] },
  dob: { type: Date },
  address: { type: String },
  city: { type: String },
  state: { type: String },
  pincode: { type: String },
  admission_date: { type: Date },
  qr_code: { type: String },  // base64 or URL for QR
  hostel_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },
  room_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  bed_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed' },
  is_active: { type: Boolean, default: true },
}, { timestamps: true });
const Student = mongoose.model('Student', studentSchema);

// ─── Parent ────────────────────────────────────────────────────────────────
const parentSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  name: { type: String, required: true },
  relation: { type: String, enum: ['father','mother','guardian'], default: 'father' },
  phone: { type: String },
  email: { type: String },
  occupation: { type: String },
  login_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // if parent has login
}, { timestamps: true });
const Parent = mongoose.model('Parent', parentSchema);

// ─── Emergency Contact ──────────────────────────────────────────────────────
const emergencyContactSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  name: { type: String, required: true },
  relation: { type: String },
  phone: { type: String, required: true },
}, { timestamps: true });
const EmergencyContact = mongoose.model('EmergencyContact', emergencyContactSchema);

// ─── Student Document ───────────────────────────────────────────────────────
const studentDocSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  doc_type: { type: String, required: true }, // 'aadhaar', 'photo', 'transfer_cert', etc.
  file_path: { type: String, required: true },
  original_name: { type: String },
  uploaded_at: { type: Date, default: Date.now },
}, { timestamps: true });
const StudentDocument = mongoose.model('StudentDocument', studentDocSchema);

// ─── Student Medical ────────────────────────────────────────────────────────
const studentMedicalSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  condition_summary: { type: String },
  allergies: [String],
  medications: [String],
  insurance_no: { type: String },
  doctor_name: { type: String },
  doctor_phone: { type: String },
  mobility_issue: { type: Boolean, default: false },
  has_disability: { type: Boolean, default: false },
}, { timestamps: true });
const StudentMedical = mongoose.model('StudentMedical', studentMedicalSchema);

// ─── Disciplinary Record ────────────────────────────────────────────────────
const disciplinarySchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  date_of_incident: { type: Date, required: true },
  description: { type: String, required: true },
  severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'low' },
  action_taken: { type: String },
  recorded_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
const DisciplinaryRecord = mongoose.model('DisciplinaryRecord', disciplinarySchema);

module.exports = { Student, Parent, EmergencyContact, StudentDocument, StudentMedical, DisciplinaryRecord };
