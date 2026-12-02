const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const config = require('../config');
const { dbAsync } = require('../db/database');
const { verifyPassword, hashPassword } = require('../services/cryptoService');
const { recordAudit } = require('../services/auditService');
const { authenticateToken, requireRole } = require('../middleware/auth');

/**
 * POST /api/auth/login
 * Public authentication for Admin and NIT Member accounts.
 */
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide both user ID / username and password.'
      });
    }

    const user = await dbAsync.get(
      `SELECT u.*, n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code
       FROM users u
       LEFT JOIN nits n ON u.nit_id = n.id
       WHERE LOWER(u.username) = LOWER(?)`,
      [username.trim()]
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials. User ID not found.'
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'Your NIT account has been deactivated. Please contact the Meet Coordinator at NIT Calicut.'
      });
    }

    const passwordMatches = await verifyPassword(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials. Incorrect password.'
      });
    }

    // Update last login
    const now = new Date().toISOString();
    await dbAsync.run('UPDATE users SET last_login_at = ? WHERE id = ?', [now, user.id]);

    // Generate JWT with tokenVersion for revocation support
    const token = jwt.sign(
      {
        userId: user.id,
        username: user.username,
        role: user.role,
        nitId: user.nit_id,
        tokenVersion: user.token_version ?? 0
      },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    // Set HTTP-only cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    await recordAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action: 'LOGIN_SUCCESS',
      targetType: 'user',
      targetId: user.id,
      details: { role: user.role, nitId: user.nit_id },
      ipAddress: req.ip
    });

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        nitId: user.nit_id,
        nitName: user.nit_name,
        nitShortName: user.nit_short_name,
        nitCode: user.nit_code,
        email: user.email,
        contactPerson: user.contact_person
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Return current session info
 */
router.get('/me', authenticateToken, async (req, res, next) => {
  try {
    const user = await dbAsync.get(
      `SELECT u.id, u.username, u.role, u.nit_id, u.status, u.email, u.contact_person, u.contact_phone,
              n.name as nit_name, n.short_name as nit_short_name, n.code as nit_code
       FROM users u
       LEFT JOIN nits n ON u.nit_id = n.id
       WHERE u.id = ?`,
      [req.user.id]
    );

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    return res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        nitId: user.nit_id,
        nitName: user.nit_name,
        nitShortName: user.nit_short_name,
        nitCode: user.nit_code,
        email: user.email,
        contactPerson: user.contact_person,
        contactPhone: user.contact_phone
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ success: true, message: 'Logged out successfully.' });
});

/**
 * POST /api/auth/change-own-password
 */
router.post('/change-own-password', authenticateToken, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Please provide your current password and a new password with at least 6 characters.'
      });
    }

    const user = await dbAsync.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
    const matches = await verifyPassword(currentPassword, user.password_hash);
    if (!matches) {
      return res.status(400).json({ success: false, error: 'Current password is incorrect.' });
    }

    const newHash = await hashPassword(newPassword);
    const now = new Date().toISOString();

    // If user is NIT member, also update the encrypted copy so admin can retrieve if needed
    let encryptedCopy = user.encrypted_password;
    if (user.role === 'member') {
      const { encryptPassword } = require('../services/cryptoService');
      encryptedCopy = encryptPassword(newPassword);
    }

    await dbAsync.run(
      'UPDATE users SET password_hash = ?, encrypted_password = ?, updated_at = ? WHERE id = ?',
      [newHash, encryptedCopy, now, user.id]
    );

    await recordAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action: 'PASSWORD_CHANGED_BY_USER',
      targetType: 'user',
      targetId: user.id,
      details: { username: user.username },
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/admin-credentials
 * Allow Main Admin to update their own User ID and/or Password.
 * Strictly requires current password verification and Main Admin role.
 */
router.post('/admin-credentials', authenticateToken, requireRole('admin'), async (req, res, next) => {
  try {
    const { currentPassword, newUsername, newPassword } = req.body;

    if (!currentPassword) {
      return res.status(400).json({
        success: false,
        error: 'Current administrator password is required to make credential changes.'
      });
    }

    const adminUser = await dbAsync.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!adminUser) {
      return res.status(404).json({ success: false, error: 'Administrator account not found.' });
    }

    const matches = await verifyPassword(currentPassword, adminUser.password_hash);
    if (!matches) {
      await recordAudit({
        userId: req.user.id,
        username: req.user.username,
        role: 'admin',
        action: 'ADMIN_CREDENTIALS_CHANGE_FAILED',
        targetType: 'user',
        targetId: req.user.id,
        details: { reason: 'Incorrect current password supplied' },
        ipAddress: req.ip
      });
      return res.status(401).json({
        success: false,
        error: 'Current password is incorrect.'
      });
    }

    const trimmedUsername = newUsername !== undefined ? newUsername.trim() : '';
    const wantsUsernameChange = Boolean(trimmedUsername && trimmedUsername !== adminUser.username);
    const wantsPasswordChange = Boolean(newPassword && newPassword.length > 0);

    if (!wantsUsernameChange && !wantsPasswordChange) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a new User ID and/or a new Password to update.'
      });
    }

    let finalUsername = adminUser.username;
    if (wantsUsernameChange) {
      if (!/^[a-zA-Z0-9._-]{3,50}$/.test(trimmedUsername)) {
        return res.status(400).json({
          success: false,
          error: 'New User ID must be 3-50 characters using letters, numbers, dots, underscores, or hyphens.'
        });
      }
      const existing = await dbAsync.get(
        'SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?',
        [trimmedUsername, adminUser.id]
      );
      if (existing) {
        return res.status(400).json({
          success: false,
          error: `User ID "${trimmedUsername}" is already taken. Please choose another.`
        });
      }
      finalUsername = trimmedUsername;
    }

    let finalHash = adminUser.password_hash;
    if (wantsPasswordChange) {
      if (newPassword.length < 8) {
        return res.status(400).json({
          success: false,
          error: 'New password must be at least 8 characters long.'
        });
      }
      finalHash = await hashPassword(newPassword);
    }

    const nextTokenVersion = (adminUser.token_version ?? 0) + 1;
    const now = new Date().toISOString();

    await dbAsync.run(
      'UPDATE users SET username = ?, password_hash = ?, token_version = ?, updated_at = ? WHERE id = ?',
      [finalUsername, finalHash, nextTokenVersion, now, adminUser.id]
    );

    const freshToken = jwt.sign(
      {
        userId: adminUser.id,
        username: finalUsername,
        role: adminUser.role,
        nitId: adminUser.nit_id,
        tokenVersion: nextTokenVersion
      },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    res.cookie('token', freshToken, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    await recordAudit({
      userId: adminUser.id,
      username: finalUsername,
      role: 'admin',
      action: 'ADMIN_CREDENTIALS_UPDATED',
      targetType: 'user',
      targetId: adminUser.id,
      details: {
        previousUsername: adminUser.username,
        newUsername: finalUsername,
        passwordChanged: wantsPasswordChange
      },
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Administrator login credentials updated successfully.',
      token: freshToken,
      user: {
        id: adminUser.id,
        username: finalUsername,
        role: adminUser.role,
        nitId: adminUser.nit_id,
        email: adminUser.email,
        contactPerson: adminUser.contact_person
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
