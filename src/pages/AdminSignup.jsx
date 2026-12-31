import React, { useState } from 'react';
import { apiFetch } from '../api';
import ThemeToggle from '../components/ThemeToggle';
import { Lock, Mail, ArrowRight, Shield, AlertCircle, CheckCircle, Clock } from 'lucide-react';

export default function AdminSignup() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);

    try {
      await apiFetch('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });

      setSuccess(true);
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      <header className="navbar">
        <a href="#/" className="brand-logo">
          <span className="brand-mark">PS</span>
          <span>PS SkillSift</span>
          <span className="brand-badge">Request Access</span>
        </a>
        <div className="navbar-actions">
          <ThemeToggle />
          <a href="#/login" className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
            Sign In
          </a>
        </div>
      </header>

      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem 1.25rem' }}>
        <div className="glass-panel spotlight-card animate-pop modal-panel" style={{ maxWidth: '440px', width: '100%' }}>
          {success ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: '64px', height: '64px', borderRadius: '18px',
                background: 'var(--warning-bg)', border: '1px solid var(--warning-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem',
                color: 'var(--warning-text)'
              }}>
                <Clock size={34} />
              </div>

              <h2 style={{ fontSize: '1.7rem', fontWeight: '900', marginBottom: '0.75rem' }}>
                Access Request Sent!
              </h2>

              <div style={{
                background: 'var(--warning-bg)', border: '1px solid var(--warning-border)',
                borderRadius: '12px', padding: '1.15rem', marginBottom: '1.75rem', textAlign: 'left'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', fontWeight: '800', color: 'var(--warning-text)' }}>
                  <CheckCircle size={18} />
                  <span>Account Status: Waiting for Admin Approval</span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.55', margin: 0 }}>
                  Your account for <strong>{email}</strong> has been created. Once the Admin approves your request in the Admin Hub, you can sign in and host quizzes.
                </p>
              </div>

              <a
                href="#/login"
                className="btn btn-primary"
                style={{ width: '100%', height: '48px' }}
              >
                Go to Sign In
              </a>
            </div>
          ) : (
            <>
              <div className="animate-float" style={{
                width: '62px', height: '62px', borderRadius: '18px',
                background: 'var(--brand-gradient)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem',
                boxShadow: 'var(--shadow-glow)'
              }}>
                <Shield size={30} color="#ffffff" />
              </div>

              <h1 className="shimmer-text" style={{ fontSize: '1.85rem', fontWeight: '900', textAlign: 'center', marginBottom: '0.35rem' }}>
                Request Admin Access
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', marginBottom: '1.65rem' }}>
                Register for an account. The Admin will review and grant your access.
              </p>

              {error && (
                <div style={{
                  background: 'var(--danger-bg)', border: '1px solid var(--danger-border)',
                  color: 'var(--danger-text)', padding: '0.8rem', borderRadius: '10px', marginBottom: '1.25rem',
                  fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600'
                }}>
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                    Email Address
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="form-input"
                      placeholder="you@example.com"
                      style={{ paddingLeft: '2.5rem' }}
                    />
                    <Mail size={18} style={{ color: 'var(--text-muted)', position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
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
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="form-input"
                      placeholder="Min 6 characters"
                      style={{ paddingLeft: '2.5rem' }}
                    />
                    <Lock size={18} style={{ color: 'var(--text-muted)', position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                    Confirm Password
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="form-input"
                      placeholder="Repeat password"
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
                  <span>{loading ? 'Submitting Request...' : 'Request Access'}</span>
                  <ArrowRight size={18} />
                </button>
              </form>

              <div style={{ marginTop: '1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                <a href="#/login" style={{ color: 'var(--brand-primary-text)', fontSize: '0.9rem', fontWeight: '700', textDecoration: 'none' }}>
                  Already approved? Sign In →
                </a>
                <a href="#/" style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textDecoration: 'none' }}>
                  ← Return to Participant Screen
                </a>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
