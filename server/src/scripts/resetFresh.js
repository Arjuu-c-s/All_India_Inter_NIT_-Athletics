const fs = require('fs');
const path = require('path');
const config = require('../config');
const { dbAsync } = require('../db/database');
const { initializeDatabase } = require('../db/initDb');
const { hashPassword } = require('../services/cryptoService');
const { recordAudit } = require('../services/auditService');

async function resetClean() {
  console.log('\n===============================================================');
  console.log('  WIPING ALL DEMO DETAILS - RESTORING FRESH MEET DATABASE');
  console.log('===============================================================\n');

  await initializeDatabase();
  const now = new Date().toISOString();

  // 1. Delete participant + Yoga + official photos, registrations, and records
  console.log('-> Deleting all Athletics & Yoga participants, officials, and photos...');
  const photos = await dbAsync.all('SELECT photo_filename FROM participants WHERE photo_filename IS NOT NULL');
  const yogaPhotos = await dbAsync.all('SELECT photo_filename FROM yoga_participants WHERE photo_filename IS NOT NULL');
  const officialPhotos = await dbAsync.all('SELECT photo_filename FROM sport_officials WHERE photo_filename IS NOT NULL');
  for (const p of [...photos, ...yogaPhotos, ...officialPhotos]) {
    const safeName = path.basename(p.photo_filename);
    const fullPath = path.join(config.photosDir, safeName);
    if (fs.existsSync(fullPath)) {
      try { fs.unlinkSync(fullPath); } catch (e) {}
    }
  }
  await dbAsync.run('DELETE FROM registrations');
  await dbAsync.run('DELETE FROM participants');
  await dbAsync.run('DELETE FROM yoga_participants');
  await dbAsync.run('DELETE FROM sport_officials');

  // 2. Clean legacy document_uploads table if present in older DBs
  const legacyDocTable = await dbAsync.get(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='document_uploads'"
  );
  if (legacyDocTable) {
    console.log('-> Cleaning legacy uploaded documents table...');
    const docs = await dbAsync.all('SELECT file_path FROM document_uploads');
    for (const d of docs) {
      if (d.file_path && fs.existsSync(d.file_path)) {
        try { fs.unlinkSync(d.file_path); } catch (e) {}
      }
    }
    await dbAsync.run('DELETE FROM document_uploads');
  }

  // 3. Delete all member and sub_admin accounts (keeps Main Admin)
  console.log('-> Removing all demo Member and Sub-admin accounts...');
  await dbAsync.run("DELETE FROM users WHERE role IN ('member', 'sub_admin')");

  // 4. Reset all NIT submission states to draft for Athletics & Yoga
  console.log('-> Resetting all 32 NIT delegation statuses back to "draft"...');
  await dbAsync.run(
    "UPDATE nit_submissions SET status = 'draft', submitted_at = NULL, submitted_by = NULL, admin_notes = NULL, updated_at = ?",
    [now]
  );
  await dbAsync.run(
    "UPDATE yoga_submissions SET status = 'draft', submitted_at = NULL, submitted_by = NULL, admin_notes = NULL, updated_at = ?",
    [now]
  );

  // 5. Reset deadline to clean 14 days from now in IST
  const deadlineDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  deadlineDate.setHours(23, 59, 59, 0);
  await dbAsync.run(
    `UPDATE settings SET
       registration_deadline = ?,
       is_registration_open = 1,
       updated_at = ?
     WHERE id = 1`,
    [deadlineDate.toISOString(), now]
  );

  // 6. Ensure default admin exists
  const existingAdmin = await dbAsync.get("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (!existingAdmin) {
    const adminHash = await hashPassword('AdminPass@2026');
    await dbAsync.run(
      `INSERT INTO users (username, password_hash, role, status, email, contact_person, token_version, created_at, updated_at)
       VALUES ('admin', ?, 'admin', 'active', 'sports_admin@nitc.ac.in', 'Meet Coordinator, NIT Calicut', 0, ?, ?)`,
      [adminHash, now, now]
    );
    console.log('-> Created initial Meet Admin: admin / AdminPass@2026');
  }

  // 7. Clear old audit logs and record single fresh restart event
  console.log('-> Resetting security audit log...');
  await dbAsync.run('DELETE FROM audit_logs');
  await recordAudit({
    username: 'admin',
    role: 'admin',
    action: 'DATABASE_RESET_FRESH',
    targetType: 'system',
    targetId: 'all',
    details: { message: 'All demo participants, registrations, member/sub-admin accounts, and photos wiped via CLI.' },
    ipAddress: '127.0.0.1'
  });

  console.log('\n===============================================================');
  console.log('  SUCCESS: All demo details have been completely wiped!');
  console.log('  Preserved: Authoritative list of 32 NITs & Athletics Events');
  console.log('===============================================================\n');

  process.exit(0);
}

resetClean().catch((err) => {
  console.error('Failed to reset database:', err);
  process.exit(1);
});
