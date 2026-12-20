process.env.NODE_ENV = 'test';
process.env.BUNKUS_BASE_DOMAIN = 'bunkus.app';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key_for_suite';
process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/hostel_mgmt_test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const fs = require('fs');
const path = require('path');

const app = require('../app');
const User = require('../models/User');
const College = require('../models/College');
const { Campus, Hostel, Block, Floor, Room, Bed, RoomType } = require('../models/Infrastructure');
const { Student, Parent, EmergencyContact, StudentDocument } = require('../models/Student');
const { Invoice, Complaint } = require('../models/Operations');
const { RoomApplication } = require('../models/NewModels');

const tokenFor = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '1h' });

let ctx = {};

before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.dropDatabase();

  const collegeA = await College.create({ name: 'College A', subdomain: 'college-a' });
  const collegeB = await College.create({ name: 'College B', subdomain: 'college-b' });
  ctx.collegeA = collegeA;
  ctx.collegeB = collegeB;

  const wardenA = await User.create({ college_id: collegeA._id, name: 'Warden A', email: 'warden-a@test.com', password: 'Password@1', user_type: 'warden' });
  const wardenB = await User.create({ college_id: collegeB._id, name: 'Warden B', email: 'warden-b@test.com', password: 'Password@1', user_type: 'warden' });
  ctx.unscopedWarden = await User.create({ name: 'Unassigned Warden', email: 'unassigned@test.com', password: 'Password@1', user_type: 'warden' });

  // Complete student in college A
  const userComplete = await User.create({ college_id: collegeA._id, name: 'Complete Student', email: 'complete@test.com', phone: '9000000001', password: 'Password@1', user_type: 'student' });
  const studentComplete = await Student.create({
    user_id: userComplete._id, college_id: collegeA._id, reg_no: 'REG001',
    course: 'B.Tech', department: 'CSE', year: '2nd Year', blood_group: 'B+',
    dob: new Date('2004-05-10'), address: 'Hostel Road', city: 'Kollam', state: 'Kerala', pincode: '691001',
    hostel_id: null,
  });
  await Parent.create({ student_id: studentComplete._id, college_id: collegeA._id, name: 'Parent A', relation: 'father', phone: '9000000002' });
  await EmergencyContact.create({ student_id: studentComplete._id, college_id: collegeA._id, name: 'Contact A', relation: 'uncle', phone: '9000000003' });
  const uploadsDir = path.resolve(__dirname, '..', 'uploads');
  fs.mkdirSync(path.join(uploadsDir, String(collegeA._id)), { recursive: true });
  const existingDocPath = path.join('uploads', String(collegeA._id), 'existing-test-doc.pdf');
  fs.writeFileSync(path.resolve(__dirname, '..', existingDocPath), 'existing document');
  ctx.existingDocFile = path.resolve(__dirname, '..', existingDocPath);
  const existingDoc = await StudentDocument.create({ student_id: studentComplete._id, college_id: collegeA._id, doc_type: 'aadhaar', file_path: existingDocPath, original_name: 'aadhaar.pdf' });
  ctx.existingDoc = existingDoc;

  // Incomplete student in college A
  const userIncomplete = await User.create({ college_id: collegeA._id, name: 'Incomplete Student', email: 'incomplete@test.com', password: 'Password@1', user_type: 'student' });
  const studentIncomplete = await Student.create({ user_id: userIncomplete._id, college_id: collegeA._id, reg_no: 'REG002' });

  // Student in college B
  const userB = await User.create({ college_id: collegeB._id, name: 'Student B', email: 'student-b@test.com', password: 'Password@1', user_type: 'student' });
  const studentB = await Student.create({ user_id: userB._id, college_id: collegeB._id, reg_no: 'REG003' });

  // Hostel infrastructure in college A
  const campus = await Campus.create({ college_id: collegeA._id, name: 'Main Campus' });
  const hostel = await Hostel.create({ college_id: collegeA._id, campus_id: campus._id, name: 'Block A', warden_id: wardenA._id, total_capacity: 10 });
  const block = await Block.create({ hostel_id: hostel._id, college_id: collegeA._id, name: 'Main Block' });
  const floor = await Floor.create({ block_id: block._id, college_id: collegeA._id, floor_no: 0 });
  const roomType = await RoomType.create({ college_id: collegeA._id, name: 'Standard', default_fee: 1500 });
  const room = await Room.create({ college_id: collegeA._id, hostel_id: hostel._id, block_id: block._id, floor_id: floor._id, room_type_id: roomType._id, room_number: '101', capacity: 3, occupied: 0, status: 'available', floor_no: 0 });
  const bed = await Bed.create({ room_id: room._id, college_id: collegeA._id, bed_label: 'A', occupied: false });

  // Put the complete student in room 101 so occupancy can be checked
  await Student.findByIdAndUpdate(studentComplete._id, { hostel_id: hostel._id, room_id: room._id, bed_id: bed._id });
  await Bed.findByIdAndUpdate(bed._id, { occupied: true });
  await Room.findByIdAndUpdate(room._id, { occupied: 1 });

  ctx.wardenA = wardenA;
  ctx.wardenB = wardenB;
  ctx.userComplete = userComplete;
  ctx.studentComplete = studentComplete;
  ctx.userIncomplete = userIncomplete;
  ctx.studentIncomplete = studentIncomplete;
  ctx.userB = userB;
  ctx.studentB = studentB;
  ctx.hostel = hostel;
  ctx.room = room;
  ctx.bed = bed;
});

