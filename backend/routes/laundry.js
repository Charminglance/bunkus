const express = require('express');
const XLSX = require('xlsx');
const User = require('../models/User');
const { Student } = require('../models/Student');
const { Hostel, Room } = require('../models/Infrastructure');
const { LaundryRequest, LaundryAssignment, LaundryPayout } = require('../models/Laundry');
const { MonthlyBill } = require('../models/MonthlyBill');
const { protect, authorize, tenantGuard } = require('../middleware/auth');
const { collegePeriod, finalizeLaundry, readyLaundry } = require('../utils/laundry');

const router = express.Router();
const supervisors = ['warden', 'college_admin', 'super_admin'];
const id = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const periodIsValid = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const amountIsValid = value => Number.isSafeInteger(value) && value >= 0 && value <= 1000000;
const cleanText = (value, max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const send = (res, data, status = 200) => res.status(status).json({ success: true, data });

function handle(fn) {
  return (req, res, next) => fn(req, res).catch(error => {
    if (error.code === 11000) return fail(res, 409, 'This laundry job or payment has already been recorded. Refresh and try again.');
    if (['CastError', 'ValidationError'].includes(error.name)) return fail(res, 400, 'Check the laundry details and try again.');
    return next(error);
  });
}

router.use(protect, authorize('student', 'staff', ...supervisors), tenantGuard, (req, res, next) => {
  if (!req.college_id || !id(String(req.college_id))) return fail(res, 400, 'Select a college first.');
  next();
});

async function residence(req) {
  const college_id = req.college_id;
  const student = await Student.findOne({ college_id, user_id: req.user._id, is_active: true }).lean();
  if (!student) return {};
  if (!student.hostel_id || !student.room_id) return { student };
  const [hostel, room] = await Promise.all([
    Hostel.findOne({ _id: student.hostel_id, college_id }).select('name').lean(),
    Room.findOne({ _id: student.room_id, hostel_id: student.hostel_id, college_id }).select('room_number').lean(),
  ]);
  return { student, room, hostel };
}

async function requestsWithWorkers(filter, sort, limit) {
  return LaundryRequest.find(filter).populate('worker_id', 'name').sort(sort).limit(limit).lean();
}

router.get('/', handle(async (req, res) => {
  const college_id = req.college_id;
  if (req.user.user_type === 'student') {
    const { student, room, hostel } = await residence(req);
    const filter = { college_id, student_id: student?._id || null };
    const [open, history] = await Promise.all([
      requestsWithWorkers({ ...filter, is_open: true }, { createdAt: -1 }, 1),
      requestsWithWorkers({ ...filter, is_open: false }, { updatedAt: -1 }, 60),
    ]);
    const requests = [...open, ...history];
    const bills = await MonthlyBill.find({ college_id, student_id: filter.student_id,
      laundry_request_ids: { $in: requests.map(job => job._id) },
    }).select('month_label laundry_request_ids').lean();
    const periods = new Map(bills.flatMap(bill => bill.laundry_request_ids.map(jobId => [String(jobId), bill.month_label])));
    return send(res, {
      residence: room && hostel ? { hostel: hostel.name, room: room.room_number } : null,
      requests: requests.map(job => ({ ...job, billed_on: periods.get(String(job._id)) })),
    });
  }

  if (req.user.user_type === 'staff') {
    const worker_id = req.user._id;
    const assignment = await LaundryAssignment.findOne({ college_id, worker_id }).populate('hostel_id', 'name').lean();
    const [queue, pickedUp, history] = await Promise.all([
      assignment?.hostel_id ? requestsWithWorkers({
        college_id, hostel_id: assignment.hostel_id._id, status: 'requested',
      }, { createdAt: 1 }, 150) : [],
      requestsWithWorkers({ college_id, worker_id, status: 'picked_up' }, { createdAt: 1 }, 150),
      requestsWithWorkers({ college_id, worker_id, status: 'returned' }, { returned_at: -1 }, 60),
    ]);
    return send(res, { hostel: assignment?.hostel_id?.name, queue, pickedUp, history });
  }

  const [queue, disputes, history] = await Promise.all([
    requestsWithWorkers({ college_id, is_open: true }, { createdAt: 1 }, 150),
    requestsWithWorkers({ college_id, dispute_status: 'open' }, { returned_at: 1 }, 150),
    requestsWithWorkers({ college_id, is_open: false, dispute_status: { $ne: 'open' } }, { updatedAt: -1 }, 60),
  ]);
  return send(res, { queue, disputes, history });
}));

router.post('/', authorize('student'), handle(async (req, res) => {
  const bucket_tag = cleanText(req.body.bucket_tag, 24).toUpperCase();
  const { max_charge_paise } = req.body;
  if (max_charge_paise != null && !amountIsValid(max_charge_paise)) {
    return fail(res, 400, 'Enter a maximum charge from ₹0 to ₹10,000.');
  }
  if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(bucket_tag)) {
    return fail(res, 400, 'Enter a bucket tag using letters, numbers, or hyphens.');
  }
  const { student, hostel, room } = await residence(req);
  if (!student || !hostel || !room) return fail(res, 400, 'A room allocation is required to request a pickup.');

  await LaundryRequest.init();
  const job = await LaundryRequest.create({
    college_id: req.college_id, student_id: student._id, student_name: req.user.name,
    hostel_id: hostel._id, hostel_name: hostel.name, room_id: room._id, room_number: room.room_number,
    bucket_tag, max_charge_paise: max_charge_paise ?? undefined,
  });
  return send(res, job, 201);
}));

