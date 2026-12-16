const nodemailer = require('nodemailer');
const { Parent } = require('../models/Student');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
});

exports.sendNotification = async ({ type, student, message }) => {
  try {
    if (!student) return;

    // Get parent emails
    const parents = await Parent.find({ student_id: student._id });
    const parentEmails = parents.filter(p => p.email).map(p => p.email);
    const studentEmail = student.user_id?.email;

    const subjects = {
      late_out: '⚠️ Late Gate Exit Alert',
      leave_update: '📋 Leave Request Update',
      fee_due: '💰 Fee Payment Reminder',
      fine_imposed: '🚨 Fine Imposed',
      complaint_resolved: '✅ Complaint Resolved',
    };

    const emailData = {
      from: `"Hostel Management" <${process.env.SMTP_USER}>`,
      subject: subjects[type] || 'Hostel Notification',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: #7c3aed; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
            <h2 style="margin: 0;">🏫 Hostel Management System</h2>
          </div>
          <div style="background: #f9fafb; padding: 20px; border-radius: 0 0 8px 8px; border: 1px solid #e5e7eb;">
            <p>Dear Parent/Guardian,</p>
            <p>${message}</p>
            <p style="color: #6b7280; font-size: 13px;">This is an automated notification from the Hostel Management System.</p>
          </div>
        </div>
      `
    };

    const recipients = [...parentEmails];
    if (type !== 'late_out' && studentEmail) recipients.push(studentEmail);

    if (recipients.length > 0) {
      await transporter.sendMail({ ...emailData, to: recipients.join(', ') });
    }
  } catch (err) {
    console.error('Notification error:', err.message);
  }
};
