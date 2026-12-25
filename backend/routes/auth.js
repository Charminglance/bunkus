const express = require('express');
const router = express.Router();
const { isEmail, normalizeEmail } = require('validator');
const User = require('../models/User');
const { Student } = require('../models/Student');
const { protect } = require('../middleware/auth');
const { canAccessCollegePortal } = require('../utils/collegePortal');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { password } = req.body;
    const input = req.body.identifier ?? req.body.email;
    const identifier = typeof input === 'string' ? input.trim() : '';
    let user;
    if (typeof password !== 'string' || !password || identifier.length > 254) {
      return res.status(400).json({ success: false, message: 'Enter an email or admission number and password.' });
    }
    if (isEmail(identifier)) {
      const email = identifier.toLowerCase();
      user = await User.findOne({ email }).select('+password');
      // Keep accepting older normalized addresses, including existing Gmail aliases.
      const legacy = normalizeEmail(email);
      if (!user && legacy && legacy !== email) user = await User.findOne({ email: legacy }).select('+password');
    } else if (/^[a-z0-9-]{2,32}$/i.test(identifier)) {
      const admission = new RegExp('^' + identifier + '$', 'i');
      const scope = req.portalCollege ? { college_id: req.portalCollege._id } : {};
      const matches = await Student.find({ ...scope, is_active: true, hostel_admission_no: admission })
        .select('user_id college_id').limit(2).lean();
      if (matches.length === 1) {
        const student = matches[0];
        user = await User.findOne({ _id: student.user_id, college_id: student.college_id, user_type: 'student' }).select('+password');
      } else if (matches.length > 1 && !req.portalCollege) {
        return res.status(400).json({ success: false, message: 'Use your college’s sign-in page for this admission number.' });
      }
    }
    if (!user || !user.is_active)
      return res.status(401).json({ success: false, message: 'Invalid credentials or account disabled' });

    const isMatch = await user.matchPassword(password);
    if (!isMatch)
      return res.status(401).json({ success: false, message: 'Invalid credentials' });

    if (!await canAccessCollegePortal(req, user)) {
      const message = req.isPlatformPortal
        ? 'Sign in at your college’s Bunkus portal.'
        : 'This account cannot access this college portal';
      return res.status(403).json({ success: false, message });
    }

    user.last_login = new Date();
    await user.save({ validateBeforeSave: false });

    const collegeId = user.college_id;
    await user.populate('college_id', 'name');

    const token = user.generateToken();
    res.json({
      success: true,
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email?.endsWith('@mesce.lh') ? undefined : user.email,
        user_type: user.user_type,
        college_id: collegeId,
        college_name: user.college_id?.name,
        avatar: user.avatar,
        must_change_password: Boolean(user.must_change_password),
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password -password_reset_token -password_reset_expires')
      .populate('college_id', 'name subdomain logo settings');
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/auth/change-password
router.put('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    }
    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) return res.status(400).json({ success: false, message: 'Current password incorrect' });
    user.password = newPassword;
    user.must_change_password = false;
    user.session_version += 1;
    await user.save();
    res.json({ success: true, message: 'Password updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/auth/profile
router.put('/profile', protect, async (req, res) => {
  try {
    const { name, phone } = req.body;
    const user = await User.findByIdAndUpdate(req.user._id, { name, phone }, { new: true })
      .select('-password -password_reset_token -password_reset_expires');
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
