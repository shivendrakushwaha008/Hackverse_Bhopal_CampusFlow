import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DEFAULT_DB_PATH = path.join(DATA_DIR, 'campusflow.db');

let dbInstance = null;

function getDbSecret() {
  return process.env.AUTH_SECRET || process.env.SESSION_SECRET || 'campusflow-session-secret-v1';
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, expectedHex] = String(storedHash || '').split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashTokenOrCode(value) {
  return crypto.createHmac('sha256', getDbSecret()).update(String(value)).digest('hex');
}

export function initDatabase(dbPath = process.env.CAMPUSFLOW_DB_PATH || DEFAULT_DB_PATH) {
  if (dbInstance) return dbInstance;

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      roll_id TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'Student',
      password_hash TEXT NOT NULL,
      is_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      verified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS verification_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      summary TEXT NOT NULL,
      deadlines_json TEXT NOT NULL,
      question TEXT NOT NULL DEFAULT '',
      answer TEXT NOT NULL DEFAULT '',
      pinned INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reporter_name TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      department TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      has_photo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS labs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      building TEXT NOT NULL,
      equipment_json TEXT NOT NULL,
      open_slots_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available'
    );

    CREATE TABLE IF NOT EXISTS lab_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pass_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_name TEXT NOT NULL,
      lab_id TEXT NOT NULL REFERENCES labs(id) ON DELETE CASCADE,
      slot TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lost_found_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reporter_name TEXT NOT NULL,
      item_type TEXT NOT NULL,
      title TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_code TEXT NOT NULL,
      course_name TEXT NOT NULL,
      faculty TEXT NOT NULL,
      attended INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0,
      session_code TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id INTEGER NOT NULL REFERENCES attendance_courses(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      method TEXT NOT NULL,
      marked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS library_books (
      id TEXT PRIMARY KEY,
      isbn TEXT NOT NULL,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      category TEXT NOT NULL,
      shelf TEXT NOT NULL,
      total_copies INTEGER NOT NULL,
      available_copies INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS library_loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      loan_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id TEXT NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
      borrowed_at TEXT NOT NULL,
      due_date TEXT NOT NULL,
      returned_at TEXT,
      fine_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Issued'
    );

    CREATE TABLE IF NOT EXISTS library_seats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seat_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      zone TEXT NOT NULL,
      slot TEXT NOT NULL,
      booking_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Reserved',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS canteen_accounts (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      balance REAL NOT NULL DEFAULT 500,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS canteen_menu (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      prep_mins INTEGER NOT NULL,
      available INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS canteen_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_name TEXT NOT NULL,
      items_json TEXT NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS canteen_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tx_type TEXT NOT NULL,
      amount REAL NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS facility_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      req_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requester_name TEXT NOT NULL,
      facility_type TEXT NOT NULL,
      details TEXT NOT NULL,
      preferred_slot TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_feed (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      actor_name TEXT NOT NULL,
      section TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notice_pins (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notice_id INTEGER NOT NULL REFERENCES notices(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, notice_id)
    );

    CREATE TABLE IF NOT EXISTS campus_chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      department TEXT NOT NULL DEFAULT 'Computer Science & Engineering',
      semester TEXT NOT NULL DEFAULT '5th Semester',
      batch_section TEXT NOT NULL DEFAULT 'CSE-A',
      phone TEXT NOT NULL DEFAULT '',
      guardian_name TEXT NOT NULL DEFAULT '',
      guardian_phone TEXT NOT NULL DEFAULT '',
      hostel_room TEXT NOT NULL DEFAULT 'Day Scholar',
      cgpa REAL NOT NULL DEFAULT 0,
      blood_group TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      faculty_remarks TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      login_method TEXT NOT NULL,
      logged_in_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_login_audit_user ON login_audit_logs(user_id, id DESC);
  `);

  // Safe migrations for existing SQLite databases
  const feedCols = db.prepare('PRAGMA table_info(activity_feed)').all();
  if (!feedCols.some((c) => c.name === 'user_id')) {
    db.exec('ALTER TABLE activity_feed ADD COLUMN user_id INTEGER');
  }
  const userCols = db.prepare('PRAGMA table_info(users)').all();
  if (!userCols.some((c) => c.name === 'avatar_data')) {
    db.exec("ALTER TABLE users ADD COLUMN avatar_data TEXT NOT NULL DEFAULT ''");
  }
  const issueCols = db.prepare('PRAGMA table_info(issues)').all();
  if (!issueCols.some((c) => c.name === 'photo_data')) {
    db.exec("ALTER TABLE issues ADD COLUMN photo_data TEXT NOT NULL DEFAULT ''");
  }
  const lfCols = db.prepare('PRAGMA table_info(lost_found_items)').all();
  if (!lfCols.some((c) => c.name === 'photo_data')) {
    db.exec("ALTER TABLE lost_found_items ADD COLUMN photo_data TEXT NOT NULL DEFAULT ''");
  }

  seedInitialCampusData(db);
  dbInstance = db;
  return db;
}

function seedInitialCampusData(db) {
  const nowIso = new Date().toISOString();

  // Seed verified Demo Student & Demo Admin accounts
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const insUser = db.prepare(
      `INSERT INTO users (full_name, email, roll_id, role, password_hash, is_verified, created_at, verified_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    );
    const sRes = insUser.run(
      'Shivendra Kushwaha',
      '24cs108@college.edu',
      '24CS108',
      'Student',
      hashPassword('student123'),
      nowIso,
      nowIso
    );
    const aRes = insUser.run(
      'Dr. R. Verma (Admin)',
      'admin@college.edu',
      'ADMIN01',
      'Campus Admin',
      hashPassword('admin123'),
      nowIso,
      nowIso
    );

    const studentId = Number(sRes.lastInsertRowid);
    const adminId = Number(aRes.lastInsertRowid);

    ensureUserCampusSetup(db, studentId);
    ensureUserCampusSetup(db, adminId);

    // Seed 1 pinned notice
    db.prepare(
      `INSERT INTO notices (user_id, title, raw_text, summary, deadlines_json, question, answer, pinned, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      adminId,
      'End-Semester Exam & Attendance Circular',
      'All 3rd Year B.Tech students must maintain 75% attendance by Nov 28. Scholarship verification forms close on Nov 25 at 5:00 PM at Block B Admin Desk.',
      'Minimum 75% attendance required by Nov 28; scholarship verification closes Nov 25 at 5:00 PM.',
      JSON.stringify(['Nov 25, 5:00 PM — Scholarship Form Deadline', 'Nov 28 — 75% Attendance Cutoff']),
      'What are the key deadlines?',
      'Scholarship forms close Nov 25 at 5:00 PM and 75% attendance is locked on Nov 28.',
      nowIso
    );

    // Seed 2 initial campus issues
    const insIssue = db.prepare(
      `INSERT INTO issues (ticket_code, user_id, reporter_name, location, description, category, priority, department, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?)`
    );
    insIssue.run(
      'TKT-1041',
      studentId,
      'Shivendra Kushwaha',
      'Hostel Block B — 2nd Floor',
      'Corridor Wi-Fi router dropping packets every 10 minutes during evening classes.',
      'IT & Wi-Fi',
      'High',
      'Campus IT Helpdesk',
      nowIso
    );
    insIssue.run(
      'TKT-1042',
      studentId,
      'Shivendra Kushwaha',
      'Academic Block C — Room 304',
      'Projector HDMI cable loose and AC cooling low.',
      'Electrical & AV',
      'Medium',
      'Electrical Maintenance',
      nowIso
    );

    // Seed Lost & Found
    const insLf = db.prepare(
      `INSERT INTO lost_found_items (item_code, user_id, reporter_name, item_type, title, location, description, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', ?)`
    );
    insLf.run(
      'LF-201',
      studentId,
      'Shivendra Kushwaha',
      'lost',
      'Casio fx-991EX Scientific Calculator',
      'Library Reading Hall 2nd Floor',
      'Black Casio fx-991EX with small blue sticker on the back cover.',
      nowIso
    );
    insLf.run(
      'LF-202',
      adminId,
      'Library Desk',
      'found',
      'Black Casio Scientific Calculator',
      'Central Library Desk (found near Floor 2)',
      'Found black Casio calculator with blue sticker; kept at Main Library Desk.',
      nowIso
    );

    addActivity(db, 'Smart Campus', 'Overview', 'Smart Campus hub initialized with live notices, tickets, labs, attendance, library & canteen.');
  }

  // Ensure verified Demo Faculty account exists (also seeds cleanly on existing DBs)
  const existingFaculty = db.prepare("SELECT id FROM users WHERE email = 'faculty@college.edu'").get();
  if (!existingFaculty) {
    const fRes = db
      .prepare(
        `INSERT INTO users (full_name, email, roll_id, role, password_hash, is_verified, created_at, verified_at)
         VALUES (?, 'faculty@college.edu', 'FAC101', 'Faculty', ?, 1, ?, ?)`
      )
      .run('Prof. A. Sharma (Faculty)', hashPassword('faculty123'), nowIso, nowIso);
    ensureUserCampusSetup(db, Number(fRes.lastInsertRowid));
  }

  // Ensure seeded Demo Student has rich student_profile
  const demoStu = db.prepare("SELECT id FROM users WHERE email = '24cs108@college.edu'").get();
  if (demoStu) {
    const hasProf = db.prepare('SELECT user_id FROM student_profiles WHERE user_id = ?').get(demoStu.id);
    if (!hasProf) {
      db.prepare(
        `INSERT INTO student_profiles (
          user_id, department, semester, batch_section, phone, guardian_name, guardian_phone,
          hostel_room, cgpa, blood_group, address, faculty_remarks, updated_at
        ) VALUES (?, 'Computer Science & Engineering', '5th Semester', 'CSE-A', '+91-9876543210',
          'Rajesh Kushwaha', '+91-9876500011', 'Hostel Block B - Room 212', 8.64, 'B+',
          'Lucknow, Uttar Pradesh', 'Consistent lab performance; monitor OS attendance.', ?)`
      ).run(demoStu.id, nowIso);
    }
  }

  // Seed Labs
  if (db.prepare('SELECT COUNT(*) AS c FROM labs').get().c === 0) {
    const insLab = db.prepare(
      `INSERT INTO labs (id, name, building, equipment_json, open_slots_json, status)
       VALUES (?, ?, ?, ?, ?, 'Available')`
    );
    insLab.run(
      'lab-ai',
      'AI & Deep Learning GPU Lab',
      'CS Block — Room 402',
      JSON.stringify(['RTX 4090 Workstations (12)', 'CUDA Tensor Cluster', 'High-Speed Fiber']),
      JSON.stringify(['10:00 AM - 12:00 PM', '02:00 PM - 04:00 PM', '04:30 PM - 06:30 PM'])
    );
    insLab.run(
      'lab-iot',
      'Robotics, IoT & Embedded Lab',
      'ECE Block — Room 205',
      JSON.stringify(['ESP32 & Arduino Kits', 'Oscilloscopes (8)', 'Soldering Stations', 'Sensor Arrays']),
      JSON.stringify(['09:30 AM - 11:30 AM', '01:30 PM - 03:30 PM', '04:00 PM - 06:00 PM'])
    );
    insLab.run(
      'lab-fab',
      '3D Printing & Maker Studio',
      'Innovation Center — Ground Floor',
      JSON.stringify(['Bambu Lab X1E 3D Printers', 'Laser Cutter', 'CAD Workstations']),
      JSON.stringify(['11:00 AM - 01:00 PM', '03:00 PM - 05:00 PM'])
    );
    insLab.run(
      'lab-net',
      'Cybersecurity & Cloud Sandbox Lab',
      'IT Block — Room 308',
      JSON.stringify(['Cisco Managed Switches', 'Packet Capture Rigs', 'Isolated Test Servers']),
      JSON.stringify(['10:30 AM - 12:30 PM', '02:30 PM - 04:30 PM'])
    );

    const firstStudent = db.prepare("SELECT id, full_name FROM users WHERE role = 'Student' LIMIT 1").get();
    if (firstStudent) {
      db.prepare(
        `INSERT INTO lab_bookings (pass_code, user_id, student_name, lab_id, slot, purpose, status, created_at)
         VALUES ('PASS-901', ?, ?, 'lab-ai', '02:00 PM - 04:00 PM', 'ML Model Training Practical', 'Active', ?)`
      ).run(firstStudent.id, firstStudent.full_name, nowIso);
    }
  }

  // Seed Library Books
  if (db.prepare('SELECT COUNT(*) AS c FROM library_books').get().c === 0) {
    const insBook = db.prepare(
      `INSERT INTO library_books (id, isbn, title, author, category, shelf, total_copies, available_copies)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insBook.run('bk-clrs', '978-0262046305', 'Introduction to Algorithms (CLRS)', 'Cormen, Leiserson, Rivest, Stein', 'Computer Science', 'A-12', 5, 4);
    insBook.run('bk-os', '978-1119800361', 'Operating System Concepts', 'Silberschatz, Galvin, Gagne', 'Systems', 'A-18', 4, 3);
    insBook.run('bk-dbms', '978-0078022159', 'Database System Concepts', 'Korth, Sudarshan', 'Databases', 'B-04', 4, 4);
    insBook.run('bk-ai', '978-0134610993', 'Artificial Intelligence: A Modern Approach', 'Stuart Russell & Peter Norvig', 'AI & ML', 'C-07', 3, 2);
    insBook.run('bk-clean', '978-0132350884', 'Clean Code', 'Robert C. Martin', 'Software Engineering', 'B-11', 3, 3);
    insBook.run('bk-iot', '978-1491921265', 'Designing Connected Products (IoT)', 'Rowland, Goodman', 'Electronics & IoT', 'D-03', 2, 2);
  }

  // Seed Canteen Menu
  if (db.prepare('SELECT COUNT(*) AS c FROM canteen_menu').get().c === 0) {
    const insMenu = db.prepare(
      `INSERT INTO canteen_menu (id, name, category, price, prep_mins, available)
       VALUES (?, ?, ?, ?, ?, 1)`
    );
    insMenu.run('item-dosa', 'Masala Dosa + Sambar', 'South Indian', 55, 8);
    insMenu.run('item-thali', 'Student Veg Thali', 'Meals', 85, 10);
    insMenu.run('item-sandwich', 'Grilled Veg Cheese Sandwich', 'Snacks', 50, 6);
    insMenu.run('item-roll', 'Paneer Tikka Roll', 'Snacks', 70, 7);
    insMenu.run('item-samosa', 'Samosa (2 pcs) & Chai Combo', 'Snacks', 30, 3);
    insMenu.run('item-coffee', 'Iced Cold Coffee', 'Beverages', 45, 4);
    insMenu.run('item-poha', 'Indori Poha & Tea', 'Breakfast', 35, 4);
    insMenu.run('item-bowl', 'Fresh Fruit & Sprouts Bowl', 'Healthy', 60, 5);
  }
}

export function ensureUserCampusSetup(db, userId) {
  const nowIso = new Date().toISOString();

  // Ensure canteen wallet exists with ₹500 starter campus credit
  const acct = db.prepare('SELECT user_id FROM canteen_accounts WHERE user_id = ?').get(userId);
  if (!acct) {
    db.prepare('INSERT INTO canteen_accounts (user_id, balance, updated_at) VALUES (?, 500, ?)').run(
      userId,
      nowIso
    );
    db.prepare(
      `INSERT INTO canteen_transactions (user_id, tx_type, amount, description, created_at)
       VALUES (?, 'topup', 500, 'Starter Campus Canteen Wallet Credit', ?)`
    ).run(userId, nowIso);
  }

  // Ensure student_profile exists for students
  const uRow = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  if (uRow?.role === 'Student') {
    const prof = db.prepare('SELECT user_id FROM student_profiles WHERE user_id = ?').get(userId);
    if (!prof) {
      db.prepare(
        `INSERT INTO student_profiles (user_id, updated_at) VALUES (?, ?)`
      ).run(userId, nowIso);
    }
  }

  // Ensure semester attendance courses exist for this student
  const courseCount = db
    .prepare('SELECT COUNT(*) AS c FROM attendance_courses WHERE user_id = ?')
    .get(userId).c;
  if (courseCount === 0) {
    const insCourse = db.prepare(
      `INSERT INTO attendance_courses (user_id, course_code, course_name, faculty, attended, total, session_code)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insCourse.run(userId, 'CS301', 'Data Structures & Algorithms', 'Prof. A. Sharma', 22, 26, 'DSA-101');
    insCourse.run(userId, 'CS302', 'Operating Systems', 'Dr. N. Kulkarni', 18, 25, 'OS-202');
    insCourse.run(userId, 'CS303', 'Database Management Systems', 'Prof. R. Iyer', 21, 24, 'DBMS-303');
    insCourse.run(userId, 'CS304', 'Artificial Intelligence & ML', 'Dr. R. Verma', 16, 22, 'AIML-404');
    insCourse.run(userId, 'CS305', 'Computer Networks', 'Prof. S. Patel', 19, 24, 'CN-505');
  }
}

export function addActivity(db, actorName, section, message, userId = null) {
  db.prepare(
    'INSERT INTO activity_feed (user_id, actor_name, section, message, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(userId ?? null, String(actorName), String(section), String(message), new Date().toISOString());
}

export function listStudents() {
  const db = initDatabase();
  return db
    .prepare("SELECT * FROM users WHERE role = 'Student' AND is_verified = 1 ORDER BY full_name ASC")
    .all()
    .map(toPublicUser);
}

export function getStudentById(studentId) {
  const db = initDatabase();
  const row = db
    .prepare('SELECT * FROM users WHERE id = ? AND is_verified = 1')
    .get(Number(studentId));
  return toPublicUser(row);
}

export function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    rollId: row.roll_id || '',
    role: row.role,
    avatarData: row.avatar_data || '',
    isVerified: Boolean(row.is_verified),
    createdAt: row.created_at,
  };
}

export function findUserByEmailOrRoll(identifier) {
  const db = initDatabase();
  const clean = normalizeEmail(identifier);
  return (
    db
      .prepare('SELECT * FROM users WHERE email = ? OR LOWER(roll_id) = ?')
      .get(clean, clean) || null
  );
}

export function createOrUpdateUnverifiedUser({
  fullName,
  email,
  rollId = '',
  role = 'Student',
  password,
  department = 'Computer Science & Engineering',
  semester = '5th Semester',
  phone = '',
  hostelRoom = 'Day Scholar',
}) {
  const db = initDatabase();
  const cleanEmail = normalizeEmail(email);
  const cleanName = String(fullName || '').trim();
  const cleanRole =
    role === 'Campus Admin' ? 'Campus Admin' : role === 'Faculty' ? 'Faculty' : 'Student';
  const passwordHash = hashPassword(password);
  const nowIso = new Date().toISOString();

  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  if (existing && existing.is_verified) {
    const err = new Error('An account with this college email already exists. Please sign in.');
    err.code = 'EMAIL_EXISTS';
    throw err;
  }

  let userId;
  if (existing && !existing.is_verified) {
    db.prepare(
      'UPDATE users SET full_name = ?, roll_id = ?, role = ?, password_hash = ?, created_at = ? WHERE id = ?'
    ).run(cleanName, String(rollId).trim(), cleanRole, passwordHash, nowIso, existing.id);
    userId = existing.id;
  } else {
    const res = db
      .prepare(
        `INSERT INTO users (full_name, email, roll_id, role, password_hash, is_verified, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`
      )
      .run(cleanName, cleanEmail, String(rollId).trim(), cleanRole, passwordHash, nowIso);
    userId = Number(res.lastInsertRowid);
  }

  if (cleanRole === 'Student') {
    db.prepare(
      `INSERT INTO student_profiles (user_id, department, semester, phone, hostel_room, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         department = excluded.department,
         semester = excluded.semester,
         phone = excluded.phone,
         hostel_room = excluded.hostel_room,
         updated_at = excluded.updated_at`
    ).run(
      userId,
      String(department || 'Computer Science & Engineering').trim(),
      String(semester || '5th Semester').trim(),
      String(phone || '').trim(),
      String(hostelRoom || 'Day Scholar').trim(),
      nowIso
    );
  }

  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

export function issueVerificationCode(userId, ttlMs = 10 * 60 * 1000) {
  const db = initDatabase();
  const now = Date.now();
  const expiresAt = now + ttlMs;
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashTokenOrCode(`${userId}:${code}`);

  db.prepare('UPDATE verification_codes SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(
    now,
    userId
  );
  db.prepare(
    'INSERT INTO verification_codes (user_id, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(userId, codeHash, expiresAt, now);

  return { code, expiresAt };
}

export function verifyUserCode(email, code) {
  const db = initDatabase();
  const user = findUserByEmailOrRoll(email);
  if (!user) return { ok: false, reason: 'USER_NOT_FOUND' };

  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) return { ok: false, reason: 'INVALID_FORMAT' };

  const now = Date.now();
  const latest = db
    .prepare(
      'SELECT * FROM verification_codes WHERE user_id = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1'
    )
    .get(user.id);

  if (!latest) return { ok: false, reason: 'NO_ACTIVE_CODE' };
  if (latest.expires_at < now) return { ok: false, reason: 'CODE_EXPIRED' };

  const a = Buffer.from(hashTokenOrCode(`${user.id}:${cleanCode}`), 'hex');
  const b = Buffer.from(latest.code_hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'WRONG_CODE' };
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE verification_codes SET used_at = ? WHERE id = ?').run(now, latest.id);
  db.prepare('UPDATE users SET is_verified = 1, verified_at = COALESCE(verified_at, ?) WHERE id = ?').run(
    nowIso,
    user.id
  );
  ensureUserCampusSetup(db, user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return { ok: true, user: toPublicUser(updated) };
}

export function createSession(userId, ttlMs = 7 * 24 * 60 * 60 * 1000) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);
  const now = Date.now();
  const expiresAt = now + ttlMs;
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashTokenOrCode(rawToken);

  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare(
    'INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(userId, tokenHash, expiresAt, now);

  return { token: rawToken, expiresAt };
}

export function getUserBySessionToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const db = initDatabase();
  const tokenHash = hashTokenOrCode(rawToken.trim());
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .get(tokenHash, Date.now());

  if (!row || !row.is_verified) return null;
  return toPublicUser(row);
}

export function deleteSession(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return;
  const db = initDatabase();
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashTokenOrCode(rawToken.trim()));
}

