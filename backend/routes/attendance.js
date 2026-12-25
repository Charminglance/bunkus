const express = require('express');
const router  = express.Router();
const crypto  = require('crypto');
const QRCode  = require('qrcode');
const jwt     = require('jsonwebtoken');
const XLSX    = require('xlsx');
const { AttendanceLog, DailyAttendance, LeaveRequest } = require('../models/Attendance');
const { AttendanceQR } = require('../models/NewFeatures');
const { Student }      = require('../models/Student');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');
const { notify } = require('../utils/notify');
const User = require('../models/User');

router.use(protect, tenantGuard);

// Generate rotating gate QR (guard/warden, anytime)
router.post('/generate-qr', authorize('security_guard','warden','college_admin','super_admin'), async (req, res) => {
  try {
    const { hostel_id, location, direction } = req.body;
    if (!hostel_id) return res.status(400).json({ success:false, message:'hostel_id required' });
    // Resolve college_id from hostel if super_admin has none
    const { Hostel } = require('../models/Infrastructure');
    const hostel = await Hostel.findOne({ _id: hostel_id, ...collegeScope(req) }).select('college_id');
    if (!hostel) return res.status(404).json({ success:false, message:'Hostel not found' });
    const college_id = hostel.college_id;
    await AttendanceQR.updateMany({ hostel_id, college_id, is_active:true }, { is_active:false });
    const token = crypto.randomBytes(32).toString('hex');
    const expires_at = new Date(Date.now() + 2*60*1000);
    await AttendanceQR.create({ college_id, hostel_id, token, location:location||'Main Gate', direction:direction||'in', created_by:req.user._id, expires_at, is_active:true });
    const payload = JSON.stringify({ type:'hostel_attendance', token, hostel_id, location:location||'Main Gate', direction:direction||'in', expires_at:expires_at.toISOString() });
    const qr_image = await QRCode.toDataURL(payload, { width:400, margin:2, color:{ dark:'#1a1a2e', light:'#ffffff' } });
    res.json({ success:true, data:{ qr_image, token, expires_at, location:location||'Main Gate', direction:direction||'in' } });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Student scans gate QR (student identified by JWT - no ambiguity)
router.post('/scan-qr', authorize('student'), async (req, res) => {
  try {
    const { qr_payload } = req.body;
    let parsed; try { parsed = JSON.parse(qr_payload); } catch { return res.status(400).json({ success:false, message:'Invalid QR data' }); }
    if (parsed.type !== 'hostel_attendance') return res.status(400).json({ success:false, message:'Not a gate QR' });
    const qrDoc = await AttendanceQR.findOne({ token:parsed.token, college_id:req.college_id, is_active:true });
    if (!qrDoc || new Date() > qrDoc.expires_at) { if (qrDoc) await AttendanceQR.findByIdAndUpdate(qrDoc._id, { is_active:false }); return res.status(400).json({ success:false, message:'This QR code expired. Ask security for a new one.' }); }
    const student = await Student.findOne({ user_id:req.user._id }).populate('user_id','name phone');
    if (!student) return res.status(404).json({ success:false, message:'Student profile not linked. Contact warden.' });
    if (!student.is_active) return res.status(403).json({ success:false, message:'Account inactive' });
    const tenMinsAgo = new Date(Date.now()-10*60*1000);
    const recent = await AttendanceLog.findOne({ student_id:student._id, direction:parsed.direction, timestamp:{ $gte:tenMinsAgo } });
    if (recent) return res.status(409).json({ success:false, message:`Already marked ${parsed.direction==='in'?'entry':'exit'} in the last 10 minutes` });
    const log = await AttendanceLog.create({ student_id:student._id, college_id:student.college_id, hostel_id:qrDoc.hostel_id, direction:parsed.direction, source:'qr_scan', recorded_by:req.user._id, location:qrDoc.location, timestamp:new Date() });
    const hour = new Date().getHours();
    if (parsed.direction==='out' && hour>=22) {
      const wardens = await User.find({ college_id:student.college_id, user_type:{ $in:['warden','college_admin'] }, is_active:true }).select('_id');
      for (const w of wardens) await notify({ to_user:w._id, college_id:student.college_id, type:'attendance_absent', title:`Late exit: ${student.user_id?.name}`, body:`${student.user_id?.name} (${student.reg_no}) exited at ${new Date().toLocaleTimeString('en-IN')} from ${qrDoc.location}`, link:'/attendance' });
    }
    res.json({ success:true, message:parsed.direction==='in'?'Entry recorded':'Exit recorded', data:{ direction:parsed.direction, location:qrDoc.location, timestamp:log.timestamp, student_name:student.user_id?.name, reg_no:student.reg_no } });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Verify leave pass at gate
router.post('/scan-leave-pass', authorize('security_guard','warden','college_admin','super_admin'), async (req, res) => {
  try {
    const { qr_payload } = req.body;
    let decoded; try { decoded = jwt.verify(qr_payload, process.env.JWT_SECRET); } catch { return res.status(400).json({ success:false, message:'Invalid or expired leave pass QR' }); }
    const leave = await LeaveRequest.findOne({ _id:decoded.leave_id, ...collegeScope(req) }).populate({ path:'student_id', populate:{ path:'user_id', select:'name phone' } });
    if (!leave) return res.status(404).json({ success:false, message:'Leave record not found' });
    if (!['approved','departed'].includes(leave.status)) return res.status(403).json({ success:false, message:`This pass is inactive because the leave status is "${leave.status}".` });
    const now = new Date();
    const isValid = now >= new Date(new Date(leave.start_datetime).getTime()-2*60*60*1000) && now <= new Date(new Date(leave.end_datetime).getTime()+2*60*60*1000);
    res.json({ success:true, valid:isValid, data:{ student:{ name:leave.student_id?.user_id?.name, reg_no:leave.student_id?.reg_no }, leave:{ type:leave.leave_type, destination:leave.destination, from:leave.start_datetime, to:leave.end_datetime, contact:leave.contact_at_destination }, validity:isValid?'Valid leave pass':'Outside the approved dates. Check with the warden.' } });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Manual gate log (warden/security)
router.post('/log', authorize('warden','security_guard','college_admin','super_admin'), async (req, res) => {
  try {
    const { student_id, direction, timestamp, location } = req.body;
    const student = await Student.findOne({ _id:student_id, ...collegeScope(req) });
    if (!student) return res.status(404).json({ success:false, message:'Student not found' });
    const log = await AttendanceLog.create({ student_id, college_id:student.college_id, hostel_id:student.hostel_id, direction, timestamp:timestamp||new Date(), source:'manual', recorded_by:req.user._id, location });
    res.status(201).json({ success:true, data:log });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Get gate logs
router.get('/logs', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id:req.college_id } : {};
    if (req.query.student_id) filter.student_id = req.query.student_id;
    if (req.query.date)       filter.date_only  = req.query.date;
    if (req.query.hostel_id)  filter.hostel_id  = req.query.hostel_id;
    if (req.query.direction)  filter.direction  = req.query.direction;
    if (req.user.user_type === 'student') { const s = await Student.findOne({ user_id:req.user._id }); if (!s) return res.json({ success:true, data:[] }); filter.student_id = s._id; }
    const page=parseInt(req.query.page)||1, limit=parseInt(req.query.limit)||50;
    const [logs, total] = await Promise.all([
      AttendanceLog.find(filter).populate({ path:'student_id', populate:{ path:'user_id', select:'name avatar' }, select:'reg_no user_id' }).sort({ timestamp:-1 }).skip((page-1)*limit).limit(limit),
      AttendanceLog.countDocuments(filter)
    ]);
    res.json({ success:true, data:logs, total, page, pages:Math.ceil(total/limit) });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// WARDEN ONLY: Save daily roll call
router.post('/daily', authorize('warden','college_admin','super_admin'), async (req, res) => {
  try {
    const { records, date, hostel_id } = req.body;
    const rollDate = date || new Date().toISOString().split('T')[0];
    if (!req.college_id) return res.status(400).json({ success:false, message:'Select a college first' });
    const studentIds = [...new Set(records.map(record => record.student_id))];
    const students = await Student.countDocuments({ _id: { $in: studentIds }, college_id:req.college_id, ...(hostel_id ? { hostel_id } : {}) });
    if (students !== studentIds.length) return res.status(400).json({ success:false, message:'Select students from this college and hostel' });
    const ops = records.map(r => ({ updateOne: { filter:{ student_id:r.student_id, college_id:req.college_id, date:rollDate }, update:{ $set:{ student_id:r.student_id, college_id:req.college_id, hostel_id, date:rollDate, status:r.status, remarks:r.remarks||'', marked_by:req.user._id } }, upsert:true } }));
    await DailyAttendance.bulkWrite(ops);
    const absentRecords = records.filter(r => r.status==='absent');
    for (const r of absentRecords) {
      const student = await Student.findById(r.student_id).populate('user_id','_id name');
      if (student?.user_id) await notify({ to_user:student.user_id._id, college_id:req.college_id, type:'attendance_absent', title:'Marked absent', body:`You were marked absent for ${rollDate}. Contact the warden if incorrect.`, link:'/attendance' });
    }
    res.json({ success:true, message:`${records.length} attendance records saved for ${rollDate}` });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Get daily attendance (staff see hostel; students see only their own row)
router.get('/daily', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id:req.college_id } : {};
    filter.date = req.query.date || new Date().toISOString().split('T')[0];
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;
    if (req.user.user_type === 'student') {
      const own = await Student.findOne({ user_id: req.user._id }).select('_id');
      if (!own) return res.json({ success:true, data:[], summary:{ present:0, absent:0, on_leave:0, outing:0, total:0 } });
      filter.student_id = own._id;
    }
    const records = await DailyAttendance.find(filter).populate({ path:'student_id', populate:{ path:'user_id', select:'name phone' }, select:'reg_no user_id room_id department year' }).populate('marked_by','name');
    const summary = { present:records.filter(r=>r.status==='present').length, absent:records.filter(r=>r.status==='absent').length, on_leave:records.filter(r=>r.status==='on_leave').length, outing:records.filter(r=>r.status==='outing').length, total:records.length };
    res.json({ success:true, data:records, summary });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Multi-day attendance sheet
router.get('/sheet', authorize('warden','college_admin','super_admin'), async (req, res) => {
  try {
    const { start_date, end_date, hostel_id } = req.query;
    if (!start_date||!end_date) return res.status(400).json({ success:false, message:'start_date and end_date required' });
    const filter = { college_id:req.college_id, date:{ $gte:start_date, $lte:end_date } };
    if (hostel_id) filter.hostel_id = hostel_id;
    const [records, students] = await Promise.all([
      DailyAttendance.find(filter).sort({ date:1 }),
      Student.find({ college_id:req.college_id, is_active:true, ...(hostel_id?{ hostel_id }:{}) }).populate('user_id','name phone').sort({ reg_no:1 }),
    ]);
    const dates = []; const cur = new Date(start_date); const last = new Date(end_date);
    while (cur<=last) { dates.push(cur.toISOString().split('T')[0]); cur.setDate(cur.getDate()+1); }
    const attMap = {}; records.forEach(r=>{ const sid=r.student_id?.toString(); if(!attMap[sid]) attMap[sid]={}; attMap[sid][r.date]=r.status; });
    const sheet = students.map(s => ({
      student:{ _id:s._id, name:s.user_id?.name, reg_no:s.reg_no, department:s.department, year:s.year },
      attendance:dates.reduce((a,d)=>{ a[d]=attMap[s._id.toString()]?.[d]||'not_marked'; return a; }, {}),
      summary:{ present:dates.filter(d=>attMap[s._id.toString()]?.[d]==='present').length, absent:dates.filter(d=>attMap[s._id.toString()]?.[d]==='absent').length, on_leave:dates.filter(d=>attMap[s._id.toString()]?.[d]==='on_leave').length, not_marked:dates.filter(d=>!attMap[s._id.toString()]?.[d]).length, percentage:dates.length>0?((dates.filter(d=>attMap[s._id.toString()]?.[d]==='present').length/dates.length)*100).toFixed(1):'0.0' },
    }));
    res.json({ success:true, data:sheet, dates });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Export attendance as Excel
router.get('/export', authorize('warden','college_admin','super_admin'), async (req, res) => {
  try {
    const { start_date, end_date, hostel_id } = req.query;
    if (!start_date||!end_date) return res.status(400).json({ success:false, message:'start_date and end_date required' });
    const filter = { college_id:req.college_id, date:{ $gte:start_date, $lte:end_date } };
    if (hostel_id) filter.hostel_id = hostel_id;
    const [records, students] = await Promise.all([
      DailyAttendance.find(filter),
      Student.find({ college_id:req.college_id, is_active:true, ...(hostel_id?{ hostel_id }:{}) }).populate('user_id','name phone'),
    ]);
    const dates=[]; const cur=new Date(start_date);
    while (cur<=new Date(end_date)) { dates.push(cur.toISOString().split('T')[0]); cur.setUTCDate(cur.getUTCDate()+1); }
    const attMap={}; records.forEach(r=>{ const sid=r.student_id?.toString(); if(!attMap[sid]) attMap[sid]={}; attMap[sid][r.date]=r.status; });
    const STATUS_CODE = { present:'P', absent:'A', on_leave:'L', outing:'O' };
    const rows = students.map(s => {
      const row = { 'Reg No':s.reg_no, 'Name':s.user_id?.name||'', 'Department':s.department||'', 'Year':s.year||'', 'Phone':s.user_id?.phone||'' };
      dates.forEach(d=>{ row[d]=STATUS_CODE[attMap[s._id.toString()]?.[d]]||'-'; });
      const present = dates.filter(d=>attMap[s._id.toString()]?.[d]==='present').length;
      row['Total Present']=present; row['Total Absent']=dates.filter(d=>attMap[s._id.toString()]?.[d]==='absent').length;
      row['Attendance %']=dates.length>0?`${((present/dates.length)*100).toFixed(1)}%`:'0%';
      return row;
    });
    const wb=XLSX.utils.book_new(); const ws=XLSX.utils.json_to_sheet(rows);
    ws['!cols']=[{ wch:12 },{ wch:25 },{ wch:20 },{ wch:10 },{ wch:14 },...dates.map(()=>({ wch:12 })),{ wch:14 },{ wch:12 },{ wch:12 }];
    XLSX.utils.book_append_sheet(wb,ws,'Attendance');
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Code','Meaning'],['P','Present'],['A','Absent'],['L','On Leave'],['O','Outing'],['-','Not marked']]),'Legend');
    const buf = XLSX.write(wb,{ type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition',`attachment; filename="attendance_${start_date}_${end_date}.xlsx"`);
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Student summary (students can only read their own summary)
router.get('/summary/:studentId', async (req, res) => {
  try {
    let { studentId } = req.params;
    const target = await Student.findById(studentId).select('_id user_id college_id');
    if (!target) return res.status(404).json({ success:false, message:'Student not found' });
    if (req.user.user_type === 'student') {
      if (target.user_id.toString() !== req.user._id.toString()) {
        return res.status(403).json({ success:false, message:'Not authorized to view another student\'s attendance' });
      }
    } else if (req.user.user_type !== 'super_admin' && req.college_id && target.college_id?.toString() !== req.college_id.toString()) {
      return res.status(403).json({ success:false, message:'Not authorized to view another college\'s student' });
    }
    studentId = target._id.toString();
    const month=req.query.month||(new Date().getMonth()+1), year=req.query.year||new Date().getFullYear();
    const startDate=`${year}-${String(month).padStart(2,'0')}-01`;
    const endDate=`${year}-${String(month).padStart(2,'0')}-${new Date(year,month,0).getDate()}`;
    const [logs,daily] = await Promise.all([
      AttendanceLog.find({ student_id:studentId, date_only:{ $gte:startDate, $lte:endDate } }).sort({ timestamp:-1 }),
      DailyAttendance.find({ student_id:studentId, date:{ $gte:startDate, $lte:endDate } }),
    ]);
    const present=daily.filter(r=>r.status==='present').length;
    const summary={ totalDays:daily.length, present, absent:daily.filter(r=>r.status==='absent').length, onLeave:daily.filter(r=>r.status==='on_leave').length, outing:daily.filter(r=>r.status==='outing').length, percentage:daily.length?((present/daily.length)*100).toFixed(1):'0.0' };
    res.json({ success:true, data:{ logs, daily, summary } });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// Live count
router.get('/live-count', authorize('security_guard','warden','college_admin','super_admin'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id:req.college_id } : {};
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;
    const today = new Date(); today.setHours(0,0,0,0); filter.timestamp = { $gte:today };
    const counts = await AttendanceLog.aggregate([{ $match:filter },{ $group:{ _id:'$direction', count:{ $sum:1 } } }]);
    res.json({ success:true, data:counts });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

module.exports = router;
