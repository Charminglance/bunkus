import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({ baseURL: '/api', timeout: 30000 });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // Super admin college filter. The backend accepts this only from super_admin.
  const collegeId = localStorage.getItem('superAdminCollegeId');
  if (collegeId && !config.params?.college_id) {
    config.params = { ...config.params, college_id: collegeId };
  }
  return config;
});

api.interceptors.response.use(res => res, err => {
  if (err.response?.status === 401 && err.config?.url !== '/auth/login') {
    const hadSession = localStorage.getItem('token') || localStorage.getItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('superAdminCollegeId');
    if (hadSession && window.location.pathname !== '/login') window.location.assign('/login');
  }
  return Promise.reject(err);
});

export default api;

export const authAPI = {
  login: (d) => api.post('/auth/login', d),
  me: () => api.get('/auth/me'),
  portal: () => api.get('/portal'),
  changePassword: (d) => api.put('/auth/change-password', d),
  updateProfile: (d) => api.put('/auth/profile', d),
};
export const dashboardAPI = { get: () => api.get('/dashboard') };
export const collegeAPI = {
  list: () => api.get('/colleges'),
  create: (d) => api.post('/colleges', d),
  get: (id) => api.get(`/colleges/${id}`),
  update: (id, d) => api.put(`/colleges/${id}`, d),
  listUsers: (id) => api.get(`/colleges/${id}/users`),
  createUser: (id, d) => api.post(`/colleges/${id}/users`, d),
  getPayments: (id) => api.get(`/colleges/${id}/payments`),
  updatePayments: (id, d) => api.put(`/colleges/${id}/payments`, d),
};
export const hostelAPI = {
  list: (p) => api.get('/hostels', { params: p }),
  create: (d) => api.post('/hostels', d),
  get: (id) => api.get(`/hostels/${id}`),
  update: (id, d) => api.put(`/hostels/${id}`, d),
  getBlocks: (hid) => api.get(`/hostels/${hid}/blocks`),
  createBlock: (hid, d) => api.post(`/hostels/${hid}/blocks`, d),
  getFloors: (bid) => api.get(`/hostels/blocks/${bid}/floors`),
  createFloor: (bid, d) => api.post(`/hostels/blocks/${bid}/floors`, d),
  getRoomTypes: (p) => api.get('/hostels/room-types/all', { params: p }),
  createRoomType: (d) => api.post('/hostels/room-types/all', d),
};
export const roomAPI = {
  list: (p) => api.get('/rooms', { params: p }),
  get: (id) => api.get(`/rooms/${id}`),
  create: (d) => api.post('/rooms', d),
  update: (id, d) => api.put(`/rooms/${id}`, d),
  delete: (id) => api.delete(`/rooms/${id}`),
  beds: (id) => api.get(`/rooms/${id}/beds`),
};
export const studentAPI = {
  list: (p) => api.get('/students', { params: p }),
  get: (id) => api.get(`/students/${id}`),
  create: (d) => api.post('/students', d),
  update: (id, d) => api.put(`/students/${id}`, d),
  allocate: (id, d) => api.post(`/students/${id}/allocate`, d),
  checkout: (id, d) => api.put(`/students/${id}/checkout`, d),
  qr: (id) => api.get(`/students/${id}/qr`),
  uploadDoc: (id, fd) => api.post(`/students/${id}/documents`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }),
  addParent: (id, d) => api.post(`/students/${id}/parents`, d),
  updateMedical: (id, d) => api.put(`/students/${id}/medical`, d),
  addDisciplinary: (id, d) => api.post(`/students/${id}/disciplinary`, d),
  bulkImport: (fd) => api.post('/students/bulk-import', fd, { headers: { 'Content-Type': 'multipart/form-data' } }),
  me: () => api.get('/students/me/profile'),
  updateMe: (d) => api.put('/students/me/profile', d),
  addMyParent: (d) => api.post('/students/me/parents', d),
  addMyEmergency: (d) => api.post('/students/me/emergency-contacts', d),
  uploadMyDoc: (fd) => api.post('/students/me/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } }),
  downloadDoc: (docId) => api.get(`/students/documents/${docId}/download`, { responseType: 'blob' }),
  roomRequests: (p) => api.get('/students/room-requests/all', { params: p }),
  createRoomRequest: (d) => api.post('/students/room-requests', d),
  reviewRoomRequest: (id, d) => api.put(`/students/room-requests/${id}`, d),
};
export const attendanceAPI = {
  generateQR:   (d) => api.post('/attendance/generate-qr', d),
  scanQR:       (d) => api.post('/attendance/scan-qr', d),
  scanLeavePass:(d) => api.post('/attendance/scan-leave-pass', d),
  log:          (d) => api.post('/attendance/log', d),
  getLogs:      (p) => api.get('/attendance/logs', { params: p }),
  daily:        (p) => api.get('/attendance/daily', { params: p }),
  markDaily:    (d) => api.post('/attendance/daily', d),
  summary:      (id,p) => api.get(`/attendance/summary/${id}`, { params: p }),
  liveCount:    (p) => api.get('/attendance/live-count', { params: p }),
};
export const leaveAPI = {
  list: (p) => api.get('/leave', { params: p }),
  apply: (d) => api.post('/leave', d),
  review: (id, d) => api.put(`/leave/${id}/review`, d),
  return: (id, d) => api.put(`/leave/${id}/return`, d),
};
export const messAPI = {
  menu: (p) => api.get('/mess/menu', { params: p }),
  saveMenu: (d) => api.post('/mess/menu', d),
  bulkMenu: (d) => api.post('/mess/menu/bulk', d),
  getOptOuts: (p) => api.get('/mess/opt-out', { params: p }),
  optOut: (d) => api.post('/mess/opt-out', d),
  cancelOptOut: (id) => api.delete(`/mess/opt-out/${id}`),
  count: (p) => api.get('/mess/count', { params: p }),
  noShows: (p) => api.get('/mess/no-shows', { params: p }),
  generateQR: (d) => api.post('/mess/generate-qr', d),
  scanQR: (d) => api.post('/mess/scan-qr', d),
  markAttendance: (d) => api.post('/mess/attendance', d),
  stats: (p) => api.get('/mess/attendance/stats', { params: p }),
  trend: () => api.get('/mess/opt-out-trend'),
};
export const feesAPI = {
  ledgers: (p) => api.get('/fees/ledgers', { params: p }),
  createLedger: (d) => api.post('/fees/ledgers', d),
  invoices: (p) => api.get('/fees/invoices', { params: p }),
  createInvoice: (d) => api.post('/fees/invoices', d),
  bulkInvoice: (d) => api.post('/fees/invoices/bulk', d),
  createOrder: (id) => api.post(`/fees/invoices/${id}/create-order`),
  verifyPayment: (id, d) => api.post(`/fees/invoices/${id}/verify-payment`, d),
  addTransaction: (d) => api.post('/fees/transactions', d),
  fines: (p) => api.get('/fees/fines', { params: p }),
  createFine: (d) => api.post('/fees/fines', d),
  payFine: (id) => api.put(`/fees/fines/${id}/pay`),
  summary: () => api.get('/fees/summary'),
};
export const complaintAPI = {
  list: (p) => api.get('/complaints', { params: p }),
  create: (fd) => api.post('/complaints', fd, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id, d) => api.put(`/complaints/${id}`, d),
  rate: (id, d) => api.put(`/complaints/${id}/rate`, d),
  stats: () => api.get('/complaints/stats/summary'),
};
export const visitorAPI = {
  list: (p) => api.get('/visitors', { params: p }),
  create: (d) => api.post('/visitors', d),
  checkout: (id) => api.put(`/visitors/${id}/checkout`),
};
export const reportAPI = {
  roomOccupancy: (p) => api.get('/reports/room-occupancy', { params: p }),
  feeCollection: (p) => api.get('/reports/fee-collection', { params: p }),
  attendance: (p) => api.get('/reports/attendance', { params: p }),
  leaves: (p) => api.get('/reports/leaves', { params: p }),
  complaints: () => api.get('/reports/complaints'),
  studentsByDept: () => api.get('/reports/students-by-dept'),
};

