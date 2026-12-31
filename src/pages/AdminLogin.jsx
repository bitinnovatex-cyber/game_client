import React, { useState, useEffect } from 'react';
import { API_BASE, apiFetch, setToken } from '../api';
import ThemeToggle from '../components/ThemeToggle';
import { Lock, User, ArrowRight, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';

export default function AdminLogin() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [slowNotice, setSlowNotice] = useState(false);
  const [error, setError] = useState('');

  // Pre-warm free-tier backend while user types credentials
  useEffect(() => {
    fetch(`${API_BASE}/api/health`).catch(() => {});
  }, []);

  useEffect(() => {
    if (!loading) {
      setSlowNotice(false);
      return;
    }
    const timer = setTimeout(() => setSlowNotice(true), 3000);
    return () => clearTimeout(timer);
  }, [loading]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });

      if (res.token) {
        setToken(res.token);
        window.location.hash = '#/admin';
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please check credentials.');
      setLoading(false);
    }
  };

  const isPendingError = error.toLowerCase().includes('pending') || error.toLowerCase().includes('approval');

  return (
    <div className="app-container">
      <header className="navbar">
        <a href="#/" className="brand-logo">
          <span className="brand-mark">PS</span>
          <span>PS SkillSift</span>
          <span className="brand-badge">Studio Login</span>
        </a>
        <div className="navbar-actions">
          <ThemeToggle />
          <a href="#/" className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
            Join Quiz
          </a>
        </div>
      </header>

      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem 1.25rem' }}>
        {loading ? (
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '420px', width: '100%', textAlign: 'center', padding: '3rem 2rem' }}>
            <Loader2 size={48} className="spin" style={{ color: 'var(--brand-primary)', margin: '0 auto 1.25rem' }} />
            <h2 style={{ fontSize: '1.5rem', fontWeight: '900', marginBottom: '0.5rem' }}>
              Signing you in...
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', lineHeight: '1.55' }}>
              {slowNotice
                ? 'Waking up the server (free-tier cold start can take 15–30 seconds). Please hang tight...'
                : 'Verifying your credentials and loading your workspace...'}
            </p>
          </div>
        ) : (
          <div className="glass-panel spotlight-card animate-pop modal-panel" style={{ maxWidth: '430px', width: '100%' }}>
            <div className="animate-float" style={{
              width: '62px', height: '62px', borderRadius: '18px',
              background: 'var(--brand-gradient)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem',
              boxShadow: 'var(--shadow-glow)'
            }}>
              <ShieldCheck size={30} color="#ffffff" />
            </div>

            <h1 className="shimmer-text" style={{ fontSize: '1.85rem', fontWeight: '900', textAlign: 'center', marginBottom: '0.35rem' }}>
              Host & Admin Sign In
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', marginBottom: '1.65rem' }}>
              Build interactive quizzes, host live battles, and track results
            </p>

            {error && (
              <div style={{
                background: isPendingError ? 'var(--warning-bg)' : 'var(--danger-bg)',
                border: `1px solid ${isPendingError ? 'var(--warning-border)' : 'var(--danger-border)'}`,
                color: isPendingError ? 'var(--warning-text)' : 'var(--danger-text)',
                padding: '0.85rem', borderRadius: '10px', marginBottom: '1.25rem',
                fontSize: '0.88rem', display: 'flex', alignItems: 'flex-start', gap: '0.5rem', lineHeight: '1.45', fontWeight: '600'
              }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                  Email or Username
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="form-input"
                    placeholder="admin or user@example.com"
                    style={{ paddingLeft: '2.5rem' }}
                  />
                  <User size={18} style={{ color: 'var(--text-muted)', position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                  Password
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input"
                    placeholder="••••••••"
                    style={{ paddingLeft: '2.5rem' }}
                  />
                  <Lock size={18} style={{ color: 'var(--text-muted)', position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{ marginTop: '0.5rem', height: '48px', fontSize: '1rem' }}
              >
                <span>Sign In</span>
                <ArrowRight size={18} />
              </button>
            </form>

            <div style={{ marginTop: '1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <a href="#/signup" style={{ color: 'var(--brand-primary-text)', fontSize: '0.9rem', fontWeight: '700', textDecoration: 'none' }}>
                Need an Admin Account? Request Access →
              </a>
              <a href="#/" style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textDecoration: 'none' }}>
                ← Return to Participant Screen
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
