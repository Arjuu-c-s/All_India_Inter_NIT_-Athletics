# All India Inter NIT Athletics Meet - Registration Management System
**Host Institute:** National Institute of Technology Calicut (NITC)  
**Location:** NITC Physical Education Grounds & Track, Kozhikode, Kerala  

A complete, production-ready web application built for **NIT Calicut** to administer registrations, manage delegation rosters, enforce athletic eligibility rules, allocate unique chess numbers, and generate official start lists and PDFs for the **All India Inter NIT Athletics Meet**.

---

## Table of Contents
1. [Key Features & Highlights](#key-features--highlights)
2. [Architecture & Technology Stack](#architecture--technology-stack)
3. [Users, Roles & Security Architecture](#users-roles--security-architecture)
   - [Password Retrieval & AES-256-GCM Encryption](#password-retrieval--aes-256-gcm-encryption)
   - [Admin Re-Authentication Guard](#admin-re-authentication-guard)
   - [Strict Data Isolation](#strict-data-isolation)
4. [Athletic Meet Business Rules](#athletic-meet-business-rules)
5. [Authoritative List of 32 NITs](#authoritative-list-of-32-nits)
6. [Word Document (.docx) Upload & Verification](#word-document-docx-upload--verification)
7. [Official PDF Reports & CSV Exports](#official-pdf-reports--csv-exports)
8. [Setup & Quickstart Guide](#setup--quickstart-guide)
9. [Running Integration Tests](#running-integration-tests)
10. [Evaluation Demo Accounts](#evaluation-demo-accounts)
11. [Deployment Guide](#deployment-guide)

---

## Key Features & Highlights

- **No Public Self-Registration:** Accounts for each of the 32 National Institutes of Technology are created by the Meet Administrator and distributed manually outside the app.
- **Secure Password Retrieval with Re-Authentication:** Admin can view an NIT's current password at any time. Passwords are stored with AES-256-GCM encryption using a server-side key kept outside the database. Admins must re-authenticate with their password before revealing credentials. Every reveal is audited; passwords are never logged or exported.
- **Strict Multi-Institute Isolation:** An NIT member can access and modify only their assigned institute's roster and documents. Admins maintain full oversight and administrative correction capabilities across all institutes.
- **Server-Side Athletics Rules Engine:**
  1. **Institute Event Quota:** Max 2 participants per NIT in each individual event.
  2. **Candidate Workload Limit:** Max 3 non-relay events per candidate.
  3. **Relay Flexibility:** Candidates may participate solely in relay events without individual events.
  4. **Relay Exclusion:** Relay participation does *not* count toward the 3-event limit.
  5. **Configurable Rosters:** Relay starters (default 4) and reserve slots (default 2) configurable by the admin.
  6. **Anti-Duplication:** Prevents duplicate candidate entries in the same event.
  7. **Single Shared Deadline in IST:** One uniform deadline applies to every event and institute, with a real-time countdown timer in India Standard Time.
- **Word Document (.docx) Workflow:** Download official styled `.docx` template, upload completed roster, preview and correct parsed records before importing, and retain original files for admin inspection.
- **Chess Number Allocation:** Allocate chess numbers individually or via bulk auto-generator (by institute code prefix or sequential numbering). Prevents duplicate numbers across the meet and clearly flags unassigned athletes.
- **Publication-Ready Vector PDFs:** Event-wise start lists and Institute-wise delegation lists with repeated table headers, page numbers (`Page X of Y`), and IST generation timestamps.
- **Full Audit Trail:** Immutable log of sensitive admin actions (account creation, status toggles, password resets, password reveals, chess number assignments, and registration edits).

---

## Architecture & Technology Stack

The project is structured with clean separation of concerns:

```
nitc-inter-nit-athletics/
├── client/                     # Frontend Application (React + Vite + Tailwind CSS)
│   ├── src/
│   │   ├── components/         # Reusable UI components (Navbar, Modals, Badges, Countdown)
│   │   ├── context/            # AuthContext (JWT management & session state)
│   │   ├── pages/              # AdminDashboard, MemberDashboard, Login
│   │   └── services/           # Universal API client & blob download helpers
│   ├── index.html
│   ├── tailwind.config.js
│   └── vite.config.js
├── server/                     # Backend API & Server (Node.js + Express)
│   ├── src/
│   │   ├── config/             # Environment, encryption key, & defaults
│   │   ├── db/                 # SQLite database, schema, migrations, seeders
│   │   ├── middleware/         # JWT auth, roleGuard, NIT isolation, errorHandler
│   │   ├── routes/             # REST API route controllers
│   │   ├── scripts/            # Admin creation CLI, demo seeder, test suite
│   │   ├── services/           # Crypto, Audit, Docx, PDF, & Validation engines
│   │   ├── app.js              # Express app setup & SPA fallback
│   │   └── server.js           # Server entrypoint
│   ├── data/                   # SQLite database persistent storage
│   ├── uploads/                # Secure storage for uploaded Word documents
│   └── .env.example            # Environment configuration template
├── package.json                # Root orchestration scripts
└── README.md
```

### Stack Choice Rationale
- **Backend:** Node.js + Express provides a fast, robust REST API with native stream handling for vector PDFs (`pdfkit`) and Word document parsing/generation (`docx`, `mammoth`).
- **Database:** SQLite (`sqlite3`) with WAL (Write-Ahead Logging) and foreign key constraints enabled. Delivers zero-latency persistent local data without external database server overhead, while easily migrating to PostgreSQL for large-scale enterprise deployments.
- **Frontend:** React 19 + Vite 6 provides sub-second builds, responsive data tables, instant state updates, and accessible forms.
- **Styling:** Tailwind CSS tailored with NIT Calicut collegiate athletics color tokens (Deep Navy, Athletic Gold, Crimson, and Emerald).

---

## Users, Roles & Security Architecture

### Roles
1. **Meet Administrator (`admin`):**
   - Full read/write access to all 32 NIT delegations.
   - Creates, manages, activates/deactivates NIT accounts.
   - Configures meet settings, relay roster size, and shared registration deadline.
   - Looks up and retrieves NIT passwords after re-authentication.
   - Manages athletic events and modifies any participant's registrations.
   - Assigns, edits, or bulk-allocates chess numbers across the entire meet.
   - Reviews and downloads uploaded Word documents.
   - Downloads official event-wise and institute-wise PDFs.
2. **NIT Member (`member`):**
   - Strictly scoped to their assigned institute (`req.user.nitId`).
   - Manages athlete roster and event selections for their NIT.
   - Downloads the official Word `.docx` template and uploads filled document.
   - Previews and verifies extracted records before importing into the active roster.
   - Saves drafts or performs final submission.
   - Downloads institute entry summary PDF and CSV.

### Password Retrieval & AES-256-GCM Encryption
To satisfy the requirement that the Meet Admin can look up an NIT's current password for manual communication outside the app, the application implements a dual-security model:
1. **Login Verifier:** Standard one-way **bcrypt** hashing (`bcrypt.hash(password, 10)`) used for authentication.
2. **Reversible Storage:** Two-way **AES-256-GCM** authenticated encryption stored in `users.encrypted_password`.
3. **Key Isolation:** The encryption key (`APP_ENCRYPTION_KEY`) is a 32-byte (64 hex character) key stored strictly in the server environment/`.env`, **outside the database**.
4. **Ciphertext Format:** `ivHex:authTagHex:encryptedHex` using random 96-bit IVs and 128-bit GCM authentication tags with Additional Authenticated Data (`AAD`).

### Admin Re-Authentication Guard
When an administrator clicks **"Retrieve Pass"** on an NIT account:
- The server does **not** expose passwords via standard endpoints.
- An interactive security modal prompts the admin to re-enter their own password.
- `POST /api/admin/reauth-reveal-password` verifies the admin's bcrypt hash.
- Only upon successful verification is the target password decrypted in memory and returned.
- A permanent audit record (`PASSWORD_REVEALED`) is written.
- **Strict redaction:** Passwords are never written to server logs, audit JSON details, exports, or error traces.

---

## Athletic Meet Business Rules

The server enforces the following rules on every participant and event entry:

| Rule | Description | Server Validation Behavior |
|------|-------------|----------------------------|
| **1. Individual Quota** | Max 2 participants per NIT in each individual event. | Checks count of athletes from that NIT in the event; rejects the 3rd with: *"Institute quota reached: Your NIT already has 2 participants registered for [Event]. Max allowed is 2."* |
| **2. Candidate Limit** | Max 3 non-relay events per candidate. | Checks non-relay events registered for candidate; rejects 4th with: *"Candidate event limit exceeded: [Name] is already in 3 non-relay events. Max allowed is 3."* |
| **3. Relay Participation** | Candidates may enter only relay events. | Fully permitted. Candidates need not enter individual events. |
| **4. Relay Exemption** | Relays do *not* count toward the 3-event limit. | A candidate can enter 3 individual events + relay events. |
| **5. Relay Roster Size** | Admin-configurable starters (e.g. 4) and reserves (e.g. 2). | Enforces maximum starters and reserve limits per institute per relay. |
| **6. Anti-Duplication** | No duplicate entries for a candidate in the same event. | Database `UNIQUE(participant_id, event_id)` constraint + pre-validation check. |
| **7. Shared Meet Deadline** | One deadline in IST for all events and NITs. | Locks member additions/edits after deadline or manual lock; permits admin corrections. |

---

## Authoritative List of 32 NITs

The application seeds all 32 Institutes governed by the Council of National Institutes of Technology, Science Education and Research (NITSER):

1. **NITC** — National Institute of Technology Calicut (Kerala) - *Host Institute*
2. **NITT** — National Institute of Technology Tiruchirappalli (Tamil Nadu)
3. **NITK** — National Institute of Technology Karnataka, Surathkal (Karnataka)
4. **NITW** — National Institute of Technology Warangal (Telangana)
5. **NITR** — National Institute of Technology Rourkela (Odisha)
6. **VNIT** — Visvesvaraya National Institute of Technology, Nagpur (Maharashtra)
7. **MNIT** — Malaviya National Institute of Technology Jaipur (Rajasthan)
8. **MNNIT** — Motilal Nehru National Institute of Technology Allahabad (Uttar Pradesh)
9. **MANIT** — Maulana Azad National Institute of Technology, Bhopal (Madhya Pradesh)
10. **SVNIT** — Sardar Vallabhbhai National Institute of Technology, Surat (Gujarat)
11. **NITKKR** — National Institute of Technology Kurukshetra (Haryana)
12. **NITDGP** — National Institute of Technology Durgapur (West Bengal)
13. **NITJSR** — National Institute of Technology Jamshedpur (Jharkhand)
14. **NITS** — National Institute of Technology Silchar (Assam)
15. **NITH** — National Institute of Technology Hamirpur (Himachal Pradesh)
16. **NITJ** — Dr. B. R. Ambedkar National Institute of Technology Jalandhar (Punjab)
17. **NITP** — National Institute of Technology Patna (Bihar)
18. **NITRR** — National Institute of Technology Raipur (Chhattisgarh)
19. **NITA** — National Institute of Technology Agartala (Tripura)
20. **NITSRI** — National Institute of Technology Srinagar (Jammu & Kashmir)
21. **NITG** — National Institute of Technology Goa (Goa)
22. **NITPY** — National Institute of Technology Puducherry (Puducherry)
23. **NITUK** — National Institute of Technology Uttarakhand (Uttarakhand)
24. **NITMZ** — National Institute of Technology Mizoram (Mizoram)
25. **NITM** — National Institute of Technology Meghalaya (Meghalaya)
26. **NITMN** — National Institute of Technology Manipur (Manipur)
27. **NITN** — National Institute of Technology Nagaland (Nagaland)
28. **NITAP** — National Institute of Technology Arunachal Pradesh (Arunachal Pradesh)
29. **NITSKM** — National Institute of Technology Sikkim (Sikkim)
30. **NITD** — National Institute of Technology Delhi (Delhi)
31. **NITANP** — National Institute of Technology Andhra Pradesh (Andhra Pradesh)
32. **IIEST** — Indian Institute of Engineering Science and Technology, Shibpur (West Bengal)

---

## Word Document (.docx) Upload & Verification

Each participating NIT has access to a Word document workflow:
1. **Download Official Template:** Click **"Word Template (.docx)"** to download a styled document generated on-the-fly with instructions, guidelines, and tables.
2. **Complete Roster:** Coordinators enter athlete names, gender, DOB, ID, individual events, and relay roles into the Word table.
3. **Upload & Smart Preview:** Uploading `.docx` extracts tabular rows and matches event tokens with official meet events.
4. **Interactive Correction Table:** Before committing, coordinators can edit candidate names, genders, and event checkboxes in the browser.
5. **Permanent Server Archive:** The original uploaded file is preserved in `server/uploads` with a unique ID and hash, accessible to the admin for compliance verification.
6. **Manual Fallback:** Manual candidate entry and editing is always available.

---

## Official PDF Reports & CSV Exports

- **Event-Wise Start List PDF:** Formatted with Meet banner, event name, category (Men/Women), participant list, assigned chess numbers, institute name, repeated table headers, and page numbers.
- **Institute Delegation PDF:** Formatted with institute details, delegation counts, all registered athletes with their events, and chess numbers.
- **Full Meet CSV Export:** Comprehensive CSV export with Sl No, Chess Number, Candidate Name, Gender, DOB, Athlete ID, Institute Code, Name, Event Name, Event Type, and Relay Role.

---

## Setup & Quickstart Guide

### 1. Prerequisites
- Node.js (v18.x or newer; tested on Node.js v24)
- npm (v9.x or newer)

### 2. Clone / Open Project
```powershell
cd C:\Users\arjun\.gemini\antigravity\scratch\nitc-inter-nit-athletics
```

### 3. Install Dependencies
Install dependencies for both server and client:
```powershell
npm run install:all
```

### 4. Configure Environment
Copy `.env.example` to `.env` in the `server` directory:
```powershell
cp server\.env.example server\.env
```
Ensure `APP_ENCRYPTION_KEY` is set to a 32-byte hex string (64 characters) outside the database. A secure default is included in `.env`.

### 5. Initialize Database & Seed 32 NITs
```powershell
npm run init-db
```

### 6. Create the First Admin Account
Run the interactive CLI tool:
```powershell
npm run create-admin
```
Or pass CLI arguments directly:
```powershell
node server/src/scripts/createAdmin.js --username admin --password "AdminPass@2026" --email "sports@nitc.ac.in"
```

### 7. Seed Demo Data (Optional for Immediate Testing)
Populates demo accounts, sample athletes, and realistic registrations for NIT Calicut, NIT Trichy, NIT Surathkal, and NIT Warangal:
```powershell
npm run seed
```

### 8. Wipe Demo Data & Start Fresh (Pristine Database)
To completely delete all demo athletes, event registrations, demo NIT accounts, uploaded documents, and start with a 100% clean website:
```powershell
npm run reset:fresh
```
*(You can also click **"Wipe Demo Data & Reset"** inside the Meet Administrator's **Meet Settings** tab in the web interface).*

### 9. Build the Client & Start the Application
```powershell
npm run build
npm start
```
The application will launch at **`http://localhost:5000`**.

---

## Running Integration Tests

Run the automated 20-point test suite covering auth, role isolation, password reveal re-auth, the 7 athletics business rules, chess number collisions, Word templates, and vector PDFs:

```powershell
npm test
```

Expected output:
```
===============================================================
  INTEGRATION TESTS SUMMARY: 20 PASSED, 0 FAILED
===============================================================
```

---

## Evaluation Demo Accounts

For convenient evaluation of both Administrator and Member workflows, the following demo accounts are available:

| Role | User ID / Username | Password | Institute / Scope |
|------|--------------------|----------|-------------------|
| **Meet Administrator** | `admin` | `AdminPass@2026` | NIT Calicut (Full control across 32 NITs) |
| **NIT Member (Host)** | `nit_calicut` | `NITC@Athletics26` | National Institute of Technology Calicut |
| **NIT Member** | `nit_trichy` | `NITT@Speed2026` | National Institute of Technology Tiruchirappalli |
| **NIT Member** | `nit_surathkal` | `NITK@Surathkal26` | NIT Karnataka, Surathkal |
| **NIT Member** | `nit_warangal` | `NITW@Sprint2026` | National Institute of Technology Warangal |

*Note: The login page includes quick preset buttons to populate credentials with a single click.*

---

## Deployment Guide

### Production Environment Variables (`server/.env`)
```env
PORT=5000
NODE_ENV=production
JWT_SECRET=generate_a_random_64_character_secret_string
APP_ENCRYPTION_KEY=generate_a_random_64_character_hex_key
CLIENT_URL=https://your-domain.nitc.ac.in
DB_PATH=./data/athletics.db
UPLOAD_DIR=./uploads
```

### Running with PM2 / Process Manager
```bash
npm run build
pm2 start server/src/server.js --name "inter-nit-athletics"
```

### Nginx Reverse Proxy Configuration
```nginx
server {
    listen 80;
    server_name athletics.nitc.ac.in;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---
**Organizing Secretary:** Department of Physical Education, National Institute of Technology Calicut  
**Support:** sports_council@nitc.ac.in
"# All_India_Inter_NIT_Athletics" 
"# All_India_Inter_NIT_-Athletics" 
