const XLSX = require('xlsx');
const express = require('express');
const router  = express.Router();
const { OutingRequest, StaffProfile } = require('../models/Extras');
const { Student }   = require('../models/Student');
const { Fine }      = require('../models/Operations');
const { AttendanceLog } = require('../models/Attendance');
const User = require('../models/User');
const { protect, authorize, tenantGuard } = require('../middleware/auth');
const { requireCompleteProfile } = require('../middleware/profile');
const { notify, notifyMany } = require('../utils/notify');

router.use(protect, tenantGuard);

// ── Student: submit outing request ────────────────────────────────────────────
router.post('/', authorize('student'), requireCompleteProfile, async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id, college_id: req.college_id }).populate('user_id','name email');
    if (!student) return res.status(400).json({ success: false, message: 'Student profile not linked. Contact warden.' });

    const { purpose, destination, destination_type, expected_out, expected_return } = req.body;
    const assigned_staff_id = req.body.assigned_staff_id && req.body.assigned_staff_id.trim() !== '' ? req.body.assigned_staff_id : null;

    if (!purpose || !destination || !expected_out || !expected_return)
      return res.status(400).json({ success: false, message: 'Purpose, destination and expected times are required.' });

    if (new Date(expected_return) <= new Date(expected_out))
      return res.status(400).json({ success: false, message: 'Return time must be after departure time.' });

    const staffUser = assigned_staff_id
      ? await User.findOne({ _id: assigned_staff_id, college_id: student.college_id, user_type: 'staff', is_active: true }).select('_id')
      : null;
    if (assigned_staff_id && !staffUser) {
      return res.status(400).json({ success: false, message: 'Choose a staff member from your college' });
    }

    const outing = await OutingRequest.create({
      student_id: student._id, college_id: student.college_id, hostel_id: student.hostel_id,
      purpose, destination, destination_type: destination_type || 'other',
      assigned_staff_id, expected_out, expected_return, status: 'pending',
    });

    // Notify wardens + security
    const approvers = await User.find({ college_id: student.college_id, user_type: { $in: ['warden','security_guard','college_admin'] }, is_active: true }).select('_id');
    await notifyMany(approvers.map(u => u._id), {
      college_id: student.college_id, from_user: req.user._id,
      type: 'outing_submitted',
      title: `Outing request from ${student.user_id?.name}`,
      body: `${student.user_id?.name} wants to go to ${destination} (${destination_type || 'other'}) from ${new Date(expected_out).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})} to ${new Date(expected_return).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}.`,
      link: '/outings',
    });

    // Notify assigned staff if specified
    if (staffUser) {
      await notify({ to_user: staffUser._id, college_id: student.college_id, from_user: req.user._id, type: 'outing_submitted', title: `Expected visitor: ${student.user_id?.name}`, body: `${student.user_id?.name} is requesting to visit ${destination}. Please verify on arrival.`, link: '/outings' });
    }

    res.status(201).json({ success: true, data: outing });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── List outings ──────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.status)     filter.status     = req.query.status;
    if (req.query.student_id) filter.student_id = req.query.student_id;
    if (req.query.date) {
      const start = new Date(req.query.date); start.setHours(0,0,0,0);
      const end   = new Date(req.query.date); end.setHours(23,59,59,999);
      filter.expected_out = { $gte: start, $lte: end };
    }

    if (req.user.user_type === 'student') {
      const s = await Student.findOne({ user_id: req.user._id });
      if (!s) return res.json({ success: true, data: [] });
      filter.student_id = s._id;
    }

    // Staff only see outings assigned to them
    if (req.user.user_type === 'staff') {
      filter.assigned_staff_id = req.user._id;
      filter.status = { $in: ['approved','out','returned'] };
    }

    const outings = await OutingRequest.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name phone' }, select: 'reg_no user_id room_id' })
      .populate('approved_by', 'name')
      .populate('staff_verified_by', 'name')
      .populate('assigned_staff_id', 'name')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: outings });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Warden OR Security: approve / reject ──────────────────────────────────────