after(async () => {
  if (ctx.existingDocFile) fs.rmSync(ctx.existingDocFile, { force: true });
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('health endpoint reports database state', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'OK');
  assert.equal(res.body.db, 'connected');
});

test('student only sees their own record in the student list', async () => {
  const res = await request(app)
    .get('/api/students')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].reg_no, 'REG001');

  const staffRes = await request(app)
    .get('/api/students')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(staffRes.status, 200);
  assert.equal(staffRes.body.data.length, 2);
});

test('student cannot view another student detail or attendance summary', async () => {
  const detail = await request(app)
    .get(`/api/students/${ctx.studentIncomplete._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(detail.status, 403);

  const summary = await request(app)
    .get(`/api/attendance/summary/${ctx.studentIncomplete._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(summary.status, 403);

  const ownSummary = await request(app)
    .get(`/api/attendance/summary/${ctx.studentComplete._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(ownSummary.status, 200);
});

test('incomplete student is blocked from major actions; complete student is allowed', async () => {
  const leaveBody = {
    leave_type: 'home', reason: 'Family visit', destination: 'Kollam', contact_at_destination: '9000000002',
    start_datetime: new Date(Date.now() + 3600e3).toISOString(),
    end_datetime: new Date(Date.now() + 2 * 86400e3).toISOString(),
  };

  const blocked = await request(app)
    .post('/api/leave')
    .set('Authorization', `Bearer ${tokenFor(ctx.userIncomplete)}`)
    .send(leaveBody);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'PROFILE_INCOMPLETE');
  assert.ok(blocked.body.completion.percentage < 100);

  const allowed = await request(app)
    .post('/api/leave')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`)
    .send(leaveBody);
  assert.equal(allowed.status, 201);
});

test('student can update their own profile and completion is returned', async () => {
  const res = await request(app)
    .put('/api/students/me/profile')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`)
    .send({ city: 'Thiruvananthapuram' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.completion.percentage, 100);
  assert.equal(res.body.data.student.city, 'Thiruvananthapuram');
});

test('student cannot review their own leave request', async () => {
  const res = await request(app)
    .put(`/api/leave/${new mongoose.Types.ObjectId()}/review`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`)
    .send({ status: 'approved' });
  assert.equal(res.status, 403);
});

test('room list includes occupant details', async () => {
  const res = await request(app)
    .get('/api/rooms')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(res.status, 200);
  const room = res.body.data.find(r => r.room_number === '101');
  assert.ok(room);
  assert.equal(room.occupants.length, 1);
  assert.equal(room.occupants[0].reg_no, 'REG001');
  assert.equal(room.occupants[0].name, 'Complete Student');
  assert.equal(room.occupants[0].bed_label, 'A');
});

test('room application review/list includes student and smart allocation works', async () => {
  // Fresh available room for allocation
  const room2 = await Room.create({ college_id: ctx.collegeA._id, hostel_id: ctx.hostel._id, block_id: ctx.room.block_id, floor_id: ctx.room.floor_id, room_type_id: ctx.room.room_type_id, room_number: '102', capacity: 2, occupied: 0, status: 'available', floor_no: 0 });
  await Bed.insertMany([
    { room_id: room2._id, college_id: ctx.collegeA._id, bed_label: 'A', occupied: false },
    { room_id: room2._id, college_id: ctx.collegeA._id, bed_label: 'B', occupied: false },
  ]);

  const appDoc = await RoomApplication.create({
    student_id: ctx.studentIncomplete._id,
    college_id: ctx.collegeA._id,
    preferred_hostel_id: ctx.hostel._id,
    status: 'pending',
  });

  const list = await request(app)
    .get('/api/room-requests/applications')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(list.status, 200);
  const row = list.body.data.find(a => a._id === appDoc._id.toString());
  assert.ok(row);
  assert.equal(row.student_id.reg_no, 'REG002');

  const smart = await request(app)
    .post('/api/room-requests/smart-allocate')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
    .send({ hostel_id: ctx.hostel._id });
  assert.equal(smart.status, 200);
  assert.equal(smart.body.data.allocated, 1);
  assert.equal(smart.body.data.failed, 0);

  const updatedStudent = await Student.findById(ctx.studentIncomplete._id);
  assert.equal(updatedStudent.room_id.toString(), room2._id.toString());
});

test('receipt is blocked across colleges', async () => {
  const invoice = await Invoice.create({
    college_id: ctx.collegeB._id, student_id: ctx.studentB._id,
    description: 'Hostel fee', amount: 1000, status: 'paid',
  });
  const res = await request(app)
    .get(`/api/receipts/receipt/${invoice._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(res.status, 403);
});

test('complaint AI fields are stored in the database', async () => {
  const complaint = await Complaint.create({
    student_id: ctx.studentComplete._id, college_id: ctx.collegeA._id,
    category: 'other', title: 'Urgent issue', description: 'This is urgent',
    ai_tags: ['emergency_keyword'], ai_note: 'AI note',
  });
  const saved = await Complaint.findById(complaint._id);
  assert.deepEqual(saved.ai_tags, ['emergency_keyword']);
  assert.equal(saved.ai_note, 'AI note');
});

test('student is blocked from staff-only APIs', async () => {
  const token = tokenFor(ctx.userComplete);
  const endpoints = [
    '/api/dashboard',
    '/api/colleges',
    '/api/students/export',
    '/api/students/import-template',
    '/api/reports/room-occupancy',
    '/api/aiflags',
    '/api/monthly-bill/template',
    '/api/visitors',
    '/api/visitors/export',
    '/api/fees/ledgers',
    '/api/fees/summary',
    '/api/fees/invoices/export',
    `/api/rooms/${ctx.room._id}/beds`,
    '/api/rooms/summary/availability',
    '/api/attendance/sheet?start_date=2026-01-01&end_date=2026-01-02',
    '/api/attendance/export?start_date=2026-01-01&end_date=2026-01-02',
    '/api/attendance/live-count',
    '/api/mess/attendance/stats',
    '/api/mess/count',
    '/api/mess/no-shows',
    '/api/mess/opt-out-trend',
  ];
  for (const url of endpoints) {
    const res = await request(app).get(url).set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 403, `${url} should be 403 for student, got ${res.status}`);
  }
});

test('student room list hides other occupants', async () => {
  const res = await request(app)
    .get('/api/rooms')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(res.status, 200);
  const room = res.body.data.find(r => r.room_number === '101');
  assert.ok(room);
  assert.deepEqual(room.occupants, []);
});

test('student can only view their own QR code', async () => {
  const other = await request(app)
    .get(`/api/students/${ctx.studentIncomplete._id}/qr`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(other.status, 403);

  const own = await request(app)
    .get(`/api/students/${ctx.studentComplete._id}/qr`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(own.status, 200);
});

test('student documents are not publicly served and download access is enforced', async () => {
  const publicOld = await request(app).get('/' + ctx.existingDoc.file_path.replace(/\\/g, '/'));
  assert.equal(publicOld.status, 404);

  const anon = await request(app).get(`/api/students/documents/${ctx.existingDoc._id}/download`);
  assert.equal(anon.status, 401);

  const otherStudent = await request(app)
    .get(`/api/students/documents/${ctx.existingDoc._id}/download`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userB)}`);
  assert.equal(otherStudent.status, 403);

  const otherWarden = await request(app)
    .get(`/api/students/documents/${ctx.existingDoc._id}/download`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenB)}`);
  assert.equal(otherWarden.status, 403);

  const owner = await request(app)
    .get(`/api/students/documents/${ctx.existingDoc._id}/download`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(owner.status, 200);
  assert.equal(owner.headers['cache-control'], 'private, no-store');
  assert.equal(owner.headers['content-disposition'].includes('aadhaar.pdf'), true);

  const ownWarden = await request(app)
    .get(`/api/students/documents/${ctx.existingDoc._id}/download`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(ownWarden.status, 200);
});

test('unassigned staff cannot download or upload student documents', async () => {
  const authorization = `Bearer ${tokenFor(ctx.unscopedWarden)}`;
  const download = await request(app)
    .get(`/api/students/documents/${ctx.existingDoc._id}/download`)
    .set('Authorization', authorization);
  assert.equal(download.status, 403);

  const upload = await request(app)
    .post(`/api/students/${ctx.studentComplete._id}/documents`)
    .set('Authorization', authorization)
    .attach('file', Buffer.from('unassigned staff document'), 'unassigned.pdf')
    .field('doc_type', 'aadhaar');
  assert.equal(upload.status, 403);
});

test('changing a password revokes earlier sessions and allows a fresh login', async () => {
  const user = await User.create({ name: 'Password Change', email: 'password-change@example.test',
    password: 'Original-test-123', user_type: 'warden', college_id: ctx.collegeA._id });
  const oldSession = `Bearer ${user.generateToken()}`;
  const changed = await request(app).put('/api/auth/change-password')
    .set('Authorization', oldSession)
    .send({ currentPassword: 'Original-test-123', newPassword: 'Updated-test-456' });
  assert.equal(changed.status, 200);
  assert.equal((await request(app).get('/api/auth/me').set('Authorization', oldSession)).status, 401);

  const login = await request(app).post('/api/auth/login')
    .send({ email: user.email, password: 'Updated-test-456' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.college_id, String(ctx.collegeA._id));
  assert.equal(login.body.user.college_name, ctx.collegeA.name);
  const fresh = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(fresh.status, 200);
});

test('complaint photos are available from the dedicated public directory', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=', 'base64');
  const response = await request(app).post('/api/complaints')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`)
    .field('title', 'Leaking tap')
    .field('description', 'The tap in the common room is leaking.')
    .field('category', 'plumbing')
    .attach('images', png, 'tap.png');
  assert.equal(response.status, 201);
  const [photo] = response.body.data.images;
  try {
    assert.ok(photo.startsWith(`uploads/complaints/${ctx.collegeA._id}/`));
    const served = await request(app).get('/' + photo);
    assert.equal(served.status, 200);
    assert.match(served.headers['content-type'], /^image\/png/);
    assert.deepEqual(served.body, png);
  } finally {
    fs.rmSync(path.resolve(__dirname, '..', photo), { force: true });
  }
});

