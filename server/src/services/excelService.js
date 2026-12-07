const ExcelJS = require('exceljs');
const { sortEvents } = require('./eventOrderService');

const MASTHEAD_LINE_1 = 'NIT CALICUT';
const MASTHEAD_LINE_2 = 'All India Inter NIT Calicut 26-27';
const MASTHEAD_LINE_3 = 'February 9 to 11';

/**
 * Add the shared three-line masthead to every worksheet without extra report titles above or below.
 */
function addExcelMasthead(sheet, colSpan = 4, accentHex = 'FF0F273D') {
  const r1 = sheet.addRow([MASTHEAD_LINE_1]);
  sheet.mergeCells(r1.number, 1, r1.number, colSpan);
  r1.getCell(1).font = { bold: true, size: 9, color: { argb: 'FF475569' } };
  r1.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  r1.height = 16;

  const r2 = sheet.addRow([MASTHEAD_LINE_2]);
  sheet.mergeCells(r2.number, 1, r2.number, colSpan);
  r2.getCell(1).font = { bold: true, size: 13, color: { argb: accentHex } };
  r2.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  r2.height = 22;

  const r3 = sheet.addRow([MASTHEAD_LINE_3]);
  sheet.mergeCells(r3.number, 1, r3.number, colSpan);
  r3.getCell(1).font = { bold: true, size: 10, color: { argb: 'FF1E3A8A' } };
  r3.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  r3.getCell(1).border = {
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } }
  };
  r3.height = 18;
}

/**
 * Create a safe, unique Excel worksheet name (<= 31 chars, no invalid characters).
 */
function makeUniqueSheetName(rawName, usedNames) {
  const cleaned = (rawName || 'Sheet')
    .replace(/[*?:\\/[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let candidate = cleaned.slice(0, 31).trim() || 'Sheet';
  let counter = 2;

  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    const maxBase = 31 - suffix.length;
    candidate = `${cleaned.slice(0, maxBase).trim()}${suffix}`;
    counter++;
  }

  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function styleHeaderRow(row, fillHex = 'FF0F273D') {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: fillHex }
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF1E293B' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
  });
}

function styleDataRow(row, index) {
  row.height = 20;
  const bgHex = index % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { size: 10, color: { argb: 'FF1E293B' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgHex }
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
    };
  });
}

/**
 * Shared helper to split a participant's registered events into:
 * [Event 1, Event 2, Event 3, Relay Event 1, Relay Event 2]
 * with >3 non-relay events semicolon-joined in Event 3 and >2 relay events semicolon-joined in Relay Event 2.
 * All relay team members are equal (no Reserve designation).
 */
function formatParticipantEventCells(events = []) {
  const sortedEvents = sortEvents(events || []);
  const indNames = sortedEvents
    .filter((e) => e.type === 'individual')
    .map((e) => e.name);
  const relayNames = sortedEvents
    .filter((e) => e.type === 'relay')
    .map((e) => e.name);

  const event1 = indNames[0] || '';
  const event2 = indNames[1] || '';
  const event3 = indNames.length > 3 ? indNames.slice(2).join('; ') : (indNames[2] || '');

  const relay1 = relayNames[0] || '';
  const relay2 = relayNames.length > 2 ? relayNames.slice(1).join('; ') : (relayNames[1] || '');

  return [event1, event2, event3, relay1, relay2];
}

/**
 * Build exactly 7-column rows (one row per unique participant ID)
 * Columns: Candidate Name, Institute, Event 1, Event 2, Event 3, Relay Event 1, Relay Event 2
 */
function buildParticipantExportRows(participants = []) {
  return participants.map((p) => {
    const [event1, event2, event3, relay1, relay2] = formatParticipantEventCells(p.events || []);
    return [
      p.name || '',
      p.nit_short_name || p.nit_name || '',
      event1,
      event2,
      event3,
      relay1,
      relay2
    ];
  });
}

const PARTICIPANT_EXPORT_HEADERS = [
  'Candidate Name',
  'Institute',
  'Event 1',
  'Event 2',
  'Event 3',
  'Relay Event 1',
  'Relay Event 2'
];

/**
 * Generate Participant Excel Export (.xlsx)
 * Includes the shared three-line masthead and strictly the 7 specified columns.
 */
async function generateParticipantExcel({ participants }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'All India Inter NIT Athletics & Yoga 2026-27';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Participants', {
    views: [{ state: 'frozen', ySplit: 5 }]
  });

  sheet.columns = [
    { key: 'name', width: 28 },
    { key: 'institute', width: 28 },
    { key: 'event1', width: 22 },
    { key: 'event2', width: 22 },
    { key: 'event3', width: 30 },
    { key: 'relay1', width: 22 },
    { key: 'relay2', width: 28 }
  ];

  addExcelMasthead(sheet, 7, 'FF0F273D');
  const spacer = sheet.addRow([]);
  spacer.height = 8;

  const headerRow = sheet.addRow(PARTICIPANT_EXPORT_HEADERS);
  styleHeaderRow(headerRow);

  const rows = buildParticipantExportRows(participants);
  rows.forEach((rowVals, idx) => {
    const row = sheet.addRow(rowVals);
    styleDataRow(row, idx);
  });

  return workbook.xlsx.writeBuffer();
}