export function getOverviewSummary(userId) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const isAdmin = userRow?.role === 'Campus Admin' || userRow?.role === 'Faculty';

  // Seed initial notice pin for this user if they haven't customized pins yet
  const anyNotices = db.prepare('SELECT id FROM notices WHERE pinned = 1').all();
  const userPinCount = db.prepare('SELECT COUNT(*) AS c FROM notice_pins WHERE user_id = ?').get(userId).c;
  if (userPinCount === 0 && anyNotices.length > 0) {
    const insPin = db.prepare('INSERT OR IGNORE INTO notice_pins (user_id, notice_id) VALUES (?, ?)');
    for (const n of anyNotices) insPin.run(userId, n.id);
  }

  const pinnedNotices = db.prepare('SELECT COUNT(*) AS c FROM notice_pins WHERE user_id = ?').get(userId).c;
  const openTickets = isAdmin
    ? db.prepare("SELECT COUNT(*) AS c FROM issues WHERE status != 'Resolved'").get().c
    : db.prepare("SELECT COUNT(*) AS c FROM issues WHERE user_id = ? AND status != 'Resolved'").get(userId).c;
  const activeLabs = isAdmin
    ? db.prepare("SELECT COUNT(*) AS c FROM lab_bookings WHERE status = 'Active'").get().c
    : db.prepare("SELECT COUNT(*) AS c FROM lab_bookings WHERE user_id = ? AND status = 'Active'").get(userId).c;
  const activeLost = db.prepare("SELECT COUNT(*) AS c FROM lost_found_items WHERE status = 'Active'").get().c;

  const courses = db.prepare('SELECT attended, total FROM attendance_courses WHERE user_id = ?').all(userId);
  const totalAtt = courses.reduce((s, c) => s + c.attended, 0);
  const totalCls = courses.reduce((s, c) => s + c.total, 0);
  const attendancePct = totalCls > 0 ? Math.round((totalAtt / totalCls) * 100) : 100;

  const issuedBooks = db.prepare("SELECT COUNT(*) AS c FROM library_loans WHERE user_id = ? AND status = 'Issued'").get(userId).c;
  const canteenBalance = db.prepare('SELECT balance FROM canteen_accounts WHERE user_id = ?').get(userId)?.balance ?? 0;

  const feed = isAdmin
    ? db.prepare('SELECT * FROM activity_feed ORDER BY id DESC LIMIT 12').all()
    : db
        .prepare('SELECT * FROM activity_feed WHERE user_id = ? OR user_id IS NULL ORDER BY id DESC LIMIT 12')
        .all(userId);

  return {
    stats: {
      pinnedNotices,
      openTickets,
      activeLabs,
      activeLost,
      attendancePct,
      issuedBooks,
      canteenBalance,
    },
    feed,
  };
}

