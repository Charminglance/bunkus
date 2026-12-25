const express = require('express');
const router = express.Router();
const College = require('../models/College');
const User = require('../models/User');
const { StaffProfile } = require('../models/Extras');
const { protect, authorize } = require('../middleware/auth');
const { baseDomain, isCollegeSubdomain, normalizeSubdomain } = require('../utils/collegePortal');
const { encryptSecret } = require('../utils/cryptoBox');

const collegeRoles = new Set(['college_admin', 'warden', 'mess_admin', 'security_guard', 'staff', 'student']);
const profileFields = ['name', 'address', 'phone', 'email', 'logo'];
const settingFields = [
  'currency', 'timezone', 'academic_year_start', 'enable_parent_portal',
  'enable_qr_attendance', 'attendance_grace_minutes', 'night_curfew_time', 'morning_roll_call',
];

function invalidSubdomain(res) {
  return res.status(400).json({
    success: false,
    message: 'Choose an available subdomain using 1–63 letters, numbers or hyphens. Start and end with a letter or number.',
  });
}

function respondToWriteError(res, err) {
  if (err.code === 11000) return res.status(409).json({ success: false, message: 'Subdomain or email already exists' });
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Check the required fields and their values.' });
  }
  return res.status(500).json({ success: false, message: 'Could not save the college details.' });
}

function requireCollegeAccess(req, res, next) {
  if (req.user.user_type === 'super_admin' || String(req.user.college_id) === req.params.id) return next();
  return res.status(403).json({ success: false, message: 'Not authorized for this college' });
}

router.use(protect);

router.get('/', authorize('super_admin'), async (req, res, next) => {
  try {
    const colleges = await College.find().sort({ createdAt: -1 });
    res.json({ success: true, data: colleges, portal_base_domain: baseDomain() });
  } catch (err) { next(err); }
});

router.post('/', authorize('super_admin'), async (req, res) => {
  const { name, address, phone, email, adminName, adminEmail, adminPassword, settings } = req.body;
  const subdomain = normalizeSubdomain(req.body.subdomain);
  if (!isCollegeSubdomain(subdomain)) return invalidSubdomain(res);
  const college = new College({ name, subdomain, address, phone, email, settings });
  const adminUser = new User({
    college_id: college._id,
    name: adminName,
    email: adminEmail,
    password: adminPassword,
    user_type: 'college_admin',
  });

  try {
    await adminUser.validate();
    await college.save();
  } catch (err) {
    return respondToWriteError(res, err);
  }

  try {
    await adminUser.save();
    res.status(201).json({
      success: true,
      data: { college, adminUser: { _id: adminUser._id, name: adminUser.name, email: adminUser.email } },
    });
  } catch (err) {
    // The production server can use standalone MongoDB. Compensate if the admin write fails.
    try {
      if (!await User.exists({ _id: adminUser._id })) await college.deleteOne();
    } catch (cleanupError) {
      console.error('College provisioning cleanup failed:', String(college._id), cleanupError.message);
    }
    return respondToWriteError(res, err);
  }
});

router.use('/:id', authorize('super_admin', 'college_admin'), requireCollegeAccess);

router.get('/:id', async (req, res, next) => {
  try {
    const college = await College.findById(req.params.id);
    if (!college) return res.status(404).json({ success: false, message: 'College not found' });
    return res.json({ success: true, data: college });
  } catch (err) { return next(err); }
});

router.put('/:id', async (req, res) => {
  const updates = {};
  for (const field of profileFields) {
    if (Object.hasOwn(req.body, field)) updates[field] = req.body[field];
  }
  for (const field of settingFields) {
    if (Object.hasOwn(req.body.settings || {}, field)) updates['settings.' + field] = req.body.settings[field];
  }
  if (req.user.user_type === 'super_admin') {
    if (typeof req.body.is_active === 'boolean') updates.is_active = req.body.is_active;
    if (Object.hasOwn(req.body, 'subdomain')) {
      const subdomain = normalizeSubdomain(req.body.subdomain);
      if (!isCollegeSubdomain(subdomain)) return invalidSubdomain(res);
      updates.subdomain = subdomain;
    }
  } else if (Object.hasOwn(req.body, 'subdomain') || Object.hasOwn(req.body, 'is_active')) {
    return res.status(403).json({ success: false, message: 'Only a super admin can change the portal address or status' });
  }
  try {
    const college = await College.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!college) return res.status(404).json({ success: false, message: 'College not found' });
    return res.json({ success: true, data: college });
  } catch (err) { return respondToWriteError(res, err); }
});

router.get('/:id/users', async (req, res, next) => {
  try {
    const users = await User.find({ college_id: req.params.id }).select('-password -password_reset_token -password_reset_expires');
    res.json({ success: true, data: users });
  } catch (err) { next(err); }
});

