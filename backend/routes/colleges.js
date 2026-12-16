const express = require('express');
const router = express.Router();
const College = require('../models/College');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');

// All college routes protected
router.use(protect);

// GET all colleges (super_admin only)
router.get('/', authorize('super_admin'), async (req, res) => {
  try {
    const colleges = await College.find().sort({ createdAt: -1 });
    res.json({ success: true, data: colleges });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST create college + college admin
router.post('/', authorize('super_admin'), async (req, res) => {
  try {
    const { name, subdomain, address, phone, email, adminName, adminEmail, adminPassword, settings } = req.body;

    // Create college
    const college = await College.create({ name, subdomain, address, phone, email, settings });

    // Create college admin user
    const adminUser = await User.create({
      college_id: college._id,
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      user_type: 'college_admin',
    });

    res.status(201).json({ success: true, data: { college, adminUser } });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ success: false, message: 'Subdomain or email already exists' });
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET single college
router.get('/:id', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const college = await College.findById(req.params.id);
    if (!college) return res.status(404).json({ success: false, message: 'College not found' });
    res.json({ success: true, data: college });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT update college
router.put('/:id', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const college = await College.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    res.json({ success: true, data: college });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET college users
router.get('/:id/users', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const users = await User.find({ college_id: req.params.id }).select('-password');
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST create user within college
router.post('/:id/users', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const { name, email, password, phone, user_type } = req.body;
    const user = await User.create({ college_id: req.params.id, name, email, password, phone, user_type });
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ success: false, message: 'Email already exists' });
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
