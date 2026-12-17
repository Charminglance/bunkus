const express = require('express');
const router = express.Router();
const { Campus, Hostel, Block, Floor, RoomType } = require('../models/Infrastructure');
const { protect, authorize, tenantGuard } = require('../middleware/auth');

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
    const campus = await Campus.create({ ...req.body, college_id: req.body.college_id || req.college_id });
    res.status(201).json({ success: true, data: campus });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id', authorize('super_admin','college_admin'), async (req, res) => {
  const campus = await Campus.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json({ success: true, data: campus });
});

module.exports = router;