export function appendCampusChatMessages(userId, messages = []) {
  const db = initDatabase();
  const stmt = db.prepare(
    'INSERT INTO campus_chat_messages (user_id, role, content, created_at) VALUES (?, ?, ?, ?)'
  );
  const nowIso = new Date().toISOString();
  for (const m of messages) {
    if (!m || typeof m.content !== 'string' || !m.content.trim()) continue;
    stmt.run(userId, m.role === 'assistant' ? 'assistant' : 'user', m.content.trim(), nowIso);
  }
}

export function listCampusChatMessages(userId, limit = 60) {
  const db = initDatabase();
  return db
    .prepare(
      'SELECT id, role, content, created_at FROM campus_chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT ?'
    )
    .all(userId, Math.max(1, Math.min(100, Number(limit) || 60)))
    .reverse();
}

export function clearCampusChatMessages(userId) {
  const db = initDatabase();
  db.prepare('DELETE FROM campus_chat_messages WHERE user_id = ?').run(userId);
}

export function getFullCampusChatContext(userId) {
  const db = initDatabase();
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const student = toPublicUser(userRow);
  const isAdmin = userRow?.role === 'Campus Admin' || userRow?.role === 'Faculty';
  const summary = getOverviewSummary(userId);

  const courses = db
    .prepare('SELECT course_code, course_name, faculty, attended, total, session_code FROM attendance_courses WHERE user_id = ?')
    .all(userId);
  const loans = db
    .prepare(
      `SELECT l.loan_code, b.title, l.due_date FROM library_loans l
       JOIN library_books b ON b.id = l.book_id
       WHERE l.user_id = ? AND l.status = 'Issued'`
    )
    .all(userId);
  const pinnedNotices = db
    .prepare(
      `SELECT n.title, n.summary FROM notice_pins p
       JOIN notices n ON n.id = p.notice_id
       WHERE p.user_id = ?
       ORDER BY n.id DESC LIMIT 4`
    )
    .all(userId);
  const openTickets = isAdmin
    ? db
        .prepare("SELECT ticket_code, reporter_name, location, category, priority, status FROM issues WHERE status != 'Resolved' ORDER BY id DESC LIMIT 6")
        .all()
    : db
        .prepare("SELECT ticket_code, location, category, priority, status FROM issues WHERE user_id = ? AND status != 'Resolved' ORDER BY id DESC LIMIT 6")
        .all(userId);
  const recentOrders = db
    .prepare('SELECT token_code, total_amount, status FROM canteen_orders WHERE user_id = ? ORDER BY id DESC LIMIT 4')
    .all(userId);
  const labBookings = db
    .prepare(
      `SELECT b.pass_code, l.name AS lab_name, b.slot, b.status FROM lab_bookings b
       JOIN labs l ON l.id = b.lab_id
       WHERE b.user_id = ? ORDER BY b.id DESC LIMIT 4`
    )
    .all(userId);
  const facilityRequests = db
    .prepare('SELECT req_code, facility_type, status, preferred_slot FROM facility_requests WHERE user_id = ? ORDER BY id DESC LIMIT 4')
    .all(userId);

  return {
    student,
    ...summary,
    courses,
    issuedBooks: loans,
    pinnedNotices,
    openTickets,
    recentOrders,
    labBookings,
    facilityRequests,
  };
}

