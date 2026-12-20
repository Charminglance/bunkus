const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { canAccessCollegePortal } = require('../utils/collegePortal');

// Verify JWT token
exports.protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) return res.status(401).json({ success: false, message: 'Not authorized, no token' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user || req.user.is_active === false) {
      return res.status(401).json({ success: false, message: 'User not found or disabled' });
    }
    if ((decoded.session_version ?? 0) !== req.user.session_version) {
      return res.status(401).json({ success: false, message: 'Session expired' });
    }
    if (!await canAccessCollegePortal(req, req.user)) {
      return res.status(403).json({ success: false, message: 'This account cannot access this college portal' });
    }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }
};

// Role-based access control
exports.authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.user_type)) {
    return res.status(403).json({
      success: false,
      message: `Role '${req.user.user_type}' is not authorized for this action`
    });
  }
  next();
};

exports.collegeScope = req => req.college_id ? { college_id: req.college_id } : {};

// Ensure same college (multi-tenant isolation)
exports.tenantGuard = (req, res, next) => {
  // Super admin can access everything. A chosen college in the query or body
  // scopes super admin requests to that college.
  if (req.user.user_type === 'super_admin') {
    const chosen = req.query.college_id || req.body?.college_id;
    if (chosen) req.college_id = chosen;
    return next();
  }

  // Attach college_id from user to all queries
  if (!req.user.college_id) {
    return res.status(403).json({ success: false, message: 'No college assigned to this account' });
  }
  req.college_id = req.user.college_id;
  next();
};
