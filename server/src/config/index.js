const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const config = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'nitc_fallback_jwt_secret_key_needs_override_in_prod',
  jwtExpiresIn: '24h',
  
  // AES-256-GCM encryption key for NIT password reversible encryption
  encryptionKey: process.env.APP_ENCRYPTION_KEY || 'd7a3f8c12480e925b6a713809e5b2c7e4d8a1f6c3b9e02745a8b9c1d2e3f4a5b',
  
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  dbPath: process.env.DB_PATH ? path.resolve(__dirname, '../../', process.env.DB_PATH) : path.resolve(__dirname, '../../data/athletics.db'),
  uploadDir: process.env.UPLOAD_DIR ? path.resolve(__dirname, '../../', process.env.UPLOAD_DIR) : path.resolve(__dirname, '../../uploads'),
  photosDir: process.env.PHOTOS_DIR ? path.resolve(__dirname, '../../', process.env.PHOTOS_DIR) : path.resolve(__dirname, '../../uploads/photos'),
  templatesDir: path.resolve(__dirname, '../../templates'),
  
  // Athletics registration defaults
  defaults: {
    meetName: 'All India Inter NIT Athletics Meet',
    meetYear: '2026',
    hostInstitute: 'National Institute of Technology Calicut',
    maxIndividualPerNit: 2,
    maxNonRelayPerCandidate: 3,
    relayRosterSize: 4,
    relayReserveSlots: 2,
    timezone: 'Asia/Kolkata', // IST (UTC+05:30)
  }
};

module.exports = config;