/* -------------------------------------------------------------------------- */
/* Student Profiles, Login Audit Logs & Faculty Student Records               */
/* -------------------------------------------------------------------------- */

export function recordLoginEvent({ userId, email, role, loginMethod = 'Password' }) {
  const db = initDatabase();
  db.prepare(
    'INSERT INTO login_audit_logs (user_id, email, role, login_method, logged_in_at) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, String(email || ''), String(role || 'Student'), loginMethod, new Date().toISOString());
}

export function listLoginEventsForUser(userId, limit = 15) {
  const db = initDatabase();
  return db
    .prepare('SELECT * FROM login_audit_logs WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(userId, Math.max(1, Math.min(50, Number(limit) || 15)))
    .map((r) => ({
      id: r.id,
      userId: r.user_id,
      email: r.email,
      role: r.role,
      loginMethod: r.login_method,
      loggedInAt: r.logged_in_at,
    }));
}

export function listAllLoginEvents(limit = 40) {
  const db = initDatabase();
  return db
    .prepare(
      `SELECT l.*, u.full_name, u.roll_id
       FROM login_audit_logs l
       JOIN users u ON u.id = l.user_id
       ORDER BY l.id DESC LIMIT ?`
    )
    .all(Math.max(1, Math.min(100, Number(limit) || 40)))
    .map((r) => ({
      id: r.id,
      userId: r.user_id,
      fullName: r.full_name,
      rollId: r.roll_id || '',
      email: r.email,
      role: r.role,
      loginMethod: r.login_method,
      loggedInAt: r.logged_in_at,
    }));
}

function mapStudentProfile(userRow, profRow) {
  return {
    userId: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    rollId: userRow.roll_id || '',
    role: userRow.role,
    avatarData: userRow.avatar_data || '',
    createdAt: userRow.created_at,
    department: profRow?.department || (userRow.role === 'Student' ? 'Computer Science & Engineering' : 'Campus Department'),
    semester: profRow?.semester || (userRow.role === 'Student' ? '5th Semester' : userRow.role),
    batchSection: profRow?.batch_section || (userRow.role === 'Student' ? 'CSE-A' : 'Faculty & Staff'),
    phone: profRow?.phone || '',
    guardianName: profRow?.guardian_name || '',
    guardianPhone: profRow?.guardian_phone || '',
    hostelRoom: profRow?.hostel_room || (userRow.role === 'Student' ? 'Day Scholar' : 'Faculty Cabin'),
    cgpa: Number(profRow?.cgpa || 0),
    bloodGroup: profRow?.blood_group || '',
    address: profRow?.address || '',
    facultyRemarks: profRow?.faculty_remarks || '',
    updatedAt: profRow?.updated_at || userRow.created_at,
  };
}

function sanitizeAvatarData(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:image/')) return null;
  if (trimmed.length > 2_500_000) return null;
  return trimmed;
}

export function updateOwnProfileAndAvatar(userId, fields = {}) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(userId));
  if (!userRow) return null;

  const cleanName =
    fields.fullName !== undefined && String(fields.fullName).trim().length >= 2
      ? String(fields.fullName).trim()
      : userRow.full_name;
  const cleanRoll =
    fields.rollId !== undefined ? String(fields.rollId).trim() : userRow.roll_id;

  let nextAvatar = userRow.avatar_data || '';
  if (fields.avatarData !== undefined) {
    const cleanAvatar = sanitizeAvatarData(fields.avatarData);
    if (cleanAvatar !== null) nextAvatar = cleanAvatar;
  }

  db.prepare('UPDATE users SET full_name = ?, roll_id = ?, avatar_data = ? WHERE id = ?').run(
    cleanName,
    cleanRoll,
    nextAvatar,
    Number(userId)
  );

  const isPriv = userRow.role === 'Faculty' || userRow.role === 'Campus Admin';
  const profile = upsertStudentProfile(userId, fields, isPriv);
  const updatedUser = toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(Number(userId)));
  return { user: updatedUser, profile };
}