test('newly uploaded student document is downloadable by owner and authorized staff only', async () => {
  const upload = await request(app)
    .post('/api/students/me/documents')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`)
    .attach('file', Buffer.from('new document'), 'new-id.pdf')
    .field('doc_type', 'aadhaar');
  assert.equal(upload.status, 201);
  const newDoc = upload.body.data;
  const newFile = path.resolve(__dirname, '..', newDoc.file_path);

  try {
    const publicUrl = '/' + newDoc.file_path.replace(/\\/g, '/');
    const publicNew = await request(app).get(publicUrl);
    assert.equal(publicNew.status, 404);

    const owner = await request(app)
      .get(`/api/students/documents/${newDoc._id}/download`)
      .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
    assert.equal(owner.status, 200);

    const otherStudent = await request(app)
      .get(`/api/students/documents/${newDoc._id}/download`)
      .set('Authorization', `Bearer ${tokenFor(ctx.userIncomplete)}`);
    assert.equal(otherStudent.status, 403);

    const wardenA = await request(app)
      .get(`/api/students/documents/${newDoc._id}/download`)
      .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
    assert.equal(wardenA.status, 200);

    const wardenB = await request(app)
      .get(`/api/students/documents/${newDoc._id}/download`)
      .set('Authorization', `Bearer ${tokenFor(ctx.wardenB)}`);
    assert.equal(wardenB.status, 403);
  } finally {
    fs.rmSync(newFile, { force: true });
  }
});

test('room application submission and status use the signed-in student profile', async () => {
  await RoomApplication.create({
    student_id: ctx.studentComplete._id,
    college_id: ctx.collegeA._id,
    status: 'rejected',
    createdAt: new Date('2025-01-01'),
  });
  const res = await request(app)
    .post('/api/room-requests/applications')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`)
    .send({ student_id: ctx.studentB._id, preferred_hostel_id: ctx.hostel._id, preferred_room_id: ctx.room._id });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.student_id, String(ctx.studentComplete._id));
  assert.equal(res.body.data.college_id, String(ctx.collegeA._id));
  assert.equal(res.body.data.preferred_room_id, String(ctx.room._id));

  const latest = await request(app)
    .get('/api/room-requests/applications?limit=1')
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(latest.status, 200);
  assert.equal(latest.body.data.length, 1);
  assert.equal(latest.body.data[0]._id, res.body.data._id);
  assert.equal(latest.body.data[0].status, 'pending');
  assert.equal(latest.body.data[0].preferred_room_id.room_number, '101');

  const unlinkedUser = await User.create({ college_id: ctx.collegeA._id, name: 'Unlinked student', email: 'unlinked@test.com', password: 'Password@1', user_type: 'student' });
  const unlinkedList = await request(app)
    .get('/api/room-requests/applications')
    .set('Authorization', `Bearer ${tokenFor(unlinkedUser)}`);
  assert.equal(unlinkedList.status, 200);
  assert.deepEqual(unlinkedList.body.data, []);
});

