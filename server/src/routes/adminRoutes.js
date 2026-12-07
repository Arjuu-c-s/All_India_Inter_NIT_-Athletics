const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { dbAsync } = require('../db/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const {
  hashPassword,
  verifyPassword,
  encryptPassword,
  decryptPassword,
  generateSecurePassword
} = require('../services/cryptoService');
const { recordAudit, getAuditLogs } = require('../services/auditService');

// All admin routes require authentication first; per-route middleware enforces Admin vs Sub-admin
router.use(authenticateToken);

/**
 * =========================================================================
 * MAIN ADMIN ONLY: USER MANAGEMENT, CREDENTIALS, AUDIT & SYSTEM RESET
 * =========================================================================
 */

/**
 * GET /api/admin/accounts
 * List all Member and Sub-admin accounts with search & role filter (Main Admin only)
 */
router.get('/accounts', requireRole('admin'), async (req, res, next) => {
  try {
    const { role, search } = req.query;
    let sql = `
      SELECT u.id, u.username, u.role, u.nit_id, u.status, u.email, u.contact_person, u.contact_phone,
             u.last_login_at, u.created_at, u.updated_at,
             n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code,
             s.status as submission_status, s.submitted_at,
             (SELECT COUNT(*) FROM participants WHERE nit_id = u.nit_id) as participant_count
      FROM users u
      LEFT JOIN nits n ON u.nit_id = n.id
      LEFT JOIN nit_submissions s ON u.nit_id = s.nit_id
      WHERE u.role IN ('member', 'sub_admin')
    `;
    const params = [];

    if (role && ['member', 'sub_admin'].includes(role)) {
      sql += ' AND u.role = ?';
      params.push(role);
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      sql += ' AND (u.username LIKE ? OR u.contact_person LIKE ? OR u.email LIKE ? OR n.name LIKE ? OR n.short_name LIKE ? OR n.code LIKE ?)';
      params.push(term, term, term, term, term, term);
    }

    sql += " ORDER BY CASE WHEN u.role = 'sub_admin' THEN 0 ELSE 1 END, COALESCE(n.name, u.contact_person, u.username) ASC";

    const accounts = await dbAsync.all(sql, params);
    res.json({ success: true, accounts });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/accounts
 * Main Admin creates a Member or Sub-admin account.
 * For Member: requires nitId, stores bcrypt hash AND AES-256-GCM ciphertext.
 * For Sub-admin: nit_id is null, stores bcrypt hash.
 */
router.post('/accounts', requireRole('admin'), async (req, res, next) => {
  try {
    const { username, password, role = 'member', nitId, email, contactPerson, contactPhone } = req.body;

    if (!['member', 'sub_admin'].includes(role)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role. Account role must be "member" or "sub_admin".'
      });
    }

    if (!username || !username.trim()) {
      return res.status(400).json({
        success: false,
        error: 'User ID / Username is required.'
      });
    }

    let nit = null;
    let resolvedNitId = null;

    if (role === 'member') {
      if (!nitId) {
        return res.status(400).json({
          success: false,
          error: 'Assigned NIT is required for Member accounts.'
        });
      }
      nit = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [nitId]);
      if (!nit) {
        return res.status(404).json({ success: false, error: 'Assigned NIT not found.' });
      }
      resolvedNitId = nit.id;
    }

    const cleanUsername = username.trim();
    const existing = await dbAsync.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [cleanUsername]);
    if (existing) {
      return res.status(400).json({
        success: false,
        error: `User ID "${cleanUsername}" is already assigned to another account.`
      });
    }

    const plainPassword = password && password.trim() ? password.trim() : generateSecurePassword(12);
    const passwordHash = await hashPassword(plainPassword);
    const encryptedPassword = role === 'member' ? encryptPassword(plainPassword) : null;
    const now = new Date().toISOString();

    const result = await dbAsync.run(
      `INSERT INTO users (
        username, password_hash, encrypted_password, role, nit_id, status,
        email, contact_person, contact_phone, token_version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, 0, ?, ?)`,
      [
        cleanUsername,
        passwordHash,
        encryptedPassword,
        role,
        resolvedNitId,
        email ? email.trim() : null,
        contactPerson ? contactPerson.trim() : null,
        contactPhone ? contactPhone.trim() : null,
        now,
        now
      ]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: 'ACCOUNT_CREATED',
      targetType: 'user',
      targetId: result.lastID,
      details: {
        createdUsername: cleanUsername,
        createdRole: role,
        assignedNit: nit ? nit.short_name : null,
        nitId: resolvedNitId
      },
      ipAddress: req.ip
    });

    res.status(201).json({
      success: true,
      message: role === 'sub_admin'
        ? `Sub-admin account "${cleanUsername}" created successfully.`
        : `Member account for ${nit.short_name} created successfully.`,
      account: {
        id: result.lastID,
        username: cleanUsername,
        role,
        nitId: resolvedNitId,
        nitName: nit ? nit.name : null,
        status: 'active',
        initialPassword: plainPassword
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/admin/accounts/:userId
 * Main Admin edits a Member or Sub-admin account (name, user ID, role, NIT, institute code, status, email, phone, optional password)
 */
router.put('/accounts/:userId', requireRole('admin'), async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    const targetUser = await dbAsync.get('SELECT * FROM users WHERE id = ?', [userId]);

    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }

    if (targetUser.role === 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Main Administrator credentials must be updated from the Admin Login Credentials settings.'
      });
    }

    const {
      username,
      role,
      nitId,
      nitCode,
      status,
      email,
      contactPerson,
      contactPhone,
      newPassword
    } = req.body;

    const nextRole = role || targetUser.role;
    if (!['member', 'sub_admin'].includes(nextRole)) {
      return res.status(400).json({ success: false, error: 'Role must be "member" or "sub_admin".' });
    }

    const nextStatus = status || targetUser.status;
    if (!['active', 'inactive'].includes(nextStatus)) {
      return res.status(400).json({ success: false, error: 'Status must be "active" or "inactive".' });
    }

    const nextUsername = username !== undefined ? username.trim() : targetUser.username;
    if (!nextUsername) {
      return res.status(400).json({ success: false, error: 'User ID cannot be empty.' });
    }

    const usernameConflict = await dbAsync.get(
      'SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?',
      [nextUsername, userId]
    );
    if (usernameConflict) {
      return res.status(400).json({
        success: false,
        error: `User ID "${nextUsername}" is already in use by another account.`
      });
    }

    let nextNitId = null;
    let nitRecord = null;
    if (nextRole === 'member') {
      const parsedNitId = nitId !== undefined && nitId !== '' ? parseInt(nitId, 10) : targetUser.nit_id;
      if (!parsedNitId) {
        return res.status(400).json({ success: false, error: 'Assigned NIT is required for Member accounts.' });
      }
      nitRecord = await dbAsync.get('SELECT * FROM nits WHERE id = ?', [parsedNitId]);
      if (!nitRecord) {
        return res.status(404).json({ success: false, error: 'Assigned NIT not found.' });
      }
      nextNitId = nitRecord.id;

      // Update NIT Institute Code if modified by Admin
      if (nitCode && nitCode.trim().toUpperCase() !== nitRecord.code) {
        const cleanCode = nitCode.trim().toUpperCase();
        const codeConflict = await dbAsync.get('SELECT id FROM nits WHERE UPPER(code) = ? AND id != ?', [cleanCode, nitRecord.id]);
        if (codeConflict) {
          return res.status(400).json({
            success: false,
            error: `Institute code "${cleanCode}" is already assigned to another NIT.`
          });
        }
        await dbAsync.run('UPDATE nits SET code = ?, updated_at = ? WHERE id = ?', [
          cleanCode,
          new Date().toISOString(),
          nitRecord.id
        ]);
      }
    }

    let nextPasswordHash = targetUser.password_hash;
    let nextEncryptedPassword = targetUser.encrypted_password;
    let passwordChanged = false;

    if (newPassword && newPassword.trim()) {
      const plain = newPassword.trim();
      nextPasswordHash = await hashPassword(plain);
      nextEncryptedPassword = nextRole === 'member' ? encryptPassword(plain) : null;
      passwordChanged = true;
    } else if (nextRole === 'sub_admin') {
      nextEncryptedPassword = null;
    }

    // Revoke existing sessions if sensitive credentials, status, role, or NIT assignment changed
    const credentialsOrAccessChanged =
      nextUsername !== targetUser.username ||
      nextRole !== targetUser.role ||
      nextStatus !== targetUser.status ||
      nextNitId !== targetUser.nit_id ||
      passwordChanged;

    const nextTokenVersion = (targetUser.token_version ?? 0) + (credentialsOrAccessChanged ? 1 : 0);
    const now = new Date().toISOString();

    await dbAsync.run(
      `UPDATE users SET
        username = ?,
        password_hash = ?,
        encrypted_password = ?,
        role = ?,
        nit_id = ?,
        status = ?,
        email = ?,
        contact_person = ?,
        contact_phone = ?,
        token_version = ?,
        updated_at = ?
       WHERE id = ?`,
      [
        nextUsername,
        nextPasswordHash,
        nextEncryptedPassword,
        nextRole,
        nextNitId,
        nextStatus,
        email !== undefined ? (email ? email.trim() : null) : targetUser.email,
        contactPerson !== undefined ? (contactPerson ? contactPerson.trim() : null) : targetUser.contact_person,
        contactPhone !== undefined ? (contactPhone ? contactPhone.trim() : null) : targetUser.contact_phone,
        nextTokenVersion,
        now,
        userId
      ]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: 'ACCOUNT_UPDATED',
      targetType: 'user',
      targetId: userId,
      details: {
        previousUsername: targetUser.username,
        updatedUsername: nextUsername,
        previousRole: targetUser.role,
        updatedRole: nextRole,
        status: nextStatus,
        nitId: nextNitId,
        passwordChanged,
        sessionRevoked: credentialsOrAccessChanged
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Account "${nextUsername}" updated successfully.`
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/accounts/:userId/status
 * Activate or deactivate a Member or Sub-admin account (revokes active sessions on deactivate)
 */
router.patch('/accounts/:userId/status', requireRole('admin'), async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { status } = req.body;

    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Status must be active or inactive.' });
    }

    const targetUser = await dbAsync.get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'Account not found.' });
    }

    if (targetUser.role === 'admin') {
      return res.status(403).json({ success: false, error: 'Cannot deactivate the main administrator account.' });
    }

    const now = new Date().toISOString();
    const nextTokenVersion = (targetUser.token_version ?? 0) + (status === 'inactive' ? 1 : 0);

    await dbAsync.run('UPDATE users SET status = ?, token_version = ?, updated_at = ? WHERE id = ?', [
      status,
      nextTokenVersion,
      now,
      userId
    ]);

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: status === 'active' ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED',
      targetType: 'user',
      targetId: userId,
      details: { username: targetUser.username, role: targetUser.role, previousStatus: targetUser.status, newStatus: status },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Account "${targetUser.username}" is now ${status}.`
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/accounts/:userId/reset-password
 * Reset a Member or Sub-admin account's password and revoke older sessions
 */
router.post('/accounts/:userId/reset-password', requireRole('admin'), async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { newPassword } = req.body;

    const targetUser = await dbAsync.get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'Account not found.' });
    }

    if (targetUser.role === 'admin') {
      return res.status(403).json({ success: false, error: 'Use Admin Login Credentials settings to change main Admin password.' });
    }

    const plainPassword = newPassword && newPassword.trim() ? newPassword.trim() : generateSecurePassword(12);
    const passwordHash = await hashPassword(plainPassword);
    const encryptedPassword = targetUser.role === 'member' ? encryptPassword(plainPassword) : null;
    const nextTokenVersion = (targetUser.token_version ?? 0) + 1;
    const now = new Date().toISOString();

    await dbAsync.run(
      'UPDATE users SET password_hash = ?, encrypted_password = ?, token_version = ?, updated_at = ? WHERE id = ?',
      [passwordHash, encryptedPassword, nextTokenVersion, now, userId]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: 'PASSWORD_RESET',
      targetType: 'user',
      targetId: userId,
      details: { targetUsername: targetUser.username, targetRole: targetUser.role },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Password for "${targetUser.username}" reset successfully.`,
      newPassword: plainPassword
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/accounts/:userId
 * Delete a Member or Sub-admin account while preserving participants, registrations, and audit history.
 * Immediately invalidates active sessions for that user.
 */
router.delete('/accounts/:userId', requireRole('admin'), async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    const targetUser = await dbAsync.get(
      `SELECT u.*, n.short_name as nit_short_name
       FROM users u
       LEFT JOIN nits n ON u.nit_id = n.id
       WHERE u.id = ?`,
      [userId]
    );

    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }

    if (targetUser.role === 'admin') {
      return res.status(403).json({
        success: false,
        error: 'The main Administrator account cannot be deleted.'
      });
    }

    // Clear submitted_by FK references cleanly so submissions stay intact
    await dbAsync.run('UPDATE nit_submissions SET submitted_by = NULL WHERE submitted_by = ?', [userId]);

    // Guard against legacy document_uploads table if present
    const legacyDocTable = await dbAsync.get(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='document_uploads'"
    );
    if (legacyDocTable) {
      await dbAsync.run('UPDATE document_uploads SET uploaded_by = NULL WHERE uploaded_by = ?', [userId]);
    }

    // Delete user record -> active JWT sessions fail authenticateToken immediately
    await dbAsync.run('DELETE FROM users WHERE id = ?', [userId]);

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: 'ACCOUNT_DELETED',
      targetType: 'user',
      targetId: userId,
      details: {
        deletedUsername: targetUser.username,
        deletedRole: targetUser.role,
        assignedNit: targetUser.nit_short_name || null,
        preservesParticipantData: true
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Account "${targetUser.username}" deleted and active sessions revoked. All institute participants and registrations have been preserved.`
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/reauth-reveal-password
 * Securely retrieves an NIT Member account's current password (Main Admin only).
 */
router.post('/reauth-reveal-password', requireRole('admin'), async (req, res, next) => {
  try {
    const { adminPassword, targetUserId } = req.body;

    if (!adminPassword || !targetUserId) {
      return res.status(400).json({
        success: false,
        error: 'Admin authentication and target account ID are required.'
      });
    }

    // 1. Verify current Admin password
    const adminUser = await dbAsync.get('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    const matches = await verifyPassword(adminPassword, adminUser.password_hash);

    if (!matches) {
      await recordAudit({
        userId: req.user.id,
        username: req.user.username,
        role: 'admin',
        action: 'PASSWORD_REVEAL_FAILED_BAD_REAUTH',
        targetType: 'user',
        targetId: targetUserId,
        details: { reason: 'Incorrect admin re-authentication password' },
        ipAddress: req.ip
      });

      return res.status(401).json({
        success: false,
        error: 'Admin re-authentication failed. Incorrect administrator password.'
      });
    }

    // 2. Fetch target NIT Member account
    const targetUser = await dbAsync.get(
      `SELECT u.id, u.username, u.role, u.encrypted_password, n.short_name as nit_name
       FROM users u
       LEFT JOIN nits n ON u.nit_id = n.id
       WHERE u.id = ?`,
      [targetUserId]
    );

    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'Target account not found.' });
    }

    if (!targetUser.encrypted_password) {
      return res.status(400).json({
        success: false,
        error: 'No encrypted password copy stored for this account. Please reset the account password.'
      });
    }

    // 3. Decrypt password
    const plainPassword = decryptPassword(targetUser.encrypted_password);

    // 4. Audit password reveal (STRICT RULE: never store password in audit details)
    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: 'PASSWORD_REVEALED',
      targetType: 'user',
      targetId: targetUserId,
      details: {
        targetUsername: targetUser.username,
        assignedNit: targetUser.nit_name
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      username: targetUser.username,
      nitName: targetUser.nit_name,
      revealedPassword: plainPassword
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/audit-logs
 * View audit history with filters (Main Admin only)
 */
router.get('/audit-logs', requireRole('admin'), async (req, res, next) => {
  try {
    const { action, targetType, limit, offset } = req.query;
    const result = await getAuditLogs({
      action,
      targetType,
      limit: parseInt(limit, 10) || 100,
      offset: parseInt(offset, 10) || 0
    });

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/reset-meet-fresh
 * Wipe all demo data (Main Admin ONLY; strictly denied to Sub-admins & Members)
 */
router.post('/reset-meet-fresh', requireRole('admin'), async (req, res, next) => {
  try {
    const { adminPassword } = req.body;

    if (!adminPassword) {
      return res.status(400).json({
        success: false,
        error: 'Admin authentication password is required to confirm fresh reset.'
      });
    }

    const adminUser = await dbAsync.get('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    const matches = await verifyPassword(adminPassword, adminUser.password_hash);

    if (!matches) {
      return res.status(401).json({
        success: false,
        error: 'Authentication failed: Incorrect administrator password.'
      });
    }

    // 1. Delete all Athletics + Yoga participants, officials, and photos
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

    // 2. Clean legacy document_uploads if table exists
    const legacyDocTable = await dbAsync.get(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='document_uploads'"
    );
    if (legacyDocTable) {
      const docs = await dbAsync.all('SELECT file_path FROM document_uploads');
      for (const d of docs) {
        if (d.file_path && fs.existsSync(d.file_path)) {
          try { fs.unlinkSync(d.file_path); } catch (e) {}
        }
      }
      await dbAsync.run('DELETE FROM document_uploads');
    }

    // 3. Delete all member and sub_admin accounts (preserves Main Admin)
    await dbAsync.run("DELETE FROM users WHERE role IN ('member', 'sub_admin')");

    // 4. Reset all NIT submission statuses back to 'draft'
    const now = new Date().toISOString();
    await dbAsync.run(
      "UPDATE nit_submissions SET status = 'draft', submitted_at = NULL, submitted_by = NULL, admin_notes = NULL, updated_at = ?",
      [now]
    );
    await dbAsync.run(
      "UPDATE yoga_submissions SET status = 'draft', submitted_at = NULL, submitted_by = NULL, admin_notes = NULL, updated_at = ?",
      [now]
    );

    // 5. Reset settings to clean default deadline (14 days from now)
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

    // 6. Clear old audit logs and write restart event
    await dbAsync.run('DELETE FROM audit_logs');
    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: 'admin',
      action: 'DATABASE_RESET_FRESH',
      targetType: 'system',
      targetId: 'all',
      details: {
        message: 'All demo participants, registrations, member/sub-admin accounts, and photos wiped. System restored to fresh state.',
        resetBy: req.user.username
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'All demo details deleted successfully! The meet is now fresh, clean, and ready for official registrations.'
    });
  } catch (err) {
    next(err);
  }
});

/**
 * =========================================================================
 * OPERATIONAL ADMIN ROUTES (ACCESSIBLE TO BOTH MAIN ADMIN & SUB-ADMIN)
 * =========================================================================
 */

/**
 * GET /api/admin/stats
 * Overview dashboard metrics (Word document stats removed)
 */
router.get('/stats', requireRole('admin', 'sub_admin'), async (req, res, next) => {
  try {
    const totalNits = await dbAsync.get('SELECT COUNT(*) as count FROM nits WHERE is_active = 1');
    const totalAthletes = await dbAsync.get('SELECT COUNT(*) as count FROM participants');
    const maleAthletes = await dbAsync.get("SELECT COUNT(*) as count FROM participants WHERE gender = 'M'");
    const femaleAthletes = await dbAsync.get("SELECT COUNT(*) as count FROM participants WHERE gender = 'F'");
    const assignedBibs = await dbAsync.get('SELECT COUNT(*) as count FROM participants WHERE chess_number IS NOT NULL AND chess_number != ""');
    const unassignedBibs = await dbAsync.get('SELECT COUNT(*) as count FROM participants WHERE chess_number IS NULL OR chess_number = ""');
    const totalEvents = await dbAsync.get('SELECT COUNT(*) as count FROM events');
    const totalEntries = await dbAsync.get('SELECT COUNT(*) as count FROM registrations');
    const submittedNits = await dbAsync.get("SELECT COUNT(*) as count FROM nit_submissions WHERE status = 'submitted'");

    res.json({
      success: true,
      stats: {
        totalNits: totalNits.count,
        totalAthletes: totalAthletes.count,
        maleAthletes: maleAthletes.count,
        femaleAthletes: femaleAthletes.count,
        assignedChess: assignedBibs.count,
        unassignedChess: unassignedBibs.count,
        assignedBibs: assignedBibs.count,
        unassignedBibs: unassignedBibs.count,
        totalEvents: totalEvents.count,
        totalEntries: totalEntries.count,
        submittedNits: submittedNits.count
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Shared handler: Assign or update a Bib Number for a candidate
 */
async function handleAssignBibNumber(req, res, next) {
  try {
    const { participantId } = req.body;
    const rawBib = req.body.bibNumber !== undefined ? req.body.bibNumber : req.body.chessNumber;

    if (!participantId) {
      return res.status(400).json({ success: false, error: 'Participant ID is required.' });
    }

    const participant = await dbAsync.get(
      `SELECT p.*, n.short_name as nit_short_name
       FROM participants p
       JOIN nits n ON p.nit_id = n.id
       WHERE p.id = ?`,
      [participantId]
    );

    if (!participant) {
      return res.status(404).json({ success: false, error: 'Participant not found.' });
    }

    const trimmedBib = rawBib ? String(rawBib).trim() : null;
    if (!trimmedBib) {
      return res.status(400).json({
        success: false,
        error: 'Bib Number is required. Use the Unassign Bib Number action to clear an existing Bib Number.'
      });
    }

    // Check duplicate Bib Number across entire meet
    const existing = await dbAsync.get(
      'SELECT id, name, nit_id FROM participants WHERE chess_number = ? AND id != ?',
      [trimmedBib, participantId]
    );
    if (existing) {
      const ownerNit = await dbAsync.get('SELECT short_name FROM nits WHERE id = ?', [existing.nit_id]);
      return res.status(400).json({
        success: false,
        error: `Bib Number "${trimmedBib}" is already assigned to "${existing.name}" (${ownerNit ? ownerNit.short_name : 'NIT'}). Bib Numbers must be unique across the entire meet.`
      });
    }

    const previousBib = participant.chess_number;
    const now = new Date().toISOString();

    await dbAsync.run(
      'UPDATE participants SET chess_number = ?, updated_at = ? WHERE id = ?',
      [trimmedBib, now, participantId]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'BIB_NUMBER_ASSIGNED',
      targetType: 'participant',
      targetId: participantId,
      details: {
        candidateName: participant.name,
        nit: participant.nit_short_name,
        previousBibNumber: previousBib,
        newBibNumber: trimmedBib
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Bib Number "${trimmedBib}" assigned to ${participant.name}.`,
      participantId,
      bibNumber: trimmedBib,
      chessNumber: trimmedBib
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Shared handler: Unassign (clear) a Bib Number without deleting the participant
 * Restricted strictly to Admin and Sub-admin.
 */
async function handleUnassignBibNumber(req, res, next) {
  try {
    const participantId = req.body.participantId || req.params.participantId;
    if (!participantId) {
      return res.status(400).json({ success: false, error: 'Participant ID is required.' });
    }

    const participant = await dbAsync.get(
      `SELECT p.*, n.short_name as nit_short_name
       FROM participants p
       JOIN nits n ON p.nit_id = n.id
       WHERE p.id = ?`,
      [participantId]
    );

    if (!participant) {
      return res.status(404).json({ success: false, error: 'Participant not found.' });
    }

    if (!participant.chess_number) {
      return res.status(400).json({
        success: false,
        error: `Participant "${participant.name}" does not currently have an assigned Bib Number.`
      });
    }

    const previousBib = participant.chess_number;
    const now = new Date().toISOString();

    await dbAsync.run(
      'UPDATE participants SET chess_number = NULL, updated_at = ? WHERE id = ?',
      [now, participantId]
    );

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'BIB_NUMBER_UNASSIGNED',
      targetType: 'participant',
      targetId: participantId,
      details: {
        candidateName: participant.name,
        nit: participant.nit_short_name,
        previousBibNumber: previousBib
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Bib Number "${previousBib}" unassigned from ${participant.name}.`,
      participantId: participant.id,
      previousBibNumber: previousBib
    });
  } catch (err) {
    next(err);
  }
}

router.post('/chess-numbers/assign', requireRole('admin', 'sub_admin'), handleAssignBibNumber);
router.post('/bib-numbers/assign', requireRole('admin', 'sub_admin'), handleAssignBibNumber);
router.post('/chess-numbers/unassign', requireRole('admin', 'sub_admin'), handleUnassignBibNumber);
router.post('/bib-numbers/unassign', requireRole('admin', 'sub_admin'), handleUnassignBibNumber);

/**
 * Shared handler: Auto-generate and assign Bib Numbers for unassigned candidates
 */
async function handleBulkAssignBibNumbers(req, res, next) {
  try {
    const { strategy, startNumber = 101, prefix = '', nitId = null } = req.body;

    let query = `
      SELECT p.id, p.name, p.gender, p.nit_id, n.code as nit_code, n.short_name as nit_name
      FROM participants p
      JOIN nits n ON p.nit_id = n.id
      WHERE (p.chess_number IS NULL OR p.chess_number = '')
    `;
    const params = [];

    if (nitId) {
      query += ' AND p.nit_id = ?';
      params.push(nitId);
    }

    query += ' ORDER BY n.code ASC, p.gender ASC, p.name ASC';

    const unassigned = await dbAsync.all(query, params);
    if (unassigned.length === 0) {
      return res.json({
        success: true,
        message: 'No unassigned candidates found.',
        assignedCount: 0
      });
    }

    const existingBibs = await dbAsync.all('SELECT chess_number FROM participants WHERE chess_number IS NOT NULL');
    const usedSet = new Set(existingBibs.map(r => r.chess_number.toLowerCase()));

    let currentNum = parseInt(startNumber, 10) || 101;
    let assignedCount = 0;
    const assignments = [];
    const now = new Date().toISOString();

    for (const p of unassigned) {
      let candidateBib = '';
      if (strategy === 'institute_prefix') {
        let seq = 1;
        do {
          candidateBib = `${p.nit_code}-${String(seq).padStart(3, '0')}`;
          seq++;
        } while (usedSet.has(candidateBib.toLowerCase()));
      } else {
        do {
          candidateBib = prefix ? `${prefix}${currentNum}` : String(currentNum);
          currentNum++;
        } while (usedSet.has(candidateBib.toLowerCase()));
      }

      usedSet.add(candidateBib.toLowerCase());
      await dbAsync.run(
        'UPDATE participants SET chess_number = ?, updated_at = ? WHERE id = ?',
        [candidateBib, now, p.id]
      );
      assignedCount++;
      assignments.push({ id: p.id, name: p.name, bibNumber: candidateBib, chessNumber: candidateBib });
    }

    await recordAudit({
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      action: 'BIB_NUMBER_BULK_ASSIGNED',
      targetType: 'participants',
      targetId: 'multiple',
      details: {
        strategy,
        assignedCount,
        nitFilter: nitId || 'all'
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Successfully allocated Bib Numbers to ${assignedCount} candidate(s).`,
      assignedCount,
      assignments
    });
  } catch (err) {
    next(err);
  }
}

router.post('/chess-numbers/bulk-assign', requireRole('admin', 'sub_admin'), handleBulkAssignBibNumbers);
router.post('/bib-numbers/bulk-assign', requireRole('admin', 'sub_admin'), handleBulkAssignBibNumbers);

module.exports = router;