export function getStudentProfile(userId) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(userId));
  if (!userRow) return null;
  const profRow = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(Number(userId));
  return mapStudentProfile(userRow, profRow);
}

export function upsertStudentProfile(userId, fields = {}, isPrivileged = false) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(userId));
  if (!userRow) return null;

  const existing = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(Number(userId)) || {};
  const nowIso = new Date().toISOString();

  if (isPrivileged && fields.fullName && String(fields.fullName).trim().length >= 2) {
    db.prepare('UPDATE users SET full_name = ?, roll_id = ? WHERE id = ?').run(
      String(fields.fullName).trim(),
      fields.rollId !== undefined ? String(fields.rollId).trim() : userRow.roll_id,
      Number(userId)
    );
  }
  if (isPrivileged && fields.avatarData !== undefined) {
    const cleanAvatar = sanitizeAvatarData(fields.avatarData);
    if (cleanAvatar !== null) {
      db.prepare('UPDATE users SET avatar_data = ? WHERE id = ?').run(cleanAvatar, Number(userId));
    }
  }

  const department = fields.department !== undefined ? String(fields.department).trim() : (existing.department || 'Computer Science & Engineering');
  const semester = fields.semester !== undefined ? String(fields.semester).trim() : (existing.semester || '5th Semester');
  const batchSection = fields.batchSection !== undefined ? String(fields.batchSection).trim() : (existing.batch_section || 'CSE-A');
  const phone = fields.phone !== undefined ? String(fields.phone).trim() : (existing.phone || '');
  const guardianName = fields.guardianName !== undefined ? String(fields.guardianName).trim() : (existing.guardian_name || '');
  const guardianPhone = fields.guardianPhone !== undefined ? String(fields.guardianPhone).trim() : (existing.guardian_phone || '');
  const hostelRoom = fields.hostelRoom !== undefined ? String(fields.hostelRoom).trim() : (existing.hostel_room || 'Day Scholar');
  const cgpa = isPrivileged && fields.cgpa !== undefined ? Number(fields.cgpa) || 0 : Number(existing.cgpa || 0);
  const bloodGroup = fields.bloodGroup !== undefined ? String(fields.bloodGroup).trim() : (existing.blood_group || '');
  const address = fields.address !== undefined ? String(fields.address).trim() : (existing.address || '');
  const facultyRemarks = isPrivileged && fields.facultyRemarks !== undefined
    ? String(fields.facultyRemarks).trim()
    : (existing.faculty_remarks || '');

  db.prepare(
    `INSERT INTO student_profiles (
      user_id, department, semester, batch_section, phone, guardian_name, guardian_phone,
      hostel_room, cgpa, blood_group, address, faculty_remarks, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      department = excluded.department,
      semester = excluded.semester,
      batch_section = excluded.batch_section,
      phone = excluded.phone,
      guardian_name = excluded.guardian_name,
      guardian_phone = excluded.guardian_phone,
      hostel_room = excluded.hostel_room,
      cgpa = excluded.cgpa,
      blood_group = excluded.blood_group,
      address = excluded.address,
      faculty_remarks = excluded.faculty_remarks,
      updated_at = excluded.updated_at`
  ).run(
    Number(userId),
    department,
    semester,
    batchSection,
    phone,
    guardianName,
    guardianPhone,
    hostelRoom,
    cgpa,
    bloodGroup,
    address,
    facultyRemarks,
    nowIso
  );

  return getStudentProfile(userId);
}

