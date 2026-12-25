const pending = new Map();

// Bunkus currently runs one API process. The lock keeps related writes in order
// within that process. Database uniqueness and conditional writes protect claims.
async function serialize(key, action) {
  const previous = pending.get(key);
  let release;
  const current = new Promise(resolve => { release = resolve; });
  pending.set(key, current);
  try {
    await previous;
    return await action();
  } finally {
    release();
    if (pending.get(key) === current) pending.delete(key);
  }
}

module.exports = { serialize };
