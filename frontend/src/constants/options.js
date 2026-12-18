const now = new Date();
const currentYear = now.getFullYear();

// Academic year starts in June. Before June, the running year is the previous one.
export const CURRENT_ACADEMIC_YEAR = now.getMonth() >= 5
  ? `${currentYear}-${String((currentYear + 1) % 100).padStart(2, '0')}`
  : `${currentYear - 1}-${String(currentYear % 100).padStart(2, '0')}`;

// 2 past years and 5 future years.
export const ACADEMIC_YEARS = Array.from({ length: 8 }, (_, i) => {
  const y = currentYear - 2 + i;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
});

export const STUDY_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'];

export const CALENDAR_YEARS = Array.from({ length: 6 }, (_, i) => currentYear - 2 + i);

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const COURSES = [
  'B.Tech',
  'B.Sc',
  'B.Com',
  'BA',
  'BBA',
  'BCA',
  'B.Arch',
  'B.Pharm',
  'M.Tech',
  'M.Sc',
  'M.Com',
  'MA',
  'MBA',
  'MCA',
  'Diploma',
];

export const DEPARTMENTS = [
  'Computer Science',
  'Electronics & Communication',
  'Electrical & Electronics',
  'Mechanical Engineering',
  'Civil Engineering',
  'Chemical Engineering',
  'Information Technology',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Commerce',
  'Management Studies',
  'English',
  'Architecture',
  'Pharmacy',
];

export const STATES = [
  'Kerala',
  'Tamil Nadu',
  'Karnataka',
  'Andhra Pradesh',
  'Telangana',
  'Maharashtra',
  'Delhi',
  'Gujarat',
  'Rajasthan',
  'Uttar Pradesh',
  'West Bengal',
  'Madhya Pradesh',
  'Punjab',
  'Haryana',
  'Odisha',
  'Bihar',
  'Goa',
  'Puducherry',
  'Assam',
  'Jharkhand',
  'Chhattisgarh',
  'Uttarakhand',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Other',
];

// Father, mother and guardian are for parent records.
export const PARENT_RELATIONS = ['father', 'mother', 'guardian'];
export const EMERGENCY_RELATIONS = ['father', 'mother', 'guardian', 'spouse', 'brother', 'sister', 'uncle', 'aunt', 'neighbour', 'friend', 'other'];
export const VISITOR_RELATIONS = ['father', 'mother', 'guardian', 'spouse', 'brother', 'sister', 'uncle', 'aunt', 'cousin', 'neighbour', 'friend', 'other'];
export const DISCIPLINARY_ACTIONS = ['warning', 'written_warning', 'fine', 'parent_notified', 'suspension', 'rustication', 'counselling', 'other'];

// Keep an old saved value selectable even if it is not in the standard list.
export const withCurrent = (options, value) =>
  value && !options.includes(value) ? [value, ...options] : options;
