const express = require('express');
const router = express.Router();
const QRCode = require('qrcode');
const XLSX = require('xlsx');
const { Student, Parent, EmergencyContact, StudentDocument, StudentMedical, DisciplinaryRecord } = require('../models/Student');
const { RoomAllocation, RoomRequest, HostelHistory } = require('../models/Allocation');
const { Room, Bed } = require('../models/Infrastructure');
const User = require('../models/User');
const { protect, authorize, tenantGuard } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(protect, tenantGuard);

// ── List students ────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;
    if (req.query.department) filter.department = req.query.department;
    if (req.query.year) filter.year = req.query.year;
    if (req.query.is_active !== undefined) filter.is_active = req.query.is_active === 'true';

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    let query = Student.find(filter)
      .populate('user_id', 'name email phone avatar')
      .populate('hostel_id', 'name')
      .populate('room_id', 'room_number')
      .populate('bed_id', 'bed_label')
      .sort({ createdAt: -1 })
      .skip(skip).limit(limit);

    // Search
    if (req.query.search) {
      const users = await User.find({
        name: { $regex: req.query.search, $options: 'i' }
      }).select('_id');
      const userIds = users.map(u => u._id);
      filter.$or = [
        { reg_no: { $regex: req.query.search, $options: 'i' } },
        { user_id: { $in: userIds } }
      ];
    }

    const [students, total] = await Promise.all([
      Student.find(filter)
        .populate('user_id', 'name email phone avatar')
        .populate('hostel_id', 'name')
        .populate('room_id', 'room_number')
        .populate('bed_id', 'bed_label')
        .sort({ createdAt: -1 }).skip(skip).limit(limit),
      Student.countDocuments(filter)
    ]);

    res.json({ success: true, data: students, total, page, pages: Math.ceil(total / limit) });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Register student ─────────────────────────────────────────────────────────