/**
 * Generate Event-Wise Excel Workbook (.xlsx)
 * One workbook containing a separate worksheet for each event, each with the 3-line masthead.
 */
async function generateEventWiseExcel({ eventsWithParticipants }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'All India Inter NIT Athletics & Yoga 2026-27';
  workbook.created = new Date();

  const usedNames = new Set();

  if (!eventsWithParticipants || eventsWithParticipants.length === 0) {
    const emptySheet = workbook.addWorksheet('Events');
    addExcelMasthead(emptySheet, 4, 'FF0F273D');
    emptySheet.addRow(['No events configured.']);
    return workbook.xlsx.writeBuffer();
  }

  for (const item of eventsWithParticipants) {
    const { event, participants } = item;
    const catLabel = event.category === 'M' ? 'Men' : 'Women';
    const rawSheetName = `${event.name} (${event.category})`;
    const sheetName = makeUniqueSheetName(rawSheetName, usedNames);

    const sheet = workbook.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 6 }]
    });

    const isRelay = event.type === 'relay';
    sheet.columns = [
      { width: 9 },
      { width: 18 },
      { width: 30 },
      { width: 42 }
    ];

    addExcelMasthead(sheet, 4, 'FF0F273D');

    const metaRow = sheet.addRow([
      `Event: ${event.name}  |  Category: ${catLabel}  |  Type: ${isRelay ? 'Relay' : 'Individual'}  |  Entries: ${participants.length}`
    ]);
    sheet.mergeCells(metaRow.number, 1, metaRow.number, 4);
    metaRow.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
    metaRow.height = 18;

    const spacer = sheet.addRow([]);
    spacer.height = 6;

    const headerRow = sheet.addRow(['Sl. No.', 'Bib Number', 'Candidate Name', 'Institute']);
    styleHeaderRow(headerRow);

    if (participants.length === 0) {
      const emptyRow = sheet.addRow(['—', '—', 'No participants registered for this event yet.', '']);
      emptyRow.font = { italic: true, color: { argb: 'FF64748B' } };
    } else {
      participants.forEach((p, idx) => {
        const vals = [
          idx + 1,
          p.chess_number || 'Unassigned',
          p.name || '',
          p.nit_short_name || p.nit_name || ''
        ];
        const r = sheet.addRow(vals);
        styleDataRow(r, idx);
        r.getCell(2).font = {
          bold: Boolean(p.chess_number),
          italic: !p.chess_number,
          color: { argb: p.chess_number ? 'FF0F273D' : 'FFB91C1C' },
          size: 10
        };
      });
    }
  }

  return workbook.xlsx.writeBuffer();
}

/**
 * Generate Institute-Wise Athletics Excel Workbook (.xlsx)
 * Strictly ONE row per unique participant with separate columns:
 * Event 1, Event 2, Event 3, Relay Event 1, Relay Event 2.
 * Includes the shared three-line masthead on every worksheet.
 */
