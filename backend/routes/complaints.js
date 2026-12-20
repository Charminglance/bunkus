const express = require('express');
const router  = express.Router();
const { Complaint } = require('../models/Operations');
const { Student }   = require('../models/Student');
const User          = require('../models/User');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');
const { requireCompleteProfile } = require('../middleware/profile');
const upload = require('../middleware/upload');
const { notify }           = require('../utils/notify');
const { analyseComplaint } = require('../utils/aiEngine');

router.use(protect, tenantGuard);

const AUTO_PRIORITY = {
  harassment: 'urgent', security: 'urgent',
  electrical: 'high',   plumbing: 'high',
  maintenance: 'medium', food: 'medium',
  cleanliness: 'low',    other: 'low',
};

router.get('/', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.status)   filter.status   = req.query.status;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.priority) filter.priority = req.query.priority;
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;
    if (req.user.user_type === 'student') {
      const s = await Student.findOne({ user_id: req.user._id });
      if (!s) return res.json({ success: true, data: [] });
      filter.student_id = s._id;
    }
    if (req.user.user_type === 'staff') {
      // Staff only see complaints about their area
      filter.category = req.query.category;
    }
    const complaints = await Complaint.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name phone' }, select: 'reg_no user_id room_id' })
      .populate('assigned_to', 'name')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: complaints });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/', requireCompleteProfile, upload.complaint.array('images', 3), async (req, res) => {
  try {
    let student_id = req.body.student_id;
    if (req.user.user_type === 'student') {
      const s = await Student.findOne({ user_id: req.user._id });
      if (!s) return res.status(400).json({ success: false, message: 'Your student profile is not linked. Contact the warden to fix this.' });
      student_id = s._id;
    }
    const student = await Student.findOne({ _id: student_id, ...collegeScope(req) });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    const images   = (req.files || []).map(upload.relativePath);
    const priority = AUTO_PRIORITY[req.body.category] || 'medium';

    const complaint = await Complaint.create({
      student_id, college_id: student.college_id, hostel_id: student.hostel_id,
      category: req.body.category, title: req.body.title,
      description: req.body.description, priority, images,
    });

    // Check whether the complaint needs escalation.
    const aiResult = await analyseComplaint(complaint);

    // Notify wardens (if not already done by AI for urgent)
    if (aiResult.priority !== 'urgent') {
      const wardens = await User.find({ college_id: student.college_id, user_type: { $in: ['warden','college_admin'] }, is_active: true }).select('_id');
      for (const w of wardens) {
        await notify({ to_user: w._id, college_id: student.college_id, from_user: req.user._id, type: 'complaint_raised', title: `New ${req.body.category} complaint`, body: `"${req.body.title}" raised by ${student.reg_no}. Priority: ${aiResult.priority}`, link: '/complaints' });
      }
    }

    res.status(201).json({ success: true, data: complaint, ai: aiResult });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id', authorize('warden', 'mess_admin', 'staff', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const update = { ...req.body };
    // Never let an update move a complaint to another college or student.
    delete update.college_id; delete update.student_id;
    if (req.body.status === 'resolved') update.resolved_at = new Date();
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const complaint = await Complaint.findOneAndUpdate({ _id: req.params.id, ...scope }, update, { new: true })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: '_id name' } });
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });

    if (req.body.status === 'resolved' && complaint?.student_id?.user_id) {
      await notify({ to_user: complaint.student_id.user_id._id, from_user: req.user._id, type: 'complaint_resolved', title: 'Complaint resolved', body: `Your complaint "${complaint.title}" has been resolved. Please rate the resolution.`, link: '/complaints' });
    }

    res.json({ success: true, data: complaint });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id/rate', authorize('student'), async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not linked' });
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }
    const complaint = await Complaint.findOneAndUpdate(
      { _id: req.params.id, student_id: student._id },
      { rating },
      { new: true }
    );
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
    res.json({ success: true, data: complaint });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/stats/summary', authorize('warden','college_admin','super_admin','mess_admin'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    const [byStatus, byCategory, avgTime] = await Promise.all([
      Complaint.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Complaint.aggregate([{ $match: filter }, { $group: { _id: '$category', count: { $sum: 1 }, urgent: { $sum: { $cond: [{ $eq: ['$priority','urgent'] },1,0] } } } }]),
      Complaint.aggregate([{ $match: { ...filter, status: 'resolved', resolved_at: { $exists: true } } }, { $project: { hrs: { $divide: [{ $subtract: ['$resolved_at','$createdAt'] }, 3600000] } } }, { $group: { _id: null, avg: { $avg: '$hrs' } } }]),
    ]);
    res.json({ success: true, data: { byStatus, byCategory, avgResolutionHours: avgTime[0]?.avg?.toFixed(1) || 0 } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
