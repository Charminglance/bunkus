const { Parent, EmergencyContact, StudentDocument } = require('../models/Student');
const User = require('../models/User');
const { isEmail } = require('validator');

const isStudentEmail = value => typeof value === 'string' && !value.toLowerCase().endsWith('@mesce.lh') && isEmail(value);

const filled = (v) => v !== undefined && v !== null && String(v).trim() !== '';

/**
 * Build the profile completion report from already-loaded documents.
 * Pure function so it is easy to test.
 */
const buildCompletion = ({ student, user, hasParent, hasEmergency, hasDocument }) => {
  const items = [
    { key: 'name',         label: 'Full name',        done: filled(user?.name) },
    { key: 'email',        label: 'Email address',    done: isStudentEmail(user?.email) },
    { key: 'phone',        label: 'Phone number',     done: filled(user?.phone) },
    { key: 'course',       label: 'Course',           done: filled(student?.course) },
    { key: 'department',   label: 'Department',       done: filled(student?.department) },
    { key: 'year',         label: 'Year of study',    done: filled(student?.year) },
    { key: 'blood_group',  label: 'Blood group',      done: filled(student?.blood_group) && student.blood_group !== 'unknown' },
    { key: 'dob',          label: 'Date of birth',    done: !!student?.dob },
    { key: 'address',      label: 'Address',          done: filled(student?.address) },
    { key: 'city',         label: 'City',             done: filled(student?.city) },
    { key: 'state',        label: 'State',            done: filled(student?.state) },
    { key: 'pincode',      label: 'Pincode',          done: filled(student?.pincode) },
    { key: 'parent',       label: 'Parent / guardian', done: !!hasParent },
    { key: 'emergency',    label: 'Emergency contact', done: !!hasEmergency },
    { key: 'document',     label: 'ID document upload', done: !!hasDocument },
  ];
  const completed = items.filter(i => i.done).length;
  const total = items.length;
  return {
    percentage: Math.round((completed / total) * 100),
    completed,
    total,
    items,
    missing: items.filter(i => !i.done).map(i => ({ key: i.key, label: i.label })),
  };
};

/** Load the related records and compute completion for a Student document. */
const getCompletionForStudent = async (student) => {
  const [user, hasParent, hasEmergency, hasDocument] = await Promise.all([
    User.findById(student.user_id).select('name phone email'),
    Parent.exists({ student_id: student._id }),
    EmergencyContact.exists({ student_id: student._id }),
    StudentDocument.exists({ student_id: student._id }),
  ]);
  return buildCompletion({
    student,
    user,
    hasParent: !!hasParent,
    hasEmergency: !!hasEmergency,
    hasDocument: !!hasDocument,
  });
};

module.exports = { buildCompletion, getCompletionForStudent, isStudentEmail };
