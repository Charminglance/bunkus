const { Student } = require('../models/Student');
const { getCompletionForStudent } = require('../utils/profileCompletion');

/**
 * Students must complete 100% of their profile before major actions
 * (leave, outing, room request/application, complaint, feedback).
 * Non-student roles pass through unchanged.
 */
exports.requireCompleteProfile = async (req, res, next) => {
  try {
    if (req.user.user_type !== 'student') return next();
    const student = await Student.findOne({ user_id: req.user._id });
    if (!student) {
      return res.status(400).json({ success: false, message: 'Your student profile is not linked. Contact the warden.' });
    }
    const completion = await getCompletionForStudent(student);
    if (completion.percentage < 100) {
      const missing = completion.missing.map(m => m.label).join(', ');
      return res.status(403).json({
        success: false,
        code: 'PROFILE_INCOMPLETE',
        message: `Complete your profile (${completion.percentage}%) before this action. Missing: ${missing}.`,
        completion,
      });
    }
    req.student = student;
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
