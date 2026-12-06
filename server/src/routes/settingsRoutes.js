const express = require('express');
const router = express.Router();
const { dbAsync } = require('../db/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../services/auditService');

function serializeSettings(settings) {
  return {
    id: settings.id,
    meetName: settings.meet_name,
    meetYear: settings.meet_year || '26-27',
    hostInstitute: settings.host_institute,
    meetDates: settings.meet_dates,
    meetVenue: settings.meet_venue,
    registrationDeadline: settings.registration_deadline,
    isRegistrationOpen: settings.is_registration_open === 1,
    relayRosterSize: settings.relay_roster_size,
    relayReserveSlots: settings.relay_reserve_slots,
    maxIndividualPerNit: settings.max_individual_per_nit,
    maxNonRelayPerCandidate: settings.max_non_relay_per_candidate,
    yogaMaxMenPerNit: settings.yoga_max_men_per_nit ?? 5,
    yogaMaxWomenPerNit: settings.yoga_max_women_per_nit ?? 5,
    notes: settings.notes,
    updatedAt: settings.updated_at
  };
}

/**
 * GET /api/settings
 * Fetch global + sport-specific meet settings
 */
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    if (!settings) {
      return res.status(404).json({ success: false, error: 'Settings not initialized.' });
    }

    res.json({
      success: true,
      settings: serializeSettings(settings)
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/settings
 * Update global meet settings (Main Admin & Sub-admin operational meet settings)
 */
router.put('/', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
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
      yogaMaxMenPerNit,
      yogaMaxWomenPerNit,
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

    if (yogaMaxMenPerNit !== undefined) {
      const val = parseInt(yogaMaxMenPerNit, 10);
      if (isNaN(val) || val < 0 || val > 100) {
        return res.status(400).json({ success: false, error: 'Yoga Men quota per NIT must be between 0 and 100.' });
      }
    }

    if (yogaMaxWomenPerNit !== undefined) {
      const val = parseInt(yogaMaxWomenPerNit, 10);
      if (isNaN(val) || val < 0 || val > 100) {
        return res.status(400).json({ success: false, error: 'Yoga Women quota per NIT must be between 0 and 100.' });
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
        yoga_max_men_per_nit = ?,
        yoga_max_women_per_nit = ?,
        notes = ?,
        updated_at = ?
       WHERE id = 1`,
      [
        meetName !== undefined ? meetName.trim() : existing.meet_name,
        meetYear !== undefined ? String(meetYear).trim() : (existing.meet_year || '26-27'),
        hostInstitute !== undefined ? hostInstitute.trim() : existing.host_institute,
        meetDates !== undefined ? meetDates.trim() : existing.meet_dates,
        meetVenue !== undefined ? meetVenue.trim() : existing.meet_venue,
        registrationDeadline || existing.registration_deadline,
        isRegistrationOpen !== undefined ? (isRegistrationOpen ? 1 : 0) : existing.is_registration_open,
        relayRosterSize !== undefined ? parseInt(relayRosterSize, 10) : existing.relay_roster_size,
        relayReserveSlots !== undefined ? parseInt(relayReserveSlots, 10) : existing.relay_reserve_slots,
        maxIndividualPerNit !== undefined ? parseInt(maxIndividualPerNit, 10) : existing.max_individual_per_nit,
        maxNonRelayPerCandidate !== undefined ? parseInt(maxNonRelayPerCandidate, 10) : existing.max_non_relay_per_candidate,
        yogaMaxMenPerNit !== undefined ? parseInt(yogaMaxMenPerNit, 10) : (existing.yoga_max_men_per_nit ?? 5),
        yogaMaxWomenPerNit !== undefined ? parseInt(yogaMaxWomenPerNit, 10) : (existing.yoga_max_women_per_nit ?? 5),
        notes !== undefined ? notes.trim() : existing.notes,
        now
      ]
    );

    const updated = await dbAsync.get('SELECT * FROM settings WHERE id = 1');

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'SETTINGS_UPDATED',
      targetType: 'settings',
      targetId: '1',
      details: {
        registrationDeadline: updated.registration_deadline,
        isRegistrationOpen: updated.is_registration_open === 1
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Meet settings updated successfully.',
      settings: serializeSettings(updated)
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/settings/athletics
 * Update only the 4 Athletics rules/limits inside the Athletics workspace (Admin & Sub-admin)
 */
router.put('/athletics', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const {
      maxIndividualPerNit,
      maxNonRelayPerCandidate,
      relayRosterSize,
      relayReserveSlots
    } = req.body;

    const existing = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Settings not found.' });
    }

    const nextMaxInd = maxIndividualPerNit !== undefined ? parseInt(maxIndividualPerNit, 10) : existing.max_individual_per_nit;
    const nextMaxNonRelay = maxNonRelayPerCandidate !== undefined ? parseInt(maxNonRelayPerCandidate, 10) : existing.max_non_relay_per_candidate;
    const nextRelayRoster = relayRosterSize !== undefined ? parseInt(relayRosterSize, 10) : existing.relay_roster_size;
    const nextRelayReserves = relayReserveSlots !== undefined ? parseInt(relayReserveSlots, 10) : existing.relay_reserve_slots;

    if (isNaN(nextMaxInd) || nextMaxInd < 1 || nextMaxInd > 20) {
      return res.status(400).json({ success: false, error: 'Max Per NIT (Indiv) must be between 1 and 20.' });
    }
    if (isNaN(nextMaxNonRelay) || nextMaxNonRelay < 1 || nextMaxNonRelay > 20) {
      return res.status(400).json({ success: false, error: 'Max Non-Relay / Candidate must be between 1 and 20.' });
    }
    if (isNaN(nextRelayRoster) || nextRelayRoster < 2 || nextRelayRoster > 12) {
      return res.status(400).json({ success: false, error: 'Relay Roster Size must be between 2 and 12.' });
    }
    if (isNaN(nextRelayReserves) || nextRelayReserves < 0 || nextRelayReserves > 10) {
      return res.status(400).json({ success: false, error: 'Relay Reserves must be between 0 and 10.' });
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      `UPDATE settings SET
        max_individual_per_nit = ?,
        max_non_relay_per_candidate = ?,
        relay_roster_size = ?,
        relay_reserve_slots = ?,
        updated_at = ?
       WHERE id = 1`,
      [nextMaxInd, nextMaxNonRelay, nextRelayRoster, nextRelayReserves, now]
    );

    const updated = await dbAsync.get('SELECT * FROM settings WHERE id = 1');

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'ATHLETICS_SETTINGS_UPDATED',
      targetType: 'settings',
      targetId: '1',
      details: {
        maxIndividualPerNit: nextMaxInd,
        maxNonRelayPerCandidate: nextMaxNonRelay,
        relayRosterSize: nextRelayRoster,
        relayReserveSlots: nextRelayReserves
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Athletics registration rules and limits updated successfully.',
      settings: serializeSettings(updated)
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/settings/yoga
 * Update separate Men and Women per-NIT Yoga quotas (Admin & Sub-admin)
 */
router.put('/yoga', authenticateToken, requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const { yogaMaxMenPerNit, yogaMaxWomenPerNit } = req.body;

    const existing = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Settings not found.' });
    }

    const nextMen = yogaMaxMenPerNit !== undefined ? parseInt(yogaMaxMenPerNit, 10) : (existing.yoga_max_men_per_nit ?? 5);
    const nextWomen = yogaMaxWomenPerNit !== undefined ? parseInt(yogaMaxWomenPerNit, 10) : (existing.yoga_max_women_per_nit ?? 5);

    if (isNaN(nextMen) || nextMen < 0 || nextMen > 100) {
      return res.status(400).json({ success: false, error: 'Max Yoga Men per NIT must be between 0 and 100.' });
    }
    if (isNaN(nextWomen) || nextWomen < 0 || nextWomen > 100) {
      return res.status(400).json({ success: false, error: 'Max Yoga Women per NIT must be between 0 and 100.' });
    }

    const now = new Date().toISOString();
    await dbAsync.run(
      'UPDATE settings SET yoga_max_men_per_nit = ?, yoga_max_women_per_nit = ?, updated_at = ? WHERE id = 1',
      [nextMen, nextWomen, now]
    );

    const updated = await dbAsync.get('SELECT * FROM settings WHERE id = 1');

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'YOGA_QUOTAS_UPDATED',
      targetType: 'settings',
      targetId: '1',
      details: { yogaMaxMenPerNit: nextMen, yogaMaxWomenPerNit: nextWomen },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Yoga participant quotas updated (Men: ${nextMen}/NIT, Women: ${nextWomen}/NIT).`,
      settings: serializeSettings(updated)
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
