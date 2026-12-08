import crypto from 'node:crypto';
import { initDatabase, addActivity, ensureUserCampusSetup, getStudentById, listStudents } from './db.js';

function parseJsonArr(txt) {
  try {
    const val = JSON.parse(txt);
    return Array.isArray(val) ? val : [];
  } catch {
    return [];
  }
}

function generateUniqueCode(db, table, column, builder) {
  for (let i = 0; i < 12; i += 1) {
    const code = builder();
    const hit = db.prepare(`SELECT 1 FROM ${table} WHERE ${column} = ?`).get(code);
    if (!hit) return code;
  }
  return `${builder()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/* -------------------------------------------------------------------------- */
/* 1. Campus Pulse (Notices & Circulars)                                      */
/* -------------------------------------------------------------------------- */

export function listNotices(userId) {
  const db = initDatabase();
  const pinnedIds = new Set(
    db
      .prepare('SELECT notice_id FROM notice_pins WHERE user_id = ?')
      .all(userId)
      .map((r) => r.notice_id)
  );
  return db
    .prepare('SELECT * FROM notices ORDER BY id DESC LIMIT 20')
    .all()
    .map((r) => ({
      id: r.id,
      title: r.title,
      rawText: r.raw_text,
      summary: r.summary,
      deadlines: parseJsonArr(r.deadlines_json),
      question: r.question,
      answer: r.answer,
      pinned: pinnedIds.has(r.id),
      createdAt: r.created_at,
    }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
}

export function saveNotice({ userId, actorName, title, rawText, summary, deadlines, question, answer, pinned = true }) {
  const db = initDatabase();
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO notices (user_id, title, raw_text, summary, deadlines_json, question, answer, pinned, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      String(title || 'Campus Notice').slice(0, 120),
      rawText,
      summary,
      JSON.stringify(deadlines || []),
      question || '',
      answer || '',
      pinned ? 1 : 0,
      nowIso
    );
  const newId = Number(res.lastInsertRowid);
  if (pinned) {
    db.prepare('INSERT OR IGNORE INTO notice_pins (user_id, notice_id) VALUES (?, ?)').run(userId, newId);
  }
  addActivity(db, actorName, 'Campus Pulse', `Decoded notice: "${String(title || 'Notice').slice(0, 60)}"`, userId);
  return listNotices(userId).find((n) => n.id === newId);
}

export function toggleNoticePin(noticeId, userId) {
  const db = initDatabase();
  const row = db.prepare('SELECT id FROM notices WHERE id = ?').get(Number(noticeId));
  if (!row) return null;
  const existing = db
    .prepare('SELECT 1 FROM notice_pins WHERE user_id = ? AND notice_id = ?')
    .get(userId, row.id);
  if (existing) {
    db.prepare('DELETE FROM notice_pins WHERE user_id = ? AND notice_id = ?').run(userId, row.id);
  } else {
    db.prepare('INSERT OR IGNORE INTO notice_pins (user_id, notice_id) VALUES (?, ?)').run(userId, row.id);
  }
  return listNotices(userId).find((n) => n.id === row.id);
}

/* -------------------------------------------------------------------------- */
/* 2. CivicLens (Campus Issues & Triage — Student-Wise + Admin All View)      */
/* -------------------------------------------------------------------------- */

export function listIssues(userId, isAdmin = false) {
  const db = initDatabase();
  const rows = isAdmin
    ? db
        .prepare(
          `SELECT i.*, u.roll_id AS reporter_roll_id
           FROM issues i LEFT JOIN users u ON u.id = i.user_id
           ORDER BY i.id DESC LIMIT 50`
        )
        .all()
    : db
        .prepare(
          `SELECT i.*, u.roll_id AS reporter_roll_id
           FROM issues i LEFT JOIN users u ON u.id = i.user_id
           WHERE i.user_id = ?
           ORDER BY i.id DESC LIMIT 40`
        )
        .all(userId);

  return rows.map((r) => ({
    id: r.id,
    ticketCode: r.ticket_code,
    reporterName: r.reporter_name,
    reporterRollId: r.reporter_roll_id || '',
    location: r.location,
    description: r.description,
    category: r.category,
    priority: r.priority,
    department: r.department,
    status: r.status,
    hasPhoto: Boolean(r.has_photo),
    photoData: r.photo_data || '',
    createdAt: r.created_at,
  }));
}

export function createIssueTicket({
  userId,
  reporterName,
  location,
  description,
  category,
  priority,
  department,
  hasPhoto = false,
  photoData = '',
}) {
  const db = initDatabase();
  const code = generateUniqueCode(db, 'issues', 'ticket_code', () => `TKT-${crypto.randomInt(2000, 9999)}`);
  const nowIso = new Date().toISOString();
  const safePhoto = typeof photoData === 'string' && photoData.startsWith('data:image/') && photoData.length <= 2_500_000 ? photoData : '';
  const res = db
    .prepare(
      `INSERT INTO issues (ticket_code, user_id, reporter_name, location, description, category, priority, department, status, has_photo, photo_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?)`
    )
    .run(code, userId, reporterName, location, description, category, priority, department, hasPhoto || safePhoto ? 1 : 0, safePhoto, nowIso);

  addActivity(db, reporterName, 'CivicLens', `Logged ${priority} priority ticket ${code} (${category}) at ${location}`, userId);
  return listIssues(userId, true).find((i) => i.id === Number(res.lastInsertRowid));
}

export function updateIssueStatus(issueId, status, actorName) {
  const db = initDatabase();
  if (!['Open', 'In Progress', 'Resolved'].includes(status)) return null;
  const row = db.prepare('SELECT * FROM issues WHERE id = ?').get(Number(issueId));
  if (!row) return null;
  db.prepare('UPDATE issues SET status = ? WHERE id = ?').run(status, row.id);
  addActivity(db, actorName, 'CivicLens', `Updated ticket ${row.ticket_code} to "${status}"`, row.user_id);
  return listIssues(row.user_id, true).find((i) => i.id === row.id);
}

/* -------------------------------------------------------------------------- */
/* 3. Lab & Resource Co-Pilot (Student-Wise + Admin View)                     */
/* -------------------------------------------------------------------------- */

export function listLabsAndBookings(userId, isAdmin = false) {
  const db = initDatabase();
  const labs = db
    .prepare('SELECT * FROM labs ORDER BY id ASC')
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      building: r.building,
      equipment: parseJsonArr(r.equipment_json),
      openSlots: parseJsonArr(r.open_slots_json),
      status: r.status,
    }));

  const bookings = (
    isAdmin
      ? db
          .prepare(
            `SELECT b.*, l.name AS lab_name, l.building, u.roll_id AS student_roll_id
             FROM lab_bookings b
             JOIN labs l ON l.id = b.lab_id
             LEFT JOIN users u ON u.id = b.user_id
             ORDER BY b.id DESC LIMIT 40`
          )
          .all()
      : db
          .prepare(
            `SELECT b.*, l.name AS lab_name, l.building, u.roll_id AS student_roll_id
             FROM lab_bookings b
             JOIN labs l ON l.id = b.lab_id
             LEFT JOIN users u ON u.id = b.user_id
             WHERE b.user_id = ?
             ORDER BY b.id DESC`
          )
          .all(userId)
  ).map((b) => ({
    id: b.id,
    passCode: b.pass_code,
    studentName: b.student_name,
    studentRollId: b.student_roll_id || '',
    labId: b.lab_id,
    labName: b.lab_name,
    building: b.building,
    slot: b.slot,
    purpose: b.purpose,
    status: b.status,
    createdAt: b.created_at,
  }));

  return { labs, bookings };
}

export function createLabBooking({ userId, studentName, labId, slot, purpose }) {
  const db = initDatabase();
  const lab = db.prepare('SELECT * FROM labs WHERE id = ?').get(labId);
  if (!lab) return null;

  const passCode = generateUniqueCode(
    db,
    'lab_bookings',
    'pass_code',
    () => `PASS-${crypto.randomInt(100, 999)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`
  );
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO lab_bookings (pass_code, user_id, student_name, lab_id, slot, purpose, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)`
    )
    .run(passCode, userId, studentName, labId, slot, purpose, nowIso);

  addActivity(db, studentName, 'Lab Co-Pilot', `Booked ${lab.name} (${slot}) — Pass ${passCode}`, userId);
  return listLabsAndBookings(userId).bookings.find((b) => b.id === Number(res.lastInsertRowid));
}

