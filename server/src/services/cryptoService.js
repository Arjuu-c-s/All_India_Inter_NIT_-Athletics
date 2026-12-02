const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../config');

// Ensure key is exactly 32 bytes for AES-256
function getKeyBuffer() {
  const key = config.encryptionKey;
  if (!key) {
    throw new Error('APP_ENCRYPTION_KEY environment variable is not defined.');
  }
  if (key.length === 64) {
    // Hex string of 32 bytes
    return Buffer.from(key, 'hex');
  }
  // Otherwise derive a 32-byte key using SHA-256
  return crypto.createHash('sha256').update(key).digest();
}

/**
 * Hash password with bcrypt for login verification
 */
async function hashPassword(plainPassword) {
  if (!plainPassword || typeof plainPassword !== 'string') {
    throw new Error('Valid password string required for hashing');
  }
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(plainPassword, salt);
}

/**
 * Verify password against bcrypt hash
 */
async function verifyPassword(plainPassword, hash) {
  if (!plainPassword || !hash) return false;
  return await bcrypt.compare(plainPassword, hash);
}

/**
 * Encrypt password using AES-256-GCM with server key stored outside database
 * Format: ivHex:authTagHex:encryptedHex
 */
function encryptPassword(plainPassword) {
  if (!plainPassword) return null;
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(12); // Standard 96-bit IV for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  
  cipher.setAAD(Buffer.from('nit-credentials-v1', 'utf8'));
  
  let encrypted = cipher.update(plainPassword, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypt password using AES-256-GCM
 */
function decryptPassword(encryptedPayload) {
  if (!encryptedPayload) return null;
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  
  const [ivHex, authTagHex, encryptedHex] = parts;
  const key = getKeyBuffer();
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from('nit-credentials-v1', 'utf8'));
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}

/**
 * Generate a cryptographically secure random password
 */
function generateSecurePassword(length = 12) {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  const bytes = crypto.randomBytes(length);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += charset[bytes[i] % charset.length];
  }
  return result;
}

module.exports = {
  hashPassword,
  verifyPassword,
  encryptPassword,
  decryptPassword,
  generateSecurePassword
};
