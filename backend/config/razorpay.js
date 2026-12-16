// Lazy-initialized Razorpay instance
// Won't crash on startup even with placeholder keys
let _instance = null;

const getRazorpay = () => {
  if (!_instance) {
    const Razorpay = require('razorpay');
    _instance = new Razorpay({
      key_id:     process.env.RAZORPAY_KEY_ID     || 'rzp_test_placeholder',
      key_secret: process.env.RAZORPAY_KEY_SECRET  || 'placeholder_secret',
    });
  }
  return _instance;
};

// Proxy so existing code `razorpay.orders.create(...)` still works
module.exports = new Proxy({}, {
  get(_, prop) {
    return getRazorpay()[prop];
  }
});