router.put('/:id/review', authorize('warden', 'security_guard', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const { status, rejected_reason } = req.body;
    if (!['approved','rejected'].includes(status))
      return res.status(400).json({ success: false, message: 'Status must be approved or rejected' });

    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const outing = await OutingRequest.findOne({ _id: req.params.id, ...scope })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: '_id name email' } });
    if (!outing) return res.status(404).json({ success: false, message: 'Outing not found' });
    if (outing.status !== 'pending') return res.status(400).json({ success: false, message: `Outing already ${outing.status}` });

    outing.status       = status;
    outing.approved_by  = req.user._id;
    outing.approved_at  = new Date();
    if (rejected_reason) outing.rejected_reason = rejected_reason;
    await outing.save();

    await notify({
      to_user: outing.student_id.user_id._id,
      from_user: req.user._id,
      type: status === 'approved' ? 'outing_approved' : 'outing_rejected',
      title: status === 'approved' ? 'Outing approved' : 'Outing rejected',
      body:  status === 'approved'
        ? `Your outing to ${outing.destination} is approved. You may leave at ${new Date(outing.expected_out).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})} and must return by ${new Date(outing.expected_return).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}.`
        : `Outing to ${outing.destination} was rejected. Reason: ${rejected_reason || 'Not specified'}`,
      link: '/outings',
      email: outing.student_id.user_id.email,
    });

    res.json({ success: true, data: outing });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Security: mark student as OUT (gate exit) ─────────────────────────────────
router.put('/:id/gate-out', authorize('security_guard', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const outing = await OutingRequest.findOne({ _id: req.params.id, ...scope })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: '_id name' } });
    if (!outing) return res.status(404).json({ success: false, message: 'Not found' });
    if (outing.status !== 'approved') return res.status(400).json({ success: false, message: 'Outing must be approved first' });

    outing.status          = 'out';
    outing.actual_out_time = new Date();
    await outing.save();

    // Log gate exit in attendance
    const student = await Student.findById(outing.student_id._id);
    await AttendanceLog.create({ student_id: student._id, college_id: student.college_id, hostel_id: student.hostel_id, direction: 'out', source: 'manual', recorded_by: req.user._id, location: 'Main Gate (Outing)', timestamp: new Date() });

    res.json({ success: true, data: outing });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Staff: verify student arrived at destination ──────────────────────────────
router.put('/:id/staff-arrive', authorize('staff', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const outing = await OutingRequest.findOne({ _id: req.params.id, ...scope })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: '_id name' } });
    if (!outing) return res.status(404).json({ success: false, message: 'Not found' });

    outing.staff_arrival_time = new Date();
    outing.staff_verified_by  = req.user._id;
    outing.staff_notes        = req.body.notes || '';
    await outing.save();

    await notify({ to_user: outing.student_id.user_id._id, type: 'outing_staff_verified', title: 'Arrival verified', body: `Your arrival at ${outing.destination} has been recorded by staff.`, link: '/outings' });

    res.json({ success: true, data: outing });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Staff: mark student left destination ──────────────────────────────────────
