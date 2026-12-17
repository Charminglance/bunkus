// Normalize empty / unusable values from the host shell before dotenv runs,
// so backend/.env can fill them in (for example a shell that exports PORT=0).
for (const key of ['PORT', 'MONGO_URI', 'JWT_SECRET']) {
  if (process.env[key] === '') delete process.env[key];
}
if (process.env.PORT === '0') delete process.env.PORT;

// Always load backend/.env next to this file, even when PM2 runs with a
// different working directory (for example /var/www/hostelos).
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const connectDB = require('./config/db');
const app = require('./app');

// ── Startup configuration check ───────────────────────────────────────────────
const missing = ['MONGO_URI', 'JWT_SECRET'].filter(key => !process.env[key]);
if (missing.length) {
  console.error(`❌ Missing required environment variable(s): ${missing.join(', ')}`);
  console.error('   Copy backend/.env.example to backend/.env and fill in the values.');
  process.exit(1);
}
if (/^your_/i.test(process.env.JWT_SECRET) || process.env.JWT_SECRET === 'secret') {
  console.warn('⚠️ JWT_SECRET looks like a placeholder. Set a strong secret in production.');
}

const rawPort = process.env.PORT;
const portNum = Number(rawPort);
const PORT = rawPort !== undefined && Number.isFinite(portNum) && portNum > 0 ? portNum : 5000;
if (rawPort !== undefined && !(portNum > 0)) {
  console.warn(`⚠️ PORT="${rawPort}" is not a usable port. Using ${PORT} instead.`);
}

connectDB();
app.listen(PORT, () => console.log(`🚀 HostelOS running on port ${PORT}`));