export function cancelLabBooking(bookingId, userId, actorName, isAdmin = false) {
  const db = initDatabase();
  const row = isAdmin
    ? db.prepare('SELECT * FROM lab_bookings WHERE id = ?').get(Number(bookingId))
    : db.prepare('SELECT * FROM lab_bookings WHERE id = ? AND user_id = ?').get(Number(bookingId), userId);
  if (!row) return false;
  db.prepare("UPDATE lab_bookings SET status = 'Cancelled' WHERE id = ?").run(row.id);
  addActivity(db, actorName, 'Lab Co-Pilot', `Cancelled lab pass ${row.pass_code}`, row.user_id);
  return true;
}

/* -------------------------------------------------------------------------- */
/* 4. Lost & Found Matchmaker                                                 */
/* -------------------------------------------------------------------------- */

export function listLostFoundItems(viewerUserId = null) {
  const db = initDatabase();
  return db
    .prepare('SELECT * FROM lost_found_items ORDER BY id DESC LIMIT 40')
    .all()
    .map((r) => ({
      id: r.id,
      itemCode: r.item_code,
      reporterName: r.reporter_name,
      isMine: viewerUserId ? r.user_id === viewerUserId : false,
      itemType: r.item_type,
      title: r.title,
      location: r.location,
      description: r.description,
      photoData: r.photo_data || '',
      status: r.status,
      createdAt: r.created_at,
    }));
}

