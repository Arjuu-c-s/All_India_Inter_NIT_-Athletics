const fs = require('fs');
const path = require('path');
const { dbAsync } = require('./database');
const { NIT_LIST, STANDARD_EVENTS } = require('./seedData');
const { getStandardEventRank, sortEvents } = require('../services/eventOrderService');

async function runMigrations() {
  // 1. settings columns (meet_year, yoga quotas, updated branding)
  const settingsCols = await dbAsync.all('PRAGMA table_info(settings)');
  if (settingsCols.length > 0 && !settingsCols.some(c => c.name === 'meet_year')) {
    await dbAsync.run("ALTER TABLE settings ADD COLUMN meet_year TEXT NOT NULL DEFAULT '26-27'");
    console.log('Migration: Added settings.meet_year column.');
  }
  if (settingsCols.length > 0 && !settingsCols.some(c => c.name === 'yoga_max_men_per_nit')) {
    await dbAsync.run('ALTER TABLE settings ADD COLUMN yoga_max_men_per_nit INTEGER NOT NULL DEFAULT 5');
    console.log('Migration: Added settings.yoga_max_men_per_nit column.');
  }
  if (settingsCols.length > 0 && !settingsCols.some(c => c.name === 'yoga_max_women_per_nit')) {
    await dbAsync.run('ALTER TABLE settings ADD COLUMN yoga_max_women_per_nit INTEGER NOT NULL DEFAULT 5');
    console.log('Migration: Added settings.yoga_max_women_per_nit column.');
  }

  // Migrate legacy default website name / year / dates and relay rules safely
  const currentSettings = await dbAsync.get('SELECT meet_name, meet_year, meet_dates, relay_roster_size, relay_reserve_slots FROM settings WHERE id = 1');
  if (
    currentSettings &&
    currentSettings.meet_name &&
    (currentSettings.meet_name.startsWith('All India Inter NIT Athletics Meet') ||
      currentSettings.meet_name === 'All India Inter NIT Calicut 2026-27' ||
      currentSettings.meet_name === 'All India Inter NIT Calicut 26-27')
  ) {
    await dbAsync.run(
      "UPDATE settings SET meet_name = 'All India Inter NIT Athletics & Yoga 2026-27', meet_year = '2026-27', meet_dates = 'February 9 to 11' WHERE id = 1"
    );
    console.log('Migration: Updated website title to All India Inter NIT Athletics & Yoga 2026-27.');
  }

  // Enforce fixed 6-participant equal relay teams (no reserves) safely
  if (currentSettings && (currentSettings.relay_roster_size !== 6 || currentSettings.relay_reserve_slots !== 0)) {
    await dbAsync.run('UPDATE settings SET relay_roster_size = 6, relay_reserve_slots = 0 WHERE id = 1');
    console.log('Migration: Set relay team size to 6 equal participants (reserves removed).');
  }

  // Normalize any legacy relay reserve rows so all relay athletes are treated equally
  const regReserveCheck = await dbAsync.get('SELECT COUNT(*) as count FROM registrations WHERE is_reserve != 0');
  if (regReserveCheck && regReserveCheck.count > 0) {
    await dbAsync.run('UPDATE registrations SET is_reserve = 0 WHERE is_reserve != 0');
    console.log('Migration: Converted legacy relay reserve flags to equal team members.');
  }

  // 2. participants.photo_filename column
  const partCols = await dbAsync.all('PRAGMA table_info(participants)');
  if (partCols.length > 0 && !partCols.some(c => c.name === 'photo_filename')) {
    await dbAsync.run('ALTER TABLE participants ADD COLUMN photo_filename TEXT');
    console.log('Migration: Added participants.photo_filename column.');
  }

  // 3. users table: support sub_admin role and token_version for session revocation
  const usersSchemaRow = await dbAsync.get("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'");
  const userCols = await dbAsync.all('PRAGMA table_info(users)');
  const hasTokenVersion = userCols.some(c => c.name === 'token_version');
  const allowsSubAdmin = usersSchemaRow && usersSchemaRow.sql && usersSchemaRow.sql.includes("'sub_admin'");

  if (usersSchemaRow && (!allowsSubAdmin || !hasTokenVersion)) {
    console.log('Migration: Upgrading users table to support sub_admin role and session revocation...');
    await dbAsync.exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN TRANSACTION;
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        encrypted_password TEXT,
        role TEXT NOT NULL CHECK(role IN ('admin', 'sub_admin', 'member')),
        nit_id INTEGER REFERENCES nits(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
        email TEXT,
        contact_person TEXT,
        contact_phone TEXT,
        token_version INTEGER NOT NULL DEFAULT 0,
        last_login_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO users_new (
        id, username, password_hash, encrypted_password, role, nit_id, status,
        email, contact_person, contact_phone, token_version, last_login_at, created_at, updated_at
      )
      SELECT
        id, username, password_hash, encrypted_password, role, nit_id, status,
        email, contact_person, contact_phone,
        ${hasTokenVersion ? 'COALESCE(token_version, 0)' : '0'},
        last_login_at, created_at, updated_at
      FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
    console.log('Migration: users table upgraded successfully.');
  }

  // 4. nit_submissions FK ON DELETE SET NULL check
  const subSchemaRow = await dbAsync.get("SELECT sql FROM sqlite_master WHERE type='table' AND name='nit_submissions'");
  if (subSchemaRow && subSchemaRow.sql && !subSchemaRow.sql.includes('ON DELETE SET NULL')) {
    console.log('Migration: Updating nit_submissions foreign key to ON DELETE SET NULL...');
    await dbAsync.exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN TRANSACTION;
      CREATE TABLE nit_submissions_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nit_id INTEGER UNIQUE NOT NULL REFERENCES nits(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'submitted', 'locked')),
        submitted_at TEXT,
        submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        admin_notes TEXT,
        updated_at TEXT NOT NULL
      );
      INSERT INTO nit_submissions_new (id, nit_id, status, submitted_at, submitted_by, admin_notes, updated_at)
      SELECT id, nit_id, status, submitted_at, submitted_by, admin_notes, updated_at FROM nit_submissions;
      DROP TABLE nit_submissions;
      ALTER TABLE nit_submissions_new RENAME TO nit_submissions;
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
    console.log('Migration: nit_submissions upgraded.');
  }
}

