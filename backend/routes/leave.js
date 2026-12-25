const express = require('express');
const router  = express.Router();
const QRCode  = require('qrcode');
const jwt     = require('jsonwebtoken');
const { LeaveRequest, DailyAttendance } = require('../models/Attendance');
const { MealOptOut }   = require('../models/NewFeatures');
const { Student }      = require('../models/Student');
const { Fine }         = require('../models/Operations');
const User = require('../models/User');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');
const { requireCompleteProfile } = require('../middleware/profile');
const { notify, notifyMany } = require('../utils/notify');
const { serialize } = require('../utils/serialize');

router.use(protect, tenantGuard);

const getDates = (start, end) => {
  const out = []; const cur = new Date(start); cur.setUTCHours(0,0,0,0);
  const last = new Date(end); last.setUTCHours(23,59,59,999);
  while (cur <= last) { out.push(cur.toISOString().split('T')[0]); cur.setUTCDate(cur.getUTCDate()+1); }
  return out;
};

const leaveWrite = handler => (req, res, next) =>
  serialize(`leave:${req.params.id}`, () => handler(req, res)).catch(next);

router.post('/', requireCompleteProfile, async (req, res) => {
  try {
    let student_id = req.body.student_id;
    if (req.user.user_type === 'student') {
      const s = await Student.findOne({ user_id: req.user._id });
      if (!s) return res.status(400).json({ success: false, message: 'Your student profile is not linked. Contact warden.' });
      student_id = s._id;
    }
    const student = await Student.findOne({ _id: student_id, ...collegeScope(req) }).populate('user_id', 'name email');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const leave = await LeaveRequest.create({ student_id, college_id: student.college_id, leave_type: req.body.leave_type, reason: req.body.reason, destination: req.body.destination, contact_at_destination: req.body.contact_at_destination, start_datetime: req.body.start_datetime, end_datetime: req.body.end_datetime, status: 'pending' });
    const wardens = await User.find({ college_id: student.college_id, user_type: { $in: ['warden','college_admin'] }, is_active: true }).select('_id');
    await notifyMany(wardens.map(w => w._id), { college_id: student.college_id, from_user: req.user._id, type: 'leave_submitted', title: `Leave request from ${student.user_id?.name}`, body: `${student.user_id?.name} (${student.reg_no}) applied for ${req.body.leave_type} leave from ${new Date(req.body.start_datetime).toLocaleDateString('en-IN')} to ${new Date(req.body.end_datetime).toLocaleDateString('en-IN')}.`, link: '/leave' });
    res.status(201).json({ success: true, data: leave });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.status)     filter.status     = req.query.status;
    if (req.query.student_id) filter.student_id = req.query.student_id;
    if (req.query.leave_type) filter.leave_type = req.query.leave_type;
    if (req.user.user_type === 'student') {
      const s = await Student.findOne({ user_id: req.user._id });
      if (!s) return res.json({ success: true, data: [] });
      filter.student_id = s._id;
    }
    const leaves = await LeaveRequest.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name phone' }, select: 'reg_no user_id hostel_id room_id' })
      .populate('warden_approved_by', 'name').sort({ createdAt: -1 });
    res.json({ success: true, data: leaves });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id/review', authorize('warden', 'college_admin', 'super_admin'), leaveWrite(async (req, res) => {
  try {
    const { status, rejection_reason } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Choose approve or reject.' });
    }
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const leave = await LeaveRequest.findOne({ _id: req.params.id, ...scope })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name email _id' } });
    if (!leave) return res.status(404).json({ success: false, message: 'Leave not found' });
    if (leave.status !== 'pending') return res.status(400).json({ success: false, message: `Leave already ${leave.status}` });

    leave.status = status; leave.warden_approved_by = req.user._id; leave.warden_approved_at = new Date();
    if (rejection_reason) leave.rejection_reason = rejection_reason;

    if (status === 'approved') {
      const token = jwt.sign({ leave_id: leave._id.toString(), student_id: leave.student_id._id.toString(), from: leave.start_datetime, to: leave.end_datetime }, process.env.JWT_SECRET, { expiresIn: '60d' });
      leave.leave_pass_qr = await QRCode.toDataURL(token, { width: 300, margin: 1, color: { dark: '#1a1a2e', light: '#fff' } });
      leave.leave_pass_token = token;

      const studentDoc = await Student.findById(leave.student_id._id);
      const dates = getDates(leave.start_datetime, leave.end_datetime);
      const MEALS = ['breakfast','lunch','snacks','dinner'];
      const mealOps = [];
      const studentScope = { student_id: studentDoc._id, college_id: studentDoc.college_id };
      for (const date of dates) for (const meal of MEALS) {
        mealOps.push({ updateOne: { filter: { ...studentScope, date, meal }, update: { $setOnInsert: {
          ...studentScope, hostel_id: studentDoc.hostel_id, date, meal, auto_opted: true,
          reason: 'on_leave', leave_request_id: leave._id,
        } }, upsert: true } });
      }
      if (mealOps.length) await MealOptOut.bulkWrite(mealOps);

      const attOps = dates.map(date => ({ updateOne: { filter: { ...studentScope, date }, update: { $setOnInsert: {
        ...studentScope, hostel_id: studentDoc.hostel_id, date, status: 'on_leave', marked_by: req.user._id,
        remarks: `${leave.leave_type} leave approved`, leave_request_id: leave._id,
      } }, upsert: true } }));
      if (attOps.length) await DailyAttendance.bulkWrite(attOps);
    }

    await leave.save();

    await notify({ college_id: leave.college_id, to_user: leave.student_id.user_id._id, from_user: req.user._id, type: status === 'approved' ? 'leave_approved' : 'leave_rejected', title: status === 'approved' ? 'Leave approved. QR pass ready.' : 'Leave rejected', body: status === 'approved' ? `Your ${leave.leave_type} leave (${new Date(leave.start_datetime).toLocaleDateString('en-IN')} to ${new Date(leave.end_datetime).toLocaleDateString('en-IN')}) is approved. Collect your leave pass.` : `Your leave was rejected. Reason: ${rejection_reason || 'Not specified'}`, link: '/leave', email: leave.student_id.user_id.email });

    res.json({ success: true, data: leave });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
}));

