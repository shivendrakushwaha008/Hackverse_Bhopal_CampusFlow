import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import {
  initDatabase,
  findUserByEmailOrRoll,
  verifyPassword,
  toPublicUser,
  createOrUpdateUnverifiedUser,
  issueVerificationCode,
  verifyUserCode,
  createSession,
  getUserBySessionToken,
  deleteSession,
  getOverviewSummary,
  appendCampusChatMessages,
  listCampusChatMessages,
  clearCampusChatMessages,
  getFullCampusChatContext,
  recordLoginEvent,
  listLoginEventsForUser,
  listAllLoginEvents,
  getStudentProfile,
  upsertStudentProfile,
  updateOwnProfileAndAvatar,
  createVerifiedStudentByFaculty,
  listAllStudentsWithSummary,
  getStudentFullRecord,
} from './db.js';
import {
  listNotices,
  saveNotice,
  toggleNoticePin,
  listIssues,
  createIssueTicket,
  updateIssueStatus,
  listLabsAndBookings,
  createLabBooking,
  cancelLabBooking,
  listLostFoundItems,
  createLostFoundItem,
  resolveLostFoundItem,
  getAttendanceState,
  markAttendance,
  addAttendanceCourse,
  getLibraryState,
  borrowLibraryBook,
  returnLibraryBook,
  reserveLibrarySeat,
  getCanteenState,
  topupCanteenWallet,
  placeCanteenOrder,
  updateCanteenOrderStatus,
  listFacilityRequests,
  createFacilityRequest,
  updateFacilityRequestStatus,
} from './campusStore.js';
import {
  analyzeCampusNotice,
  triageCampusIssue,
  recommendLabForTask,
  findLostFoundMatches,
  chatWithCampusAssistant,
} from './geminiService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const SESSION_COOKIE = 'campusflow_session';
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function extractToken(req) {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  return parseCookies(req.headers.cookie)[SESSION_COOKIE] || '';
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

export function createApp({ dbPath } = {}) {
  initDatabase(dbPath);
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '10mb' }));

  const isPrivileged = (user) => user?.role === 'Campus Admin' || user?.role === 'Faculty';

  const requireAuth = (req, res, next) => {
    const token = extractToken(req);
    const user = getUserBySessionToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.user = user;
    req.sessionToken = token;
    return next();
  };

  const requireFacultyOrAdmin = (req, res, next) => {
    if (!isPrivileged(req.user)) {
      return res.status(403).json({ error: 'Access restricted to Faculty or Campus Admin.' });
    }
    return next();
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Smart Campus', status: 'ready' });
  });

  /* ---------------------------------------------------------------------- */
  /* Auth & Verification                                                    */
  /* ---------------------------------------------------------------------- */

  app.get('/api/auth/me', (req, res) => {
    const user = getUserBySessionToken(extractToken(req));
    if (!user) return res.json({ authenticated: false, user: null });
    return res.json({ authenticated: true, user });
  });

  app.post('/api/auth/register', (req, res) => {
    try {
      const {
        fullName = '',
        email = '',
        rollId = '',
        role = 'Student',
        password = '',
        department = 'Computer Science & Engineering',
        semester = '5th Semester',
        phone = '',
        hostelRoom = 'Day Scholar',
      } = req.body || {};
      if (String(fullName).trim().length < 2) {
        return res.status(400).json({ error: 'Please enter your full name.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
        return res.status(400).json({ error: 'Please enter a valid college email address.' });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }

      const user = createOrUpdateUnverifiedUser({
        fullName,
        email,
        rollId,
        role,
        password,
        department,
        semester,
        phone,
        hostelRoom,
      });
      const { code, expiresAt } = issueVerificationCode(user.id);
      return res.status(201).json({
        ok: true,
        requiresVerification: true,
        email: user.email,
        expiresAt,
        verificationPreviewCode: code,
      });
    } catch (err) {
      if (err?.code === 'EMAIL_EXISTS') {
        return res.status(409).json({ error: err.message });
      }
      console.error('Register error:', err);
      return res.status(500).json({ error: 'Could not register right now.' });
    }
  });

  app.post('/api/auth/verify', (req, res) => {
    const { email = '', code = '' } = req.body || {};
    const result = verifyUserCode(email, code);
    if (!result.ok) {
      const messages = {
        USER_NOT_FOUND: 'Account not found.',
        INVALID_FORMAT: 'Enter the 6-digit numeric code.',
        NO_ACTIVE_CODE: 'No active verification code found.',
        CODE_EXPIRED: 'Verification code expired. Request a new code.',
        WRONG_CODE: 'Incorrect verification code.',
      };
      return res.status(400).json({ error: messages[result.reason] || 'Verification failed.' });
    }

    const session = createSession(result.user.id, SESSION_MAX_AGE_MS);
    recordLoginEvent({
      userId: result.user.id,
      email: result.user.email,
      role: result.user.role,
      loginMethod: 'OTP Verified',
    });
    setSessionCookie(res, session.token);
    return res.json({ ok: true, user: result.user, sessionToken: session.token });
  });

  app.post('/api/auth/resend-code', (req, res) => {
    const { email = '' } = req.body || {};
    const user = findUserByEmailOrRoll(email);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    if (user.is_verified) return res.status(400).json({ error: 'Account already verified.' });
    const { code, expiresAt } = issueVerificationCode(user.id);
    return res.json({ ok: true, email: user.email, expiresAt, verificationPreviewCode: code });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier = '', password = '' } = req.body || {};
    const user = findUserByEmailOrRoll(identifier);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid college email/Roll ID or password.' });
    }
    if (!user.is_verified) {
      const { code, expiresAt } = issueVerificationCode(user.id);
      return res.status(403).json({
        error: 'Account not verified yet. Enter the 6-digit verification code.',
        requiresVerification: true,
        email: user.email,
        expiresAt,
        verificationPreviewCode: code,
      });
    }
    const session = createSession(user.id, SESSION_MAX_AGE_MS);
    recordLoginEvent({
      userId: user.id,
      email: user.email,
      role: user.role,
      loginMethod: 'Password',
    });
    setSessionCookie(res, session.token);
    return res.json({ ok: true, user: toPublicUser(user), sessionToken: session.token });
  });

  app.post('/api/auth/demo-login', (req, res) => {
    const { role = 'Student' } = req.body || {};
    const targetEmail =
      role === 'Campus Admin'
        ? 'admin@college.edu'
        : role === 'Faculty'
          ? 'faculty@college.edu'
          : '24cs108@college.edu';
    const user = findUserByEmailOrRoll(targetEmail);
    if (!user) return res.status(404).json({ error: 'Demo user not initialized.' });
    const session = createSession(user.id, SESSION_MAX_AGE_MS);
    recordLoginEvent({
      userId: user.id,
      email: user.email,
      role: user.role,
      loginMethod: 'Demo Login',
    });
    setSessionCookie(res, session.token);
    return res.json({ ok: true, user: toPublicUser(user), sessionToken: session.token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractToken(req);
    if (token) deleteSession(token);
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', path: '/' });
    return res.json({ ok: true });
  });

  /* ---------------------------------------------------------------------- */
  /* Overview & Campus AI Assistant                                         */
  /* ---------------------------------------------------------------------- */

  app.get('/api/overview', requireAuth, (req, res) => {
    return res.json({ ok: true, ...getOverviewSummary(req.user.id) });
  });

  app.get('/api/chat/history', requireAuth, (req, res) => {
    const messages = listCampusChatMessages(req.user.id, 60);
    return res.json({ ok: true, messages });
  });

  app.delete('/api/chat/history', requireAuth, (req, res) => {
    clearCampusChatMessages(req.user.id);
    return res.json({ ok: true });
  });

  app.post('/api/chat', requireAuth, async (req, res) => {
    try {
      const { message = '', chatHistory = [] } = req.body || {};
      const clean = String(message).trim();
      if (!clean) {
        return res.status(400).json({ error: 'Please enter a message.' });
      }
      const context = getFullCampusChatContext(req.user.id);
      const reply = await chatWithCampusAssistant({
        message: clean,
        chatHistory,
        context,
      });
      appendCampusChatMessages(req.user.id, [
        { role: 'user', content: clean },
        { role: 'assistant', content: reply },
      ]);
      return res.json({ ok: true, reply });
    } catch (err) {
      console.error('Chat error:', err);
      return res.status(502).json({ error: 'Assistant is temporarily busy. Please try again.' });
    }
  });

  /* ---------------------------------------------------------------------- */
  /* 1. Campus Pulse (Notices)                                              */
  /* ---------------------------------------------------------------------- */

  app.get('/api/notices', requireAuth, (req, res) => {
    res.json({ ok: true, notices: listNotices(req.user.id) });
  });

  app.post('/api/notices/analyze', requireAuth, async (req, res) => {
    try {
      const { noticeText = '', question = '', pin = true } = req.body || {};
      if (String(noticeText).trim().length < 8) {
        return res.status(400).json({ error: 'Please paste a circular or notice (at least 8 characters).' });
      }
      const parsed = await analyzeCampusNotice({ noticeText: String(noticeText).trim(), question: String(question || '') });
      const notice = saveNotice({
        userId: req.user.id,
        actorName: req.user.fullName,
        title: parsed.title,
        rawText: String(noticeText).trim(),
        summary: parsed.summary,
        deadlines: parsed.deadlines,
        question: String(question || ''),
        answer: parsed.answer,
        pinned: Boolean(pin),
      });
      return res.status(201).json({ ok: true, notice });
    } catch (err) {
      console.error('Notice analyze error:', err);
      return res.status(502).json({ error: 'Could not analyze notice right now.' });
    }
  });

  app.patch('/api/notices/:id/pin', requireAuth, (req, res) => {
    const notice = toggleNoticePin(req.params.id, req.user.id);
    if (!notice) return res.status(404).json({ error: 'Notice not found.' });
    return res.json({ ok: true, notice });
  });

  /* ---------------------------------------------------------------------- */
  /* 2. CivicLens (Issues)                                                  */
  /* ---------------------------------------------------------------------- */

  app.get('/api/issues', requireAuth, (req, res) => {
    res.json({ ok: true, issues: listIssues(req.user.id, isPrivileged(req.user)) });
  });

  app.post('/api/issues', requireAuth, async (req, res) => {
    try {
      const { location = '', description = '', imageBase64 = '', mimeType = '' } = req.body || {};
      if (String(location).trim().length < 2 || String(description).trim().length < 5) {
        return res.status(400).json({ error: 'Please provide both location and issue description.' });
      }
      const cleanBase64 = String(imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      const cleanMime = String(mimeType || '').trim().toLowerCase() === 'image/jpg' ? 'image/jpeg' : String(mimeType || '').trim().toLowerCase();

      const triage = await triageCampusIssue({
        location: String(location).trim(),
        description: String(description).trim(),
        imageBase64: cleanBase64,
        mimeType: cleanMime,
      });

      const cleanPhotoData = cleanBase64 ? `data:${cleanMime || 'image/jpeg'};base64,${cleanBase64}` : '';
      const issue = createIssueTicket({
        userId: req.user.id,
        reporterName: req.user.fullName,
        location: String(location).trim(),
        description: String(description).trim(),
        category: triage.category,
        priority: triage.priority,
        department: triage.department,
        hasPhoto: Boolean(cleanBase64),
        photoData: cleanPhotoData,
      });
      return res.status(201).json({ ok: true, issue, actionNote: triage.actionNote });
    } catch (err) {
      console.error('Issue triage error:', err);
      return res.status(502).json({ error: 'Could not submit issue right now.' });
    }
  });

  app.patch('/api/issues/:id/status', requireAuth, requireFacultyOrAdmin, (req, res) => {
    const { status = '' } = req.body || {};
    const updated = updateIssueStatus(req.params.id, status, req.user.fullName);
    if (!updated) return res.status(404).json({ error: 'Ticket not found or invalid status.' });
    return res.json({ ok: true, issue: updated });
  });

  /* ---------------------------------------------------------------------- */
  /* 3. Lab & Resource Co-Pilot                                             */
  /* ---------------------------------------------------------------------- */

  app.get('/api/labs', requireAuth, (req, res) => {
    res.json({ ok: true, ...listLabsAndBookings(req.user.id, isPrivileged(req.user)) });
  });

  app.post('/api/labs/recommend', requireAuth, async (req, res) => {
    try {
      const { taskText = '' } = req.body || {};
      if (String(taskText).trim().length < 3) {
        return res.status(400).json({ error: 'Describe what experiment or hardware you need.' });
      }
      const { labs } = listLabsAndBookings(req.user.id);
      const recommendation = await recommendLabForTask({ taskText: String(taskText).trim(), labs });
      return res.json({ ok: true, recommendation });
    } catch (err) {
      console.error('Lab recommend error:', err);
      return res.status(502).json({ error: 'Could not match lab right now.' });
    }
  });

  app.post('/api/labs/book', requireAuth, (req, res) => {
    const { labId = '', slot = '', purpose = '' } = req.body || {};
    if (!labId || !slot || String(purpose).trim().length < 3) {
      return res.status(400).json({ error: 'Select a lab, slot, and enter your purpose.' });
    }
    const booking = createLabBooking({
      userId: req.user.id,
      studentName: req.user.fullName,
      labId,
      slot,
      purpose: String(purpose).trim(),
    });
    if (!booking) return res.status(404).json({ error: 'Lab not found.' });
    return res.status(201).json({ ok: true, booking });
  });

  app.patch('/api/labs/bookings/:id/cancel', requireAuth, (req, res) => {
    const ok = cancelLabBooking(req.params.id, req.user.id, req.user.fullName, isPrivileged(req.user));
    if (!ok) return res.status(404).json({ error: 'Booking not found.' });
    return res.json({ ok: true });
  });

  /* ---------------------------------------------------------------------- */
  /* 4. Lost & Found                                                        */
  /* ---------------------------------------------------------------------- */

  app.get('/api/lostfound', requireAuth, (req, res) => {
    res.json({ ok: true, items: listLostFoundItems(req.user.id) });
  });

  app.post('/api/lostfound', requireAuth, (req, res) => {
    const { itemType = 'lost', title = '', location = '', description = '', photoData = '' } = req.body || {};
    if (String(title).trim().length < 2 || String(location).trim().length < 2) {
      return res.status(400).json({ error: 'Provide item title and location.' });
    }
    const item = createLostFoundItem({
      userId: req.user.id,
      reporterName: req.user.fullName,
      itemType,
      title: String(title).trim(),
      location: String(location).trim(),
      description: String(description || title).trim(),
      photoData,
    });
    return res.status(201).json({ ok: true, item });
  });

  app.post('/api/lostfound/match', requireAuth, async (_req, res) => {
    const items = listLostFoundItems();
    const matches = await findLostFoundMatches({ items });
    return res.json({ ok: true, matches });
  });

  app.patch('/api/lostfound/:id/resolve', requireAuth, (req, res) => {
    const result = resolveLostFoundItem(req.params.id, req.user.id, isPrivileged(req.user), req.user.fullName);
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    return res.json({ ok: true, item: result.item });
  });

  /* ---------------------------------------------------------------------- */
  /* 5. Smart Attendance (Student-Wise + Subject-Wise)                      */
  /* ---------------------------------------------------------------------- */

  app.get('/api/attendance', requireAuth, (req, res) => {
    const priv = isPrivileged(req.user);
    const requestedId = Number(req.query?.studentId);
    const targetStudentId = priv && requestedId > 0 ? requestedId : req.user.id;
    res.json({ ok: true, ...getAttendanceState(targetStudentId, priv) });
  });

  app.post('/api/attendance/mark', requireAuth, (req, res) => {
    const priv = isPrivileged(req.user);
    const {
      studentId = null,
      courseId = null,
      sessionCode = '',
      status = 'Present',
      method = 'Manual',
    } = req.body || {};
    const targetStudentId = priv && Number(studentId) > 0 ? Number(studentId) : req.user.id;
    const state = markAttendance({
      targetStudentId,
      actorName: req.user.fullName,
      courseId,
      sessionCode,
      status,
      method,
      includeStudentsRoster: priv,
    });
    if (!state) return res.status(404).json({ error: 'Subject or session code not found for this student.' });
    return res.json({ ok: true, ...state });
  });

  app.post('/api/attendance/courses', requireAuth, (req, res) => {
    const priv = isPrivileged(req.user);
    const { studentId = null, courseCode = '', courseName = '', faculty = '' } = req.body || {};
    if (String(courseCode).trim().length < 2 || String(courseName).trim().length < 2) {
      return res.status(400).json({ error: 'Course code and name are required.' });
    }
    const targetStudentId = priv && Number(studentId) > 0 ? Number(studentId) : req.user.id;
    const state = addAttendanceCourse({
      targetStudentId,
      courseCode,
      courseName,
      faculty,
      includeStudentsRoster: priv,
    });
    return res.status(201).json({ ok: true, ...state });
  });

  /* ---------------------------------------------------------------------- */
  /* 6. Smart Library                                                       */
  /* ---------------------------------------------------------------------- */

  app.get('/api/library', requireAuth, (req, res) => {
    const q = String(req.query?.q || '');
    res.json({ ok: true, ...getLibraryState(req.user.id, q) });
  });

  app.post('/api/library/borrow', requireAuth, (req, res) => {
    const { bookId = '' } = req.body || {};
    const result = borrowLibraryBook(req.user.id, req.user.fullName, bookId);
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    return res.status(201).json({ ok: true, ...result.state });
  });

  app.post('/api/library/return', requireAuth, (req, res) => {
    const { loanId } = req.body || {};
    const state = returnLibraryBook(req.user.id, req.user.fullName, loanId);
    if (!state) return res.status(404).json({ error: 'Active book loan not found.' });
    return res.json({ ok: true, ...state });
  });

  app.post('/api/library/reserve-seat', requireAuth, (req, res) => {
    const { zone = 'Quiet Reading Zone', slot = '10:00 AM - 01:00 PM', bookingDate = '' } = req.body || {};
    const dateVal = String(bookingDate || new Date().toISOString().slice(0, 10));
    const state = reserveLibrarySeat(req.user.id, req.user.fullName, { zone, slot, bookingDate: dateVal });
    return res.status(201).json({ ok: true, ...state });
  });

  /* ---------------------------------------------------------------------- */
  /* 7. Campus Canteen & Wallet Accounts                                    */
  /* ---------------------------------------------------------------------- */

  app.get('/api/canteen', requireAuth, (req, res) => {
    const isAdmin = req.user.role === 'Campus Admin';
    res.json({ ok: true, ...getCanteenState(req.user.id, isAdmin) });
  });

  app.post('/api/canteen/topup', requireAuth, (req, res) => {
    const { amount, method = 'Campus UPI' } = req.body || {};
    const isAdmin = req.user.role === 'Campus Admin';
    const result = topupCanteenWallet(req.user.id, req.user.fullName, amount, method, isAdmin);
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    return res.json({ ok: true, ...result.state });
  });

  app.post('/api/canteen/order', requireAuth, (req, res) => {
    const { items = [] } = req.body || {};
    const isAdmin = req.user.role === 'Campus Admin';
    const result = placeCanteenOrder(req.user.id, req.user.fullName, items, isAdmin);
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    return res.status(201).json({ ok: true, tokenCode: result.tokenCode, ...result.state });
  });

  app.patch('/api/canteen/orders/:id/status', requireAuth, (req, res) => {
    if (req.user.role !== 'Campus Admin') {
      return res.status(403).json({ error: 'Only Campus Admin can update canteen order status.' });
    }
    const { status = '' } = req.body || {};
    const updated = updateCanteenOrderStatus(req.params.id, status, req.user.fullName);
    if (!updated) return res.status(404).json({ error: 'Order not found or invalid status.' });
    return res.json({ ok: true });
  });

  /* ---------------------------------------------------------------------- */
  /* 8. Other Campus Facilities (Hostel, Shuttle, Sports, Medical, Admin)   */
  /* ---------------------------------------------------------------------- */

  app.get('/api/facilities', requireAuth, (req, res) => {
    res.json({ ok: true, ...listFacilityRequests(req.user.id, isPrivileged(req.user)) });
  });

  app.post('/api/facilities/request', requireAuth, (req, res) => {
    const { facilityType = '', details = '', preferredSlot = '' } = req.body || {};
    if (!facilityType || String(details).trim().length < 4) {
      return res.status(400).json({ error: 'Select a facility and describe your request.' });
    }
    const state = createFacilityRequest({
      userId: req.user.id,
      requesterName: req.user.fullName,
      facilityType,
      details: String(details).trim(),
      preferredSlot: String(preferredSlot || ''),
      isPrivileged: isPrivileged(req.user),
    });
    return res.status(201).json({ ok: true, ...state });
  });

  app.patch('/api/facilities/:id/status', requireAuth, (req, res) => {
    if (!isPrivileged(req.user)) {
      return res.status(403).json({ error: 'Only Faculty or Campus Admin can approve facility requests.' });
    }
    const { status = '' } = req.body || {};
    const updated = updateFacilityRequestStatus(req.params.id, status, req.user.fullName);
    if (!updated) return res.status(404).json({ error: 'Request not found or invalid status.' });
    return res.json({ ok: true });
  });

  /* ---------------------------------------------------------------------- */
  /* 9. Student Profile, Login Audit & Faculty Student Records Portal       */
  /* ---------------------------------------------------------------------- */

  app.put('/api/auth/profile', requireAuth, (req, res) => {
    const result = updateOwnProfileAndAvatar(req.user.id, req.body || {});
    if (!result) return res.status(404).json({ error: 'Account not found.' });
    return res.json({ ok: true, user: result.user, profile: result.profile });
  });

  app.get('/api/student/profile', requireAuth, (req, res) => {
    const profile = getStudentProfile(req.user.id);
    const loginHistory = listLoginEventsForUser(req.user.id, 15);
    return res.json({ ok: true, profile, loginHistory });
  });

  app.put('/api/student/profile', requireAuth, (req, res) => {
    const updated = upsertStudentProfile(req.user.id, req.body || {}, isPrivileged(req.user));
    if (!updated) return res.status(404).json({ error: 'Profile not found.' });
    return res.json({ ok: true, profile: updated });
  });

  app.get('/api/faculty/students', requireAuth, requireFacultyOrAdmin, (req, res) => {
    const q = String(req.query?.q || '');
    const students = listAllStudentsWithSummary(q);
    const loginLogs = listAllLoginEvents(40);
    return res.json({ ok: true, students, loginLogs });
  });

  app.post('/api/faculty/students', requireAuth, requireFacultyOrAdmin, (req, res) => {
    try {
      const { fullName = '', email = '', rollId = '', password = '' } = req.body || {};
      if (String(fullName).trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
        return res.status(400).json({ error: 'Valid student full name and college email are required.' });
      }
      if (password && String(password).length < 6) {
        return res.status(400).json({ error: 'Initial password must be at least 6 characters (or leave blank for default).' });
      }
      const record = createVerifiedStudentByFaculty({
        ...(req.body || {}),
        actorName: req.user.fullName,
      });
      return res.status(201).json({ ok: true, record });
    } catch (err) {
      if (err?.code === 'EMAIL_EXISTS') {
        return res.status(409).json({ error: err.message });
      }
      console.error('Create student error:', err);
      return res.status(500).json({ error: 'Could not create student record.' });
    }
  });

  app.get('/api/faculty/students/:id', requireAuth, requireFacultyOrAdmin, (req, res) => {
    const record = getStudentFullRecord(req.params.id);
    if (!record) return res.status(404).json({ error: 'Student record not found.' });
    return res.json({ ok: true, record });
  });

  app.put('/api/faculty/students/:id', requireAuth, requireFacultyOrAdmin, (req, res) => {
    const existing = getStudentProfile(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Student not found.' });
    upsertStudentProfile(req.params.id, req.body || {}, true);
    const record = getStudentFullRecord(req.params.id);
    return res.json({ ok: true, record });
  });

  const clientDistDir = path.resolve(__dirname, '..', 'client', 'dist');
  const clientIndexFile = path.join(clientDistDir, 'index.html');
  if (fs.existsSync(clientIndexFile)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      return res.sendFile(clientIndexFile);
    });
  }

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  const port = Number(process.env.PORT) || 5002;
  const app = createApp();
  app.listen(port, () => {
    console.log(`Smart Campus server listening on http://localhost:${port}`);
  });
}
