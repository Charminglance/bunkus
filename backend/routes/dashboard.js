const express = require('express');
const router = express.Router();
const { protect, authorize, tenantGuard } = require('../middleware/auth');
const { Student } = require('../models/Student');
const { Room } = require('../models/Infrastructure');
const { AttendanceLog, DailyAttendance, LeaveRequest } = require('../models/Attendance');
const { Invoice, Fine, Complaint, Visitor, AIFlag, MessAttendance } = require('../models/Operations');
const { RoomAllocation } = require('../models/Allocation');
const College = require('../models/College');

// Staff dashboard only. Students use their own dashboard data.
router.use(protect, tenantGuard, authorize('super_admin', 'college_admin', 'warden', 'mess_admin', 'staff', 'security_guard'));

router.get('/', async (req, res) => {
  try {
    const college_id = req.college_id;
    const today = new Date().toISOString().split('T')[0];

    if (req.user.user_type === 'super_admin') {
      const [colleges, students, rooms] = await Promise.all([
        College.countDocuments(),
        Student.countDocuments(),
        Room.countDocuments()
      ]);
      return res.json({ success: true, data: { colleges, students, rooms } });
    }

    const filter = college_id ? { college_id } : {};

    // Parallel fetch all stats
    const [
      totalStudents, activeAllocations, availableRooms, fullRooms,
      todayPresent, todayAbsent, pendingLeaves, openComplaints,
      unpaidInvoices, openFlags, todayVisitors, recentLogs
    ] = await Promise.all([
      Student.countDocuments({ ...filter, is_active: true }),
      RoomAllocation.countDocuments({ ...filter, active: true }),
      Room.countDocuments({ ...filter, status: 'available' }),
      Room.countDocuments({ ...filter, status: 'full' }),
      DailyAttendance.countDocuments({ ...filter, date: today, status: 'present' }),
      DailyAttendance.countDocuments({ ...filter, date: today, status: 'absent' }),
      LeaveRequest.countDocuments({ ...filter, status: 'pending' }),
      Complaint.countDocuments({ ...filter, status: { $in: ['open', 'assigned'] } }),
      Invoice.countDocuments({ ...filter, status: { $in: ['unpaid', 'partial'] } }),
      AIFlag.countDocuments({ ...filter, status: 'open' }),
      Visitor.countDocuments({ ...filter, time_in: { $gte: new Date(today) } }),
      AttendanceLog.find(filter).sort({ timestamp: -1 }).limit(10)
        .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name avatar' }, select: 'reg_no user_id' })
    ]);

    // Recent complaints
    const recentComplaints = await Complaint.find(filter)
      .sort({ createdAt: -1 }).limit(5)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name' } });

    // Pending leaves list
    const pendingLeaveList = await LeaveRequest.find({ ...filter, status: 'pending' })
      .sort({ createdAt: -1 }).limit(5)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name phone' }, select: 'reg_no user_id' });

    // Monthly fee collection trend (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const { Transaction } = require('../models/Operations');
    const feetrend = await Transaction.aggregate([
      { $match: { ...(college_id ? { college_id } : {}), status: 'success', createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, total: { $sum: '$amount' } } },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    res.json({
      success: true,
      data: {
        stats: {
          totalStudents, activeAllocations, availableRooms, fullRooms,
          todayPresent, todayAbsent, pendingLeaves, openComplaints,
          unpaidInvoices, openFlags, todayVisitors
        },
        recentLogs, recentComplaints, pendingLeaveList, feetrend
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
