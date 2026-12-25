const express = require('express');
const router  = express.Router();
const { RoomChangeRequest, RoomApplication } = require('../models/NewModels');
const { Student }    = require('../models/Student');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');
const { requireCompleteProfile } = require('../middleware/profile');
const { notify } = require('../utils/notify');
const { moveStudent, releaseStudent, residenceHandler, validRoomPreferences } = require('../utils/collegeRooms');
const User = require('../models/User');

router.use(protect, tenantGuard);

// ─── AI Smart Room Allocation Trigger ────────────────────────────────────────
router.post('/smart-allocate', authorize('warden', 'college_admin', 'super_admin'), residenceHandler(async (req, res) => {
  try {
    const { runAISmartAllocation } = require('../utils/aiRoomAllocation');
    const college_id = req.college_id;
    const hostel_id = req.body.hostel_id;
    const result = await runAISmartAllocation(college_id, hostel_id);
    res.json({ success: true, message: `Rooms assigned: ${result.allocated}. Requests without a room: ${result.failed}.`, data: result });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
}));

// ─── Room Change Requests ──────────────────────────────────────────────────────

// Student submits room change request
router.post('/change-request', authorize('student'), requireCompleteProfile, residenceHandler(async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id, college_id: req.college_id }).populate('user_id', 'name');
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not linked' });
    if (!student.room_id) return res.status(400).json({ success: false, message: 'You are not currently allocated a room' });

    // Check for pending request
    const existing = await RoomChangeRequest.findOne({ student_id: student._id, status: 'pending' });
    if (existing) return res.status(400).json({ success: false, message: 'You already have a pending room change request' });

    if (!await validRoomPreferences(student.college_id, req.body)) {
      return res.status(400).json({ success: false, message: 'Choose room preferences from your college' });
    }

    const req_doc = await RoomChangeRequest.create({
      student_id: student._id,
      college_id: student.college_id,
      current_hostel_id:   student.hostel_id,
      current_room_id:     student.room_id,
      current_bed_id:      student.bed_id,
      preferred_hostel_id:    req.body.preferred_hostel_id,
      preferred_room_type_id: req.body.preferred_room_type_id,
      preferred_room_id:      req.body.preferred_room_id,
      reason: req.body.reason,
    });

    // Notify wardens
    const wardens = await User.find({ college_id: student.college_id, user_type: { $in: ['warden','college_admin'] }, is_active: true }).select('_id');
    for (const w of wardens) {
      await notify({ to_user: w._id, college_id: student.college_id, type: 'general',
        title: `Room change request from ${student.user_id?.name}`,
        body: `${student.user_id?.name} (${student.reg_no}) has requested a room change. Reason: ${req.body.reason}`,
        link: '/room-requests?tab=changes' });
    }

    res.status(201).json({ success: true, data: req_doc });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
}));

