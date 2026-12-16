const express = require('express');
const router = express.Router();
const { Room, Bed, RoomType } = require('../models/Infrastructure');
const { protect, authorize, tenantGuard } = require('../middleware/auth');

router.use(protect, tenantGuard);

// GET all rooms (with filters)
router.get('/', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;
    if (req.query.block_id) filter.block_id = req.query.block_id;
    if (req.query.floor_id) filter.floor_id = req.query.floor_id;
    if (req.query.status) filter.status = req.query.status;

    const rooms = await Room.find(filter)
      .populate('room_type_id', 'name default_fee')
      .populate('block_id', 'name')
      .populate('floor_id', 'floor_no')
      .populate('hostel_id', 'name')
      .sort({ room_number: 1 });

    res.json({ success: true, count: rooms.length, data: rooms });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET single room with beds
router.get('/:id', async (req, res) => {
  try {
    const room = await Room.findById(req.params.id)
      .populate('room_type_id block_id floor_id hostel_id');
    const beds = await Bed.find({ room_id: req.params.id });
    res.json({ success: true, data: { ...room.toObject(), beds } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST create room
router.post('/', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const room = await Room.create({ ...req.body, college_id: req.body.college_id || req.college_id });

    // Auto-create beds based on capacity
    const bedLabels = ['A', 'B', 'C', 'D', 'E', 'F'];
    const bedsToCreate = [];
    for (let i = 0; i < (req.body.capacity || 1); i++) {
      bedsToCreate.push({
        room_id: room._id,
        college_id: room.college_id,
        bed_label: req.body.capacity <= 6 ? bedLabels[i] : String(i + 1),
        occupied: false
      });
    }
    const beds = await Bed.insertMany(bedsToCreate);

    res.status(201).json({ success: true, data: { room, beds } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PUT update room
router.put('/:id', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const room = await Room.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    res.json({ success: true, data: room });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE room (only if unoccupied)
router.delete('/:id', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found' });
    if (room.occupied > 0) return res.status(400).json({ success: false, message: 'Cannot delete occupied room' });
    await Bed.deleteMany({ room_id: room._id });
    await room.deleteOne();
    res.json({ success: true, message: 'Room deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET beds of a room
router.get('/:id/beds', async (req, res) => {
  try {
    const beds = await Bed.find({ room_id: req.params.id });
    res.json({ success: true, data: beds });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET room availability summary
router.get('/summary/availability', async (req, res) => {
  try {
    const filter = req.college_id ? { college_id: req.college_id } : {};
    if (req.query.hostel_id) filter.hostel_id = req.query.hostel_id;

    const summary = await Room.aggregate([
      { $match: filter },
      { $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalCapacity: { $sum: '$capacity' },
        totalOccupied: { $sum: '$occupied' }
      }}
    ]);
    res.json({ success: true, data: summary });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
