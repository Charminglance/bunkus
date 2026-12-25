const express = require('express');
const router = express.Router();
const { protect, authorize, tenantGuard } = require('../middleware/auth');
const { Student } = require('../models/Student');
const { DailyAttendance, LeaveRequest } = require('../models/Attendance');
const { Invoice, Transaction, Complaint } = require('../models/Operations');
const { Room } = require('../models/Infrastructure');
const mongoose = require('mongoose');

router.use(protect, tenantGuard, authorize('super_admin', 'college_admin', 'warden'));

const aggregateScope = req => req.college_id ? { college_id: new mongoose.Types.ObjectId(req.college_id) } : {};

function throughDay(date) {
  const end = new Date(date);
  end.setUTCDate(end.getUTCDate() + 1);
  return end;
}

// ── Room occupancy report ────────────────────────────────────────────────────
router.get('/room-occupancy', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;
    const rooms = await Room.find(filter)
      .populate('block_id', 'name')
      .populate('floor_id', 'floor_no')
      .populate('hostel_id', 'name')
      .populate('room_type_id', 'name');
    const total = rooms.reduce((a, r) => a + r.capacity, 0);
    const occupied = rooms.reduce((a, r) => a + r.occupied, 0);
    res.json({ success: true, data: { rooms, summary: { total, occupied, vacant: total - occupied, occupancyRate: total ? ((occupied / total) * 100).toFixed(1) : 0 } } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Fee collection report ────────────────────────────────────────────────────
router.get('/fee-collection', async (req, res) => {
  try {
    const filter = aggregateScope(req);
    if (req.query.start_date && req.query.end_date) {
      filter.createdAt = { $gte: new Date(req.query.start_date), $lt: throughDay(req.query.end_date) };
    }
    const [txns, invoices] = await Promise.all([
      Transaction.aggregate([
        { $match: { ...filter, status: 'success' } },
        { $group: { _id: '$method', total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]),
      Invoice.aggregate([
        { $match: filter },
        { $group: { _id: '$status', total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ])
    ]);
    res.json({ success: true, data: { txns, invoices } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Attendance report ────────────────────────────────────────────────────────
router.get('/attendance', async (req, res) => {
  try {
    const filter = aggregateScope(req);
    const date = req.query.date || new Date().toISOString().split('T')[0];
    filter.date = req.query.start_date && req.query.end_date
      ? { $gte: req.query.start_date, $lte: req.query.end_date } : date;
    if (req.query.hostel_id) filter.hostel_id = new mongoose.Types.ObjectId(req.query.hostel_id);
    const records = await DailyAttendance.aggregate([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    res.json({ success: true, data: records });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Leave report ─────────────────────────────────────────────────────────────
router.get('/leaves', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.start_date) filter.start_datetime = { $gte: new Date(req.query.start_date) };
    if (req.query.end_date) filter.start_datetime = { ...filter.start_datetime, $lt: throughDay(req.query.end_date) };
    if (req.query.leave_type) filter.leave_type = req.query.leave_type;
    const leaves = await LeaveRequest.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name' }, select: 'reg_no user_id' })
      .sort({ createdAt: -1 });
    const summary = {
      total: leaves.length,
      approved: leaves.filter(l => l.status === 'approved').length,
      rejected: leaves.filter(l => l.status === 'rejected').length,
      pending: leaves.filter(l => l.status === 'pending').length,
      lateReturns: leaves.filter(l => l.late_return).length,
    };
    res.json({ success: true, data: { leaves, summary } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Complaint report ─────────────────────────────────────────────────────────
router.get('/complaints', async (req, res) => {
  try {
    const filter = aggregateScope(req);
    const byCategory = await Complaint.aggregate([
      { $match: filter },
      { $group: { _id: '$category', count: { $sum: 1 }, urgent: { $sum: { $cond: [{ $eq: ['$priority', 'urgent'] }, 1, 0] } } } },
      { $sort: { count: -1 } }
    ]);
    const avgRating = await Complaint.aggregate([
      { $match: { ...filter, rating: { $exists: true } } },
      { $group: { _id: null, avg: { $avg: '$rating' } } }
    ]);
    const avgTime = await Complaint.aggregate([
      { $match: { ...filter, status: 'resolved', resolved_at: { $exists: true } } },
      { $project: { hrs: { $divide: [{ $subtract: ['$resolved_at', '$createdAt'] }, 3600000] } } },
      { $group: { _id: null, avg: { $avg: '$hrs' } } }
    ]);
    res.json({ success: true, data: { byCategory, avgRating: avgRating[0]?.avg || 0, avgResolutionHours: avgTime[0]?.avg?.toFixed(1) || 0 } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Student count per department ─────────────────────────────────────────────
router.get('/students-by-dept', async (req, res) => {
  try {
    const filter = { ...aggregateScope(req), is_active: true };
    const data = await Student.aggregate([
      { $match: filter },
      { $group: { _id: '$department', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    res.json({ success: true, data });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