// List change requests
router.get('/change-requests', async (req, res) => {
  try {
    const filter = { college_id: req.college_id };
    if (req.query.status) filter.status = req.query.status;

    if (req.user.user_type === 'student') {
      const s = await Student.findOne({ user_id: req.user._id });
      if (!s) return res.json({ success: true, data: [] });
      filter.student_id = s._id;
    }

    const requests = await RoomChangeRequest.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name phone' }, select: 'reg_no user_id' })
      .populate('current_room_id', 'room_number')
      .populate('current_hostel_id', 'name')
      .populate('preferred_room_id', 'room_number')
      .populate('preferred_hostel_id', 'name')
      .populate('preferred_room_type_id', 'name')
      .populate('reviewed_by', 'name')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: requests });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Warden approves/rejects + allocates new room
router.put('/change-requests/:id', authorize('warden', 'college_admin', 'super_admin'), residenceHandler(async (req, res) => {
  try {
    const { status, rejection_reason, new_room_id, new_bed_id } = req.body;
    const scope = collegeScope(req);
    const rcr = await RoomChangeRequest.findOne({ _id: req.params.id, ...scope })
      .populate({ path: 'student_id', populate: { path: 'user_id', select: '_id name email' } });
    if (!rcr) return res.status(404).json({ success: false, message: 'Request not found' });

    if (!['approved', 'rejected'].includes(status) || (status === 'approved' && !new_room_id)) {
      return res.status(400).json({ success: false, message: 'Choose a room to complete the change, or reject the request.' });
    }
    if (rcr.status !== 'pending') return res.status(409).json({ success: false, message: 'This request has already been reviewed.' });
    rcr.status = status;
    rcr.reviewed_by = req.user._id;
    rcr.reviewed_at = new Date();
    if (rejection_reason) rcr.rejection_reason = rejection_reason;

    if (status === 'approved') {
      const student = await Student.findOne({ _id: rcr.student_id?._id, college_id: rcr.college_id });
      if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
      if (String(student.room_id) !== String(rcr.current_room_id) && String(student.room_id) !== String(new_room_id)) {
        return res.status(409).json({ success: false, message: 'The student’s room changed after this request was submitted.' });
      }
      await moveStudent(student, { room_id: new_room_id, bed_id: new_bed_id, allocated_by: req.user._id });
      rcr.new_room_id = new_room_id;
      rcr.new_bed_id = new_bed_id;
      rcr.status = 'completed';
    }

    await rcr.save();

    // Notify student
    await notify({
      to_user:   rcr.student_id.user_id._id,
      college_id: rcr.college_id,
      type: 'general',
      title: status === 'approved' || rcr.status === 'completed'
        ? 'Room change approved'
        : 'Room change rejected',
      body: rcr.status === 'completed'
        ? `Your room change has been completed. Please move to your new room.`
        : `Your room change request was rejected. Reason: ${rejection_reason || 'Not specified'}`,
      link: '/dashboard',
    });

    res.json({ success: true, data: rcr });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
}));

// ─── Room Applications (fresh allocation) ─────────────────────────────────────

router.post('/applications', authorize('student', 'warden', 'college_admin', 'super_admin'), requireCompleteProfile, residenceHandler(async (req, res) => {
  try {
    const isStudent = req.user.user_type === 'student';
    if (!req.college_id && req.user.user_type !== 'super_admin') {
      return res.status(403).json({ success: false, message: 'Your account is not linked to a college' });
    }

    const scope = req.college_id ? { college_id: req.college_id } : {};
    const student = isStudent
      ? req.student
      : await Student.findOne({ _id: req.body?.student_id ?? null, ...scope }).populate('user_id', 'name');
    if (!student?.college_id || (req.college_id && String(student.college_id) !== String(req.college_id))) {
      return res.status(404).json({ success: false, message: 'Student profile not found' });
    }

    if (!await validRoomPreferences(student.college_id, req.body)) {
      return res.status(400).json({ success: false, message: 'Choose room preferences from your college' });
    }

    const existing = await RoomApplication.findOne({
      student_id: student._id, college_id: student.college_id, status: { $in: ['pending', 'approved', 'waitlisted'] },
    }).sort({ createdAt: -1 });
    if (existing) return res.status(409).json({ success: false, message: 'You already have an application awaiting review.' });

    const app = await RoomApplication.create({
      student_id: student._id, college_id: student.college_id,
      preferred_hostel_id:    req.body.preferred_hostel_id,
      preferred_room_type_id: req.body.preferred_room_type_id,
      preferred_room_id:      req.body.preferred_room_id,
      academic_year:          req.body.academic_year,
      joining_date:           req.body.joining_date,
      special_needs:          req.body.special_needs,
      roommate_preference:    req.body.roommate_preference,
    });

    // Notify wardens
    const studentName = isStudent ? req.user.name : student.user_id?.name;
    const wardens = await User.find({ college_id: student.college_id, user_type: { $in: ['warden','college_admin'] }, is_active: true }).select('_id');
    for (const w of wardens) {
      await notify({ to_user: w._id, college_id: student.college_id, type: 'general',
        title: `Room application from ${studentName}`,
        body: `New room application from ${studentName} (${student.reg_no})`,
        link: '/room-requests' });
    }

    res.status(201).json({ success: true, data: app });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ success: false, message: 'You already have an application awaiting review.' });
    }
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
}));

