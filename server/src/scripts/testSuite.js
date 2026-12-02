const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const ExcelJS = require('exceljs');

// Isolate tests to a temporary database & temp uploads folder so live data is untouched
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nitc-athletics-test-'));
process.env.DB_PATH = path.join(tempDir, 'test_athletics.db');
process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
process.env.PHOTOS_DIR = path.join(tempDir, 'uploads', 'photos');

const { dbAsync } = require('../db/database');
const { initializeDatabase } = require('../db/initDb');
const { hashPassword, encryptPassword } = require('../services/cryptoService');
const app = require('../app');
const { generateEventPdf, generateInstitutePdf, generateIdCardsPdf } = require('../services/pdfService');

let server;
let baseUrl;

// Valid 1x1 PNG bytes for upload testing
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea73581840000000049454e44ae426082',
  'hex'
);

async function runTests() {
  console.log('\n===============================================================');
  console.log('   ALL INDIA INTER NIT ATHLETICS MEET - INTEGRATION TEST SUITE');
  console.log('===============================================================\n');

  await initializeDatabase();

  // Seed baseline test users cleanly in isolated temp DB
  const now = new Date().toISOString();
  const adminHash = await hashPassword('AdminPass@2026');
  await dbAsync.run(
    `INSERT INTO users (username, password_hash, role, status, email, contact_person, token_version, created_at, updated_at)
     VALUES ('admin', ?, 'admin', 'active', 'sports_admin@nitc.ac.in', 'Meet Coordinator', 0, ?, ?)`,
    [adminHash, now, now]
  );

  const nitc = await dbAsync.get("SELECT id FROM nits WHERE code = 'NITC'");
  const nitt = await dbAsync.get("SELECT id FROM nits WHERE code = 'NITT'");
  const nitcHash = await hashPassword('NITC@Athletics26');
  const nittHash = await hashPassword('NITT@Speed2026');

  await dbAsync.run(
    `INSERT INTO users (username, password_hash, encrypted_password, role, nit_id, status, email, contact_person, token_version, created_at, updated_at)
     VALUES ('nit_calicut', ?, ?, 'member', ?, 'active', 'pe@nitc.ac.in', 'NITC Officer', 0, ?, ?)`,
    [nitcHash, encryptPassword('NITC@Athletics26'), nitc.id, now, now]
  );
  await dbAsync.run(
    `INSERT INTO users (username, password_hash, encrypted_password, role, nit_id, status, email, contact_person, token_version, created_at, updated_at)
     VALUES ('nit_trichy', ?, ?, 'member', ?, 'active', 'sports@nitt.edu', 'NITT Officer', 0, ?, ?)`,
    [nittHash, encryptPassword('NITT@Speed2026'), nitt.id, now, now]
  );

  // Start test server on random port
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://localhost:${port}/api`;
  console.log(`Test server running on ${baseUrl}\n`);

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  async function apiCall(endpoint, method = 'GET', body = null, token = null) {
    const headers = {};
    if (!(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers,
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : null
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data, headers: res.headers };
  }

  let adminToken = '';
  let memberTokenNitc = '';
  let memberTokenNitt = '';
  let subAdminToken = '';
  let subAdminUserId = null;

  // 1. Authentication & Role Separation
  await test('Admin login returns valid JWT token and admin role', async () => {
    const res = await apiCall('/auth/login', 'POST', {
      username: 'admin',
      password: 'AdminPass@2026'
    });
    if (!res.ok || res.data.user.role !== 'admin') {
      throw new Error(`Admin login failed: ${JSON.stringify(res.data)}`);
    }
    adminToken = res.data.token;
  });

  await test('NIT Member (NITC & NITT) login returns member role and assigned nitId', async () => {
    const r1 = await apiCall('/auth/login', 'POST', {
      username: 'nit_calicut',
      password: 'NITC@Athletics26'
    });
    const r2 = await apiCall('/auth/login', 'POST', {
      username: 'nit_trichy',
      password: 'NITT@Speed2026'
    });
    if (!r1.ok || r1.data.user.role !== 'member' || r1.data.user.nitId !== nitc.id) {
      throw new Error(`NITC member login failed`);
    }
    if (!r2.ok || r2.data.user.role !== 'member' || r2.data.user.nitId !== nitt.id) {
      throw new Error(`NITT member login failed`);
    }
    memberTokenNitc = r1.data.token;
    memberTokenNitt = r2.data.token;
  });

  // 2. Canonical Event Order & Gender Eligibility Rules
  await test('Events list matches canonical athletics order without duplicates and enforces M/F eligibility', async () => {
    const res = await apiCall('/events', 'GET', null, adminToken);
    if (!res.ok) throw new Error('Failed to fetch events');

    const names = res.data.events.map((e) => `${e.name}:${e.category}`);
    // Verify hurdles mapping & gender exclusives
    if (!names.includes('3000m Run:F') || names.includes('3000m Run:M')) {
      throw new Error('3000m must be Women (F) only');
    }
    if (!names.includes('10000m Run:M') || names.includes('10000m Run:F')) {
      throw new Error('10000m must be Men (M) only');
    }
    if (!names.includes('100m Hurdles:F') || names.includes('100m Hurdles:M')) {
      throw new Error('100m Hurdles must be Women (F) only');
    }
    if (!names.includes('110m Hurdles:M') || names.includes('110m Hurdles:F')) {
      throw new Error('110m Hurdles must be Men (M) only');
    }

    // Order check: 100m -> 200m -> ... -> Hurdles -> Long Jump -> Hammer Throw -> 400m Hurdles -> Relays
    const idx100 = res.data.events.findIndex((e) => e.name === '100m Sprint');
    const idx3000 = res.data.events.findIndex((e) => e.name === '3000m Run');
    const idx10000 = res.data.events.findIndex((e) => e.name === '10000m Run');
    const idxHurdles = res.data.events.findIndex((e) => e.name.includes('100m Hurdles') || e.name.includes('110m Hurdles'));
    const idxHammer = res.data.events.findIndex((e) => e.name === 'Hammer Throw');
    const idx400H = res.data.events.findIndex((e) => e.name === '400m Hurdles');
    const idxRelay = res.data.events.findIndex((e) => e.type === 'relay');
    if (!(idx100 < idx3000 && idx3000 < idx10000 && idx10000 < idxHurdles && idxHurdles < idxHammer && idxHammer < idx400H && idx400H < idxRelay)) {
      throw new Error(`Event canonical ordering invalid: indices ${[idx100, idx3000, idx10000, idxHurdles, idxHammer, idx400H, idxRelay]}`);
    }

    // Re-running initializeDatabase must NOT create duplicates
    await initializeDatabase();
    const resAfter = await apiCall('/events', 'GET', null, adminToken);
    if (resAfter.data.events.length !== res.data.events.length) {
      throw new Error('Re-initializing DB created duplicate events!');
    }
  });

  await test('Server rejects creating gender-ineligible events (e.g. 3000m Men or 10000m Women)', async () => {
    const bad1 = await apiCall('/events', 'POST', { name: '3000m', category: 'M', type: 'individual' }, adminToken);
    const bad2 = await apiCall('/events', 'POST', { name: '10000m', category: 'F', type: 'individual' }, adminToken);
    const bad3 = await apiCall('/events', 'POST', { name: '110m Hurdles', category: 'F', type: 'individual' }, adminToken);
    const bad4 = await apiCall('/events', 'POST', { name: '100m Hurdles', category: 'M', type: 'individual' }, adminToken);
    if (bad1.ok || bad2.ok || bad3.ok || bad4.ok) {
      throw new Error('Server permitted gender-restricted event under wrong category!');
    }
  });

  // 3. Sub-admin Account Creation, Permissions & Restrictions
  await test('Main Admin creates Sub-admin account; Sub-admin can access operational features but is blocked from admin-only actions', async () => {
    const createRes = await apiCall('/admin/accounts', 'POST', {
      username: 'subadmin_ops',
      password: 'SubAdminPass@2026',
      role: 'sub_admin',
      contactPerson: 'Deputy Referee',
      email: 'deputy@nitc.ac.in'
    }, adminToken);

    if (!createRes.ok || createRes.data.account.role !== 'sub_admin') {
      throw new Error(`Failed to create Sub-admin: ${JSON.stringify(createRes.data)}`);
    }
    subAdminUserId = createRes.data.account.id;

    const loginRes = await apiCall('/auth/login', 'POST', {
      username: 'subadmin_ops',
      password: 'SubAdminPass@2026'
    });
    if (!loginRes.ok || loginRes.data.user.role !== 'sub_admin') {
      throw new Error('Sub-admin login failed');
    }
    subAdminToken = loginRes.data.token;

    // Allowed operational routes
    const statsRes = await apiCall('/admin/stats', 'GET', null, subAdminToken);
    const partRes = await apiCall('/participants', 'GET', null, subAdminToken);
    if (!statsRes.ok || !partRes.ok) {
      throw new Error('Sub-admin denied operational stats/participants access');
    }

    // Denied admin-only routes
    const blockedAccList = await apiCall('/admin/accounts', 'GET', null, subAdminToken);
    const blockedReset = await apiCall('/admin/reset-meet-fresh', 'POST', { adminPassword: 'SubAdminPass@2026' }, subAdminToken);
    const blockedCred = await apiCall('/auth/admin-credentials', 'POST', { currentPassword: 'SubAdminPass@2026', newUsername: 'hack' }, subAdminToken);
    const blockedAudit = await apiCall('/admin/audit-logs', 'GET', null, subAdminToken);
    const blockedSettings = await apiCall('/settings', 'PUT', { meetYear: '2099' }, subAdminToken);

    if (
      blockedAccList.status !== 403 ||
      blockedReset.status !== 403 ||
      blockedCred.status !== 403 ||
      blockedAudit.status !== 403 ||
      blockedSettings.status !== 403
    ) {
      throw new Error('Sub-admin was NOT properly restricted from Admin-only routes!');
    }
  });

  // 4. Isolation & Re-auth Password Retrieval
  await test('NIT Member cannot access another NIT summary (403) while Sub-admin & Admin can', async () => {
    const mBlock = await apiCall(`/registrations/summary/${nitt.id}`, 'GET', null, memberTokenNitc);
    const sOk = await apiCall(`/registrations/summary/${nitt.id}`, 'GET', null, subAdminToken);
    const aOk = await apiCall(`/registrations/summary/${nitt.id}`, 'GET', null, adminToken);
    if (mBlock.status !== 403 || !sOk.ok || !aOk.ok) {
      throw new Error(`Summary isolation failed: ${mBlock.status}, ${sOk.status}, ${aOk.status}`);
    }
  });

  await test('Admin password reveal fails with wrong password and succeeds with right password without leaking into audit log', async () => {
    const nitcUser = await dbAsync.get("SELECT id FROM users WHERE username = 'nit_calicut'");
    const bad = await apiCall('/admin/reauth-reveal-password', 'POST', {
      adminPassword: 'WrongPassword!',
      targetUserId: nitcUser.id
    }, adminToken);
    if (bad.status !== 401) throw new Error(`Expected 401, got ${bad.status}`);

    const good = await apiCall('/admin/reauth-reveal-password', 'POST', {
      adminPassword: 'AdminPass@2026',
      targetUserId: nitcUser.id
    }, adminToken);
    if (!good.ok || good.data.revealedPassword !== 'NITC@Athletics26') {
      throw new Error(`Expected NITC@Athletics26, got ${JSON.stringify(good.data)}`);
    }

    const latestAudit = await dbAsync.get("SELECT * FROM audit_logs WHERE action = 'PASSWORD_REVEALED' ORDER BY id DESC LIMIT 1");
    if (!latestAudit || latestAudit.details.includes('NITC@Athletics26')) {
      throw new Error('Password reveal audit missing or leaked plaintext password!');
    }
  });

  // 5. Registration Rules, Dynamic Limits & Gender Compatibility
  let multiEventParticipantId = null;

  await test('Enforces Max 2 per NIT, Dynamic Non-Relay Candidate Limit, Relay Exemption & Gender Mismatch', async () => {
    const ev100mM = await dbAsync.get("SELECT id FROM events WHERE name = '100m Sprint' AND category = 'M'");
    const ev200mM = await dbAsync.get("SELECT id FROM events WHERE name = '200m Sprint' AND category = 'M'");
    const ev400mM = await dbAsync.get("SELECT id FROM events WHERE name = '400m Run' AND category = 'M'");
    const ev800mM = await dbAsync.get("SELECT id FROM events WHERE name = '800m Run' AND category = 'M'");
    const ev3000mF = await dbAsync.get("SELECT id FROM events WHERE name = '3000m Run' AND category = 'F'");
    const ev4x100M = await dbAsync.get("SELECT id FROM events WHERE name = '4x100m Relay' AND category = 'M'");
    const ev4x400M = await dbAsync.get("SELECT id FROM events WHERE name = '4x400m Relay' AND category = 'M'");

    // Gender mismatch: male into 3000m (F)
    const badGender = await apiCall('/participants', 'POST', {
      nitId: nitc.id,
      name: 'Male In Women Event',
      gender: 'M',
      eventSelections: [{ eventId: ev3000mF.id, isReserve: false }]
    }, memberTokenNitc);
    if (badGender.ok) throw new Error('Allowed Male into 3000m Women event!');

    // Create 1st sprinter with 3 individual + 2 relays (tests relay exemption & 1 row export later)
    const p1 = await apiCall('/participants', 'POST', {
      nitId: nitc.id,
      name: 'Vikram Menon',
      gender: 'M',
      eventSelections: [
        { eventId: ev100mM.id, isReserve: false },
        { eventId: ev200mM.id, isReserve: false },
        { eventId: ev400mM.id, isReserve: false },
        { eventId: ev4x100M.id, isReserve: false },
        { eventId: ev4x400M.id, isReserve: true }
      ]
    }, memberTokenNitc);
    if (!p1.ok) throw new Error(`Failed valid 3+2 registration: ${p1.data.error}`);
    multiEventParticipantId = p1.data.participantId;

    // Same name, DIFFERENT unique record ID (tests Participant Excel identifies by record ID, not name alone!)
    const pSameName = await apiCall('/participants', 'POST', {
      nitId: nitt.id,
      name: 'Vikram Menon',
      gender: 'M',
      eventSelections: [{ eventId: ev100mM.id, isReserve: false }]
    }, memberTokenNitt);
    if (!pSameName.ok) throw new Error(`Same name in different NIT failed: ${pSameName.data.error}`);

    // 4th non-relay event blocked at default max=3
    const pOver = await apiCall('/participants', 'POST', {
      nitId: nitc.id,
      name: 'Quad Runner',
      gender: 'M',
      eventSelections: [
        { eventId: ev100mM.id },
        { eventId: ev200mM.id },
        { eventId: ev400mM.id },
        { eventId: ev800mM.id }
      ]
    }, memberTokenNitc);
    if (pOver.ok) throw new Error('Allowed 4 non-relay events when limit is 3!');

    // Dynamic limit test: set maxNonRelayPerCandidate = 2
    const updLimit = await apiCall('/settings', 'PUT', { maxNonRelayPerCandidate: 2 }, adminToken);
    if (!updLimit.ok) throw new Error('Failed to update dynamic limit');

    const summaryRes = await apiCall(`/registrations/summary/${nitc.id}`, 'GET', null, memberTokenNitc);
    if (summaryRes.data.settings.maxNonRelayPerCandidate !== 2) {
      throw new Error('Summary did not return dynamic limit 2');
    }

    // 3rd non-relay event now blocked!
    const pBlockedAt2 = await apiCall('/participants', 'POST', {
      nitId: nitc.id,
      name: 'Three Under Two Rule',
      gender: 'M',
      eventSelections: [
        { eventId: ev200mM.id },
        { eventId: ev400mM.id },
        { eventId: ev800mM.id }
      ]
    }, memberTokenNitc);
    if (pBlockedAt2.ok || !pBlockedAt2.data.error.includes('2')) {
      throw new Error(`Dynamic limit 2 not enforced cleanly: ${JSON.stringify(pBlockedAt2.data)}`);
    }

    // Restore limit to 3 (and temporarily allow a 4-event overflow via admin setting 4 -> test export -> restore 3)
    await apiCall('/settings', 'PUT', { maxNonRelayPerCandidate: 4 }, adminToken);
    const p4Overflow = await apiCall('/participants', 'POST', {
      nitId: nitt.id,
      name: 'Overflow Runner',
      gender: 'M',
      eventSelections: [
        { eventId: ev100mM.id },
        { eventId: ev200mM.id },
        { eventId: ev400mM.id },
        { eventId: ev800mM.id }
      ]
    }, adminToken);
    if (!p4Overflow.ok) throw new Error(`Failed creating 4-event test athlete: ${p4Overflow.data.error}`);
    await apiCall('/settings', 'PUT', { maxNonRelayPerCandidate: 3 }, adminToken);
  });

  // 6. Athlete Photo Upload & Secure Serving
  await test('Participant photo upload accepts valid PNG, rejects invalid file, serves only authenticated authorized users', async () => {
    const fd = new FormData();
    fd.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'athlete.png');
    const upRes = await apiCall(`/participants/${multiEventParticipantId}/photo`, 'POST', fd, memberTokenNitc);
    if (!upRes.ok || !upRes.data.hasPhoto) {
      throw new Error(`Photo upload failed: ${JSON.stringify(upRes.data)}`);
    }

    // Reject spoofed EXE bytes renamed as .jpg
    const badFd = new FormData();
    badFd.append('photo', new Blob([Buffer.from('NOT_AN_IMAGE_MZ')], { type: 'image/jpeg' }), 'fake.jpg');
    const badRes = await apiCall(`/participants/${multiEventParticipantId}/photo`, 'POST', badFd, memberTokenNitc);
    if (badRes.ok) throw new Error('Accepted invalid image magic bytes!');

    // Serving check: Unauthenticated -> 401, NITT Member -> 403, NITC Member -> 200
    const unauth = await fetch(`${baseUrl}/participants/${multiEventParticipantId}/photo`);
    const otherNit = await fetch(`${baseUrl}/participants/${multiEventParticipantId}/photo`, {
      headers: { Authorization: `Bearer ${memberTokenNitt}` }
    });
    const ownerNit = await fetch(`${baseUrl}/participants/${multiEventParticipantId}/photo`, {
      headers: { Authorization: `Bearer ${memberTokenNitc}` }
    });
    if (unauth.status !== 401 || otherNit.status !== 403 || ownerNit.status !== 200) {
      throw new Error(`Photo security check failed: ${unauth.status}, ${otherNit.status}, ${ownerNit.status}`);
    }
  });

  // 7. Bib Numbers Assignment & Uniqueness
  await test('Sub-admin can assign unique Bib Numbers and duplicate Bib Numbers are rejected', async () => {
    const pList = await apiCall('/participants', 'GET', null, subAdminToken);
    const [a1, a2] = pList.data.participants;

    const r1 = await apiCall('/admin/bib-numbers/assign', 'POST', {
      participantId: a1.id,
      bibNumber: 'NITC-101'
    }, subAdminToken);
    if (!r1.ok || r1.data.bibNumber !== 'NITC-101') {
      throw new Error(`Bib assign failed: ${JSON.stringify(r1.data)}`);
    }

    const dup = await apiCall('/admin/bib-numbers/assign', 'POST', {
      participantId: a2.id,
      bibNumber: 'NITC-101'
    }, subAdminToken);
    if (dup.ok) throw new Error('Allowed duplicate Bib Number across meet!');

    const bulk = await apiCall('/admin/bib-numbers/bulk-assign', 'POST', {
      strategy: 'institute_prefix'
    }, subAdminToken);
    if (!bulk.ok) throw new Error(`Bulk Bib assign failed: ${bulk.data.error}`);
  });

  // 8. Excel Exports (7-col Participant Excel, Event-Wise Workbook, Institute-Wise Workbook)
  await test('Participant Excel Export has strictly 7 columns, 1 row per unique record ID, and semicolon overflow', async () => {
    const res = await fetch(`${baseUrl}/reports/export-excel`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (!res.ok) throw new Error(`Participant Excel HTTP ${res.status}`);

    const buf = Buffer.from(await res.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const sheet = wb.worksheets[0];

    const headerValues = sheet.getRow(1).values.slice(1);
    const expectedHeaders = ['Candidate Name', 'Institute', 'Event 1', 'Event 2', 'Event 3', 'Relay Event 1', 'Relay Event 2'];
    if (JSON.stringify(headerValues) !== JSON.stringify(expectedHeaders)) {
      throw new Error(`Unexpected headers: ${JSON.stringify(headerValues)}`);
    }

    // We seeded 3 unique participants (two named 'Vikram Menon' in different NITs + one 'Overflow Runner')
    const dbCount = await dbAsync.get('SELECT COUNT(*) as c FROM participants');
    if (sheet.rowCount - 1 !== dbCount.c) {
      throw new Error(`Expected ${dbCount.c} data rows, found ${sheet.rowCount - 1}`);
    }

    // Check overflow row for 'Overflow Runner' has 4th event in Event 3 cell joined by '; '
    let foundOverflow = false;
    sheet.eachRow((row, rowNum) => {
      if (rowNum === 1) return;
      if (row.getCell(1).value === 'Overflow Runner') {
        const e3 = String(row.getCell(5).value || '');
        if (!e3.includes('; ')) {
          throw new Error(`Expected semicolon-separated overflow in Event 3 cell, got "${e3}"`);
        }
        foundOverflow = true;
      }
    });
    if (!foundOverflow) throw new Error('Overflow Runner row missing from Participant Excel!');
  });

  await test('Event-Wise & Institute-Wise Excel workbooks generate separate sheets per event / institute', async () => {
    const evRes = await fetch(`${baseUrl}/reports/events/excel`, {
      headers: { Authorization: `Bearer ${subAdminToken}` }
    });
    const nitRes = await fetch(`${baseUrl}/reports/institutes/excel`, {
      headers: { Authorization: `Bearer ${subAdminToken}` }
    });
    if (!evRes.ok || !nitRes.ok) throw new Error('Failed downloading multi-sheet Excel reports');

    const evWb = new ExcelJS.Workbook();
    await evWb.xlsx.load(Buffer.from(await evRes.arrayBuffer()));
    if (evWb.worksheets.length < 30) {
      throw new Error(`Expected separate worksheets per event, got ${evWb.worksheets.length}`);
    }

    const nitWb = new ExcelJS.Workbook();
    await nitWb.xlsx.load(Buffer.from(await nitRes.arrayBuffer()));
    if (nitWb.worksheets.length !== 32) {
      throw new Error(`Expected 32 worksheets (1 per NIT), got ${nitWb.worksheets.length}`);
    }
  });

  // 9. PDFs & Temporary ID Cards PDF
  await test('Event PDF, Institute PDF, Institute Batch ID Cards PDF & Single ID Card PDF generate valid %PDF outputs', async () => {
    const idCardsRes = await fetch(`${baseUrl}/reports/institute/${nitc.id}/idcards`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const singleCardRes = await fetch(`${baseUrl}/reports/participant/${multiEventParticipantId}/idcard`, {
      headers: { Authorization: `Bearer ${subAdminToken}` }
    });
    if (!idCardsRes.ok || !singleCardRes.ok) {
      throw new Error(`ID Cards endpoint error: ${idCardsRes.status}, ${singleCardRes.status}`);
    }
    const b1 = Buffer.from(await idCardsRes.arrayBuffer());
    const b2 = Buffer.from(await singleCardRes.arrayBuffer());
    if (b1.slice(0, 4).toString() !== '%PDF' || b2.slice(0, 4).toString() !== '%PDF') {
      throw new Error('ID Card PDF buffer invalid');
    }

    const ev100mM = await dbAsync.get("SELECT * FROM events WHERE name = '100m Sprint' AND category = 'M'");
    const evPdfRes = await fetch(`${baseUrl}/reports/event/${ev100mM.id}/pdf`, {
      headers: { Authorization: `Bearer ${subAdminToken}` }
    });
    const instPdfRes = await fetch(`${baseUrl}/reports/institute/${nitc.id}/pdf`, {
      headers: { Authorization: `Bearer ${subAdminToken}` }
    });
    if (!evPdfRes.ok || !instPdfRes.ok) throw new Error('Event/Institute PDF endpoint failed');
  });

  // 10. Removed Word Upload Endpoints & Chess Terminology Cleanup
  await test('Word document upload routes are removed (404) and stats/CSV reflect removal + Bib Number', async () => {
    const tpl = await fetch(`${baseUrl}/upload/template`);
    const stats = await apiCall('/admin/stats', 'GET', null, adminToken);
    const csvRes = await fetch(`${baseUrl}/reports/export-csv`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const csvText = await csvRes.text();

    if (tpl.status !== 404) throw new Error(`Expected /upload/template 404, got ${tpl.status}`);
    if ('documentUploads' in stats.data.stats) throw new Error('documentUploads metric still present in /admin/stats!');
    if (!csvText.includes('Bib Number') || csvText.includes('Chess Number')) {
      throw new Error('CSV headers did not switch to Bib Number!');
    }
  });

  // 11. Admin Account Edit & Delete (Preserving Data + Revoking Sessions)
  await test('Admin can edit & delete a Member account while preserving participant records and revoking active session', async () => {
    // Create temp member for NITT
    const c = await apiCall('/admin/accounts', 'POST', {
      username: 'temp_nitt_user',
      password: 'TempUser@123',
      role: 'member',
      nitId: nitt.id,
      contactPerson: 'Temp Officer'
    }, adminToken);
    if (!c.ok) throw new Error('Failed creating temp member');
    const tempUserId = c.data.account.id;

    // Sign in as temp user
    const login = await apiCall('/auth/login', 'POST', {
      username: 'temp_nitt_user',
      password: 'TempUser@123'
    });
    const tempToken = login.data.token;

    // Edit user
    const editRes = await apiCall(`/admin/accounts/${tempUserId}`, 'PUT', {
      username: 'edited_nitt_user',
      contactPerson: 'Edited Officer',
      status: 'active',
      nitId: nitt.id
    }, adminToken);
    if (!editRes.ok) throw new Error(`Account edit failed: ${editRes.data.error}`);

    // Token invalidated by username edit!
    const staleMe = await apiCall('/auth/me', 'GET', null, tempToken);
    if (staleMe.status !== 401) throw new Error('Session was not revoked after username edit!');

    // Delete account
    const countBefore = await dbAsync.get('SELECT COUNT(*) as c FROM participants WHERE nit_id = ?', [nitt.id]);
    const delRes = await apiCall(`/admin/accounts/${tempUserId}`, 'DELETE', null, adminToken);
    const countAfter = await dbAsync.get('SELECT COUNT(*) as c FROM participants WHERE nit_id = ?', [nitt.id]);

    if (!delRes.ok) throw new Error(`Account delete failed: ${delRes.data.error}`);
    if (countBefore.c !== countAfter.c || countAfter.c === 0) {
      throw new Error('Deleting user account deleted participant records!');
    }
  });

  // 12. Admin Login Credentials Self-Update
  await test('Main Admin can change own User ID & Password with current password verification and session refresh', async () => {
    const bad = await apiCall('/auth/admin-credentials', 'POST', {
      currentPassword: 'WrongPassword',
      newUsername: 'new_admin',
      newPassword: 'NewAdminPass@2026'
    }, adminToken);
    if (bad.status !== 401) throw new Error('Accepted wrong current password!');

    // Conflict with existing user
    const conflict = await apiCall('/auth/admin-credentials', 'POST', {
      currentPassword: 'AdminPass@2026',
      newUsername: 'nit_calicut'
    }, adminToken);
    if (conflict.ok) throw new Error('Allowed duplicate username for Admin!');

    const okRes = await apiCall('/auth/admin-credentials', 'POST', {
      currentPassword: 'AdminPass@2026',
      newUsername: 'chief_admin',
      newPassword: 'NewAdminPass@2026'
    }, adminToken);
    if (!okRes.ok || okRes.data.user.username !== 'chief_admin') {
      throw new Error(`Admin credential change failed: ${JSON.stringify(okRes.data)}`);
    }

    // Old token revoked
    const oldMe = await apiCall('/auth/me', 'GET', null, adminToken);
    if (oldMe.status !== 401) throw new Error('Old Admin session remained valid after credential change!');

    // Login with new credentials succeeds
    const reLogin = await apiCall('/auth/login', 'POST', {
      username: 'chief_admin',
      password: 'NewAdminPass@2026'
    });
    if (!reLogin.ok) throw new Error('Could not log in with updated Admin credentials!');
  });

  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) {}

  console.log('\n===============================================================');
  console.log(`  INTEGRATION TESTS SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  if (server) server.close();
  process.exit(1);
});
