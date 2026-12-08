import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { resizeImageFile } from '../utils/imageHelper';

export function UserAvatar({ user, size = 36 }) {
  const src = user?.avatarData;
  const initials = String(user?.fullName || 'SC')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (src) {
    return (
      <img
        src={src}
        alt={user?.fullName || 'User avatar'}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: '2px solid var(--primary)',
          flexShrink: 0,
        }}
      />
    );
  }
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'var(--primary-soft)',
        color: 'var(--primary)',
        fontWeight: 700,
        fontSize: Math.max(12, Math.round(size * 0.36)),
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid var(--border)',
        flexShrink: 0,
      }}
    >
      {initials || 'SC'}
    </span>
  );
}

export default function ProfileModal({ open, user, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!open || !user) return;
    setErr('');
    setMsg('');
    setLoading(true);
    apiRequest('/api/student/profile')
      .then((res) => {
        const p = res.profile || {};
        setForm({
          fullName: p.fullName || user.fullName || '',
          rollId: p.rollId || user.rollId || '',
          avatarData: p.avatarData ?? user.avatarData ?? '',
          department: p.department || '',
          semester: p.semester || '',
          batchSection: p.batchSection || '',
          phone: p.phone || '',
          guardianName: p.guardianName || '',
          guardianPhone: p.guardianPhone || '',
          hostelRoom: p.hostelRoom || '',
          bloodGroup: p.bloodGroup || '',
          address: p.address || '',
        });
      })
      .catch((e) => {
        setErr(e.message);
      })
      .finally(() => setLoading(false));
  }, [open, user]);

  if (!open) return null;

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    try {
      const { dataUrl } = await resizeImageFile(file, 360, 0.85);
      setForm((prev) => ({ ...prev, avatarData: dataUrl }));
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleSubmit = async (e) => {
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
      setMsg('Profile & photo updated successfully!');
      if (onSaved) onSaved(res.user, res.profile);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="profile-modal-card">
        <div className="flex-between" style={{ marginBottom: 14 }}>
          <div>
            <h2>Edit My Profile &amp; Photo</h2>
            <p className="muted">{user?.email} • {user?.role}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        {err && <div className="alert-error">{err}</div>}
        {msg && <div className="alert-info">{msg}</div>}

        {loading || !form ? (
          <p className="muted">Loading profile...</p>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="avatar-upload-row">
              <UserAvatar user={{ fullName: form.fullName, avatarData: form.avatarData }} size={72} />
              <div style={{ flex: 1 }}>
                <label htmlFor="modalAvatarUpload" style={{ marginBottom: 4 }}>Upload Profile Photo</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    id="modalAvatarUpload"
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ maxWidth: 260 }}
                  />
                  {form.avatarData && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setForm({ ...form, avatarData: '' })}
                    >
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
                <label>Roll / Staff ID</label>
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
                <label>{user?.role === 'Student' ? 'Semester' : 'Designation'}</label>
                <input
                  type="text"
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value })}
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
                <label>{user?.role === 'Student' ? 'Hostel / Room' : 'Office / Cabin'}</label>
                <input
                  type="text"
                  value={form.hostelRoom}
                  onChange={(e) => setForm({ ...form, hostelRoom: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Guardian / Emergency Contact</label>
                <input
                  type="text"
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Blood Group</label>
                <input
                  type="text"
                  value={form.bloodGroup}
                  onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                  placeholder="e.g., O+"
                />
              </div>
            </div>
            <div className="form-group">
              <label>Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile & Photo'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
