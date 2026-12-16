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

// Students from MES College Hostel Block A Monthly Bill (January 2026)
// hostel_admission_no | name
const LH_STUDENTS = [
  ['MESCEKT18133','Aardra S'],       ['MESCEK20333','Aashi Muhammed'],   ['MESCEKT18460','Abhinanda G M'],
  ['MESCEKT19075','Abna M'],         ['MESCEKT19462','Adheena E K'],      ['MESCEKT18630','Adheena K S'],
  ['MESCEKT17476','Adheethi K S'],   ['MESCEK20176','Adhina Fathima P K'],['MESLHKT17994','Adithya B'],
  ['MESCEK20300','Adithya K V'],     ['MESCEK19915','Adithya Prakash'],   ['MESCEK20497','Afajebin T'],
  ['MESCEKT19292','Afeefa Jabeen T M'],['MESCEKT19362','Afna K A'],       ['MESCEK20213','Afnan M'],
  ['MESCEK19956','Afra'],             ['MESCEK20048','Afreen Nehla'],      ['MESCEK20363','Aisha Rasha C K'],
  ['MESCEKT19448','Akshaya K V'],    ['MESCEKT19490','Akshaya R'],        ['MESCEK20394','Aleesha Shahini T S'],
  ['MESCEK20451','Alfiya Ayman B N'],['MESCEKT18657','Alhana Ismail'],    ['MESCEK19990','Alna K P'],
  ['MESCEK20167','Alreem Showkath'], ['MESCEKT19203','Amal Mariam'],      ['MESCEK20047','Amana'],
  ['MESCEK20348','Amana Feben'],     ['MESLHKT17827','Ameena Rinshaali T'],['MESCEK20112','Amina Arwa V P'],
  ['MESCEKT18101','Amina Farha P'],  ['MESCEKT18600','Amina Najib'],      ['MESCEKT18832','Amina P M'],
  ['MESCEK20441','Amith Jyothi R'],  ['MESCEK20523','Amna Panangattayil'],['MESCEK20352','Amra Faisal'],
  ['MESCEK20241','Amrita P J'],      ['MESCEKT19286','Anagha K'],         ['MESLHKT17941','Anamika M P'],
  ['MESCEKT19528','Anamika M P'],    ['MESCEKT19578','Aneesa A M'],       ['MESCEK20188','Angel Martin'],
  ['MESLHKT17809','Anjana Krishna'], ['MESCEKT18210','Ansila K Aseem'],   ['MESCEKT18459','Anusree K'],
  ['MESCEKT19103','Anvitha C'],      ['MESCEKT19087','Archana K'],        ['MESCEKT19168','Archana M V'],
  ['MESCEKT19226','Archana P'],      ['MESLHKT17928','Ardra Krishna P'],  ['MESLHKT17783','Areej Ponnambath'],
  ['MESLHKT17732','Arshida M'],      ['MESCEK20432','Arwa Shanooj Kanhirala'],['MESCEKT18640','Arya Suraj'],
  ['MESCEK19979','Asla Farhath'],    ['MESCEKT18121','Asla M T'],         ['MESCEK20522','Aslaha Sheheer'],
  ['MESCEK20220','Asna M P'],        ['MESCEKT18325','Asnaa Shaik Mujeef'],['MESCEKT18699','Athulya P'],
  ['MESCEKT19507','Avani K Vinayan'],['MESCEK20316','Avani Devi P R'],    ['MESCEKT19466','Avanthika M'],
  ['MESCEKT18559','Ayana A'],        ['MESCEK20036','Ayana Asgar T C'],   ['MESCEK20254','Ayisha Dhiya K'],
  ['MESCEKT18773','Ayisha Dina'],    ['MESLHKT17508','Ayisha Hiba K K'],  ['MESCEKT19167','Ayisha Hisana K P'],
  ['MESLHKT18011','Ayisha Navvara'], ['MESCEKT17193','Ayisha P A'],       ['MESCEKT19520','Ayisha Rasha E'],
  ['MESLHKT17760','Ayisha Rifa C'],  ['MESCEK20009','Aysha Hida R H'],    ['MESLHKT17652','Aysha K K'],
  ['MESCEKT18432','Aysha Nahan'],    ['MESCEKT18833','Aysha Nidha P'],    ['MESCEKT19214','Aysha P M'],
  ['MESLHKT17788','Aysha Rena'],     ['MESCEKT18437','Aysha Thamanna P V'],['MESCEKT18295','Aysha Zaha Zahir'],
  ['MESCEKT19029','Aysha Zahrin A K'],['MESLHKT17707','Ayshath Rifna'],   ['MESCEK19969','Azin Samra'],
  ['MESCEKT19348','Azzah Noufal'],   ['MESLHKT17932','Bahiya Ashraf Palayil Thottapayil'],
  ['MESCEKT16799','Basima Backer Puthenpeedikayil'],['MESCEKT19602','Bida Mehrin K'],
  ['MESCEKT19120','Danah O'],        ['MESCEK20309','Deva Priya D S'],    ['MESCEKT19038','Devika Kishan S'],
  ['MESCEKT19046','Devika P'],       ['MESLHKT17762','Dhilnaam'],         ['MESCEK20439','Dhiya Fathima P T'],
  ['MESCEKT19176','Dilna Melekat'],  ['MESCEKT18520','Dilshina K P'],     ['MESCEKT18716','Diya'],
  ['MESCEK19870','Diya Basheer P V'],['MESCEKT19185','Diya N'],           ['MESCEK20161','Diya T'],
  ['MESCEKT19494','Dua Fathima'],    ['MESCEKT18086','Eanna Catherine'],  ['MESCEK20498','Esha Rose'],
  ['MESCEKT19097','Fahira P'],       ['MESCEKT18104','Fahma Venghat'],    ['MESCEK20379','Faiza Ameer Ali'],
  ['MESLHKT17861','Farah Fahmi'],    ['MESCEKT19428','Farha Fathima'],    ['MESCEKT18204','Farha T'],
  ['MESCEKT17197','Fathima'],        ['MESCEKT19182','Fathima A V'],      ['MESCEKT19136','Fathima Abdul Khader'],
];