export function createLostFoundItem({ userId, reporterName, itemType, title, location, description, photoData = '' }) {
  const db = initDatabase();
  const code = generateUniqueCode(db, 'lost_found_items', 'item_code', () => `LF-${crypto.randomInt(300, 9999)}`);
  const cleanType = itemType === 'found' ? 'found' : 'lost';
  const nowIso = new Date().toISOString();
  const safePhoto = typeof photoData === 'string' && photoData.startsWith('data:image/') && photoData.length <= 2_500_000 ? photoData : '';
  const res = db
    .prepare(
      `INSERT INTO lost_found_items (item_code, user_id, reporter_name, item_type, title, location, description, photo_data, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)`
    )
    .run(code, userId, reporterName, cleanType, title, location, description, safePhoto, nowIso);

  addActivity(db, reporterName, 'Lost & Found', `Reported ${cleanType.toUpperCase()} item ${code}: ${title}`, userId);
  return listLostFoundItems(userId).find((i) => i.id === Number(res.lastInsertRowid));
}

export function resolveLostFoundItem(itemId, userId, isAdmin, actorName) {
  const db = initDatabase();
  const row = db.prepare('SELECT * FROM lost_found_items WHERE id = ?').get(Number(itemId));
  if (!row) return { error: 'Item not found.', status: 404 };
  if (!isAdmin && row.user_id !== userId) {
    return { error: 'Only the reporter or Campus Admin can resolve this item.', status: 403 };
  }
  db.prepare("UPDATE lost_found_items SET status = 'Resolved' WHERE id = ?").run(row.id);
  addActivity(db, actorName, 'Lost & Found', `Marked item ${row.item_code} (${row.title}) as Resolved`, row.user_id);
  return { ok: true, item: listLostFoundItems(userId).find((i) => i.id === row.id) };
}

/* -------------------------------------------------------------------------- */
/* 5. Smart Attendance (Student-Wise + Subject-Wise + Admin Roster Control)   */
/* -------------------------------------------------------------------------- */

function computeCourseStats(course) {
  const attended = Number(course.attended) || 0;
  const total = Number(course.total) || 0;
  const pct = total > 0 ? Math.round((attended / total) * 1000) / 10 : 100;
  const target = 0.75;

  let canMiss = 0;
  let needToAttend = 0;
  if (total === 0 || attended / total >= target) {
    canMiss = total > 0 ? Math.max(0, Math.floor((attended - target * total) / target)) : 0;
  } else {
    needToAttend = Math.max(0, Math.ceil((target * total - attended) / (1 - target)));
  }

  return {
    id: course.id,
    courseCode: course.course_code,
    courseName: course.course_name,
    faculty: course.faculty,
    attended,
    total,
    sessionCode: course.session_code,
    percentage: pct,
    status: pct >= 75 ? 'Safe' : 'At Risk',
    canMiss,
    needToAttend,
  };
}

