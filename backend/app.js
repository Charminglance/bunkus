const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const { resolveCollegePortal } = require('./utils/collegePortal');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
const corsOrigin = process.env.FRONTEND_URL || (process.env.NODE_ENV === 'production' ? false : true);
if (!process.env.FRONTEND_URL && process.env.NODE_ENV === 'production') {
  console.warn('[config] FRONTEND_URL is not set; cross-origin credentialed requests are disabled.');
}
app.use(cors({ origin: corsOrigin, credentials: true }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => {
    if (req.originalUrl?.startsWith('/api/fees/webhooks/razorpay')) req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, max: 1000 }));
// Complaint images are public. Student documents are private and use authenticated API routes.
app.use('/uploads/complaints', express.static(path.join(__dirname, 'uploads', 'complaints')));
app.use('/uploads', (req, res) => res.status(404).json({ success: false, message: 'Route not found' }));

// Keep tenant routing on the request's Host, including through the reverse proxy.
app.use('/api', resolveCollegePortal);
app.get('/api/portal', (req, res) => {
  const college = req.portalCollege;
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: college ? { name: college.name, subdomain: college.subdomain } : null });
});

// Core routes
app.use('/api/auth',           require('./routes/auth'));
app.use('/api/colleges',       require('./routes/colleges'));
app.use('/api/campuses',       require('./routes/campuses'));
app.use('/api/hostels',        require('./routes/hostels'));
app.use('/api/rooms',          require('./routes/rooms'));
app.use('/api/students',       require('./routes/students'));
app.use('/api/attendance',     require('./routes/attendance'));
app.use('/api/leave',          require('./routes/leave'));
app.use('/api/outings',        require('./routes/outings'));
app.use('/api/mess',           require('./routes/mess'));
app.use('/api/fees',           require('./routes/fees'));
app.use('/api/complaints',     require('./routes/complaints'));
app.use('/api/visitors',       require('./routes/visitors'));
app.use('/api/reports',        require('./routes/reports'));
app.use('/api/aiflags',        require('./routes/aiflags'));
app.use('/api/dashboard',      require('./routes/dashboard'));
app.use('/api/notifications',  require('./routes/notifications'));
app.use('/api/monthly-bill',   require('./routes/monthly-bill'));
app.use('/api/laundry',        require('./routes/laundry'));

// New feature routes
app.use('/api/announcements',  require('./routes/announcements'));
app.use('/api/room-requests',  require('./routes/room-requests'));
app.use('/api/feedback',       require('./routes/feedback'));
app.use('/api/receipts',       require('./routes/receipts'));

const DB_STATES = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

app.get('/api/health', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const ok = dbState === 1;
  res.status(ok ? 200 : 503).json({
    status: ok ? 'OK' : 'DEGRADED',
    db: DB_STATES[dbState] || 'unknown',
    uptime: Math.round(process.uptime()),
    timestamp: new Date(),
  });
});

app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
app.use((err, req, res, next) => {
  console.error(`[error] ${req.method} ${req.originalUrl}:`, err.stack || err.message);
  res.status(err.status || 500).json({ success: false, message: err.message || 'Internal Server Error' });
});

module.exports = app;