export const aiFlagAPI = {
  list: (p) => api.get('/aiflags', { params: p }),
  update: (id, d) => api.put(`/aiflags/${id}`, d),
  analyze: () => api.post('/aiflags/analyze'),
};

export const notificationAPI = {
  list:      (p) => api.get('/notifications', { params: p }),
  count:     () => api.get('/notifications/unread-count'),
  markRead:  (id) => api.put(`/notifications/${id}/read`),
  markAll:   () => api.put('/notifications/read-all'),
  delete:    (id) => api.delete(`/notifications/${id}`),
};

export const outingAPI = {
  list:        (p) => api.get('/outings', { params: p }),
  create:      (d) => api.post('/outings', d),
  review:      (id, d) => api.put(`/outings/${id}/review`, d),
  gateOut:     (id) => api.put(`/outings/${id}/gate-out`),
  staffArrive: (id, d) => api.put(`/outings/${id}/staff-arrive`, d),
  staffDepart: (id, d) => api.put(`/outings/${id}/staff-depart`, d),
  return:      (id) => api.put(`/outings/${id}/return`),
  staffList:   () => api.get('/outings/staff/list'),
  createStaff: (d) => api.post('/outings/staff/create', d),
};

// Export helpers - trigger file download
function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const downloadFile = async (url, filename) => {
  try {
    const [path, query] = url.replace(/^\/api(?=\/)/, '').split('?', 2);
    const params = Object.fromEntries(new URLSearchParams(query));
    const { data } = await api.get(path, { params, responseType: 'blob' });
    if (!data.size || data.type.includes('json') || data.type.includes('html')) {
      throw new Error('The server did not return a spreadsheet.');
    }
    downloadBlob(data, filename);
  } catch {
    toast.error('Download failed. Try again.');
  }
};

