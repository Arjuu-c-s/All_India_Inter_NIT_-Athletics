const express = require('express');
const router = express.Router();
const { dbAsync } = require('../db/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../services/auditService');
const { sortEvents, validateEventEligibility } = require('../services/eventOrderService');

async function syncEventDisplayOrders() {
  const all = await dbAsync.all('SELECT * FROM events');
  const sorted = sortEvents(all);
  for (let i = 0; i < sorted.length; i++) {
    await dbAsync.run('UPDATE events SET display_order = ? WHERE id = ?', [i + 1, sorted[i].id]);
  }
}

/**
 * GET /api/events
 * List all events sorted in canonical athletics meet order
 */
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const { category, type } = req.query;
    let sql = `
      SELECT e.*,
             COUNT(r.id) as registered_count,
             COUNT(DISTINCT r.nit_id) as participating_nits_count
      FROM events e
      LEFT JOIN registrations r ON e.id = r.event_id
      WHERE 1=1
    `;
    const params = [];

    if (category && ['M', 'F'].includes(category)) {
      sql += ' AND e.category = ?';
      params.push(category);
    }
    if (type && ['individual', 'relay'].includes(type)) {
      sql += ' AND e.type = ?';
      params.push(type);
    }

    sql += ' GROUP BY e.id';

    const events = await dbAsync.all(sql, params);
    res.json({ success: true, events: sortEvents(events) });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/events/:id
 * Get single event details with participant list
 */
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.id, 10);
    const event = await dbAsync.get('SELECT * FROM events WHERE id = ?', [eventId]);

    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    // Fetch participating candidates
    const participants = await dbAsync.all(
      `SELECT p.id as participant_id, p.name, p.gender, p.chess_number,
              n.id as nit_id, n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code,
              r.is_reserve, r.created_at as registered_at
       FROM registrations r
       JOIN participants p ON r.participant_id = p.id
       JOIN nits n ON r.nit_id = n.id
       WHERE r.event_id = ?
       ORDER BY n.short_name ASC, p.name ASC`,
      [eventId]
    );

    res.json({ success: true, event, participants });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/events
 * Create a new event (Admin or Sub-admin)
 */
router.post('/', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const { name, category, type, notes } = req.body;

    if (!name || !category || !type) {
      return res.status(400).json({
        success: false,
        error: 'Event Name, Category (M or F), and Type (individual or relay) are required.'
      });
    }

    if (!['M', 'F'].includes(category)) {
      return res.status(400).json({ success: false, error: 'Category must be M (Men) or F (Women).' });
    }

    if (!['individual', 'relay'].includes(type)) {
      return res.status(400).json({ success: false, error: 'Type must be "individual" or "relay".' });
    }

    const eligibility = validateEventEligibility(name, category);
    if (!eligibility.valid) {
      return res.status(400).json({ success: false, error: eligibility.error });
    }

    const existing = await dbAsync.get(
      'SELECT id FROM events WHERE LOWER(name) = LOWER(?) AND category = ?',
      [name.trim(), category]
    );
    if (existing) {
      return res.status(400).json({
        success: false,
        error: `Event "${name}" for category ${category === 'M' ? 'Men' : 'Women'} already exists.`
      });
    }

    const now = new Date().toISOString();

    const result = await dbAsync.run(
      `INSERT INTO events (name, category, type, notes, display_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
      [name.trim(), category, type, notes ? notes.trim() : null, now, now]
    );

    await syncEventDisplayOrders();

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'EVENT_CREATED',
      targetType: 'event',
      targetId: result.lastID,
      details: { name: name.trim(), category, type },
      ipAddress: req.ip
    });

    res.status(201).json({
      success: true,
      message: `Event "${name} (${category})" created successfully.`,
      eventId: result.lastID
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/events/:id
 * Edit an event (Admin or Sub-admin)
 */
router.put('/:id', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.id, 10);
    const { name, category, type, notes } = req.body;

    const existing = await dbAsync.get('SELECT * FROM events WHERE id = ?', [eventId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    const nextName = name ? name.trim() : existing.name;
    const nextCategory = category || existing.category;
    const nextType = type || existing.type;

    const eligibility = validateEventEligibility(nextName, nextCategory);
    if (!eligibility.valid) {
      return res.status(400).json({ success: false, error: eligibility.error });
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      `UPDATE events SET name = ?, category = ?, type = ?, notes = ?, updated_at = ? WHERE id = ?`,
      [
        nextName,
        nextCategory,
        nextType,
        notes !== undefined ? (notes ? notes.trim() : null) : existing.notes,
        now,
        eventId
      ]
    );

    await syncEventDisplayOrders();

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'EVENT_UPDATED',
      targetType: 'event',
      targetId: eventId,
      details: { name: nextName, category: nextCategory, type: nextType },
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Event updated successfully.' });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/events/:id
 * Delete an event (Admin or Sub-admin, only if no registrations exist)
 */
router.delete('/:id', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.id, 10);
    const existing = await dbAsync.get('SELECT * FROM events WHERE id = ?', [eventId]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    const regCount = await dbAsync.get('SELECT COUNT(*) as count FROM registrations WHERE event_id = ?', [eventId]);
    if (regCount.count > 0) {
      return res.status(400).json({
        success: false,
        error: `Cannot delete event: There are currently ${regCount.count} athlete registration(s) in this event.`
      });
    }

    await dbAsync.run('DELETE FROM events WHERE id = ?', [eventId]);
    await syncEventDisplayOrders();

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'EVENT_DELETED',
      targetType: 'event',
      targetId: eventId,
      details: { eventName: existing.name, category: existing.category },
      ipAddress: req.ip
    });

    res.json({ success: true, message: `Event "${existing.name}" deleted.` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
