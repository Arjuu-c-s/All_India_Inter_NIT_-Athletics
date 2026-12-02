const readline = require('readline');
const { dbAsync } = require('../db/database');
const { initializeDatabase } = require('../db/initDb');
const { hashPassword } = require('../services/cryptoService');
const { recordAudit } = require('../services/auditService');

function askQuestion(query, isPassword = false) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

async function createAdmin() {
  await initializeDatabase();

  const args = process.argv.slice(2);
  let username = '';
  let password = '';
  let email = '';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--username' && args[i + 1]) username = args[i + 1];
    if (args[i] === '--password' && args[i + 1]) password = args[i + 1];
    if (args[i] === '--email' && args[i + 1]) email = args[i + 1];
  }

  console.log('\n--- Create Meet Administrator Account ---');

  if (!username) {
    username = await askQuestion('Enter Admin Username / User ID [default: nitc_admin]: ');
    if (!username) username = 'nitc_admin';
  }

  if (!password) {
    password = await askQuestion('Enter Admin Password (min 8 chars): ', true);
    while (!password || password.length < 8) {
      console.log('Password must be at least 8 characters.');
      password = await askQuestion('Enter Admin Password (min 8 chars): ', true);
    }
  }

  if (!email) {
    email = await askQuestion('Enter Admin Contact Email [default: sports_council@nitc.ac.in]: ');
    if (!email) email = 'sports_council@nitc.ac.in';
  }

  const existing = await dbAsync.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username]);
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  if (existing) {
    await dbAsync.run(
      'UPDATE users SET password_hash = ?, email = ?, status = "active", updated_at = ? WHERE id = ?',
      [passwordHash, email, now, existing.id]
    );
    console.log(`\nExisting user "${username}" updated and granted Administrator privileges.`);
  } else {
    const res = await dbAsync.run(
      `INSERT INTO users (username, password_hash, role, status, email, contact_person, created_at, updated_at)
       VALUES (?, ?, 'admin', 'active', ?, 'Meet Coordinator, NIT Calicut', ?, ?)`,
      [username, passwordHash, email, now, now]
    );

    await recordAudit({
      userId: res.lastID,
      username,
      role: 'admin',
      action: 'FIRST_ADMIN_CREATED',
      targetType: 'user',
      targetId: res.lastID,
      details: { username, email },
      ipAddress: '127.0.0.1'
    });

    console.log(`\nAdministrator account "${username}" created successfully (ID: ${res.lastID}).`);
  }

  console.log('You can now log in to the admin dashboard using these credentials.\n');
  process.exit(0);
}

createAdmin().catch((err) => {
  console.error('Error creating admin account:', err);
  process.exit(1);
});