// Additional attendance API methods
export const attendanceExtraAPI = {
  sheet:    (p) => api.get('/attendance/sheet', { params: p }),
  export:   (p, filename) => downloadFile(`/api/attendance/export?${new URLSearchParams(p)}`, filename || 'attendance.xlsx'),
};

// Additional student API methods
export const studentExtraAPI = {
  exportStudents: (p)  => downloadFile(`/api/students/export?${new URLSearchParams(p)}`, 'students.xlsx'),
  getTemplate:    ()   => downloadFile('/api/students/import-template', 'students_import_template.xlsx'),
  resetPassword:  (id) => api.post(`/students/${id}/reset-password`),
};

// Additional API methods to fill gaps
export const feesExtraAPI = {
  exportInvoices: (p) => downloadFile(`/api/fees/invoices/export?${new URLSearchParams(p||{})}`, 'invoices.xlsx'),
  bulkInvoice:    (d) => api.post('/fees/invoices/bulk', d),
  createLedger:   (d) => api.post('/fees/ledgers', d),
  addTransaction: (d) => api.post('/fees/transactions', d),
};

export const visitorsExtraAPI = {
  export: (p) => downloadFile(`/api/visitors/export?${new URLSearchParams(p||{})}`, 'visitors.xlsx'),
};

export const outingsExtraAPI = {
  export: (p) => downloadFile(`/api/outings/export?${new URLSearchParams(p||{})}`, 'outings.xlsx'),
};

export const studentDetailAPI = {
  addEmergencyContact:    (id, d)  => api.post(`/students/${id}/emergency-contacts`, d),
  deleteEmergencyContact: (id, cid) => api.delete(`/students/${id}/emergency-contacts/${cid}`),
  addParent:     (id, d) => api.post(`/students/${id}/parents`, d),
  updateMedical: (id, d) => api.put(`/students/${id}/medical`, d),
  addDisciplinary:(id, d) => api.post(`/students/${id}/disciplinary`, d),
  uploadDoc:     (id, fd) => api.post(`/students/${id}/documents`, fd, { headers:{ 'Content-Type':'multipart/form-data' } }),
};

