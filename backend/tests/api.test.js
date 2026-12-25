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

test('laundry claims are college scoped and a resolved return is billed and paid once', async () => {
  const { LaundryRequest, LaundryAssignment, LaundryPayout } = require('../models/Laundry');
  const { MonthlyBill } = require('../models/MonthlyBill');
  const XLSX = require('xlsx');
  await Promise.all([LaundryRequest, LaundryAssignment, LaundryPayout, MonthlyBill].map(model => model.createIndexes()));

  const makeWorker = (suffix, college) => User.create({
    college_id: college._id, name: 'Laundry worker ' + suffix, email: 'laundry-' + suffix + '@test.com',
    password: 'TestLaundry@1', user_type: 'staff',
  });
  const [workerA, workerB, otherCollegeWorker] = await Promise.all([
    makeWorker('one', ctx.collegeA), makeWorker('two', ctx.collegeA), makeWorker('other', ctx.collegeB),
  ]);
  const call = (actor, method, url) => request(app)[method](url).set('Authorization', 'Bearer ' + tokenFor(actor));
  const laundry = '/api/laundry';
  const student = ctx.userComplete;
  const warden = ctx.wardenA;

  const noRoom = await call(ctx.userB, 'post', laundry).send({ bucket_tag: 'RED-17' });
  assert.equal(noRoom.status, 400);
  const created = await call(student, 'post', laundry).send({ bucket_tag: ' red-17 ' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const job = created.body.data;
  assert.equal(job.bucket_tag, 'RED-17');
  assert.equal(job.charge_paise, undefined);
  assert.equal(job.room_number, ctx.room.room_number);
  assert.equal((await call(student, 'post', laundry).send({ bucket_tag: 'BLUE-17' })).status, 409);
  assert.equal((await call(otherCollegeWorker, 'get', laundry)).body.data.queue.length, 0);
  assert.equal((await call(workerA, 'put', laundry + '/' + job._id + '/pick-up')).status, 403);
  assert.equal((await call(warden, 'put', laundry + '/assignments/' + otherCollegeWorker._id)
    .send({ hostel_id: String(ctx.hostel._id) })).status, 404);
  for (const worker of [workerA, workerB]) {
    const assignment = await call(warden, 'put', laundry + '/assignments/' + worker._id).send({ hostel_id: String(ctx.hostel._id) });
    assert.equal(assignment.status, 200);
  }
  assert.equal((await call(workerA, 'get', laundry)).body.data.queue[0]._id, job._id);
  const claimPath = laundry + '/' + job._id + '/pick-up';
  const claims = await Promise.all([call(workerA, 'put', claimPath), call(workerB, 'put', claimPath)]);
  assert.deepEqual(claims.map(res => res.status).sort(), [200, 409]);
  const claimant = claims[0].status === 200 ? workerA : workerB;
  const other = claimant === workerA ? workerB : workerA;

  const returnPath = laundry + '/' + job._id + '/return';
  assert.equal((await call(student, 'put', laundry + '/' + job._id + '/cancel')).status, 409);
  assert.equal((await call(other, 'put', returnPath).send({ charge_paise: 725 })).status, 409);
  assert.equal((await call(claimant, 'put', returnPath).send({ charge_paise: -1 })).status, 400);
  const returned = await call(claimant, 'put', returnPath).send({ charge_paise: 725, note: 'Returned to room' });
  assert.equal(returned.status, 200);
  const period = returned.body.data.returned_period;
  const [year, month] = period.split('-').map(Number);
  const payoutPath = laundry + '/payouts?period=' + period;
  assert.equal((await call(warden, 'get', payoutPath)).body.data.workers.length, 0);

  const disputePath = laundry + '/' + job._id + '/dispute';
  assert.equal((await call(ctx.userB, 'put', disputePath).send({ reason: 'Wrong bucket' })).status, 409);
  assert.equal((await call(student, 'put', disputePath).send({ reason: 'One item is missing' })).status, 200);
  assert.equal((await call(ctx.wardenB, 'get', laundry)).body.data.disputes.length, 0);
  assert.equal((await call(warden, 'get', laundry)).body.data.disputes[0]._id, job._id);
  assert.equal((await call(warden, 'get', '/api/monthly-bill/template')).status, 200);

  const billPath = '/api/monthly-bill/generate';
  const generate = async (billMonth, billYear) => {
    const result = await call(warden, 'post', billPath).send({ month: billMonth, year: billYear, hostel_id: String(ctx.hostel._id) });
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data.errors, []);
    return MonthlyBill.findOne({ college_id: ctx.collegeA._id, student_id: ctx.studentComplete._id, month: billMonth, year: billYear }).lean();
  };
  const current = await generate(month, year);
  assert.equal(current.laundry_amount, 0);
  assert.equal((await call(warden, 'get', payoutPath)).body.data.workers.length, 0);

  const resolved = await call(warden, 'put', laundry + '/' + job._id + '/resolve')
    .send({ charge_paise: 350, worker_paise: 575, resolution: 'Adjusted for the missing item' });
  assert.equal(resolved.status, 200);
  assert.equal((await generate(month, year)).laundry_amount, 0);
  const next = new Date(year, month, 1);
  const billed = await generate(next.getMonth() + 1, next.getFullYear());
  assert.equal(billed.laundry_amount, 3.5);
  assert.deepEqual(billed.laundry_request_ids.map(String), [job._id]);
  await generate(next.getMonth() + 1, next.getFullYear());
  const following = new Date(year, month + 1, 1);
  assert.equal((await generate(following.getMonth() + 1, following.getFullYear())).laundry_amount, 0);
  const invoice = await Invoice.findById(billed.invoice_id).lean();
  assert.equal(invoice.laundry_amount, 3.5);
  assert.equal(invoice.amount, billed.total);
  const studentHistory = await call(student, 'get', laundry);
  assert.equal(studentHistory.body.data.requests[0].billed_on, billed.month_label);

  const report = await call(warden, 'get', payoutPath);
  const worker = report.body.data.workers[0];
  assert.equal(worker.worker_id, String(claimant._id));
  assert.equal(worker.due_paise, 575);
  const payout = {
    worker_id: worker.worker_id, period, request_ids: worker.request_ids, amount_paise: worker.due_paise, reference: 'TEST-REF',
  };
  assert.equal((await call(warden, 'post', laundry + '/payouts').send({ ...payout, amount_paise: 500 })).status, 409);
  const payments = await Promise.all([
    call(warden, 'post', laundry + '/payouts').send(payout),
    call(warden, 'post', laundry + '/payouts').send(payout),
  ]);
  assert.deepEqual(payments.map(res => res.status).sort(), [201, 409]);
  const paidReport = await call(warden, 'get', payoutPath);
  assert.equal(paidReport.body.data.workers[0].due_paise, 0);
  assert.equal(paidReport.body.data.workers[0].paid_paise, 575);

  const exported = await call(warden, 'get', laundry + '/payouts/export?period=' + period).buffer(true)
    .parse((response, callback) => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => callback(null, Buffer.concat(chunks)));
    });
  assert.equal(exported.status, 200);
  const workbook = XLSX.read(exported.body);
  assert.equal(XLSX.utils.sheet_to_json(workbook.Sheets.Payments)[0].Reference, 'TEST-REF');

  const second = await call(student, 'post', laundry).send({ bucket_tag: 'RED-17' });
  assert.equal(second.status, 201);
  const secondPath = laundry + '/' + second.body.data._id;
  assert.equal((await call(claimant, 'put', secondPath + '/pick-up')).status, 200);
  assert.equal((await call(claimant, 'put', secondPath + '/return').send({ charge_paise: 625 })).status, 200);
  await LaundryRequest.findByIdAndUpdate(second.body.data._id, { review_until: new Date(Date.now() - 1000) });
  assert.equal((await call(student, 'put', secondPath + '/dispute').send({ reason: 'Too late' })).status, 409);

  const spreadsheet = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(spreadsheet,
    XLSX.utils.json_to_sheet([{ admission_no: ctx.studentComplete.reg_no, attendance: 12 }]), 'Attendance');
  const excelMonth = new Date(year, month + 2, 1);
  const imported = await call(warden, 'post', '/api/monthly-bill/upload-excel')
    .field('month', String(excelMonth.getMonth() + 1)).field('year', String(excelMonth.getFullYear()))
    .attach('file', XLSX.write(spreadsheet, { bookType: 'xlsx', type: 'buffer' }), 'attendance.xlsx');
  assert.equal(imported.status, 200);
  assert.deepEqual(imported.body.data.errors, []);
  const importedBill = await MonthlyBill.findOne({
    student_id: ctx.studentComplete._id, month: excelMonth.getMonth() + 1, year: excelMonth.getFullYear(),
  }).lean();
  assert.equal(importedBill.laundry_amount, 6.25);
  assert.deepEqual(importedBill.laundry_request_ids.map(String), [second.body.data._id]);
  const receipt = await call(student, 'get', '/api/receipts/receipt/' + importedBill.invoice_id);
  assert.equal(receipt.status, 200);
  assert.match(receipt.text, />Laundry<.*>6\.25<\/td>/);
});

