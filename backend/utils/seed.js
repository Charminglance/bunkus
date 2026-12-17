require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const QRCode = require('qrcode');
const User = require('../models/User');
const College = require('../models/College');
const { Campus, Hostel, Block, Floor, Room, Bed, RoomType } = require('../models/Infrastructure');
const { Student } = require('../models/Student');
const { AccountsLedger } = require('../models/Operations');
const { StaffProfile } = require('../models/Extras');
const { MonthlyBillTemplate } = require('../models/MonthlyBill');
const { LH_STUDENTS } = require('./seedData');

// Safe by default: existing records are kept. Pass --reset to wipe and rebuild.
const RESET = process.argv.includes('--reset');

// Demo passwords can be overridden with env vars so they are not fixed in the repo.
const ADMIN_PASSWORD   = process.env.SEED_PASSWORD || 'Admin@123';
const STUDENT_PASSWORD = process.env.SEED_STUDENT_PASSWORD || 'Student@123';
const STAFF_PASSWORD   = process.env.SEED_STAFF_PASSWORD || 'Staff@123';
const MESS_PASSWORD    = process.env.SEED_MESS_PASSWORD || ADMIN_PASSWORD;
const GUARD_PASSWORD   = process.env.SEED_GUARD_PASSWORD || ADMIN_PASSWORD;

const ensureUser = async (data) => {
  const existing = await User.findOne({ email: data.email });
  if (existing) return existing;
  return User.create(data);
};

const ensureLedger = async (college_id, name, type) => {
  const existing = await AccountsLedger.findOne({ college_id, name });
  if (existing) return existing;
  return AccountsLedger.create({ college_id, name, type });
};

