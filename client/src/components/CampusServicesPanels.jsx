import React, { useState } from 'react';
import { apiRequest } from '../api';

/* -------------------------------------------------------------------------- */
/* 5. Smart Attendance Panel                                                  */
/* -------------------------------------------------------------------------- */

export function SmartAttendancePanel({
  attendance,
  userRole,
  selectedStudentId,
  onSelectStudent,
  onReload,
}) {
  const courses = attendance?.courses || [];
  const logs = attendance?.logs || [];
  const overallPct = attendance?.overallPct ?? 100;
  const studentInfo = attendance?.student || null;
  const studentsRoster = attendance?.studentsRoster || [];

  const [sessionCode, setSessionCode] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [faculty, setFaculty] = useState('');
  const [logSubjectFilter, setLogSubjectFilter] = useState('all');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const isPrivileged = userRole === 'Campus Admin' || userRole === 'Faculty';
  const targetStudentId =
    isPrivileged && selectedStudentId ? Number(selectedStudentId) : null;
  const viewingOwnStaffRecord =
    isPrivileged &&
    studentInfo &&
    !studentsRoster.some((st) => String(st.id) === String(studentInfo.id));

  const markByCourse = async (courseId, status) => {
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/attendance/mark', {
        method: 'POST',
        body: JSON.stringify({ studentId: targetStudentId, courseId, status, method: 'Manual' }),
      });
      setMsg(`Attendance marked (${status}) for ${studentInfo?.fullName || 'student'}.`);
      onReload();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleSessionCheckIn = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/attendance/mark', {
        method: 'POST',
        body: JSON.stringify({
          studentId: targetStudentId,
          sessionCode,
          status: 'Present',
          method: 'QR/Session Code',
        }),
      });
      setMsg(`Smart check-in successful for code "${sessionCode.toUpperCase()}"!`);
      setSessionCode('');
      onReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleAddCourse = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await apiRequest('/api/attendance/courses', {
        method: 'POST',
        body: JSON.stringify({ studentId: targetStudentId, courseCode, courseName, faculty }),
      });
      setCourseCode('');
      setCourseName('');
      setFaculty('');
      onReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const filteredLogs =
    logSubjectFilter === 'all'
      ? logs
      : logs.filter((l) => l.course_code === logSubjectFilter);

  return (
    <div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="flex-between">
          <div>
            <h2>
              Student-Wise &amp; Subject-Wise Attendance
              {studentInfo ? ` — ${studentInfo.fullName}` : ''}
            </h2>
            <div className="muted">
              {studentInfo
                ? `${studentInfo.rollId ? `Roll ID: ${studentInfo.rollId} • ` : ''}${studentInfo.email}`
                : 'Live subject-wise attendance record'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {isPrivileged && studentsRoster.length > 0 && (
              <select
                value={selectedStudentId || (viewingOwnStaffRecord ? '' : String(studentInfo?.id || ''))}
                onChange={(e) => onSelectStudent(e.target.value)}
                style={{ width: 'auto', minWidth: 220 }}
                aria-label="Select student for attendance"
              >
                {viewingOwnStaffRecord && (
                  <option value="">
                    {studentInfo.fullName} ({studentInfo.role} Self)
                  </option>
                )}
                {studentsRoster.map((st) => (
                  <option key={st.id} value={String(st.id)}>
                    {st.fullName} {st.rollId ? `(${st.rollId})` : ''}
                  </option>
                ))}
              </select>
            )}
            <span className={`badge ${overallPct >= 75 ? 'badge-ok' : 'badge-high'}`}>
              Overall: {overallPct}%
            </span>
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="flex-between">
            <h2>QR / Session Code Check-In</h2>
          </div>
          <p className="muted" style={{ marginBottom: 12 }}>
            Enter classroom QR/Session Code (try <strong>DSA-101</strong> or <strong>OS-202</strong>) or mark subject-wise below.
          </p>
          {err && <div className="alert-error">{err}</div>}
          {msg && <div className="alert-info">{msg}</div>}
          <form onSubmit={handleSessionCheckIn} style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={sessionCode}
              onChange={(e) => setSessionCode(e.target.value)}
              placeholder="Enter Session / QR Code (e.g., DSA-101)"
              required
            />
            <button type="submit" className="btn btn-primary" style={{ width: 'auto' }}>
              Check-In Present
            </button>
          </form>
        </div>

        <div className="card">
          <h3>Add New Semester Subject</h3>
          <form onSubmit={handleAddCourse} className="add-course-form">
            <div>
              <label>Code</label>
              <input value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="CS306" required />
            </div>
            <div>
              <label>Subject Name</label>
              <input value={courseName} onChange={(e) => setCourseName(e.target.value)} placeholder="Compiler Design" required />
            </div>
            <div>
              <label>Faculty</label>
              <input value={faculty} onChange={(e) => setFaculty(e.target.value)} placeholder="Prof. Rao" />
            </div>
            <button type="submit" className="btn btn-secondary">Add</button>
          </form>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Subjects &amp; 75% Eligibility Calculator</h2>
          {courses.map((c) => (
            <div key={c.id} className="list-item">
              <div className="flex-between">
                <div>
                  <strong>{c.courseCode} — {c.courseName}</strong>
                  <div className="muted">{c.faculty} • Session Code: <code>{c.sessionCode}</code></div>
                </div>
                <span className={`badge ${c.status === 'Safe' ? 'badge-ok' : 'badge-high'}`}>
                  {c.percentage}% ({c.attended}/{c.total})
                </span>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${c.percentage < 75 ? 'risk' : ''}`}
                  style={{ width: `${Math.min(100, c.percentage)}%` }}
                />
              </div>
              <div className="flex-between" style={{ marginTop: 8 }}>
                <span className="muted">
                  {c.status === 'Safe'
                    ? `Safe: can miss up to ${c.canMiss} more class(es) and stay ≥ 75%`
                    : `At Risk: attend next ${c.needToAttend} consecutive class(es) for 75%`}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => markByCourse(c.id, 'Present')}>
                    + Present
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => markByCourse(c.id, 'Absent')}>
                    + Absent
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <h2>Subject-Wise Check-In Logs</h2>
            <select
              value={logSubjectFilter}
              onChange={(e) => setLogSubjectFilter(e.target.value)}
              style={{ width: 'auto', padding: '5px 10px', fontSize: 12.5 }}
              aria-label="Filter logs by subject"
            >
              <option value="all">All Subjects</option>
              {courses.map((c) => (
                <option key={c.id} value={c.courseCode}>{c.courseCode}</option>
              ))}
            </select>
          </div>
          {filteredLogs.length === 0 ? (
            <p className="muted" style={{ marginTop: 10 }}>No attendance check-ins recorded for this filter yet.</p>
          ) : (
            filteredLogs.map((l) => (
              <div key={l.id} className="list-item flex-between">
                <div>
                  <strong>{l.course_code} — {l.course_name}</strong>
                  <div className="muted">{l.method} • {new Date(l.marked_at).toLocaleString()}</div>
                </div>
                <span className={`badge ${l.status === 'Present' ? 'badge-ok' : 'badge-high'}`}>
                  {l.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Smart Library Panel                                                     */
/* -------------------------------------------------------------------------- */

export function SmartLibraryPanel({ library, onReload }) {
  const books = library?.books || [];
  const loans = library?.loans || [];
  const seats = library?.seats || [];

  const [query, setQuery] = useState('');
  const [zone, setZone] = useState('Quiet Reading Zone');
  const [slot, setSlot] = useState('10:00 AM - 01:00 PM');
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().slice(0, 10));
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const filteredBooks = books.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      (b.isbn || '').toLowerCase().includes(q)
    );
  });

  const handleBorrow = async (bookId) => {
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/library/borrow', {
        method: 'POST',
        body: JSON.stringify({ bookId }),
      });
      setMsg('Book issued! Due in 14 days.');
      onReload();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleReturn = async (loanId) => {
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/library/return', {
        method: 'POST',
        body: JSON.stringify({ loanId }),
      });
      setMsg('Book returned cleanly.');
      onReload();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleReserveSeat = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/library/reserve-seat', {
        method: 'POST',
        body: JSON.stringify({ zone, slot, bookingDate }),
      });
      setMsg('Reading room seat reserved!');
      onReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2>Central Library Book Catalog</h2>
        <p className="muted" style={{ marginBottom: 10 }}>
          Search textbooks, check shelf locations, and issue books digitally.
        </p>
        {err && <div className="alert-error">{err}</div>}
        {msg && <div className="alert-info">{msg}</div>}
        <div className="form-group">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by book title, author, or subject..."
          />
        </div>
        {filteredBooks.map((b) => (
          <div key={b.id} className="list-item">
            <div className="flex-between">
              <strong>{b.title}</strong>
              <span className={`badge ${b.availableCopies > 0 ? 'badge-ok' : 'badge-high'}`}>
                {b.availableCopies}/{b.totalCopies} Available
              </span>
            </div>
            <div className="muted" style={{ margin: '4px 0' }}>
              {b.author} • {b.category} • Shelf <strong>{b.shelf}</strong>
            </div>
            <button
              className="btn btn-secondary btn-sm"
              disabled={b.availableCopies <= 0}
              onClick={() => handleBorrow(b.id)}
            >
              Issue Book (14 Days)
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="card">
          <h2>My Issued Books ({loans.filter((l) => l.status === 'Issued').length})</h2>
          {loans.length === 0 ? (
            <p className="muted" style={{ marginTop: 8 }}>No books borrowed yet.</p>
          ) : (
            loans.map((l) => (
              <div key={l.id} className="list-item">
                <div className="flex-between">
                  <strong>{l.loanCode} • {l.title}</strong>
                  <span className={`badge ${l.status === 'Issued' ? 'badge-info' : 'badge-ok'}`}>
                    {l.status}
                  </span>
                </div>
                <div className="flex-between" style={{ marginTop: 6 }}>
                  <span className="muted">Due: {l.dueDate} • Shelf {l.shelf}</span>
                  {l.status === 'Issued' && (
                    <button className="btn btn-secondary btn-sm" onClick={() => handleReturn(l.id)}>
                      Return Book
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2>Reserve Reading Room Seat</h2>
          <form onSubmit={handleReserveSeat} style={{ marginTop: 10 }}>
            <div className="form-group">
              <label>Library Zone</label>
              <select value={zone} onChange={(e) => setZone(e.target.value)}>
                <option value="Quiet Reading Zone">Quiet Reading Zone (Floor 2)</option>
                <option value="Group Study Pod">Group Study Pod (Floor 1)</option>
                <option value="Digital Terminal Desk">Digital Terminal Desk</option>
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label>Date</label>
                <input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Time Slot</label>
                <select value={slot} onChange={(e) => setSlot(e.target.value)}>
                  <option value="09:00 AM - 12:00 PM">09:00 AM - 12:00 PM</option>
                  <option value="10:00 AM - 01:00 PM">10:00 AM - 01:00 PM</option>
                  <option value="02:00 PM - 06:00 PM">02:00 PM - 06:00 PM</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary">Reserve Reading Seat</button>
          </form>

          {seats.map((s) => (
            <div key={s.id} className="list-item flex-between">
              <span><strong>{s.seat_code}</strong> • {s.zone} ({s.booking_date}, {s.slot})</span>
              <span className="badge badge-ok">{s.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Campus Canteen & Wallet Accounts                                        */
/* -------------------------------------------------------------------------- */

export function CanteenAccountPanel({ canteen, userRole, onReload }) {
  const balance = canteen?.balance ?? 0;
  const menu = canteen?.menu || [];
  const orders = canteen?.orders || [];
  const transactions = canteen?.transactions || [];

  const [cart, setCart] = useState({});
  const [customAmt, setCustomAmt] = useState('200');
  const [payMethod, setPayMethod] = useState('Campus UPI');
  const [topupLoading, setTopupLoading] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const addToCart = (id) => {
    setCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };
  const removeFromCart = (id) => {
    setCart((prev) => {
      const next = { ...prev };
      if ((next[id] || 0) <= 1) delete next[id];
      else next[id] -= 1;
      return next;
    });
  };

  const cartItems = Object.entries(cart)
    .map(([id, qty]) => {
      const item = menu.find((m) => m.id === id);
      return item ? { ...item, qty } : null;
    })
    .filter(Boolean);
  const cartTotal = cartItems.reduce((s, i) => s + i.price * i.qty, 0);

  const handleTopup = async (amount) => {
    setErr('');
    setMsg('');
    const clean = Number(amount);
    if (!Number.isFinite(clean) || clean < 10 || clean > 5000) {
      setErr('Enter an amount between ₹10 and ₹5,000.');
      return;
    }
    setTopupLoading(true);
    try {
      await apiRequest('/api/canteen/topup', {
        method: 'POST',
        body: JSON.stringify({ amount: clean, method: payMethod }),
      });
      setMsg(`Successfully added ₹${clean} via ${payMethod} to your Campus Wallet!`);
      onReload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setTopupLoading(false);
    }
  };

  const handleOrder = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/api/canteen/order', {
        method: 'POST',
        body: JSON.stringify({ items: cartItems.map((i) => ({ id: i.id, qty: i.qty })) }),
      });
      setCart({});
      setMsg(`Order placed! Pickup Token: ${res.tokenCode}`);
      onReload();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleOrderStatus = async (id, status) => {
    setErr('');
    try {
      await apiRequest(`/api/canteen/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onReload();
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div>
      <div className="grid-2" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="flex-between" style={{ marginBottom: 10 }}>
            <div>
              <span className="muted">Campus Canteen &amp; Wallet Balance</span>
              <div className="stat-num">₹{balance}</div>
            </div>
            <span className="badge badge-ok">Active Wallet</span>
          </div>

          <div style={{ marginBottom: 10 }}>
            <div className="muted" style={{ marginBottom: 6, fontWeight: 600 }}>Quick Add Money to Wallet:</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[50, 100, 250, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={topupLoading}
                  onClick={() => handleTopup(amt)}
                >
                  +₹{amt}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleTopup(customAmt);
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}
          >
            <input
              type="number"
              min="10"
              max="5000"
              step="10"
              value={customAmt}
              onChange={(e) => setCustomAmt(e.target.value)}
              placeholder="Amount ₹10 - ₹5000"
              aria-label="Custom wallet top-up amount"
              style={{ flex: '1 1 120px' }}
            />
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              aria-label="Payment method"
              style={{ flex: '1 1 130px' }}
            >
              <option value="Campus UPI">Campus UPI</option>
              <option value="Debit / Campus Card">Debit / Campus Card</option>
              <option value="NetBanking">NetBanking</option>
            </select>
            <button type="submit" className="btn btn-primary btn-sm" disabled={topupLoading}>
              {topupLoading ? 'Adding...' : 'Add Money'}
            </button>
          </form>

          {err && <div className="alert-error" style={{ marginTop: 10 }}>{err}</div>}
          {msg && <div className="alert-info" style={{ marginTop: 10 }}>{msg}</div>}
        </div>

        <div className="card">
          <div className="flex-between">
            <h2>Your Order Cart</h2>
            <strong>Total: ₹{cartTotal}</strong>
          </div>
          {cartItems.length === 0 ? (
            <p className="muted" style={{ marginTop: 8 }}>Select food items from the menu below to order with your wallet.</p>
          ) : (
            <div style={{ marginTop: 8 }}>
              {cartItems.map((ci) => (
                <div key={ci.id} className="flex-between" style={{ marginBottom: 6, fontSize: 13.5 }}>
                  <span>{ci.name} × {ci.qty}</span>
                  <span>₹{ci.price * ci.qty}</span>
                </div>
              ))}
              <button className="btn btn-primary" style={{ marginTop: 8 }} onClick={handleOrder}>
                Pay ₹{cartTotal} &amp; Generate Pickup Token
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Today&apos;s Canteen Menu</h2>
          <div className="menu-grid">
            {menu.map((item) => (
              <div key={item.id} className="list-item" style={{ marginTop: 0 }}>
                <div className="flex-between">
                  <strong>{item.name}</strong>
                  <span className="badge badge-info">₹{item.price}</span>
                </div>
                <div className="muted" style={{ margin: '4px 0 8px' }}>
                  {item.category} • ~{item.prep_mins} mins
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => removeFromCart(item.id)}>-</button>
                  <span style={{ fontWeight: 700 }}>{cart[item.id] || 0}</span>
                  <button className="btn btn-secondary btn-sm" onClick={() => addToCart(item.id)}>+</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h2>Active Canteen Tokens ({orders.length})</h2>
            {orders.map((o) => (
              <div key={o.id} className="list-item">
                <div className="flex-between">
                  <strong>{o.tokenCode} • ₹{o.totalAmount}</strong>
                  <span className={`badge ${o.status === 'Ready' || o.status === 'Picked Up' ? 'badge-ok' : 'badge-med'}`}>
                    {o.status}
                  </span>
                </div>
                <div className="muted" style={{ marginTop: 4 }}>
                  {(o.items || []).map((i) => `${i.name} x${i.qty}`).join(', ')}
                </div>
                {userRole === 'Campus Admin' && o.status !== 'Picked Up' && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleOrderStatus(o.id, 'Preparing')}>Preparing</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleOrderStatus(o.id, 'Ready')}>Ready</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleOrderStatus(o.id, 'Picked Up')}>Picked Up</button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="card">
            <h2>Wallet Account Ledger</h2>
            {transactions.map((t) => (
              <div key={t.id} className="list-item flex-between">
                <div>
                  <div style={{ fontSize: 13 }}>{t.description}</div>
                  <div className="muted">{new Date(t.createdAt).toLocaleString()}</div>
                </div>
                <strong style={{ color: t.amount >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                  {t.amount >= 0 ? `+₹${t.amount}` : `-₹${Math.abs(t.amount)}`}
                </strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Other Campus Facilities (Shuttle, Hostel, Sports, Medical, Bonafide)    */
/* -------------------------------------------------------------------------- */

export function FacilitiesPanel({ facilities, userRole, onReload }) {
  const shuttles = facilities?.shuttles || [];
  const requests = facilities?.requests || [];

  const [facilityType, setFacilityType] = useState('Hostel Maintenance');
  const [preferredSlot, setPreferredSlot] = useState('Evening (05:00 PM - 07:00 PM)');
  const [details, setDetails] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/facilities/request', {
        method: 'POST',
        body: JSON.stringify({ facilityType, details, preferredSlot }),
      });
      setDetails('');
      setMsg('Campus facility request submitted!');
      onReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleStatus = async (id, status) => {
    setErr('');
    try {
      await apiRequest(`/api/facilities/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="grid-2">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="card">
          <h2>Campus Shuttle &amp; Bus Live Schedule</h2>
          {shuttles.map((s, idx) => (
            <div key={idx} className="list-item flex-between">
              <div>
                <strong>{s.route}</strong>
                <div className="muted">{s.frequency} • Next: {s.nextDeparture}</div>
              </div>
              <span className="badge badge-ok">{s.status}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>Request Campus Facility / Service</h2>
          {err && <div className="alert-error">{err}</div>}
          {msg && <div className="alert-info">{msg}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Facility / Service</label>
              <select value={facilityType} onChange={(e) => setFacilityType(e.target.value)}>
                <option value="Hostel Maintenance">Hostel Maintenance &amp; Room Pass</option>
                <option value="Sports Complex">Sports Complex / Gym / Badminton Slot</option>
                <option value="Medical Room">Campus Medical Room / First-Aid Visit</option>
                <option value="Bonafide / Admin Desk">Bonafide Certificate / ID Card Desk</option>
              </select>
            </div>
            <div className="form-group">
              <label>Preferred Time Slot</label>
              <input
                type="text"
                value={preferredSlot}
                onChange={(e) => setPreferredSlot(e.target.value)}
                placeholder="e.g., 05:00 PM - 06:00 PM"
              />
            </div>
            <div className="form-group">
              <label>Request Details</label>
              <textarea
                rows="3"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="e.g., Book Badminton Court #2 or request Bonafide certificate for internship..."
                required
              />
            </div>
            <button type="submit" className="btn btn-primary">Submit Facility Request</button>
          </form>
        </div>
      </div>

      <div className="card">
        <h2>My Facility Requests ({requests.length})</h2>
        {requests.length === 0 ? (
          <p className="muted" style={{ marginTop: 8 }}>No facility requests submitted yet.</p>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="list-item">
              <div className="flex-between">
                <strong>{r.reqCode} • {r.facilityType}</strong>
                <span className={`badge ${r.status === 'Completed' || r.status === 'Approved' ? 'badge-ok' : 'badge-med'}`}>
                  {r.status}
                </span>
              </div>
              <p style={{ fontSize: 13.5, margin: '6px 0' }}>{r.details}</p>
              <div className="flex-between">
                <span className="muted">{r.preferredSlot}</span>
                {(userRole === 'Campus Admin' || userRole === 'Faculty') && r.status !== 'Completed' && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleStatus(r.id, 'Approved')}>Approve</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleStatus(r.id, 'Completed')}>Complete</button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
