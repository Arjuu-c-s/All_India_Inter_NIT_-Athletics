const express = require('express');
const router = express.Router();
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const { dbAsync } = require('../db/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../services/auditService');

const upload = multer({ storage: multer.memoryStorage() });

/**
 * GET /api/nits
 * List all NITs with registration & delegation status
 */
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const nits = await dbAsync.all(
      `SELECT n.*,
              s.status as submission_status,
              s.submitted_at,
              (SELECT id FROM users WHERE nit_id = n.id AND role = 'member' ORDER BY id ASC LIMIT 1) as user_id,
              (SELECT GROUP_CONCAT(username, ', ') FROM users WHERE nit_id = n.id AND role = 'member') as username,
              (SELECT status FROM users WHERE nit_id = n.id AND role = 'member' ORDER BY id ASC LIMIT 1) as account_status,
              (SELECT COUNT(*) FROM participants WHERE nit_id = n.id) as participant_count,
              (SELECT COUNT(*) FROM participants WHERE nit_id = n.id AND gender = 'M') as male_count,
              (SELECT COUNT(*) FROM participants WHERE nit_id = n.id AND gender = 'F') as female_count,
              (SELECT COUNT(*) FROM registrations WHERE nit_id = n.id) as entries_count,
              (SELECT COUNT(*) FROM sport_officials WHERE nit_id = n.id AND sport = 'athletics' AND role = 'manager') as athletics_manager_count,
              (SELECT COUNT(*) FROM sport_officials WHERE nit_id = n.id AND sport = 'athletics' AND role = 'staff') as athletics_staff_count
       FROM nits n
       LEFT JOIN nit_submissions s ON n.id = s.nit_id
       ORDER BY n.name ASC`
    );

    res.json({ success: true, nits });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/nits/:id
 * Get single NIT details with participant list
 */
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.id, 10);

    // If member, ensure they only view their own NIT
    if (req.user.role === 'member' && req.user.nitId !== nitId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only view details for your assigned institute.'
      });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'NIT not found.' });
    }

    const submission = await dbAsync.get('SELECT * FROM nit_submissions WHERE nit_id = ?', [nitId]);

    const participants = await dbAsync.all(
      `SELECT p.*,
              GROUP_CONCAT(e.name || (CASE WHEN r.is_reserve = 1 THEN ' (Reserve)' ELSE '' END), ', ') as registered_events,
              COUNT(r.id) as event_count
       FROM participants p
       LEFT JOIN registrations r ON p.id = r.participant_id
       LEFT JOIN events e ON r.event_id = e.id
       WHERE p.nit_id = ?
       GROUP BY p.id
       ORDER BY p.name ASC`,
      [nitId]
    );

    res.json({
      success: true,
      nit,
      submission: submission || { status: 'draft' },
      participants
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/nits
 * Create a new NIT record (Admin or Sub-admin)
 */
router.post('/', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const { code, name, shortName, state, city } = req.body;

    if (!code || !name || !shortName || !state || !city) {
      return res.status(400).json({
        success: false,
        error: 'Institute Code, Full Name, Short Name, State, and City are all required.'
      });
    }

    const existing = await dbAsync.get('SELECT id FROM nits WHERE code = ?', [code.trim().toUpperCase()]);
    if (existing) {
      return res.status(400).json({ success: false, error: `NIT with code "${code}" already exists.` });
    }

    const now = new Date().toISOString();
    const result = await dbAsync.run(
      `INSERT INTO nits (code, name, short_name, state, city, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      [code.trim().toUpperCase(), name.trim(), shortName.trim(), state.trim(), city.trim(), now, now]
    );

    await dbAsync.run(
      'INSERT INTO nit_submissions (nit_id, status, updated_at) VALUES (?, "draft", ?)',
      [result.lastID, now]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'NIT_RECORD_CREATED',
      targetType: 'nit',
      targetId: result.lastID,
      details: { code: code.toUpperCase(), name },
      ipAddress: req.ip
    });

    res.status(201).json({
      success: true,
      message: `${shortName} added successfully.`,
      nitId: result.lastID
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/nits/:id
 * Update NIT details (Admin only)
 */
router.put('/:id', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.id, 10);
    const { code, name, shortName, state, city, isActive } = req.body;

    const existing = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'NIT not found.' });
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      `UPDATE nits SET
        code = ?, name = ?, short_name = ?, state = ?, city = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
      [
        code ? code.trim().toUpperCase() : existing.code,
        name ? name.trim() : existing.name,
        shortName ? shortName.trim() : existing.short_name,
        state ? state.trim() : existing.state,
        city ? city.trim() : existing.city,
        isActive !== undefined ? (isActive ? 1 : 0) : existing.is_active,
        now,
        nitId
      ]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'NIT_RECORD_UPDATED',
      targetType: 'nit',
      targetId: nitId,
      details: { code, name, shortName },
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'NIT details updated successfully.' });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/nits/import-csv
 * Populate or update NITs via CSV upload (Admin only)
 * Expected columns: code, name, shortName, state, city
 */
router.post('/import-csv', authenticateToken, requireRole('admin', 'sub_admin'), upload.single('csvFile'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'CSV file is required.' });
    }

    const records = parse(req.file.buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true
    });

    let inserted = 0;
    let updated = 0;
    const now = new Date().toISOString();

    for (const row of records) {
      const code = (row.code || row.Code || '').toUpperCase();
      const name = row.name || row.Name || row['Institute Name'];
      const shortName = row.shortName || row.short_name || row['Short Name'] || code;
      const state = row.state || row.State || '';
      const city = row.city || row.City || '';

      if (!code || !name) continue;

      const existing = await dbAsync.get('SELECT id FROM nits WHERE code = ?', [code]);
      if (existing) {
        await dbAsync.run(
          `UPDATE nits SET name = ?, short_name = ?, state = ?, city = ?, updated_at = ? WHERE id = ?`,
          [name, shortName, state, city, now, existing.id]
        );
        updated++;
      } else {
        const ins = await dbAsync.run(
          `INSERT INTO nits (code, name, short_name, state, city, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          [code, name, shortName, state, city, now, now]
        );
        await dbAsync.run(
          'INSERT OR IGNORE INTO nit_submissions (nit_id, status, updated_at) VALUES (?, "draft", ?)',
          [ins.lastID, now]
        );
        inserted++;
      }
    }

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'NITS_CSV_IMPORTED',
      targetType: 'nits',
      targetId: 'batch',
      details: { inserted, updated },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `CSV processed successfully. ${inserted} institutes added, ${updated} updated.`,
      inserted,
      updated
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