router.post('/', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const { name, email, phone, password, reg_no, course, department, year, blood_group,
            dob, address, city, state, pincode, college_id,
            parentName, parentRelation, parentPhone, parentEmail } = req.body;

    const effectiveCollegeId = college_id || req.college_id;

    // Create user account
    const user = await User.create({
      college_id: effectiveCollegeId, name, email, phone,
      password: password || reg_no, // default password = reg_no
      user_type: 'student'
    });

    // Generate QR
    const qrData = JSON.stringify({ student_id: user._id, reg_no, college_id: effectiveCollegeId });
    const qr_code = await QRCode.toDataURL(qrData);

    // Create student record
    const student = await Student.create({
      user_id: user._id, college_id: effectiveCollegeId,
      reg_no, course, department, year, blood_group, dob, address, city, state, pincode, qr_code
    });

    // Create parent if provided
    if (parentName) {
      await Parent.create({
        student_id: student._id,
        college_id: effectiveCollegeId,
        name: parentName,
        relation: parentRelation || 'father',
        phone: parentPhone,
        email: parentEmail,
      });
    }

    res.status(201).json({ success: true, data: student });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ success: false, message: 'Reg No or Email already exists' });
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Get single student ───────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id)
      .populate('user_id', 'name email phone avatar last_login')
      .populate('hostel_id', 'name')
      .populate('room_id', 'room_number capacity')
      .populate('bed_id', 'bed_label');

    const [parents, emergency, docs, medical, disciplinary, allocation] = await Promise.all([
      Parent.find({ student_id: req.params.id }),
      EmergencyContact.find({ student_id: req.params.id }),
      StudentDocument.find({ student_id: req.params.id }),
      StudentMedical.findOne({ student_id: req.params.id }),
      DisciplinaryRecord.find({ student_id: req.params.id }).sort({ createdAt: -1 }),
      RoomAllocation.findOne({ student_id: req.params.id, active: true })
        .populate('hostel_id', 'name').populate('room_id', 'room_number').populate('bed_id', 'bed_label')
    ]);

    res.json({ success: true, data: { student, parents, emergency, docs, medical, disciplinary, allocation } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Update student ───────────────────────────────────────────────────────────
router.put('/:id', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ success: true, data: student });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Allocate room ────────────────────────────────────────────────────────────
router.post('/:id/allocate', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const { hostel_id, room_id, bed_id, academic_year } = req.body;
    const student_id = req.params.id;

    const student = await Student.findById(student_id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    // Deactivate old allocation
    await RoomAllocation.updateMany({ student_id, active: true }, { active: false });

    // Update old room occupancy
    if (student.room_id) {
      await Room.findByIdAndUpdate(student.room_id, { $inc: { occupied: -1 } });
      if (student.bed_id) await Bed.findByIdAndUpdate(student.bed_id, { occupied: false });
    }

    // Check bed availability
    if (bed_id) {
      const bed = await Bed.findById(bed_id);
      if (bed.occupied) return res.status(400).json({ success: false, message: 'Bed already occupied' });
      await Bed.findByIdAndUpdate(bed_id, { occupied: true });
    }

    // Update room occupancy
    const room = await Room.findById(room_id);
    const newOccupied = room.occupied + 1;
    await Room.findByIdAndUpdate(room_id, {
      occupied: newOccupied,
      status: newOccupied >= room.capacity ? 'full' : 'available'
    });

    // Create new allocation
    const allocation = await RoomAllocation.create({
      student_id, college_id: student.college_id,
      hostel_id, room_id, bed_id,
      allocated_by: req.user._id,
      academic_year: academic_year || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
      active: true
    });

    // Update student record
    await Student.findByIdAndUpdate(student_id, { hostel_id, room_id, bed_id });

    // Log history
    await HostelHistory.create({ student_id, college_id: student.college_id, hostel_id, room_id, bed_id, move_in: new Date() });

    res.status(201).json({ success: true, data: allocation });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Get student QR ───────────────────────────────────────────────────────────
router.get('/:id/qr', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id).select('qr_code reg_no');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    // Regenerate if missing
    if (!student.qr_code) {
      const qr = await QRCode.toDataURL(JSON.stringify({ student_id: student._id, reg_no: student.reg_no }));
      student.qr_code = qr;
      await student.save();
    }
    res.json({ success: true, data: { qr_code: student.qr_code, reg_no: student.reg_no } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Upload document ──────────────────────────────────────────────────────────
router.post('/:id/documents', upload.single('file'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    const doc = await StudentDocument.create({
      student_id: req.params.id,
      college_id: student.college_id,
      doc_type: req.body.doc_type,
      file_path: req.file.path,
      original_name: req.file.originalname
    });
    res.status(201).json({ success: true, data: doc });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Add parent ───────────────────────────────────────────────────────────────
router.post('/:id/parents', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    const parent = await Parent.create({ ...req.body, student_id: req.params.id, college_id: student.college_id });
    res.status(201).json({ success: true, data: parent });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Add medical ──────────────────────────────────────────────────────────────
router.put('/:id/medical', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    const medical = await StudentMedical.findOneAndUpdate(
      { student_id: req.params.id },
      { ...req.body, student_id: req.params.id, college_id: student.college_id },
      { upsert: true, new: true }
    );
    res.json({ success: true, data: medical });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Add disciplinary record ──────────────────────────────────────────────────
router.post('/:id/disciplinary', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    const record = await DisciplinaryRecord.create({
      ...req.body,
      student_id: req.params.id,
      college_id: student.college_id,
      recorded_by: req.user._id
    });
    res.status(201).json({ success: true, data: record });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Bulk import students via Excel ───────────────────────────────────────────
router.post('/bulk-import', authorize('super_admin', 'college_admin'), upload.single('file'), async (req, res) => {
  try {
    const workbook = XLSX.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);

    const results = { success: 0, failed: 0, errors: [] };
    const effectiveCollegeId = req.body.college_id || req.college_id;

    for (const row of rows) {
      try {
        const user = await User.create({
          college_id: effectiveCollegeId,
          name: row.name, email: row.email, phone: row.phone,
          password: row.reg_no, user_type: 'student'
        });
        const qr_code = await QRCode.toDataURL(JSON.stringify({ student_id: user._id, reg_no: row.reg_no }));
        await Student.create({ user_id: user._id, college_id: effectiveCollegeId, ...row, qr_code });
        results.success++;
      } catch (e) {
        results.failed++;
        results.errors.push({ row: row.reg_no || row.email, error: e.message });
      }
    }

    res.json({ success: true, data: results });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Room requests ────────────────────────────────────────────────────────────
router.get('/room-requests/all', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.status) filter.status = req.query.status;
    const requests = await RoomRequest.find(filter)
      .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name email phone' } })
      .populate('preferred_hostel_id', 'name')
      .populate('preferred_room_id', 'room_number')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: requests });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/room-requests', async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const request = await RoomRequest.create({ ...req.body, student_id: student._id, college_id: student.college_id });
    res.status(201).json({ success: true, data: request });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/room-requests/:id', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const request = await RoomRequest.findByIdAndUpdate(req.params.id, {
      ...req.body,
      reviewed_by: req.user._id,
      reviewed_at: new Date()
    }, { new: true });
    res.json({ success: true, data: request });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;

// ── Student Checkout / Graduation ─────────────────────────────────────────────
const { CheckoutLog } = require('../models/NewFeatures');

router.put('/:id/checkout', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const { Invoice } = require('../models/Operations');
    const student = await Student.findById(req.params.id).populate('user_id', 'name');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (!student.is_active) return res.status(400).json({ success: false, message: 'Student already checked out' });

    const { reason, remarks, override_reason } = req.body;

    // Step 1: Check pending dues
    const pendingInvoices = await Invoice.find({ student_id: student._id, status: { $in: ['unpaid', 'partial', 'overdue'] } });
    const totalDues = pendingInvoices.reduce((a, inv) => a + (inv.amount - inv.paid_amount), 0);

    if (totalDues > 0 && !override_reason) {
      return res.status(400).json({
        success: false, message: `Student has ₹${totalDues} in pending dues`, dues: totalDues,
        invoices: pendingInvoices, requires_override: true,
      });
    }

    // Step 2: Free bed and room
    if (student.bed_id) await Bed.findByIdAndUpdate(student.bed_id, { occupied: false });
    if (student.room_id) {
      const room = await Room.findById(student.room_id);
      if (room) {
        const newOccupied = Math.max(0, room.occupied - 1);
        await Room.findByIdAndUpdate(student.room_id, { occupied: newOccupied, status: newOccupied < room.capacity ? 'available' : 'full' });
      }
    }

    // Step 3: Deactivate allocations
    await RoomAllocation.updateMany({ student_id: student._id, active: true }, { active: false });

    // Step 4: Clear student room refs
    await Student.findByIdAndUpdate(student._id, { is_active: false, hostel_id: null, room_id: null, bed_id: null });

    // Step 5: Deactivate user account
    await User.findByIdAndUpdate(student.user_id, { is_active: false });

    // Step 6: Log checkout
    await CheckoutLog.create({
      student_id: student._id, college_id: student.college_id,
      checkout_by: req.user._id, reason, remarks,
      had_dues: totalDues > 0, dues_amount: totalDues, override_reason,
    });

    // Step 7: Close hostel history
    await HostelHistory.findOneAndUpdate({ student_id: student._id, move_out: null }, { move_out: new Date() });

    res.json({ success: true, message: `${student.user_id?.name} checked out successfully`, data: { reason, dues_waived: totalDues > 0 && !!override_reason } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Export students as Excel ──────────────────────────────────────────────────
router.get('/export', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id:req.college_id } : {};
    if (req.query.hostel_id)  filter.hostel_id  = req.query.hostel_id;
    if (req.query.department) filter.department = req.query.department;
    if (req.query.is_active !== undefined) filter.is_active = req.query.is_active === 'true';

    const students = await Student.find(filter).populate('user_id','name email phone').populate('hostel_id','name').populate('room_id','room_number').populate('bed_id','bed_label').sort({ reg_no:1 });

    const rows = students.map(s => ({
      'Reg No':       s.reg_no,
      'Name':         s.user_id?.name || '',
      'Email':        s.user_id?.email || '',
      'Phone':        s.user_id?.phone || '',
      'Course':       s.course || '',
      'Department':   s.department || '',
      'Year':         s.year || '',
      'Blood Group':  s.blood_group || '',
      'Hostel':       s.hostel_id?.name || 'Not allocated',
      'Room':         s.room_id?.room_number || '—',
      'Bed':          s.bed_id?.bed_label || '—',
      'City':         s.city || '',
      'State':        s.state || '',
      'Active':       s.is_active ? 'Yes' : 'No',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch:12 },{ wch:25 },{ wch:30 },{ wch:14 },{ wch:20 },{ wch:20 },{ wch:10 },{ wch:12 },{ wch:20 },{ wch:8 },{ wch:6 },{ wch:15 },{ wch:15 },{ wch:8 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Students');

    const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="students.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Download blank bulk-import template ──────────────────────────────────────
router.get('/import-template', authorize('super_admin','college_admin'), async (req, res) => {
  try {
    const headers = [['name','email','phone','reg_no','course','department','year','blood_group','address','city','state','pincode','dob','parentName','parentRelation','parentPhone','parentEmail']];
    const sampleRow = [['Anjali Krishna','anjali@example.com','9000000001','SM2024099','B.Sc Computer Science','Computer Science','1st Year','B+','123 Main St','Thrissur','Kerala','680001','2005-06-15','Mr. Krishna','father','9000000002','krishna@email.com']];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers[0], sampleRow[0]]);
    ws['!cols'] = headers[0].map(() => ({ wch:20 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Students Import Template');
    const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="students_import_template.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Emergency contacts ────────────────────────────────────────────────────────
router.get('/:id/emergency-contacts', async (req, res) => {
  try {
    const contacts = await EmergencyContact.find({ student_id: req.params.id });
    res.json({ success: true, data: contacts });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

router.post('/:id/emergency-contacts', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ success:false, message:'Student not found' });
    const contact = await EmergencyContact.create({ ...req.body, student_id: req.params.id, college_id: student.college_id });
    res.status(201).json({ success:true, data:contact });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

router.delete('/:id/emergency-contacts/:contactId', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    await EmergencyContact.findByIdAndDelete(req.params.contactId);
    res.json({ success:true, message:'Deleted' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Student: get own profile with full room details ───────────────────────────
router.get('/me/profile', async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id })
      .populate('user_id', 'name email phone')
      .populate('college_id', 'name subdomain')
      .populate('hostel_id', 'name gender')
      .populate('room_id', 'room_number floor_no capacity occupied')
      .populate('bed_id', 'bed_label');
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not found' });
    res.json({ success: true, data: student });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});
