const express = require('express');
const router = express.Router();
const { Campus, Hostel, Block, Floor, RoomType } = require('../models/Infrastructure');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');

const User = require('../models/User');

router.use(protect, tenantGuard);

async function hostelDetails(body, collegeId) {
  const { name, campus_id, gender, warden_id, total_capacity } = body;
  if (campus_id && !await Campus.exists({ _id: campus_id, college_id: collegeId })) return null;
  if (warden_id && !await User.exists({ _id: warden_id, college_id: collegeId, user_type: 'warden' })) return null;
  return { name, campus_id, gender, warden_id, total_capacity };
}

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
    const details = await hostelDetails(req.body, req.college_id);
    if (!details) return res.status(400).json({ success: false, message: 'Choose a campus and staff from this college' });
    const hostel = await Hostel.create({ ...details, college_id: req.college_id });
    res.status(201).json({ success: true, data: hostel });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const hostel = await Hostel.findOne({ _id: req.params.id, ...collegeScope(req) })
      .populate('campus_id', 'name').populate('warden_id', 'name email');
    if (!hostel) return res.status(404).json({ success: false, message: 'Hostel not found' });
    return res.json({ success: true, data: hostel });
  } catch (err) { return res.status(400).json({ success: false, message: 'Invalid hostel' }); }
});

router.put('/:id', authorize('super_admin','college_admin'), async (req, res) => {
  try {
    const filter = { _id: req.params.id, ...collegeScope(req) };
    const hostel = await Hostel.findOne(filter);
    if (!hostel) return res.status(404).json({ success: false, message: 'Hostel not found' });
    const details = await hostelDetails(req.body, hostel.college_id);
    if (!details) return res.status(400).json({ success: false, message: 'Choose a campus and staff from this college' });
    const updated = await Hostel.findOneAndUpdate(filter, details, { new: true, runValidators: true });
    return res.json({ success: true, data: updated });
  } catch (err) { return res.status(400).json({ success: false, message: 'Invalid hostel details' }); }
});

// ── Blocks ───────────────────────────────────────────────────────────────────
router.get('/:hostelId/blocks', async (req, res) => {
  const blocks = await Block.find({ hostel_id: req.params.hostelId, ...collegeScope(req) });
  res.json({ success: true, data: blocks });
});

router.post('/:hostelId/blocks', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const hostel = await Hostel.findOne({ _id: req.params.hostelId, ...collegeScope(req) }).select('college_id');
    if (!hostel) return res.status(404).json({ success: false, message: 'Hostel not found' });
    const block = await Block.create({
      hostel_id: hostel._id,
      college_id: hostel.college_id,
      name: req.body.name
    });
    res.status(201).json({ success: true, data: block });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Floors ───────────────────────────────────────────────────────────────────
router.get('/blocks/:blockId/floors', async (req, res) => {
  const floors = await Floor.find({ block_id: req.params.blockId, ...collegeScope(req) }).sort('floor_no');
  res.json({ success: true, data: floors });
});

router.post('/blocks/:blockId/floors', authorize('super_admin','college_admin','warden'), async (req, res) => {
  try {
    const block = await Block.findOne({ _id: req.params.blockId, ...collegeScope(req) }).select('college_id');
    if (!block) return res.status(404).json({ success: false, message: 'Block not found' });
    const floor = await Floor.create({
      block_id: block._id,
      college_id: block.college_id,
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
    const { name, default_fee, amenities } = req.body;
    const rt = await RoomType.create({ name, default_fee, amenities, college_id: req.college_id });
    res.status(201).json({ success: true, data: rt });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
