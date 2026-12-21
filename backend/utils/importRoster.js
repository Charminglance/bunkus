// Import a private roster of { name, admission_number } rows. No roster data is bundled.
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const College = require('../models/College');
const User = require('../models/User');
const { Student } = require('../models/Student');
const { Hostel } = require('../models/Infrastructure');

const normalizeAdmission = value => /^\d+$/.test(value) ? 'MESCEKT' + value : value;
const normalizeName = value => value.normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const sameId = (a, b) => String(a) === String(b);
const legacyEmail = email => email?.endsWith('@mesce.lh');

async function main() {
  const [rosterFile, collegeSlug, hostelName, mode, credentialFile] = process.argv.slice(2);
  const applying = mode === '--apply';
  if (!rosterFile || !collegeSlug || !hostelName || (mode && (!applying || !credentialFile))) {
    throw new Error('Usage: node utils/importRoster.js ROSTER COLLEGE_SUBDOMAIN HOSTEL [--apply PRIVATE_CREDENTIAL_FILE]');
  }
  if (applying && !path.relative(path.resolve(__dirname, '../..'), path.resolve(credentialFile)).startsWith('..' + path.sep) &&
      !path.isAbsolute(path.relative(path.resolve(__dirname, '../..'), path.resolve(credentialFile)))) {
    throw new Error('Save the credential file outside the repository.');
  }
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required.');
  const input = JSON.parse(fs.readFileSync(rosterFile, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(input) || !input.length) throw new Error('Expected a nonempty roster array.');
  const roster = input.map(row => ({
    name: typeof row.name === 'string' ? row.name.trim() : '',
    admission: normalizeAdmission(String(row.admission_number ?? '').replace(/\s+/g, '').toUpperCase()),
  }));
  if (roster.some(row => !row.name || !/^[A-Z]+\d{4,8}$/.test(row.admission)) ||
      new Set(roster.map(row => row.admission)).size !== roster.length) {
    throw new Error('Roster contains missing names, invalid admission numbers or duplicate admission numbers.');
  }

  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });
  const college = await College.findOne({ subdomain: collegeSlug, is_active: { $ne: false } });
  if (!college) throw new Error('The selected college does not exist or is inactive.');
  const college_id = college._id;
  const hostels = await Hostel.find({ college_id }).select('name').lean();
  const hostel = hostels.find(item => item.name === hostelName);
  if (!hostel) throw new Error('Hostel not found. Available hostels: ' + hostels.map(item => item.name).join(', '));

  const [students, accounts] = await Promise.all([
    Student.find({ college_id }).select('hostel_admission_no reg_no user_id').lean(),
    User.find({ college_id, user_type: 'student' }).select('name email').lean(),
  ]);
  const users = new Map(accounts.map(user => [String(user._id), user]));
  const taken = new Set();
  const matches = [];
  const missing = [];
  const conflicts = [];
  for (const row of roster) {
    const exact = students.filter(student => [student.hostel_admission_no, student.reg_no]
      .some(value => value && normalizeAdmission(value.toUpperCase()) === row.admission));
    const suffix = row.admission.match(/\d+$/)[0];
    const candidates = exact.length ? exact : students.filter(student =>
      [student.hostel_admission_no, student.reg_no].some(value => value?.match(/\d+$/)?.[0] === suffix)
      && normalizeName(users.get(String(student.user_id))?.name || '') === normalizeName(row.name));
    if (!candidates.length) { missing.push(row); continue; }
    const [student] = candidates;
    const user = users.get(String(student.user_id));
    if (candidates.length > 1 || !user || taken.has(String(student._id)) ||
        normalizeName(user.name) !== normalizeName(row.name)) {
      conflicts.push(row.admission);
      continue;
    }
    taken.add(String(student._id));
    matches.push({ student, user, row });
  }

  const outside = await Student.find({ college_id: { $ne: college_id }, reg_no: { $in: missing.map(row => row.admission) } })
    .select('reg_no').lean();
  conflicts.push(...outside.map(student => student.reg_no));
  const blocked = new Set(conflicts);
  const newRows = missing.filter(row => !blocked.has(row.admission));
  console.log(JSON.stringify({
    college: college.name, hostel: hostel.name, rows: roster.length, matched: matches.length, new: newRows.length,
    conflicts: conflicts.length,
  }));
  if (!applying) return;

  // Build the replacement uniqueness guarantee before removing the legacy index.
  await Promise.all([User.ensureOptionalStudentEmail(), Student.createIndexes()]);

  let credentials;
  if (fs.existsSync(credentialFile)) {
    credentials = JSON.parse(fs.readFileSync(credentialFile, 'utf8'));
    if (credentials.college !== String(college_id) || !Array.isArray(credentials.accounts)) {
      throw new Error('The existing credential file belongs to a different import.');
    }
  } else {
    credentials = { college: String(college_id), skippedAdmissions: conflicts, accounts: newRows.map(row => ({
      admission: row.admission, userId: String(new mongoose.Types.ObjectId()), temporaryPassword: randomBytes(18).toString('base64url'),
    })) };
    fs.writeFileSync(credentialFile, JSON.stringify(credentials, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  }
  const secrets = new Map(credentials.accounts.map(row => [row.admission, row]));
  if (newRows.some(row => !secrets.has(row.admission))) throw new Error('The credential file does not cover all new accounts. Use a new file.');

  for (const { student, user, row } of matches) {
    await Student.updateOne({ _id: student._id, college_id }, { $set: { hostel_admission_no: row.admission } });
    if (legacyEmail(user.email)) {
      await User.updateOne({ _id: user._id, college_id, email: user.email }, { $unset: { email: 1 } });
    }
  }
  for (let offset = 0; offset < newRows.length; offset += 4) {
    await Promise.all(newRows.slice(offset, offset + 4).map(async row => {
      const access = secrets.get(row.admission);
      let user = await User.findById(access.userId);
      if (user && (!sameId(user.college_id, college_id) || user.user_type !== 'student' || normalizeName(user.name) !== normalizeName(row.name))) {
        throw new Error('Credential file account mismatch.');
      }
      if (!user) user = await User.create({
        _id: access.userId, college_id, user_type: 'student', name: row.name, password: access.temporaryPassword,
      });
      await Student.create({
        college_id, user_id: user._id, hostel_id: hostel._id, reg_no: row.admission, hostel_admission_no: row.admission,
      });
    }));
  }
  console.log('Roster applied. Existing passwords and room assignments were preserved.');
}

main().catch(error => {
  console.error('Import stopped: ' + (error.name === 'MongoServerError' ? String(error.code) : error.message));
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
