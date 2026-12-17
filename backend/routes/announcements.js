const express = require('express');
const router  = express.Router();
const { Announcement } = require('../models/NewModels');
const { protect, authorize, tenantGuard } = require('../middleware/auth');
const { notify }   = require('../utils/notify');
const User         = require('../models/User');
const { Student }  = require('../models/Student');

router.use(protect, tenantGuard);

// GET all announcements (filtered by role)
router.get('/', async (req, res) => {
  try {
    const filter = { college_id: req.college_id };
    if (req.query.type) filter.type = req.query.type;

    // Filter expired
    filter.$or = [{ expires_at: null }, { expires_at: { $gt: new Date() } }];

    // Students only see announcements meant for them
    if (req.user.user_type === 'student') {
      filter.visible_to = { $in: ['student', 'all'] };
    }
    if (req.query.hostel_id) {
      filter.$and = [{ $or: [{ hostel_id: req.query.hostel_id }, { hostel_id: null }] }];
    }

    const announcements = await Announcement.find(filter)
      .populate('posted_by', 'name user_type')
      .populate('hostel_id', 'name')
      .sort({ pinned: -1, createdAt: -1 })
      .limit(parseInt(req.query.limit) || 50);

    res.json({ success: true, data: announcements });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST create announcement (warden/admin only)
router.post('/', authorize('warden', 'college_admin', 'super_admin', 'mess_admin'), async (req, res) => {
  try {
    const ann = await Announcement.create({
      college_id: req.college_id,
      posted_by:  req.user._id,
      title:      req.body.title,
      body:       req.body.body,
      type:       req.body.type || 'general',
      pinned:     req.body.pinned || false,
      visible_to: req.body.visible_to || ['all'],
      hostel_id:  req.body.hostel_id || null,
      expires_at: req.body.expires_at || null,
    });

    // Notify all students
    if (req.body.notify_students !== false) {
      const students = await Student.find({ college_id: req.college_id, is_active: true })
        .populate('user_id', '_id');
      const userIds = students.map(s => s.user_id?._id).filter(Boolean);

      // Batch notify (don't await — fire and forget)
      for (const uid of userIds) {
        notify({
          to_user:   uid,
          college_id: req.college_id,
          from_user:  req.user._id,
          type:       'general',
          title:      `📢 ${req.body.type === 'urgent' ? '🚨 URGENT: ' : ''}${req.body.title}`,
          body:       req.body.body.slice(0, 200),
          link:       '/announcements',
        }).catch(() => {});
      }
    }

    res.status(201).json({ success: true, data: ann });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PUT update announcement
router.put('/:id', authorize('warden', 'college_admin', 'super_admin', 'mess_admin'), async (req, res) => {
  try {
    const ann = await Announcement.findOneAndUpdate(
      { _id: req.params.id, college_id: req.college_id },
      req.body,
      { new: true }
    );
    res.json({ success: true, data: ann });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE announcement
router.delete('/:id', authorize('warden', 'college_admin', 'super_admin', 'mess_admin'), async (req, res) => {
  try {
    await Announcement.findOneAndDelete({ _id: req.params.id, college_id: req.college_id });
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
