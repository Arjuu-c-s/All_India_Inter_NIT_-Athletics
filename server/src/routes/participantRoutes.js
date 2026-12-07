const express = require('express');
const router = express.Router();
const { dbAsync } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const { validateCandidateEventRegistration, checkRegistrationWindow } = require('../services/validationService');
const { recordAudit } = require('../services/auditService');
const { sortEvents } = require('../services/eventOrderService');
const {
  optionalPhotoUpload,
  singlePhotoMiddleware,
  validatePhotoMagicBytes,
  saveValidatedPhoto: savePhotoWithPrefix,
  deletePhotoFile,
  sendSecurePhoto
} = require('../services/photoService');

const saveValidatedPhoto = (participantId, buffer, ext) => savePhotoWithPrefix('athlete', participantId, buffer, ext);

function parseEventSelections(raw) {
  if (raw === undefined || raw === null) return undefined;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  return [];
}

/**
 * GET /api/participants
 * List participants.
 * If Admin/Sub-admin: can filter by nitId, search, eventId, category, bibStatus/chessStatus.
 * If Member: strictly scoped to req.user.nitId.
 */
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const targetNitId = isAdminOrSub ? req.query.nitId : req.user.nitId;
    const { search, eventId, category } = req.query;
    const bibFilter = req.query.bibStatus || req.query.chessStatus;

    let sql = `
      SELECT p.*,
             n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code
      FROM participants p
      JOIN nits n ON p.nit_id = n.id
      WHERE 1=1
    `;
    const params = [];

    if (targetNitId) {
      sql += ' AND p.nit_id = ?';
      params.push(targetNitId);
    }

    if (category && ['M', 'F'].includes(category)) {
      sql += ' AND p.gender = ?';
      params.push(category);
    }

    if (bibFilter === 'assigned') {
      sql += ' AND p.chess_number IS NOT NULL AND p.chess_number != ""';
    } else if (bibFilter === 'unassigned') {
      sql += ' AND (p.chess_number IS NULL OR p.chess_number = "")';
    }

    if (search && search.trim()) {
      sql += ' AND (p.name LIKE ? OR p.chess_number LIKE ? OR p.athlete_id LIKE ? OR n.short_name LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    if (eventId) {
      sql += ' AND p.id IN (SELECT participant_id FROM registrations WHERE event_id = ?)';
      params.push(eventId);
    }

    sql += ' ORDER BY n.short_name ASC, p.name ASC';

    const participants = await dbAsync.all(sql, params);
    const settings = await dbAsync.get('SELECT max_non_relay_per_candidate FROM settings WHERE id = 1');
    const parsedMax = Number(settings?.max_non_relay_per_candidate);
    const maxNonRelay = Number.isFinite(parsedMax) && parsedMax >= 1 ? parsedMax : 3;

    // Fetch registered events for each participant
    const participantIds = participants.map(p => p.id);
    const eventMap = {};

    if (participantIds.length > 0) {
      const placeholders = participantIds.map(() => '?').join(',');
      const regRows = await dbAsync.all(
        `SELECT r.participant_id, r.event_id, r.is_reserve,
                e.name as event_name, e.category, e.type as event_type, e.display_order
         FROM registrations r
         JOIN events e ON r.event_id = e.id
         WHERE r.participant_id IN (${placeholders})`,
        participantIds
      );

      for (const row of regRows) {
        if (!eventMap[row.participant_id]) {
          eventMap[row.participant_id] = [];
        }
        eventMap[row.participant_id].push({
          eventId: row.event_id,
          name: row.event_name,
          category: row.category,
          type: row.event_type,
          display_order: row.display_order,
          isReserve: false
        });
      }
    }

    const enriched = participants.map(p => {
      const candidateEvents = sortEvents(eventMap[p.id] || []);
      const individualCount = candidateEvents.filter(e => e.type === 'individual').length;
      const relayCount = candidateEvents.filter(e => e.type === 'relay').length;
      return {
        ...p,
        hasPhoto: Boolean(p.photo_filename),
        events: candidateEvents,
        individualCount,
        relayCount,
        maxNonRelay,
        isNearLimit: maxNonRelay > 1 && individualCount === maxNonRelay - 1,
        isAtLimit: individualCount >= maxNonRelay
      };
    });

    res.json({ success: true, count: enriched.length, maxNonRelay, participants: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/participants/:id/photo
 * Securely serve participant photo only to authorized users
 */
router.get('/:id/photo', authenticateToken, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const participant = await dbAsync.get('SELECT id, nit_id, photo_filename FROM participants WHERE id = ?', [participantId]);

    if (!participant) {
      return res.status(404).json({ success: false, error: 'Participant not found.' });
    }

    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    if (!isAdminOrSub && participant.nit_id !== req.user.nitId) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    if (!participant.photo_filename) {
      return res.status(404).json({ success: false, error: 'No photo uploaded for this participant.' });
    }

    return sendSecurePhoto(res, participant.photo_filename, 'Photo file missing.');
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/participants/:id/photo
 * Upload or replace a participant's photo
 */
router.post('/:id/photo', authenticateToken, singlePhotoMiddleware, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);

    const existing = await dbAsync.get('SELECT * FROM participants WHERE id = ?', [participantId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Participant not found.' });
    }

    if (!isAdminOrSub) {
      if (existing.nit_id !== req.user.nitId) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }
      const sub = await dbAsync.get('SELECT status FROM nit_submissions WHERE nit_id = ?', [existing.nit_id]);
      if (sub && sub.status === 'submitted') {
        return res.status(400).json({ success: false, error: 'Registration is already submitted and locked.' });
      }
    }

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Please select a valid JPG or PNG photo.' });
    }

    const detectedExt = validatePhotoMagicBytes(req.file.buffer);
    if (!detectedExt) {
      return res.status(400).json({
        success: false,
        error: 'Invalid image file contents. Only valid JPG/JPEG or PNG images are accepted.'
      });
    }

    const newFilename = saveValidatedPhoto(participantId, req.file.buffer, detectedExt);
    if (existing.photo_filename) {
      deletePhotoFile(existing.photo_filename);
    }

    const now = new Date().toISOString();
    await dbAsync.run('UPDATE participants SET photo_filename = ?, updated_at = ? WHERE id = ?', [
      newFilename,
      now,
      participantId
    ]);

    res.json({
      success: true,
      message: 'Participant photo updated successfully.',
      hasPhoto: true
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/participants/:id/photo
 * Disallow leaving an Athletics participant without a photo (photo is mandatory)
 */
router.delete('/:id/photo', authenticateToken, async (req, res, next) => {
  return res.status(400).json({
    success: false,
    error: 'Photo is required for every Athletics participant. Upload a replacement photo instead.'
  });
});

/**
 * POST /api/participants
 * Add a new participant and optionally register their events + mandatory passport photo.
 * All participant details (Name, Category, Date of Birth, Institute ID / Roll No, Photo) are required.
 */
router.post('/', authenticateToken, optionalPhotoUpload, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const { nitId, name, gender, dateOfBirth, athleteId } = req.body;
    const eventSelections = parseEventSelections(req.body.eventSelections) || [];

    const targetNitId = isAdminOrSub ? parseInt(nitId, 10) : req.user.nitId;
    if (!targetNitId) {
      return res.status(400).json({ success: false, error: 'Institute (nitId) is required.' });
    }

    const cleanName = String(name || '').trim().toUpperCase();
    const cleanDob = String(dateOfBirth || '').trim();
    const cleanAthleteId = String(athleteId || '').trim().toUpperCase();

    if (!cleanName) {
      return res.status(400).json({ success: false, error: 'Candidate name is required.' });
    }

    if (!gender || !['M', 'F'].includes(gender)) {
      return res.status(400).json({ success: false, error: 'Category must be M (Men) or F (Women).' });
    }

    if (!cleanDob) {
      return res.status(400).json({ success: false, error: 'Date of Birth is required for every Athletics participant.' });
    }

    if (!cleanAthleteId) {
      return res.status(400).json({ success: false, error: 'Institute ID / Roll No is required for every Athletics participant.' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Passport-size Photo (JPG or PNG) is required for every Athletics participant.' });
    }

    const photoExt = validatePhotoMagicBytes(req.file.buffer);
    if (!photoExt) {
      return res.status(400).json({
        success: false,
        error: 'Invalid image file contents. Only valid JPG/JPEG or PNG photos are permitted.'
      });
    }

    // Check registration window and submission state if member
    if (!isAdminOrSub) {
      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }

      const sub = await dbAsync.get('SELECT status FROM nit_submissions WHERE nit_id = ?', [targetNitId]);
      if (sub && sub.status === 'submitted') {
        return res.status(400).json({
          success: false,
          error: 'Your institute registration has already been submitted and locked. Contact the Meet Admin to make corrections.'
        });
      }
    }

    const now = new Date().toISOString();

    // Insert participant record with normalized UPPERCASE Name & Institute ID / Roll No
    const partResult = await dbAsync.run(
      `INSERT INTO participants (nit_id, name, gender, date_of_birth, athlete_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        targetNitId,
        cleanName,
        gender,
        cleanDob,
        cleanAthleteId,
        now,
        now
      ]
    );

    const participantId = partResult.lastID;
    const registeredEvents = [];

    // Validate and register each requested event (all relay members equal: is_reserve = 0)
    for (const sel of eventSelections) {
      const eventId = typeof sel === 'object' ? sel.eventId : sel;

      const validation = await validateCandidateEventRegistration({
        nitId: targetNitId,
        participantId,
        eventId,
        isUpdate: false,
        isAdmin: isAdminOrSub
      });

      if (!validation.valid) {
        await dbAsync.run('DELETE FROM registrations WHERE participant_id = ?', [participantId]);
        await dbAsync.run('DELETE FROM participants WHERE id = ?', [participantId]);
        return res.status(400).json({ success: false, error: validation.error });
      }

      await dbAsync.run(
        `INSERT INTO registrations (participant_id, event_id, nit_id, is_reserve, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?)`,
        [participantId, eventId, targetNitId, now, now]
      );
      registeredEvents.push(eventId);
    }

    // Save mandatory photo after candidate and events succeed
    const photoFilename = saveValidatedPhoto(participantId, req.file.buffer, photoExt);
    await dbAsync.run('UPDATE participants SET photo_filename = ? WHERE id = ?', [
      photoFilename,
      participantId
    ]);

    const nit = await dbAsync.get('SELECT short_name FROM nits WHERE id = ?', [targetNitId]);

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'PARTICIPANT_ADDED',
      targetType: 'participant',
      targetId: participantId,
      details: {
        candidateName: cleanName,
        gender,
        athleteId: cleanAthleteId,
        nit: nit ? nit.short_name : targetNitId,
        eventsCount: registeredEvents.length,
        hasPhoto: true,
        byAdmin: isAdminOrSub
      },
      ipAddress: req.ip
    });

    res.status(201).json({
      success: true,
      message: `Candidate "${cleanName}" added successfully with ${registeredEvents.length} event(s).`,
      participantId
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/participants/:id
 * Update participant details, event registrations, and optional replacement photo.
 */
router.put('/:id', authenticateToken, optionalPhotoUpload, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const { name, gender, dateOfBirth, athleteId, removePhoto } = req.body;
    const eventSelections = parseEventSelections(req.body.eventSelections);

    const existing = await dbAsync.get(
      `SELECT p.*, n.short_name as nit_short_name
       FROM participants p
       JOIN nits n ON p.nit_id = n.id
       WHERE p.id = ?`,
      [participantId]
    );

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Participant not found.' });
    }

    if (!isAdminOrSub) {
      if (existing.nit_id !== req.user.nitId) {
        return res.status(403).json({
          success: false,
          error: 'Access denied: You cannot edit participants from other institutes.'
        });
      }

      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }

      const sub = await dbAsync.get('SELECT status FROM nit_submissions WHERE nit_id = ?', [existing.nit_id]);
      if (sub && sub.status === 'submitted') {
        return res.status(400).json({
          success: false,
          error: 'Registration is already submitted and locked. Contact the Meet Admin to make corrections.'
        });
      }
    }

    if (removePhoto === true || removePhoto === 'true') {
      return res.status(400).json({
        success: false,
        error: 'Photo is required for every Athletics participant and cannot be removed without replacement.'
      });
    }

    let photoExt = null;
    if (req.file) {
      photoExt = validatePhotoMagicBytes(req.file.buffer);
      if (!photoExt) {
        return res.status(400).json({
          success: false,
          error: 'Invalid image file contents. Only valid JPG/JPEG or PNG photos are permitted.'
        });
      }
    } else if (!existing.photo_filename) {
      return res.status(400).json({
        success: false,
        error: 'Passport-size Photo (JPG or PNG) is required for every Athletics participant.'
      });
    }

    const now = new Date().toISOString();
    const updatedName = String(name !== undefined ? name : existing.name).trim().toUpperCase();
    const updatedGender = gender || existing.gender;
    const updatedDob = String(dateOfBirth !== undefined ? dateOfBirth : (existing.date_of_birth || '')).trim();
    const updatedAthleteId = String(athleteId !== undefined ? athleteId : (existing.athlete_id || '')).trim().toUpperCase();

    if (!updatedName) {
      return res.status(400).json({ success: false, error: 'Candidate name is required.' });
    }
    if (!['M', 'F'].includes(updatedGender)) {
      return res.status(400).json({ success: false, error: 'Category must be M (Men) or F (Women).' });
    }
    if (!updatedDob) {
      return res.status(400).json({ success: false, error: 'Date of Birth is required for every Athletics participant.' });
    }
    if (!updatedAthleteId) {
      return res.status(400).json({ success: false, error: 'Institute ID / Roll No is required for every Athletics participant.' });
    }

    const prevName = existing.name;
    const prevGender = existing.gender;
    const prevDob = existing.date_of_birth;
    const prevAthId = existing.athlete_id;

    // Update basic participant info first so gender checks validate against updatedGender
    await dbAsync.run(
      `UPDATE participants SET name = ?, gender = ?, date_of_birth = ?, athlete_id = ?, updated_at = ?
       WHERE id = ?`,
      [
        updatedName,
        updatedGender,
        updatedDob,
        updatedAthleteId,
        now,
        participantId
      ]
    );

    // If eventSelections provided, re-validate and update registrations
    if (Array.isArray(eventSelections)) {
      const currentRegs = await dbAsync.all(
        'SELECT event_id, is_reserve FROM registrations WHERE participant_id = ?',
        [participantId]
      );
      await dbAsync.run('DELETE FROM registrations WHERE participant_id = ?', [participantId]);

      let validationFailed = null;
      for (const sel of eventSelections) {
        const eventId = typeof sel === 'object' ? sel.eventId : sel;

        const validation = await validateCandidateEventRegistration({
          nitId: existing.nit_id,
          participantId,
          eventId,
          isUpdate: false,
          isAdmin: isAdminOrSub
        });

        if (!validation.valid) {
          validationFailed = validation.error;
          break;
        }

        await dbAsync.run(
          `INSERT INTO registrations (participant_id, event_id, nit_id, is_reserve, created_at, updated_at)
           VALUES (?, ?, ?, 0, ?, ?)`,
          [participantId, eventId, existing.nit_id, now, now]
        );
      }

      if (validationFailed) {
        // Rollback participant fields and previous registrations
        await dbAsync.run(
          'UPDATE participants SET name = ?, gender = ?, date_of_birth = ?, athlete_id = ? WHERE id = ?',
          [prevName, prevGender, prevDob, prevAthId, participantId]
        );
        await dbAsync.run('DELETE FROM registrations WHERE participant_id = ?', [participantId]);
        for (const prev of currentRegs) {
          await dbAsync.run(
            `INSERT INTO registrations (participant_id, event_id, nit_id, is_reserve, created_at, updated_at)
             VALUES (?, ?, ?, 0, ?, ?)`,
            [participantId, prev.event_id, existing.nit_id, now, now]
          );
        }
        return res.status(400).json({ success: false, error: validationFailed });
      }
    }

    // Handle photo replacement after validation passes
    let nextPhotoFilename = existing.photo_filename;
    if (req.file && photoExt) {
      nextPhotoFilename = saveValidatedPhoto(participantId, req.file.buffer, photoExt);
      if (existing.photo_filename) {
        deletePhotoFile(existing.photo_filename);
      }
      await dbAsync.run('UPDATE participants SET photo_filename = ? WHERE id = ?', [
        nextPhotoFilename,
        participantId
      ]);
    }

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'PARTICIPANT_UPDATED',
      targetType: 'participant',
      targetId: participantId,
      details: {
        candidateName: updatedName,
        athleteId: updatedAthleteId,
        nit: existing.nit_short_name,
        byAdmin: isAdminOrSub,
        eventsUpdated: Array.isArray(eventSelections)
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Participant "${updatedName}" updated successfully.`
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/participants/:id
 * Delete a participant, their registrations, and any uploaded photo
 */
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.id, 10);
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);

    const existing = await dbAsync.get(
      `SELECT p.*, n.short_name as nit_short_name
       FROM participants p
       JOIN nits n ON p.nit_id = n.id
       WHERE p.id = ?`,
      [participantId]
    );

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Participant not found.' });
    }

    if (!isAdminOrSub) {
      if (existing.nit_id !== req.user.nitId) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }

      const windowCheck = await checkRegistrationWindow(false);
      if (!windowCheck.isOpen) {
        return res.status(400).json({ success: false, error: windowCheck.reason });
      }

      const sub = await dbAsync.get('SELECT status FROM nit_submissions WHERE nit_id = ?', [existing.nit_id]);
      if (sub && sub.status === 'submitted') {
        return res.status(400).json({ success: false, error: 'Registration is already submitted and locked.' });
      }
    }

    if (existing.photo_filename) {
      deletePhotoFile(existing.photo_filename);
    }

    await dbAsync.run('DELETE FROM registrations WHERE participant_id = ?', [participantId]);
    await dbAsync.run('DELETE FROM participants WHERE id = ?', [participantId]);

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'PARTICIPANT_DELETED',
      targetType: 'participant',
      targetId: participantId,
      details: {
        candidateName: existing.name,
        nit: existing.nit_short_name,
        byAdmin: isAdminOrSub
      },
      ipAddress: req.ip
    });

    res.json({ success: true, message: `Participant "${existing.name}" removed.` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
