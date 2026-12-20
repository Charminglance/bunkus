const College = require('../models/College');

const slugPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const reserved = new Set([
  'admin', 'api', 'app', 'assets', 'auth', 'blog', 'cdn', 'dev', 'docs', 'ftp', 'help',
  'localhost', 'mail', 'mx', 'ns', 'preview', 'smtp', 'staging', 'static', 'status',
  'support', 'test', 'www', 'www2',
]);

function normalizeSubdomain(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isCollegeSubdomain(value) {
  return slugPattern.test(value) && !reserved.has(value) && !value.startsWith('xn--');
}

function baseDomain() {
  return process.env.BUNKUS_BASE_DOMAIN?.trim().toLowerCase() || 'bunkus.app';
}

async function resolveCollegePortal(req, res, next) {
  const domain = baseDomain();
  const hostname = req.get('host')?.toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '') || '';
  const suffix = '.' + domain;
  if (hostname === 'www' + suffix || !hostname.endsWith(suffix)) return next();

  const subdomain = hostname.slice(0, -suffix.length);
  res.set('Cache-Control', 'no-store');
  try {
    if (isCollegeSubdomain(subdomain)) {
      req.portalCollege = await College.findOne({ subdomain, is_active: { $ne: false } }).select('name subdomain').lean();
      if (req.portalCollege) return next();
    }

    return res.status(404).json({
      success: false,
      code: 'COLLEGE_PORTAL_NOT_FOUND',
      message: 'This college portal is unavailable.',
    });
  } catch (error) {
    return next(error);
  }
}

async function canAccessCollegePortal(req, user) {
  if (user.user_type === 'super_admin') return !req.portalCollege;
  if (req.portalCollege) return String(user.college_id) === String(req.portalCollege._id);
  if (!user.college_id) return true;
  return Boolean(await College.exists({ _id: user.college_id, is_active: { $ne: false } }));
}

module.exports = { baseDomain, canAccessCollegePortal, isCollegeSubdomain, normalizeSubdomain, resolveCollegePortal };
