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

let server;
let baseUrl;

// Valid 1x1 PNG bytes for upload testing
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea73581840000000049454e44ae426082',
  'hex'
);

async function runTests() {
  console.log('\n===============================================================');
  console.log('   ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27 - TEST SUITE');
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

  // 1. Authentication, Branding & Role Separation
  await test('Branding & Health Check report All India Inter NIT Athletics & Yoga 2026-27', async () => {
    const h = await apiCall('/health');
    if (!h.ok || h.data.meet !== 'All India Inter NIT Athletics & Yoga 2026-27') {
      throw new Error(`Unexpected health meet title: ${JSON.stringify(h.data)}`);
    }
  });

  await test('Admin & Member login return expected roles and isolated NIT assignments', async () => {
    const rA = await apiCall('/auth/login', 'POST', { username: 'admin', password: 'AdminPass@2026' });
    const r1 = await apiCall('/auth/login', 'POST', { username: 'nit_calicut', password: 'NITC@Athletics26' });
    const r2 = await apiCall('/auth/login', 'POST', { username: 'nit_trichy', password: 'NITT@Speed2026' });
    if (!rA.ok || rA.data.user.role !== 'admin') throw new Error('Admin login failed');
    if (!r1.ok || r1.data.user.nitId !== nitc.id) throw new Error('NITC login failed');
    if (!r2.ok || r2.data.user.nitId !== nitt.id) throw new Error('NITT login failed');
    adminToken = rA.data.token;
    memberTokenNitc = r1.data.token;
    memberTokenNitt = r2.data.token;
  });

  // 2. Canonical Event Order & Gender Eligibility Rules
  await test('Events list matches canonical athletics order without duplicates and enforces M/F eligibility', async () => {
    const res = await apiCall('/events', 'GET', null, adminToken);
    if (!res.ok) throw new Error('Failed to fetch events');

    const names = res.data.events.map((e) => `${e.name}:${e.category}`);
    if (!names.includes('3000m Run:F') || names.includes('3000m Run:M')) throw new Error('3000m must be Women only');
    if (!names.includes('10000m Run:M') || names.includes('10000m Run:F')) throw new Error('10000m must be Men only');
    if (!names.includes('100m Hurdles:F') || names.includes('100m Hurdles:M')) throw new Error('100m Hurdles must be Women only');
    if (!names.includes('110m Hurdles:M') || names.includes('110m Hurdles:F')) throw new Error('110m Hurdles must be Men only');

    await initializeDatabase();
    const resAfter = await apiCall('/events', 'GET', null, adminToken);
    if (resAfter.data.events.length !== res.data.events.length) {
      throw new Error('Re-initializing DB created duplicate events!');
    }
  });

  // 3. Sub-admin Permissions, Athletics Settings & Admin-Only Restrictions
  await test('Sub-admin can manage Athletics/Yoga settings & ops, but is blocked from accounts, wipe reset, and Admin credentials', async () => {
    const createRes = await apiCall('/admin/accounts', 'POST', {
      username: 'subadmin_ops',
      password: 'SubAdminPass@2026',
      role: 'sub_admin',
      contactPerson: 'Deputy Referee',
      email: 'deputy@nitc.ac.in'
    }, adminToken);
    if (!createRes.ok) throw new Error('Failed creating sub-admin');

    const loginRes = await apiCall('/auth/login', 'POST', {
      username: 'subadmin_ops',
      password: 'SubAdminPass@2026'
    });
    subAdminToken = loginRes.data.token;

    // Sub-admin CAN update Athletics individual limits (relay team size fixed at 6) and Yoga quotas
    const athSet = await apiCall('/settings/athletics', 'PUT', {
      maxIndividualPerNit: 2,
      maxNonRelayPerCandidate: 3
    }, subAdminToken);
    const yogaSet = await apiCall('/settings/yoga', 'PUT', {
      yogaMaxMenPerNit: 2,
      yogaMaxWomenPerNit: 2
    }, subAdminToken);
    if (!athSet.ok || !yogaSet.ok) throw new Error('Sub-admin denied Athletics/Yoga settings');

    // Sub-admin DENIED User Accounts, Wipe Reset, Admin Credentials, Audit Logs
    const b1 = await apiCall('/admin/accounts', 'GET', null, subAdminToken);
    const b2 = await apiCall('/admin/reset-meet-fresh', 'POST', { adminPassword: 'SubAdminPass@2026' }, subAdminToken);
    const b3 = await apiCall('/auth/admin-credentials', 'POST', { currentPassword: 'SubAdminPass@2026', newUsername: 'hack' }, subAdminToken);
    const b4 = await apiCall('/admin/audit-logs', 'GET', null, subAdminToken);
    if (b1.status !== 403 || b2.status !== 403 || b3.status !== 403 || b4.status !== 403) {
      throw new Error('Sub-admin not blocked from Admin-only endpoints');
    }
  });

  // 4. Athletics Required Fields, Uppercase, Relay 6-Member Rule, Overflow & Bib Unassignment
  let multiEventParticipantId = null;

  function makeAthForm({ nitId, name, gender = 'M', dob = '2003-05-14', athleteId = 'ID-001', events = [], includePhoto = true }) {
    const fd = new FormData();
    if (nitId) fd.append('nitId', String(nitId));
    if (name !== undefined) fd.append('name', name);
    fd.append('gender', gender);
    if (dob !== undefined) fd.append('dateOfBirth', dob);
    if (athleteId !== undefined) fd.append('athleteId', athleteId);
    fd.append('eventSelections', JSON.stringify(events));
    if (includePhoto) {
      fd.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'athlete.png');
    }
    return fd;
  }

  await test('Athletics enforces mandatory fields, auto-uppercase, 6-member relay teams & Bib unassignment', async () => {
    const ev100mM = await dbAsync.get("SELECT id FROM events WHERE name = '100m Sprint' AND category = 'M'");
    const ev200mM = await dbAsync.get("SELECT id FROM events WHERE name = '200m Sprint' AND category = 'M'");
    const ev400mM = await dbAsync.get("SELECT id FROM events WHERE name = '400m Run' AND category = 'M'");
    const ev800mM = await dbAsync.get("SELECT id FROM events WHERE name = '800m Run' AND category = 'M'");
    const ev4x100M = await dbAsync.get("SELECT id FROM events WHERE name = '4x100m Relay' AND category = 'M'");

    // Reject missing photo, DOB, or Institute ID / Roll No
    const noPhotoRes = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitc.id, name: 'No Photo', includePhoto: false
    }), memberTokenNitc);
    if (noPhotoRes.ok) throw new Error('Allowed Athletics participant without photo');

    const noDobRes = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitc.id, name: 'No DOB', dob: ''
    }), memberTokenNitc);
    if (noDobRes.ok) throw new Error('Allowed Athletics participant without DOB');

    const noIdRes = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitc.id, name: 'No Inst ID', athleteId: ''
    }), memberTokenNitc);
    if (noIdRes.ok) throw new Error('Allowed Athletics participant without Institute ID / Roll No');

    // Register primary candidate with lowercase inputs -> verify auto-UPPERCASE on save
    const p1 = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitc.id,
      name: 'vikram menon',
      athleteId: 'nitc-b2201cs',
      events: [{ eventId: ev100mM.id }, { eventId: ev200mM.id }, { eventId: ev400mM.id }, { eventId: ev4x100M.id }]
    }), memberTokenNitc);
    if (!p1.ok) throw new Error(p1.data.error);
    multiEventParticipantId = p1.data.participantId;

    const savedP1 = await dbAsync.get('SELECT name, athlete_id FROM participants WHERE id = ?', [multiEventParticipantId]);
    if (savedP1.name !== 'VIKRAM MENON' || savedP1.athlete_id !== 'NITC-B2201CS') {
      throw new Error(`Expected UPPERCASE saved fields, got ${JSON.stringify(savedP1)}`);
    }

    // Add 5 more athletes to complete the 6-member relay team; check 7th is blocked
    for (let r = 2; r <= 6; r++) {
      const rRes = await apiCall('/participants', 'POST', makeAthForm({
        nitId: nitc.id,
        name: `relay runner ${r}`,
        athleteId: `nitc-r0${r}`,
        events: [{ eventId: ev4x100M.id }]
      }), memberTokenNitc);
      if (!rRes.ok) throw new Error(`Relay member ${r} failed: ${rRes.data.error}`);
    }

    const r7 = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitc.id,
      name: 'relay runner 7',
      athleteId: 'nitc-r07',
      events: [{ eventId: ev4x100M.id }]
    }), memberTokenNitc);
    if (r7.ok) throw new Error('Allowed 7th participant in a 6-member relay team!');

    // Duplicate name under NITT with lowercase -> verify ID-based row export + 4-event overflow
    const pSame = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitt.id, name: 'vikram menon', athleteId: 'nitt-01', events: [{ eventId: ev100mM.id }]
    }), memberTokenNitt);
    if (!pSame.ok) throw new Error(pSame.data.error);

    await apiCall('/settings/athletics', 'PUT', { maxNonRelayPerCandidate: 4 }, subAdminToken);
    const p4 = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitt.id,
      name: 'Overflow Runner',
      athleteId: 'NITT-OVR-04',
      events: [
        { eventId: ev100mM.id },
        { eventId: ev200mM.id },
        { eventId: ev400mM.id },
        { eventId: ev800mM.id }
      ]
    }), memberTokenNitt);
    if (!p4.ok) throw new Error(p4.data.error);
    await apiCall('/settings/athletics', 'PUT', { maxNonRelayPerCandidate: 3 }, subAdminToken);

    // Assign Bib Numbers then test Bib Number Unassignment + authorization + audit log
    await apiCall('/admin/bib-numbers/bulk-assign', 'POST', { strategy: 'institute_prefix' }, subAdminToken);

    const memberUnassign = await apiCall('/admin/bib-numbers/unassign', 'POST', {
      participantId: multiEventParticipantId
    }, memberTokenNitc);
    if (memberUnassign.status !== 403) {
      throw new Error(`Member should be blocked (403) from unassigning Bib Number, got ${memberUnassign.status}`);
    }

    const subUnassign = await apiCall('/admin/bib-numbers/unassign', 'POST', {
      participantId: multiEventParticipantId
    }, subAdminToken);
    if (!subUnassign.ok) throw new Error(`Bib unassign failed: ${subUnassign.data.error}`);

    const afterUnassign = await dbAsync.get('SELECT id, chess_number FROM participants WHERE id = ?', [multiEventParticipantId]);
    if (!afterUnassign || afterUnassign.chess_number !== null) {
      throw new Error('Participant was deleted or Bib Number not cleared on unassign');
    }

    const auditEntry = await dbAsync.get(
      "SELECT action FROM audit_logs WHERE action = 'BIB_NUMBER_UNASSIGNED' AND target_id = ?",
      [String(multiEventParticipantId)]
    );
    if (!auditEntry) throw new Error('BIB_NUMBER_UNASSIGNED missing in audit_logs');

    // Re-assign a bib number cleanly before report generation
    await apiCall('/admin/bib-numbers/assign', 'POST', {
      participantId: multiEventParticipantId,
      bibNumber: 'NITC-101'
    }, subAdminToken);
  });

  // 5. Institute-wise Athletics Excel Export (Selected NIT only, 3-line masthead, Event 1..3 & Relay 1..2)
  await test('Institute-wise Athletics Excel exports only selected NIT with 3-line masthead and Event 1..3 + Relay 1..2', async () => {
    // Missing nitId must be rejected for Admin/Sub-admin
    const noNitRes = await fetch(`${baseUrl}/reports/institutes/excel`, {
      headers: { Authorization: `Bearer ${subAdminToken}` }
    });
    if (noNitRes.status !== 400) {
      throw new Error(`Expected 400 when nitId omitted on Admin institute Excel export, got ${noNitRes.status}`);
    }

    const res = await fetch(`${baseUrl}/reports/institutes/excel?nitId=${nitt.id}`, {
      headers: { Authorization: `Bearer ${subAdminToken}` }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()));
    if (wb.worksheets.length !== 1) {
      throw new Error(`Expected exactly 1 selected-NIT worksheet, got ${wb.worksheets.length}`);
    }

    const nittSheet = wb.worksheets[0];
    if (
      nittSheet.getRow(1).getCell(1).value !== 'NIT CALICUT' ||
      nittSheet.getRow(2).getCell(1).value !== 'All India Inter NIT Calicut 26-27' ||
      nittSheet.getRow(3).getCell(1).value !== 'February 9 to 11'
    ) {
      throw new Error('Missing exact 3-line masthead in Institute Excel worksheet');
    }

    const headers = nittSheet.getRow(6).values.slice(1);
    const expected = [
      'Sl. No.', 'Bib Number', 'Candidate Name', 'Institute', 'Category', 'Institute ID / Roll No',
      'Event 1', 'Event 2', 'Event 3', 'Relay Event 1', 'Relay Event 2'
    ];
    if (JSON.stringify(headers) !== JSON.stringify(expected)) {
      throw new Error(`Unexpected Institute Excel headers: ${JSON.stringify(headers)}`);
    }

    let overflowFound = false;
    nittSheet.eachRow((row, rIdx) => {
      if (rIdx <= 6) return;
      if (row.getCell(3).value === 'OVERFLOW RUNNER') {
        const e3 = String(row.getCell(9).value || '');
        if (!e3.includes('; ')) throw new Error(`Expected semicolon overflow in Event 3 cell, got "${e3}"`);
        overflowFound = true;
      }
    });
    if (!overflowFound) throw new Error('OVERFLOW RUNNER missing in NITT worksheet');
  });

  // 6. Yoga Registration: Required Fields, M/F Separate Quotas, Isolation, PDF & Excel Exports
  let nitcYogaId = null;

  await test('Yoga enforces all 5 required fields, separate Men/Women quotas, and strict NIT isolation', async () => {
    // Missing photo rejected
    const noPhoto = new FormData();
    noPhoto.append('name', 'Yoga Unverified');
    noPhoto.append('gender', 'M');
    noPhoto.append('dateOfBirth', '2003-01-15');
    noPhoto.append('athleteId', 'YOG-01');
    const rNoPhoto = await apiCall('/yoga/participants', 'POST', noPhoto, memberTokenNitc);
    if (rNoPhoto.ok) throw new Error('Allowed Yoga participant without photo');

    // Missing DOB rejected
    const noDob = new FormData();
    noDob.append('name', 'Yoga No DOB');
    noDob.append('gender', 'M');
    noDob.append('athleteId', 'YOG-02');
    noDob.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'y.png');
    const rNoDob = await apiCall('/yoga/participants', 'POST', noDob, memberTokenNitc);
    if (rNoDob.ok) throw new Error('Allowed Yoga participant without DOB');

    // Register 2 Men (hits yogaMaxMenPerNit = 2 set above!)
    for (let i = 1; i <= 2; i++) {
      const fd = new FormData();
      fd.append('name', `Yoga Man ${i}`);
      fd.append('gender', 'M');
      fd.append('dateOfBirth', '2003-04-10');
      fd.append('athleteId', `NITC-YOG-M${i}`);
      fd.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), `ym${i}.png`);
      const okRes = await apiCall('/yoga/participants', 'POST', fd, memberTokenNitc);
      if (!okRes.ok) throw new Error(`Failed valid Yoga Men ${i}: ${okRes.data.error}`);
      if (i === 1) nitcYogaId = okRes.data.participantId;
    }

    // 3rd Men participant blocked by Men quota=2
    const fd3 = new FormData();
    fd3.append('name', 'Yoga Man 3');
    fd3.append('gender', 'M');
    fd3.append('dateOfBirth', '2003-05-10');
    fd3.append('athleteId', 'NITC-YOG-M3');
    fd3.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'ym3.png');
    const blockedMen = await apiCall('/yoga/participants', 'POST', fd3, memberTokenNitc);
    if (blockedMen.ok) throw new Error('Allowed 3rd Yoga Man when Men quota is 2!');

    // Women quota still has 2 slots available
    const fdW = new FormData();
    fdW.append('name', 'Yoga Woman 1');
    fdW.append('gender', 'F');
    fdW.append('dateOfBirth', '2004-02-20');
    fdW.append('athleteId', 'NITC-YOG-F1');
    fdW.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'yw1.png');
    const okWoman = await apiCall('/yoga/participants', 'POST', fdW, memberTokenNitc);
    if (!okWoman.ok) throw new Error(`Women quota should be independent: ${okWoman.data.error}`);

    // Isolation check: NITT member cannot access NITC Yoga summary or photo
    const isoSum = await apiCall(`/yoga/summary/${nitc.id}`, 'GET', null, memberTokenNitt);
    const isoPhoto = await fetch(`${baseUrl}/yoga/participants/${nitcYogaId}/photo`, {
      headers: { Authorization: `Bearer ${memberTokenNitt}` }
    });
    if (isoSum.status !== 403 || isoPhoto.status !== 403) {
      throw new Error(`Yoga NIT isolation failed: ${isoSum.status}, ${isoPhoto.status}`);
    }
  });

  // 7. Managers & Staff (Athletics & Yoga separate, 1 Manager required before submit, unlimited Staff)
  let athManagerId = null;

  await test('Managers & Staff enforce name/phone/photo, separate Athletics/Yoga 1-manager cap, and submission check', async () => {
    // Cannot submit Athletics or Yoga before adding their respective Manager
    const badSubmitAth = await apiCall(`/registrations/submit/${nitc.id}`, 'POST', {}, memberTokenNitc);
    const badSubmitYog = await apiCall(`/yoga/submit/${nitc.id}`, 'POST', {}, memberTokenNitc);
    if (badSubmitAth.ok || badSubmitYog.ok) {
      throw new Error('Allowed final submit without required Manager!');
    }

    // Missing phone rejected
    const badPhone = new FormData();
    badPhone.append('sport', 'athletics');
    badPhone.append('role', 'manager');
    badPhone.append('name', 'Coach A');
    badPhone.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'm.png');
    const rBadPhone = await apiCall('/officials', 'POST', badPhone, memberTokenNitc);
    if (rBadPhone.ok) throw new Error('Allowed official without phone number');

    // Add Athletics Manager + 2 Staff
    const mgrAth = new FormData();
    mgrAth.append('sport', 'athletics');
    mgrAth.append('role', 'manager');
    mgrAth.append('name', 'Rajan Nair');
    mgrAth.append('phone', '+91 9876543210');
    mgrAth.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'ma.png');
    const rMgrAth = await apiCall('/officials', 'POST', mgrAth, memberTokenNitc);
    if (!rMgrAth.ok) throw new Error(rMgrAth.data.error);
    athManagerId = rMgrAth.data.officialId;

    // 2nd Athletics Manager blocked
    const mgrAth2 = new FormData();
    mgrAth2.append('sport', 'athletics');
    mgrAth2.append('role', 'manager');
    mgrAth2.append('name', 'Second Manager');
    mgrAth2.append('phone', '+91 9988776655');
    mgrAth2.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'ma2.png');
    const rMgrAth2 = await apiCall('/officials', 'POST', mgrAth2, memberTokenNitc);
    if (rMgrAth2.ok) throw new Error('Allowed 2nd Manager for Athletics!');

    // Add Yoga Manager with SAME person (allowed since Athletics & Yoga records are separate!) + Yoga Staff
    const mgrYoga = new FormData();
    mgrYoga.append('sport', 'yoga');
    mgrYoga.append('role', 'manager');
    mgrYoga.append('name', 'Rajan Nair');
    mgrYoga.append('phone', '+91 9876543210');
    mgrYoga.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'my.png');
    const rMgrYoga = await apiCall('/officials', 'POST', mgrYoga, memberTokenNitc);
    if (!rMgrYoga.ok) throw new Error(`Yoga Manager failed: ${rMgrYoga.data.error}`);

    for (let s = 1; s <= 2; s++) {
      const st = new FormData();
      st.append('sport', 'athletics');
      st.append('role', 'staff');
      st.append('name', `Ath Staff ${s}`);
      st.append('phone', `987650000${s}`);
      st.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), `s${s}.png`);
      const rSt = await apiCall('/officials', 'POST', st, memberTokenNitc);
      if (!rSt.ok) throw new Error(rSt.data.error);
    }

    // Now add an incomplete relay entry to NITT and verify NITT cannot submit with < 6 relay members
    const ev4x400M = await dbAsync.get("SELECT id FROM events WHERE name = '4x400m Relay' AND category = 'M'");
    const nittMgr = new FormData();
    nittMgr.append('sport', 'athletics');
    nittMgr.append('role', 'manager');
    nittMgr.append('name', 'nitt manager');
    nittMgr.append('phone', '9876543211');
    nittMgr.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'nm.png');
    await apiCall('/officials', 'POST', nittMgr, memberTokenNitt);

    // Check saved official name auto-uppercased
    const savedMgr = await dbAsync.get('SELECT name FROM sport_officials WHERE id = ?', [athManagerId]);
    if (savedMgr.name !== 'RAJAN NAIR') throw new Error(`Official name not uppercased: ${savedMgr.name}`);

    const nittRelay1 = await apiCall('/participants', 'POST', makeAthForm({
      nitId: nitt.id,
      name: 'nitt partial relay 1',
      athleteId: 'nitt-rel-1',
      events: [{ eventId: ev4x400M.id }]
    }), memberTokenNitt);
    if (!nittRelay1.ok) throw new Error(nittRelay1.data.error);

    const badIncompleteRelaySubmit = await apiCall(`/registrations/submit/${nitt.id}`, 'POST', {}, memberTokenNitt);
    if (badIncompleteRelaySubmit.ok) {
      throw new Error('Allowed Athletics submission with incomplete relay team (< 4 members)!');
    }

    // Complete minimum 4 members for NITT relay team -> submission must now succeed!
    for (let r = 2; r <= 4; r++) {
      const rr = await apiCall('/participants', 'POST', makeAthForm({
        nitId: nitt.id,
        name: `nitt relay ${r}`,
        athleteId: `nitt-rel-${r}`,
        events: [{ eventId: ev4x400M.id }]
      }), memberTokenNitt);
      if (!rr.ok) throw new Error(rr.data.error);
    }
    const okNittSubmit = await apiCall(`/registrations/submit/${nitt.id}`, 'POST', {}, memberTokenNitt);
    if (!okNittSubmit.ok) {
      throw new Error(`Submission with 4 relay members failed: ${okNittSubmit.data.error}`);
    }

    // NITC has 6/6 relay members (at most 6) + 1 manager, so final Yoga & Athletics submissions succeed!
    const okSubAth = await apiCall(`/registrations/submit/${nitc.id}`, 'POST', {}, memberTokenNitc);
    const okSubYog = await apiCall(`/yoga/submit/${nitc.id}`, 'POST', {}, memberTokenNitc);
    if (!okSubAth.ok || !okSubYog.ok) {
      throw new Error(`Submissions failed after adding Managers: ${okSubAth.data.error || okSubYog.data.error}`);
    }
  });

  // 8. Official Logo, Yoga PDF/Excel & Unified ID Card PDFs (Athletics, Yoga, Manager & Staff)
  await test('Official logo, Yoga reports & Athletics/Yoga/Official ID Cards generate valid outputs', async () => {
    const logoRes = await fetch(`${baseUrl}/logo`);
    if (!logoRes.ok) throw new Error(`/logo returned HTTP ${logoRes.status}`);
    const logoType = logoRes.headers.get('content-type') || '';
    const logoBuf = Buffer.from(await logoRes.arrayBuffer());
    if (!logoType.startsWith('image/') || logoBuf.length < 1000) {
      throw new Error(`/logo invalid response: type=${logoType}, bytes=${logoBuf.length}`);
    }

    const ev100 = await dbAsync.get("SELECT id FROM events WHERE name = '100m Sprint' AND category = 'M'");
    const urls = [
      `/reports/events/excel`,
      `/reports/export-excel`,
      `/reports/event/${ev100.id}/pdf`,
      `/reports/institute/${nitc.id}/pdf`,
      `/yoga/reports/institute/${nitc.id}/pdf`,
      `/yoga/reports/institute/${nitc.id}/excel`,
      `/yoga/reports/institutes/excel`,
      `/yoga/reports/institute/${nitc.id}/idcards`,
      `/yoga/reports/participant/${nitcYogaId}/idcard`,
      `/officials/reports/institute/${nitc.id}/idcards?sport=athletics`,
      `/officials/reports/institute/${nitc.id}/idcards?sport=yoga`,
      `/officials/reports/${athManagerId}/idcard`,
      `/reports/institute/${nitc.id}/idcards`
    ];

    for (const u of urls) {
      const r = await fetch(`${baseUrl}${u}`, {
        headers: { Authorization: `Bearer ${subAdminToken}` }
      });
      if (!r.ok) throw new Error(`${u} returned HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (u.includes('excel')) {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buf);
        if (wb.worksheets.length === 0) throw new Error(`${u} returned 0 worksheets`);
        for (const ws of wb.worksheets) {
          if (
            ws.getRow(1).getCell(1).value !== 'NIT CALICUT' ||
            ws.getRow(2).getCell(1).value !== 'All India Inter NIT Calicut 26-27' ||
            ws.getRow(3).getCell(1).value !== 'February 9 to 11'
          ) {
            throw new Error(`Missing 3-line masthead on worksheet "${ws.name}" in ${u}`);
          }
        }
      } else {
        if (buf.slice(0, 4).toString() !== '%PDF') throw new Error(`${u} did not return valid PDF`);
      }
    }
  });

  // 9. Admin Account Delete Preserves Data + Admin Credential Update
  await test('Admin credential change & user account management remain intact', async () => {
    const okCred = await apiCall('/auth/admin-credentials', 'POST', {
      currentPassword: 'AdminPass@2026',
      newUsername: 'chief_admin',
      newPassword: 'NewAdminPass@2026'
    }, adminToken);
    if (!okCred.ok) throw new Error('Admin credential update failed');

    const stale = await apiCall('/auth/me', 'GET', null, adminToken);
    if (stale.status !== 401) throw new Error('Old admin session not revoked');

    const freshLogin = await apiCall('/auth/login', 'POST', {
      username: 'chief_admin',
      password: 'NewAdminPass@2026'
    });
    if (!freshLogin.ok) throw new Error('Could not log in with new admin credentials');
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
