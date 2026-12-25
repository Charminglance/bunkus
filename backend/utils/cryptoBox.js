const crypto = require('crypto');

const ALGO = 'aes-256-gcm';

function deriveKey() {
  const source = process.env.ENCRYPTION_KEY;
  if (!source) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ENCRYPTION_KEY must be set in production to protect payment secrets.');
    }
    const fallback = process.env.JWT_SECRET;
    if (!fallback) {
      throw new Error('Set ENCRYPTION_KEY (or JWT_SECRET for local dev/test) to encrypt payment secrets.');
    }
    return crypto.createHash('sha256').update(`bunkus-dev:${fallback}`).digest();
  }
  return crypto.createHash('sha256').update(source).digest();
}

function encryptSecret(plaintext) {
  if (typeof plaintext !== 'string' || !plaintext) return null;
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(payload) {
  if (typeof payload !== 'string' || !payload) return null;
  const parts = payload.split(':');
  if (parts.length !== 3) throw new Error('Stored secret format is invalid.');
  const [ivHex, tagHex, dataHex] = parts;
  const key = deriveKey();
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

module.exports = { encryptSecret, decryptSecret };