router.post('/:id/users', async (req, res) => {
  let user;
  try {
    const { name, email, password, phone, user_type, designation, department, location, location_type, working_hours } = req.body;
    if (!collegeRoles.has(user_type)) {
      return res.status(400).json({ success: false, message: 'Choose a college user role' });
    }
    if (!await College.exists({ _id: req.params.id })) {
      return res.status(404).json({ success: false, message: 'College not found' });
    }
    user = await User.create({ college_id: req.params.id, name, email, password, phone, user_type });
    let staffProfile = null;
    if (user_type === 'staff') {
      staffProfile = await StaffProfile.create({
        user_id: user._id,
        college_id: req.params.id,
        designation: (designation || '').trim() || 'Staff Member',
        department: (department || '').trim() || undefined,
        location: (location || '').trim() || 'Hostel Office',
        location_type: location_type || 'other',
        working_hours: (working_hours || '').trim() || undefined,
      });
    }
    return res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        user_type: user.user_type,
        ...(staffProfile ? { staff_profile: staffProfile } : {}),
      },
    });
  } catch (err) {
    if (user?._id) await User.deleteOne({ _id: user._id });
    return respondToWriteError(res, err);
  }
});

router.get('/:id/payments', async (req, res, next) => {
  try {
    const college = await College.findById(req.params.id)
      .select('subdomain payments.razorpay_enabled payments.razorpay_key_id payments.razorpay_key_secret_enc payments.razorpay_webhook_secret_enc payments.updated_at')
      .lean();
    if (!college) return res.status(404).json({ success: false, message: 'College not found' });
    const domain = baseDomain();
    const origin = domain === 'localhost' ? 'http://localhost:5000' : `https://${college.subdomain}.${domain}`;
    res.json({
      success: true,
      data: {
        razorpay_enabled: Boolean(college.payments?.razorpay_enabled),
        razorpay_key_id: college.payments?.razorpay_key_id || '',
        has_key_secret: Boolean(college.payments?.razorpay_key_secret_enc),
        has_webhook_secret: Boolean(college.payments?.razorpay_webhook_secret_enc),
        webhook_url: `${origin}/api/fees/webhooks/razorpay/${college._id}`,
        updated_at: college.payments?.updated_at || null,
      },
    });
  } catch (err) { next(err); }
});

router.put('/:id/payments', async (req, res) => {
  try {
    const { razorpay_enabled, razorpay_key_id, razorpay_key_secret, razorpay_webhook_secret } = req.body;
    const college = await College.findById(req.params.id)
      .select('subdomain payments.razorpay_enabled payments.razorpay_key_id payments.razorpay_key_secret_enc payments.razorpay_webhook_secret_enc');
    if (!college) return res.status(404).json({ success: false, message: 'College not found' });

    const enabled = Boolean(razorpay_enabled);
    const keyId = typeof razorpay_key_id === 'string' ? razorpay_key_id.trim() : (college.payments?.razorpay_key_id || '');
    const keySecretInput = typeof razorpay_key_secret === 'string' ? razorpay_key_secret.trim() : '';
    const webhookSecretInput = typeof razorpay_webhook_secret === 'string' ? razorpay_webhook_secret.trim() : '';

    if (keyId && !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId)) {
      return res.status(400).json({ success: false, message: 'Key ID must start with rzp_test_ or rzp_live_.' });
    }
    const nextKeySecretEnc = keySecretInput
      ? encryptSecret(keySecretInput)
      : college.payments?.razorpay_key_secret_enc;
    const nextWebhookSecretEnc = webhookSecretInput
      ? encryptSecret(webhookSecretInput)
      : college.payments?.razorpay_webhook_secret_enc;

    if (enabled && (!keyId || !nextKeySecretEnc)) {
      return res.status(400).json({ success: false, message: 'Enter both Razorpay Key ID and Key Secret before enabling online payments.' });
    }

    college.payments = {
      razorpay_enabled: enabled,
      razorpay_key_id: keyId || undefined,
      razorpay_key_secret_enc: nextKeySecretEnc || undefined,
      razorpay_webhook_secret_enc: nextWebhookSecretEnc || undefined,
      updated_at: new Date(),
    };
    await college.save();

    const domain = baseDomain();
    const origin = domain === 'localhost' ? 'http://localhost:5000' : `https://${college.subdomain}.${domain}`;
    res.json({
      success: true,
      data: {
        razorpay_enabled: college.payments.razorpay_enabled,
        razorpay_key_id: college.payments.razorpay_key_id || '',
        has_key_secret: Boolean(college.payments.razorpay_key_secret_enc),
        has_webhook_secret: Boolean(college.payments.razorpay_webhook_secret_enc),
        webhook_url: `${origin}/api/fees/webhooks/razorpay/${college._id}`,
        updated_at: college.payments.updated_at,
      },
    });
  } catch (err) {
    return respondToWriteError(res, err);
  }
});

module.exports = router;