test('admission login is college scoped and a student can add an email for future sign-ins', async () => {
  const user = await User.create({
    name: 'Roster Student', password: 'Roster-Test@1', user_type: 'student', college_id: ctx.collegeA._id,
  });
  await Student.create({
    user_id: user._id, college_id: ctx.collegeA._id, reg_no: 'ADMISSION-TEST', hostel_admission_no: 'MESCEKT90001',
  });
  const login = (host, identifier) => request(app).post('/api/auth/login').set('Host', host)
    .send({ identifier, password: 'Roster-Test@1' });
  assert.equal((await login('college-b.bunkus.app', 'MESCEKT90001')).status, 401);
  const signedIn = await login('college-a.bunkus.app', ' mescekt90001 ');
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.body.user._id, String(user._id));
  assert.equal(signedIn.body.user.email, undefined);
  const authorization = 'Bearer ' + signedIn.body.token;
  for (const host of ['bunkus.app', 'www.bunkus.app']) {
    assert.equal((await login(host, 'MESCEKT90001')).status, 403);
    const existingSession = await request(app).get('/api/students/me/profile')
      .set('Host', host).set('Authorization', authorization);
    assert.equal(existingSession.status, 403);
  }
  const me = () => request(app).get('/api/students/me/profile').set('Authorization', authorization);
  const save = email => request(app).put('/api/students/me/profile').set('Authorization', authorization).send({ email });
  assert.ok((await me()).body.data.completion.missing.some(item => item.key === 'email'));
  assert.equal((await save('fake@mesce.lh')).status, 400);
  assert.equal((await save(ctx.userComplete.email)).status, 409);
  assert.equal((await save('Roster.Student@example.test')).status, 200);
  assert.ok(!(await me()).body.data.completion.missing.some(item => item.key === 'email'));
  assert.equal((await login('college-a.bunkus.app', 'roster.student@example.test')).status, 200);
  assert.equal((await login('bunkus.app', 'roster.student@example.test')).status, 403);
  assert.equal((await login('college-a.bunkus.app', 'MESCEKT90001')).status, 200);
});