async function initializeDatabase() {
  console.log('Initializing All India Inter NIT Athletics & Yoga 2026-27 database schema...');
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  await dbAsync.exec(schemaSql);
  await runMigrations();

  // Initialize or check settings singleton
  const existingSettings = await dbAsync.get('SELECT * FROM settings WHERE id = 1');
  if (!existingSettings) {
    const now = new Date();
    const deadlineDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    deadlineDate.setHours(23, 59, 59, 0);
    const deadlineIso = deadlineDate.toISOString();

    await dbAsync.run(
      `INSERT INTO settings (
        id, meet_name, meet_year, host_institute, meet_dates, meet_venue,
        registration_deadline, is_registration_open,
        relay_roster_size, relay_reserve_slots,
        max_individual_per_nit, max_non_relay_per_candidate,
        yoga_max_men_per_nit, yoga_max_women_per_nit,
        notes, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, 1, 6, 0, 2, 3, 5, 5, ?, ?)`,
      [
        'All India Inter NIT Athletics & Yoga 2026-27',
        '2026-27',
        'National Institute of Technology Calicut',
        'February 9 to 11',
        'NITC Physical Education Grounds & Track, Kozhikode',
        deadlineIso,
        'Registrations strictly enforced under All India Inter-NIT Sports Board rules.',
        now.toISOString()
      ]
    );
    console.log('Initialized default meet settings.');
  }

  // Populate 32 NITs & both Athletics + Yoga submission rows if missing
  for (const nit of NIT_LIST) {
    const existing = await dbAsync.get('SELECT id FROM nits WHERE code = ?', [nit.code]);
    const now = new Date().toISOString();
    let nitRowId = existing?.id;

    if (!existing) {
      const res = await dbAsync.run(
        `INSERT INTO nits (code, name, short_name, state, city, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [nit.code, nit.name, nit.shortName, nit.state, nit.city, now, now]
      );
      nitRowId = res.lastID;
    }

    await dbAsync.run(
      `INSERT OR IGNORE INTO nit_submissions (nit_id, status, updated_at) VALUES (?, 'draft', ?)`,
      [nitRowId, now]
    );
    await dbAsync.run(
      `INSERT OR IGNORE INTO yoga_submissions (nit_id, status, updated_at) VALUES (?, 'draft', ?)`,
      [nitRowId, now]
    );
  }

  // Ensure any custom NITs also have yoga_submissions rows
  const allNits = await dbAsync.all('SELECT id FROM nits');
  const syncNow = new Date().toISOString();
  for (const n of allNits) {
    await dbAsync.run(
      `INSERT OR IGNORE INTO nit_submissions (nit_id, status, updated_at) VALUES (?, 'draft', ?)`,
      [n.id, syncNow]
    );
    await dbAsync.run(
      `INSERT OR IGNORE INTO yoga_submissions (nit_id, status, updated_at) VALUES (?, 'draft', ?)`,
      [n.id, syncNow]
    );
  }

  // Populate Standard Events without creating duplicates for canonical matches
  const existingEvents = await dbAsync.all('SELECT * FROM events');
  for (const ev of STANDARD_EVENTS) {
    const evRank = getStandardEventRank(ev);
    const match = existingEvents.find((ex) => {
      if (ex.category !== ev.category) return false;
      if (ex.name.trim().toLowerCase() === ev.name.trim().toLowerCase()) return true;
      const exRank = getStandardEventRank(ex);
      if (evRank <= 16 && exRank === evRank) return true;
      if (evRank >= 1001 && evRank === exRank) return true;
      return false;
    });

    if (!match) {
      const now = new Date().toISOString();
      const ins = await dbAsync.run(
        `INSERT INTO events (name, category, type, notes, display_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [ev.name, ev.category, ev.type, ev.notes, now, now]
      );
      existingEvents.push({ id: ins.lastID, ...ev });
    }
  }

  // Sync display_order for all events to canonical order
  const allEvents = await dbAsync.all('SELECT * FROM events');
  const sortedEvents = sortEvents(allEvents);
  for (let i = 0; i < sortedEvents.length; i++) {
    const ev = sortedEvents[i];
    const targetOrder = i + 1;
    if (ev.display_order !== targetOrder) {
      await dbAsync.run('UPDATE events SET display_order = ? WHERE id = ?', [targetOrder, ev.id]);
    }
  }

  console.log('Database initialized successfully.');
}

if (require.main === module) {
  initializeDatabase()
    .then(() => {
      console.log('Database setup complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Database initialization failed:', err);
      process.exit(1);
    });
}

module.exports = {
  initializeDatabase
};
