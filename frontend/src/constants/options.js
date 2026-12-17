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

// Keep an old saved value selectable even if it is not in the standard list.
export const withCurrent = (options, value) =>
  value && !options.includes(value) ? [value, ...options] : options;