async function changeRequest(req, res, filter, updates) {
  const scope = { ...filter, _id: req.params.id, college_id: req.college_id };
  if (updates.charge_paise != null) {
    const current = await LaundryRequest.findOne(scope).select('max_charge_paise').lean();
    if (current?.max_charge_paise != null && updates.charge_paise > current.max_charge_paise) {
      return fail(res, 400, 'The charge exceeds the student’s maximum.');
    }
  }
  const job = await LaundryRequest.findOneAndUpdate(
    scope, { $set: updates }, { new: true, runValidators: true },
  );
  if (!job) return fail(res, 409, 'This action is unavailable for this request. Refresh the list to check its status.');
  return send(res, job);
}

router.param('id', (req, res, next, value) => id(value) ? next() : fail(res, 400, 'Invalid request ID.'));

router.put('/:id/cancel', authorize('student'), handle(async (req, res) => {
  const { student } = await residence(req);
  if (!student) return fail(res, 403, 'Student profile required.');
  return changeRequest(req, res, { student_id: student._id, status: 'requested' }, { status: 'cancelled', is_open: false });
}));

router.put('/:id/pick-up', authorize('staff'), handle(async (req, res) => {
  const worker_id = req.user._id;
  const assignment = await LaundryAssignment.findOne({ college_id: req.college_id, worker_id }).lean();
  if (!assignment) return fail(res, 403, 'Ask the warden to assign you a laundry hostel.');
  return changeRequest(req, res, { hostel_id: assignment.hostel_id, status: 'requested' },
    { status: 'picked_up', worker_id, picked_up_at: new Date() });
}));

router.put('/:id/return', authorize('staff'), handle(async (req, res) => {
  const { charge_paise } = req.body;
  if (!amountIsValid(charge_paise)) return fail(res, 400, 'Enter a valid laundry charge, up to ₹10,000.');
  const returned_at = new Date();
  return changeRequest(req, res, { worker_id: req.user._id, status: 'picked_up' }, {
    status: 'returned', is_open: false, charge_paise, worker_paise: charge_paise,
    note: cleanText(req.body.note, 240), returned_at,
    returned_period: await collegePeriod(req.college_id, returned_at),
    review_until: new Date(returned_at.getTime() + 24 * 60 * 60 * 1000),
  });
}));

router.put('/:id/dispute', authorize('student'), handle(async (req, res) => {
  const reason = cleanText(req.body.reason, 240);
  if (!reason) return fail(res, 400, 'Describe the issue in 240 characters or fewer.');
  const { student } = await residence(req);
  if (!student) return fail(res, 403, 'Student profile required.');
  return changeRequest(req, res, {
    student_id: student._id, status: 'returned', dispute_status: 'none',
    finalized_at: null, review_until: { $gt: new Date() },
  }, { dispute_status: 'open', dispute_reason: reason });
}));

router.put('/:id/resolve', authorize(...supervisors), handle(async (req, res) => {
  const { charge_paise, worker_paise } = req.body;
  const resolution = cleanText(req.body.resolution, 240);
  if (!amountIsValid(charge_paise) || !amountIsValid(worker_paise) || !resolution) {
    return fail(res, 400, 'Enter the final charge, worker amount, and a resolution note.');
  }
  return changeRequest(req, res, { status: 'returned', dispute_status: 'open', finalized_at: null }, {
    dispute_status: 'resolved', resolution, resolved_by: req.user._id, resolved_at: new Date(), charge_paise, worker_paise,
  });
}));

router.get('/assignments', authorize(...supervisors), handle(async (req, res) => {
  const college_id = req.college_id;
  const [workers, hostels, assignments] = await Promise.all([
    User.find({ college_id, user_type: 'staff', is_active: true }).select('name').sort('name').lean(),
    Hostel.find({ college_id }).select('name').sort('name').lean(),
    LaundryAssignment.find({ college_id }).select('worker_id hostel_id').lean(),
  ]);
  return send(res, { workers, hostels, assignments });
}));

