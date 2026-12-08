import React, { useState } from 'react';
import { apiRequest, setAuthToken } from '../api';
import ThemeSwitch from './ThemeSwitch';

export default function AuthGate({ onAuthenticated, theme = 'light', onToggleTheme }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'verify'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [rollId, setRollId] = useState('');
  const [role, setRole] = useState('Student');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [semester, setSemester] = useState('4th Semester');
  const [phone, setPhone] = useState('');
  const [hostelRoom, setHostelRoom] = useState('');

  const [identifier, setIdentifier] = useState('');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [previewCode, setPreviewCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      if (res.sessionToken) setAuthToken(res.sessionToken);
      onAuthenticated(res.user);
    } catch (err) {
      if (err?.data?.requiresVerification) {
        setVerifyEmail(err.data.email || identifier);
        setPreviewCode(err.data.verificationPreviewCode || '');
        setVerifyCode('');
        setMode('verify');
        setInfo('Account requires 6-digit verification before entering.');
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          rollId,
          role,
          password,
          department: role === 'Student' ? department : 'Faculty / Administration',
          semester: role === 'Student' ? semester : 'Staff',
          phone,
          hostelRoom,
        }),
      });
      setVerifyEmail(res.email);
      setPreviewCode(res.verificationPreviewCode || '');
      setVerifyCode('');
      setMode('verify');
      setInfo('Account created! Enter the 6-digit verification code below.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/verify', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail, code: verifyCode }),
      });
      if (res.sessionToken) setAuthToken(res.sessionToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/resend-code', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail }),
      });
      setPreviewCode(res.verificationPreviewCode || '');
      setInfo('Fresh 6-digit code issued.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickDemoLogin = async (demoRole) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role: demoRole }),
      });
      if (res.sessionToken) setAuthToken(res.sessionToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="login-wrapper">
      <div className="auth-split-grid">
        <div className="auth-campus-card">
          <video
            src="/videos/campus-tour.webm"
            poster="/images/campus-hero.jpg"
            autoPlay
            muted
            loop
            playsInline
            controls
            aria-label="Smart Campus Virtual Tour Video"
            className="auth-campus-photo"
          />
          <div className="auth-campus-body">
            <div>
              <div className="brand-badge">Verified Campus Portal</div>
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>One Hub for Your Entire Campus</h2>
              <p className="muted" style={{ marginBottom: 12 }}>
                Access verified smart attendance, central library books &amp; seats, canteen wallet, lab bookings, circular AI, and campus issue triage.
              </p>
              <ul className="auth-campus-highlights">
                <li>✓ Smart Attendance &amp; 75% Rule Calculator</li>
                <li>✓ Digital Central Library Catalog &amp; Seat Passes</li>
                <li>✓ Campus Canteen Wallet &amp; Token Ordering</li>
                <li>✓ Circular AI, Lab Co-Pilot, CivicLens &amp; Lost &amp; Found</li>
              </ul>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 16 }}>
              <img src="/images/campus-quad.jpg" alt="Innovation Quad" style={{ width: '100%', height: 60, objectFit: 'cover', borderRadius: 8 }} />
              <img src="/images/campus-auditorium.jpg" alt="Auditorium" style={{ width: '100%', height: 60, objectFit: 'cover', borderRadius: 8 }} />
              <img src="/images/campus-hostel.jpg" alt="Hostel Courtyard" style={{ width: '100%', height: 60, objectFit: 'cover', borderRadius: 8 }} />
              <img src="/images/campus-library.jpg" alt="Library" style={{ width: '100%', height: 60, objectFit: 'cover', borderRadius: 8 }} />
              <img src="/images/campus-lab.jpg" alt="Labs" style={{ width: '100%', height: 60, objectFit: 'cover', borderRadius: 8 }} />
              <img src="/images/campus-canteen.jpg" alt="Canteen" style={{ width: '100%', height: 60, objectFit: 'cover', borderRadius: 8 }} />
            </div>
          </div>
        </div>

        <div className="login-card">
          <div className="flex-between" style={{ marginBottom: 14 }}>
            <div className="brand-badge" style={{ marginBottom: 0 }}>Smart Campus AI Hub</div>
            <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
          </div>
          <h1>Welcome to Smart Campus</h1>
          <p>Sign in or verify your college account to unlock your campus workspace.</p>

        {mode !== 'verify' && (
          <div className="auth-tabs">
            <button
              type="button"
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => { setMode('register'); setError(''); setInfo(''); }}
            >
              Create Account
            </button>
          </div>
        )}

        {error && <div className="alert-error">{error}</div>}
        {info && <div className="alert-info">{info}</div>}

        {mode === 'login' && (
          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label htmlFor="loginId">College Email or Roll ID</label>
              <input
                id="loginId"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g., 24CS108@college.edu or 24CS108"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="loginPass">Password</label>
              <input
                id="loginPass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Signing In...' : 'Sign In to Campus Hub'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister}>
            <div className="form-group">
              <label htmlFor="regName">Full Name</label>
              <input
                id="regName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Shivendra Kushwaha"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="regEmail">College Email</label>
              <input
                id="regEmail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g., student@college.edu"
                required
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label htmlFor="regRoll">Roll / Staff ID</label>
                <input
                  id="regRoll"
                  type="text"
                  value={rollId}
                  onChange={(e) => setRollId(e.target.value)}
                  placeholder="24CS109"
                />
              </div>
              <div className="form-group">
                <label htmlFor="regRole">Role</label>
                <select id="regRole" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="Student">Student</option>
                  <option value="Faculty">Faculty</option>
                  <option value="Campus Admin">Campus Admin</option>
                </select>
              </div>
            </div>
            {role === 'Student' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="form-group">
                  <label htmlFor="regDept">Department</label>
                  <input
                    id="regDept"
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g., CSE"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="regSem">Semester</label>
                  <input
                    id="regSem"
                    type="text"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="e.g., 4th Semester"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="regPhone">Phone Number</label>
                  <input
                    id="regPhone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="regHostel">Hostel / Room</label>
                  <input
                    id="regHostel"
                    type="text"
                    value={hostelRoom}
                    onChange={(e) => setHostelRoom(e.target.value)}
                    placeholder="e.g., Block A - 214"
                  />
                </div>
              </div>
            )}
            <div className="form-group">
              <label htmlFor="regPass">Password (min 6 chars)</label>
              <input
                id="regPass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Creating Account...' : 'Register & Get Code'}
            </button>
          </form>
        )}

        {mode === 'verify' && (
          <form onSubmit={handleVerify}>
            <p className="muted" style={{ marginBottom: 10 }}>
              Verify email: <strong>{verifyEmail}</strong>
            </p>
            {previewCode && (
              <div className="otp-box">
                <div className="muted">Verification Code Delivery</div>
                <div className="otp-code">{previewCode}</div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setVerifyCode(previewCode)}
                >
                  Autofill Code
                </button>
              </div>
            )}
            <div className="form-group">
              <label htmlFor="otpInput">6-Digit Code</label>
              <input
                id="otpInput"
                type="text"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                style={{ textAlign: 'center', fontWeight: 700, letterSpacing: '0.2em' }}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading || verifyCode.length !== 6}>
              {loading ? 'Verifying...' : 'Verify & Enter Smart Campus'}
            </button>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleResend}>
                Resend Code
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMode('login')}>
                Back to Sign In
              </button>
            </div>
          </form>
        )}

        <div className="demo-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => quickDemoLogin('Student')}
          >
            Demo Student
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => quickDemoLogin('Faculty')}
          >
            Demo Faculty
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => quickDemoLogin('Campus Admin')}
          >
            Demo Admin
          </button>
        </div>
        </div>
      </div>
    </section>
  );
}
