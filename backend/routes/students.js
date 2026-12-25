const express = require('express');
const router = express.Router();
const QRCode = require('qrcode');
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { isValidObjectId } = mongoose;
const { Student, Parent, EmergencyContact, StudentDocument, StudentMedical, DisciplinaryRecord } = require('../models/Student');
const { RoomAllocation, RoomRequest, HostelHistory } = require('../models/Allocation');
const { Room, Bed } = require('../models/Infrastructure');
const User = require('../models/User');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');
const { moveStudent, releaseStudent, residenceHandler, validRoomPreferences } = require('../utils/collegeRooms');
const { requireCompleteProfile } = require('../middleware/profile');
const { getCompletionForStudent, isStudentEmail } = require('../utils/profileCompletion');
const upload = require('../middleware/upload');

router.use(protect, tenantGuard);

const ADMISSION_NO_RE = /^[a-z0-9-]{2,32}$/i;
const STUDENT_PROFILE_FIELDS = ['course', 'department', 'year', 'blood_group', 'dob', 'address', 'city', 'state', 'pincode'];
const PARENT_FIELDS = ['name', 'relation', 'phone', 'email', 'occupation'];
const EMERGENCY_FIELDS = ['name', 'relation', 'phone'];
const MEDICAL_FIELDS = ['condition_summary', 'allergies', 'medications', 'insurance_no', 'doctor_name', 'doctor_phone', 'mobility_issue', 'has_disability'];
const DISCIPLINARY_FIELDS = ['date_of_incident', 'description', 'severity', 'action_taken'];

function pickFields(source, allowed) {
  const out = {};
  for (const field of allowed) {
    if (source?.[field] !== undefined) out[field] = source[field];
  }
  return out;
}

function normalizeAdmissionNo(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const normalized = String(value).trim().toUpperCase();
  if (!ADMISSION_NO_RE.test(normalized)) {
    throw Object.assign(new Error('Admission number must use 2–32 letters, numbers, or hyphens.'), { status: 400 });
  }
  return normalized;
}

function generateTempPassword() {
  return crypto.randomBytes(9).toString('base64url');
}

async function assertUniqueAdmissionNo(college_id, admissionNo, excludeStudentId = null) {
  if (!admissionNo) return;
  const existing = await Student.findOne({
    college_id,
    hostel_admission_no: new RegExp('^' + admissionNo + '$', 'i'),
    ...(excludeStudentId ? { _id: { $ne: excludeStudentId } } : {}),
  }).select('_id').lean();
  if (existing) {
    throw Object.assign(new Error('Admission number already exists in this college.'), { status: 409 });
  }
}

