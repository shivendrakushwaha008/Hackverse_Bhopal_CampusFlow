import React, { useRef, useState } from 'react';
import { apiRequest } from '../api';
import CampusMediaShowcase from './CampusMediaShowcase';
import { resizeImageFile } from '../utils/imageHelper';

export function OverviewPanel({ overview, onSwitchTab }) {
  const stats = overview?.stats || {};
  const feed = overview?.feed || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <CampusMediaShowcase onSwitchTab={onSwitchTab} />

      <div className="grid-4">
        <div className="card" onClick={() => onSwitchTab('pulse')} style={{ cursor: 'pointer' }}>
          <span className="muted">Pinned Circulars</span>
          <div className="stat-num">{stats.pinnedNotices ?? 0}</div>
          <span className="badge badge-info">Campus Pulse →</span>
        </div>
        <div className="card" onClick={() => onSwitchTab('civiclens')} style={{ cursor: 'pointer' }}>
          <span className="muted">Open Campus Issues</span>
          <div className="stat-num">{stats.openTickets ?? 0}</div>
          <span className="badge badge-high">CivicLens →</span>
        </div>
        <div className="card" onClick={() => onSwitchTab('attendance')} style={{ cursor: 'pointer' }}>
          <span className="muted">Overall Attendance</span>
          <div className="stat-num">{stats.attendancePct ?? 100}%</div>
          <span className={`badge ${(stats.attendancePct ?? 100) >= 75 ? 'badge-ok' : 'badge-high'}`}>
            Smart Attendance →
          </span>
        </div>
        <div className="card" onClick={() => onSwitchTab('canteen')} style={{ cursor: 'pointer' }}>
          <span className="muted">Canteen Wallet</span>
          <div className="stat-num">₹{stats.canteenBalance ?? 0}</div>
          <span className="badge badge-med">Canteen &amp; Wallet →</span>
        </div>
      </div>

      <div className="grid-4" style={{ marginTop: -6 }}>
        <div className="card" onClick={() => onSwitchTab('lab')} style={{ cursor: 'pointer' }}>
          <span className="muted">Active Lab Passes</span>
          <div className="stat-num">{stats.activeLabs ?? 0}</div>
          <span className="badge badge-ok">Lab Co-Pilot →</span>
        </div>
        <div className="card" onClick={() => onSwitchTab('library')} style={{ cursor: 'pointer' }}>
          <span className="muted">Issued Library Books</span>
          <div className="stat-num">{stats.issuedBooks ?? 0}</div>
          <span className="badge badge-info">Smart Library →</span>
        </div>
        <div className="card" onClick={() => onSwitchTab('lostfound')} style={{ cursor: 'pointer' }}>
          <span className="muted">Active Lost &amp; Found</span>
          <div className="stat-num">{stats.activeLost ?? 0}</div>
          <span className="badge badge-med">Matchmaker →</span>
        </div>
        <div className="card" onClick={() => onSwitchTab('facilities')} style={{ cursor: 'pointer' }}>
          <span className="muted">Hostel, Shuttle &amp; Sports</span>
          <div className="stat-num">Live</div>
          <span className="badge badge-info">Campus Facilities →</span>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Live Interconnected Campus Feed</h2>
          <p className="muted">Updates automatically from every section and database action.</p>
          {feed.length === 0 ? (
            <p className="muted" style={{ marginTop: 10 }}>No recent activity yet.</p>
          ) : (
            feed.map((item) => (
              <div key={item.id} className="list-item">
                <div className="flex-between">
                  <span className="badge badge-info">{item.section}</span>
                  <span className="muted">{new Date(item.created_at).toLocaleTimeString()}</span>
                </div>
                <div style={{ fontSize: 13.5, marginTop: 6 }}>
                  <strong>{item.actor_name}:</strong> {item.message}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2>Quick Launch Campus Services</h2>
          <p className="muted" style={{ marginBottom: 12 }}>Jump directly into any connected tool:</p>
          <div style={{ display: 'grid', gap: 9 }}>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('pulse')}>
              1. Decode Messy Exam / Scholarship Circulars
            </button>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('civiclens')}>
              2. Report Hostel / Lab Fault (Photo or Text)
            </button>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('lab')}>
              3. Find Open Lab Slot &amp; Hardware Equipment
            </button>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('lostfound')}>
              4. Match Lost or Found Campus Items
            </button>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('attendance')}>
              5. Smart Attendance Check-In &amp; 75% Calculator
            </button>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('library')}>
              6. Smart Library Book Search, Issue &amp; Seat Pass
            </button>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('canteen')}>
              7. Canteen Wallet Top-Up &amp; Food Pre-Order
            </button>
            <button className="btn btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => onSwitchTab('facilities')}>
              8. Shuttle Schedule, Hostel, Sports &amp; Medical Desk
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CampusPulsePanel({ notices, onReload }) {
  const [noticeText, setNoticeText] = useState('');
  const [noticeQuery, setNoticeQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [latest, setLatest] = useState(null);

  const loadSample = () => {
    setNoticeText(
      'CIRCULAR REF/ACAD/2026-14: All 3rd year B.Tech students applying for Merit-Cum-Means Scholarship must submit verified marksheets and bank mandate by Dec 18 at 4:00 PM at Academic Block B. Students below 75% attendance on Dec 20 must attend remedial classes before End-Semester exams.'
    );
    setNoticeQuery('What is the scholarship deadline and who needs remedial classes?');
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/notices/analyze', {
        method: 'POST',
        body: JSON.stringify({ noticeText, question: noticeQuery, pin: true }),
      });
      setLatest(res.notice);
      onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePin = async (id) => {
    setError('');
    try {
      await apiRequest(`/api/notices/${id}/pin`, { method: 'PATCH' });
      onReload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div className="flex-between" style={{ marginBottom: 8 }}>
          <h2>Campus Pulse — Notice &amp; Circular AI</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadSample}>
            Load Sample Circular
          </button>
        </div>
        <p className="muted" style={{ marginBottom: 12 }}>
          Paste any confusing college notice and ask a question in plain language.
        </p>
        {error && <div className="alert-error">{error}</div>}
        <form onSubmit={handleAnalyze}>
          <div className="form-group">
            <label>College Circular / Rule Text</label>
            <textarea
              rows="5"
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="Paste circular text here..."
              required
            />
          </div>
          <div className="form-group">
            <label>Your Question (Natural Language)</label>
            <input
              type="text"
              value={noticeQuery}
              onChange={(e) => setNoticeQuery(e.target.value)}
              placeholder="e.g., What is the last date and attendance rule?"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Analyzing Circular...' : 'Decode & Pin to Overview'}
          </button>
        </form>

        {latest && (
          <div className="result-box">
            <strong>{latest.title}</strong>
            <p style={{ margin: '6px 0' }}>{latest.answer || latest.summary}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(latest.deadlines || []).map((d, i) => (
                <span key={i} className="badge badge-info">{d}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Saved &amp; Pinned Campus Circulars</h2>
        <p className="muted">Stored in database and synced to Overview Hub.</p>
        {notices.map((n) => (
          <div key={n.id} className="list-item">
            <div className="flex-between">
              <strong>{n.title}</strong>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleTogglePin(n.id)}>
                {n.pinned ? '📌 Pinned' : 'Pin'}
              </button>
            </div>
            <p style={{ fontSize: 13, margin: '6px 0' }}>{n.summary}</p>
            {n.answer && <p className="muted"><strong>Q&amp;A:</strong> {n.answer}</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {(n.deadlines || []).map((d, idx) => (
                <span key={idx} className="badge badge-info">{d}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CivicLensPanel({ issues, userRole, onReload }) {
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [imageData, setImageData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resultMsg, setResultMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const { dataUrl, base64, mimeType } = await resizeImageFile(file, 720, 0.8);
      setImageData({ preview: dataUrl, base64, mimeType });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResultMsg('');
    try {
      const res = await apiRequest('/api/issues', {
        method: 'POST',
        body: JSON.stringify({
          location,
          description,
          imageBase64: imageData?.base64 || '',
          mimeType: imageData?.mimeType || '',
        }),
      });
      setResultMsg(`Ticket ${res.issue.ticketCode} created! ${res.actionNote}`);
      setLocation('');
      setDescription('');
      setImageData(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await apiRequest(`/api/issues/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onReload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2>CivicLens — Report Campus Issue</h2>
        <p className="muted" style={{ marginBottom: 12 }}>
          Auto-classifies category, priority, and assigns the right campus maintenance team.
        </p>
        {error && <div className="alert-error">{error}</div>}
        {resultMsg && <div className="alert-info">{resultMsg}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Location / Block / Room</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Hostel Block A — Room 212"
              required
            />
          </div>
          <div className="form-group">
            <label>Issue Description</label>
            <textarea
              rows="4"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Ceiling fan sparking or corridor Wi-Fi router down..."
              required
            />
          </div>
          <div className="form-group">
            <label>Optional Fault Photo</label>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFile} />
            {imageData?.preview && (
              <img src={imageData.preview} alt="Issue preview" className="preview-img" />
            )}
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Triaging Ticket...' : 'Submit & Auto-Route Ticket'}
          </button>
        </form>
      </div>

      <div className="card">
        <h2>Campus Issue Tickets ({issues.length})</h2>
        <p className="muted">
          {userRole === 'Campus Admin' || userRole === 'Faculty'
            ? 'Faculty / Admin mode active: you can update ticket progress and resolve issues.'
            : 'Live status from Campus Maintenance & IT teams.'}
        </p>
        {issues.map((t) => (
          <div key={t.id} className="list-item">
            <div className="flex-between">
              <strong>{t.ticketCode} • {t.location}</strong>
              <span
                className={`badge ${
                  t.priority === 'High' ? 'badge-high' : t.priority === 'Medium' ? 'badge-med' : 'badge-low'
                }`}
              >
                {t.priority} • {t.status}
              </span>
            </div>
            <p style={{ fontSize: 13.5, margin: '6px 0' }}>{t.description}</p>
            {t.photoData && <img src={t.photoData} alt={`Issue ${t.ticketCode}`} className="item-photo-thumb" />}
            <div className="flex-between">
              <span className="muted">{t.category} → {t.department}</span>
              {(userRole === 'Campus Admin' || userRole === 'Faculty') && t.status !== 'Resolved' && (
                <div style={{ display: 'flex', gap: 6 }}>
                  {t.status === 'Open' && (
                    <button className="btn btn-secondary btn-sm" onClick={() => handleStatusChange(t.id, 'In Progress')}>
                      Mark In Progress
                    </button>
                  )}
                  <button className="btn btn-secondary btn-sm" onClick={() => handleStatusChange(t.id, 'Resolved')}>
                    Resolve
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LabCopilotPanel({ labsData, onReload }) {
  const labs = labsData?.labs || [];
  const bookings = labsData?.bookings || [];

  const [taskText, setTaskText] = useState('');
  const [rec, setRec] = useState(null);
  const [selectedLabId, setSelectedLabId] = useState(labs[0]?.id || 'lab-ai');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [purpose, setPurpose] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const activeLab = labs.find((l) => l.id === selectedLabId) || labs[0];

  const handleRecommend = async () => {
    setError('');
    try {
      const res = await apiRequest('/api/labs/recommend', {
        method: 'POST',
        body: JSON.stringify({ taskText }),
      });
      setRec(res.recommendation);
      if (res.recommendation?.recommendedLabId) {
        setSelectedLabId(res.recommendation.recommendedLabId);
        const matchedLab = labs.find((l) => l.id === res.recommendation.recommendedLabId);
        if (matchedLab?.openSlots?.[0]) setSelectedSlot(matchedLab.openSlots[0]);
      }
      if (!purpose) setPurpose(taskText);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleBook = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const slotToUse = selectedSlot || activeLab?.openSlots?.[0] || '10:00 AM - 12:00 PM';
    try {
      const res = await apiRequest('/api/labs/book', {
        method: 'POST',
        body: JSON.stringify({ labId: activeLab.id, slot: slotToUse, purpose }),
      });
      setInfo(`Lab Pass ${res.booking.passCode} confirmed for ${res.booking.labName}!`);
      setPurpose('');
      onReload();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCancel = async (id) => {
    setError('');
    try {
      await apiRequest(`/api/labs/bookings/${id}/cancel`, { method: 'PATCH' });
      onReload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2>Lab &amp; Resource Co-Pilot</h2>
        <p className="muted" style={{ marginBottom: 12 }}>
          Find matching lab equipment or reserve an open practical slot.
        </p>
        {error && <div className="alert-error">{error}</div>}
        {info && <div className="alert-info">{info}</div>}

        <div className="form-group">
          <label>Describe Your Experiment / Project Need</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={taskText}
              onChange={(e) => setTaskText(e.target.value)}
              placeholder="e.g., Need GPU for image model or ESP32 IoT kit..."
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleRecommend}>
              Match Lab
            </button>
          </div>
        </div>

        {rec && (
          <div className="result-box" style={{ marginBottom: 14 }}>
            <strong>Recommended:</strong> {rec.reason}
          </div>
        )}

        <form onSubmit={handleBook}>
          <div className="form-group">
            <label>Select Campus Lab</label>
            <select
              value={activeLab?.id || ''}
              onChange={(e) => {
                setSelectedLabId(e.target.value);
                const next = labs.find((l) => l.id === e.target.value);
                setSelectedSlot(next?.openSlots?.[0] || '');
              }}
            >
              {labs.map((l) => (
                <option key={l.id} value={l.id}>{l.name} ({l.building})</option>
              ))}
            </select>
          </div>
          {activeLab && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {activeLab.equipment.map((eq, i) => (
                <span key={i} className="badge badge-info">{eq}</span>
              ))}
            </div>
          )}
          <div className="form-group">
            <label>Open Time Slot</label>
            <select
              value={selectedSlot || activeLab?.openSlots?.[0] || ''}
              onChange={(e) => setSelectedSlot(e.target.value)}
            >
              {(activeLab?.openSlots || []).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Experiment / Purpose</label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g., Capstone ML Training"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary">Book Lab Pass</button>
        </form>
      </div>

      <div className="card">
        <h2>My Lab Passes ({bookings.length})</h2>
        <p className="muted">Active bookings sync directly to Overview Hub.</p>
        {bookings.map((b) => (
          <div key={b.id} className="list-item">
            <div className="flex-between">
              <strong>{b.passCode} • {b.labName}</strong>
              <span className={`badge ${b.status === 'Active' ? 'badge-ok' : 'badge-high'}`}>
                {b.status}
              </span>
            </div>
            <p className="muted" style={{ margin: '4px 0' }}>{b.building} • {b.slot}</p>
            <div className="flex-between">
              <span style={{ fontSize: 13 }}>{b.purpose}</span>
              {b.status === 'Active' && (
                <button className="btn btn-secondary btn-sm" onClick={() => handleCancel(b.id)}>
                  Cancel Pass
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LostFoundPanel({ items, userRole, onReload }) {
  const [itemType, setItemType] = useState('lost');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [matches, setMatches] = useState([]);
  const [matchChecked, setMatchChecked] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const lfFileInputRef = useRef(null);

  const handlePhotoFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const { dataUrl } = await resizeImageFile(file, 640, 0.8);
      setPhotoData(dataUrl);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      await apiRequest('/api/lostfound', {
        method: 'POST',
        body: JSON.stringify({ itemType, title, location, description, photoData }),
      });
      setTitle('');
      setLocation('');
      setDescription('');
      setPhotoData('');
      if (lfFileInputRef.current) lfFileInputRef.current.value = '';
      setInfo('Lost & Found report posted.');
      onReload();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleMatch = async () => {
    setError('');
    try {
      const res = await apiRequest('/api/lostfound/match', { method: 'POST', body: '{}' });
      setMatches(res.matches || []);
      setMatchChecked(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResolve = async (id) => {
    setError('');
    try {
      await apiRequest(`/api/lostfound/${id}/resolve`, { method: 'PATCH' });
      onReload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2>Lost &amp; Found Matchmaker</h2>
        <p className="muted" style={{ marginBottom: 12 }}>
          Report a lost or found item and run automatic keyword/location matching.
        </p>
        {error && <div className="alert-error">{error}</div>}
        {info && <div className="alert-info">{info}</div>}
        <form onSubmit={handleCreate}>
          <div className="form-group">
            <label>Report Type</label>
            <select value={itemType} onChange={(e) => setItemType(e.target.value)}>
              <option value="lost">I Lost an Item</option>
              <option value="found">I Found an Item</option>
            </select>
          </div>
          <div className="form-group">
            <label>Item Name</label>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Blue HP Laptop Charger" required />
          </div>
          <div className="form-group">
            <label>Location</label>
            <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g., Central Library 2nd Floor" required />
          </div>
          <div className="form-group">
            <label>Identifying Details</label>
            <textarea rows="3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Color, sticker, brand, or marks..." />
          </div>
          <div className="form-group">
            <label>Attach Item Photo (Optional)</label>
            <input ref={lfFileInputRef} type="file" accept="image/*" onChange={handlePhotoFile} />
            {photoData && <img src={photoData} alt="Item preview" className="preview-img" />}
          </div>
          <button type="submit" className="btn btn-primary">Post Lost &amp; Found Report</button>
        </form>
      </div>

      <div className="card">
        <div className="flex-between" style={{ marginBottom: 8 }}>
          <h2>Campus Lost &amp; Found Board</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleMatch}>
            🔍 Find Smart Matches
          </button>
        </div>

        {matchChecked && matches.length === 0 && (
          <div className="alert-info" style={{ marginBottom: 12 }}>
            No matching lost &amp; found pairs detected among active items yet.
          </div>
        )}

        {matches.length > 0 && (
          <div className="result-box" style={{ marginBottom: 12 }}>
            <strong>Potential Matches Found ({matches.length}):</strong>
            {matches.map((m, i) => (
              <div key={i} style={{ marginTop: 6, fontSize: 13 }}>
                <span className="badge badge-ok">{m.confidence}</span>{' '}
                <strong>{m.lostTitle}</strong> ({m.lostItemCode}) ↔ <strong>{m.foundTitle}</strong> ({m.foundItemCode} at {m.foundLocation})
              </div>
            ))}
          </div>
        )}

        {items.map((item) => (
          <div key={item.id} className="list-item">
            <div className="flex-between">
              <strong>{item.itemCode} • {item.title}</strong>
              <span className={`badge ${item.status === 'Resolved' ? 'badge-ok' : item.itemType === 'lost' ? 'badge-high' : 'badge-info'}`}>
                {item.itemType.toUpperCase()} • {item.status}
              </span>
            </div>
            <p className="muted" style={{ margin: '4px 0' }}>{item.location} — {item.description}</p>
            {item.photoData && <img src={item.photoData} alt={item.title} className="item-photo-thumb" style={{ marginBottom: 8 }} />}
            {item.status === 'Active' && (item.isMine || userRole === 'Campus Admin' || userRole === 'Faculty') && (
              <button className="btn btn-secondary btn-sm" onClick={() => handleResolve(item.id)}>
                Mark Claimed / Resolved
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
