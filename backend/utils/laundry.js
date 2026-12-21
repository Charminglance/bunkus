const { LaundryRequest } = require('../models/Laundry');
const College = require('../models/College');

async function collegePeriod(collegeId, date) {
  const college = await College.findById(collegeId).select('settings.timezone').lean();
  let calendar;
  try {
    calendar = new Intl.DateTimeFormat('en', {
      timeZone: college?.settings?.timezone || 'Asia/Kolkata', year: 'numeric', month: '2-digit',
    });
  } catch {
    calendar = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' });
  }
  const parts = calendar.formatToParts(date);
  return parts.find(part => part.type === 'year').value + '-' + parts.find(part => part.type === 'month').value;
}

function readyLaundry(filter, at) {
  return {
    ...filter,
    status: 'returned',
    dispute_status: { $ne: 'open' },
    $or: [{ review_until: { $lte: at } }, { dispute_status: 'resolved' }],
  };
}

async function finalizeLaundry(filter, at = new Date()) {
  await LaundryRequest.updateMany(
    { ...readyLaundry(filter, at), finalized_at: null },
    { $set: { finalized_at: at } },
  );
}

module.exports = { collegePeriod, finalizeLaundry, readyLaundry };
