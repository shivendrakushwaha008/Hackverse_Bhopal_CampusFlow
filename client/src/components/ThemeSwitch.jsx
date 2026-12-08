import React from 'react';

/** Pill switch that toggles between Light and Dark theme modes. */
export default function ThemeSwitch({ theme = 'light', onToggle }) {
  if (!onToggle) return null;
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      className="theme-switch-btn"
      data-mode={theme}
      onClick={onToggle}
      role="switch"
      aria-checked={isDark}
      aria-label="Toggle Light and Dark Mode"
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      <span>{isDark ? '🌙 Dark' : '☀️ Light'}</span>
      <span className="theme-switch-track" aria-hidden="true">
        <span className="theme-switch-thumb" />
      </span>
    </button>
  );
}
