const mongoose = require('mongoose');

/**
 * MonthlyBillTemplate — stores the fixed fee rates for each college.
 * These are the charges that appear on every monthly bill.
 * College admin configures once, used to auto-generate monthly bills.
 */
const monthlyBillTemplateSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true, unique: true },

  // Fixed charges (same for all students every month)
  HCE_common_expense:      { type: Number, default: 1 },      // ₹1
  HEC_establishment:       { type: Number, default: 300 },    // ₹300
  HSW_staff_wages:         { type: Number, default: 398 },    // ₹398
  HELC_electricity:        { type: Number, default: 218 },    // ₹218
  HTC_telephone:           { type: Number, default: 0 },      // ₹0 usually

  // Variable charges — configured
  HMCH_mess_charge_per_day: { type: Number, default: 76 },   // ₹76/day

  // Room rent rates by tier (admin configures these)
  room_rent_tiers: [{
    label:  { type: String },   // e.g. "Standard", "Senior", "Old Block"
    amount: { type: Number },   // e.g. 1500
  }],

  // Bill remittance rules
  last_date_without_fine: { type: Number, default: 25 },  // day of month
  last_date_with_fine:    { type: Number, default: 31 },
  late_fine_per_day:      { type: Number, default: 0 },

  updated_at: { type: Date, default: Date.now },
}, { timestamps: true });

const MonthlyBillTemplate = mongoose.model('MonthlyBillTemplate', monthlyBillTemplateSchema);

/**
 * MonthlyBill — stores one generated bill record per student per month.
 * This powers the "Monthly Bill Report" (like the PDF shown).
 */
const monthlyBillSchema = new mongoose.Schema({
  college_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true },
  student_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  hostel_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel' },

  month:       { type: Number, required: true },  // 1–12
  year:        { type: Number, required: true },
  month_label: { type: String },   // "January 2026"

  // All charge fields matching the bill columns
  attendance:  { type: Number, default: 0 },
  HEF_extra_fine:      { type: Number, default: 0 },
  HCE_common_expense:  { type: Number, default: 0 },
  HEC_establishment:   { type: Number, default: 0 },
  HMCH_mess_charge:    { type: Number, default: 0 },
  HGCH_guest_charge:   { type: Number, default: 0 },
  HTC_telephone:       { type: Number, default: 0 },
  HRR_room_rent:       { type: Number, default: 0 },
  HSW_staff_wages:     { type: Number, default: 0 },
  HELC_electricity:    { type: Number, default: 0 },
  total:               { type: Number, default: 0 },
  laundry_amount:      { type: Number, default: 0 },
  laundry_request_ids: { type: [mongoose.Schema.Types.ObjectId], default: undefined },

  // Payment status
  paid:          { type: Boolean, default: false },
  paid_at:       { type: Date },
  invoice_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice' },  // linked Razorpay invoice

  // Generation metadata
  generated_by:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  generated_at:  { type: Date, default: Date.now },

}, { timestamps: true });

// Unique bill per student per month/year
monthlyBillSchema.index({ student_id: 1, month: 1, year: 1 }, { unique: true });
monthlyBillSchema.index({ college_id: 1, month: 1, year: 1 });
monthlyBillSchema.index({ laundry_request_ids: 1 }, { unique: true, sparse: true });

const MonthlyBill = mongoose.model('MonthlyBill', monthlyBillSchema);

module.exports = { MonthlyBillTemplate, MonthlyBill };
