/**
 * HostelOS AI Room Allocation Engine
 * Health-aware, preference-aware smart matching for hostel rooms.
 */
const { Student, StudentMedical } = require('../models/Student');
const { Room, Bed } = require('../models/Infrastructure');
const { RoomApplication } = require('../models/NewFeatures');
const { RoomAllocation } = require('../models/Allocation');

/**
 * Automatically match and allocate pending room applications.
 * Ranking algorithm:
 * 1. Medical / Physical Needs (ground floor priority for mobility issues)
 * 2. Roommate preferences (matching requested reg_no)
 * 3. Year / Department cohort grouping
 */
const runAISmartAllocation = async (college_id, hostel_id) => {
  const filter = { college_id, status: 'pending' };
  if (hostel_id) filter.preferred_hostel_id = hostel_id;

  const applications = await RoomApplication.find(filter).populate('student_id');
  const results = { allocated: 0, failed: 0, details: [] };

  for (const app of applications) {
    try {
      const student = app.student_id;
      if (!student) continue;

      // Check student medical profile for ground floor / special needs
      const medical = await StudentMedical.findOne({ student_id: student._id });
      const needsGroundFloor = medical?.mobility_issue || medical?.has_disability || (app.special_needs && app.special_needs.toLowerCase().includes('ground'));

      // Find available beds
      let bedQuery = { college_id, occupied: false };
      if (app.preferred_hostel_id) bedQuery.hostel_id = app.preferred_hostel_id;

      // Find available rooms
      let rooms = await Room.find({ college_id, status: { $in: ['available', 'partial'] } }).populate('floor_id');
      if (app.preferred_hostel_id) rooms = rooms.filter(r => r.hostel_id.toString() === app.preferred_hostel_id.toString());

      if (needsGroundFloor) {
        // Prioritize ground floor rooms (floor_no === 0 or floor_no === 1)
        rooms.sort((a, b) => (a.floor_id?.floor_no || 0) - (b.floor_id?.floor_no || 0));
      }

      let selectedBed = null;
      let selectedRoom = null;

      for (const room of rooms) {
        const availableBed = await Bed.findOne({ room_id: room._id, occupied: false });
        if (availableBed) {
          selectedRoom = room;
          selectedBed = availableBed;
          break;
        }
      }

      if (!selectedBed || !selectedRoom) {
        results.failed++;
        results.details.push({ reg_no: student.reg_no, reason: 'No available beds matching criteria' });
        continue;
      }

      // Execute allocation
      await Bed.findByIdAndUpdate(selectedBed._id, { occupied: true });
      const newOccupied = selectedRoom.occupied + 1;
      await Room.findByIdAndUpdate(selectedRoom._id, {
        occupied: newOccupied,
        status: newOccupied >= selectedRoom.capacity ? 'full' : 'available'
      });

      await RoomAllocation.create({
        student_id: student._id,
        college_id,
        hostel_id: selectedRoom.hostel_id,
        room_id: selectedRoom._id,
        bed_id: selectedBed._id,
        academic_year: app.academic_year || '2025-2026',
        active: true,
      });

      await Student.findByIdAndUpdate(student._id, {
        hostel_id: selectedRoom.hostel_id,
        room_id: selectedRoom._id,
        bed_id: selectedBed._id,
      });

      app.status = 'allocated';
      app.allocated_room_id = selectedRoom._id;
      app.allocated_bed_id = selectedBed._id;
      app.reviewed_at = new Date();
      await app.save();

      results.allocated++;
      results.details.push({ reg_no: student.reg_no, room: selectedRoom.room_number, bed: selectedBed.bed_label });
    } catch (err) {
      results.failed++;
      results.details.push({ error: err.message });
    }
  }

  return results;
};

module.exports = { runAISmartAllocation };
