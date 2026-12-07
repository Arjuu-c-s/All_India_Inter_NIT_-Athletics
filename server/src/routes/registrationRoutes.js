const express = require('express');
const router = express.Router();
const { dbAsync } = require('../db/database');
const { authenticateToken, requireRole, requireNitAccess } = require('../middleware/auth');
const { checkRegistrationWindow } = require('../services/validationService');
const { recordAudit } = require('../services/auditService');
const { sortEvents } = require('../services/eventOrderService');

/**
 * GET /api/registrations/summary/:nitId
 * Complete status summary for an institute's meet delegation
 */
router.get('/summary/:nitId', authenticateToken, requireNitAccess, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const submission = await dbAsync.get('SELECT * FROM nit_submissions WHERE nit_id = ?', [nitId]);

    const participants = await dbAsync.all(
      'SELECT * FROM participants WHERE nit_id = ? ORDER BY name ASC',
      [nitId]
    );

    const participantIds = participants.map(p => p.id);
    const eventMap = {};
    if (participantIds.length > 0) {
      const placeholders = participantIds.map(() => '?').join(',');
      const regRows = await dbAsync.all(
        `SELECT r.participant_id, r.event_id, r.is_reserve,
                e.id, e.name, e.category, e.type, e.display_order
         FROM registrations r
         JOIN events e ON r.event_id = e.id
         WHERE r.participant_id IN (${placeholders})`,
        participantIds
      );

      for (const row of regRows) {
        if (!eventMap[row.participant_id]) eventMap[row.participant_id] = [];
        eventMap[row.participant_id].push({
          id: row.event_id,
          eventId: row.event_id,
          name: row.name,
          category: row.category,
          type: row.type,
          display_order: row.display_order,
          isReserve: false
        });
      }
    }

    const parsedMaxNonRelay = Number(settings.max_non_relay_per_candidate);
    const maxNonRelay = Number.isFinite(parsedMaxNonRelay) && parsedMaxNonRelay >= 1 ? parsedMaxNonRelay : 3;

    const enrichedParticipants = participants.map((p) => {
      const sortedEvs = sortEvents(eventMap[p.id] || []);
      const individualCount = sortedEvs.filter(e => e.type === 'individual').length;
      const relayCount = sortedEvs.filter(e => e.type === 'relay').length;
      const eventNames = sortedEvs
        .map(e => e.name)
        .join(', ');

      return {
        ...p,
        hasPhoto: Boolean(p.photo_filename),
        events: sortedEvs,
        individual_count: individualCount,
        relay_count: relayCount,
        event_names: eventNames,
        maxNonRelay,
        isNearLimit: maxNonRelay > 1 && individualCount === maxNonRelay - 1,
        isAtLimit: individualCount >= maxNonRelay
      };
    });

    const rawOfficials = await dbAsync.all(
      "SELECT * FROM sport_officials WHERE nit_id = ? AND sport = 'athletics' ORDER BY CASE WHEN role = 'manager' THEN 0 ELSE 1 END, name ASC",
      [nitId]
    );
    const officials = rawOfficials.map(o => ({
      ...o,
      hasPhoto: Boolean(o.photo_filename)
    }));

    // Summarize relay team progress (4 to 6 equal athletes required per entered relay team)
    const relayTeamCounts = await dbAsync.all(
      `SELECT e.id as eventId, e.name, e.category, COUNT(r.id) as memberCount
       FROM registrations r
       JOIN events e ON r.event_id = e.id
       WHERE r.nit_id = ? AND e.type = 'relay'
       GROUP BY e.id, e.name, e.category`,
      [nitId]
    );
    const relayTeams = relayTeamCounts.map((t) => ({
      eventId: t.eventId,
      name: t.name,
      category: t.category,
      memberCount: t.memberCount,
      minCount: 4,
      maxCount: 6,
      isComplete: t.memberCount >= 4 && t.memberCount <= 6
    }));

    const totalAthletes = enrichedParticipants.length;
    const maleAthletes = enrichedParticipants.filter(p => p.gender === 'M').length;
    const femaleAthletes = enrichedParticipants.filter(p => p.gender === 'F').length;
    const totalEntries = await dbAsync.get('SELECT COUNT(*) as count FROM registrations WHERE nit_id = ?', [nitId]);

    res.json({
      success: true,
      nit,
      settings: {
        meetName: settings.meet_name,
        meetYear: settings.meet_year || '2026-27',
        registrationDeadline: settings.registration_deadline,
        isRegistrationOpen: settings.is_registration_open === 1,
        maxIndividualPerNit: settings.max_individual_per_nit,
        maxNonRelayPerCandidate: maxNonRelay,
        relayRosterSize: 6,
        relayMinTeamSize: 4,
        relayMaxTeamSize: 6
      },
      submission: submission || { status: 'draft' },
      stats: {
        totalAthletes,
        maleAthletes,
        femaleAthletes,
        totalEntries: totalEntries.count,
        managerCount: officials.filter(o => o.role === 'manager').length,
        staffCount: officials.filter(o => o.role === 'staff').length
      },
      relayTeams,
      participants: enrichedParticipants,
      officials
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/registrations/submit/:nitId
 * Final submission of registration by NIT member or Admin/Sub-admin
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

    // Require at least one participant
    const athleteCount = await dbAsync.get('SELECT COUNT(*) as count FROM participants WHERE nit_id = ?', [nitId]);
    if (athleteCount.count === 0) {
      return res.status(400).json({
        success: false,
        error: 'Cannot submit an empty roster. Please add at least one candidate before submitting.'
      });
    }

    // Require any entered relay teams to have between 4 and 6 equal athletes
    const relayTeamCounts = await dbAsync.all(
      `SELECT e.name, e.category, COUNT(r.id) as memberCount
       FROM registrations r
       JOIN events e ON r.event_id = e.id
       WHERE r.nit_id = ? AND e.type = 'relay'
       GROUP BY e.id, e.name, e.category
       HAVING COUNT(r.id) < 4 OR COUNT(r.id) > 6`,
      [nitId]
    );
    if (relayTeamCounts.length > 0) {
      const details = relayTeamCounts
        .map((t) => `${t.name} (${t.category === 'M' ? 'Men' : 'Women'}: ${t.memberCount}, required: 4–6)`)
        .join('; ');
      return res.status(400).json({
        success: false,
        error: `Each relay team must have at least 4 and at most 6 athletes before submitting. Invalid relay team(s): ${details}.`
      });
    }

    // Require exactly one complete Athletics Manager and complete Staff records
    const officials = await dbAsync.all(
      "SELECT * FROM sport_officials WHERE nit_id = ? AND sport = 'athletics'",
      [nitId]
    );
    const managers = officials.filter(o => o.role === 'manager');
    if (managers.length !== 1) {
      return res.status(400).json({
        success: false,
        error: 'Each NIT must have exactly one Athletics Manager (with name, phone number, and photo) before submitting final entry.'
      });
    }
    const incompleteOfficial = officials.find(
      o => !String(o.name || '').trim() || !String(o.phone || '').trim() || !String(o.photo_filename || '').trim()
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
      `INSERT INTO nit_submissions (nit_id, status, submitted_at, submitted_by, updated_at)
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
      action: 'REGISTRATION_SUBMITTED',
      targetType: 'nit_submission',
      targetId: nitId,
      details: {
        nit: nit ? nit.short_name : nitId,
        athleteCount: athleteCount.count,
        submittedByAdmin: isAdminOrSub
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Registration entries for ${nit ? nit.short_name : 'your institute'} submitted successfully. Your entries are now officially recorded for the Meet.`,
      status: 'submitted',
      submittedAt: now
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/registrations/unlock/:nitId
 * Admin or Sub-admin unlocks a submitted registration back to 'draft'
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
      `UPDATE nit_submissions SET status = 'draft', admin_notes = ?, updated_at = ? WHERE nit_id = ?`,
      [reason || 'Unlocked by Meet Admin for corrections', now, nitId]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'REGISTRATION_UNLOCKED',
      targetType: 'nit_submission',
      targetId: nitId,
      details: {
        nit: nit.short_name,
        reason: reason || 'Unlocked for corrections'
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Registration for ${nit.short_name} has been unlocked back to Draft mode.`
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