const seed = async () => {
  await connectDB();
  console.log('\n🌱 Seeding HostelOS with MES College LH data...\n');

  await Promise.all([
    User.deleteMany({}), College.deleteMany({}), Campus.deleteMany({}),
    Hostel.deleteMany({}), Block.deleteMany({}), Floor.deleteMany({}),
    Room.deleteMany({}), Bed.deleteMany({}), RoomType.deleteMany({}),
    Student.deleteMany({}), AccountsLedger.deleteMany({}),
    StaffProfile.deleteMany({}), MonthlyBillTemplate.deleteMany({}),
  ]);

  // ── Super Admin ──────────────────────────────────────────────────────────────
  await User.create({ name:'Super Admin', email:'superadmin@hostel.com', password:'Admin@123', user_type:'super_admin', phone:'9000000000' });
  console.log('✅ Super Admin    → superadmin@hostel.com / Admin@123');

  // ── MES College (from bill header) ───────────────────────────────────────────
  const college = await College.create({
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

  // ── Users ────────────────────────────────────────────────────────────────────
  await User.create({ college_id:college._id, name:'College Administrator', email:'admin@mesce.ac.in', password:'Admin@123', user_type:'college_admin', phone:'9100000001' });
  console.log('✅ College Admin  → admin@mesce.ac.in / Admin@123');

  const warden = await User.create({ college_id:college._id, name:'Mrs. Warden', email:'warden@mesce.ac.in', password:'Admin@123', user_type:'warden', phone:'9100000002' });
  console.log('✅ Warden         → warden@mesce.ac.in / Admin@123');

  await User.create({ college_id:college._id, name:'Mess In-charge', email:'mess@mesce.ac.in', password:'Admin@123', user_type:'mess_admin', phone:'9100000004' });
  console.log('✅ Mess Admin     → mess@mesce.ac.in / Admin@123');

  await User.create({ college_id:college._id, name:'Security Guard', email:'security@mesce.ac.in', password:'Admin@123', user_type:'security_guard', phone:'9100000003' });
  console.log('✅ Security       → security@mesce.ac.in / Admin@123');

  // Staff from bill (Staff section)
  const libUser = await User.create({ college_id:college._id, name:'Agnes Thomas M', email:'agnes@mesce.ac.in', password:'Staff@123', user_type:'staff', phone:'9100000005' });
  await StaffProfile.create({ user_id:libUser._id, college_id:college._id, designation:'Staff', department:'Hostel', location:'Hostel Office', location_type:'college_office', working_hours:'9:00 AM – 5:00 PM' });
  console.log('✅ Staff          → agnes@mesce.ac.in / Staff@123');

  // ── Campus & Hostel ──────────────────────────────────────────────────────────
  const campus = await Campus.create({ college_id:college._id, name:'Main Campus', address:'Kuttipuram, Kerala' });
  const hostel = await Hostel.create({
    college_id:college._id, campus_id:campus._id,
    name:'MES College Hostel Block A',
    gender:'female'  // configurable when adding hostel, 'male', 'co-ed', warden_id:warden._id, total_capacity:500,
  });

  // ── Room Types (matching bill HRR values) ────────────────────────────────────
  const [standard, oldBlock, senior, partial] = await RoomType.insertMany([
    { college_id:college._id, name:'Standard Room',  default_fee:1500, amenities:['Fan','Common Bathroom'] },
    { college_id:college._id, name:'Old Block Room',  default_fee:1300, amenities:['Fan','Common Bathroom'] },
    { college_id:college._id, name:'Senior Room',     default_fee:1200, amenities:['Fan','Common Bathroom'] },
    { college_id:college._id, name:'Partial Month',   default_fee:750,  amenities:['Fan','Common Bathroom'] },
  ]);

  // ── Infrastructure ───────────────────────────────────────────────────────────
  const block = await Block.create({ hostel_id:hostel._id, college_id:college._id, name:'Main Block' });
  const floors = await Floor.insertMany([
    { block_id:block._id, college_id:college._id, floor_no:0 },
    { block_id:block._id, college_id:college._id, floor_no:1 },
    { block_id:block._id, college_id:college._id, floor_no:2 },
    { block_id:block._id, college_id:college._id, floor_no:3 },
  ]);

  // Create rooms (20 rooms × 4 floors)
  const rooms = [];
  let rn = 101;
  for (const fl of floors) {
    for (let i = 0; i < 5; i++) {
      const r = await Room.create({ college_id:college._id, hostel_id:hostel._id, block_id:block._id, floor_id:fl._id, floor_no:fl.floor_no, room_type_id:standard._id, room_number:String(rn++), capacity:3, occupied:0, status:'available' });
      await Bed.insertMany([{ room_id:r._id, college_id:college._id, bed_label:'A', occupied:false },{ room_id:r._id, college_id:college._id, bed_label:'B', occupied:false },{ room_id:r._id, college_id:college._id, bed_label:'C', occupied:false }]);
      rooms.push(r);
    }
  }

  // ── Seed students from LH bill ───────────────────────────────────────────────
  console.log(`\n📚 Seeding ${LH_STUDENTS.length} students from LH Monthly Bill...`);
  const firstStudent = { user_id: null, id: null };
  for (let i = 0; i < LH_STUDENTS.length; i++) {
    const [admNo, name] = LH_STUDENTS[i];
    const email = `${admNo.toLowerCase()}@mesce.lh`;
    try {
      const u  = await User.create({ college_id:college._id, name, email, password:'Student@123', user_type:'student', phone:`91000${String(i+10000).slice(1)}` });
      const qr = await QRCode.toDataURL(JSON.stringify({ student_id:u._id, reg_no:admNo, college_id:college._id }));
      const s  = await Student.create({
        user_id: u._id, college_id:college._id,
        reg_no: admNo,
        hostel_admission_no: admNo,
        course: 'B.Tech', department: 'Engineering',
        year: '2nd Year',
        hostel_id: hostel._id,
        qr_code: qr,
        is_active: true,
      });
      if (i === 0) { firstStudent.user_id = u; firstStudent.id = s._id; }
    } catch(e) { /* skip duplicates */ }
  }
  console.log(`✅ Students seeded (login: MESCEKT18133@mesce.lh / Student@123)`);

  // ── Fee Ledgers ──────────────────────────────────────────────────────────────
  await AccountsLedger.insertMany([
    { college_id:college._id, name:'Monthly Hostel Bill', type:'income' },
    { college_id:college._id, name:'Room Rent (HRR)',     type:'income' },
    { college_id:college._id, name:'Mess Charge (HMCH)',  type:'income' },
    { college_id:college._id, name:'Establishment (HEC)', type:'income' },
    { college_id:college._id, name:'Staff Wages (HSW)',   type:'income' },
    { college_id:college._id, name:'Electricity (HELC)',  type:'income' },
    { college_id:college._id, name:'Extra Fine (HEF)',    type:'income' },
    { college_id:college._id, name:'Common Expense (HCE)',type:'income' },
    { college_id:college._id, name:'Maintenance',         type:'expense' },
  ]);

  // ── Monthly Bill Template (matching MES LH rates) ────────────────────────────
  await MonthlyBillTemplate.create({
    college_id: college._id,
    HCE_common_expense:       1,
    HEC_establishment:        300,
    HSW_staff_wages:          398,
    HELC_electricity:         218,
    HTC_telephone:            0,
    HMCH_mess_charge_per_day: 76,
    room_rent_tiers: [
      { label:'Standard (2020+)', amount:1500 },
      { label:'Old Block (LHK)',  amount:1300 },
      { label:'Senior (2016-17)', amount:1200 },
      { label:'Partial Month',    amount:750  },
    ],
    last_date_without_fine: 25,
    last_date_with_fine:    31,
  });

  console.log('\n✅ Bill template configured (matching MES LH January 2026 rates)');
  console.log('\n────────────────────────────────────────────────────────────');
  console.log('Role          Email                       Password');
  console.log('────────────────────────────────────────────────────────────');
  console.log('Super Admin → superadmin@hostel.com     / Admin@123');
  console.log('Admin       → admin@mesce.ac.in         / Admin@123');
  console.log('Warden      → warden@mesce.ac.in        / Admin@123');
  console.log('Mess Admin  → mess@mesce.ac.in          / Admin@123');
  console.log('Security    → security@mesce.ac.in      / Admin@123');
  console.log('Staff       → agnes@mesce.ac.in         / Staff@123');
  console.log(`Student     → mescekt18133@mesce.lh     / Student@123`);
  console.log('────────────────────────────────────────────────────────────\n');
  process.exit(0);
};

seed().catch(err=>{ console.error(err); process.exit(1); });
