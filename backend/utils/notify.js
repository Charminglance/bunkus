const { Notification } = require('../models/Extras');
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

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
      await transporter.sendMail({
        from: `"HostelOS" <${process.env.SMTP_USER}>`,
        to: opts.email,
        subject: opts.title,
        html: `
          <div style="font-family:Outfit,Arial,sans-serif;max-width:560px;margin:0 auto">
            <div style="background:linear-gradient(135deg,#7c3aed,#e11d48);padding:20px 24px;border-radius:12px 12px 0 0">
              <h2 style="color:#fff;margin:0;font-size:18px">🏫 HostelOS</h2>
            </div>
            <div style="background:#fafafa;padding:24px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb">
              <p style="font-weight:600;color:#1f2937;font-size:15px">${opts.title}</p>
              <p style="color:#6b7280;font-size:14px;line-height:1.6">${opts.body}</p>
              ${opts.link ? `<a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}${opts.link}" style="display:inline-block;margin-top:16px;background:#7c3aed;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-size:13px">View Details →</a>` : ''}
              <p style="color:#9ca3af;font-size:12px;margin-top:24px">This is an automated notification from HostelOS.</p>
            </div>
          </div>`,
      }).catch(() => {}); // email failure should not break the flow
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

module.exports = { notify, notifyMany };