// ── List students ────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    // Students may only see their own record through this endpoint.
    if (req.user.user_type === 'student') filter.user_id = req.user._id;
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
  let user;
  try {
    const { name, email, phone, password, reg_no, hostel_admission_no, college_id,
            parentName, parentRelation, parentPhone, parentEmail } = req.body;

    const effectiveCollegeId = req.user.user_type === 'super_admin'
      ? (college_id || req.college_id)
      : req.college_id;
    const normalizedAdmissionNo = normalizeAdmissionNo(hostel_admission_no);
    if (normalizedAdmissionNo) await assertUniqueAdmissionNo(effectiveCollegeId, normalizedAdmissionNo);

    // Create user account
    user = await User.create({
      college_id: effectiveCollegeId, name, email, phone,
      password: password || generateTempPassword(),
      must_change_password: !password,
      user_type: 'student'
    });

    // Pre-allocate Student ID so the QR encodes student._id (not user._id)
    const studentId = new mongoose.Types.ObjectId();
    const qrData = JSON.stringify({ student_id: studentId, reg_no, college_id: effectiveCollegeId });
    const qr_code = await QRCode.toDataURL(qrData);

    // Create student record
    const student = await Student.create({
      _id: studentId,
      user_id: user._id, college_id: effectiveCollegeId,
      reg_no,
      ...(normalizedAdmissionNo ? { hostel_admission_no: normalizedAdmissionNo } : {}),
      ...pickFields(req.body, STUDENT_PROFILE_FIELDS),
      qr_code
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
    if (user?._id) await User.deleteOne({ _id: user._id }).catch(() => {});
    if (err.code === 11000) return res.status(400).json({ success: false, message: 'Reg No or Email already exists' });
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// ── Student self-service profile (must be defined before /:id routes) ───────
const SELF_EDITABLE_FIELDS = ['course', 'department', 'year', 'blood_group', 'dob', 'address', 'city', 'state', 'pincode'];

const loadOwnStudent = async (req) => Student.findOne({ user_id: req.user._id });

const canAccessDocument = (req, student) => {
  if (req.user.user_type === 'student') return student.user_id?.equals(req.user._id);
  if (req.user.user_type === 'super_admin') return true;
  return ['college_admin', 'warden'].includes(req.user.user_type)
    && Boolean(req.college_id && student.college_id?.equals(req.college_id));
};

const uploadsDir = path.resolve(__dirname, '..', 'uploads');

router.get('/documents/:docId/download', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.docId)) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const doc = await StudentDocument.findById(req.params.docId);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    const student = await Student.findById(doc.student_id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    if (!canAccessDocument(req, student)
        || (req.user.user_type !== 'super_admin' && !doc.college_id?.equals(student.college_id))) {
      return res.status(403).json({ success: false, message: 'Not authorized to download this document' });
    }

    const absolutePath = path.resolve(__dirname, '..', doc.file_path.replace(/\\/g, '/'));
    if (!absolutePath.startsWith(uploadsDir + path.sep)) {
      return res.status(400).json({ success: false, message: 'Invalid document path' });
    }
    const realUploadsDir = await fs.promises.realpath(uploadsDir);
    const realFile = await fs.promises.realpath(absolutePath);
    if (!realFile.startsWith(realUploadsDir + path.sep)) {
      return res.status(400).json({ success: false, message: 'Invalid document path' });
    }
    if (!(await fs.promises.stat(realFile)).isFile()) {
      return res.status(404).json({ success: false, message: 'Document file not found' });
    }

    res.set('Cache-Control', 'private, no-store');
    res.download(realFile, doc.original_name || path.basename(absolutePath));
  } catch (err) {
    if (['ENOENT', 'ENOTDIR'].includes(err.code)) {
      return res.status(404).json({ success: false, message: 'Document file not found' });
    }
    res.status(500).json({ success: false, message: 'Unable to download document' });
  }
});

