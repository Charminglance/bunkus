const { Bed, Hostel, Room, RoomType } = require('../models/Infrastructure');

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

module.exports = { findCollegeAllocationRoom, validRoomPreferences };
