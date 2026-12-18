/**
 * HostelOS Permanent AI Engine
 * 100% rule-based — no external API, no cost, always runs.
 * 
 * Features:
 *  1. Complaint auto-tagger & urgency escalator
 *  2. Attendance anomaly detector
 *  3. Mess no-show pattern detector
 *  4. Leave behaviour analyser
 *  5. Fee risk scorer
 *  6. Smart suggestions generator
 *  7. Full AI flag creation
 */

const { Student }         = require('../models/Student');
const { DailyAttendance, LeaveRequest } = require('../models/Attendance');
const { Complaint, Invoice, Fine, MessAttendance } = require('../models/Operations');
const { AIFlag }          = require('../models/Operations');
const { MealOptOut }      = require('../models/NewFeatures');
const { notify }          = require('./notify');
const User                = require('../models/User');

// ─── 1. COMPLAINT INTELLIGENCE ────────────────────────────────────────────────

const HARASSMENT_KEYWORDS = ['harass','abuse','bully','molest','touch','threat','scare','violence','assault','inappropriate','uncomfortable','force'];
const URGENCY_KEYWORDS    = ['urgent','emergency','danger','fire','blood','faint','unconscious','help','immediately'];

/**
 * Auto-tag and escalate complaints using keyword analysis.
 * Called right after a complaint is saved.
 */
const analyseComplaint = async (complaint) => {
  const text = `${complaint.title} ${complaint.description}`.toLowerCase();

  let flags = [];
  let newPriority = complaint.priority;
  let aiNote = '';

  // Harassment detection
  if (HARASSMENT_KEYWORDS.some(kw => text.includes(kw))) {
    newPriority = 'urgent';
    flags.push('harassment_keyword');
    aiNote = 'Marked urgent because the complaint may describe harassment.';

    // Notify college admin immediately
    const admins = await User.find({ college_id: complaint.college_id, user_type: { $in: ['college_admin','warden'] }, is_active: true }).select('_id');
    for (const a of admins) {
      await notify({ to_user: a._id, college_id: complaint.college_id, type: 'complaint_raised', title: 'Urgent: possible harassment report', body: `"${complaint.title}" requires immediate attention. Complaint ID: ${complaint._id}`, link: '/complaints' });
    }
  }

  // Emergency detection
  if (URGENCY_KEYWORDS.some(kw => text.includes(kw))) {
    newPriority = 'urgent';
    flags.push('emergency_keyword');
    if (!aiNote) aiNote = 'Marked urgent because the complaint may describe an emergency.';
  }

  // Night-time complaint (between 10 PM – 6 AM) = extra weight
  const hour = new Date(complaint.createdAt).getHours();
  if (hour >= 22 || hour < 6) {
    flags.push('night_time');
    if (newPriority !== 'urgent') newPriority = 'high';
    aiNote = (aiNote || '') + ' Raised during night hours.';
  }

  // Update complaint if priority changed
  if (newPriority !== complaint.priority || aiNote) {
    await Complaint.findByIdAndUpdate(complaint._id, {
      priority: newPriority,
      $set: { ai_tags: flags, ai_note: aiNote },
    });
  }

  return { priority: newPriority, flags, aiNote };
};

// ─── 2. ATTENDANCE ANOMALY DETECTION ─────────────────────────────────────────

/**
 * Run attendance analysis for a college. Creates AIFlag records.
 * Called from /aiflags/analyze endpoint.
 */
const runAttendanceAnalysis = async (college_id) => {
  const flags = [];
  const thirtyDaysAgo = new Date(Date.now() - 30*24*60*60*1000).toISOString().split('T')[0];

  // Students absent 7+ days in last 30
  const absences = await DailyAttendance.aggregate([
    { $match: { college_id, status: 'absent', date: { $gte: thirtyDaysAgo } } },
    { $group: { _id: '$student_id', count: { $sum: 1 } } },
    { $match: { count: { $gte: 7 } } },
  ]);
  for (const a of absences) {
    const exists = await AIFlag.findOne({ student_id: a._id, type: 'frequent_absence', status: { $in: ['open','acknowledged'] } });
    if (!exists) {
      flags.push({ college_id, student_id: a._id, type: 'frequent_absence', severity: a.count >= 15 ? 'critical' : 'warning', title: `Absent ${a.count} days in last 30 days`, payload: { absent_days: a.count, threshold: 7 }, status: 'open' });
      // Notify warden
      const wardens = await User.find({ college_id, user_type: 'warden', is_active: true }).select('_id');
      for (const w of wardens) {
        await notify({ to_user: w._id, college_id, type: 'ai_flag', title: 'Frequent absences', body: `A student has been absent ${a.count} times in the last 30 days.`, link: '/ai-flags' });
      }
    }
  }

  return flags;
};