export function getAttendanceState(targetStudentId, includeStudentsRoster = false) {
  const db = initDatabase();
  ensureUserCampusSetup(db, targetStudentId);

  const student = getStudentById(targetStudentId);
  const courses = db
    .prepare('SELECT * FROM attendance_courses WHERE user_id = ? ORDER BY id ASC')
    .all(targetStudentId)
    .map(computeCourseStats);

  const logs = db
    .prepare(
      `SELECT l.*, c.course_code, c.course_name
       FROM attendance_logs l
       JOIN attendance_courses c ON c.id = l.course_id
       WHERE l.user_id = ?
       ORDER BY l.id DESC
       LIMIT 20`
    )
    .all(targetStudentId);

  const totalAtt = courses.reduce((s, c) => s + c.attended, 0);
  const totalCls = courses.reduce((s, c) => s + c.total, 0);
  const overallPct = totalCls > 0 ? Math.round((totalAtt / totalCls) * 1000) / 10 : 100;

  return {
    student,
    studentsRoster: includeStudentsRoster ? listStudents() : [],
    courses,
    logs,
    overallPct,
  };
}

export function markAttendance({
  targetStudentId,
  actorName,
  courseId = null,
  sessionCode = '',
  status = 'Present',
  method = 'Manual',
  includeStudentsRoster = false,
}) {
  const db = initDatabase();
  ensureUserCampusSetup(db, targetStudentId);

  let course = null;
  if (courseId) {
    course = db
      .prepare('SELECT * FROM attendance_courses WHERE id = ? AND user_id = ?')
      .get(Number(courseId), targetStudentId);
  } else if (sessionCode) {
    course = db
      .prepare('SELECT * FROM attendance_courses WHERE UPPER(session_code) = ? AND user_id = ?')
      .get(String(sessionCode).trim().toUpperCase(), targetStudentId);
  }

  if (!course) return null;

  const isPresent = status !== 'Absent';
  const nextAttended = course.attended + (isPresent ? 1 : 0);
  const nextTotal = course.total + 1;

  db.prepare('UPDATE attendance_courses SET attended = ?, total = ? WHERE id = ?').run(
    nextAttended,
    nextTotal,
    course.id
  );

  db.prepare(
    'INSERT INTO attendance_logs (user_id, course_id, status, method, marked_at) VALUES (?, ?, ?, ?, ?)'
  ).run(targetStudentId, course.id, isPresent ? 'Present' : 'Absent', method, new Date().toISOString());

  addActivity(
    db,
    actorName,
    'Smart Attendance',
    `Marked ${isPresent ? 'Present' : 'Absent'} in ${course.course_code} (${method})`,
    targetStudentId
  );

  return getAttendanceState(targetStudentId, includeStudentsRoster);
}

export function addAttendanceCourse({
  targetStudentId,
  courseCode,
  courseName,
  faculty = 'Faculty TBA',
  includeStudentsRoster = false,
}) {
  const db = initDatabase();
  ensureUserCampusSetup(db, targetStudentId);
  const code = String(courseCode || '').trim().toUpperCase();
  const sessionCode = `${code.replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'CLS'}-${crypto.randomInt(100, 999)}`;
  db.prepare(
    `INSERT INTO attendance_courses (user_id, course_code, course_name, faculty, attended, total, session_code)
     VALUES (?, ?, ?, ?, 0, 0, ?)`
  ).run(targetStudentId, code, String(courseName || '').trim(), String(faculty || 'Faculty TBA').trim(), sessionCode);
  return getAttendanceState(targetStudentId, includeStudentsRoster);
}

/* -------------------------------------------------------------------------- */
/* 6. Smart Library Hub                                                       */
/* -------------------------------------------------------------------------- */

