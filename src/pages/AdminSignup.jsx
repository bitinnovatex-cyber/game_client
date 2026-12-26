import React, { useState, useEffect } from 'react';
import { apiFetch } from '../api';
import { Lock, Mail, ArrowRight, Shield, AlertCircle, CheckCircle, Clock, KeyRound, RefreshCw } from 'lucide-react';

export default function AdminSignup() {
  const [step, setStep] = useState('form'); // 'form' | 'otp' | 'submitted'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown(c => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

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
      const res = await apiFetch('/api/auth/signup/request-otp', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() })
      });
      setOtp('');
      setResendCooldown(30);
      setInfoMsg(res.message || `Verification OTP sent to ${email.trim()}.`);
      setStep('otp');
    } catch (err) {
      setError(err.message || 'Failed to send verification OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending) return;
    setError('');
    setInfoMsg('');
    setResending(true);

    try {
      const res = await apiFetch('/api/auth/signup/request-otp', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() })
      });
      setResendCooldown(30);
      setInfoMsg(res.message || `New OTP sent to ${email.trim()}.`);
    } catch (err) {
      setError(err.message || 'Could not resend OTP.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyAndSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }

    setLoading(true);
    try {
      await apiFetch('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, otp: cleanOtp })
      });
      setStep('submitted');
    } catch (err) {
      setError(err.message || 'OTP verification failed. Please check the code and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      <header className="navbar">
        <a href="#/" className="brand-logo">
          <span>PS SkillSift</span>
          <span className="brand-badge">Admin Registration</span>
        </a>
      </header>

      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem' }}>
        <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '440px', width: '100%' }}>
          {step === 'submitted' ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: '68px', height: '68px', borderRadius: '50%', background: 'linear-gradient(135deg, #d89e00, #ffda6b)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem',
                color: '#111', boxShadow: '0 0 25px rgba(216, 158, 0, 0.4)'
              }}>
                <Clock size={36} />
              </div>

              <h2 style={{ fontSize: '1.8rem', fontWeight: '900', marginBottom: '0.75rem', color: '#ffda6b' }}>
                Access Request Submitted!
              </h2>

              <div style={{
                background: 'rgba(216, 158, 0, 0.15)', border: '1px solid rgba(216, 158, 0, 0.35)',
                borderRadius: '12px', padding: '1.25rem', marginBottom: '1.75rem', textAlign: 'left'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', fontWeight: '700', color: '#ffda6b' }}>
                  <CheckCircle size={18} />
                  <span>Email Verified • Pending Admin Approval</span>
                </div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.5', margin: 0 }}>
                  Your email <strong style={{ color: '#fff' }}>{email}</strong> has been verified and the Admin has been notified by email. You can sign in once your access request is approved.
                </p>
              </div>

              <a
                href="#/login"
                className="btn btn-primary"
                style={{ width: '100%', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}
              >
                Go to Sign In
              </a>
            </div>
          ) : step === 'otp' ? (
            <>
              <div style={{
                width: '64px', height: '64px', borderRadius: '50%', background: 'linear-gradient(135deg, #26890c, #1368ce)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem',
                boxShadow: 'var(--shadow-glow)'
              }}>
                <KeyRound size={30} color="#fff" />
              </div>

              <h1 style={{ fontSize: '1.75rem', fontWeight: '900', textAlign: 'center', marginBottom: '0.35rem' }}>
                Verify Your Email
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', marginBottom: '1.25rem', lineHeight: '1.45' }}>
                Enter the 6-digit OTP sent to <strong style={{ color: '#ffda6b' }}>{email}</strong> to submit your access request.
              </p>

              {infoMsg && (
                <div style={{
                  background: 'rgba(38, 137, 12, 0.22)', border: '1px solid #26890c',
                  color: '#66ee88', padding: '0.75rem', borderRadius: '8px', marginBottom: '1rem',
                  fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '0.5rem'
                }}>
                  <CheckCircle size={17} style={{ flexShrink: 0 }} />
                  <span>{infoMsg}</span>
                </div>
              )}

              {error && (
                <div style={{
                  background: 'rgba(226, 27, 60, 0.25)', border: '1px solid #e21b3c',
                  color: '#ff99aa', padding: '0.75rem', borderRadius: '8px', marginBottom: '1rem',
                  fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.5rem'
                }}>
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleVerifyAndSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-muted)' }}>
                    6-Digit Verification OTP
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className="form-input"
                    placeholder="000000"
                    style={{
                      fontSize: '1.65rem',
                      textAlign: 'center',
                      fontWeight: '900',
                      letterSpacing: '6px',
                      height: '58px'
                    }}
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="btn btn-primary"
                  style={{ marginTop: '0.25rem', height: '48px' }}
                >
                  <span>{loading ? 'Verifying OTP...' : 'Verify & Request Access'}</span>
                  <ArrowRight size={18} />
                </button>
              </form>

              <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || resending}
                  style={{
                    background: 'none', border: 'none',
                    color: resendCooldown > 0 ? 'var(--text-muted)' : '#ffda6b',
                    fontSize: '0.88rem', fontWeight: '700', cursor: resendCooldown > 0 ? 'default' : 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                  }}
                >
                  <RefreshCw size={14} className={resending ? 'spin' : ''} />
                  <span>{resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setError(''); setInfoMsg(''); setStep('form'); }}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  ← Change Email
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{
                width: '64px', height: '64px', borderRadius: '50%', background: 'linear-gradient(135deg, #864cbf, #1368ce)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem',
                boxShadow: 'var(--shadow-glow)'
              }}>
                <Shield size={32} color="#fff" />
              </div>

              <h1 style={{ fontSize: '1.8rem', fontWeight: '900', textAlign: 'center', marginBottom: '0.35rem' }}>
                Request Admin Access
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', marginBottom: '1.75rem' }}>
                We'll send a 6-digit OTP to verify your email before submitting your access request.
              </p>

              {error && (
                <div style={{
                  background: 'rgba(226, 27, 60, 0.25)', border: '1px solid #e21b3c',
                  color: '#ff99aa', padding: '0.75rem', borderRadius: '8px', marginBottom: '1.25rem',
                  fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.5rem'
                }}>
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleRequestOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-muted)' }}>
                    Email Address
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="form-input"
                      placeholder="teacher@example.com"
                      style={{ paddingLeft: '2.5rem' }}
                    />
                    <Mail size={18} color="rgba(255,255,255,0.4)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-muted)' }}>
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
                      placeholder="••••••••"
                      style={{ paddingLeft: '2.5rem' }}
                    />
                    <Lock size={18} color="rgba(255,255,255,0.4)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-muted)' }}>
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
                      placeholder="••••••••"
                      style={{ paddingLeft: '2.5rem' }}
                    />
                    <Lock size={18} color="rgba(255,255,255,0.4)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary"
                  style={{ marginTop: '0.5rem', height: '48px' }}
                >
                  <span>{loading ? 'Sending Verification OTP...' : 'Send Verification OTP'}</span>
                  <ArrowRight size={18} />
                </button>
              </form>

              <div style={{ marginTop: '1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <a href="#/login" style={{ color: '#ffda6b', fontSize: '0.9rem', fontWeight: '700', textDecoration: 'none' }}>
                  Already have an approved account? Sign In →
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
