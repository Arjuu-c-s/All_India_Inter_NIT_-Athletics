const express = require('express');
const router = express.Router();
const { stringify } = require('csv-stringify');
const config = require('../config');
const { dbAsync } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const {
  generateEventPdf,
  generateInstitutePdf,
  generateIdCardsPdf
} = require('../services/pdfService');
const {
  generateParticipantExcel,
  generateEventWiseExcel,
  generateInstituteWiseExcel
} = require('../services/excelService');
const { sortEvents } = require('../services/eventOrderService');

/**
 * Helper to fetch participants and their canonically sorted events for one NIT
 */
async function getInstituteParticipantsWithEvents(nitId) {
  const participants = await dbAsync.all(
    `SELECT * FROM participants
     WHERE nit_id = ?
     ORDER BY (chess_number IS NULL) ASC, chess_number ASC, gender ASC, name ASC, id ASC`,
    [nitId]
  );

  if (participants.length === 0) return [];

  const partIds = participants.map((p) => p.id);
  const placeholders = partIds.map(() => '?').join(',');
  const regRows = await dbAsync.all(
    `SELECT r.participant_id, r.is_reserve,
            e.id, e.name, e.category, e.type, e.display_order
     FROM registrations r
     JOIN events e ON r.event_id = e.id
     WHERE r.participant_id IN (${placeholders})`,
    partIds
  );

  const regMap = new Map();
  for (const row of regRows) {
    if (!regMap.has(row.participant_id)) {
      regMap.set(row.participant_id, []);
    }
    regMap.get(row.participant_id).push({
      id: row.id,
      name: row.name,
      category: row.category,
      type: row.type,
      display_order: row.display_order,
      is_reserve: row.is_reserve,
      isReserve: row.is_reserve === 1
    });
  }

  return participants.map((p) => ({
    ...p,
    hasPhoto: Boolean(p.photo_filename),
    events: sortEvents(regMap.get(p.id) || [])
  }));
}

/**
 * GET /api/reports/event/:eventId
 * JSON data for event-wise view
 */