async function generateInstituteWiseExcel({ institutesWithParticipants }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'All India Inter NIT Athletics & Yoga 2026-27';
  workbook.created = new Date();

  const usedNames = new Set();

  if (!institutesWithParticipants || institutesWithParticipants.length === 0) {
    const emptySheet = workbook.addWorksheet('Institutes');
    addExcelMasthead(emptySheet, 11, 'FF0F273D');
    emptySheet.addRow(['No institutes found.']);
    return workbook.xlsx.writeBuffer();
  }

  for (const item of institutesWithParticipants) {
    const { nit, participants } = item;
    const rawSheetName = nit.short_name ? `${nit.code} - ${nit.short_name}` : (nit.name || nit.code);
    const sheetName = makeUniqueSheetName(rawSheetName, usedNames);

    const sheet = workbook.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 6 }]
    });

    sheet.columns = [
      { width: 9 },   // Sl. No.
      { width: 16 },  // Bib Number
      { width: 26 },  // Candidate Name
      { width: 24 },  // Institute
      { width: 11 },  // Category
      { width: 22 },  // Institute ID / Roll No
      { width: 20 },  // Event 1
      { width: 20 },  // Event 2
      { width: 26 },  // Event 3
      { width: 22 },  // Relay Event 1
      { width: 26 }   // Relay Event 2
    ];

    const maleCount = participants.filter((p) => p.gender === 'M').length;
    const femaleCount = participants.filter((p) => p.gender === 'F').length;

    addExcelMasthead(sheet, 11, 'FF0F273D');

    const metaRow = sheet.addRow([
      `Institute: ${nit.name} (${nit.code})  |  Athletes: ${participants.length} (Men: ${maleCount}, Women: ${femaleCount})`
    ]);
    sheet.mergeCells(metaRow.number, 1, metaRow.number, 11);
    metaRow.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
    metaRow.height = 18;

    const spacer = sheet.addRow([]);
    spacer.height = 6;

    const headerRow = sheet.addRow([
      'Sl. No.',
      'Bib Number',
      'Candidate Name',
      'Institute',
      'Category',
      'Institute ID / Roll No',
      'Event 1',
      'Event 2',
      'Event 3',
      'Relay Event 1',
      'Relay Event 2'
    ]);
    styleHeaderRow(headerRow);

    if (participants.length === 0) {
      const emptyRow = sheet.addRow([
        '—', '—', 'No participants registered for this institute yet.', nit.short_name || nit.name || '', '', '', '', '', '', '', ''
      ]);
      emptyRow.font = { italic: true, color: { argb: 'FF64748B' } };
    } else {
      participants.forEach((p, idx) => {
        const [event1, event2, event3, relay1, relay2] = formatParticipantEventCells(p.events || []);
        const r = sheet.addRow([
          idx + 1,
          p.chess_number || 'Unassigned',
          p.name || '',
          p.nit_short_name || nit.short_name || nit.name || '',
          p.gender === 'M' ? 'Men' : 'Women',
          p.athlete_id || '—',
          event1,
          event2,
          event3,
          relay1,
          relay2
        ]);
        styleDataRow(r, idx);
        if (event3.length > 26 || relay2.length > 26) {
          r.height = 30;
        }
        r.getCell(2).font = {
          bold: Boolean(p.chess_number),
          italic: !p.chess_number,
          color: { argb: p.chess_number ? 'FF0F273D' : 'FFB91C1C' },
          size: 10
        };
      });
    }
  }

  return workbook.xlsx.writeBuffer();
}

/**
 * Generate Yoga Participants Excel Workbook (.xlsx)
 * One workbook containing a separate worksheet per institute, each with the 3-line masthead.
 */
async function generateYogaExcel({ institutesWithParticipants }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'All India Inter NIT Athletics & Yoga 2026-27';
  workbook.created = new Date();

  const usedNames = new Set();

  if (!institutesWithParticipants || institutesWithParticipants.length === 0) {
    const emptySheet = workbook.addWorksheet('Yoga Entries');
    addExcelMasthead(emptySheet, 7, 'FF134E4A');
    emptySheet.addRow(['No institutes found.']);
    return workbook.xlsx.writeBuffer();
  }

  for (const item of institutesWithParticipants) {
    const { nit, participants } = item;
    const rawSheetName = nit.short_name ? `${nit.code} - ${nit.short_name}` : (nit.name || nit.code);
    const sheetName = makeUniqueSheetName(rawSheetName, usedNames);

    const sheet = workbook.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 6 }]
    });

    sheet.columns = [
      { width: 9 },   // Sl. No.
      { width: 28 },  // Participant Name
      { width: 28 },  // Institute
      { width: 12 },  // Category
      { width: 15 },  // Date of Birth
      { width: 22 },  // Institute ID / Roll No
      { width: 22 }   // Registered At
    ];

    const maleCount = participants.filter((p) => p.gender === 'M').length;
    const femaleCount = participants.filter((p) => p.gender === 'F').length;

    addExcelMasthead(sheet, 7, 'FF134E4A');

    const metaRow = sheet.addRow([
      `Institute: ${nit.name} (${nit.code})  |  Yoga Participants: ${participants.length} (Men: ${maleCount}, Women: ${femaleCount})`
    ]);
    sheet.mergeCells(metaRow.number, 1, metaRow.number, 7);
    metaRow.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
    metaRow.height = 18;

    const spacer = sheet.addRow([]);
    spacer.height = 6;

    const headerRow = sheet.addRow([
      'Sl. No.',
      'Participant Name',
      'Institute',
      'Category',
      'Date of Birth',
      'Institute ID / Roll No',
      'Registered At'
    ]);
    styleHeaderRow(headerRow, 'FF134E4A');

    if (participants.length === 0) {
      const emptyRow = sheet.addRow([
        '—', 'No Yoga participants registered for this institute yet.', nit.short_name || nit.name || '', '', '', '', ''
      ]);
      emptyRow.font = { italic: true, color: { argb: 'FF64748B' } };
    } else {
      participants.forEach((p, idx) => {
        const regIst = p.created_at
          ? new Date(p.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
          : '';
        const r = sheet.addRow([
          idx + 1,
          p.name || '',
          nit.short_name || nit.name || '',
          p.gender === 'M' ? 'Men' : 'Women',
          p.date_of_birth || '',
          p.athlete_id || '',
          regIst
        ]);
        styleDataRow(r, idx);
      });
    }
  }

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  PARTICIPANT_EXPORT_HEADERS,
  formatParticipantEventCells,
  buildParticipantExportRows,
  generateParticipantExcel,
  generateEventWiseExcel,
  generateInstituteWiseExcel,
  generateYogaExcel
};
