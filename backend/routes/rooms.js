const express = require('express');
const router = express.Router();
const { Room, Bed, RoomType, Hostel, Block, Floor } = require('../models/Infrastructure');
const { Student } = require('../models/Student');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');

router.use(protect, tenantGuard);

// Attach the list of current student occupants to each room.
const attachOccupants = async (rooms, scope) => {
  const list = Array.isArray(rooms) ? rooms : [rooms];
  const roomIds = list.map(r => r._id);
  if (!roomIds.length) return [];

  const students = await Student.find({ room_id: { $in: roomIds }, is_active: true, ...scope })
    .populate('user_id', 'name email phone')
    .populate('bed_id', 'bed_label')
    .select('reg_no course department year user_id room_id bed_id');

  const byRoom = {};
  for (const s of students) {
    const rid = s.room_id?.toString();
    if (!rid) continue;
    (byRoom[rid] = byRoom[rid] || []).push({
      _id: s._id,
      reg_no: s.reg_no,
      name: s.user_id?.name,
      email: s.user_id?.email,
      phone: s.user_id?.phone,
      course: s.course,
      department: s.department,
      year: s.year,
      bed_label: s.bed_id?.bed_label || null,
    });
  }
  return list.map(r => ({ ...(r.toObject ? r.toObject() : r), occupants: byRoom[r._id.toString()] || [] }));
};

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

    // Students only need room availability; do not expose other students' contact details.
    const withOccupants = req.user.user_type === 'student'
      ? rooms.map(r => ({ ...(r.toObject ? r.toObject() : r), occupants: [] }))
      : await attachOccupants(rooms, collegeScope(req));
    res.json({ success: true, count: withOccupants.length, data: withOccupants });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET single room with beds + occupants
router.get('/:id', async (req, res) => {
  try {
    const room = await Room.findById(req.params.id)
      .populate('room_type_id block_id floor_id hostel_id');
    if (!room) return res.status(404).json({ success: false, message: 'Room not found' });
    if (req.user.user_type !== 'super_admin' && req.college_id && room.college_id?.toString() !== req.college_id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this room' });
    }
    const isStudent = req.user.user_type === 'student';
    const [beds, withOccupants] = await Promise.all([
      isStudent ? [] : Bed.find({ room_id: req.params.id, college_id: room.college_id }),
      isStudent
        ? Promise.resolve([{ ...(room.toObject ? room.toObject() : room), occupants: [] }])
        : attachOccupants(room, { college_id: room.college_id }),
    ]);
    res.json({ success: true, data: { ...withOccupants[0], beds } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST create room
router.post('/', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const { hostel_id, block_id, floor_id, room_type_id, room_number, capacity, amenities, status } = req.body;
    const hostel = await Hostel.findOne({ _id: hostel_id, ...collegeScope(req) }).select('college_id');
    if (!hostel) return res.status(404).json({ success: false, message: 'Hostel not found' });
    const college_id = hostel.college_id;
    const [block, floor, roomType] = await Promise.all([
      Block.exists({ _id: block_id, hostel_id, college_id }),
      Floor.findOne({ _id: floor_id, block_id, college_id }).select('floor_no'),
      room_type_id ? RoomType.exists({ _id: room_type_id, college_id }) : true,
    ]);
    if (!block || !floor || !roomType) {
      return res.status(400).json({ success: false, message: 'The room location and type must belong to this college' });
    }
    const room = await Room.create({
      hostel_id, block_id, floor_id, room_type_id, room_number, capacity, amenities, status,
      floor_no: floor.floor_no, college_id,
    });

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
    const filter = { _id: req.params.id, ...collegeScope(req) };
    const current = await Room.findOne(filter);
    if (!current) return res.status(404).json({ success: false, message: 'Room not found' });
    const { room_number, capacity, amenities, status, room_type_id } = req.body;
    if (room_type_id && !await RoomType.exists({ _id: room_type_id, college_id: current.college_id })) {
      return res.status(400).json({ success: false, message: 'Choose a room type from this college' });
    }
    const room = await Room.findOneAndUpdate(filter, { room_number, capacity, amenities, status, room_type_id }, { new: true, runValidators: true });
    return res.json({ success: true, data: room });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE room (only if unoccupied)
router.delete('/:id', authorize('super_admin', 'college_admin'), async (req, res) => {
  try {
    const room = await Room.findOne({ _id: req.params.id, ...collegeScope(req) });
    if (!room) return res.status(404).json({ success: false, message: 'Room not found' });
    if (room.occupied > 0) return res.status(400).json({ success: false, message: 'Cannot delete occupied room' });
    await Bed.deleteMany({ room_id: room._id, college_id: room.college_id });
    await room.deleteOne();
    res.json({ success: true, message: 'Room deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET beds of a room
router.get('/:id/beds', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
  try {
    const beds = await Bed.find({ room_id: req.params.id, ...collegeScope(req) });
    res.json({ success: true, data: beds });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET room availability summary
router.get('/summary/availability', authorize('super_admin', 'college_admin', 'warden'), async (req, res) => {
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