router.put('/assignments/:id', authorize(...supervisors), handle(async (req, res) => {
  const college_id = req.college_id;
  const worker_id = req.params.id;
  const { hostel_id } = req.body;
  if (hostel_id !== null && !id(hostel_id)) return fail(res, 400, 'Choose a hostel.');
  const worker = await User.exists({ _id: worker_id, college_id, user_type: 'staff', is_active: true });
  if (!worker) return fail(res, 404, 'Staff member not found.');
  if (hostel_id === null) {
    await LaundryAssignment.findOneAndDelete({ college_id, worker_id });
    return send(res, null);
  }
  if (!await Hostel.exists({ _id: hostel_id, college_id })) return fail(res, 404, 'Hostel not found.');
  await LaundryAssignment.init();
  return send(res, await LaundryAssignment.findOneAndUpdate(
    { college_id, worker_id }, { $set: { hostel_id } }, { upsert: true, new: true },
  ));
}));

async function payoutReport(college_id, returned_period) {
  const filter = { college_id, returned_period };
  const workerIdentity = {
    path: 'worker_id', select: 'name',
    transform: (worker, workerId) => worker || { _id: workerId, name: 'Former staff member' },
  };
  const [jobs, payouts] = await Promise.all([
    LaundryRequest.find(readyLaundry({ ...filter, worker_paise: { $gt: 0 } }, new Date()))
      .select('worker_id worker_paise').populate(workerIdentity).lean(),
    LaundryPayout.find(filter).populate(workerIdentity).sort({ createdAt: -1 }).lean(),
  ]);
  const paidIds = new Set(payouts.flatMap(payout => payout.request_ids.map(String)));
  const workers = new Map();
  function workerGroup(worker) {
    const key = String(worker._id);
    if (!workers.has(key)) workers.set(key, {
      worker_id: worker._id, name: worker.name,
      request_ids: [], paid_paise: 0, due_paise: 0,
    });
    return workers.get(key);
  }
  for (const payout of payouts) workerGroup(payout.worker_id).paid_paise += payout.amount_paise;
  for (const job of jobs) {
    if (paidIds.has(String(job._id))) continue;
    const group = workerGroup(job.worker_id);
    group.request_ids.push(job._id);
    group.due_paise += job.worker_paise;
  }
  return { workers: [...workers.values()].sort((a, b) => a.name.localeCompare(b.name)), payouts };
}

router.get('/payouts', authorize(...supervisors), handle(async (req, res) => {
  const period = req.query.period || await collegePeriod(req.college_id, new Date());
  if (!periodIsValid(period)) return fail(res, 400, 'Choose a valid payout month.');
  return send(res, { period, ...await payoutReport(req.college_id, period) });
}));

router.get('/payouts/export', authorize(...supervisors), handle(async (req, res) => {
  const period = req.query.period;
  if (!periodIsValid(period)) return fail(res, 400, 'Choose a valid payout month.');
  const report = await payoutReport(req.college_id, period);
  const book = XLSX.utils.book_new();
  const summary = report.workers.map(worker => ({
    Worker: worker.name, 'Jobs awaiting payment': worker.request_ids.length,
    'Due (INR)': worker.due_paise / 100, 'Recorded paid (INR)': worker.paid_paise / 100,
  }));
  const payments = report.payouts.map(payout => ({
    Worker: payout.worker_id?.name || 'Former staff member', Jobs: payout.request_ids.length,
    'Paid (INR)': payout.amount_paise / 100, Reference: payout.reference, 'Recorded at': payout.createdAt.toISOString(),
  }));
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(summary), 'Worker totals');
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(payments), 'Payments');
  res.setHeader('Content-Disposition', 'attachment; filename="laundry-payouts-' + period + '.xlsx"');
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  return res.send(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
}));

router.post('/payouts', authorize(...supervisors), handle(async (req, res) => {
  const college_id = req.college_id;
  const { worker_id, period, request_ids, amount_paise } = req.body;
  const reference = cleanText(req.body.reference, 100);
  if (!id(worker_id) || !periodIsValid(period) || !reference || !Number.isSafeInteger(amount_paise) || amount_paise <= 0 ||
      !Array.isArray(request_ids) || !request_ids.length || !request_ids.every(id) || new Set(request_ids).size !== request_ids.length) {
    return fail(res, 400, 'A worker, month, amount, reference, and matching laundry jobs are required.');
  }

  await LaundryPayout.init();
  const filter = { college_id, worker_id, returned_period: period, _id: { $in: request_ids }, worker_paise: { $gt: 0 } };
  await finalizeLaundry(filter);
  const jobs = await LaundryRequest.find({ ...filter, finalized_at: { $ne: null } }).select('worker_paise').lean();
  if (jobs.length !== request_ids.length || jobs.reduce((total, job) => total + job.worker_paise, 0) !== amount_paise) {
    return fail(res, 409, 'The payout total changed. Refresh before recording payment.');
  }
  const payout = await LaundryPayout.create({
    college_id, worker_id, returned_period: period, request_ids, amount_paise, reference, recorded_by: req.user._id,
  });
  return send(res, payout, 201);
}));

module.exports = router;
