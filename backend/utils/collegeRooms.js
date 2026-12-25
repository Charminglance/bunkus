const { Bed, Hostel, Room, RoomType } = require('../models/Infrastructure');
const { RoomAllocation, HostelHistory } = require('../models/Allocation');
const { Student } = require('../models/Student');
const { serialize } = require('./serialize');

async function validRoomPreferences(college_id, preferences) {
  const { preferred_hostel_id, preferred_room_id, preferred_room_type_id, preferred_bed_id } = preferences;
  const [hostel, room, roomType, bed] = await Promise.all([
    preferred_hostel_id ? Hostel.exists({ _id: preferred_hostel_id, college_id }) : true,
    preferred_room_id ? Room.exists({
      _id: preferred_room_id, college_id, ...(preferred_hostel_id ? { hostel_id: preferred_hostel_id } : {}),
    }) : true,
    preferred_room_type_id ? RoomType.exists({ _id: preferred_room_type_id, college_id }) : true,
    preferred_bed_id ? Bed.exists({
      _id: preferred_bed_id, college_id, ...(preferred_room_id ? { room_id: preferred_room_id } : {}),
    }) : true,
  ]);
  return Boolean(hostel && room && roomType && bed);
}

async function findCollegeAllocationRoom(college_id, room_id, bed_id, hostel_id) {
  const room = await Room.findOne({ _id: room_id, college_id, ...(hostel_id ? { hostel_id } : {}) });
  if (!room) return null;
  if (bed_id && !await Bed.exists({ _id: bed_id, room_id, college_id })) return null;
  return room;
}

const withResidence = action => serialize('residence', action);
const residenceHandler = handler => (req, res, next) => withResidence(() => handler(req, res)).catch(next);
const same = (a, b) => String(a || '') === String(b || '');
const roomError = (status, message) => Object.assign(new Error(message), { status });

async function refreshOccupancy(roomId, college_id) {
  if (!roomId) return;
  const scope = { _id: roomId, college_id };
  const room = await Room.findOne(scope);
  if (!room) return;
  const occupied = await Student.countDocuments({ college_id, room_id: roomId, is_active: { $ne: false } });
  await Room.updateOne(scope, {
    occupied,
    ...(['available', 'full'].includes(room.status) ? { status: occupied >= room.capacity ? 'full' : 'available' } : {}),
  });
}

async function closeResidenceHistory(student, movedAt) {
  const scope = { student_id: student._id, college_id: student.college_id };
  await RoomAllocation.updateMany({ ...scope, active: true }, { active: false });
  await HostelHistory.updateMany({ ...scope, move_out: null }, { move_out: movedAt });
}

async function moveStudent(student, { room_id, bed_id, hostel_id, allocated_by, academic_year }) {
  const college_id = student.college_id;
  if (student.is_active === false) throw roomError(409, 'This student has checked out.');
  const room = await findCollegeAllocationRoom(college_id, room_id, bed_id, hostel_id);
  if (!room) throw roomError(400, 'Choose a room and bed from this college.');
  const sameRoom = same(student.room_id, room._id);
  if (!sameRoom && (['maintenance', 'reserved'].includes(room.status) ||
    await Student.countDocuments({ college_id, room_id: room._id, is_active: { $ne: false } }) >= room.capacity)) {
    throw roomError(409, 'This room has no available capacity.');
  }

  const scope = { student_id: student._id, college_id };
  const bedScope = { _id: bed_id, college_id, room_id: room._id };
  const sameBed = same(student.bed_id, bed_id);
  const reservation = bed_id && !sameBed
    ? await Bed.findOneAndUpdate({ ...bedScope, occupied: false }, { occupied: true }) : null;
  if (bed_id && !sameBed && !reservation) throw roomError(409, 'This bed is already occupied.');

  const position = { hostel_id: room.hostel_id, room_id: room._id, bed_id: bed_id || null };
  if (sameRoom && sameBed) {
    const existing = await RoomAllocation.findOne({ ...scope, active: true, room_id: room._id, bed_id: bed_id || null });
    if (existing) return existing;
  }
  try {
    const outcome = await Student.updateOne({ _id: student._id, college_id, is_active: { $ne: false } }, position);
    if (!outcome.matchedCount) throw roomError(409, 'The student record changed. Refresh and try again.');
  } catch (error) {
    if (reservation) await Bed.updateOne(bedScope, { occupied: false });
    throw error;
  }
  if (student.bed_id && !sameBed) await Bed.updateOne({ _id: student.bed_id, college_id }, { occupied: false });

  const movedAt = new Date();
  await closeResidenceHistory(student, movedAt);
  const year = movedAt.getFullYear();
  const allocation = await RoomAllocation.create({
    ...scope, ...position, allocated_by, academic_year: academic_year || `${year}-${year + 1}`,
  });
  await HostelHistory.create({ ...scope, ...position, move_in: movedAt });
  await refreshOccupancy(room._id, college_id);
  if (!sameRoom) await refreshOccupancy(student.room_id, college_id);
  return allocation;
}

async function releaseStudent(student, { checkout = false } = {}) {
  const college_id = student.college_id;
  await Student.updateOne({ _id: student._id, college_id }, {
    hostel_id: null, room_id: null, bed_id: null, ...(checkout ? { is_active: false } : {}),
  });
  if (student.bed_id) await Bed.updateOne({ _id: student.bed_id, college_id }, { occupied: false });
  await closeResidenceHistory(student, new Date());
  await refreshOccupancy(student.room_id, college_id);
}

module.exports = { moveStudent, releaseStudent, residenceHandler, validRoomPreferences };