export const leaveExtraAPI = {
  depart: (id) => api.put(`/leave/${id}/depart`),
};

export const collegeUsersAPI = {
  listUsers:  (id)    => api.get(`/colleges/${id}/users`),
  createUser: (id, d) => api.post(`/colleges/${id}/users`, d),
};

export const campusAPI = {
  list:   (p) => api.get('/campuses', { params: p }),
  create: (d) => api.post('/campuses', d),
  update: (id, d) => api.put(`/campuses/${id}`, d),
};

export const monthlyBillAPI = {
  getTemplate:     ()    => api.get('/monthly-bill/template'),
  updateTemplate:  (d)   => api.put('/monthly-bill/template', d),
  generate:        (d)   => api.post('/monthly-bill/generate', d),
  uploadExcel:     (fd)  => api.post('/monthly-bill/upload-excel', fd, { headers:{ 'Content-Type':'multipart/form-data' } }),
  report:          (p)   => api.get('/monthly-bill/report', { params: p }),
  export:          (p)   => downloadFile(`/api/monthly-bill/export?${new URLSearchParams(p)}`, `hostel_bill_${p.month}_${p.year}.xlsx`),
  getUploadTemplate: ()  => downloadFile('/api/monthly-bill/upload-template', 'monthly_bill_upload_template.xlsx'),
  markPaid:        (id)  => api.put(`/monthly-bill/${id}/pay`),
};

export const messTomorrowAPI = {
  get: (p) => api.get('/mess/tomorrow', { params: p }),
};

export const announcementAPI = {
  list:   (p)    => api.get('/announcements', { params: p }),
  create: (d)    => api.post('/announcements', d),
  update: (id,d) => api.put(`/announcements/${id}`, d),
  delete: (id)   => api.delete(`/announcements/${id}`),
};

export const roomRequestAPI = {
  submitChange:   (d)    => api.post('/room-requests/change-request', d),
  listChanges:    (p)    => api.get('/room-requests/change-requests', { params: p }),
  reviewChange:   (id,d) => api.put(`/room-requests/change-requests/${id}`, d),
  submitApp:      (d)    => api.post('/room-requests/applications', d),
  listApps:       (p)    => api.get('/room-requests/applications', { params: p }),
  reviewApp:      (id,d) => api.put(`/room-requests/applications/${id}`, d),
  vacateApp:      (id)   => api.post(`/room-requests/applications/${id}/vacate`),
  smartAllocate:  (d)    => api.post('/room-requests/smart-allocate', d),
};


export const feedbackAPI = {
  submit: (d)  => api.post('/feedback', d),
  my:     ()   => api.get('/feedback/my'),
  all:    (p)  => api.get('/feedback', { params: p }),
};

export const receiptAPI = {
  // The receipt route needs the auth token, so fetch it as a blob and open that.
  openReceipt: async (invoiceId) => {
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/receipts/receipt/${invoiceId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Failed to load receipt');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  },
};

export const laundryAPI = {
  list: () => api.get('/laundry'),
  request: (data) => api.post('/laundry', data),
  change: (id, action, data) => api.put(`/laundry/${id}/${action}`, data),
  assignments: () => api.get('/laundry/assignments'),
  assign: (id, hostel_id) => api.put(`/laundry/assignments/${id}`, { hostel_id }),
  payouts: (period) => api.get('/laundry/payouts', { params: { period } }),
  recordPayout: (data) => api.post('/laundry/payouts', data),
  exportPayout: async (period) => {
    const { data } = await api.get('/laundry/payouts/export', { params: { period }, responseType: 'blob' });
    downloadBlob(data, `laundry-payouts-${period}.xlsx`);
  },
};