test('audit regression: monthly bill regeneration syncs linked invoice and manual pay records transaction', async () => {
  const { saveMonthlyBill } = require('../utils/saveMonthlyBill');
  const { MonthlyBill } = require('../models/MonthlyBill');
  const { AccountsLedger, Transaction } = require('../models/Operations');

  const ledger = await AccountsLedger.create({ college_id: ctx.collegeA._id, name: 'Audit Hostel Ledger', type: 'income' });
  const base = {
    college_id: ctx.collegeA._id,
    student_id: ctx.studentComplete._id,
    month: 11,
    year: 2028,
    attendance: 20,
    HRR_room_rent: 1000,
    total: 1000,
  };
  const first = await saveMonthlyBill(base, ledger._id, new Date('2028-12-05'));
  assert.equal(first.result, 'created');
  const invAfterFirst = await Invoice.findById(first.bill.invoice_id);
  assert.equal(invAfterFirst.amount, 1000);

  const regen = await saveMonthlyBill({ ...base, HRR_room_rent: 1250, total: 1250 }, ledger._id, new Date('2028-12-06'));
  assert.equal(regen.result, 'updated');
  const invAfterRegen = await Invoice.findById(first.bill.invoice_id);
  assert.equal(invAfterRegen.amount, 1250);

  const payRes = await request(app)
    .put(`/api/monthly-bill/${first.bill._id}/pay`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(payRes.status, 200);
  const invPaid = await Invoice.findById(first.bill.invoice_id);
  const billPaid = await MonthlyBill.findById(first.bill._id);
  assert.equal(invPaid.status, 'paid');
  assert.equal(invPaid.paid_amount, 1250);
  assert.equal(billPaid.paid, true);
  assert.equal(await Transaction.countDocuments({ invoice_id: invPaid._id, status: 'success' }), 1);

  const locked = await saveMonthlyBill({ ...base, HRR_room_rent: 1500, total: 1500 }, ledger._id, new Date('2028-12-07'));
  assert.equal(locked.result, 'skipped');
  assert.equal((await Invoice.findById(first.bill.invoice_id)).amount, 1250);

  // Paying a linked bill invoice through /api/fees/transactions also marks MonthlyBill paid in DB
  const second = await saveMonthlyBill({ ...base, month: 12, year: 2028, HRR_room_rent: 900, total: 900 }, ledger._id, new Date('2029-01-05'));
  assert.equal(second.result, 'created');
  const txnRes = await request(app)
    .post('/api/fees/transactions')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
    .send({ invoice_id: second.bill.invoice_id, amount: 900, method: 'cash', remarks: 'Counter payment' });
  assert.equal(txnRes.status, 201);
  assert.equal((await MonthlyBill.findById(second.bill._id)).paid, true);
});

test('audit regression: centralized room allocation is idempotent and enforces capacity', async () => {
  const { moveStudent, releaseStudent } = require('../utils/collegeRooms');
  const tinyRoom = await Room.create({
    college_id: ctx.collegeA._id, hostel_id: ctx.hostel._id,
    block_id: ctx.room.block_id, floor_id: ctx.room.floor_id, room_type_id: ctx.room.room_type_id,
    room_number: 'TINY-1', capacity: 1, occupied: 0, status: 'available', floor_no: 0,
  });
  const bed1 = await Bed.create({ room_id: tinyRoom._id, college_id: ctx.collegeA._id, bed_label: 'T1', occupied: false });
  const u1 = await User.create({ college_id: ctx.collegeA._id, name: 'Move S1', email: 'move-s1@test.com', password: 'Password@1', user_type: 'student' });
  const s1 = await Student.create({ user_id: u1._id, college_id: ctx.collegeA._id, reg_no: 'MOVE-1' });
  const u2 = await User.create({ college_id: ctx.collegeA._id, name: 'Move S2', email: 'move-s2@test.com', password: 'Password@1', user_type: 'student' });
  const s2 = await Student.create({ user_id: u2._id, college_id: ctx.collegeA._id, reg_no: 'MOVE-2' });

  await moveStudent(s1, { room_id: tinyRoom._id, bed_id: bed1._id, academic_year: '2026-27' });
  const s1Moved = await Student.findById(s1._id);
  await moveStudent(s1Moved, { room_id: tinyRoom._id, bed_id: bed1._id, academic_year: '2026-27' });
  const roomAfter = await Room.findById(tinyRoom._id);
  assert.equal(roomAfter.occupied, 1);
  assert.equal(roomAfter.status, 'full');

  await assert.rejects(
    () => moveStudent(s2, { room_id: tinyRoom._id, academic_year: '2026-27' }),
    (err) => err.status === 409
  );
  await releaseStudent(s1Moved);
  const roomReleased = await Room.findById(tinyRoom._id);
  assert.equal(roomReleased.occupied, 0);
  assert.equal(roomReleased.status, 'available');
});

test('audit regression: active room application uniqueness enforced at DB boundary and route returns 409', async () => {
  await RoomApplication.init();
  const user = await User.create({
    college_id: ctx.collegeA._id, name: 'Unique App Student', email: 'uniq-app@test.com', phone: '9000000100', password: 'Password@1', user_type: 'student',
  });
  const student = await Student.create({
    user_id: user._id, college_id: ctx.collegeA._id, reg_no: 'UNIQ-APP-1',
    course: 'B.Tech', department: 'CSE', year: '1st Year', blood_group: 'O+',
    dob: new Date('2005-01-01'), address: 'Lane 1', city: 'Kollam', state: 'Kerala', pincode: '691001',
  });
  await Parent.create({ student_id: student._id, college_id: ctx.collegeA._id, name: 'P', relation: 'father', phone: '9000000101' });
  await EmergencyContact.create({ student_id: student._id, college_id: ctx.collegeA._id, name: 'E', relation: 'uncle', phone: '9000000102' });
  await StudentDocument.create({ student_id: student._id, college_id: ctx.collegeA._id, doc_type: 'aadhaar', file_path: 'uploads/test/id.pdf' });

  const first = await request(app).post('/api/room-requests/applications')
    .set('Authorization', `Bearer ${tokenFor(user)}`)
    .send({ academic_year: '2026-27' });
  assert.equal(first.status, 201);

  const dup = await request(app).post('/api/room-requests/applications')
    .set('Authorization', `Bearer ${tokenFor(user)}`)
    .send({ academic_year: '2026-27' });
  assert.equal(dup.status, 409);

  await assert.rejects(
    () => RoomApplication.create({ student_id: student._id, college_id: ctx.collegeA._id, status: 'pending' }),
    (err) => err.code === 11000
  );
});

test('audit regression: early leave return reconciles future auto-generated marks while keeping manual marks', async () => {
  const { LeaveRequest, DailyAttendance } = require('../models/Attendance');
  const { MealOptOut } = require('../models/NewFeatures');

  const baseDate = new Date();
  baseDate.setUTCHours(0, 0, 0, 0);
  const start = new Date(baseDate.getTime() - 1 * 86400000);
  const end = new Date(baseDate.getTime() + 2 * 86400000);
  const futureDate = end.toISOString().split('T')[0];
  const midDate = new Date(baseDate.getTime() + 1 * 86400000).toISOString().split('T')[0];

  await DailyAttendance.create({
    student_id: ctx.studentComplete._id, college_id: ctx.collegeA._id,
    date: midDate, status: 'absent', remarks: 'Manual mark',
  });

  const leave = await LeaveRequest.create({
    student_id: ctx.studentComplete._id, college_id: ctx.collegeA._id,
    leave_type: 'home', reason: 'Early return test',
    start_datetime: start, end_datetime: end, status: 'pending',
  });

  const approve = await request(app).put(`/api/leave/${leave._id}/review`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
    .send({ status: 'approved' });
  assert.equal(approve.status, 200);
  assert.equal((await DailyAttendance.findOne({ student_id: ctx.studentComplete._id, date: midDate })).status, 'absent');
  assert.equal((await DailyAttendance.findOne({ student_id: ctx.studentComplete._id, date: futureDate })).status, 'on_leave');
  assert.equal(await MealOptOut.countDocuments({ student_id: ctx.studentComplete._id, date: futureDate, leave_request_id: leave._id }), 4);

  const ret = await request(app).put(`/api/leave/${leave._id}/return`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(ret.status, 200);
  assert.equal((await DailyAttendance.findOne({ student_id: ctx.studentComplete._id, date: midDate })).status, 'absent');
  assert.equal(await DailyAttendance.findOne({ student_id: ctx.studentComplete._id, date: futureDate }), null);
  assert.equal(await MealOptOut.countDocuments({ student_id: ctx.studentComplete._id, date: futureDate, leave_request_id: leave._id }), 0);
});

test('audit regression: laundry enforces student max charge cap', async () => {
  const { LaundryAssignment, LaundryRequest } = require('../models/Laundry');
  const worker = await User.create({
    college_id: ctx.collegeA._id, name: 'Cap Worker', email: 'cap-worker@test.com', password: 'Password@1', user_type: 'staff',
  });
  await LaundryAssignment.create({ college_id: ctx.collegeA._id, hostel_id: ctx.hostel._id, worker_id: worker._id, assigned_by: ctx.wardenA._id });
  const studUser = await User.create({
    college_id: ctx.collegeA._id, name: 'Cap Student', email: 'cap-student@test.com', password: 'Password@1', user_type: 'student',
  });
  const stud = await Student.create({
    user_id: studUser._id, college_id: ctx.collegeA._id, reg_no: 'CAP-STU-1', hostel_id: ctx.hostel._id, room_id: ctx.room._id,
  });

  const created = await request(app).post('/api/laundry')
    .set('Authorization', `Bearer ${tokenFor(studUser)}`)
    .send({ bucket_tag: 'CAP-01', max_charge_paise: 5000 });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.max_charge_paise, 5000);

  const claimed = await request(app).put(`/api/laundry/${created.body.data._id}/pick-up`)
    .set('Authorization', `Bearer ${tokenFor(worker)}`);
  assert.equal(claimed.status, 200);

  const tooHigh = await request(app).put(`/api/laundry/${created.body.data._id}/return`)
    .set('Authorization', `Bearer ${tokenFor(worker)}`)
    .send({ charge_paise: 6000 });
  assert.equal(tooHigh.status, 400);

  const ok = await request(app).put(`/api/laundry/${created.body.data._id}/return`)
    .set('Authorization', `Bearer ${tokenFor(worker)}`)
    .send({ charge_paise: 4500 });
  assert.equal(ok.status, 200);
  assert.equal((await LaundryRequest.findById(created.body.data._id)).charge_paise, 4500);
  assert.equal(String(stud._id), String(ok.body.data.student_id));
});

test('audit regression: creating staff via colleges endpoint adds StaffProfile for outings directory', async () => {
  const superAdmin = await User.create({
    name: 'Audit Super', email: 'audit-super@test.com', password: 'Password@1', user_type: 'super_admin',
  });
  const created = await request(app).post(`/api/colleges/${ctx.collegeA._id}/users`)
    .set('Authorization', `Bearer ${tokenFor(superAdmin)}`)
    .send({
      name: 'Library Staff', email: 'lib-staff@test.com', password: 'Password@1',
      user_type: 'staff', designation: 'Librarian', location: 'Central Library', location_type: 'library',
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.staff_profile.designation, 'Librarian');

  const dir = await request(app).get('/api/outings/staff/list')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(dir.status, 200);
  assert.ok(dir.body.data.some(item => item.user_id?.email === 'lib-staff@test.com'));
});

test('audit regression: reports respect date ranges and handle zero-capacity safely', async () => {
  const emptyCollege = await College.create({ name: 'Empty College', subdomain: 'empty-col' });
  const emptyAdmin = await User.create({
    college_id: emptyCollege._id, name: 'Empty Admin', email: 'empty-admin@test.com', password: 'Password@1', user_type: 'college_admin',
  });
  const occ = await request(app).get('/api/reports/room-occupancy')
    .set('Authorization', `Bearer ${tokenFor(emptyAdmin)}`);
  assert.equal(occ.status, 200);
  assert.equal(occ.body.data.summary.occupancyRate, 0);

  const att = await request(app).get('/api/reports/attendance?start_date=2027-01-01&end_date=2027-01-31')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(att.status, 200);
  const lv = await request(app).get('/api/reports/leaves?start_date=2027-01-01&end_date=2027-01-31')
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(lv.status, 200);
});

test('security regression: bulk import whitelists fields, generates random password, and QR encodes student._id', async () => {
  const XLSX = require('xlsx');
  const superAdmin = await User.create({
    name: 'Import Super', email: 'import-super@test.com', password: 'Password@1', user_type: 'super_admin',
  });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([{
    name: 'Imported Student',
    email: 'imported-sec@test.com',
    phone: '9111111111',
    reg_no: 'IMP-SEC-001',
    hostel_admission_no: ' mes-sec-01 ',
    course: 'B.Tech',
    is_active: false,
    room_id: String(ctx.room._id),
  }]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const res = await request(app)
    .post(`/api/students/bulk-import?college_id=${ctx.collegeA._id}`)
    .set('Authorization', `Bearer ${tokenFor(superAdmin)}`)
    .attach('file', buf, 'students.xlsx');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.success, 1);
  assert.equal(res.body.data.credentials.length, 1);
  const tempPwd = res.body.data.credentials[0].temporary_password;
  assert.ok(tempPwd && tempPwd !== 'IMP-SEC-001' && tempPwd.length >= 10);

  const imported = await Student.findOne({ reg_no: 'IMP-SEC-001' });
  assert.ok(imported);
  assert.equal(imported.is_active, true);
  assert.equal(imported.room_id, undefined);
  assert.equal(imported.hostel_admission_no, 'MES-SEC-01');
  assert.equal((await request(app).post('/api/auth/login').send({ identifier: 'imported-sec@test.com', password: tempPwd })).status, 200);
  assert.equal((await request(app).post('/api/auth/login').send({ identifier: 'imported-sec@test.com', password: 'IMP-SEC-001' })).status, 401);
});

test('security regression: bill-receipt redirect enforces college scope and student ownership', async () => {
  const { MonthlyBill } = require('../models/MonthlyBill');
  const bill = await MonthlyBill.findOne({ college_id: ctx.collegeA._id, student_id: ctx.studentComplete._id });
  assert.ok(bill);

  const crossCollege = await request(app)
    .get(`/api/receipts/bill-receipt/${bill._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenB)}`);
  assert.equal(crossCollege.status, 404);

  const otherStudent = await request(app)
    .get(`/api/receipts/bill-receipt/${bill._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userIncomplete)}`);
  assert.equal(otherStudent.status, 403);

  const own = await request(app)
    .get(`/api/receipts/bill-receipt/${bill._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.userComplete)}`);
  assert.equal(own.status, 302);
});

test('security regression: student admission number validation and parent field whitelist', async () => {
  const invalidAdm = await request(app)
    .put(`/api/students/${ctx.studentComplete._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
    .send({ hostel_admission_no: 'BAD / SPACE' });
  assert.equal(invalidAdm.status, 400);

  const validAdm = await request(app)
    .put(`/api/students/${ctx.studentComplete._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
    .send({ hostel_admission_no: ' mes-valid-99 ' });
  assert.equal(validAdm.status, 200);
  assert.equal(validAdm.body.data.hostel_admission_no, 'MES-VALID-99');

  const dupAdm = await request(app)
    .put(`/api/students/${ctx.studentIncomplete._id}`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
    .send({ hostel_admission_no: 'mes-valid-99' });
  assert.equal(dupAdm.status, 409);

  const pRes = await request(app)
    .post(`/api/students/${ctx.studentComplete._id}/parents`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`)
    .send({ name: 'Safe Parent', relation: 'mother', phone: '9222222222', login_user_id: String(ctx.wardenA._id) });
  assert.equal(pRes.status, 201);
  assert.equal(pRes.body.data.login_user_id, undefined);
});

test('track 1: notify escapes HTML and resolves college portal subdomain URL', async () => {
  const { escapeHtml, resolvePortalOrigin } = require('../utils/notify');
  assert.equal(escapeHtml('<script>"alert(\'x\')"&</script>'), '&lt;script&gt;&quot;alert(&#39;x&#39;)&quot;&amp;&lt;/script&gt;');
  assert.equal(await resolvePortalOrigin(ctx.collegeA._id), 'https://college-a.bunkus.app');
});

test('track 1: admin password reset revokes sessions, sets must_change_password, and clears on change', async () => {
  const u = await User.create({
    college_id: ctx.collegeA._id, name: 'Reset Target', email: 'reset-target@test.com', password: 'OldPassword@1', user_type: 'student',
  });
  const s = await Student.create({ user_id: u._id, college_id: ctx.collegeA._id, reg_no: 'RST-001' });

  const oldLogin = await request(app).post('/api/auth/login').send({ identifier: 'reset-target@test.com', password: 'OldPassword@1' });
  assert.equal(oldLogin.status, 200);
  const oldToken = oldLogin.body.token;
  assert.equal(oldLogin.body.user.must_change_password, false);

  const crossCollege = await request(app).post(`/api/students/${s._id}/reset-password`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenB)}`);
  assert.equal(crossCollege.status, 404);

  const resetRes = await request(app).post(`/api/students/${s._id}/reset-password`)
    .set('Authorization', `Bearer ${tokenFor(ctx.wardenA)}`);
  assert.equal(resetRes.status, 200);
  const tempPwd = resetRes.body.data.temporary_password;
  assert.ok(tempPwd && tempPwd.length >= 10);

  // Old session revoked immediately
  const revoked = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`);
  assert.equal(revoked.status, 401);

  // Login with temporary password exposes must_change_password: true
  const tempLogin = await request(app).post('/api/auth/login').send({ identifier: 'reset-target@test.com', password: tempPwd });
  assert.equal(tempLogin.status, 200);
  assert.equal(tempLogin.body.user.must_change_password, true);

  // Changing password clears must_change_password
  const change = await request(app).put('/api/auth/change-password')
    .set('Authorization', `Bearer ${tempLogin.body.token}`)
    .send({ currentPassword: tempPwd, newPassword: 'NewPrivatePassword@1' });
  assert.equal(change.status, 200);

  const freshLogin = await request(app).post('/api/auth/login').send({ identifier: 'reset-target@test.com', password: 'NewPrivatePassword@1' });
  assert.equal(freshLogin.status, 200);
  assert.equal(freshLogin.body.user.must_change_password, false);
});

test('track 2: cryptoBox encrypts and detects tampering', () => {
  const { encryptSecret, decryptSecret } = require('../utils/cryptoBox');
  const cipher = encryptSecret('rzp_secret_example_123');
  assert.ok(cipher && !cipher.includes('rzp_secret_example_123'));
  assert.equal(decryptSecret(cipher), 'rzp_secret_example_123');
  const [iv, tag, data] = cipher.split(':');
  const flipped = (data[0] === '0' ? '1' : '0') + data.slice(1);
  assert.throws(() => decryptSecret(`${iv}:${tag}:${flipped}`));
});

test('track 2: per-college Razorpay settings never expose secrets and webhook settles invoice + bill idempotently', async () => {
  const crypto = require('crypto');
  const { MonthlyBill } = require('../models/MonthlyBill');
  const { AccountsLedger, Transaction } = require('../models/Operations');
  const { saveMonthlyBill } = require('../utils/saveMonthlyBill');

  const superAdmin = await User.create({
    name: 'Pay Super', email: 'pay-super@test.com', password: 'Password@1', user_type: 'super_admin',
  });
  const collegeBAdmin = await User.create({
    college_id: ctx.collegeB._id, name: 'Admin B', email: 'admin-b-pay@test.com', password: 'Password@1', user_type: 'college_admin',
  });

  // Cross-college admin blocked from reading collegeA payments
  const cross = await request(app)
    .get(`/api/colleges/${ctx.collegeA._id}/payments`)
    .set('Authorization', `Bearer ${tokenFor(collegeBAdmin)}`);
  assert.equal(cross.status, 403);

  // Invalid key prefix rejected
  const badPrefix = await request(app)
    .put(`/api/colleges/${ctx.collegeA._id}/payments`)
    .set('Authorization', `Bearer ${tokenFor(superAdmin)}`)
    .send({ razorpay_enabled: true, razorpay_key_id: 'invalid_key', razorpay_key_secret: 'sec123' });
  assert.equal(badPrefix.status, 400);

  // Save valid encrypted Razorpay settings
  const webhookSecret = 'whsec_test_college_a_99';
  const saved = await request(app)
    .put(`/api/colleges/${ctx.collegeA._id}/payments`)
    .set('Authorization', `Bearer ${tokenFor(superAdmin)}`)
    .send({
      razorpay_enabled: true,
      razorpay_key_id: 'rzp_test_collegeA123',
      razorpay_key_secret: 'keysec_college_a_99',
      razorpay_webhook_secret: webhookSecret,
    });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.razorpay_enabled, true);
  assert.equal(saved.body.data.has_key_secret, true);
  assert.equal(saved.body.data.has_webhook_secret, true);
  assert.ok(!JSON.stringify(saved.body).includes('keysec_college_a_99'));
  assert.ok(!JSON.stringify(saved.body).includes(webhookSecret));

  // Normal college GET must not leak encrypted secret fields
  const colGet = await request(app)
    .get(`/api/colleges/${ctx.collegeA._id}`)
    .set('Authorization', `Bearer ${tokenFor(superAdmin)}`);
  assert.equal(colGet.status, 200);
  assert.equal(colGet.body.data.payments?.razorpay_key_secret_enc, undefined);
  assert.equal(colGet.body.data.payments?.razorpay_webhook_secret_enc, undefined);

  // Create a monthly bill + invoice with an order ID
  const ledger = await AccountsLedger.create({ college_id: ctx.collegeA._id, name: 'Webhook Ledger', type: 'income' });
  const billRes = await saveMonthlyBill({
    college_id: ctx.collegeA._id,
    student_id: ctx.studentComplete._id,
    month: 1,
    year: 2029,
    attendance: 20,
    HRR_room_rent: 1500,
    total: 1500,
  }, ledger._id, new Date('2029-02-05'));
  await Invoice.findByIdAndUpdate(billRes.bill.invoice_id, { razorpay_order_id: 'order_wh_test_1' });

  const payload = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: { id: 'pay_wh_test_1', order_id: 'order_wh_test_1', amount: 150000 },
      },
    },
  });

  // Invalid signature rejected
  const badSig = await request(app)
    .post(`/api/fees/webhooks/razorpay/${ctx.collegeA._id}`)
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', 'bad_sig')
    .send(payload);
  assert.equal(badSig.status, 400);

  // Valid signature settles invoice & monthly bill
  const validSig = crypto.createHmac('sha256', webhookSecret).update(payload).digest('hex');
  const ok = await request(app)
    .post(`/api/fees/webhooks/razorpay/${ctx.collegeA._id}`)
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', validSig)
    .send(payload);
  assert.equal(ok.status, 200);
  assert.equal((await Invoice.findById(billRes.bill.invoice_id)).status, 'paid');
  assert.equal((await MonthlyBill.findById(billRes.bill._id)).paid, true);
  assert.equal(await Transaction.countDocuments({ razorpay_payment_id: 'pay_wh_test_1' }), 1);

  // Replaying webhook stays idempotent
  const replay = await request(app)
    .post(`/api/fees/webhooks/razorpay/${ctx.collegeA._id}`)
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', validSig)
    .send(payload);
  assert.equal(replay.status, 200);
  assert.equal(await Transaction.countDocuments({ razorpay_payment_id: 'pay_wh_test_1' }), 1);
});