export function createVerifiedStudentByFaculty({
  fullName,
  email,
  rollId,
  password,
  department = 'Computer Science & Engineering',
  semester = '5th Semester',
  batchSection = 'CSE-A',
  phone = '',
  guardianName = '',
  hostelRoom = 'Day Scholar',
  cgpa = 0,
  facultyRemarks = '',
  actorName = 'Faculty',
}) {
  const db = initDatabase();
  const cleanEmail = normalizeEmail(email);
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    const err = new Error('A user with this college email already exists.');
    err.code = 'EMAIL_EXISTS';
    throw err;
  }

  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO users (full_name, email, roll_id, role, password_hash, is_verified, created_at, verified_at)
       VALUES (?, ?, ?, 'Student', ?, 1, ?, ?)`
    )
    .run(
      String(fullName).trim(),
      cleanEmail,
      String(rollId || '').trim(),
      hashPassword(password || 'student123'),
      nowIso,
      nowIso
    );

  const studentId = Number(res.lastInsertRowid);
  ensureUserCampusSetup(db, studentId);
  upsertStudentProfile(
    studentId,
    { department, semester, batchSection, phone, guardianName, hostelRoom, cgpa, facultyRemarks },
    true
  );
  addActivity(db, actorName, 'Faculty Desk', `Added verified student record: ${fullName} (${rollId || cleanEmail})`, studentId);
  return getStudentFullRecord(studentId);
}

export function listAllStudentsWithSummary(search = '') {
  const db = initDatabase();
  const students = db
    .prepare("SELECT * FROM users WHERE role = 'Student' AND is_verified = 1 ORDER BY full_name ASC")
    .all();

  const q = String(search || '').trim().toLowerCase();

  return students
    .map((u) => {
      ensureUserCampusSetup(db, u.id);
      const prof = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(u.id);
      const courses = db.prepare('SELECT attended, total FROM attendance_courses WHERE user_id = ?').all(u.id);
      const totalAtt = courses.reduce((s, c) => s + c.attended, 0);
      const totalCls = courses.reduce((s, c) => s + c.total, 0);
      const attendancePct = totalCls > 0 ? Math.round((totalAtt / totalCls) * 100) : 100;
      const issuedBooks = db.prepare("SELECT COUNT(*) AS c FROM library_loans WHERE user_id = ? AND status = 'Issued'").get(u.id).c;
      const canteenBalance = db.prepare('SELECT balance FROM canteen_accounts WHERE user_id = ?').get(u.id)?.balance ?? 0;
      const lastLogin = db.prepare('SELECT logged_in_at FROM login_audit_logs WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(u.id)?.logged_in_at || null;
      const openTickets = db.prepare("SELECT COUNT(*) AS c FROM issues WHERE user_id = ? AND status != 'Resolved'").get(u.id).c;

      return {
        ...mapStudentProfile(u, prof),
        attendancePct,
        issuedBooks,
        canteenBalance,
        openTickets,
        lastLogin,
      };
    })
    .filter((s) => {
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.rollId.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.semester.toLowerCase().includes(q)
      );
    });
}

export function getStudentFullRecord(studentId) {
  const db = initDatabase();
  const id = Number(studentId);
  const userRow = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'Student'").get(id);
  if (!userRow) return null;

  ensureUserCampusSetup(db, id);
  const profile = getStudentProfile(id);

  const coursesRaw = db.prepare('SELECT * FROM attendance_courses WHERE user_id = ? ORDER BY id ASC').all(id);
  const courses = coursesRaw.map((c) => {
    const pct = c.total > 0 ? Math.round((c.attended / c.total) * 1000) / 10 : 100;
    return {
      id: c.id,
      courseCode: c.course_code,
      courseName: c.course_name,
      faculty: c.faculty,
      attended: c.attended,
      total: c.total,
      sessionCode: c.session_code,
      percentage: pct,
      status: pct >= 75 ? 'Safe' : 'At Risk',
    };
  });
  const totalAtt = courses.reduce((s, c) => s + c.attended, 0);
  const totalCls = courses.reduce((s, c) => s + c.total, 0);
  const overallAttendancePct = totalCls > 0 ? Math.round((totalAtt / totalCls) * 1000) / 10 : 100;

  const attendanceLogs = db
    .prepare(
      `SELECT l.*, c.course_code, c.course_name
       FROM attendance_logs l JOIN attendance_courses c ON c.id = l.course_id
       WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 15`
    )
    .all(id);

  const libraryLoans = db
    .prepare(
      `SELECT l.*, b.title, b.shelf
       FROM library_loans l JOIN library_books b ON b.id = l.book_id
       WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 15`
    )
    .all(id);

  const librarySeats = db
    .prepare('SELECT * FROM library_seats WHERE user_id = ? ORDER BY id DESC LIMIT 10')
    .all(id);

  const canteenBalance = db.prepare('SELECT balance FROM canteen_accounts WHERE user_id = ?').get(id)?.balance ?? 0;
  const canteenOrders = db
    .prepare('SELECT * FROM canteen_orders WHERE user_id = ? ORDER BY id DESC LIMIT 10')
    .all(id);

  const labBookings = db
    .prepare(
      `SELECT b.*, l.name AS lab_name
       FROM lab_bookings b JOIN labs l ON l.id = b.lab_id
       WHERE b.user_id = ? ORDER BY b.id DESC LIMIT 10`
    )
    .all(id);

  const issues = db.prepare('SELECT * FROM issues WHERE user_id = ? ORDER BY id DESC LIMIT 10').all(id);
  const facilityRequests = db
    .prepare('SELECT * FROM facility_requests WHERE user_id = ? ORDER BY id DESC LIMIT 10')
    .all(id);
  const loginHistory = listLoginEventsForUser(id, 15);

  return {
    profile,
    overallAttendancePct,
    courses,
    attendanceLogs,
    libraryLoans,
    librarySeats,
    canteenBalance,
    canteenOrders,
    labBookings,
    issues,
    facilityRequests,
    loginHistory,
  };
}
