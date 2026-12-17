const express = require('express');
const router  = express.Router();
const { MonthlyFeedback } = require('../models/NewModels');
const { Student }  = require('../models/Student');
const { protect, authorize, tenantGuard } = require('../middleware/auth');
const { requireCompleteProfile } = require('../middleware/profile');

router.use(protect, tenantGuard);

// Submit monthly feedback
router.post('/', authorize('student'), requireCompleteProfile, async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not linked' });

    const { month, year } = req.body;
    if (!month || !year) return res.status(400).json({ success: false, message: 'month and year required' });

    const feedback = await MonthlyFeedback.findOneAndUpdate(
      { student_id: student._id, month: parseInt(month), year: parseInt(year) },
      {
        student_id:  student._id,
        college_id:  student.college_id,
        hostel_id:   student.hostel_id,
        month:       parseInt(month),
        year:        parseInt(year),
        rating_mess:         req.body.rating_mess,
        rating_cleanliness:  req.body.rating_cleanliness,
        rating_maintenance:  req.body.rating_maintenance,
        rating_security:     req.body.rating_security,
        rating_overall:      req.body.rating_overall,
        comments_mess:        req.body.comments_mess,
        comments_cleanliness: req.body.comments_cleanliness,
        comments_maintenance: req.body.comments_maintenance,
        general_feedback:     req.body.general_feedback,
        suggestion:           req.body.suggestion,
        is_anonymous:         req.body.is_anonymous || false,
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: feedback });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Get my feedback
router.get('/my', authorize('student'), async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.json({ success: true, data: [] });
    const feedbacks = await MonthlyFeedback.find({ student_id: student._id }).sort({ year: -1, month: -1 });
    res.json({ success: true, data: feedbacks });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Get all feedbacks (warden/admin)
router.get('/', authorize('warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const filter = { college_id: req.college_id };
    if (req.query.month) filter.month = parseInt(req.query.month);
    if (req.query.year)  filter.year  = parseInt(req.query.year);
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;

    const feedbacks = await MonthlyFeedback.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name' }, select: 'reg_no user_id' })
      .sort({ createdAt: -1 });

    // Aggregate averages
    const avgs = await MonthlyFeedback.aggregate([
      { $match: filter },
      { $group: {
        _id: null,
        avg_mess:         { $avg: '$rating_mess' },
        avg_cleanliness:  { $avg: '$rating_cleanliness' },
        avg_maintenance:  { $avg: '$rating_maintenance' },
        avg_security:     { $avg: '$rating_security' },
        avg_overall:      { $avg: '$rating_overall' },
        count:            { $sum: 1 },
      }}
    ]);

    res.json({ success: true, data: feedbacks, averages: avgs[0] || {} });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
