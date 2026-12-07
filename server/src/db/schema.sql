-- Meet Settings Singleton
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  meet_name TEXT NOT NULL DEFAULT 'All India Inter NIT Athletics & Yoga 2026-27',
  meet_year TEXT NOT NULL DEFAULT '2026-27',
  host_institute TEXT NOT NULL DEFAULT 'National Institute of Technology Calicut',
  meet_dates TEXT DEFAULT 'February 9 to 11',
  meet_venue TEXT DEFAULT 'NITC Physical Education Grounds & Track, Kozhikode',
  registration_deadline TEXT NOT NULL, -- ISO 8601 string in IST
  is_registration_open INTEGER NOT NULL DEFAULT 1, -- 1: Open, 0: Closed by Admin
  relay_roster_size INTEGER NOT NULL DEFAULT 6,
  relay_reserve_slots INTEGER NOT NULL DEFAULT 0,
  max_individual_per_nit INTEGER NOT NULL DEFAULT 2,
  max_non_relay_per_candidate INTEGER NOT NULL DEFAULT 3,
  yoga_max_men_per_nit INTEGER NOT NULL DEFAULT 5,
  yoga_max_women_per_nit INTEGER NOT NULL DEFAULT 5,
  notes TEXT,
  updated_at TEXT NOT NULL
);

-- Participating NITs (32 Institutes)
CREATE TABLE IF NOT EXISTS nits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  state TEXT NOT NULL,
  city TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Users (Admins, Sub-admins, and NIT Member Accounts)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  encrypted_password TEXT, -- AES-256-GCM ciphertext for NIT password reveal by Admin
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

-- Athletics Events
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('M', 'F')),
  type TEXT NOT NULL CHECK(type IN ('individual', 'relay')),
  notes TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(name, category)
);

-- Athletics Participants (Athletes per NIT)
CREATE TABLE IF NOT EXISTS participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nit_id INTEGER NOT NULL REFERENCES nits(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK(gender IN ('M', 'F')),
  date_of_birth TEXT, -- YYYY-MM-DD
  athlete_id TEXT,    -- Optional student/college ID
  photo_filename TEXT, -- Optional passport-size photo stored in uploads/photos
  chess_number TEXT UNIQUE, -- Bib Number: Unique across meet, assigned by Admin/Sub-admin
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Athletics Event Registrations (Mapping Participant <-> Event)
CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  nit_id INTEGER NOT NULL REFERENCES nits(id) ON DELETE CASCADE,
  is_reserve INTEGER NOT NULL DEFAULT 0, -- Legacy column retained for compatibility (all relay members equal = 0)
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(participant_id, event_id)
);

-- Athletics NIT Submission State
CREATE TABLE IF NOT EXISTS nit_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nit_id INTEGER UNIQUE NOT NULL REFERENCES nits(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'submitted', 'locked')),
  submitted_at TEXT,
  submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  admin_notes TEXT,
  updated_at TEXT NOT NULL
);

-- Yoga Participants (Separate from Athletics; all fields mandatory)
CREATE TABLE IF NOT EXISTS yoga_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nit_id INTEGER NOT NULL REFERENCES nits(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK(gender IN ('M', 'F')),
  date_of_birth TEXT NOT NULL,
  athlete_id TEXT NOT NULL,
  photo_filename TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Yoga NIT Submission State
CREATE TABLE IF NOT EXISTS yoga_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nit_id INTEGER UNIQUE NOT NULL REFERENCES nits(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'submitted', 'locked')),
  submitted_at TEXT,
  submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  admin_notes TEXT,
  updated_at TEXT NOT NULL
);

-- Separate Sport Officials (1 Manager required & 0+ Staff per NIT per sport)
CREATE TABLE IF NOT EXISTS sport_officials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nit_id INTEGER NOT NULL REFERENCES nits(id) ON DELETE CASCADE,
  sport TEXT NOT NULL CHECK(sport IN ('athletics', 'yoga')),
  role TEXT NOT NULL CHECK(role IN ('manager', 'staff')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  photo_filename TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details TEXT, -- JSON string
  ip_address TEXT,
  created_at TEXT NOT NULL
);

-- Indices for performance & constraints
CREATE INDEX IF NOT EXISTS idx_participants_nit ON participants(nit_id);
CREATE INDEX IF NOT EXISTS idx_participants_chess ON participants(chess_number);
CREATE INDEX IF NOT EXISTS idx_registrations_part ON registrations(participant_id);
CREATE INDEX IF NOT EXISTS idx_registrations_event ON registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_registrations_nit ON registrations(nit_id);
CREATE INDEX IF NOT EXISTS idx_yoga_participants_nit ON yoga_participants(nit_id);
CREATE INDEX IF NOT EXISTS idx_sport_officials_nit_sport ON sport_officials(nit_id, sport);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_sport_manager ON sport_officials(nit_id, sport) WHERE role = 'manager';
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
