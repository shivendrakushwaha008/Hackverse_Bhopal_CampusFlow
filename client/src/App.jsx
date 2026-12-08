import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, setAuthToken } from './api';
import AuthGate from './components/AuthGate';
import {
  CampusPulsePanel,
  CivicLensPanel,
  LabCopilotPanel,
  LostFoundPanel,
  OverviewPanel,
} from './components/CoreHubPanels';
import {
  CanteenAccountPanel,
  FacilitiesPanel,
  SmartAttendancePanel,
  SmartLibraryPanel,
} from './components/CampusServicesPanels';
import CampusChatDrawer, { CampusChatSection } from './components/CampusChatDrawer';
import { FacultyStudentRecordsPanel, StudentProfilePanel } from './components/FacultyRecordsPanel';
import ThemeSwitch from './components/ThemeSwitch';
import ProfileModal, { UserAvatar } from './components/ProfileModal';

const DEFAULT_CHAT_GREETING =
  'Hi! I am Smart Campus Universal AI Assistant. Ask me ANY question—coding, math, exam prep, general knowledge, Hindi/English—or check your live student-wise attendance, library books, canteen balance, and tickets!';

const THEME_STORAGE_KEY = 'smartcampus_theme';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

const SECTIONS = [
  {
    id: 'overview',
    group: 'Hub',
    icon: '🏛️',
    label: 'Overview Hub',
    sub: 'Live stats & campus feed',
    banner: '/images/campus-hero.jpg',
    heroTitle: 'Welcome to Smart Campus AI Hub',
    heroSub: 'Real-time overview across circulars, attendance, library, canteen, labs, and campus facilities.',
  },
  {
    id: 'pulse',
    group: 'AI & Operations',
    icon: '📢',
    label: '1. Campus Pulse',
    sub: 'Circular & notice AI',
    banner: '/images/campus-auditorium.jpg',
    heroTitle: 'Campus Pulse — Notice & Circular AI',
    heroSub: 'Decode complex academic notices, extract deadlines, and pin rules to your dashboard.',
  },
  {
    id: 'civiclens',
    group: 'AI & Operations',
    icon: '🛠️',
    label: '2. CivicLens',
    sub: 'Issue triage & tracking',
    banner: '/images/campus-hostel.jpg',
    heroTitle: 'CivicLens — Campus Issue Triage & Maintenance',
    heroSub: 'Report hostel, classroom, Wi-Fi, or electrical faults with photo evidence and auto-routing.',
  },
  {
    id: 'lab',
    group: 'AI & Operations',
    icon: '🔬',
    label: '3. Lab Co-Pilot',
    sub: 'Hardware & slot passes',
    banner: '/images/campus-lab.jpg',
    heroTitle: 'Lab & Resource Co-Pilot',
    heroSub: 'Match your project to GPU, IoT, 3D Printing, or Networking labs and reserve a pass.',
  },
  {
    id: 'lostfound',
    group: 'AI & Operations',
    icon: '🔍',
    label: '4. Lost & Found',
    sub: 'Smart item matching',
    banner: '/images/campus-quad.jpg',
    heroTitle: 'Campus Lost & Found Matchmaker',
    heroSub: 'Report missing or found belongings and match descriptions automatically across blocks.',
  },
  {
    id: 'attendance',
    group: 'Student Services',
    icon: '✅',
    label: '5. Smart Attendance',
    sub: 'QR check-in & 75% rule',
    banner: '/images/campus-classroom.jpg',
    heroTitle: 'Smart Attendance & 75% Eligibility Tracker',
    heroSub: 'Check in via classroom session code and monitor safe vs. at-risk subjects in real time.',
  },
  {
    id: 'library',
    group: 'Student Services',
    icon: '📚',
    label: '6. Smart Library',
    sub: 'Books & reading seats',
    banner: '/images/campus-library.jpg',
    heroTitle: 'Central Smart Library & Reading Hall',
    heroSub: 'Search textbooks by shelf, borrow or return books digitally, and book quiet study seats.',
  },
  {
    id: 'canteen',
    group: 'Student Services',
    icon: '🍽️',
    label: '7. Canteen & Wallet',
    sub: 'Account, menu & tokens',
    banner: '/images/campus-canteen.jpg',
    heroTitle: 'Campus Canteen Account & Pre-Order',
    heroSub: 'Manage your campus wallet balance, order fresh meals, and collect with live pickup tokens.',
  },
  {
    id: 'facilities',
    group: 'Student Services',
    icon: '🚌',
    label: '8. Campus Facilities',
    sub: 'Shuttle, hostel & sports',
    banner: '/images/campus-facilities.jpg',
    heroTitle: 'Campus Shuttle, Hostel, Sports & Medical Desk',
    heroSub: 'Track campus bus schedules and submit sports complex, hostel, medical, or admin requests.',
  },
  {
    id: 'chatbot',
    group: 'Student Services',
    icon: '🤖',
    label: '9. AI Campus Chatbot',
    sub: '24/7 smart campus helper',
    banner: '/images/campus-hero.jpg',
    heroTitle: 'Smart Campus AI Chatbot',
    heroSub: 'Ask questions about your attendance, library books, canteen account, notices & tickets.',
  },
  {
    id: 'records',
    group: 'Student Services',
    icon: '🎓',
    label: '10. Student Records',
    sub: 'Database & login audit',
    banner: '/images/campus-classroom.jpg',
    heroTitle: 'Student Information Database & Faculty Desk',
    heroSub: 'Faculty student directory, academic profiles, login audit history, and student-wise records.',
  },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [overview, setOverview] = useState(null);
  const [notices, setNotices] = useState([]);
  const [issues, setIssues] = useState([]);
  const [labsData, setLabsData] = useState({ labs: [], bookings: [] });
  const [lostFound, setLostFound] = useState([]);
  const [attendance, setAttendance] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [library, setLibrary] = useState(null);
  const [canteen, setCanteen] = useState(null);
  const [facilities, setFacilities] = useState(null);
  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', content: DEFAULT_CHAT_GREETING },
  ]);
  const [chatLoading, setChatLoading] = useState(false);
  const selectedStudentIdRef = useRef('');

  useEffect(() => {
    selectedStudentIdRef.current = selectedStudentId;
  }, [selectedStudentId]);

  const loadAllCampusData = useCallback(async (overrideStudentId = null) => {
    try {
      const targetStu = overrideStudentId !== null ? overrideStudentId : selectedStudentIdRef.current;
      const attUrl = targetStu ? `/api/attendance?studentId=${encodeURIComponent(targetStu)}` : '/api/attendance';
      const [ov, nt, iss, lb, lf, att, lib, can, fac, chatHist] = await Promise.all([
        apiRequest('/api/overview'),
        apiRequest('/api/notices'),
        apiRequest('/api/issues'),
        apiRequest('/api/labs'),
        apiRequest('/api/lostfound'),
        apiRequest(attUrl),
        apiRequest('/api/library'),
        apiRequest('/api/canteen'),
        apiRequest('/api/facilities'),
        apiRequest('/api/chat/history').catch(() => ({ messages: [] })),
      ]);
      setOverview(ov);
      setNotices(nt.notices || []);
      setIssues(iss.issues || []);
      setLabsData({ labs: lb.labs || [], bookings: lb.bookings || [] });
      setLostFound(lf.items || []);
      setAttendance(att);
      setLibrary(lib);
      setCanteen(can);
      setFacilities(fac);
      if (Array.isArray(chatHist?.messages) && chatHist.messages.length > 0) {
        setChatMessages(chatHist.messages.map((m) => ({ role: m.role, content: m.content })));
      } else {
        setChatMessages([{ role: 'assistant', content: DEFAULT_CHAT_GREETING }]);
      }
    } catch (err) {
      if (err?.status === 401) {
        setUser(null);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/api/auth/me')
      .then((res) => {
        if (!active) return;
        if (res.authenticated && res.user) {
          setUser(res.user);
          loadAllCampusData('');
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [loadAllCampusData]);

  const handleAuthenticated = (authedUser) => {
    setUser(authedUser);
    setSelectedStudentId('');
    selectedStudentIdRef.current = '';
    setActiveTab('overview');
    loadAllCampusData('');
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken('');
    setUser(null);
    setActiveTab('overview');
    setSelectedStudentId('');
    selectedStudentIdRef.current = '';
    setOverview(null);
    setNotices([]);
    setIssues([]);
    setLabsData({ labs: [], bookings: [] });
    setLostFound([]);
    setAttendance(null);
    setLibrary(null);
    setCanteen(null);
    setFacilities(null);
    setChatMessages([{ role: 'assistant', content: DEFAULT_CHAT_GREETING }]);
  };

  const handleSelectStudent = (studentId) => {
    setSelectedStudentId(studentId);
    selectedStudentIdRef.current = studentId;
    loadAllCampusData(studentId);
  };

  const handleSendChat = async (text) => {
    const clean = String(text || '').trim();
    if (!clean || chatLoading) return;
    const historySnapshot = chatMessages;
    setChatMessages((prev) => [...prev, { role: 'user', content: clean }]);
    setChatLoading(true);
    try {
      const res = await apiRequest('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ message: clean, chatHistory: historySnapshot }),
      });
      setChatMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setChatMessages((prev) => [...prev, { role: 'assistant', content: err.message }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleClearChat = async () => {
    await apiRequest('/api/chat/history', { method: 'DELETE' }).catch(() => {});
    setChatMessages([{ role: 'assistant', content: DEFAULT_CHAT_GREETING }]);
  };

  if (!authChecked) {
    return (
      <div className="login-wrapper">
        <div className="login-card" style={{ maxWidth: 420 }}>
          <div className="brand-badge">Smart Campus</div>
          <p>Loading campus session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate onAuthenticated={handleAuthenticated} theme={theme} onToggleTheme={toggleTheme} />;
  }

  const stats = overview?.stats || {};
  const badgeFor = (id) => {
    if (id === 'pulse') return stats.pinnedNotices ?? 0;
    if (id === 'civiclens') return stats.openTickets ?? 0;
    if (id === 'lab') return stats.activeLabs ?? 0;
    if (id === 'lostfound') return stats.activeLost ?? 0;
    if (id === 'attendance') return `${stats.attendancePct ?? 100}%`;
    if (id === 'library') return stats.issuedBooks ?? 0;
    if (id === 'canteen') return `₹${stats.canteenBalance ?? 0}`;
    if (id === 'facilities') return facilities?.requests?.length ?? 0;
    return null;
  };

  const activeSectionObj = SECTIONS.find((s) => s.id === activeTab) || SECTIONS[0];
  const currentIdx = SECTIONS.findIndex((s) => s.id === activeTab);
  const prevSec = currentIdx > 0 ? SECTIONS[currentIdx - 1] : null;
  const nextSec = currentIdx < SECTIONS.length - 1 ? SECTIONS[currentIdx + 1] : null;

  const groups = ['Hub', 'AI & Operations', 'Student Services'];

  const selectSection = (id) => {
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div>
      <header className="topbar">
        <div className="topbar-left">
          <span className="topbar-title">Smart Campus</span>
          <button
            type="button"
            className="role-pill"
            style={{ border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() => setProfileOpen(true)}
            title="Edit Profile & Photo"
          >
            <UserAvatar user={user} size={22} />
            <span>{user.fullName} • {user.role} ✏️</span>
          </button>
        </div>
        <div className="topbar-right">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => selectSection('canteen')}
            title="Add Money to Campus Wallet"
          >
            💳 ₹{stats.canteenBalance ?? 0} (+ Add)
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setProfileOpen(true)}
          >
            👤 Profile / Photo
          </button>
          <ThemeSwitch theme={theme} onToggle={toggleTheme} />
          <span className="badge badge-ok">Verified Session</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <div className="app-shell">
        <aside className="sidebar" aria-label="Smart Campus Feature Sidebar">
          <div className="sidebar-profile-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <UserAvatar user={user} size={44} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.fullName}
                </div>
                <div className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.email}{user.rollId ? ` • ${user.rollId}` : ''}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="badge badge-info">{user.role}</span>
              <button
                type="button"
                className="badge badge-ok"
                style={{ border: 'none', cursor: 'pointer' }}
                onClick={() => selectSection('canteen')}
              >
                Wallet ₹{stats.canteenBalance ?? 0} +
              </button>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%', marginTop: 8 }}
              onClick={() => setProfileOpen(true)}
            >
              ✏️ Edit Profile &amp; Photo
            </button>
          </div>

          {groups.map((grp) => (
            <div key={grp}>
              <div className="sidebar-group-title">{grp}</div>
              <div className="sidebar-nav">
                {SECTIONS.filter((s) => s.group === grp).map((sec) => {
                  const badge = badgeFor(sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      className={`sidebar-item ${activeTab === sec.id ? 'active' : ''}`}
                      onClick={() => selectSection(sec.id)}
                    >
                      <span className="sidebar-item-left">
                        <span className="sidebar-icon" aria-hidden="true">{sec.icon}</span>
                        <span>
                          <span className="sidebar-item-title">{sec.label}</span>
                          <span className="sidebar-item-sub">{sec.sub}</span>
                        </span>
                      </span>
                      {badge !== null && <span className="sidebar-badge">{badge}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        <main className="workspace-main">
          <section className="section-hero-banner" aria-label={activeSectionObj.heroTitle}>
            <img
              src={activeSectionObj.banner}
              alt={activeSectionObj.heroTitle}
              className="section-hero-img"
            />
            <div className="section-hero-overlay">
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.9 }}>
                  {activeSectionObj.group} • {activeSectionObj.label}
                </div>
                <h1 className="section-hero-title">{activeSectionObj.heroTitle}</h1>
                <p className="section-hero-sub">{activeSectionObj.heroSub}</p>
              </div>
              {activeTab !== 'overview' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => selectSection('overview')}
                >
                  ← Back to Overview Hub
                </button>
              )}
            </div>
          </section>

          {activeTab === 'overview' && <OverviewPanel overview={overview} onSwitchTab={selectSection} />}
          {activeTab === 'pulse' && <CampusPulsePanel notices={notices} onReload={loadAllCampusData} />}
          {activeTab === 'civiclens' && <CivicLensPanel issues={issues} userRole={user.role} onReload={loadAllCampusData} />}
          {activeTab === 'lab' && <LabCopilotPanel labsData={labsData} onReload={loadAllCampusData} />}
          {activeTab === 'lostfound' && <LostFoundPanel items={lostFound} userRole={user.role} onReload={loadAllCampusData} />}
          {activeTab === 'attendance' && (
            <SmartAttendancePanel
              attendance={attendance}
              userRole={user.role}
              selectedStudentId={selectedStudentId}
              onSelectStudent={handleSelectStudent}
              onReload={() => loadAllCampusData()}
            />
          )}
          {activeTab === 'library' && <SmartLibraryPanel library={library} onReload={loadAllCampusData} />}
          {activeTab === 'canteen' && <CanteenAccountPanel canteen={canteen} userRole={user.role} onReload={loadAllCampusData} />}
          {activeTab === 'facilities' && <FacilitiesPanel facilities={facilities} userRole={user.role} onReload={loadAllCampusData} />}
          {activeTab === 'chatbot' && (
            <CampusChatSection
              messages={chatMessages}
              loading={chatLoading}
              onSendMessage={handleSendChat}
              onClearChat={handleClearChat}
            />
          )}
          {activeTab === 'records' && (
            user.role === 'Faculty' || user.role === 'Campus Admin' ? (
              <FacultyStudentRecordsPanel
                onCampusReload={() => loadAllCampusData()}
                onOpenAttendance={(stuId) => {
                  handleSelectStudent(String(stuId));
                  selectSection('attendance');
                }}
              />
            ) : (
              <StudentProfilePanel
                onCampusReload={(updatedUser) => {
                  if (updatedUser) setUser(updatedUser);
                  loadAllCampusData();
                }}
              />
            )
          )}

          <div className="section-footer-nav">
            <div>
              {prevSec && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => selectSection(prevSec.id)}>
                  ← {prevSec.label}
                </button>
              )}
            </div>
            <div>
              {nextSec && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => selectSection(nextSec.id)}>
                  {nextSec.label} →
                </button>
              )}
            </div>
          </div>
        </main>
      </div>

      <CampusChatDrawer
        messages={chatMessages}
        loading={chatLoading}
        onSendMessage={handleSendChat}
        onClearChat={handleClearChat}
      />

      <ProfileModal
        open={profileOpen}
        user={user}
        onClose={() => setProfileOpen(false)}
        onSaved={(updatedUser) => {
          if (updatedUser) setUser(updatedUser);
          loadAllCampusData();
        }}
      />
    </div>
  );
}