// ─── 3. LATE-RETURN PATTERN ───────────────────────────────────────────────────
const runLateReturnAnalysis = async (college_id) => {
  const flags = [];
  const thirtyDaysAgo = new Date(Date.now() - 30*24*60*60*1000);

  const lateReturns = await LeaveRequest.aggregate([
    { $match: { college_id, late_return: true, createdAt: { $gte: thirtyDaysAgo } } },
    { $group: { _id: '$student_id', count: { $sum: 1 } } },
    { $match: { count: { $gte: 2 } } },
  ]);
  for (const l of lateReturns) {
    const exists = await AIFlag.findOne({ student_id: l._id, type: 'late_return_pattern', status: { $in: ['open','acknowledged'] } });
    if (!exists) flags.push({ college_id, student_id: l._id, type: 'late_return_pattern', severity: 'warning', title: `${l.count} late returns in 30 days`, payload: { count: l.count }, status: 'open' });
  }
  return flags;
};

// ─── 4. FEE RISK SCORER ───────────────────────────────────────────────────────
const runFeeRiskAnalysis = async (college_id) => {
  const flags = [];
  const today = new Date();

  const overdueInvoices = await Invoice.find({ college_id, status: { $in: ['unpaid','partial'] }, due_date: { $lt: today } }).select('student_id amount due_date');
  for (const inv of overdueInvoices) {
    const exists = await AIFlag.findOne({ student_id: inv.student_id, type: 'fee_overdue', status: 'open' });
    if (!exists) {
      const daysOverdue = Math.floor((today - new Date(inv.due_date)) / (1000*60*60*24));
      flags.push({ college_id, student_id: inv.student_id, type: 'fee_overdue', severity: daysOverdue > 30 ? 'critical' : 'warning', title: `Fee of ₹${inv.amount} is ${daysOverdue} days overdue`, payload: { amount: inv.amount, days_overdue: daysOverdue }, status: 'open' });
      // Notify student
      const student = await Student.findById(inv.student_id).populate('user_id','_id email');
      if (student?.user_id) {
        await notify({ to_user: student.user_id._id, college_id, type: 'invoice_created', title: 'Overdue fee reminder', body: `Your fee of ₹${inv.amount} is ${daysOverdue} days overdue. Please pay immediately to avoid penalty.`, link: '/fees', email: student.user_id.email });
      }
    }
  }
  return flags;
};

// ─── 5. MESS NO-SHOW PATTERN ──────────────────────────────────────────────────
const runMessAnalysis = async (college_id) => {
  const flags = [];
  const sevenDaysAgo = new Date(Date.now() - 7*24*60*60*1000).toISOString().split('T')[0];

  // Students who regularly skip dinner (health concern)
  const skipDinner = await MessAttendance.aggregate([
    { $match: { college_id, meal: 'dinner', present: false, date: { $gte: sevenDaysAgo } } },
    { $group: { _id: '$student_id', count: { $sum: 1 } } },
    { $match: { count: { $gte: 5 } } },
  ]);
  for (const s of skipDinner) {
    const exists = await AIFlag.findOne({ student_id: s._id, type: 'mess_skip_pattern', status: 'open' });
    if (!exists) flags.push({ college_id, student_id: s._id, type: 'mess_skip_pattern', severity: 'info', title: `Skipped dinner ${s.count} times in 7 days`, payload: { meal: 'dinner', count: s.count }, status: 'open' });
  }
  return flags;
};

// ─── 6. MASTER ANALYZE FUNCTION ───────────────────────────────────────────────
const runFullAnalysis = async (college_id) => {
  const [a, b, c, d] = await Promise.all([
    runAttendanceAnalysis(college_id),
    runLateReturnAnalysis(college_id),
    runFeeRiskAnalysis(college_id),
    runMessAnalysis(college_id),
  ]);
  const all = [...a, ...b, ...c, ...d];
  if (all.length) await AIFlag.insertMany(all);
  return all;
};

// ─── 7. SMART SUGGESTIONS ─────────────────────────────────────────────────────
/**
 * Generate human-readable suggestions from existing open flags.
 * Returns an array of suggestion strings.
 */
const getSmartSuggestions = async (college_id) => {
  const flags = await AIFlag.find({ college_id, status: 'open' }).populate('student_id','reg_no user_id');
  const suggestions = [];

  const critical = flags.filter(f => f.severity === 'critical');
  if (critical.length) suggestions.push(`Review ${critical.length} critical ${critical.length === 1 ? "flag" : "flags"}.`);

  const absenceFlags = flags.filter(f => f.type === 'frequent_absence');
  if (absenceFlags.length > 5) suggestions.push(`Check the attendance records for ${absenceFlags.length} students with repeated absences.`);

  const feeFlags = flags.filter(f => f.type === 'fee_overdue');
  if (feeFlags.length) suggestions.push(`${feeFlags.length} students have overdue fees. Consider sending a reminder.`);

  const messFlags = flags.filter(f => f.type === 'mess_skip_pattern');
  if (messFlags.length) suggestions.push(`Consider checking in with ${messFlags.length} students who often miss dinner.`);

  const disciplineFlags = flags.filter(f => f.type === 'discipline_escalation');
  if (disciplineFlags.length) suggestions.push(`Review the disciplinary records for ${disciplineFlags.length} students with escalating incidents.`);

  return suggestions;
};

module.exports = { analyseComplaint, runFullAnalysis, getSmartSuggestions, runAttendanceAnalysis, runLateReturnAnalysis, runFeeRiskAnalysis, runMessAnalysis };
