const XLSX = require('xlsx');
// visitors.js
const express = require('express');
const router = express.Router();
const { Visitor } = require('../models/Operations');
const { Student } = require('../models/Student');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');

router.use(protect, tenantGuard);

router.get('/', authorize('warden','college_admin','super_admin','security_guard'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.student_id) filter.visiting_for_student_id = req.query.student_id;
    if (req.query.date) {
      const start = new Date(req.query.date); start.setHours(0,0,0,0);
      const end = new Date(req.query.date); end.setHours(23,59,59,999);
      filter.time_in = { $gte: start, $lte: end };
    }
    const visitors = await Visitor.find(filter)
      .populate({ path: 'visiting_for_student_id', populate: { path: 'user_id', select: 'name' }, select: 'reg_no user_id room_id' })
      .populate('logged_by', 'name')
      .sort({ time_in: -1 });
    res.json({ success: true, data: visitors });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/', authorize('security_guard','warden','college_admin','super_admin'), async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.body.visiting_for_student_id, ...collegeScope(req) }).select('college_id');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const visitor = await Visitor.create({
      ...req.body, visiting_for_student_id: student._id, college_id: student.college_id, logged_by: req.user._id,
    });
    res.status(201).json({ success: true, data: visitor });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id/checkout', authorize('security_guard','warden','college_admin','super_admin'), async (req, res) => {
  try {
    const visitor = await Visitor.findOneAndUpdate({ _id: req.params.id, ...collegeScope(req) }, { time_out: new Date() }, { new: true });
    if (!visitor) return res.status(404).json({ success: false, message: 'Visitor not found' });
    res.json({ success: true, data: visitor });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;

// ── Export visitors as Excel ──────────────────────────────────────────────────
router.get('/export', authorize('warden','college_admin','super_admin','security_guard'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id:req.college_id } : {};
    if (req.query.date) { const s=new Date(req.query.date); s.setHours(0,0,0,0); const e=new Date(req.query.date); e.setHours(23,59,59,999); filter.time_in={ $gte:s,$lte:e }; }
    const visitors = await Visitor.find(filter).populate({ path:'visiting_for_student_id', populate:{ path:'user_id', select:'name' }, select:'reg_no user_id' }).sort({ time_in:-1 });
    const rows = visitors.map(v => ({ 'Visitor Name':v.name, 'Relation':v.relation, 'Phone':v.phone, 'ID Type':v.id_type, 'ID No':v.id_number, 'Purpose':v.purpose, 'Visiting':v.visiting_for_student_id?.user_id?.name, 'Student Reg':v.visiting_for_student_id?.reg_no, 'Time In':v.time_in?new Date(v.time_in).toLocaleString('en-IN'):'', 'Time Out':v.time_out?new Date(v.time_out).toLocaleString('en-IN'):'Still Inside' }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Visitors');
    const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition','attachment; filename="visitors.xlsx"');
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});
