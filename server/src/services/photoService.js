const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const config = require('../config');

const MAX_PHOTO_SIZE = 2 * 1024 * 1024; // 2 MB

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_SIZE },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExts = ['.jpg', '.jpeg', '.png'];
    const allowedMimes = ['image/jpeg', 'image/png'];
    if (allowedExts.includes(ext) && allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, or PNG passport-size photos are allowed.'));
    }
  }
});

/**
 * Middleware allowing optional or required multipart photo field named 'photo'
 */
function optionalPhotoUpload(req, res, next) {
  if (req.is('multipart/form-data')) {
    return photoUpload.single('photo')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ success: false, error: 'Photo size exceeds the 2 MB maximum limit.' });
        }
        return res.status(400).json({ success: false, error: err.message });
      }
      next();
    });
  }
  next();
}

/**
 * Middleware strictly parsing multipart upload for photo field
 */
function singlePhotoMiddleware(req, res, next) {
  photoUpload.single('photo')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, error: 'Photo size exceeds the 2 MB maximum limit.' });
      }
      return res.status(400).json({ success: false, error: err.message });
    }
    next();
  });
}

/**
 * Validate image magic bytes (JPG / PNG)
 */
function validatePhotoMagicBytes(buffer) {
  if (!buffer || buffer.length < 8) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return '.png';
  }
  return null;
}

/**
 * Write validated photo buffer to config.photosDir with a safe filename prefix
 */
function saveValidatedPhoto(prefix, id, buffer, ext) {
  if (!fs.existsSync(config.photosDir)) {
    fs.mkdirSync(config.photosDir, { recursive: true });
  }
  const filename = `${prefix}_${id}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = path.join(config.photosDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return filename;
}

/**
 * Remove stored photo safely using basename guard
 */
function deletePhotoFile(photoFilename) {
  if (!photoFilename) return;
  const safeName = path.basename(photoFilename);
  const fullPath = path.join(config.photosDir, safeName);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch (e) {
      // ignore cleanup failures
    }
  }
}

/**
 * Securely stream a stored photo in response (after caller has verified access)
 */
function sendSecurePhoto(res, photoFilename, notFoundMsg = 'Photo file missing.') {
  if (!photoFilename) {
    return res.status(404).json({ success: false, error: notFoundMsg });
  }
  const safeName = path.basename(photoFilename);
  const fullPath = path.join(config.photosDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ success: false, error: notFoundMsg });
  }
  const ext = path.extname(safeName).toLowerCase();
  res.setHeader('Content-Type', ext === '.png' ? 'image/png' : 'image/jpeg');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-cache');
  return res.sendFile(fullPath);
}

module.exports = {
  MAX_PHOTO_SIZE,
  optionalPhotoUpload,
  singlePhotoMiddleware,
  validatePhotoMagicBytes,
  saveValidatedPhoto,
  deletePhotoFile,
  sendSecurePhoto
};