router.put('/:id/return', authorize('security_guard', 'warden', 'college_admin', 'super_admin'), leaveWrite(async (req, res) => {
  try {
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const leave = await LeaveRequest.findOne({ _id: req.params.id, ...scope })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: '_id name email' } });
    if (!leave) return res.status(404).json({ success: false, message: 'Leave not found' });
    if (!['approved','departed'].includes(leave.status)) return res.status(400).json({ success:false, message:`Cannot record a return while leave is ${leave.status}.` });

    const actual_return  = new Date();
    const expected_return = new Date(leave.end_datetime);
    const late    = actual_return > expected_return;
    const lateMins = late ? Math.ceil((actual_return - expected_return) / 60000) : 0;
    const lateHours = Math.ceil(lateMins / 60);

    leave.status          = 'returned';
    leave.actual_return   = actual_return;
    leave.late_return     = late;
    leave.late_by_minutes = lateMins;
    const today = actual_return.toISOString().split('T')[0];
    const studentScope = { student_id: leave.student_id._id, college_id: leave.college_id };
    const legacyAutoMark = { leave_request_id: null, status: 'on_leave', remarks: `${leave.leave_type} leave approved` };
    const generatedMark = { status: 'on_leave', $or: [{ leave_request_id: leave._id }, legacyAutoMark] };
    const todayFilter = { ...studentScope, date: today };
    const arrival = { status: 'present', remarks: late ? `Returned late by ${lateHours}h ${lateMins%60}m` : 'Returned on time' };
    await DailyAttendance.updateOne({ ...todayFilter, ...generatedMark }, { $set: arrival, $unset: { leave_request_id: 1 } });
    if (!await DailyAttendance.exists(todayFilter)) {
      const student = await Student.findOne({ _id: leave.student_id._id, college_id: leave.college_id }).select('hostel_id');
      await DailyAttendance.updateOne(todayFilter, {
        $setOnInsert: { ...todayFilter, ...arrival, hostel_id: student?.hostel_id },
      }, { upsert: true });
    }

    if (!late) {
      const overlaps = await LeaveRequest.find({
        ...studentScope, _id: { $ne: leave._id }, status: { $in: ['approved', 'departed'] },
        start_datetime: { $lte: expected_return }, end_datetime: { $gte: actual_return },
      });
      const stillAway = new Set(overlaps.flatMap(other => getDates(other.start_datetime, other.end_datetime)));
      const futureDates = getDates(leave.start_datetime, leave.end_datetime)
        .filter(date => date > today && !stillAway.has(date));
      await DailyAttendance.deleteMany({ ...studentScope, date: { $in: futureDates }, ...generatedMark });
      await MealOptOut.deleteMany({
        ...studentScope, date: { $in: futureDates }, auto_opted: true, reason: 'on_leave',
        leave_request_id: { $in: [leave._id, null] },
      });
    }
    await leave.save();

    if (late && lateHours > 0) {
      const sDoc = await Student.findById(leave.student_id._id);
      await Fine.create({ student_id: leave.student_id._id, college_id: sDoc.college_id, reason: `Late return from ${leave.leave_type} leave, ${lateHours}h ${lateMins%60}m late (Expected: ${expected_return.toLocaleString('en-IN')}, Returned: ${actual_return.toLocaleString('en-IN')})`, category: 'late_return', amount: lateHours * 50, imposed_by: req.user._id });
      await notify({ college_id: sDoc.college_id, to_user: leave.student_id.user_id._id, type: 'leave_late_return', title: `Late return fine of ₹${lateHours*50}`, body: `You returned ${lateHours}h ${lateMins%60}m late from ${leave.leave_type} leave. A fine of ₹${lateHours*50} has been automatically imposed.`, link: '/fees', email: leave.student_id.user_id.email });
    } else {
      await notify({ to_user: leave.student_id.user_id._id, type: 'general', title: 'On-time return recorded', body: 'Your return was recorded on time.', link: '/leave' });
    }

    res.json({ success: true, data: leave, late, late_by_minutes: lateMins });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
}));

module.exports = router;

// ── Security: mark student departed (started leave) ───────────────────────────
router.put('/:id/depart', authorize('security_guard','warden','college_admin','super_admin'), async (req, res) => {
  try {
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const leave = await LeaveRequest.findOne({ _id: req.params.id, ...scope });
    if (!leave) return res.status(404).json({ success:false, message:'Leave not found' });
    if (leave.status !== 'approved') return res.status(400).json({ success:false, message:`Cannot record a departure while leave is ${leave.status}.` });
    leave.status = 'departed';
    leave.actual_out_time = new Date();
    await leave.save();
    res.json({ success:true, data:leave });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});
