const express = require('express');
const router = express.Router();
const config = require('../config');
const { dbAsync } = require('../db/database');
const { authenticateToken, requireRole, requireNitAccess } = require('../middleware/auth');
const { checkRegistrationWindow } = require('../services/validationService');
const { recordAudit } = require('../services/auditService');
const { generateYogaInstitutePdf, generateYogaIdCardsPdf } = require('../services/pdfService');
const { generateYogaExcel } = require('../services/excelService');
const {
  optionalPhotoUpload,
  validatePhotoMagicBytes,
  saveValidatedPhoto,
  deletePhotoFile,
  sendSecurePhoto
} = require('../services/photoService');

async function getYogaQuotaSettings() {
  const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
  const maxMen = Number(settings?.yoga_max_men_per_nit ?? 5);
  const maxWomen = Number(settings?.yoga_max_women_per_nit ?? 5);
  return {
    settings,
    yogaMaxMenPerNit: Number.isFinite(maxMen) ? maxMen : 5,
    yogaMaxWomenPerNit: Number.isFinite(maxWomen) ? maxWomen : 5
  };
}

/**
 * GET /api/yoga/summary/:nitId
 * Complete Yoga status summary for an institute
 */
router.get('/summary/:nitId', authenticateToken, requireNitAccess, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);
    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const { settings, yogaMaxMenPerNit, yogaMaxWomenPerNit } = await getYogaQuotaSettings();
    const submission = await dbAsync.get('SELECT * FROM yoga_submissions WHERE nit_id = ?', [nitId]);

    const rawParticipants = await dbAsync.all(
      'SELECT * FROM yoga_participants WHERE nit_id = ? ORDER BY gender ASC, name ASC, id ASC',
      [nitId]
    );
    const participants = rawParticipants.map((p) => ({
      ...p,
      hasPhoto: Boolean(p.photo_filename)
    }));

    const rawOfficials = await dbAsync.all(
      "SELECT * FROM sport_officials WHERE nit_id = ? AND sport = 'yoga' ORDER BY CASE WHEN role = 'manager' THEN 0 ELSE 1 END, name ASC",
      [nitId]
    );
    const officials = rawOfficials.map((o) => ({
      ...o,
      hasPhoto: Boolean(o.photo_filename)
    }));

    const maleCount = participants.filter((p) => p.gender === 'M').length;
    const femaleCount = participants.filter((p) => p.gender === 'F').length;
    const managerCount = officials.filter((o) => o.role === 'manager').length;
    const staffCount = officials.filter((o) => o.role === 'staff').length;

    res.json({
      success: true,
      nit,
      settings: {
        meetName: settings.meet_name,
        meetYear: settings.meet_year || '2026-27',
        registrationDeadline: settings.registration_deadline,
        isRegistrationOpen: settings.is_registration_open === 1,
        yogaMaxMenPerNit,
        yogaMaxWomenPerNit
      },
      submission: submission || { status: 'draft' },
      stats: {
        totalParticipants: participants.length,
        maleCount,
        femaleCount,
        managerCount,
        staffCount
      },
      participants,
      officials
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/nits
 * Overview of all 32 NITs for Yoga (Admin & Sub-admin)
 */
router.get('/nits', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const nits = await dbAsync.all(
      `SELECT n.*,
              ys.status as submission_status,
              ys.submitted_at,
              (SELECT COUNT(*) FROM yoga_participants yp WHERE yp.nit_id = n.id) as participant_count,
              (SELECT COUNT(*) FROM yoga_participants yp WHERE yp.nit_id = n.id AND yp.gender = 'M') as male_count,
              (SELECT COUNT(*) FROM yoga_participants yp WHERE yp.nit_id = n.id AND yp.gender = 'F') as female_count,
              (SELECT COUNT(*) FROM sport_officials so WHERE so.nit_id = n.id AND so.sport = 'yoga' AND so.role = 'manager') as manager_count,
              (SELECT COUNT(*) FROM sport_officials so WHERE so.nit_id = n.id AND so.sport = 'yoga' AND so.role = 'staff') as staff_count
       FROM nits n
       LEFT JOIN yoga_submissions ys ON n.id = ys.nit_id
       ORDER BY n.name ASC`
    );

    const { yogaMaxMenPerNit, yogaMaxWomenPerNit } = await getYogaQuotaSettings();

    res.json({
      success: true,
      quotas: { yogaMaxMenPerNit, yogaMaxWomenPerNit },
      nits
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/participants
 * List Yoga participants (Admin/Sub-admin can filter; Members strictly scoped to own NIT)
 */
router.get('/participants', authenticateToken, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const targetNitId = isAdminOrSub ? (req.query.nitId ? parseInt(req.query.nitId, 10) : null) : req.user.nitId;
    const { search, category } = req.query;

    let sql = `
      SELECT yp.*, n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code
      FROM yoga_participants yp
      JOIN nits n ON yp.nit_id = n.id
      WHERE 1=1
    `;
    const params = [];

    if (targetNitId) {
      sql += ' AND yp.nit_id = ?';
      params.push(targetNitId);
    }
    if (category && ['M', 'F'].includes(category)) {
      sql += ' AND yp.gender = ?';
      params.push(category);
    }
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      sql += ' AND (yp.name LIKE ? OR yp.athlete_id LIKE ? OR n.short_name LIKE ? OR n.code LIKE ?)';
      params.push(term, term, term, term);
    }

    sql += ' ORDER BY n.short_name ASC, yp.gender ASC, yp.name ASC, yp.id ASC';
    const rows = await dbAsync.all(sql, params);
    const participants = rows.map((p) => ({
      ...p,
      hasPhoto: Boolean(p.photo_filename)
    }));

    const { yogaMaxMenPerNit, yogaMaxWomenPerNit } = await getYogaQuotaSettings();

    res.json({
      success: true,
      count: participants.length,
      quotas: { yogaMaxMenPerNit, yogaMaxWomenPerNit },
      participants
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/participants/:id/photo
 * Securely serve Yoga participant photo
 */
router.get('/participants/:id/photo', authenticateToken, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const p = await dbAsync.get('SELECT id, nit_id, photo_filename FROM yoga_participants WHERE id = ?', [participantId]);

    if (!p) {
      return res.status(404).json({ success: false, error: 'Yoga participant not found.' });
    }

    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    if (!isAdminOrSub && p.nit_id !== req.user.nitId) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    return sendSecurePhoto(res, p.photo_filename, 'Photo missing for this Yoga participant.');
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/yoga/participants
 * Add a Yoga participant. All 5 fields are mandatory:
 * Name, Photo, Category (M/F), Date of birth, Athlete ID.
 * Enforces separate Men and Women per-NIT limits.
 */
router.post('/participants', authenticateToken, optionalPhotoUpload, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const { nitId, name, gender, dateOfBirth, athleteId } = req.body;

    const targetNitId = isAdminOrSub ? parseInt(nitId, 10) : req.user.nitId;
    if (!targetNitId) {
      return res.status(400).json({ success: false, error: 'Institute (nitId) is required.' });
    }

    const cleanName = String(name || '').trim().toUpperCase();
    const cleanDob = String(dateOfBirth || '').trim();
    const cleanAthleteId = String(athleteId || '').trim().toUpperCase();

    if (!cleanName) {
      return res.status(400).json({ success: false, error: 'Yoga participant Name is required.' });
    }
    if (!gender || !['M', 'F'].includes(gender)) {
      return res.status(400).json({ success: false, error: 'Category must be Men (M) or Women (F).' });
    }
    if (!cleanDob) {
      return res.status(400).json({ success: false, error: 'Date of Birth is required for every Yoga participant.' });
    }
    if (!cleanAthleteId) {
      return res.status(400).json({ success: false, error: 'Institute ID / Roll No is required for every Yoga participant.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Passport-size Photo (JPG or PNG) is required for every Yoga participant.' });
    }

    const detectedExt = validatePhotoMagicBytes(req.file.buffer);
    if (!detectedExt) {
      return res.status(400).json({
        success: false,
        error: 'Invalid image file contents. Only valid JPG/JPEG or PNG photos are accepted.'
      });
    }

    if (!isAdminOrSub) {
      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }
      const sub = await dbAsync.get('SELECT status FROM yoga_submissions WHERE nit_id = ?', [targetNitId]);
      if (sub && sub.status === 'submitted') {
        return res.status(400).json({
          success: false,
          error: 'Your institute Yoga registration is already submitted and locked. Contact the Meet Admin to reopen.'
        });
      }
    }

    // Enforce Men / Women per-NIT Yoga quota
    const { yogaMaxMenPerNit, yogaMaxWomenPerNit } = await getYogaQuotaSettings();
    const limitForGender = gender === 'M' ? yogaMaxMenPerNit : yogaMaxWomenPerNit;
    const countRow = await dbAsync.get(
      'SELECT COUNT(*) as count FROM yoga_participants WHERE nit_id = ? AND gender = ?',
      [targetNitId, gender]
    );
    if ((countRow?.count || 0) >= limitForGender) {
      return res.status(400).json({
        success: false,
        error: `Yoga quota reached: Maximum ${limitForGender} ${gender === 'M' ? 'Men' : 'Women'} Yoga participant(s) allowed per NIT.`
      });
    }

    const now = new Date().toISOString();
    const photoFilename = saveValidatedPhoto('yoga', targetNitId, req.file.buffer, detectedExt);

    let insertRes;
    try {
      insertRes = await dbAsync.run(
        `INSERT INTO yoga_participants (nit_id, name, gender, date_of_birth, athlete_id, photo_filename, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [targetNitId, cleanName, gender, cleanDob, cleanAthleteId, photoFilename, now, now]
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
      action: 'YOGA_PARTICIPANT_ADDED',
      targetType: 'yoga_participant',
      targetId: insertRes.lastID,
      details: {
        name: cleanName,
        gender,
        athleteId: cleanAthleteId,
        nit: nit?.short_name || targetNitId
      },
      ipAddress: req.ip
    });

    res.status(201).json({
      success: true,
      message: `Yoga participant "${cleanName}" registered successfully.`,
      participantId: insertRes.lastID
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/yoga/participants/:id
 * Update Yoga participant (all 5 fields remain mandatory; photo kept unless replaced)
 */
router.put('/participants/:id', authenticateToken, optionalPhotoUpload, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);

    const existing = await dbAsync.get('SELECT * FROM yoga_participants WHERE id = ?', [participantId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Yoga participant not found.' });
    }

    if (!isAdminOrSub) {
      if (existing.nit_id !== req.user.nitId) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }
      const sub = await dbAsync.get('SELECT status FROM yoga_submissions WHERE nit_id = ?', [existing.nit_id]);
      if (sub && sub.status === 'submitted') {
        return res.status(400).json({
          success: false,
          error: 'Yoga registration is already submitted and locked.'
        });
      }
    }

    const nextName = req.body.name !== undefined ? String(req.body.name).trim().toUpperCase() : String(existing.name || '').trim().toUpperCase();
    const nextGender = req.body.gender !== undefined ? req.body.gender : existing.gender;
    const nextDob = req.body.dateOfBirth !== undefined ? String(req.body.dateOfBirth).trim() : existing.date_of_birth;
    const nextAthleteId = req.body.athleteId !== undefined ? String(req.body.athleteId).trim().toUpperCase() : String(existing.athlete_id || '').trim().toUpperCase();

    if (!nextName) return res.status(400).json({ success: false, error: 'Yoga participant Name is required.' });
    if (!['M', 'F'].includes(nextGender)) return res.status(400).json({ success: false, error: 'Category must be Men (M) or Women (F).' });
    if (!nextDob) return res.status(400).json({ success: false, error: 'Date of Birth is required.' });
    if (!nextAthleteId) return res.status(400).json({ success: false, error: 'Institute ID / Roll No is required.' });

    // Re-check quota if category changed
    if (nextGender !== existing.gender) {
      const { yogaMaxMenPerNit, yogaMaxWomenPerNit } = await getYogaQuotaSettings();
      const limitForGender = nextGender === 'M' ? yogaMaxMenPerNit : yogaMaxWomenPerNit;
      const countRow = await dbAsync.get(
        'SELECT COUNT(*) as count FROM yoga_participants WHERE nit_id = ? AND gender = ? AND id != ?',
        [existing.nit_id, nextGender, participantId]
      );
      if ((countRow?.count || 0) >= limitForGender) {
        return res.status(400).json({
          success: false,
          error: `Yoga quota reached: Maximum ${limitForGender} ${nextGender === 'M' ? 'Men' : 'Women'} Yoga participant(s) allowed per NIT.`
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
      nextPhoto = saveValidatedPhoto('yoga', existing.nit_id, req.file.buffer, detectedExt);
      deletePhotoFile(existing.photo_filename);
    }

    if (!nextPhoto) {
      return res.status(400).json({ success: false, error: 'Photo is required for every Yoga participant.' });
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      `UPDATE yoga_participants
       SET name = ?, gender = ?, date_of_birth = ?, athlete_id = ?, photo_filename = ?, updated_at = ?
       WHERE id = ?`,
      [nextName, nextGender, nextDob, nextAthleteId, nextPhoto, now, participantId]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'YOGA_PARTICIPANT_UPDATED',
      targetType: 'yoga_participant',
      targetId: participantId,
      details: { name: nextName, gender: nextGender, athleteId: nextAthleteId },
      ipAddress: req.ip
    });

    res.json({ success: true, message: `Yoga participant "${nextName}" updated successfully.` });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/yoga/participants/:id
 */
router.delete('/participants/:id', authenticateToken, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);

    const existing = await dbAsync.get('SELECT * FROM yoga_participants WHERE id = ?', [participantId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Yoga participant not found.' });
    }

    if (!isAdminOrSub) {
      if (existing.nit_id !== req.user.nitId) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }
      const sub = await dbAsync.get('SELECT status FROM yoga_submissions WHERE nit_id = ?', [existing.nit_id]);
      if (sub && sub.status === 'submitted') {
        return res.status(400).json({ success: false, error: 'Yoga registration is already submitted and locked.' });
      }
    }

    if (existing.photo_filename) {
      deletePhotoFile(existing.photo_filename);
    }
    await dbAsync.run('DELETE FROM yoga_participants WHERE id = ?', [participantId]);

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'YOGA_PARTICIPANT_DELETED',
      targetType: 'yoga_participant',
      targetId: participantId,
      details: { name: existing.name },
      ipAddress: req.ip
    });

    res.json({ success: true, message: `Yoga participant "${existing.name}" removed.` });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/yoga/submit/:nitId
 * Final submission of Yoga delegation (requires >= 1 participant & exact 1 complete Yoga Manager)
 */
router.post('/submit/:nitId', authenticateToken, requireNitAccess, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);

    if (!isAdminOrSub) {
      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }
    }

    const partCount = await dbAsync.get('SELECT COUNT(*) as count FROM yoga_participants WHERE nit_id = ?', [nitId]);
    if (!partCount || partCount.count === 0) {
      return res.status(400).json({
        success: false,
        error: 'Cannot submit an empty Yoga roster. Please register at least one Yoga participant first.'
      });
    }

    const officials = await dbAsync.all(
      "SELECT * FROM sport_officials WHERE nit_id = ? AND sport = 'yoga'",
      [nitId]
    );
    const managers = officials.filter((o) => o.role === 'manager');
    if (managers.length !== 1) {
      return res.status(400).json({
        success: false,
        error: 'Each NIT must have exactly one Yoga Manager (with name, phone number, and photo) before submitting.'
      });
    }
    const incompleteOfficial = officials.find(
      (o) => !String(o.name || '').trim() || !String(o.phone || '').trim() || !String(o.photo_filename || '').trim()
    );
    if (incompleteOfficial) {
      return res.status(400).json({
        success: false,
        error: `Manager/Staff record "${incompleteOfficial.name || 'Unnamed'}" is missing required name, phone, or photo.`
      });
    }

    const nit = await dbAsync.get('SELECT short_name FROM nits WHERE id = ?', [nitId]);
    const now = new Date().toISOString();

    await dbAsync.run(
      `INSERT INTO yoga_submissions (nit_id, status, submitted_at, submitted_by, updated_at)
       VALUES (?, 'submitted', ?, ?, ?)
       ON CONFLICT(nit_id) DO UPDATE SET
         status = 'submitted',
         submitted_at = excluded.submitted_at,
         submitted_by = excluded.submitted_by,
         updated_at = excluded.updated_at`,
      [nitId, now, req.user.id, now]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'YOGA_REGISTRATION_SUBMITTED',
      targetType: 'yoga_submission',
      targetId: nitId,
      details: { nit: nit?.short_name || nitId, participantCount: partCount.count },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Yoga entries for ${nit?.short_name || 'your institute'} submitted successfully.`,
      status: 'submitted',
      submittedAt: now
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/yoga/unlock/:nitId
 * Reopen submitted Yoga registration (Admin & Sub-admin)
 */
router.post('/unlock/:nitId', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);
    const { reason } = req.body;
    const nit = await dbAsync.get('SELECT short_name FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      `INSERT INTO yoga_submissions (nit_id, status, admin_notes, updated_at)
       VALUES (?, 'draft', ?, ?)
       ON CONFLICT(nit_id) DO UPDATE SET
         status = 'draft',
         admin_notes = excluded.admin_notes,
         updated_at = excluded.updated_at`,
      [nitId, reason || 'Unlocked for Yoga corrections', now]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'YOGA_REGISTRATION_UNLOCKED',
      targetType: 'yoga_submission',
      targetId: nitId,
      details: { nit: nit.short_name, reason: reason || 'Unlocked for corrections' },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Yoga registration for ${nit.short_name} reopened to Draft mode.`
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/reports/institute/:nitId/pdf
 * Institute-wise Yoga PDF entry list
 */
router.get('/reports/institute/:nitId/pdf', authenticateToken, requireNitAccess, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);
    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) return res.status(404).json({ success: false, error: 'Institute not found.' });

    const participants = await dbAsync.all(
      'SELECT * FROM yoga_participants WHERE nit_id = ? ORDER BY gender ASC, name ASC, id ASC',
      [nitId]
    );
    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const pdfBuffer = await generateYogaInstitutePdf({ nit, participants, settings });

    const safeCode = (nit.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeCode}_Yoga_Entry_List.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/reports/institute/:nitId/excel
 * Single-institute Yoga Excel workbook
 */
router.get('/reports/institute/:nitId/excel', authenticateToken, requireNitAccess, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);
    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) return res.status(404).json({ success: false, error: 'Institute not found.' });

    const participants = await dbAsync.all(
      'SELECT * FROM yoga_participants WHERE nit_id = ? ORDER BY gender ASC, name ASC, id ASC',
      [nitId]
    );
    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const xlsxBuffer = await generateYogaExcel({
      institutesWithParticipants: [{ nit, participants }],
      settings
    });

    const safeCode = (nit.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${safeCode}_Yoga_Participants.xlsx"`);
    res.setHeader('Content-Length', xlsxBuffer.length);
    res.send(xlsxBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/reports/institutes/excel
 * Multi-sheet Institute-Wise Yoga Excel workbook (Admin & Sub-admin: all NITs; Member: own NIT)
 */
router.get('/reports/institutes/excel', authenticateToken, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const requestedNitId = req.query.nitId ? parseInt(req.query.nitId, 10) : null;

    if (!isAdminOrSub && requestedNitId && requestedNitId !== req.user.nitId) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const targetNitId = isAdminOrSub ? requestedNitId : req.user.nitId;
    const nits = targetNitId
      ? await dbAsync.all('SELECT * FROM nits WHERE id = ?', [targetNitId])
      : await dbAsync.all('SELECT * FROM nits ORDER BY code ASC, name ASC');

    const participants = targetNitId
      ? await dbAsync.all('SELECT * FROM yoga_participants WHERE nit_id = ? ORDER BY gender ASC, name ASC, id ASC', [targetNitId])
      : await dbAsync.all('SELECT * FROM yoga_participants ORDER BY nit_id ASC, gender ASC, name ASC, id ASC');

    const byNit = new Map();
    for (const p of participants) {
      if (!byNit.has(p.nit_id)) byNit.set(p.nit_id, []);
      byNit.get(p.nit_id).push(p);
    }

    const institutesWithParticipants = nits.map((nit) => ({
      nit,
      participants: byNit.get(nit.id) || []
    }));

    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const xlsxBuffer = await generateYogaExcel({ institutesWithParticipants, settings });

    const filename = targetNitId
      ? `${(nits[0]?.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_')}_Yoga_Participants.xlsx`
      : 'AIINIT_Calicut_Yoga_Institute_Wise.xlsx';

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', xlsxBuffer.length);
    res.send(xlsxBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/reports/institute/:nitId/idcards
 * Print-ready Yoga Participant ID Cards PDF for an institute
 */
router.get('/reports/institute/:nitId/idcards', authenticateToken, requireNitAccess, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);
    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) return res.status(404).json({ success: false, error: 'Institute not found.' });

    const participants = await dbAsync.all(
      'SELECT * FROM yoga_participants WHERE nit_id = ? ORDER BY gender ASC, name ASC, id ASC',
      [nitId]
    );

    const pdfBuffer = await generateYogaIdCardsPdf({
      nit,
      participants,
      photosDir: config.photosDir,
      logoPath: config.getOfficialLogoPath(),
      singleCard: false
    });

    const safeCode = (nit.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeCode}_Yoga_ID_Cards.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/yoga/reports/participant/:id/idcard
 * Single Yoga Participant ID Card PDF
 */
router.get('/reports/participant/:id/idcard', authenticateToken, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const participant = await dbAsync.get('SELECT * FROM yoga_participants WHERE id = ?', [participantId]);
    if (!participant) {
      return res.status(404).json({ success: false, error: 'Yoga participant not found.' });
    }

    if (req.user.role === 'member' && req.user.nitId !== participant.nit_id) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [participant.nit_id]);
    const pdfBuffer = await generateYogaIdCardsPdf({
      nit,
      participants: [participant],
      photosDir: config.photosDir,
      logoPath: config.getOfficialLogoPath(),
      singleCard: true
    });

    const safeName = (participant.name || 'YogaAthlete').replace(/[^a-zA-Z0-9]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Yoga_ID_Card_${safeName}_${participant.id}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
