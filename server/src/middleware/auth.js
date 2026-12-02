const jwt = require('jsonwebtoken');
const config = require('../config');
const { dbAsync } = require('../db/database');

/**
 * JWT Authentication Middleware
 */
async function authenticateToken(req, res, next) {
  let token = null;

  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in.'
    });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    
    // Check if user still exists and is active, and verify tokenVersion
    const user = await dbAsync.get(
      'SELECT id, username, role, nit_id, status, token_version FROM users WHERE id = ?',
      [decoded.userId]
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User account not found.'
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'This account has been deactivated by the Meet Administrator.'
      });
    }

    const tokenVer = decoded.tokenVersion ?? 0;
    const currentVer = user.token_version ?? 0;
    if (tokenVer !== currentVer) {
      return res.status(401).json({
        success: false,
        error: 'Your session has been revoked. Please sign in again.'
      });
    }

    // Attach verified user info to request
    req.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      nitId: user.nit_id
    };

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired session. Please sign in again.'
    });
  }
}

/**
 * Restrict route to specific roles
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Requires one of the following roles: ${roles.join(', ')}.`
      });
    }
    next();
  };
}

/**
 * Ensure an NIT member can ONLY access their assigned NIT data.
 * Main Admins and Sub-admins are granted access across all NITs.
 */
function requireNitAccess(req, res, next) {
  if (req.user.role === 'admin' || req.user.role === 'sub_admin') {
    return next();
  }

  const requestedNitId = parseInt(req.params.nitId || req.body.nitId || req.query.nitId, 10);
  if (!requestedNitId || req.user.nitId !== requestedNitId) {
    return res.status(403).json({
      success: false,
      error: 'Access denied: You are only authorized to view and modify data for your assigned institute.'
    });
  }

  next();
}

module.exports = {
  authenticateToken,
  requireRole,
  requireNitAccess
};
