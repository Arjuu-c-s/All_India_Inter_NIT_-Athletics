const express = require('express');
const router = express.Router();
const config = require('../config');
const { dbAsync } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const { checkRegistrationWindow } = require('../services/validationService');
const { recordAudit } = require('../services/auditService');
const { generateOfficialIdCardsPdf } = require('../services/pdfService');
const {
  optionalPhotoUpload,
  validatePhotoMagicBytes,
  saveValidatedPhoto,
  deletePhotoFile,
  sendSecurePhoto
} = require('../services/photoService');

const VALID_SPORTS = ['athletics', 'yoga'];
const VALID_ROLES = ['manager', 'staff'];

function normalizePhone(raw) {
  return String(raw || '').trim();
}

function isValidPhone(phone) {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

async function isSportLockedForMember(nitId, sport) {
  const windowCheck = await checkRegistrationWindow(false);
  if (!windowCheck.isOpen) {
    return { locked: true, reason: windowCheck.reason };
  }
  const table = sport === 'yoga' ? 'yoga_submissions' : 'nit_submissions';
  const sub = await dbAsync.get(`SELECT status FROM ${table} WHERE nit_id = ?`, [nitId]);
  if (sub && sub.status === 'submitted') {
    return {
      locked: true,
      reason: `Your institute's ${sport === 'yoga' ? 'Yoga' : 'Athletics'} registration is already submitted and locked.`
    };
  }
  return { locked: false };
}

/**
 * GET /api/officials
 * List Managers & Staff filtered by sport ('athletics' or 'yoga') and optional nitId
 */
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const sport = req.query.sport;
    const roleFilter = req.query.role;
    const targetNitId = isAdminOrSub ? (req.query.nitId ? parseInt(req.query.nitId, 10) : null) : req.user.nitId;

    let sql = `
      SELECT o.*, n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code
      FROM sport_officials o
      JOIN nits n ON o.nit_id = n.id
      WHERE 1=1
    `;
    const params = [];

    if (targetNitId) {
      sql += ' AND o.nit_id = ?';
      params.push(targetNitId);
    }
    if (sport && VALID_SPORTS.includes(sport)) {
      sql += ' AND o.sport = ?';
      params.push(sport);
    }
    if (roleFilter && VALID_ROLES.includes(roleFilter)) {
      sql += ' AND o.role = ?';
      params.push(roleFilter);
    }

    sql += " ORDER BY n.short_name ASC, o.sport ASC, CASE WHEN o.role = 'manager' THEN 0 ELSE 1 END, o.name ASC";

    const rows = await dbAsync.all(sql, params);
    const officials = rows.map((o) => ({
      ...o,
      hasPhoto: Boolean(o.photo_filename)
    }));

    res.json({ success: true, count: officials.length, officials });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/officials/:id/photo
 * Serve official's passport photo securely
 */
router.get('/:id/photo', authenticateToken, async (req, res, next) => {
  try {
    const officialId = parseInt(req.params.id, 10);
    const official = await dbAsync.get('SELECT id, nit_id, photo_filename FROM sport_officials WHERE id = ?', [officialId]);

    if (!official) {
      return res.status(404).json({ success: false, error: 'Official record not found.' });
    }

    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    if (!isAdminOrSub && official.nit_id !== req.user.nitId) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    return sendSecurePhoto(res, official.photo_filename, 'Photo missing for this official.');
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/officials
 * Add a Manager (max 1 per NIT per sport) or Staff (0+) for Athletics or Yoga.
 * Strictly requires: sport, role, name, phone, photo.
 */
router.post('/', authenticateToken, optionalPhotoUpload, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const { nitId, sport, role, name, phone } = req.body;

    const targetNitId = isAdminOrSub ? parseInt(nitId, 10) : req.user.nitId;
    if (!targetNitId) {
      return res.status(400).json({ success: false, error: 'Institute (nitId) is required.' });
    }

    if (!sport || !VALID_SPORTS.includes(sport)) {
      return res.status(400).json({ success: false, error: 'Sport must be "athletics" or "yoga".' });
    }

    if (!role || !VALID_ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: 'Role must be "manager" or "staff".' });
    }

    const cleanName = String(name || '').trim().toUpperCase();
    const cleanPhone = normalizePhone(phone);

    if (!cleanName) {
      return res.status(400).json({ success: false, error: 'Name is required for Manager / Staff.' });
    }

    if (!cleanPhone || !isValidPhone(cleanPhone)) {
      return res.status(400).json({ success: false, error: 'A valid phone number (at least 7 digits) is required.' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'A passport-size photo (JPG or PNG) is required for every Manager and Staff member.' });
    }

    const detectedExt = validatePhotoMagicBytes(req.file.buffer);
    if (!detectedExt) {
      return res.status(400).json({
        success: false,
        error: 'Invalid image file contents. Only valid JPG/JPEG or PNG photos are accepted.'
      });
    }

    if (!isAdminOrSub) {
      const lockCheck = await isSportLockedForMember(targetNitId, sport);
      if (lockCheck.locked) {
        return res.status(400).json({ success: false, error: lockCheck.reason });
      }
    }

    if (role === 'manager') {
      const existingMgr = await dbAsync.get(
        "SELECT id, name FROM sport_officials WHERE nit_id = ? AND sport = ? AND role = 'manager'",
        [targetNitId, sport]
      );
      if (existingMgr) {
        return res.status(400).json({
          success: false,
          error: `Only one Manager is permitted per NIT for ${sport === 'yoga' ? 'Yoga' : 'Athletics'}. Edit the existing Manager ("${existingMgr.name}") instead.`
        });
      }
    }

    const now = new Date().toISOString();
    const photoFilename = saveValidatedPhoto(`official_${sport}`, targetNitId, req.file.buffer, detectedExt);

    let insertRes;
    try {
      insertRes = await dbAsync.run(
        `INSERT INTO sport_officials (nit_id, sport, role, name, phone, photo_filename, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [targetNitId, sport, role, cleanName, cleanPhone, photoFilename, now, now]
      );
    } catch (dbErr) {
      deletePhotoFile(photoFilename);
      throw dbErr;
    }

    const nit = await dbAsync.get('SELECT short_name FROM nits WHERE id = ?', [targetNitId]);

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'SPORT_OFFICIAL_ADDED',
      targetType: 'sport_official',
      targetId: insertRes.lastID,
      details: {
        sport,
        officialRole: role,
        name: cleanName,
        nit: nit?.short_name || targetNitId
      },
      ipAddress: req.ip
    });

    res.status(201).json({
      success: true,
      message: `${role === 'manager' ? 'Manager' : 'Staff member'} "${cleanName}" saved for ${sport === 'yoga' ? 'Yoga' : 'Athletics'}.`,
      officialId: insertRes.lastID
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/officials/:id
 * Update Manager or Staff record (name, phone, role, or replacement photo)
 */
router.put('/:id', authenticateToken, optionalPhotoUpload, async (req, res, next) => {
  try {
    const officialId = parseInt(req.params.id, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);

    const existing = await dbAsync.get('SELECT * FROM sport_officials WHERE id = ?', [officialId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Official record not found.' });
    }

    if (!isAdminOrSub) {
      if (existing.nit_id !== req.user.nitId) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
      const lockCheck = await isSportLockedForMember(existing.nit_id, existing.sport);
      if (lockCheck.locked) {
        return res.status(400).json({ success: false, error: lockCheck.reason });
      }
    }

    const nextRole = req.body.role !== undefined ? req.body.role : existing.role;
    if (!VALID_ROLES.includes(nextRole)) {
      return res.status(400).json({ success: false, error: 'Role must be "manager" or "staff".' });
    }

    const nextName = req.body.name !== undefined ? String(req.body.name).trim().toUpperCase() : String(existing.name || '').trim().toUpperCase();
    const nextPhone = req.body.phone !== undefined ? normalizePhone(req.body.phone) : existing.phone;

    if (!nextName) {
      return res.status(400).json({ success: false, error: 'Name is required.' });
    }
    if (!nextPhone || !isValidPhone(nextPhone)) {
      return res.status(400).json({ success: false, error: 'A valid phone number is required.' });
    }

    if (nextRole === 'manager' && existing.role !== 'manager') {
      const otherMgr = await dbAsync.get(
        "SELECT id, name FROM sport_officials WHERE nit_id = ? AND sport = ? AND role = 'manager' AND id != ?",
        [existing.nit_id, existing.sport, officialId]
      );
      if (otherMgr) {
        return res.status(400).json({
          success: false,
          error: `This NIT already has a Manager ("${otherMgr.name}") for ${existing.sport}.`
        });
      }
    }

    let nextPhoto = existing.photo_filename;
    if (req.file) {
      const detectedExt = validatePhotoMagicBytes(req.file.buffer);
      if (!detectedExt) {
        return res.status(400).json({
          success: false,
          error: 'Invalid image file contents. Only valid JPG/JPEG or PNG photos are accepted.'
        });
      }
      nextPhoto = saveValidatedPhoto(`official_${existing.sport}`, existing.nit_id, req.file.buffer, detectedExt);
      deletePhotoFile(existing.photo_filename);
    }

    if (!nextPhoto) {
      return res.status(400).json({ success: false, error: 'Photo is required for every Manager and Staff member.' });
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      `UPDATE sport_officials SET role = ?, name = ?, phone = ?, photo_filename = ?, updated_at = ?
       WHERE id = ?`,
      [nextRole, nextName, nextPhone, nextPhoto, now, officialId]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'SPORT_OFFICIAL_UPDATED',
      targetType: 'sport_official',
      targetId: officialId,
      details: { sport: existing.sport, officialRole: nextRole, name: nextName },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `${nextRole === 'manager' ? 'Manager' : 'Staff member'} "${nextName}" updated successfully.`
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/officials/:id
 * Remove a Manager or Staff record and its photo file
 */
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const officialId = parseInt(req.params.id, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);

    const existing = await dbAsync.get('SELECT * FROM sport_officials WHERE id = ?', [officialId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Official record not found.' });
    }

    if (!isAdminOrSub) {
      if (existing.nit_id !== req.user.nitId) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
      const lockCheck = await isSportLockedForMember(existing.nit_id, existing.sport);
      if (lockCheck.locked) {
        return res.status(400).json({ success: false, error: lockCheck.reason });
      }
    }

    if (existing.photo_filename) {
      deletePhotoFile(existing.photo_filename);
    }
    await dbAsync.run('DELETE FROM sport_officials WHERE id = ?', [officialId]);

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'SPORT_OFFICIAL_DELETED',
      targetType: 'sport_official',
      targetId: officialId,
      details: { sport: existing.sport, officialRole: existing.role, name: existing.name },
      ipAddress: req.ip
    });

    res.json({ success: true, message: `Removed "${existing.name}" successfully.` });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/officials/reports/institute/:nitId/idcards?sport=athletics|yoga
 * Print-ready PDF of all Manager & Staff ID cards for an institute and sport
 */
router.get('/reports/institute/:nitId/idcards', authenticateToken, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);
    const sport = VALID_SPORTS.includes(req.query.sport) ? req.query.sport : 'athletics';

    if (req.user.role === 'member' && req.user.nitId !== nitId) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const officials = await dbAsync.all(
      `SELECT * FROM sport_officials
       WHERE nit_id = ? AND sport = ?
       ORDER BY CASE WHEN role = 'manager' THEN 0 ELSE 1 END, name ASC, id ASC`,
      [nitId, sport]
    );

    const pdfBuffer = await generateOfficialIdCardsPdf({
      nit,
      officials,
      sport,
      photosDir: config.photosDir,
      logoPath: config.getOfficialLogoPath(),
      singleCard: false
    });

    const safeNitCode = (nit.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_');
    const sportTag = sport === 'yoga' ? 'Yoga' : 'Athletics';
    const filename = `${safeNitCode}_${sportTag}_Officials_ID_Cards.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/officials/reports/:id/idcard
 * Single Manager / Staff ID Card PDF
 */
router.get('/reports/:id/idcard', authenticateToken, async (req, res, next) => {
  try {
    const officialId = parseInt(req.params.id, 10);
    const official = await dbAsync.get('SELECT * FROM sport_officials WHERE id = ?', [officialId]);

    if (!official) {
      return res.status(404).json({ success: false, error: 'Official record not found.' });
    }

    if (req.user.role === 'member' && req.user.nitId !== official.nit_id) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [official.nit_id]);
    const pdfBuffer = await generateOfficialIdCardsPdf({
      nit,
      officials: [official],
      sport: official.sport,
      photosDir: config.photosDir,
      logoPath: config.getOfficialLogoPath(),
      singleCard: true
    });

    const safeName = (official.name || 'Official').replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `ID_Card_${official.role}_${safeName}_${official.id}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