export function getLibraryState(userId, query = '') {
  const db = initDatabase();
  const q = String(query || '').trim().toLowerCase();
  let books = db.prepare('SELECT * FROM library_books ORDER BY title ASC').all();
  if (q) {
    books = books.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q)
    );
  }

  const loans = db
    .prepare(
      `SELECT l.*, b.title, b.author, b.shelf
       FROM library_loans l
       JOIN library_books b ON b.id = l.book_id
       WHERE l.user_id = ?
       ORDER BY l.id DESC`
    )
    .all(userId);

  const seats = db
    .prepare('SELECT * FROM library_seats WHERE user_id = ? ORDER BY id DESC LIMIT 10')
    .all(userId);

  return {
    books: books.map((b) => ({
      id: b.id,
      isbn: b.isbn,
      title: b.title,
      author: b.author,
      category: b.category,
      shelf: b.shelf,
      totalCopies: b.total_copies,
      availableCopies: b.available_copies,
    })),
    loans: loans.map((l) => ({
      id: l.id,
      loanCode: l.loan_code,
      bookId: l.book_id,
      title: l.title,
      author: l.author,
      shelf: l.shelf,
      borrowedAt: l.borrowed_at,
      dueDate: l.due_date,
      returnedAt: l.returned_at,
      fineAmount: l.fine_amount,
      status: l.status,
    })),
    seats,
  };
}