router.get('/event/:eventId', authenticateToken, async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.eventId, 10);
    const event = await dbAsync.get('SELECT * FROM events WHERE id = ?', [eventId]);

    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    const participants = await dbAsync.all(
      `SELECT p.id as participant_id, p.name, p.gender, p.chess_number, p.athlete_id,
              n.id as nit_id, n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code,
              r.is_reserve, r.created_at as registered_at
       FROM registrations r
       JOIN participants p ON r.participant_id = p.id
       JOIN nits n ON r.nit_id = n.id
       WHERE r.event_id = ?
       ORDER BY (p.chess_number IS NULL) ASC, p.chess_number ASC, n.short_name ASC, p.name ASC`,
      [eventId]
    );

    res.json({
      success: true,
      event,
      count: participants.length,
      participants
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/event/:eventId/pdf
 * Download formatted vector PDF for selected event
 */
router.get('/event/:eventId/pdf', authenticateToken, async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.eventId, 10);
    const event = await dbAsync.get('SELECT * FROM events WHERE id = ?', [eventId]);

    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    const participants = await dbAsync.all(
      `SELECT p.id, p.name, p.gender, p.chess_number,
              n.name as nit_name, n.short_name as nit_short_name,
              r.is_reserve
       FROM registrations r
       JOIN participants p ON r.participant_id = p.id
       JOIN nits n ON r.nit_id = n.id
       WHERE r.event_id = ?
       ORDER BY (p.chess_number IS NULL) ASC, p.chess_number ASC, n.short_name ASC, p.name ASC`,
      [eventId]
    );

    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const pdfBuffer = await generateEventPdf({ event, participants, settings });

    const safeName = event.name.replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `Event_${safeName}_${event.category}_StartList.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/events/excel
 * Multi-sheet Event-Wise Excel Workbook (one worksheet per event in canonical order)
 */
router.get('/events/excel', authenticateToken, async (req, res, next) => {
  try {
    const allEvents = sortEvents(await dbAsync.all('SELECT * FROM events'));
    const allRegs = await dbAsync.all(
      `SELECT r.event_id, r.is_reserve,
              p.id, p.name, p.gender, p.chess_number,
              n.name as nit_name, n.short_name as nit_short_name
       FROM registrations r
       JOIN participants p ON r.participant_id = p.id
       JOIN nits n ON r.nit_id = n.id
       ORDER BY (p.chess_number IS NULL) ASC, p.chess_number ASC, n.short_name ASC, p.name ASC`
    );

    const regMap = new Map();
    for (const row of allRegs) {
      if (!regMap.has(row.event_id)) regMap.set(row.event_id, []);
      regMap.get(row.event_id).push(row);
    }

    const eventsWithParticipants = allEvents.map((event) => ({
      event,
      participants: regMap.get(event.id) || []
    }));

    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const xlsxBuffer = await generateEventWiseExcel({ eventsWithParticipants, settings });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="InterNIT_Event_Wise_StartLists.xlsx"'
    );
    res.setHeader('Content-Length', xlsxBuffer.length);
    res.send(xlsxBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/event/:eventId/excel
 * Single-event Excel workbook endpoint (optional convenience)
 */
router.get('/event/:eventId/excel', authenticateToken, async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.eventId, 10);
    const event = await dbAsync.get('SELECT * FROM events WHERE id = ?', [eventId]);
    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    const participants = await dbAsync.all(
      `SELECT p.id, p.name, p.gender, p.chess_number,
              n.name as nit_name, n.short_name as nit_short_name,
              r.is_reserve
       FROM registrations r
       JOIN participants p ON r.participant_id = p.id
       JOIN nits n ON r.nit_id = n.id
       WHERE r.event_id = ?
       ORDER BY (p.chess_number IS NULL) ASC, p.chess_number ASC, n.short_name ASC, p.name ASC`,
      [eventId]
    );

    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const xlsxBuffer = await generateEventWiseExcel({
      eventsWithParticipants: [{ event, participants }],
      settings
    });

    const safeName = event.name.replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `Event_${safeName}_${event.category}_StartList.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', xlsxBuffer.length);
    res.send(xlsxBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/institute/:nitId
 * JSON data for institute-wise participant view
 */
router.get('/institute/:nitId', authenticateToken, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);

    if (req.user.role === 'member' && req.user.nitId !== nitId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only view your own institute report.'
      });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const participants = await getInstituteParticipantsWithEvents(nitId);

    res.json({
      success: true,
      nit,
      count: participants.length,
      participants
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/institute/:nitId/pdf
 * Download formatted vector PDF for selected NIT
 */
router.get('/institute/:nitId/pdf', authenticateToken, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);

    if (req.user.role === 'member' && req.user.nitId !== nitId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only download your own institute report.'
      });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const participants = await getInstituteParticipantsWithEvents(nitId);
    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const pdfBuffer = await generateInstitutePdf({ nit, participants, settings });

    const safeNitCode = (nit.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `${safeNitCode}_Athletics_Entry_List.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/institutes/excel
 * Multi-sheet Institute-Wise Excel Workbook (one worksheet per institute).
 * Members are strictly scoped to their own institute.
 */
router.get('/institutes/excel', authenticateToken, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const requestedNitId = req.query.nitId ? parseInt(req.query.nitId, 10) : null;

    if (!isAdminOrSub && requestedNitId && requestedNitId !== req.user.nitId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only export your own institute report.'
      });
    }

    const targetNitId = isAdminOrSub ? requestedNitId : req.user.nitId;

    const nits = targetNitId
      ? await dbAsync.all('SELECT * FROM nits WHERE id = ?', [targetNitId])
      : await dbAsync.all('SELECT * FROM nits ORDER BY code ASC, name ASC');

    if (targetNitId && nits.length === 0) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const partSql = targetNitId
      ? `SELECT * FROM participants WHERE nit_id = ?
         ORDER BY (chess_number IS NULL) ASC, chess_number ASC, gender ASC, name ASC, id ASC`
      : `SELECT * FROM participants
         ORDER BY nit_id ASC, (chess_number IS NULL) ASC, chess_number ASC, gender ASC, name ASC, id ASC`;
    const participants = await dbAsync.all(partSql, targetNitId ? [targetNitId] : []);

    const regSql = targetNitId
      ? `SELECT r.participant_id, r.is_reserve, e.id, e.name, e.category, e.type, e.display_order
         FROM registrations r
         JOIN events e ON r.event_id = e.id
         WHERE r.nit_id = ?`
      : `SELECT r.participant_id, r.is_reserve, e.id, e.name, e.category, e.type, e.display_order
         FROM registrations r
         JOIN events e ON r.event_id = e.id`;
    const regRows = await dbAsync.all(regSql, targetNitId ? [targetNitId] : []);

    const eventsByParticipant = new Map();
    for (const row of regRows) {
      if (!eventsByParticipant.has(row.participant_id)) {
        eventsByParticipant.set(row.participant_id, []);
      }
      eventsByParticipant.get(row.participant_id).push({
        id: row.id,
        name: row.name,
        category: row.category,
        type: row.type,
        display_order: row.display_order,
        is_reserve: row.is_reserve,
        isReserve: row.is_reserve === 1
      });
    }

    const partsByNit = new Map();
    for (const p of participants) {
      if (!partsByNit.has(p.nit_id)) partsByNit.set(p.nit_id, []);
      partsByNit.get(p.nit_id).push({
        ...p,
        events: sortEvents(eventsByParticipant.get(p.id) || [])
      });
    }

    const institutesWithParticipants = nits.map((nit) => ({
      nit,
      participants: partsByNit.get(nit.id) || []
    }));

    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const xlsxBuffer = await generateInstituteWiseExcel({ institutesWithParticipants, settings });

    const filename = targetNitId
      ? `${(nits[0].code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_')}_Institute_Roster.xlsx`
      : 'InterNIT_Institute_Wise_Rosters.xlsx';

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', xlsxBuffer.length);
    res.send(xlsxBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/institute/:nitId/excel
 * Single-institute Excel workbook
 */
router.get('/institute/:nitId/excel', authenticateToken, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);

    if (req.user.role === 'member' && req.user.nitId !== nitId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only download your own institute report.'
      });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const participants = await getInstituteParticipantsWithEvents(nitId);
    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const xlsxBuffer = await generateInstituteWiseExcel({
      institutesWithParticipants: [{ nit, participants }],
      settings
    });

    const safeNitCode = (nit.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `${safeNitCode}_Athletics_Entry_List.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', xlsxBuffer.length);
    res.send(xlsxBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/institute/:nitId/idcards
 * Print-ready ID Cards PDF containing all participants for a selected institute
 */
router.get('/institute/:nitId/idcards', authenticateToken, async (req, res, next) => {
  try {
    const nitId = parseInt(req.params.nitId, 10);

    if (req.user.role === 'member' && req.user.nitId !== nitId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only download ID cards for your own institute.'
      });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
    if (!nit) {
      return res.status(404).json({ success: false, error: 'Institute not found.' });
    }

    const participants = await dbAsync.all(
      `SELECT * FROM participants
       WHERE nit_id = ?
       ORDER BY (chess_number IS NULL) ASC, chess_number ASC, gender ASC, name ASC, id ASC`,
      [nitId]
    );

    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
    const pdfBuffer = await generateIdCardsPdf({
      nit,
      participants,
      settings,
      photosDir: config.photosDir,
      logoPath: config.getOfficialLogoPath(),
      singleCard: false
    });

    const safeNitCode = (nit.code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `${safeNitCode}_ID_Cards.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/participant/:participantId/idcard
 * Individual ID Card PDF for a single participant
 */
router.get('/participant/:participantId/idcard', authenticateToken, async (req, res, next) => {
  try {
    const participantId = parseInt(req.params.participantId, 10);
    const participant = await dbAsync.get('SELECT * FROM participants WHERE id = ?', [participantId]);

    if (!participant) {
      return res.status(404).json({ success: false, error: 'Participant not found.' });
    }

    if (req.user.role === 'member' && req.user.nitId !== participant.nit_id) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only download ID cards for your own institute.'
      });
    }

    const nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [participant.nit_id]);
    const settings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');

    const pdfBuffer = await generateIdCardsPdf({
      nit,
      participants: [participant],
      settings,
      photosDir: config.photosDir,
      logoPath: config.getOfficialLogoPath(),
      singleCard: true
    });

    const safeName = participant.name.replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `ID_Card_${safeName}_${participant.id}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/export-excel
 * Participant Excel Export (.xlsx)
 * Strictly ONE row per unique participant ID and strictly the 7 specified columns:
 * Candidate Name, Institute, Event 1, Event 2, Event 3, Relay Event 1, Relay Event 2
 */
router.get('/export-excel', authenticateToken, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const targetNitId = isAdminOrSub ? (req.query.nitId ? parseInt(req.query.nitId, 10) : null) : req.user.nitId;

    const partSql = `
      SELECT p.id, p.name, p.gender, p.chess_number, p.nit_id,
             n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code
      FROM participants p
      JOIN nits n ON p.nit_id = n.id
      ${targetNitId ? 'WHERE p.nit_id = ?' : ''}
      ORDER BY n.short_name ASC, p.name ASC, p.id ASC
    `;
    const participants = await dbAsync.all(partSql, targetNitId ? [targetNitId] : []);

    const regSql = `
      SELECT r.participant_id, r.is_reserve,
             e.id as event_id, e.name, e.category, e.type, e.display_order
      FROM registrations r
      JOIN events e ON r.event_id = e.id
      ${targetNitId ? 'WHERE r.nit_id = ?' : ''}
    `;
    const regRows = await dbAsync.all(regSql, targetNitId ? [targetNitId] : []);

    // Group strictly by unique participant record ID
    const eventsByParticipantId = new Map();
    for (const row of regRows) {
      if (!eventsByParticipantId.has(row.participant_id)) {
        eventsByParticipantId.set(row.participant_id, []);
      }
      eventsByParticipantId.get(row.participant_id).push({
        id: row.event_id,
        name: row.name,
        category: row.category,
        type: row.type,
        display_order: row.display_order,
        isReserve: row.is_reserve === 1
      });
    }

    const uniqueParticipants = participants.map((p) => ({
      ...p,
      events: sortEvents(eventsByParticipantId.get(p.id) || [])
    }));

    const xlsxBuffer = await generateParticipantExcel({ participants: uniqueParticipants });

    let filename = 'InterNIT_Athletics_Participants.xlsx';
    if (targetNitId && participants.length > 0) {
      filename = `${(participants[0].nit_code || 'NIT').replace(/[^a-zA-Z0-9]/g, '_')}_Participants.xlsx`;
    }

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', xlsxBuffer.length);
    res.send(xlsxBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/export-csv
 * CSV export (legacy fallback, updated to Bib Number terminology)
 */
router.get('/export-csv', authenticateToken, async (req, res, next) => {
  try {
    const isAdminOrSub = ['admin', 'sub_admin'].includes(req.user.role);
    const targetNitId = isAdminOrSub ? req.query.nitId : req.user.nitId;

    let sql = `
      SELECT p.chess_number, p.name as candidate_name, p.gender, p.date_of_birth, p.athlete_id,
             n.code as nit_code, n.name as nit_name, n.short_name as nit_short_name, n.state,
             e.name as event_name, e.category as event_category, e.type as event_type,
             r.is_reserve, s.status as submission_status
      FROM participants p
      JOIN nits n ON p.nit_id = n.id
      LEFT JOIN registrations r ON p.id = r.participant_id
      LEFT JOIN events e ON r.event_id = e.id
      LEFT JOIN nit_submissions s ON n.id = s.nit_id
      WHERE 1=1
    `;
    const params = [];

    if (targetNitId) {
      sql += ' AND p.nit_id = ?';
      params.push(targetNitId);
    }

    sql += ' ORDER BY n.short_name ASC, p.name ASC, e.display_order ASC, e.name ASC';

    const rows = await dbAsync.all(sql, params);

    const csvData = rows.map((r, i) => [
      i + 1,
      r.chess_number || 'Unassigned',
      r.candidate_name,
      r.gender === 'M' ? 'Men' : 'Women',
      r.date_of_birth || '',
      r.athlete_id || '',
      r.nit_code,
      r.nit_short_name,
      r.state,
      r.event_name || 'No Event',
      r.event_category || '',
      r.event_type || '',
      r.is_reserve === 1 ? 'Reserve' : (r.event_name ? 'Runner' : ''),
      r.submission_status || 'draft'
    ]);

    const headers = [
      'Sl No',
      'Bib Number',
      'Candidate Name',
      'Gender',
      'Date of Birth',
      'Athlete ID',
      'Institute Code',
      'Institute Name',
      'State',
      'Event Name',
      'Event Category',
      'Event Type',
      'Relay Role',
      'Institute Submission Status'
    ];

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="InterNIT_Athletics_Registrations.csv"');

    stringify([headers, ...csvData], (err, output) => {
      if (err) return next(err);
      res.send(output);
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
