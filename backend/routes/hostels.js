const express = require('express');
const router = express.Router();
const { Hostel, Block, Floor, Room, Bed, RoomType } = require('../models/Infrastructure');
const { protect, authorize, tenantGuard } = require('../middleware/auth');

router.use(protect, tenantGuard);

// ── Hostels ─────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    const hostels = await Hostel.find(filter).populate('campus_id', 'name').populate('warden_id', 'name email');
    res.json({ success: true, data: hostels });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/', authorize('super_admin','college_admin'), async (req, res) => {
  try {
    const hostel = await Hostel.create({ ...req.body, college_id: req.body.college_id || req.college_id });
    res.status(201).json({ success: true, data: hostel });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/:id', async (req, res) => {
  const hostel = await Hostel.findById(req.params.id).populate('campus_id warden_id');
  res.json({ success: true, data: hostel });
});

router.put('/:id', authorize('super_admin','college_admin'), async (req, res) => {
  const hostel = await Hostel.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json({ success: true, data: hostel });
});

// ── Blocks ───────────────────────────────────────────────────────────────────
router.get('/:hostelId/blocks', async (req, res) => {
  const blocks = await Block.find({ hostel_id: req.params.hostelId });
  res.json({ success: true, data: blocks });
});

router.post('/:hostelId/blocks', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const block = await Block.create({
      hostel_id: req.params.hostelId,
      college_id: req.body.college_id || req.college_id,
      name: req.body.name
    });
    res.status(201).json({ success: true, data: block });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Floors ───────────────────────────────────────────────────────────────────
router.get('/blocks/:blockId/floors', async (req, res) => {
  const floors = await Floor.find({ block_id: req.params.blockId }).sort('floor_no');
  res.json({ success: true, data: floors });
});

router.post('/blocks/:blockId/floors', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const floor = await Floor.create({
      block_id: req.params.blockId,
      college_id: req.body.college_id || req.college_id,
      floor_no: req.body.floor_no
    });
    res.status(201).json({ success: true, data: floor });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Room Types ────────────────────────────────────────────────────────────────
router.get('/room-types/all', async (req, res) => {
  const filter = req.college_id ? { college_id: req.college_id } : {};
  const types = await RoomType.find(filter);
  res.json({ success: true, data: types });
});

router.post('/room-types/all', authorize('super_admin','college_admin'), async (req, res) => {
  try {
    const rt = await RoomType.create({ ...req.body, college_id: req.body.college_id || req.college_id });
    res.status(201).json({ success: true, data: rt });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