router.put('/:id/staff-depart', authorize('staff', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const outing = await OutingRequest.findOne({ _id: req.params.id, ...scope });
    if (!outing) return res.status(404).json({ success: false, message: 'Not found' });
    outing.staff_departure_time = new Date();
    if (req.body.notes) outing.staff_notes = (outing.staff_notes || '') + ' | Departure: ' + req.body.notes;
    await outing.save();
    res.json({ success: true, data: outing });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Security: mark student returned to hostel ─────────────────────────────────
router.put('/:id/return', authorize('security_guard', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const scope = (req.user.user_type !== 'super_admin' && req.college_id) ? { college_id: req.college_id } : {};
    const outing = await OutingRequest.findOne({ _id: req.params.id, ...scope })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: '_id name email' } });
    if (!outing) return res.status(404).json({ success: false, message: 'Not found' });

    const actual_return  = new Date();
    const expected_return = new Date(outing.expected_return);
    const late    = actual_return > expected_return;
    const lateMins = late ? Math.ceil((actual_return - expected_return) / 60000) : 0;

    outing.status              = 'returned';
    outing.actual_return_time  = actual_return;
    outing.is_late             = late;
    outing.late_by_minutes     = lateMins;
    await outing.save();

    // Log gate entry
    const student = await Student.findById(outing.student_id._id);
    await AttendanceLog.create({ student_id: student._id, college_id: student.college_id, hostel_id: student.hostel_id, direction: 'in', source: 'manual', recorded_by: req.user._id, location: 'Main Gate (Return from Outing)', timestamp: actual_return });

    if (late) {
      const lateHours = Math.ceil(lateMins / 60);
      await Fine.create({ student_id: student._id, college_id: student.college_id, reason: `Late return from outing to ${outing.destination}, ${lateHours}h ${lateMins%60}m late`, category: 'late_return', amount: lateHours * 25, imposed_by: req.user._id });
      await notify({ to_user: outing.student_id.user_id._id, type: 'outing_overdue', title: `Late outing return fine of ₹${Math.ceil(lateMins/60)*25}`, body: `You returned ${lateHours}h late from your outing to ${outing.destination}.`, link: '/fees' });
    } else {
      await notify({ to_user: outing.student_id.user_id._id, type: 'outing_returned', title: 'Outing return recorded', body: `Your return from ${outing.destination} was recorded on time.`, link: '/outings' });
    }

    res.json({ success: true, data: outing, late, late_by_minutes: lateMins });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Staff management (CRUD for college_admin) ─────────────────────────────────
router.get('/staff/list', authorize('student', 'college_admin', 'warden', 'super_admin'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    const fields = req.user.user_type === 'student' ? 'name' : 'name email phone is_active';
    const staff = await StaffProfile.find(filter).populate('user_id', fields);
    res.json({ success: true, data: staff });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/staff/create', authorize('college_admin', 'super_admin'), async (req, res) => {
  try {
    const { name, email, phone, password, designation, department, location, location_type, working_hours } = req.body;
    const college_id = req.college_id || req.body.college_id;
    const user = await User.create({ college_id, name, email, phone, password: password || 'Staff@123', user_type: 'staff' });
    const profile = await StaffProfile.create({ user_id: user._id, college_id, designation, department, location, location_type: location_type || 'other', working_hours: working_hours || '9:00 AM – 5:00 PM' });
    res.status(201).json({ success: true, data: { user, profile } });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ success: false, message: 'Email already exists' });
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Export outings as Excel ───────────────────────────────────────────────────
router.get('/export', authorize('warden','college_admin','super_admin'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id:req.college_id } : {};
    if (req.query.date) { const s=new Date(req.query.date); s.setHours(0,0,0,0); const e=new Date(req.query.date); e.setHours(23,59,59,999); filter.expected_out={ $gte:s,$lte:e }; }
    const outings = await OutingRequest.find(filter)
      .populate({ path:'student_id', populate:{ path:'user_id', select:'name' }, select:'reg_no user_id' })
      .populate('approved_by','name').sort({ createdAt:-1 });
    const rows = outings.map(o => ({ 'Student':o.student_id?.user_id?.name, 'Reg No':o.student_id?.reg_no, 'Destination':o.destination, 'Type':o.destination_type, 'Purpose':o.purpose, 'Expected Out':o.expected_out?new Date(o.expected_out).toLocaleString('en-IN'):'', 'Expected Return':o.expected_return?new Date(o.expected_return).toLocaleString('en-IN'):'', 'Actual Out':o.actual_out_time?new Date(o.actual_out_time).toLocaleString('en-IN'):'Not recorded', 'Actual Return':o.actual_return_time?new Date(o.actual_return_time).toLocaleString('en-IN'):'Not recorded', 'Status':o.status, 'Late':o.is_late?`Yes (${o.late_by_minutes}m)`:'No', 'Approved By':o.approved_by?.name||'Not recorded' }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Outings');
    const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition','attachment; filename="outings.xlsx"');
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

module.exports = router;
