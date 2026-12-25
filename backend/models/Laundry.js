const mongoose = require('mongoose');
const { Schema } = mongoose;
const ref = (model, required = true) => ({ type: Schema.Types.ObjectId, ref: model, required });
const money = { type: Number, min: 0, max: 1000000, validate: Number.isSafeInteger };

const laundryRequestSchema = new Schema({
  college_id: ref('College'),
  student_id: ref('Student'),
  student_name: { type: String, required: true },
  hostel_id: ref('Hostel'),
  hostel_name: { type: String, required: true },
  room_id: ref('Room'),
  room_number: { type: String, required: true },
  bucket_tag: { type: String, required: true, maxlength: 24 },
  max_charge_paise: money,
  status: { type: String, enum: ['requested', 'picked_up', 'returned', 'cancelled'], default: 'requested' },
  is_open: { type: Boolean, default: true },
  worker_id: ref('User', false),
  picked_up_at: Date,
  returned_at: Date,
  returned_period: String,
  charge_paise: money,
  worker_paise: money,
  note: { type: String, maxlength: 240 },
  dispute_status: { type: String, enum: ['none', 'open', 'resolved'], default: 'none' },
  dispute_reason: { type: String, maxlength: 240 },
  resolution: { type: String, maxlength: 240 },
  resolved_by: ref('User', false),
  resolved_at: Date,
  review_until: Date,
  finalized_at: Date,
}, { timestamps: true });

laundryRequestSchema.index({ college_id: 1, student_id: 1 }, {
  unique: true, partialFilterExpression: { is_open: true },
});
laundryRequestSchema.index({ college_id: 1, hostel_id: 1, bucket_tag: 1 }, {
  unique: true, partialFilterExpression: { is_open: true },
});
laundryRequestSchema.index({ college_id: 1, hostel_id: 1, status: 1, createdAt: 1 });
laundryRequestSchema.index({ college_id: 1, worker_id: 1, returned_period: 1 });

const laundryAssignmentSchema = new Schema({
  college_id: ref('College'),
  worker_id: ref('User'),
  hostel_id: ref('Hostel'),
}, { timestamps: true });

laundryAssignmentSchema.index({ college_id: 1, worker_id: 1 }, { unique: true });

const laundryPayoutSchema = new Schema({
  college_id: ref('College'),
  worker_id: ref('User'),
  returned_period: { type: String, required: true },
  request_ids: { type: [Schema.Types.ObjectId], required: true },
  amount_paise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  reference: { type: String, required: true, maxlength: 100 },
  recorded_by: ref('User'),
}, { timestamps: true });

laundryPayoutSchema.index({ request_ids: 1 }, { unique: true });
laundryPayoutSchema.index({ college_id: 1, returned_period: 1 });

module.exports = {
  LaundryRequest: mongoose.model('LaundryRequest', laundryRequestSchema),
  LaundryAssignment: mongoose.model('LaundryAssignment', laundryAssignmentSchema),
  LaundryPayout: mongoose.model('LaundryPayout', laundryPayoutSchema),
};
