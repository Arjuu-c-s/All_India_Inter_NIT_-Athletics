const express = require('express');
const router = express.Router();
const { dbAsync } = require('../db/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../services/auditService');

/**
 * GET /api/settings
 * Fetch meet settings
 */
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    if (!settings) {
      return res.status(404).json({ success: false, error: 'Settings not initialized.' });
    }

    res.json({
      success: true,
      settings: {
        id: settings.id,
        meetName: settings.meet_name,
        meetYear: settings.meet_year || '2026',
        hostInstitute: settings.host_institute,
        meetDates: settings.meet_dates,
        meetVenue: settings.meet_venue,
        registrationDeadline: settings.registration_deadline,
        isRegistrationOpen: settings.is_registration_open === 1,
        relayRosterSize: settings.relay_roster_size,
        relayReserveSlots: settings.relay_reserve_slots,
        maxIndividualPerNit: settings.max_individual_per_nit,
        maxNonRelayPerCandidate: settings.max_non_relay_per_candidate,
        notes: settings.notes,
        updatedAt: settings.updated_at
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/settings
 * Update meet settings (Admin only)
 */
router.put('/', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const {
      meetName,
      meetYear,
      hostInstitute,
      meetDates,
      meetVenue,
      registrationDeadline,
      isRegistrationOpen,
      relayRosterSize,
      relayReserveSlots,
      maxIndividualPerNit,
      maxNonRelayPerCandidate,
      notes
    } = req.body;

    const existing = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Settings not found.' });
    }

    if (registrationDeadline) {
      const parsedDate = new Date(registrationDeadline);
      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({ success: false, error: 'Invalid ISO date string for registration deadline.' });
      }
    }

    if (maxNonRelayPerCandidate !== undefined) {
      const val = parseInt(maxNonRelayPerCandidate, 10);
      if (isNaN(val) || val < 1 || val > 20) {
        return res.status(400).json({ success: false, error: 'Max non-relay events per candidate must be between 1 and 20.' });
      }
    }

    if (maxIndividualPerNit !== undefined) {
      const val = parseInt(maxIndividualPerNit, 10);
      if (isNaN(val) || val < 1 || val > 20) {
        return res.status(400).json({ success: false, error: 'Max participants per NIT per event must be between 1 and 20.' });
      }
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      `UPDATE settings SET
        meet_name = ?,
        meet_year = ?,
        host_institute = ?,
        meet_dates = ?,
        meet_venue = ?,
        registration_deadline = ?,
        is_registration_open = ?,
        relay_roster_size = ?,
        relay_reserve_slots = ?,
        max_individual_per_nit = ?,
        max_non_relay_per_candidate = ?,
        notes = ?,
        updated_at = ?
       WHERE id = 1`,
      [
        meetName !== undefined ? meetName.trim() : existing.meet_name,
        meetYear !== undefined ? String(meetYear).trim() : (existing.meet_year || '2026'),
        hostInstitute !== undefined ? hostInstitute.trim() : existing.host_institute,
        meetDates !== undefined ? meetDates.trim() : existing.meet_dates,
        meetVenue !== undefined ? meetVenue.trim() : existing.meet_venue,
        registrationDeadline || existing.registration_deadline,
        isRegistrationOpen !== undefined ? (isRegistrationOpen ? 1 : 0) : existing.is_registration_open,
        relayRosterSize !== undefined ? parseInt(relayRosterSize, 10) : existing.relay_roster_size,
        relayReserveSlots !== undefined ? parseInt(relayReserveSlots, 10) : existing.relay_reserve_slots,
        maxIndividualPerNit !== undefined ? parseInt(maxIndividualPerNit, 10) : existing.max_individual_per_nit,
        maxNonRelayPerCandidate !== undefined ? parseInt(maxNonRelayPerCandidate, 10) : existing.max_non_relay_per_candidate,
        notes !== undefined ? notes.trim() : existing.notes,
        now
      ]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: 'SETTINGS_UPDATED',
      targetType: 'settings',
      targetId: '1',
      details: {
        registrationDeadline: registrationDeadline || existing.registration_deadline,
        isRegistrationOpen: isRegistrationOpen !== undefined ? isRegistrationOpen : existing.is_registration_open === 1,
        relayRosterSize: relayRosterSize || existing.relay_roster_size,
        relayReserveSlots: relayReserveSlots || existing.relay_reserve_slots
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Meet settings and deadline updated successfully.'
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