export function borrowLibraryBook(userId, actorName, bookId) {
  const db = initDatabase();
  const book = db.prepare('SELECT * FROM library_books WHERE id = ?').get(bookId);
  if (!book) return { error: 'Book not found.', status: 404 };
  if (book.available_copies <= 0) return { error: 'No copies currently available.', status: 409 };

  const activeLoan = db
    .prepare("SELECT id FROM library_loans WHERE user_id = ? AND book_id = ? AND status = 'Issued'")
    .get(userId, bookId);
  if (activeLoan) return { error: 'You already have this book issued.', status: 409 };

  const now = new Date();
  const due = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const loanCode = generateUniqueCode(db, 'library_loans', 'loan_code', () => `LIB-${crypto.randomInt(1000, 9999)}`);

  db.exec('BEGIN IMMEDIATE');
  try {
    const upd = db
      .prepare('UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ? AND available_copies > 0')
      .run(book.id);
    if (upd.changes === 0) {
      db.exec('ROLLBACK');
      return { error: 'No copies currently available.', status: 409 };
    }
    db.prepare(
      `INSERT INTO library_loans (loan_code, user_id, book_id, borrowed_at, due_date, status)
       VALUES (?, ?, ?, ?, ?, 'Issued')`
    ).run(loanCode, userId, book.id, now.toISOString(), due.toISOString().slice(0, 10));
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  addActivity(db, actorName, 'Library', `Issued "${book.title}" (Due ${due.toISOString().slice(0, 10)})`, userId);
  return { ok: true, state: getLibraryState(userId) };
}

export function returnLibraryBook(userId, actorName, loanId) {
  const db = initDatabase();
  const loan = db
    .prepare("SELECT * FROM library_loans WHERE id = ? AND user_id = ? AND status = 'Issued'")
    .get(Number(loanId), userId);
  if (!loan) return null;

  const nowIso = new Date().toISOString();
  const dueTime = new Date(loan.due_date).getTime();
  const daysLate = Math.max(0, Math.floor((Date.now() - dueTime) / (24 * 60 * 60 * 1000)));
  const fine = daysLate * 10;

  db.prepare(
    "UPDATE library_loans SET status = 'Returned', returned_at = ?, fine_amount = ? WHERE id = ?"
  ).run(nowIso, fine, loan.id);
  db.prepare('UPDATE library_books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?').run(
    loan.book_id
  );

  addActivity(db, actorName, 'Library', `Returned book loan ${loan.loan_code}`, userId);
  return getLibraryState(userId);
}

export function reserveLibrarySeat(userId, actorName, { zone, slot, bookingDate }) {
  const db = initDatabase();
  const seatCode = generateUniqueCode(
    db,
    'library_seats',
    'seat_code',
    () => `SEAT-${crypto.randomInt(10, 99)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`
  );
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO library_seats (seat_code, user_id, zone, slot, booking_date, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'Reserved', ?)`
  ).run(seatCode, userId, zone, slot, bookingDate, nowIso);
  addActivity(db, actorName, 'Library', `Reserved reading seat ${seatCode} (${zone}, ${slot})`, userId);
  return getLibraryState(userId);
}

/* -------------------------------------------------------------------------- */
/* 7. Campus Canteen & Wallet Accounts                                        */
/* -------------------------------------------------------------------------- */

export function getCanteenState(userId, isAdmin = false) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);

  const account = db.prepare('SELECT balance, updated_at FROM canteen_accounts WHERE user_id = ?').get(userId);
  const menu = db.prepare('SELECT * FROM canteen_menu WHERE available = 1 ORDER BY category, name').all();

  const orders = isAdmin
    ? db.prepare('SELECT * FROM canteen_orders ORDER BY id DESC LIMIT 30').all()
    : db.prepare('SELECT * FROM canteen_orders WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(userId);

  const transactions = db
    .prepare('SELECT * FROM canteen_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(userId);

  return {
    balance: Number(account?.balance || 0),
    updatedAt: account?.updated_at || null,
    menu,
    orders: orders.map((o) => ({
      id: o.id,
      tokenCode: o.token_code,
      studentName: o.student_name,
      items: parseJsonArr(o.items_json),
      totalAmount: o.total_amount,
      status: o.status,
      createdAt: o.created_at,
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      txType: t.tx_type,
      amount: t.amount,
      description: t.description,
      createdAt: t.created_at,
    })),
  };
}

export function topupCanteenWallet(userId, actorName, amount, method = 'Campus UPI', isAdmin = false) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);
  const cleanAmt = Number(amount);
  if (!Number.isFinite(cleanAmt) || cleanAmt < 10 || cleanAmt > 5000) {
    return { error: 'Top-up amount must be between ₹10 and ₹5,000.', status: 400 };
  }

  const cleanMethod = String(method || 'Campus UPI').trim().slice(0, 40) || 'Campus UPI';
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE canteen_accounts SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
    cleanAmt,
    nowIso,
    userId
  );
  db.prepare(
    `INSERT INTO canteen_transactions (user_id, tx_type, amount, description, created_at)
     VALUES (?, 'topup', ?, ?, ?)`
  ).run(userId, cleanAmt, `Wallet Top-Up (+₹${cleanAmt} via ${cleanMethod})`, nowIso);

  addActivity(db, actorName, 'Canteen Wallet', `Added ₹${cleanAmt} via ${cleanMethod} to Wallet`, userId);
  return { ok: true, state: getCanteenState(userId, isAdmin) };
}

export function placeCanteenOrder(userId, actorName, items = [], isAdmin = false) {
  const db = initDatabase();
  ensureUserCampusSetup(db, userId);

  if (!Array.isArray(items) || items.length === 0) {
    return { error: 'Please add at least one item to your order cart.', status: 400 };
  }

  const menuRows = db.prepare('SELECT * FROM canteen_menu WHERE available = 1').all();
  const menuMap = new Map(menuRows.map((m) => [m.id, m]));

  const resolvedItems = [];
  let totalAmount = 0;
  for (const entry of items) {
    const item = menuMap.get(entry?.id);
    const qty = Math.max(1, Math.min(10, Number(entry?.qty) || 1));
    if (!item) continue;
    resolvedItems.push({ id: item.id, name: item.name, price: item.price, qty });
    totalAmount += item.price * qty;
  }

  if (resolvedItems.length === 0) {
    return { error: 'No valid canteen menu items found in order.', status: 400 };
  }

  const acct = db.prepare('SELECT balance FROM canteen_accounts WHERE user_id = ?').get(userId);
  const currentBal = Number(acct?.balance || 0);
  if (currentBal < totalAmount) {
    return {
      error: `Insufficient Canteen Wallet balance (₹${currentBal} available, ₹${totalAmount} needed). Please top up first.`,
      status: 400,
    };
  }

  const tokenCode = generateUniqueCode(db, 'canteen_orders', 'token_code', () => `CAN-${crypto.randomInt(100, 9999)}`);
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const deduct = db
      .prepare('UPDATE canteen_accounts SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?')
      .run(totalAmount, nowIso, userId, totalAmount);
    if (deduct.changes === 0) {
      db.exec('ROLLBACK');
      return {
        error: `Insufficient Canteen Wallet balance (₹${currentBal} available, ₹${totalAmount} needed). Please top up first.`,
        status: 400,
      };
    }
    db.prepare(
      `INSERT INTO canteen_orders (token_code, user_id, student_name, items_json, total_amount, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'Confirmed', ?)`
    ).run(tokenCode, userId, actorName, JSON.stringify(resolvedItems), totalAmount, nowIso);

    db.prepare(
      `INSERT INTO canteen_transactions (user_id, tx_type, amount, description, created_at)
       VALUES (?, 'order', ?, ?, ?)`
    ).run(
      userId,
      -totalAmount,
      `Order ${tokenCode}: ${resolvedItems.map((i) => `${i.name} x${i.qty}`).join(', ')}`,
      nowIso
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  addActivity(db, actorName, 'Canteen', `Placed order ${tokenCode} (₹${totalAmount})`, userId);
  return { ok: true, tokenCode, state: getCanteenState(userId, isAdmin) };
}

export function updateCanteenOrderStatus(orderId, status, actorName) {
  const db = initDatabase();
  if (!['Confirmed', 'Preparing', 'Ready', 'Picked Up'].includes(status)) return null;
  const row = db.prepare('SELECT * FROM canteen_orders WHERE id = ?').get(Number(orderId));
  if (!row) return null;
  db.prepare('UPDATE canteen_orders SET status = ? WHERE id = ?').run(status, row.id);
  addActivity(db, actorName, 'Canteen', `Order ${row.token_code} marked "${status}"`, row.user_id);
  return row;
}

/* -------------------------------------------------------------------------- */
/* 8. Other Campus Facilities (Hostel, Sports, Shuttle, Medical, Admin Desk)  */
/* -------------------------------------------------------------------------- */

export const CAMPUS_SHUTTLES = [
  { route: 'Main Gate ↔ Academic Blocks', frequency: 'Every 15 mins', nextDeparture: '10:15 AM', status: 'On Time' },
  { route: 'Hostel Complex ↔ Central Library', frequency: 'Every 20 mins', nextDeparture: '10:20 AM', status: 'On Time' },
  { route: 'Campus ↔ Metro Station', frequency: 'Every 30 mins', nextDeparture: '10:30 AM', status: 'Running' },
];

export function listFacilityRequests(userId, isAdmin = false) {
  const db = initDatabase();
  const rows = isAdmin
    ? db.prepare('SELECT * FROM facility_requests ORDER BY id DESC LIMIT 30').all()
    : db.prepare('SELECT * FROM facility_requests WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(userId);

  return {
    shuttles: CAMPUS_SHUTTLES,
    requests: rows.map((r) => ({
      id: r.id,
      reqCode: r.req_code,
      requesterName: r.requester_name,
      facilityType: r.facility_type,
      details: r.details,
      preferredSlot: r.preferred_slot,
      status: r.status,
      createdAt: r.created_at,
    })),
  };
}

export function createFacilityRequest({ userId, requesterName, facilityType, details, preferredSlot = '', isPrivileged = false }) {
  const db = initDatabase();
  const reqCode = generateUniqueCode(db, 'facility_requests', 'req_code', () => `FAC-${crypto.randomInt(1000, 9999)}`);
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO facility_requests (req_code, user_id, requester_name, facility_type, details, preferred_slot, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)`
  ).run(reqCode, userId, requesterName, facilityType, details, preferredSlot, nowIso);

  addActivity(db, requesterName, 'Campus Facilities', `Submitted ${facilityType} request ${reqCode}`, userId);
  return listFacilityRequests(userId, isPrivileged);
}

export function updateFacilityRequestStatus(reqId, status, actorName) {
  const db = initDatabase();
  if (!['Pending', 'Approved', 'Completed'].includes(status)) return null;
  const row = db.prepare('SELECT * FROM facility_requests WHERE id = ?').get(Number(reqId));
  if (!row) return null;
  db.prepare('UPDATE facility_requests SET status = ? WHERE id = ?').run(status, row.id);
  addActivity(db, actorName, 'Campus Facilities', `Updated ${row.req_code} to "${status}"`, row.user_id);
  return row;
}
