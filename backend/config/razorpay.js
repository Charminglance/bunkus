const crypto = require('crypto');
const Razorpay = require('razorpay');
const College = require('../models/College');
const { decryptSecret } = require('../utils/cryptoBox');

// Global platform-level client (reserved for Bunkus SaaS billing if configured).
let _instance = null;
const getRazorpay = () => {
  if (!_instance) {
    _instance = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
      key_secret: process.env.RAZORPAY_KEY_SECRET || 'placeholder_secret',
    });
  }
  return _instance;
};

async function getCollegePaymentSecrets(collegeId) {
  const college = await College.findById(collegeId)
    .select('payments.razorpay_enabled payments.razorpay_key_id payments.razorpay_key_secret_enc payments.razorpay_webhook_secret_enc')
    .lean();
  const payments = college?.payments;
  if (!college || !payments?.razorpay_enabled || !payments.razorpay_key_id || !payments.razorpay_key_secret_enc) {
    throw Object.assign(new Error('Online payments are not configured for this college yet.'), { status: 400 });
  }
  return {
    key_id: payments.razorpay_key_id,
    key_secret: decryptSecret(payments.razorpay_key_secret_enc),
    webhook_secret: payments.razorpay_webhook_secret_enc
      ? decryptSecret(payments.razorpay_webhook_secret_enc)
      : null,
  };
}

async function getRazorpayForCollege(collegeId) {
  const creds = await getCollegePaymentSecrets(collegeId);
  return {
    ...creds,
    instance: new Razorpay({ key_id: creds.key_id, key_secret: creds.key_secret }),
  };
}

function verifySignature(payload, signature, secret) {
  if (!payload || typeof signature !== 'string' || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const proxy = new Proxy({}, {
  get(_, prop) {
    if (prop === 'getRazorpayForCollege') return getRazorpayForCollege;
    if (prop === 'getCollegePaymentSecrets') return getCollegePaymentSecrets;
    if (prop === 'verifySignature') return verifySignature;
    return getRazorpay()[prop];
  },
});

module.exports = proxy;