router.get('/applications', async (req, res) => {
  try {
    const filter = { college_id: req.college_id };
    if (req.query.status) filter.status = req.query.status;
    if (req.user.user_type === 'student') {
      if (!req.college_id) return res.json({ success: true, data: [] });
      const student = await Student.findOne({ user_id: req.user._id, college_id: req.college_id });
      if (!student) return res.json({ success: true, data: [] });
      filter.student_id = student._id;
    }
    const query = RoomApplication.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name phone' }, select: 'reg_no user_id' })
      .populate('preferred_hostel_id', 'name')
      .populate('preferred_room_type_id', 'name default_fee')
      .populate('preferred_room_id', 'room_number')
      .populate('reviewed_by', 'name')
      .sort({ createdAt: -1, _id: -1 });
    if (req.query.limit === '1') query.limit(1);
    const apps = await query;
    res.json({ success: true, data: apps });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/applications/:id', authorize('warden', 'college_admin', 'super_admin'), residenceHandler(async (req, res) => {
  try {
    const { status, allocated_room_id, allocated_bed_id } = req.body;
    const scope = collegeScope(req);
    const existingApp = await RoomApplication.findOne({ _id: req.params.id, ...scope });
    if (!existingApp) return res.status(404).json({ success: false, message: 'Application not found' });

    if (!['approved', 'allocated', 'rejected'].includes(status) || (status !== 'rejected' && !allocated_room_id)) {
      return res.status(400).json({ success: false, message: 'Choose a room to allocate, or reject the application.' });
    }
    if (!['pending', 'approved', 'waitlisted'].includes(existingApp.status)) {
      return res.status(409).json({ success: false, message: 'This application has already been reviewed.' });
    }

    const updateData = { status, rejection_reason: req.body.rejection_reason, reviewed_by: req.user._id, reviewed_at: new Date() };
    if (status !== 'rejected') {
      const student = await Student.findOne({ _id: existingApp.student_id, college_id: existingApp.college_id });
      if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
      if (student.room_id && String(student.room_id) !== String(allocated_room_id)) {
        return res.status(409).json({ success: false, message: 'This student already has a room. Use a room change request.' });
      }
      const allocation = await moveStudent(student, {
        room_id: allocated_room_id, bed_id: allocated_bed_id,
        allocated_by: req.user._id, academic_year: existingApp.academic_year,
      });
      updateData.status = 'allocated';
      updateData.allocated_room_id = allocation.room_id;
      updateData.allocated_bed_id = allocation.bed_id;
    }

    const app = await RoomApplication.findOneAndUpdate({ _id: existingApp._id, college_id: existingApp.college_id }, updateData, { new: true, runValidators: true });

    // Notify student
    if (app && app.student_id) {
      const studentDoc = await Student.findById(app.student_id).populate('user_id', '_id');
      if (studentDoc?.user_id?._id) {
        await notify({
          to_user: studentDoc.user_id._id,
          college_id: app.college_id,
          type: 'general',
          title: app.status === 'allocated' || status === 'approved' ? 'Room application approved and assigned' : 'Room application updated',
          body: app.status === 'allocated' ? 'Your room application has been approved and a room has been assigned to you!' : `Your room application status is now: ${app.status}`,
          link: '/dashboard',
        });
      }
    }

    res.json({ success: true, data: app });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
}));

// Warden/Admin vacates/removes room allocation for a student
router.post('/applications/:id/vacate', authorize('warden', 'college_admin', 'super_admin'), residenceHandler(async (req, res) => {
  try {
    const scope = collegeScope(req);
    const app = await RoomApplication.findOne({ _id: req.params.id, ...scope });
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });

    const student = await Student.findOne({ _id: app.student_id, college_id: app.college_id });
    if (app.status !== 'allocated' || !student ||
      String(student.room_id) !== String(app.allocated_room_id) || String(student.bed_id || '') !== String(app.allocated_bed_id || '')) {
      return res.status(409).json({ success: false, message: 'This application no longer matches the current allocation.' });
    }
    await releaseStudent(student);
    await RoomApplication.deleteOne({ _id: app._id, college_id: app.college_id });
    res.json({ success: true, message: 'Room allocation removed and application cleared successfully' });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
}));

module.exports = router;
