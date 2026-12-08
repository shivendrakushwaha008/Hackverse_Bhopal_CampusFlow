import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { UserAvatar } from './ProfileModal';
import { resizeImageFile } from '../utils/imageHelper';

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
}

function parseOrderItems(ord) {
  if (Array.isArray(ord?.items)) return ord.items;
  if (typeof ord?.items_json === 'string') {
    try {
      const parsed = JSON.parse(ord.items_json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function FacultyStudentRecordsPanel({ onCampusReload, onOpenAttendance }) {
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState([]);
  const [loginLogs, setLoginLogs] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [record, setRecord] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingRecord, setLoadingRecord] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newStu, setNewStu] = useState({
    fullName: '',
    email: '',
    rollId: '',
    password: '',
    department: 'Computer Science & Engineering',
    semester: '4th Semester',
    batchSection: 'CSE-B',
    phone: '',
    guardianName: '',
    hostelRoom: '',
    cgpa: '8.00',
    facultyRemarks: '',
  });

  const [editProfile, setEditProfile] = useState(null);
  const [detailTab, setDetailTab] = useState('profile'); // 'profile' | 'attendance' | 'services' | 'logins'
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadDirectory = useCallback(async (queryText = '') => {
    setLoadingList(true);
    try {
      const url = queryText.trim()
        ? `/api/faculty/students?q=${encodeURIComponent(queryText.trim())}`
        : '/api/faculty/students';
      const res = await apiRequest(url);
      setStudents(res.students || []);
      setLoginLogs(res.loginLogs || []);
      setSelectedId((prev) => {
        if (prev && (res.students || []).some((s) => s.userId === prev)) return prev;
        return res.students?.[0]?.userId || null;
      });
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadStudentDetail = useCallback(async (studentId) => {
    if (!studentId) {
      setRecord(null);
      setEditProfile(null);
      return;
    }
    setLoadingRecord(true);
    try {
      const res = await apiRequest(`/api/faculty/students/${studentId}`);
      setRecord(res.record || null);
      if (res.record?.profile) {
        setEditProfile({
          fullName: res.record.profile.fullName || '',
          rollId: res.record.profile.rollId || '',
          department: res.record.profile.department || '',
          semester: res.record.profile.semester || '',
          batchSection: res.record.profile.batchSection || '',
          phone: res.record.profile.phone || '',
          guardianName: res.record.profile.guardianName || '',
          guardianPhone: res.record.profile.guardianPhone || '',
          hostelRoom: res.record.profile.hostelRoom || '',
          cgpa: res.record.profile.cgpa || '',
          bloodGroup: res.record.profile.bloodGroup || '',
          address: res.record.profile.address || '',
          facultyRemarks: res.record.profile.facultyRemarks || '',
        });
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoadingRecord(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory('');
  }, [loadDirectory]);

  useEffect(() => {
    loadStudentDetail(selectedId);
  }, [selectedId, loadStudentDetail]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadDirectory(search);
  };

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/api/faculty/students', {
        method: 'POST',
        body: JSON.stringify(newStu),
      });
      setShowAddForm(false);
      setNewStu({
        fullName: '',
        email: '',
        rollId: '',
        password: '',
        department: 'Computer Science & Engineering',
        semester: '4th Semester',
        batchSection: 'CSE-B',
        phone: '',
        guardianName: '',
        hostelRoom: '',
        cgpa: '8.00',
        facultyRemarks: '',
      });
      setMsg(`Student record created for ${res.record?.profile?.fullName || 'new student'}.`);
      await loadDirectory(search);
      if (res.record?.profile?.userId) setSelectedId(res.record.profile.userId);
      if (onCampusReload) onCampusReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleSaveStudentProfile = async (e) => {
    e.preventDefault();
    if (!selectedId || !editProfile) return;
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest(`/api/faculty/students/${selectedId}`, {
        method: 'PUT',
        body: JSON.stringify(editProfile),
      });
      setRecord(res.record || null);
      setMsg('Student academic profile and faculty remarks saved.');
      await loadDirectory(search);
      if (onCampusReload) onCampusReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleQuickMarkAttendance = async (courseId, status) => {
    if (!selectedId) return;
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/attendance/mark', {
        method: 'POST',
        body: JSON.stringify({
          studentId: selectedId,
          courseId,
          status,
          method: 'Faculty Record Desk',
        }),
      });
      setMsg(`Marked ${status} for ${record?.profile?.fullName || 'student'}.`);
      await Promise.all([loadStudentDetail(selectedId), loadDirectory(search)]);
      if (onCampusReload) onCampusReload();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const profile = record?.profile;

  return (
    <div>
      {err && <div className="alert-error">{err}</div>}
      {msg && <div className="alert-info">{msg}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="flex-between">
          <div>
            <h2>Faculty Student Information &amp; Login Database ({students.length} Students)</h2>
            <p className="muted">
              Central SQLite student directory collecting academic records, login history, attendance, library, and canteen activity.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowAddForm((v) => !v)}
            >
              {showAddForm ? 'Close Add Student Form' : '+ Add New Student Record'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => loadDirectory(search)}
            >
              Refresh Database
            </button>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Student Name, Roll ID, Email, or Department..."
            style={{ flex: 1, minWidth: 240 }}
          />
          <button type="submit" className="btn btn-secondary btn-sm">Search Students</button>
          {search && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearch('');
                loadDirectory('');
              }}
            >
              Clear
            </button>
          )}
        </form>

        {showAddForm && (
          <form onSubmit={handleCreateStudent} className="result-box" style={{ marginTop: 14 }}>
            <h3 style={{ marginBottom: 10 }}>Create Verified Student Account &amp; Record</h3>
            <div className="grid-2">
              <div className="form-group">
                <label>Full Name *</label>
                <input
                  type="text"
                  value={newStu.fullName}
                  onChange={(e) => setNewStu({ ...newStu, fullName: e.target.value })}
                  placeholder="e.g., Priya Verma"
                  required
                />
              </div>
              <div className="form-group">
                <label>College Email *</label>
                <input
                  type="email"
                  value={newStu.email}
                  onChange={(e) => setNewStu({ ...newStu, email: e.target.value })}
                  placeholder="e.g., 24cs112@college.edu"
                  required
                />
              </div>
              <div className="form-group">
                <label>Roll ID *</label>
                <input
                  type="text"
                  value={newStu.rollId}
                  onChange={(e) => setNewStu({ ...newStu, rollId: e.target.value })}
                  placeholder="e.g., 24CS112"
                  required
                />
              </div>
              <div className="form-group">
                <label>Initial Password (min 6 chars)</label>
                <input
                  type="password"
                  value={newStu.password}
                  onChange={(e) => setNewStu({ ...newStu, password: e.target.value })}
                  placeholder="Default if blank: student123"
                />
              </div>
              <div className="form-group">
                <label>Department</label>
                <input
                  type="text"
                  value={newStu.department}
                  onChange={(e) => setNewStu({ ...newStu, department: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Semester &amp; Batch</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    value={newStu.semester}
                    onChange={(e) => setNewStu({ ...newStu, semester: e.target.value })}
                    placeholder="4th Semester"
                  />
                  <input
                    type="text"
                    value={newStu.batchSection}
                    onChange={(e) => setNewStu({ ...newStu, batchSection: e.target.value })}
                    placeholder="CSE-B"
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Phone &amp; Hostel Room</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    value={newStu.phone}
                    onChange={(e) => setNewStu({ ...newStu, phone: e.target.value })}
                    placeholder="+91 98XXXXXXXX"
                  />
                  <input
                    type="text"
                    value={newStu.hostelRoom}
                    onChange={(e) => setNewStu({ ...newStu, hostelRoom: e.target.value })}
                    placeholder="Block A - 305"
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Guardian Name &amp; CGPA</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    value={newStu.guardianName}
                    onChange={(e) => setNewStu({ ...newStu, guardianName: e.target.value })}
                    placeholder="Guardian Name"
                  />
                  <input
                    type="text"
                    value={newStu.cgpa}
                    onChange={(e) => setNewStu({ ...newStu, cgpa: e.target.value })}
                    placeholder="8.50"
                    style={{ maxWidth: 90 }}
                  />
                </div>
              </div>
            </div>
            <div className="form-group">
              <label>Initial Faculty Remarks</label>
              <input
                type="text"
                value={newStu.facultyRemarks}
                onChange={(e) => setNewStu({ ...newStu, facultyRemarks: e.target.value })}
                placeholder="e.g., Enrolled in DSA & OS lab batch."
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Save New Student to Database</button>
          </form>
        )}
      </div>

      <div className="grid-2">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h2>Student Directory ({students.length})</h2>
            {loadingList ? (
              <p className="muted" style={{ marginTop: 8 }}>Loading student directory...</p>
            ) : students.length === 0 ? (
              <p className="muted" style={{ marginTop: 8 }}>No students matched your query.</p>
            ) : (
              students.map((st) => (
                <div
                  key={st.userId}
                  className="list-item"
                  style={{
                    cursor: 'pointer',
                    borderColor: selectedId === st.userId ? 'var(--primary)' : undefined,
                    background: selectedId === st.userId ? 'var(--primary-soft)' : undefined,
                  }}
                  onClick={() => setSelectedId(st.userId)}
                >
                  <div className="flex-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <UserAvatar user={st} size={32} />
                      <strong>{st.fullName} {st.rollId ? `(${st.rollId})` : ''}</strong>
                    </div>
                    <span className={`badge ${st.attendancePct >= 75 ? 'badge-ok' : 'badge-high'}`}>
                      Att: {st.attendancePct}%
                    </span>
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>
                    {st.email} • {st.department} ({st.semester})
                  </div>
                  <div className="muted" style={{ marginTop: 4, fontSize: 12 }}>
                    Last Login: {formatTime(st.lastLogin)} • Books: {st.issuedBooks} • Wallet: ₹{st.canteenBalance} • CGPA: {st.cgpa}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <h2>Campus Login Audit Log (Recent {loginLogs.length})</h2>
            <p className="muted" style={{ marginBottom: 8 }}>
              Automatic database log of every student, faculty, and admin sign-in.
            </p>
            {loginLogs.length === 0 ? (
              <p className="muted">No login activity logged yet.</p>
            ) : (
              loginLogs.slice(0, 15).map((lg) => (
                <div key={lg.id} className="list-item flex-between" style={{ padding: '8px 12px' }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                      {lg.fullName} {lg.rollId ? `(${lg.rollId})` : ''}
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {lg.email} • Method: {lg.loginMethod}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="badge badge-info">{lg.role}</span>
                    <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                      {formatTime(lg.loggedInAt)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          {loadingRecord ? (
            <p className="muted">Loading student 360° record...</p>
          ) : !profile ? (
            <p className="muted">Select a student on the left to inspect and manage their full record.</p>
          ) : (
            <div>
              <div className="flex-between" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <UserAvatar user={profile} size={48} />
                  <div>
                    <h2>{profile.fullName}</h2>
                    <div className="muted">
                      {profile.rollId || 'No Roll ID'} • {profile.email}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className={`badge ${record.overallAttendancePct >= 75 ? 'badge-ok' : 'badge-high'}`}>
                    Attendance: {record.overallAttendancePct}%
                  </span>
                  <span className="badge badge-info">CGPA: {profile.cgpa}</span>
                </div>
              </div>

              <div className="grid-4" style={{ marginBottom: 14 }}>
                <div className="list-item" style={{ marginTop: 0 }}>
                  <div className="muted">Library Loans</div>
                  <strong>{record.libraryLoans?.filter((l) => l.status === 'Issued').length || 0} Active</strong>
                </div>
                <div className="list-item" style={{ marginTop: 0 }}>
                  <div className="muted">Canteen Wallet</div>
                  <strong>₹{record.canteenBalance ?? 0}</strong>
                </div>
                <div className="list-item" style={{ marginTop: 0 }}>
                  <div className="muted">Lab Bookings</div>
                  <strong>{record.labBookings?.length || 0} Total</strong>
                </div>
                <div className="list-item" style={{ marginTop: 0 }}>
                  <div className="muted">Open Tickets</div>
                  <strong>{record.issues?.filter((t) => t.status !== 'Resolved').length || 0} Open</strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${detailTab === 'profile' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setDetailTab('profile')}
                >
                  Academic Profile
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${detailTab === 'attendance' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setDetailTab('attendance')}
                >
                  Subject Attendance ({record.courses?.length || 0})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${detailTab === 'services' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setDetailTab('services')}
                >
                  Library, Canteen &amp; Tickets
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${detailTab === 'logins' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setDetailTab('logins')}
                >
                  Login History ({record.loginHistory?.length || 0})
                </button>
              </div>

              {detailTab === 'profile' && editProfile && (
                <form onSubmit={handleSaveStudentProfile}>
                  <div className="grid-2">
                    <div className="form-group">
                      <label>Full Name</label>
                      <input
                        type="text"
                        value={editProfile.fullName}
                        onChange={(e) => setEditProfile({ ...editProfile, fullName: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Roll ID</label>
                      <input
                        type="text"
                        value={editProfile.rollId}
                        onChange={(e) => setEditProfile({ ...editProfile, rollId: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Department</label>
                      <input
                        type="text"
                        value={editProfile.department}
                        onChange={(e) => setEditProfile({ ...editProfile, department: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Semester</label>
                      <input
                        type="text"
                        value={editProfile.semester}
                        onChange={(e) => setEditProfile({ ...editProfile, semester: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Batch Section</label>
                      <input
                        type="text"
                        value={editProfile.batchSection}
                        onChange={(e) => setEditProfile({ ...editProfile, batchSection: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>CGPA</label>
                      <input
                        type="text"
                        value={editProfile.cgpa}
                        onChange={(e) => setEditProfile({ ...editProfile, cgpa: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Student Phone</label>
                      <input
                        type="text"
                        value={editProfile.phone}
                        onChange={(e) => setEditProfile({ ...editProfile, phone: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Hostel / Room</label>
                      <input
                        type="text"
                        value={editProfile.hostelRoom}
                        onChange={(e) => setEditProfile({ ...editProfile, hostelRoom: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Guardian Name</label>
                      <input
                        type="text"
                        value={editProfile.guardianName}
                        onChange={(e) => setEditProfile({ ...editProfile, guardianName: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label>Guardian Phone &amp; Blood Group</label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="text"
                          value={editProfile.guardianPhone}
                          onChange={(e) => setEditProfile({ ...editProfile, guardianPhone: e.target.value })}
                          placeholder="Guardian Phone"
                        />
                        <input
                          type="text"
                          value={editProfile.bloodGroup}
                          onChange={(e) => setEditProfile({ ...editProfile, bloodGroup: e.target.value })}
                          placeholder="O+"
                          style={{ maxWidth: 80 }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Address</label>
                    <input
                      type="text"
                      value={editProfile.address}
                      onChange={(e) => setEditProfile({ ...editProfile, address: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Faculty Advisor Remarks</label>
                    <textarea
                      rows="2"
                      value={editProfile.facultyRemarks}
                      onChange={(e) => setEditProfile({ ...editProfile, facultyRemarks: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save Student Record Changes
                  </button>
                </form>
              )}

              {detailTab === 'attendance' && (
                <div>
                  <div className="flex-between" style={{ marginBottom: 8 }}>
                    <h3>Subject-Wise Attendance</h3>
                    {onOpenAttendance && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onOpenAttendance(profile.userId)}
                      >
                        Open Full Attendance View →
                      </button>
                    )}
                  </div>
                  {(record.courses || []).map((c) => (
                    <div key={c.id} className="list-item">
                      <div className="flex-between">
                        <div>
                          <strong>{c.courseCode} — {c.courseName}</strong>
                          <div className="muted">
                            {c.attended}/{c.total} classes • Faculty: {c.faculty}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className={`badge ${c.percentage >= 75 ? 'badge-ok' : 'badge-high'}`}>
                            {c.percentage}%
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleQuickMarkAttendance(c.id, 'Present')}
                          >
                            + Present
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleQuickMarkAttendance(c.id, 'Absent')}
                          >
                            + Absent
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  <h3 style={{ marginTop: 14 }}>Recent Attendance Scans ({record.attendanceLogs?.length || 0})</h3>
                  {(record.attendanceLogs || []).slice(0, 8).map((l) => (
                    <div key={l.id} className="list-item flex-between">
                      <span>{l.course_code} • {l.method}</span>
                      <span className={`badge ${l.status === 'Present' ? 'badge-ok' : 'badge-high'}`}>
                        {l.status} • {formatTime(l.marked_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {detailTab === 'services' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <h3>Library Loans ({record.libraryLoans?.length || 0})</h3>
                    {(record.libraryLoans || []).length === 0 ? (
                      <p className="muted">No book loans recorded.</p>
                    ) : (
                      record.libraryLoans.map((ln) => (
                        <div key={ln.id} className="list-item flex-between">
                          <span>{ln.title} ({ln.loan_code || ln.shelf})</span>
                          <span className={`badge ${ln.status === 'Issued' ? 'badge-med' : 'badge-ok'}`}>
                            {ln.status} • Due {ln.due_date}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div>
                    <h3>Canteen Orders ({record.canteenOrders?.length || 0})</h3>
                    {(record.canteenOrders || []).length === 0 ? (
                      <p className="muted">No canteen orders recorded.</p>
                    ) : (
                      record.canteenOrders.slice(0, 6).map((ord) => {
                        const orderItems = parseOrderItems(ord);
                        return (
                          <div key={ord.id} className="list-item flex-between">
                            <span>
                              {ord.token_code || ord.orderCode} • {orderItems.map((i) => `${i.name} ×${i.qty}`).join(', ') || 'Meal order'}
                            </span>
                            <strong>₹{ord.total_amount ?? ord.totalAmount ?? 0} ({ord.status})</strong>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div>
                    <h3>Lab Passes ({record.labBookings?.length || 0}) &amp; Issues ({record.issues?.length || 0})</h3>
                    {(record.labBookings || []).map((lb) => (
                      <div key={`lb-${lb.id}`} className="list-item flex-between">
                        <span>Lab: {lb.lab_name || lb.labName} ({lb.slot})</span>
                        <span className="badge badge-info">{lb.pass_code || lb.passCode}</span>
                      </div>
                    ))}
                    {(record.issues || []).map((iss) => (
                      <div key={`iss-${iss.id}`} className="list-item flex-between">
                        <span>Issue: {iss.ticket_code || iss.ticketCode} • {iss.location}</span>
                        <span className="badge badge-med">{iss.priority} • {iss.status}</span>
                      </div>
                    ))}
                    {(record.facilityRequests || []).map((fr) => (
                      <div key={`fr-${fr.id}`} className="list-item flex-between">
                        <span>Facility: {fr.req_code || fr.reqCode} • {fr.facility_type || fr.facilityType}</span>
                        <span className="badge badge-info">{fr.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {detailTab === 'logins' && (
                <div>
                  <h3>Student Login History ({record.loginHistory?.length || 0})</h3>
                  {(record.loginHistory || []).length === 0 ? (
                    <p className="muted" style={{ marginTop: 8 }}>No logins recorded yet for this student.</p>
                  ) : (
                    record.loginHistory.map((lg) => (
                      <div key={lg.id} className="list-item flex-between">
                        <div>
                          <strong>{lg.loginMethod}</strong>
                          <div className="muted">{lg.email}</div>
                        </div>
                        <span className="badge badge-ok">{formatTime(lg.loggedInAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function StudentProfilePanel({ onCampusReload }) {
  const [profile, setProfile] = useState(null);
  const [loginHistory, setLoginHistory] = useState([]);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleStudentAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl } = await resizeImageFile(file, 360, 0.85);
      setForm((prev) => ({ ...prev, avatarData: dataUrl }));
    } catch (err) {
      setErr(err.message);
    }
  };

  const loadMyProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/student/profile');
      setProfile(res.profile || null);
      setLoginHistory(res.loginHistory || []);
      if (res.profile) {
        setForm({
          fullName: res.profile.fullName || '',
          rollId: res.profile.rollId || '',
          avatarData: res.profile.avatarData || '',
          department: res.profile.department || '',
          semester: res.profile.semester || '',
          batchSection: res.profile.batchSection || '',
          phone: res.profile.phone || '',
          guardianName: res.profile.guardianName || '',
          guardianPhone: res.profile.guardianPhone || '',
          hostelRoom: res.profile.hostelRoom || '',
          bloodGroup: res.profile.bloodGroup || '',
          address: res.profile.address || '',
        });
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyProfile();
  }, [loadMyProfile]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setProfile(res.profile);
      setMsg('Your student database record and photo have been updated.');
      if (onCampusReload) onCampusReload(res.user);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="card">
        <p className="muted">Loading your student profile &amp; login database record...</p>
      </div>
    );
  }

  return (
    <div className="grid-2">
      <div className="card">
        <div className="flex-between" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <UserAvatar user={{ fullName: form?.fullName || profile?.fullName, avatarData: form?.avatarData ?? profile?.avatarData }} size={52} />
            <div>
              <h2>My Student Database Record</h2>
              <p className="muted">
                {profile?.fullName} • {profile?.rollId || 'No Roll ID'} • {profile?.email}
              </p>
            </div>
          </div>
          <span className="badge badge-ok">CGPA: {profile?.cgpa || 'N/A'}</span>
        </div>

        {err && <div className="alert-error">{err}</div>}
        {msg && <div className="alert-info">{msg}</div>}

        {profile?.facultyRemarks && (
          <div className="result-box" style={{ marginBottom: 14 }}>
            <strong>Faculty Advisor Remarks:</strong>
            <div style={{ marginTop: 4 }}>{profile.facultyRemarks}</div>
          </div>
        )}

        {form && (
          <form onSubmit={handleSave}>
            <div className="avatar-upload-row">
              <div style={{ flex: 1 }}>
                <label htmlFor="stuPhotoInput">Upload / Change Profile Photo</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input id="stuPhotoInput" type="file" accept="image/*" onChange={handleStudentAvatarUpload} style={{ maxWidth: 250 }} />
                  {form.avatarData && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setForm({ ...form, avatarData: '' })}>
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Roll ID</label>
                <input
                  type="text"
                  value={form.rollId}
                  onChange={(e) => setForm({ ...form, rollId: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Department</label>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Semester</label>
                <input
                  type="text"
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Batch Section</label>
                <input
                  type="text"
                  value={form.batchSection}
                  onChange={(e) => setForm({ ...form, batchSection: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Hostel / Room</label>
                <input
                  type="text"
                  value={form.hostelRoom}
                  onChange={(e) => setForm({ ...form, hostelRoom: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Phone Number</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Blood Group</label>
                <input
                  type="text"
                  value={form.bloodGroup}
                  onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Guardian Name</label>
                <input
                  type="text"
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Guardian Phone</label>
                <input
                  type="text"
                  value={form.guardianPhone}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                />
              </div>
            </div>
            <div className="form-group">
              <label>Home / Permanent Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Update My Student Information'}
            </button>
          </form>
        )}
      </div>

      <div className="card">
        <h2>My Login Audit History ({loginHistory.length})</h2>
        <p className="muted" style={{ marginBottom: 10 }}>
          Every verified sign-in to your student account is recorded in the campus SQLite database.
        </p>
        {loginHistory.length === 0 ? (
          <p className="muted">No login events recorded yet.</p>
        ) : (
          loginHistory.map((lg) => (
            <div key={lg.id} className="list-item flex-between">
              <div>
                <strong>{lg.loginMethod}</strong>
                <div className="muted">{lg.email}</div>
              </div>
              <span className="badge badge-ok">{formatTime(lg.loggedInAt)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
