const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  college_id: { type: mongoose.Schema.Types.ObjectId, ref: 'College' },
  name: { type: String, required: true, trim: true },
  email: { type: String, required() { return this.user_type !== 'student'; }, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 6 },
  phone: { type: String, trim: true },
  user_type: {
    type: String,
    enum: ['super_admin', 'college_admin', 'warden', 'mess_admin', 'staff', 'student', 'security_guard'],
    required: true
  },
  avatar: { type: String },
  is_active: { type: Boolean, default: true },
  last_login: { type: Date },
  session_version: { type: Number, default: 0 },
  must_change_password: { type: Boolean, default: false },
  password_reset_token: String,
  password_reset_expires: Date,
}, { timestamps: true });

userSchema.index({ email: 1 }, { unique: true, sparse: true, name: 'email_if_set' });

userSchema.statics.ensureOptionalStudentEmail = async function () {
  await this.createIndexes();
  const indexes = await this.collection.indexes();
  const legacy = indexes.find(index => index.name === 'email_1' && index.unique && index.key.email === 1 && !index.sparse);
  if (legacy) await this.collection.dropIndex(legacy.name);
};

// Hash password before save
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Match passwords
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Generate JWT
userSchema.methods.generateToken = function () {
  const jwt = require('jsonwebtoken');
  return jwt.sign({ id: this._id, session_version: this.session_version }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '7d' });
};

module.exports = mongoose.model('User', userSchema);
