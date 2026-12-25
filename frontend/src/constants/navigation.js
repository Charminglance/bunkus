export const ALL_ROLES = [
  'super_admin',
  'college_admin',
  'warden',
  'mess_admin',
  'security_guard',
  'staff',
  'student',
];

export const ROUTE_ROLES = {
  '/dashboard':     ALL_ROLES,
  '/announcements': ALL_ROLES,
  '/profile':       ALL_ROLES,
  '/colleges':      ['super_admin'],
  '/students':      ['super_admin', 'college_admin', 'warden'],
  '/rooms':         ['super_admin', 'college_admin', 'warden'],
  '/room-requests': ['super_admin', 'college_admin', 'warden'],
  '/rooms/apply':   ['student'],
  '/rooms/change':  ['student'],
  '/laundry':       ['super_admin', 'college_admin', 'warden', 'staff', 'student'],
  '/attendance':    ['super_admin', 'college_admin', 'warden', 'student', 'security_guard'],
  '/leave':         ['super_admin', 'college_admin', 'warden', 'security_guard'],
  '/my-leave':      ['student'],
  '/outings':       ['super_admin', 'college_admin', 'warden', 'security_guard', 'staff'],
  '/my-outings':    ['student'],
  '/mess':          ['super_admin', 'college_admin', 'warden', 'mess_admin', 'student'],
  '/mess/admin':    ['super_admin', 'college_admin', 'warden', 'mess_admin'],
  '/fees':          ['super_admin', 'college_admin', 'warden', 'student'],
  '/monthly-bill':  ['super_admin', 'college_admin', 'warden'],
  '/complaints':    ['super_admin', 'college_admin', 'warden', 'student', 'mess_admin', 'staff'],
  '/visitors':      ['super_admin', 'college_admin', 'warden', 'security_guard'],
  '/qr-scanner':    ['super_admin', 'college_admin', 'warden', 'security_guard', 'student'],
  '/feedback':      ['super_admin', 'college_admin', 'warden', 'student'],
  '/reports':       ['super_admin', 'college_admin', 'warden'],
  '/ai-flags':      ['super_admin', 'college_admin', 'warden'],
  '/staff':         ['staff'],
};

export const PAGE_LABELS = {
  '/profile': 'My profile',
  '/rooms/apply': 'Room application',
  '/rooms/change': 'Room change',
};