router.get('/me/profile', async (req, res) => {
  try {
    const student = await loadOwnStudent(req);
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not found' });
    const [parents, emergency, docs, medical, allocation, completion] = await Promise.all([
      Parent.find({ student_id: student._id }),
      EmergencyContact.find({ student_id: student._id }),
      StudentDocument.find({ student_id: student._id }),
      StudentMedical.findOne({ student_id: student._id }),
      RoomAllocation.findOne({ student_id: student._id, active: true })
        .populate('hostel_id', 'name').populate('room_id', 'room_number').populate('bed_id', 'bed_label'),
      getCompletionForStudent(student),
    ]);
    const populated = await student.populate([
      { path: 'user_id', select: 'name email phone' },
      { path: 'college_id', select: 'name subdomain' },
      { path: 'hostel_id', select: 'name gender' },
      { path: 'room_id', select: 'room_number floor_no capacity occupied' },
      { path: 'bed_id', select: 'bed_label' },
    ]);
    const profile = populated.toObject();
    if (profile.user_id && !isStudentEmail(profile.user_id.email)) delete profile.user_id.email;
    res.json({ success: true, data: { ...profile, parents, emergency, docs, medical, allocation, completion } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/me/profile', async (req, res) => {
  try {
    const student = await loadOwnStudent(req);
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not found' });

    const updates = {};
    for (const field of SELF_EDITABLE_FIELDS) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }
    if (req.body.name !== undefined || req.body.phone !== undefined || req.body.email !== undefined) {
      const userUpdates = {};
      if (req.body.name !== undefined) userUpdates.name = req.body.name;
      if (req.body.phone !== undefined) userUpdates.phone = req.body.phone;
      if (req.body.email !== undefined) {
        const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        if (!isStudentEmail(email)) return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
        userUpdates.email = email;
      }
      await User.findByIdAndUpdate(req.user._id, userUpdates, { runValidators: true });
    }
    if (Object.keys(updates).length) await Student.findByIdAndUpdate(student._id, updates, { runValidators: true });

    const fresh = await Student.findById(student._id);
    const completion = await getCompletionForStudent(fresh);
    res.json({ success: true, data: { student: fresh, completion } });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.email) {
      return res.status(409).json({ success: false, message: 'This email is already used by another account.' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/me/parents', async (req, res) => {
  try {
    const student = await loadOwnStudent(req);
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not found' });
    if (!req.body.name || !req.body.phone) return res.status(400).json({ success: false, message: 'Parent name and phone are required' });
    const parent = await Parent.create({
      student_id: student._id, college_id: student.college_id,
      name: req.body.name, relation: req.body.relation || 'father', phone: req.body.phone, email: req.body.email,
    });
    res.status(201).json({ success: true, data: parent });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/me/emergency-contacts', async (req, res) => {
  try {
    const student = await loadOwnStudent(req);
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not found' });
    if (!req.body.name || !req.body.phone) return res.status(400).json({ success: false, message: 'Contact name and phone are required' });
    const contact = await EmergencyContact.create({
      student_id: student._id, college_id: student.college_id,
      name: req.body.name, relation: req.body.relation, phone: req.body.phone,
    });
    res.status(201).json({ success: true, data: contact });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/me/documents', upload.single('file'), async (req, res) => {
  try {
    const student = await loadOwnStudent(req);
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not found' });
    if (!req.file) return res.status(400).json({ success: false, message: 'File is required' });
    const doc = await StudentDocument.create({
      student_id: student._id, college_id: student.college_id,
      doc_type: req.body.doc_type || 'aadhaar', file_path: upload.relativePath(req.file), original_name: req.file.originalname,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Export students as Excel (must be before /:id) ───────────────────────────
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
      'Room':         s.room_id?.room_number || 'Not assigned',
      'Bed':          s.bed_id?.bed_label || 'Not assigned',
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

// ── Download blank bulk-import template (must be before /:id) ───────────────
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

// ── Get single student (staff, or the student for their own record) ─────────
router.get('/:id', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id)
      .populate('user_id', 'name email phone avatar last_login')
      .populate('college_id', 'name')
      .populate('hostel_id', 'name')
      .populate('room_id', 'room_number capacity')
      .populate('bed_id', 'bed_label');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    // Access control: students can only read their own full record.
    if (req.user.user_type === 'student') {
      if (student.user_id?._id?.toString() !== req.user._id.toString()) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this student' });
      }
    } else if (req.user.user_type !== 'super_admin' && req.college_id && (student.college_id?._id || student.college_id)?.toString() !== req.college_id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this student' });
    }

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
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (req.user.user_type !== 'super_admin' && req.college_id && student.college_id?.toString() !== req.college_id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this student' });
    }
    // Only allow editable profile fields (never user_id, college_id, room links, etc.)
    const updates = pickFields(req.body, STUDENT_PROFILE_FIELDS);
    if (req.body.hostel_admission_no !== undefined) {
      const normalizedAdmissionNo = normalizeAdmissionNo(req.body.hostel_admission_no);
      if (normalizedAdmissionNo) await assertUniqueAdmissionNo(student.college_id, normalizedAdmissionNo, student._id);
      updates.hostel_admission_no = normalizedAdmissionNo;
    }
    if (req.body.phone !== undefined) {
      await User.findByIdAndUpdate(student.user_id, { phone: req.body.phone });
    }
    const updated = await Student.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    res.json({ success: true, data: updated });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
});

// ── Reset student password (manual admin reset, one-time temp password) ─────
router.post('/:id/reset-password', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.params.id, ...collegeScope(req) }).select('user_id reg_no college_id');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const user = await User.findOne({ _id: student.user_id, college_id: student.college_id, user_type: 'student' });
    if (!user) return res.status(404).json({ success: false, message: 'Student account not found' });

    const temporary_password = generateTempPassword();
    user.password = temporary_password;
    user.must_change_password = true;
    user.session_version += 1;
    await user.save();

    res.json({
      success: true,
      data: {
        reg_no: student.reg_no,
        email: user.email?.endsWith('@mesce.lh') ? undefined : user.email,
        temporary_password,
      },
    });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Allocate room ────────────────────────────────────────────────────────────
router.post('/:id/allocate', authorize('super_admin', 'college_admin', 'warden'), residenceHandler(async (req, res) => {
  try {
    const { hostel_id, room_id, bed_id, academic_year } = req.body;
    const student_id = req.params.id;

    const student = await Student.findOne({ _id: student_id, ...collegeScope(req) });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const allocation = await moveStudent(student, { hostel_id, room_id, bed_id, academic_year, allocated_by: req.user._id });
    res.status(201).json({ success: true, data: allocation });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
}));

// ── Get student QR ───────────────────────────────────────────────────────────
router.get('/:id/qr', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id).select('qr_code reg_no user_id college_id');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (req.user.user_type === 'student') {
      if (student.user_id?.toString() !== req.user._id.toString()) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this QR' });
      }
    } else if (req.user.user_type !== 'super_admin' && req.college_id && student.college_id?.toString() !== req.college_id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this QR' });
    }
    // Regenerate if missing
    if (!student.qr_code) {
      const qr = await QRCode.toDataURL(JSON.stringify({ student_id: student._id, reg_no: student.reg_no }));
      student.qr_code = qr;
      await student.save();
    }
    res.json({ success: true, data: { qr_code: student.qr_code, reg_no: student.reg_no } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Upload document (staff, or the student for their own record) ────────────
router.post('/:id/documents', async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (!canAccessDocument(req, student)) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    res.locals.documentStudent = student;
    next();
  } catch (err) { next(err); }
}, upload.single('file'), async (req, res) => {
  try {
    const student = res.locals.documentStudent;
    if (!req.file) return res.status(400).json({ success: false, message: 'File is required' });
    const doc = await StudentDocument.create({
      student_id: req.params.id,
      college_id: student.college_id,
      doc_type: req.body.doc_type,
      file_path: upload.relativePath(req.file),
      original_name: req.file.originalname
    });
    res.status(201).json({ success: true, data: doc });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Add parent ───────────────────────────────────────────────────────────────
router.post('/:id/parents', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.params.id, ...collegeScope(req) });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const parent = await Parent.create({ ...pickFields(req.body, PARENT_FIELDS), student_id: req.params.id, college_id: student.college_id });
    res.status(201).json({ success: true, data: parent });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Add medical ──────────────────────────────────────────────────────────────
router.put('/:id/medical', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.params.id, ...collegeScope(req) });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const medical = await StudentMedical.findOneAndUpdate(
      { student_id: req.params.id },
      { ...pickFields(req.body, MEDICAL_FIELDS), student_id: req.params.id, college_id: student.college_id },
      { upsert: true, new: true }
    );
    res.json({ success: true, data: medical });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Add disciplinary record ──────────────────────────────────────────────────
router.post('/:id/disciplinary', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.params.id, ...collegeScope(req) });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const record = await DisciplinaryRecord.create({
      ...pickFields(req.body, DISCIPLINARY_FIELDS),
      student_id: req.params.id,
      college_id: student.college_id,
      recorded_by: req.user._id
    });
    res.status(201).json({ success: true, data: record });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Bulk import students via Excel ───────────────────────────────────────────
router.post('/bulk-import', authorize('super_admin', 'college_admin'), upload.spreadsheet.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'File is required' });
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);

    const results = { success: 0, failed: 0, errors: [], credentials: [] };
    const effectiveCollegeId = req.college_id;
    if (!isValidObjectId(effectiveCollegeId)) {
      return res.status(400).json({ success: false, message: 'Select a college before importing students' });
    }

    for (const row of rows) {
      let user;
      try {
        const reg_no = row.reg_no ? String(row.reg_no).trim() : '';
        if (!reg_no) throw new Error('reg_no is required');
        const normalizedAdmissionNo = normalizeAdmissionNo(row.hostel_admission_no);
        if (normalizedAdmissionNo) await assertUniqueAdmissionNo(effectiveCollegeId, normalizedAdmissionNo);

        const temporary_password = generateTempPassword();
        user = await User.create({
          college_id: effectiveCollegeId,
          name: row.name, email: row.email, phone: row.phone,
          password: temporary_password,
          must_change_password: true,
          user_type: 'student'
        });

        const studentId = new mongoose.Types.ObjectId();
        const qr_code = await QRCode.toDataURL(JSON.stringify({ student_id: studentId, reg_no, college_id: effectiveCollegeId }));
        await Student.create({
          _id: studentId,
          ...pickFields(row, STUDENT_PROFILE_FIELDS),
          reg_no,
          ...(normalizedAdmissionNo ? { hostel_admission_no: normalizedAdmissionNo } : {}),
          user_id: user._id,
          college_id: effectiveCollegeId,
          qr_code
        });
        results.success++;
        results.credentials.push({ reg_no, email: row.email, temporary_password });
      } catch (e) {
        if (user?._id) await User.deleteOne({ _id: user._id }).catch(() => {});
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

router.post('/room-requests', requireCompleteProfile, async (req, res) => {
  try {
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (!await validRoomPreferences(student.college_id, req.body)) {
      return res.status(400).json({ success: false, message: 'Choose room preferences from your college' });
    }
    const { preferred_hostel_id, preferred_room_id, preferred_room_type_id, preferred_bed_id, remarks } = req.body;
    const request = await RoomRequest.create({
      preferred_hostel_id, preferred_room_id, preferred_room_type_id, preferred_bed_id, remarks,
      student_id: student._id, college_id: student.college_id,
    });
    res.status(201).json({ success: true, data: request });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/room-requests/:id', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const request = await RoomRequest.findOneAndUpdate({ _id: req.params.id, ...collegeScope(req) }, {
      status: req.body.status,
      remarks: req.body.remarks,
      reviewed_by: req.user._id,
      reviewed_at: new Date()
    }, { new: true, runValidators: true });
    if (!request) return res.status(404).json({ success: false, message: 'Request not found' });
    return res.json({ success: true, data: request });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Student Checkout / Graduation ─────────────────────────────────────────────
const { CheckoutLog } = require('../models/NewFeatures');

router.put('/:id/checkout', authorize('super_admin', 'college_admin', 'warden'), residenceHandler(async (req, res) => {
  try {
    const { Invoice } = require('../models/Operations');
    const student = await Student.findOne({ _id: req.params.id, ...collegeScope(req) }).populate('user_id', 'name');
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

    await releaseStudent(student, { checkout: true });

    // Step 5: Deactivate user account
    await User.findByIdAndUpdate(student.user_id, { is_active: false });

    // Step 6: Log checkout
    await CheckoutLog.create({
      student_id: student._id, college_id: student.college_id,
      checkout_by: req.user._id, reason, remarks,
      had_dues: totalDues > 0, dues_amount: totalDues, override_reason,
    });

    res.json({ success: true, message: `${student.user_id?.name} checked out successfully`, data: { reason, dues_waived: totalDues > 0 && !!override_reason } });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.message }); }
}));

// ── Emergency contacts ────────────────────────────────────────────────────────
router.get('/:id/emergency-contacts', async (req, res) => {
  try {
    const filter = { _id: req.params.id, ...collegeScope(req) };
    if (req.user.user_type === 'student') filter.user_id = req.user._id;
    const student = await Student.findOne(filter).select('college_id');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const contacts = await EmergencyContact.find({ student_id: student._id, college_id: student.college_id });
    res.json({ success: true, data: contacts });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

router.post('/:id/emergency-contacts', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.params.id, ...collegeScope(req) });
    if (!student) return res.status(404).json({ success:false, message:'Student not found' });
    const contact = await EmergencyContact.create({ ...pickFields(req.body, EMERGENCY_FIELDS), student_id: req.params.id, college_id: student.college_id });
    res.status(201).json({ success:true, data:contact });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

router.delete('/:id/emergency-contacts/:contactId', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const contact = await EmergencyContact.findOneAndDelete({
      _id: req.params.contactId, student_id: req.params.id, ...collegeScope(req),
    });
    if (!contact) return res.status(404).json({ success: false, message: 'Contact not found' });
    res.json({ success:true, message:'Deleted' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

module.exports = router;

