const express = require('express');
const router = express.Router();
const { Notification } = require('../models/Extras');
const { protect } = require('../middleware/auth');

router.use(protect);

// GET my notifications (paginated)
router.get('/', async (req, res) => {
  try {
    const page   = parseInt(req.query.page) || 1;
    const limit  = parseInt(req.query.limit) || 30;
    const filter = { to_user: req.user._id };
    if (req.query.unread === 'true') filter.read = false;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .populate('from_user', 'name')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ to_user: req.user._id, read: false }),
    ]);

    res.json({ success: true, data: notifications, total, unreadCount, page });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET unread count only (for polling)
router.get('/unread-count', async (req, res) => {
  try {
    const count = await Notification.countDocuments({ to_user: req.user._id, read: false });
    res.json({ success: true, count });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PUT mark one as read
router.put('/:id/read', async (req, res) => {
  try {
    await Notification.findOneAndUpdate({ _id: req.params.id, to_user: req.user._id }, { read: true });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PUT mark ALL as read
router.put('/read-all', async (req, res) => {
  try {
    await Notification.updateMany({ to_user: req.user._id, read: false }, { read: true });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE one
router.delete('/:id', async (req, res) => {
  try {
    await Notification.findOneAndDelete({ _id: req.params.id, to_user: req.user._id });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