test('room application submission rejects missing and out-of-college student records', async () => {
  for (const studentId of [new mongoose.Types.ObjectId(), ctx.studentB._id]) {
    const res = await request(app)
      .post('/api/room-requests/applications')
      .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
      .send({ student_id: studentId });
    assert.equal(res.status, 404, res.body.message);
    assert.equal(res.body.message, 'Student profile not found');
  }
});

test('student cannot pay another student invoice', async () => {
  const invoice = await Invoice.create({
    college_id: ctx.collegeA._id, student_id: ctx.studentIncomplete._id,
    description: 'Hostel fee', amount: 1000, status: 'unpaid',
  });
  const res = await request(app)
    .post(`/api/fees/invoices/${invoice._id}/create-order`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(res.status, 403);
});

test('college subdomains expose only public branding and bind login to the college', async () => {
  const apex = await request(app).get('/api/portal').set('Host', 'bunkus.app');
  assert.equal(apex.status, 200);
  assert.equal(apex.body.data, null);

  const branding = await request(app).get('/api/portal').set('Host', 'college-a.bunkus.app:443');
  assert.equal(branding.status, 200);
  assert.deepEqual(branding.body.data, { name: ctx.collegeA.name, subdomain: 'college-a' });
  assert.equal(branding.headers['cache-control'], 'no-store');

  for (const hostname of ['unregistered.bunkus.app', 'nested.college-a.bunkus.app', 'api.bunkus.app']) {
    const response = await request(app).get('/api/portal').set('Host', hostname);
    assert.equal(response.status, 404);
    assert.equal(response.body.code, 'COLLEGE_PORTAL_NOT_FOUND');
  }

  const login = await request(app).post('/api/auth/login').set('Host', 'college-a.bunkus.app')
    .send({ email: ctx.wardenA.email, password: 'Password@1' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.college_name, ctx.collegeA.name);

  const wrongCollege = await request(app).post('/api/auth/login').set('Host', 'college-b.bunkus.app')
    .send({ email: ctx.wardenA.email, password: 'Password@1' });
  assert.equal(wrongCollege.status, 403);
  assert.equal(wrongCollege.body.token, undefined);

  const wrongSession = await request(app).get('/api/students').set('Host', 'college-b.bunkus.app')
    .set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(wrongSession.status, 403);

  const ownStudents = await request(app).get(`/api/students?college_id=${ctx.collegeB._id}`)
    .set('Host', 'college-a.bunkus.app')
    .set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(ownStudents.status, 200);
  assert.ok(ownStudents.body.data.length > 0);
  assert.ok(ownStudents.body.data.every(student => String(student.college_id?._id || student.college_id) === String(ctx.collegeA._id)));
});

test('super admin provisions a college portal and failed provisioning leaves no duplicate college', async () => {
  const superAdmin = await User.create({ name: 'Portal Operator', email: 'portals@example.test',
    password: 'Fake-Admin-Password1', user_type: 'super_admin' });
  await College.init();
  await User.init();
  const authorization = `Bearer ${tokenFor(superAdmin)}`;
  const input = { name: 'MES Demo College', subdomain: ' MES ', adminName: 'Demo College Admin',
    adminEmail: 'mes-demo@example.test', adminPassword: 'Fake-College-Password1' };
  const provision = await request(app).post('/api/colleges').set('Host', 'bunkus.app')
    .set('Authorization', authorization).send(input);
  assert.equal(provision.status, 201, JSON.stringify(provision.body));
  assert.equal(provision.body.data.college.subdomain, 'mes');
  assert.equal(provision.body.data.adminUser.password, undefined);
  const collegeId = provision.body.data.college._id;

  const publicPortal = await request(app).get('/api/portal').set('Host', 'mes.bunkus.app');
  assert.deepEqual(publicPortal.body.data, { name: input.name, subdomain: 'mes' });
  const collegeAdmin = await request(app).post('/api/auth/login').set('Host', 'mes.bunkus.app')
    .send({ email: input.adminEmail, password: input.adminPassword });
  assert.equal(collegeAdmin.status, 200);

  for (const subdomain of ['www', 'two.labels', '-mes', 'mes-', 'xn--mes', 'x'.repeat(64)]) {
    const rejected = await request(app).post('/api/colleges').set('Authorization', authorization)
      .send({ ...input, subdomain });
    assert.equal(rejected.status, 400);
  }
  const duplicate = await request(app).post('/api/colleges').set('Authorization', authorization)
    .send({ ...input, adminEmail: 'unique-admin@example.test' });
  assert.equal(duplicate.status, 409);
  const adminConflict = await request(app).post('/api/colleges').set('Authorization', authorization)
    .send({ ...input, subdomain: 'duplicate-admin' });
  assert.equal(adminConflict.status, 409);
  assert.equal(await College.exists({ subdomain: 'duplicate-admin' }), null);

  const otherCollege = await request(app).get(`/api/colleges/${ctx.collegeA._id}/users`)
    .set('Host', 'mes.bunkus.app').set('Authorization', `Bearer ${collegeAdmin.body.token}`);
  assert.equal(otherCollege.status, 403);

  const operatorOnCollege = await request(app).get('/api/colleges').set('Host', 'mes.bunkus.app')
    .set('Authorization', authorization);
  assert.equal(operatorOnCollege.status, 403);

  const deactivate = await request(app).put(`/api/colleges/${collegeId}`).set('Authorization', authorization)
    .send({ is_active: false });
  assert.equal(deactivate.status, 200);
  assert.equal((await request(app).get('/api/portal').set('Host', 'mes.bunkus.app')).status, 404);
  const disabledAccount = await request(app).post('/api/auth/login').set('Host', 'bunkus.app')
    .send({ email: input.adminEmail, password: input.adminPassword });
  assert.equal(disabledAccount.status, 403);
});

test('college staff can manage their own residence data while other colleges stay out of scope', async () => {
  const home = 'college-b.bunkus.app';
  const authorization = `Bearer ${tokenFor(ctx.wardenB)}`;
  const otherHostel = await request(app).get(`/api/hostels/${ctx.hostel._id}`).set('Host', home)
    .set('Authorization', authorization);
  assert.equal(otherHostel.status, 404);

  const otherRoom = await request(app).put(`/api/rooms/${ctx.room._id}`).set('Host', home)
    .set('Authorization', authorization).send({ status: 'maintenance' });
  assert.equal(otherRoom.status, 404);

  const campus = await request(app).post('/api/campuses').set('Host', home)
    .set('Authorization', authorization).send({ name: 'College B campus' });
  assert.equal(campus.status, 201);
  assert.equal(campus.body.data.college_id, String(ctx.collegeB._id));

  const otherStudent = await request(app).post(`/api/students/${ctx.studentComplete._id}/allocate`)
    .set('Host', home).set('Authorization', authorization)
    .send({ hostel_id: ctx.hostel._id, room_id: ctx.room._id });
  assert.equal(otherStudent.status, 404);

  const otherRoomReference = await request(app).post(`/api/students/${ctx.studentB._id}/allocate`)
    .set('Host', home).set('Authorization', authorization)
    .send({ hostel_id: ctx.hostel._id, room_id: ctx.room._id });
  assert.equal(otherRoomReference.status, 400);
});
