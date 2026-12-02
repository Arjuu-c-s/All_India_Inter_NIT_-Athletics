const { dbAsync } = require('../db/database');
const { initializeDatabase } = require('../db/initDb');
const { hashPassword, encryptPassword } = require('../services/cryptoService');
const { recordAudit } = require('../services/auditService');

async function seedDemoData() {
  await initializeDatabase();
  console.log('Seeding realistic demo data for testing & evaluation...');

  const now = new Date().toISOString();

  // 1. Ensure an Admin account exists: admin / AdminPass@2026
  const adminUser = await dbAsync.get('SELECT id FROM users WHERE username = "admin"');
  if (!adminUser) {
    const adminHash = await hashPassword('AdminPass@2026');
    await dbAsync.run(
      `INSERT INTO users (username, password_hash, role, status, email, contact_person, created_at, updated_at)
       VALUES ('admin', ?, 'admin', 'active', 'sports_admin@nitc.ac.in', 'Dr. K. S. Rajan (Organizing Secretary)', ?, ?)`,
      [adminHash, now, now]
    );
    console.log('Created default admin: admin / AdminPass@2026');
  }

  // 2. Create demo NIT accounts for 4 major institutes
  const demoNits = [
    { code: 'NITC', username: 'nit_calicut', pass: 'NITC@Athletics26', contact: 'Prof. Anoop V. (Sports Officer)', email: 'pe@nitc.ac.in' },
    { code: 'NITT', username: 'nit_trichy', pass: 'NITT@Speed2026', contact: 'Dr. R. Selvakumar', email: 'sports@nitt.edu' },
    { code: 'NITK', username: 'nit_surathkal', pass: 'NITK@Surathkal26', contact: 'Dr. Hemant Kumar', email: 'dpe@nitk.edu.in' },
    { code: 'NITW', username: 'nit_warangal', pass: 'NITW@Sprint2026', contact: 'Dr. P. Ravi Shankar', email: 'sports@nitw.ac.in' },
  ];

  for (const item of demoNits) {
    const nit = await dbAsync.get('SELECT id FROM nits WHERE code = ?', [item.code]);
    if (nit) {
      const existingUser = await dbAsync.get('SELECT id FROM users WHERE username = ?', [item.username]);
      if (!existingUser) {
        const pHash = await hashPassword(item.pass);
        const pEnc = encryptPassword(item.pass);
        await dbAsync.run(
          `INSERT INTO users (username, password_hash, encrypted_password, role, nit_id, status, email, contact_person, created_at, updated_at)
           VALUES (?, ?, ?, 'member', ?, 'active', ?, ?, ?, ?)`,
          [item.username, pHash, pEnc, nit.id, item.email, item.contact, now, now]
        );
        console.log(`Created NIT account for ${item.code}: ${item.username} / ${item.pass}`);
      }
    }
  }

  // 3. Seed demo athletes & registrations for NIT Calicut
  const nitc = await dbAsync.get('SELECT id FROM nits WHERE code = "NITC"');
  const nitt = await dbAsync.get('SELECT id FROM nits WHERE code = "NITT"');

  if (nitc) {
    const ev100mM = await dbAsync.get('SELECT id FROM events WHERE name = "100m Sprint" AND category = "M"');
    const ev200mM = await dbAsync.get('SELECT id FROM events WHERE name = "200m Sprint" AND category = "M"');
    const evLongM = await dbAsync.get('SELECT id FROM events WHERE name = "Long Jump" AND category = "M"');
    const evRelayM = await dbAsync.get('SELECT id FROM events WHERE name = "4x100m Relay" AND category = "M"');
    const ev100mF = await dbAsync.get('SELECT id FROM events WHERE name = "100m Sprint" AND category = "F"');
    const evLongF = await dbAsync.get('SELECT id FROM events WHERE name = "Long Jump" AND category = "F"');

    const sampleAthletes = [
      { name: 'Arjun Menon', gender: 'M', dob: '2003-05-14', athleteId: 'NITC-2023-B01', chess: 'NITC-101', events: [ev100mM?.id, ev200mM?.id, evRelayM?.id] },
      { name: 'Kiran George', gender: 'M', dob: '2004-01-20', athleteId: 'NITC-2023-B02', chess: 'NITC-102', events: [ev100mM?.id, evLongM?.id, evRelayM?.id] },
      { name: 'Vishnu Das', gender: 'M', dob: '2003-09-11', athleteId: 'NITC-2023-B03', chess: 'NITC-103', events: [ev200mM?.id, evRelayM?.id] },
      { name: 'Adithya Nair', gender: 'M', dob: '2004-03-05', athleteId: 'NITC-2023-B04', chess: 'NITC-104', events: [evRelayM?.id] },
      { name: 'Rohan Pillai', gender: 'M', dob: '2002-12-18', athleteId: 'NITC-2023-B05', chess: null, events: [{ id: evRelayM?.id, isReserve: 1 }] },
      { name: 'Deepa Krishnan', gender: 'F', dob: '2004-08-22', athleteId: 'NITC-2023-B06', chess: 'NITC-201', events: [ev100mF?.id, evLongF?.id] },
      { name: 'Ananya Ramesh', gender: 'F', dob: '2003-11-04', athleteId: 'NITC-2023-B07', chess: null, events: [ev100mF?.id] }
    ];

    for (const a of sampleAthletes) {
      const existing = await dbAsync.get('SELECT id FROM participants WHERE nit_id = ? AND name = ?', [nitc.id, a.name]);
      if (!existing) {
        const res = await dbAsync.run(
          `INSERT INTO participants (nit_id, name, gender, date_of_birth, athlete_id, chess_number, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [nitc.id, a.name, a.gender, a.dob, a.athleteId, a.chess, now, now]
        );

        for (const ev of a.events) {
          if (!ev) continue;
          const eventId = typeof ev === 'object' ? ev.id : ev;
          const isReserve = typeof ev === 'object' && ev.isReserve ? 1 : 0;
          if (eventId) {
            await dbAsync.run(
              `INSERT OR IGNORE INTO registrations (participant_id, event_id, nit_id, is_reserve, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [res.lastID, eventId, nitc.id, isReserve, now, now]
            );
          }
        }
      }
    }

    // Set NIT Calicut to submitted state
    await dbAsync.run(
      `INSERT INTO nit_submissions (nit_id, status, submitted_at, updated_at)
       VALUES (?, 'submitted', ?, ?)
       ON CONFLICT(nit_id) DO UPDATE SET status = 'submitted'`,
      [nitc.id, now, now]
    );
  }

  // 4. Seed demo athletes for NIT Trichy
  if (nitt) {
    const ev100mM = await dbAsync.get('SELECT id FROM events WHERE name = "100m Sprint" AND category = "M"');
    const ev800mM = await dbAsync.get('SELECT id FROM events WHERE name = "800m Run" AND category = "M"');

    const sampleNitt = [
      { name: 'S. Vigneshwaran', gender: 'M', dob: '2003-04-10', athleteId: 'NITT-24-01', chess: 'NITT-101', events: [ev100mM?.id] },
      { name: 'Karthik Subramanian', gender: 'M', dob: '2004-06-19', athleteId: 'NITT-24-02', chess: 'NITT-102', events: [ev800mM?.id] },
      { name: 'M. Praveen', gender: 'M', dob: '2003-10-25', athleteId: 'NITT-24-03', chess: null, events: [ev800mM?.id] },
    ];

    for (const a of sampleNitt) {
      const existing = await dbAsync.get('SELECT id FROM participants WHERE nit_id = ? AND name = ?', [nitt.id, a.name]);
      if (!existing) {
        const res = await dbAsync.run(
          `INSERT INTO participants (nit_id, name, gender, date_of_birth, athlete_id, chess_number, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [nitt.id, a.name, a.gender, a.dob, a.athleteId, a.chess, now, now]
        );

        for (const evId of a.events) {
          if (evId) {
            await dbAsync.run(
              `INSERT OR IGNORE INTO registrations (participant_id, event_id, nit_id, is_reserve, created_at, updated_at)
               VALUES (?, ?, ?, 0, ?, ?)`,
              [res.lastID, evId, nitt.id, now, now]
            );
          }
        }
      }
    }
  }

  // Record audit trail
  await recordAudit({
    username: 'admin',
    role: 'admin',
    action: 'DEMO_DATA_SEEDED',
    targetType: 'system',
    targetId: 'all',
    details: { message: 'Demo athletes, accounts, and events seeded successfully.' },
    ipAddress: '127.0.0.1'
  });

  console.log('Demo data seeded successfully!');
  process.exit(0);
}

seedDemoData().catch((err) => {
  console.error('Failed to seed demo data:', err);
  process.exit(1);
});