const seed = async () => {
  await connectDB();
  console.log(`\n🌱 Seeding HostelOS with MES College LH data (${RESET ? 'RESET' : 'safe'} mode)...\n`);

  if (RESET) {
    console.log('⚠️  --reset given: deleting existing hostel data...');
    await Promise.all([
      User.deleteMany({}), College.deleteMany({}), Campus.deleteMany({}),
      Hostel.deleteMany({}), Block.deleteMany({}), Floor.deleteMany({}),
      Room.deleteMany({}), Bed.deleteMany({}), RoomType.deleteMany({}),
      Student.deleteMany({}), AccountsLedger.deleteMany({}),
      StaffProfile.deleteMany({}), MonthlyBillTemplate.deleteMany({}),
    ]);
  } else {
    const alreadySeeded = await College.findOne({ subdomain: 'mesce' });
    console.log(alreadySeeded
      ? 'ℹ️  Existing data found. Missing records will be added; existing ones are kept.'
      : 'ℹ️  No existing data. Creating demo data.');
  }

  // ── Super Admin ──────────────────────────────────────────────────────────────
  await ensureUser({ name: 'Super Admin', email: 'superadmin@hostel.com', password: ADMIN_PASSWORD, user_type: 'super_admin', phone: '9000000000' });
  console.log(`✅ Super Admin    → superadmin@hostel.com / ${ADMIN_PASSWORD}`);

  // ── MES College (from bill header) ───────────────────────────────────────────
  let college = await College.findOne({ subdomain: 'mesce' });
  if (!college) {
    college = await College.create({
      name: 'MES College of Engineering',
      subdomain: 'mesce',
      address: 'Kuttipuram, Malappuram, Kerala - 679573',
      phone: '9898989898',
      email: 'lh@mesce.ac.in',
      settings: {
        currency: 'INR', timezone: 'Asia/Kolkata',
        enable_qr_attendance: true,
        night_curfew_time: '22:00', morning_roll_call: '06:30',
      },
    });
  }

  // ── Users ────────────────────────────────────────────────────────────────────
  await ensureUser({ college_id: college._id, name: 'College Administrator', email: 'admin@mesce.ac.in', password: ADMIN_PASSWORD, user_type: 'college_admin', phone: '9100000001' });
  console.log(`✅ College Admin  → admin@mesce.ac.in / ${ADMIN_PASSWORD}`);

  const warden = await ensureUser({ college_id: college._id, name: 'Mrs. Warden', email: 'warden@mesce.ac.in', password: ADMIN_PASSWORD, user_type: 'warden', phone: '9100000002' });
  console.log(`✅ Warden         → warden@mesce.ac.in / ${ADMIN_PASSWORD}`);

  await ensureUser({ college_id: college._id, name: 'Mess In-charge', email: 'mess@mesce.ac.in', password: MESS_PASSWORD, user_type: 'mess_admin', phone: '9100000004' });
  console.log(`✅ Mess Admin     → mess@mesce.ac.in / ${MESS_PASSWORD}`);

  await ensureUser({ college_id: college._id, name: 'Security Guard', email: 'security@mesce.ac.in', password: GUARD_PASSWORD, user_type: 'security_guard', phone: '9100000003' });
  console.log(`✅ Security       → security@mesce.ac.in / ${GUARD_PASSWORD}`);

  // Staff from bill (Staff section)
  const libUser = await ensureUser({ college_id: college._id, name: 'Agnes Thomas M', email: 'agnes@mesce.ac.in', password: STAFF_PASSWORD, user_type: 'staff', phone: '9100000005' });
  const existingStaff = await StaffProfile.findOne({ user_id: libUser._id });
  if (!existingStaff) {
    await StaffProfile.create({ user_id: libUser._id, college_id: college._id, designation: 'Staff', department: 'Hostel', location: 'Hostel Office', location_type: 'college_office', working_hours: '9:00 AM – 5:00 PM' });
  }
  console.log(`✅ Staff          → agnes@mesce.ac.in / ${STAFF_PASSWORD}`);

  // ── Campus & Hostel ──────────────────────────────────────────────────────────
  let campus = await Campus.findOne({ college_id: college._id, name: 'Main Campus' });
  if (!campus) campus = await Campus.create({ college_id: college._id, name: 'Main Campus', address: 'Kuttipuram, Kerala' });

  let hostel = await Hostel.findOne({ college_id: college._id, name: 'MES College Hostel Block A' });
  if (!hostel) {
    hostel = await Hostel.create({
      college_id: college._id, campus_id: campus._id,
      name: 'MES College Hostel Block A',
      gender: 'female',  // configurable when adding hostel: 'male', 'co-ed'
      warden_id: warden._id,
      total_capacity: 500,
    });
  }

  // ── Room Types (matching bill HRR values) ────────────────────────────────────
  const roomTypeDefs = [
    { name: 'Standard Room',  default_fee: 1500, amenities: ['Fan', 'Common Bathroom'] },
    { name: 'Old Block Room', default_fee: 1300, amenities: ['Fan', 'Common Bathroom'] },
    { name: 'Senior Room',    default_fee: 1200, amenities: ['Fan', 'Common Bathroom'] },
    { name: 'Partial Month',  default_fee: 750,  amenities: ['Fan', 'Common Bathroom'] },
  ];
  const roomTypes = {};
  for (const rt of roomTypeDefs) {
    let doc = await RoomType.findOne({ college_id: college._id, name: rt.name });
    if (!doc) doc = await RoomType.create({ college_id: college._id, ...rt });
    roomTypes[rt.name] = doc;
  }
  const standard = roomTypes['Standard Room'];

  // ── Infrastructure (only create if no rooms exist yet) ───────────────────────
  let roomCount = await Room.countDocuments({ college_id: college._id });
  if (roomCount === 0) {
    const block = await Block.create({ hostel_id: hostel._id, college_id: college._id, name: 'Main Block' });
    const floors = await Floor.insertMany([
      { block_id: block._id, college_id: college._id, floor_no: 0 },
      { block_id: block._id, college_id: college._id, floor_no: 1 },
      { block_id: block._id, college_id: college._id, floor_no: 2 },
      { block_id: block._id, college_id: college._id, floor_no: 3 },
    ]);

    // Create rooms (20 rooms × 4 floors)
    let rn = 101;
    for (const fl of floors) {
      for (let i = 0; i < 5; i++) {
        const r = await Room.create({ college_id: college._id, hostel_id: hostel._id, block_id: block._id, floor_id: fl._id, floor_no: fl.floor_no, room_type_id: standard._id, room_number: String(rn++), capacity: 3, occupied: 0, status: 'available' });
        await Bed.insertMany([
          { room_id: r._id, college_id: college._id, bed_label: 'A', occupied: false },
          { room_id: r._id, college_id: college._id, bed_label: 'B', occupied: false },
          { room_id: r._id, college_id: college._id, bed_label: 'C', occupied: false },
        ]);
      }
    }
    console.log('✅ 20 rooms and 60 beds created');
  } else {
    console.log(`ℹ️  Rooms already exist (${roomCount}). Skipping room creation.`);
  }

  // ── Seed students from LH bill (skip users that already exist) ───────────────
  let createdStudents = 0;
  console.log(`\n📚 Checking ${LH_STUDENTS.length} students from LH Monthly Bill...`);
  for (let i = 0; i < LH_STUDENTS.length; i++) {
    const [admNo, name] = LH_STUDENTS[i];
    const email = `${admNo.toLowerCase()}@mesce.lh`;
    try {
      if (await User.findOne({ email })) continue;
      const u = await User.create({ college_id: college._id, name, email, password: STUDENT_PASSWORD, user_type: 'student', phone: `91000${String(i + 10000).slice(1)}` });
      const qr = await QRCode.toDataURL(JSON.stringify({ student_id: u._id, reg_no: admNo, college_id: college._id }));
      await Student.create({
        user_id: u._id, college_id: college._id,
        reg_no: admNo,
        hostel_admission_no: admNo,
        course: 'B.Tech', department: 'Engineering',
        year: '2nd Year',
        hostel_id: hostel._id,
        qr_code: qr,
        is_active: true,
      });
      createdStudents++;
    } catch (e) { /* skip duplicates */ }
  }
  console.log(`✅ Students ready (${createdStudents} new). Login: MESCEKT18133@mesce.lh / ${STUDENT_PASSWORD}`);

  // ── Fee Ledgers ──────────────────────────────────────────────────────────────
  const ledgers = [
    ['Monthly Hostel Bill', 'income'], ['Room Rent (HRR)', 'income'], ['Mess Charge (HMCH)', 'income'],
    ['Establishment (HEC)', 'income'], ['Staff Wages (HSW)', 'income'], ['Electricity (HELC)', 'income'],
    ['Extra Fine (HEF)', 'income'], ['Common Expense (HCE)', 'income'], ['Maintenance', 'expense'],
  ];
  for (const [name, type] of ledgers) await ensureLedger(college._id, name, type);

  // ── Monthly Bill Template (matching MES LH rates) ────────────────────────────
  const existingTemplate = await MonthlyBillTemplate.findOne({ college_id: college._id });
  if (!existingTemplate) {
    await MonthlyBillTemplate.create({
      college_id: college._id,
      HCE_common_expense: 1,
      HEC_establishment: 300,
      HSW_staff_wages: 398,
      HELC_electricity: 218,
      HTC_telephone: 0,
      HMCH_mess_charge_per_day: 76,
      room_rent_tiers: [
        { label: 'Standard (2020+)', amount: 1500 },
        { label: 'Old Block (LHK)',  amount: 1300 },
        { label: 'Senior (2016-17)', amount: 1200 },
        { label: 'Partial Month',    amount: 750 },
      ],
      last_date_without_fine: 25,
      last_date_with_fine: 31,
    });
  }
  console.log('\n✅ Bill template configured (matching MES LH January 2026 rates)');

  console.log('\n────────────────────────────────────────────────────────────');
  console.log('Role          Email                       Password');
  console.log('────────────────────────────────────────────────────────────');
  console.log(`Super Admin → superadmin@hostel.com     / ${ADMIN_PASSWORD}`);
  console.log(`Admin       → admin@mesce.ac.in         / ${ADMIN_PASSWORD}`);
  console.log(`Warden      → warden@mesce.ac.in        / ${ADMIN_PASSWORD}`);
  console.log(`Mess Admin  → mess@mesce.ac.in          / ${MESS_PASSWORD}`);
  console.log(`Security    → security@mesce.ac.in      / ${GUARD_PASSWORD}`);
  console.log(`Staff       → agnes@mesce.ac.in         / ${STAFF_PASSWORD}`);
  console.log(`Student     → mescekt18133@mesce.lh     / ${STUDENT_PASSWORD}`);
  console.log('────────────────────────────────────────────────────────────\n');
  console.log('Tip: run with --reset to wipe and rebuild all demo data.\n');
  process.exit(0);
};

seed().catch(err => { console.error(err); process.exit(1); });
