const express = require('express');
const router  = express.Router();
const { AIFlag } = require('../models/Operations');
const { Student } = require('../models/Student');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');
const { runFullAnalysis, getSmartSuggestions } = require('../utils/aiEngine');

router.use(protect, tenantGuard);

router.get('/', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.status)   filter.status   = req.query.status;
    if (req.query.severity) filter.severity = req.query.severity;
    if (req.query.type)     filter.type     = req.query.type;

    const [flags, suggestions] = await Promise.all([
      AIFlag.find(filter)
        .populate({ path: 'student_id', populate: { path: 'user_id', select: 'name' }, select: 'reg_no user_id hostel_id' })
        .sort({ severity: -1, createdAt: -1 }),
      getSmartSuggestions(req.college_id),
    ]);

    res.json({ success: true, data: flags, suggestions });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const flag = await AIFlag.findOneAndUpdate({ _id: req.params.id, ...collegeScope(req) }, { status: req.body.status, acknowledged_by: req.user._id }, { new: true });
    if (!flag) return res.status(404).json({ success: false, message: 'Flag not found' });
    res.json({ success: true, data: flag });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/analyze', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const college_id = req.college_id;
    if (!college_id) return res.status(400).json({ success: false, message: 'College context required' });
    const flags = await runFullAnalysis(college_id);
    const suggestions = await getSmartSuggestions(college_id);
    res.json({ success: true, message: `Checks complete. ${flags.length} new ${flags.length === 1 ? "flag" : "flags"}.`, data: flags, suggestions });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
