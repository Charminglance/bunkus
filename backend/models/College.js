const mongoose = require('mongoose');

const collegeSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  subdomain: { type: String, required: true, unique: true, lowercase: true, trim: true },
  address: { type: String },
  phone: { type: String },
  email: { type: String },
  logo: { type: String },
  settings: {
    currency: { type: String, default: 'INR' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    academic_year_start: { type: String, default: 'June' },
    enable_parent_portal: { type: Boolean, default: true },
    enable_qr_attendance: { type: Boolean, default: true },
    attendance_grace_minutes: { type: Number, default: 15 },
    night_curfew_time: { type: String, default: '22:00' },
    morning_roll_call: { type: String, default: '06:30' },
  },
  payments: {
    razorpay_enabled: { type: Boolean, default: false },
    razorpay_key_id: { type: String, trim: true },
    razorpay_key_secret_enc: { type: String, select: false },
    razorpay_webhook_secret_enc: { type: String, select: false },
    updated_at: { type: Date },
  },
  is_active: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('College', collegeSchema);
