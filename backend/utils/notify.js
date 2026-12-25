const { Notification } = require('../models/Extras');
const College = require('../models/College');
const { baseDomain, isCollegeSubdomain } = require('./collegePortal');
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function resolvePortalOrigin(collegeId) {
  if (collegeId) {
    try {
      const college = await College.findById(collegeId).select('subdomain').lean();
      if (college?.subdomain && isCollegeSubdomain(college.subdomain)) {
        const domain = baseDomain();
        const protocol = domain === 'localhost' ? 'http' : 'https';
        return `${protocol}://${college.subdomain}.${domain}`;
      }
    } catch (err) {
      console.error('notify() portal lookup error:', err.message);
    }
  }
  return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
}

/**
 * Create an in-app notification (always) + optional email.
 * @param {Object} opts
 * @param {ObjectId}  opts.to_user  - recipient user._id
 * @param {ObjectId}  [opts.from_user]
 * @param {ObjectId}  [opts.college_id]
 * @param {string}    opts.type
 * @param {string}    opts.title
 * @param {string}    opts.body
 * @param {string}    [opts.link]     - frontend route
 * @param {Object}    [opts.meta]
 * @param {string}    [opts.email]    - if set, also send email to this address
 */
const notify = async (opts) => {
  try {
    // Always create in-app notification
    await Notification.create({
      college_id: opts.college_id,
      to_user: opts.to_user,
      from_user: opts.from_user,
      type: opts.type,
      title: opts.title,
      body: opts.body,
      link: opts.link,
      meta: opts.meta,
    });

    // Optional email
    if (opts.email && process.env.SMTP_USER) {
      const safeTitle = escapeHtml(opts.title);
      const safeBody = escapeHtml(opts.body);
      const safeLink = opts.link && String(opts.link).startsWith('/')
        ? `${await resolvePortalOrigin(opts.college_id)}${opts.link}`
        : null;

      await transporter.sendMail({
        from: `"Bunkus" <${process.env.SMTP_USER}>`,
        to: opts.email,
        subject: String(opts.title ?? 'Bunkus notification'),
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#142038">
            <div style="background:#192545;padding:18px 24px;border-radius:12px 12px 0 0">
              <h2 style="color:#fff;margin:0;font-size:18px;font-weight:700">Bunkus</h2>
            </div>
            <div style="background:#ffffff;padding:24px;border-radius:0 0 12px 12px;border:1px solid #dce3ee;border-top:0">
              <p style="font-weight:600;color:#142038;font-size:15px;margin:0 0 8px">${safeTitle}</p>
              <p style="color:#475569;font-size:14px;line-height:1.6;margin:0">${safeBody}</p>
              ${safeLink ? `<a href="${escapeHtml(safeLink)}" style="display:inline-block;margin-top:18px;background:#151515;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600">View details</a>` : ''}
              <p style="color:#64748b;font-size:12px;margin-top:24px">This is an automated notification from Bunkus.</p>
            </div>
          </div>`,
      }).catch((err) => {
        console.error('notify() email error:', err.message);
      });
    }
  } catch (err) {
    console.error('notify() error:', err.message);
  }
};

/**
 * Notify multiple users at once.
 */
const notifyMany = async (userIds, opts) => {
  await Promise.all(userIds.map(uid => notify({ ...opts, to_user: uid })));
};

module.exports = { notify, notifyMany, escapeHtml, resolvePortalOrigin };
