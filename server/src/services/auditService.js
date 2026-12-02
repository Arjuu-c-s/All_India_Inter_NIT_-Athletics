const { dbAsync } = require('../db/database');

/**
 * Record an audit event.
 * NEVER stores plain or decrypted passwords in details.
 */
async function recordAudit({
  userId = null,
  username = 'system',
  role = 'system',
  action,
  targetType = null,
  targetId = null,
  details = {},
  ipAddress = null
}) {
  try {
    // Sanitize details to guarantee no sensitive credentials leak into logs
    const sanitizedDetails = { ...details };
    delete sanitizedDetails.password;
    delete sanitizedDetails.plainPassword;
    delete sanitizedDetails.passwordHash;
    delete sanitizedDetails.encryptedPassword;

    const detailsJson = JSON.stringify(sanitizedDetails);
    const now = new Date().toISOString();

    await dbAsync.run(
      `INSERT INTO audit_logs (
        user_id, username, role, action, target_type, target_id, details, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, username, role, action, targetType, targetId ? String(targetId) : null, detailsJson, ipAddress, now]
    );
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

/**
 * Retrieve audit logs with filtering and pagination
 */
async function getAuditLogs({ action, targetType, limit = 100, offset = 0 } = {}) {
  let sql = 'SELECT * FROM audit_logs WHERE 1=1';
  const params = [];

  if (action) {
    sql += ' AND action = ?';
    params.push(action);
  }
  if (targetType) {
    sql += ' AND target_type = ?';
    params.push(targetType);
  }

  sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const logs = await dbAsync.all(sql, params);
  const totalRow = await dbAsync.get('SELECT COUNT(*) as count FROM audit_logs');
  return {
    total: totalRow.count,
    logs: logs.map(l => ({
      ...l,
      details: l.details ? JSON.parse(l.details) : {}
    }))
  };
}

module.exports = {
  recordAudit,
  getAuditLogs
};
