import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../theme';

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="icon-toggle-btn theme-toggle-btn"
      title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
      aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
    >
      <span className={`theme-icon-wrap ${isDark ? 'dark' : 'light'}`}>
        {isDark ? <Sun size={18} color="#fbbf24" /> : <Moon size={18} color="#ea580c" />}
      </span>
    </button>
  );
}
