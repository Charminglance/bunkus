const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const QRCode = require('qrcode');
const { MessMenu, MessAttendance } = require('../models/Operations');
const { MealOptOut, MessQR } = require('../models/NewFeatures');
const { Student } = require('../models/Student');
const { LeaveRequest } = require('../models/Attendance');
const { Hostel } = require('../models/Infrastructure');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');

router.use(protect, tenantGuard);

const MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'];

// ── Weekly menu ───────────────────────────────────────────────────────────────
router.get('/menu', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    filter.date = { $gte: req.query.start_date || today, $lte: req.query.end_date || nextWeek };
    const menus = await MessMenu.find(filter).sort({ date: 1, meal: 1 });
    res.json({ success: true, data: menus });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/menu', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const { date, meal, menu_text, hostel_id, is_special } = req.body;
    const menu = await MessMenu.findOneAndUpdate(
      { college_id: req.college_id || req.body.college_id, date, meal, hostel_id },
      { menu_text, is_special, college_id: req.college_id || req.body.college_id, date, meal, hostel_id },
      { upsert: true, new: true }
    );
    res.json({ success: true, data: menu });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/menu/bulk', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const { menus } = req.body;
    const ops = menus.map(m => ({ updateOne: { filter: { college_id: req.college_id, date: m.date, meal: m.meal, hostel_id: m.hostel_id }, update: { $set: { ...m, college_id: req.college_id } }, upsert: true } }));
    await MessMenu.bulkWrite(ops);
    res.json({ success: true, message: `${menus.length} menu items saved` });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Student Meal Opt-Out (student only, day before) ───────────────────────────
router.get('/opt-out', async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const filter = { student_id: student._id };
    if (req.query.date) filter.date = req.query.date;
    else filter.date = { $gte: tomorrow };
    const optOuts = await MealOptOut.find(filter);
    res.json({ success: true, data: optOuts });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/opt-out', authorize('student'), async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not linked. Contact warden.' });

    const { date, meal, reason } = req.body;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    if (date < tomorrow) return res.status(400).json({ success: false, message: 'Can only opt out for tomorrow or future dates' });

    // Check deadline (11:59 PM today)
    const now = new Date();
    const deadline = new Date(); deadline.setHours(23, 59, 0, 0);
    if (now > deadline) return res.status(400).json({ success: false, message: 'Opt-out deadline (11:59 PM) has passed for tonight' });

    const optOut = await MealOptOut.findOneAndUpdate(
      { student_id: student._id, date, meal },
      { student_id: student._id, college_id: student.college_id, hostel_id: student.hostel_id, date, meal, reason: reason || 'not_needed', auto_opted: false },
      { upsert: true, new: true }
    );
    res.status(201).json({ success: true, data: optOut });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.delete('/opt-out/:id', authorize('student'), async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    const optOut = await MealOptOut.findById(req.params.id);
    if (!optOut || optOut.student_id.toString() !== student._id.toString())
      return res.status(403).json({ success: false, message: 'Not authorized' });
    if (optOut.auto_opted) return res.status(400).json({ success: false, message: 'Cannot cancel auto opt-out (on leave)' });
    await optOut.deleteOne();
    res.json({ success: true, message: 'Opt-out cancelled' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Mess count for admin/warden ───────────────────────────────────────────────
router.get('/count', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const college_id = req.college_id;
    const hostel_filter = req.query.hostel_id ? { hostel_id: req.query.hostel_id } : {};

    // Total students
    const totalStudents = await Student.countDocuments({ college_id, is_active: true, ...hostel_filter });

    const results = {};
    for (const meal of MEALS) {
      const optOuts = await MealOptOut.countDocuments({ college_id, date, meal, ...hostel_filter });
      const attended = await MessAttendance.countDocuments({ college_id, date, meal, present: true, ...hostel_filter });
      const optedIn = totalStudents - optOuts;
      results[meal] = {
        total: totalStudents,
        opted_out: optOuts,
        opted_in: optedIn,
        attended,
        no_shows: Math.max(0, optedIn - attended),
      };
    }
    res.json({ success: true, data: results, date });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── No-show students list ─────────────────────────────────────────────────────
router.get('/no-shows', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const { date, meal } = req.query;
    const college_id = req.college_id;
    if (!date || !meal) return res.status(400).json({ success: false, message: 'date and meal required' });

    // Students who opted in (not opted out) but didn't scan
    const optedOut = await MealOptOut.find({ college_id, date, meal }).select('student_id');
    const optedOutIds = optedOut.map(o => o.student_id.toString());
    const attended = await MessAttendance.find({ college_id, date, meal, present: true }).select('student_id');
    const attendedIds = attended.map(a => a.student_id.toString());

    const allStudents = await Student.find({ college_id, is_active: true })
      .populate('user_id', 'name phone');

    const noShows = allStudents.filter(s =>
      !optedOutIds.includes(s._id.toString()) && !attendedIds.includes(s._id.toString())
    );

    res.json({ success: true, data: noShows.map(s => ({ _id: s._id, reg_no: s.reg_no, name: s.user_id?.name, phone: s.user_id?.phone, hostel_id: s.hostel_id })), count: noShows.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Mess Entry QR (rotating, displayed at mess hall) ─────────────────────────
router.post('/generate-qr', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const { hostel_id, meal } = req.body;
    const date = new Date().toISOString().split('T')[0];
    const hostel = await Hostel.findOne({ _id: hostel_id, ...collegeScope(req) }).select('college_id');
    if (!hostel) return res.status(404).json({ success: false, message: 'Hostel not found' });
    await MessQR.updateMany({ hostel_id, college_id: hostel.college_id, date, meal, is_active: true }, { is_active: false });

    const token = crypto.randomBytes(32).toString('hex');
    const expires_at = new Date(Date.now() + 2 * 60 * 1000);

    await MessQR.create({ college_id: hostel.college_id, hostel_id, token, meal, date, created_by: req.user._id, expires_at, is_active: true });

    const payload = JSON.stringify({ type: 'mess_attendance', token, hostel_id, meal, date, expires_at: expires_at.toISOString() });
    const qr_image = await QRCode.toDataURL(payload, { width: 400, margin: 2 });

    res.json({ success: true, data: { qr_image, expires_at, meal, date } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Student scans mess QR ─────────────────────────────────────────────────────
router.post('/scan-qr', authorize('student'), async (req, res) => {
  try {
    const { qr_payload } = req.body;
    let parsed;
    try { parsed = JSON.parse(qr_payload); } catch { return res.status(400).json({ success: false, message: 'Invalid QR' }); }
    if (parsed.type !== 'mess_attendance') return res.status(400).json({ success: false, message: 'Not a mess QR' });

    const qrDoc = await MessQR.findOne({ token: parsed.token, college_id: req.college_id, is_active: true });
    if (!qrDoc || new Date() > qrDoc.expires_at) return res.status(400).json({ success: false, message: 'QR expired' });

    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    const existing = await MessAttendance.findOne({ student_id: student._id, date: parsed.date, meal: parsed.meal });
    if (existing?.present) return res.status(409).json({ success: false, message: 'Already marked for this meal' });

    const optOut = await MealOptOut.findOne({ student_id: student._id, date: parsed.date, meal: parsed.meal });
    if (optOut) return res.status(400).json({ success: false, message: 'You opted out of this meal' });

    await MessAttendance.findOneAndUpdate(
      { student_id: student._id, date: parsed.date, meal: parsed.meal },
      { student_id: student._id, college_id: student.college_id, date: parsed.date, meal: parsed.meal, present: true, source: 'qr_scan' },
      { upsert: true, new: true }
    );

    res.json({ success: true, message: `Attendance recorded for ${parsed.meal}.` });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Mark manual attendance (warden) ──────────────────────────────────────────
router.post('/attendance', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const { student_ids, date, meal, present } = req.body;
    if (!req.college_id) return res.status(400).json({ success: false, message: 'Select a college first' });
    const students = await Student.countDocuments({ _id: { $in: student_ids }, college_id: req.college_id });
    if (students !== new Set(student_ids).size) {
      return res.status(400).json({ success: false, message: 'Choose students from this college' });
    }
    const ops = student_ids.map(id => ({ updateOne: { filter: { student_id: id, college_id: req.college_id, date, meal }, update: { $set: { student_id: id, college_id: req.college_id, date, meal, present: present !== false } }, upsert: true } }));
    await MessAttendance.bulkWrite(ops);
    res.json({ success: true, message: 'Attendance updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Mess attendance stats (today summary) ─────────────────────────────────────
router.get('/attendance/stats', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    filter.date = req.query.date || new Date().toISOString().split('T')[0];
    const stats = await MessAttendance.aggregate([{ $match: filter }, { $group: { _id: '$meal', present: { $sum: { $cond: ['$present', 1, 0] } }, absent: { $sum: { $cond: ['$present', 0, 1] } } } }]);
    res.json({ success: true, data: stats });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Opt-out trend (last 7 days) ───────────────────────────────────────────────
router.get('/opt-out-trend', authorize('mess_admin', 'warden', 'college_admin', 'super_admin'), async (req, res) => {
  try {
    const college_id = req.college_id;
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const trend = await MealOptOut.aggregate([
      { $match: { college_id, date: { $gte: sevenDaysAgo } } },
      { $group: { _id: { date: '$date', meal: '$meal' }, count: { $sum: 1 } } },
      { $sort: { '_id.date': 1 } },
    ]);
    res.json({ success: true, data: trend });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;

// ── Tomorrow's forecast: opt-ins, opt-outs, menu ──────────────────────────────
router.get('/tomorrow', async (req, res) => {
  try {
    const college_id = req.college_id;
    const hostel_filter = req.query.hostel_id ? { hostel_id: req.query.hostel_id } : {};
    const tomorrow = new Date(Date.now() + 24*60*60*1000).toISOString().split('T')[0];

    const totalStudents = await Student.countDocuments({ college_id, is_active: true, ...hostel_filter });
    const MEALS = ['breakfast','lunch','snacks','dinner'];
    const results = {};

    for (const meal of MEALS) {
      const optOuts = await MealOptOut.countDocuments({ college_id, date: tomorrow, meal, ...hostel_filter });
      const menu    = await MessMenu.findOne({ college_id, date: tomorrow, meal });
      results[meal] = {
        opted_in:  totalStudents - optOuts,
        opted_out: optOuts,
        total:     totalStudents,
        menu:      menu?.menu_text || null,
        is_special: menu?.is_special || false,
      };
    }

    res.json({ success: true, data: results, date: tomorrow });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});
