const { dbAsync } = require('../db/database');
const { validateEventEligibility } = require('./eventOrderService');

/**
 * Check if the registration window is active for NIT members.
 * Admins are permitted to make administrative corrections after deadline.
 */
async function checkRegistrationWindow(isAdmin = false) {
  const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
  if (!settings) {
    throw new Error('Meet settings not configured.');
  }

  if (isAdmin) {
    return { isOpen: true, settings };
  }

  // Check manual lock
  if (!settings.is_registration_open) {
    return {
      isOpen: false,
      reason: 'Registration has been closed by the Meet Organizers (Admin).',
      settings
    };
  }

  // Check deadline
  const now = new Date();
  const deadline = new Date(settings.registration_deadline);

  if (now > deadline) {
    return {
      isOpen: false,
      reason: `Registration deadline passed on ${deadline.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. Registrations are now locked.`,
      settings
    };
  }

  return { isOpen: true, settings };
}

/**
 * Validate registering a candidate into an event.
 * Enforces:
 * 1. Gender compatibility (M/F)
 * 2. NIT limit: max individual participants per event per NIT
 * 3. Candidate limit: max non-relay events per candidate
 * 4. Relay team size: exact 6 equal team members (no reserve distinction)
 * 5. No duplicate candidate in the same event
 */
async function validateCandidateEventRegistration({
  nitId,
  participantId,
  eventId,
  isUpdate = false,
  isAdmin = false
}) {
  const { isOpen, reason, settings } = await checkRegistrationWindow(isAdmin);
  if (!isOpen) {
    return { valid: false, error: reason };
  }

  // Fetch participant
  const participant = await dbAsync.get('SELECT * FROM participants WHERE id = ?', [participantId]);
  if (!participant) {
    return { valid: false, error: 'Participant not found.' };
  }

  // Verify participant belongs to this NIT
  if (participant.nit_id !== nitId) {
    return { valid: false, error: 'Unauthorized: Participant does not belong to this NIT.' };
  }

  // Fetch event
  const event = await dbAsync.get('SELECT * FROM events WHERE id = ?', [eventId]);
  if (!event) {
    return { valid: false, error: 'Event not found.' };
  }

  // 1. Gender & Category Eligibility Check
  if (participant.gender !== event.category) {
    return {
      valid: false,
      error: `Gender mismatch: Candidate "${participant.name}" (${participant.gender === 'M' ? 'Male' : 'Female'}) cannot enter ${event.name} (${event.category === 'M' ? 'Men' : 'Women'}).`
    };
  }

  const eligibility = validateEventEligibility(event.name, participant.gender);
  if (!eligibility.valid) {
    return { valid: false, error: eligibility.error };
  }

  // Check existing registration in this exact event
  const existingEntry = await dbAsync.get(
    'SELECT * FROM registrations WHERE participant_id = ? AND event_id = ?',
    [participantId, eventId]
  );
  if (existingEntry && !isUpdate) {
    return {
      valid: false,
      error: `Duplicate entry: Candidate "${participant.name}" is already registered in "${event.name}".`
    };
  }

  // 2. Individual Event Rules
  if (event.type === 'individual') {
    // Check non-relay event limit for candidate from settings (single source of truth)
    const candidateIndividualEntries = await dbAsync.all(
      `SELECT r.id, e.name FROM registrations r
       JOIN events e ON r.event_id = e.id
       WHERE r.participant_id = ? AND e.type = 'individual' AND e.id != ?`,
      [participantId, eventId]
    );

    const parsedMaxNonRelay = Number(settings.max_non_relay_per_candidate);
    const maxNonRelay = Number.isFinite(parsedMaxNonRelay) && parsedMaxNonRelay >= 1 ? parsedMaxNonRelay : 3;
    if (candidateIndividualEntries.length >= maxNonRelay) {
      const registeredNames = candidateIndividualEntries.map(e => e.name).join(', ');
      return {
        valid: false,
        error: `Candidate event limit exceeded: "${participant.name}" is already registered in ${candidateIndividualEntries.length} individual event(s) (${registeredNames}). Maximum allowed is ${maxNonRelay} non-relay event(s).`
      };
    }

    // Check NIT limit: max per NIT in this individual event from settings
    const nitEventEntries = await dbAsync.all(
      `SELECT r.id, p.name FROM registrations r
       JOIN participants p ON r.participant_id = p.id
       WHERE r.nit_id = ? AND r.event_id = ? AND r.participant_id != ?`,
      [nitId, eventId, participantId]
    );

    const parsedMaxPerNit = Number(settings.max_individual_per_nit);
    const maxPerNit = Number.isFinite(parsedMaxPerNit) && parsedMaxPerNit >= 1 ? parsedMaxPerNit : 2;
    if (nitEventEntries.length >= maxPerNit) {
      const existingNames = nitEventEntries.map(p => p.name).join(', ');
      return {
        valid: false,
        error: `Institute quota reached: Your NIT already has ${nitEventEntries.length} participant(s) registered for "${event.name}" (${existingNames}). Maximum allowed is ${maxPerNit} per individual event.`
      };
    }
  }

  // 3. Relay Event Rules: 4 to 6 equal athletes per NIT per relay team (no reserves)
  if (event.type === 'relay') {
    const maxRelayTeamSize = 6;

    const existingRelayTeam = await dbAsync.all(
      `SELECT r.*, p.name FROM registrations r
       JOIN participants p ON r.participant_id = p.id
       WHERE r.nit_id = ? AND r.event_id = ? AND r.participant_id != ?`,
      [nitId, eventId, participantId]
    );

    if (existingRelayTeam.length >= maxRelayTeamSize) {
      return {
        valid: false,
        error: `Relay team full: "${event.name}" already has ${maxRelayTeamSize} participants registered for your NIT. A relay team must have at least 4 and at most ${maxRelayTeamSize} equal members.`
      };
    }
  }

  return { valid: true, settings };
}

module.exports = {
  checkRegistrationWindow,
  validateCandidateEventRegistration
};
