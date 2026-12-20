const express = require('express');
const router = express.Router();
const { Campus, Hostel, Block, Floor, RoomType } = require('../models/Infrastructure');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');

router.use(protect, tenantGuard);

// ─── Campuses ─────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const filter = {};
  if (req.college_id) filter.college_id = req.college_id;
  else if (req.query.college_id) filter.college_id = req.query.college_id;
  const campuses = await Campus.find(filter).populate('college_id', 'name');
  res.json({ success: true, data: campuses });
});

router.post('/', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const campus = await Campus.create({ name: req.body.name, address: req.body.address, college_id: req.college_id });
    res.status(201).json({ success: true, data: campus });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id', authorize('super_admin','college_admin'), async (req, res) => {
  try {
    const { name, address } = req.body;
    const campus = await Campus.findOneAndUpdate({ _id: req.params.id, ...collegeScope(req) }, { name, address }, { new: true, runValidators: true });
    if (!campus) return res.status(404).json({ success: false, message: 'Campus not found' });
    return res.json({ success: true, data: campus });
  } catch (err) { return res.status(400).json({ success: false, message: 'Invalid campus details' }); }
});

module.exports = router;
