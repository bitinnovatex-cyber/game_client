import React, { useState, useEffect } from 'react';
import { apiFetch, getUserFromToken } from '../api';
import ThemeToggle from '../components/ThemeToggle';
import { ArrowLeft, Play, Sparkles, Clock, Users, Eye, ShieldAlert } from 'lucide-react';

const PLAYGROUND_MODES = [
  {
    id: 'tug_of_war',
    icon: '⚔️',
    title: 'Tug of War',
    badge: 'Team vs Team',
    desc: 'Two balanced teams answer fast to haul the energy knot across the arena line before time expires.'
  },
  {
    id: 'vault_busters',
    icon: '💎',
    title: 'Vault Busters',
    badge: 'Strategy & Raids',
    desc: 'Earn gems from every correct answer, fortify your vault with shields, or raid rival players to steal their stash.'
  },
  {
    id: 'summit_rush',
    icon: '🏔️',
    title: 'Summit Rush',
    badge: 'Race to 1000m',
    desc: 'Live vertical climbing race — streak bonuses launch your avatar up the mountain toward the summit flag.'
  },
  {
    id: 'spell_arena',
    icon: '⚡',
    title: 'Spell Arena',
    badge: 'Tactical Powers',
    desc: 'Charge energy from right answers to cast Freeze, raise Aegis Shields, or ignite 2× Energy Surge combos.'
  },
  {
    id: 'board_battle',
    icon: '🎲',
    title: 'Tile Board Battle',
    badge: 'Shared Screen',
    desc: 'Quiz-show grid for 2–4 teams with point tiles (100–500) and hidden surprise tiles (Double, Bonus, Steal, Swap).'
  }
];

export default function PlaygroundHub() {
  const user = getUserFromToken();
  const isSuperAdmin = user?.role === 'superadmin';

  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMode, setSelectedMode] = useState('tug_of_war');
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [durationSec, setDurationSec] = useState(180);
  const [teamCount, setTeamCount] = useState(2);
  const [showAnswers, setShowAnswers] = useState(true);
  const [allowLateJoin, setAllowLateJoin] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch('/api/quizzes');
        const list = Array.isArray(data) ? data : (data?.quizzes || []);
        setQuizzes(list);
        const withQs = list.find((q) => (q.question_count || 0) > 0);
        if (withQs) setSelectedQuizId(withQs.id);
      } catch (err) {
        setError(err.message || 'Could not load quizzes.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (selectedMode === 'board_battle' && teamCount < 2) setTeamCount(4);
    if (selectedMode === 'tug_of_war') setTeamCount(2);
  }, [selectedMode]);

  const handleLaunch = async () => {
    if (isSuperAdmin) return;
    if (!selectedQuizId) {
      setError('Please select a quiz with at least 1 question.');
      return;
    }
    setLaunching(true);
    setError('');
    try {
      const res = await apiFetch('/api/sessions/launch', {
        method: 'POST',
        body: JSON.stringify({
          quiz_id: selectedQuizId,
          mode: 'playground',
          settings: {
            playgroundMode: selectedMode,
            durationSec,
            teamCount: selectedMode === 'tug_of_war' ? 2 : teamCount,
            showAnswers,
            allowLateJoin
          }
        })
      });
      if (res.session?.id) {
        window.location.hash = `#/admin/playground/host/${res.session.id}`;
      }
    } catch (err) {
      setError(err.message || 'Failed to launch Playground session.');
      setLaunching(false);
    }
  };

  const activeModeObj = PLAYGROUND_MODES.find((m) => m.id === selectedMode) || PLAYGROUND_MODES[0];

  return (
    <div className="app-container">
      <header className="navbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <a href="#/admin" className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
            <ArrowLeft size={15} /> Dashboard
          </a>
          <div className="brand-logo">
            <span className="brand-mark">PS</span>
            <span className="shimmer-text">Playground</span>
            <span className="brand-badge">5 Live Modes</span>
          </div>
        </div>
        <div className="navbar-actions">
          <ThemeToggle />
        </div>
      </header>

      <main className="dashboard-main">
        <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 2rem' }}>
          <div className="pill pill-warning" style={{ marginBottom: '0.65rem' }}>
            <Sparkles size={14} /> Instant Arcade Engine
          </div>
          <h1 className="shimmer-text" style={{ fontSize: 'clamp(1.9rem, 4.5vw, 2.75rem)', fontWeight: 900, marginBottom: '0.5rem' }}>
            Turn Any Quiz Into a Live Battle
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1rem', lineHeight: 1.55 }}>
            Pick any quiz from your library, choose an arcade mode, customize rules, and launch a high-energy session. Every completed game automatically saves into Reports &amp; History.
          </p>
        </div>

        {isSuperAdmin && (
          <div className="glass-panel" style={{ padding: '1rem 1.25rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.7rem', background: 'var(--info-bg)', borderColor: 'var(--info-border)' }}>
            <ShieldAlert size={20} style={{ color: 'var(--info-text)', flexShrink: 0 }} />
            <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              <strong>Super Admin Read-Only Preview:</strong> You can explore every Playground mode below. Launching live sessions is reserved for Creator/Host accounts.
            </span>
          </div>
        )}

        {error && (
          <div className="pill pill-danger" style={{ padding: '0.7rem 1.1rem', marginBottom: '1.25rem', width: '100%', justifyContent: 'center' }}>
            {error}
          </div>
        )}

        {/* Mode Selection Grid */}
        <h2 style={{ fontSize: '1.15rem', fontWeight: 900, marginBottom: '0.85rem' }}>1. Choose Playground Mode</h2>
        <div className="pg-mode-grid" style={{ marginBottom: '2rem' }}>
          {PLAYGROUND_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMode(m.id)}
              className={`pg-mode-card spotlight-card ${selectedMode === m.id ? 'active' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: '2.1rem' }}>{m.icon}</span>
                <span className={`pill ${selectedMode === m.id ? 'pill-warning' : 'pill-info'}`}>{m.badge}</span>
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 900, fontFamily: 'var(--font-display)' }}>{m.title}</div>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.45, margin: 0 }}>{m.desc}</p>
            </button>
          ))}
        </div>

        {/* Quiz & Settings Panel */}
        <div className="glass-panel spotlight-card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 900 }}>
              2. Configure {activeModeObj.icon} {activeModeObj.title}
            </h2>
            <span className="pill pill-success">{quizzes.length} Quizzes Available</span>
          </div>

          <div className="responsive-grid-2">
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                Select Quiz
              </label>
              {loading ? (
                <div className="form-input">Loading quizzes...</div>
              ) : quizzes.length === 0 ? (
                <div style={{ padding: '0.75rem', borderRadius: '12px', background: 'var(--warning-bg)', color: 'var(--warning-text)', fontSize: '0.88rem', fontWeight: 700 }}>
                  No quizzes found yet. <a href="#/admin/create" style={{ color: 'inherit', textDecoration: 'underline' }}>Create a quiz first</a>.
                </div>
              ) : (
                <select
                  value={selectedQuizId}
                  onChange={(e) => setSelectedQuizId(e.target.value)}
                  className="form-input"
                  disabled={isSuperAdmin}
                >
                  {quizzes.map((q) => (
                    <option key={q.id} value={q.id} disabled={(q.question_count || 0) === 0}>
                      {q.title} ({q.question_count || 0} Qs)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {selectedMode !== 'board_battle' ? (
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                  <Clock size={13} style={{ verticalAlign: 'middle' }} /> Match Duration
                </label>
                <select
                  value={durationSec}
                  onChange={(e) => setDurationSec(parseInt(e.target.value, 10))}
                  className="form-input"
                  disabled={isSuperAdmin}
                >
                  <option value={120}>2 Minutes (Blitz)</option>
                  <option value={180}>3 Minutes (Standard)</option>
                  <option value={300}>5 Minutes (Extended)</option>
                  <option value={600}>10 Minutes (Marathon)</option>
                </select>
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                  <Users size={13} style={{ verticalAlign: 'middle' }} /> Number of Teams
                </label>
                <select
                  value={teamCount}
                  onChange={(e) => setTeamCount(parseInt(e.target.value, 10))}
                  className="form-input"
                  disabled={isSuperAdmin}
                >
                  <option value={2}>2 Teams (Ember vs Jade)</option>
                  <option value={3}>3 Teams (Ember, Jade, Gold)</option>
                  <option value={4}>4 Teams (Ember, Jade, Gold, Slate)</option>
                </select>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: isSuperAdmin ? 'default' : 'pointer', fontSize: '0.9rem', fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={showAnswers}
                disabled={isSuperAdmin}
                onChange={(e) => setShowAnswers(e.target.checked)}
              />
              <Eye size={15} /> Show correct answers &amp; explanations
            </label>

            {selectedMode !== 'board_battle' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: isSuperAdmin ? 'default' : 'pointer', fontSize: '0.9rem', fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={allowLateJoin}
                  disabled={isSuperAdmin}
                  onChange={(e) => setAllowLateJoin(e.target.checked)}
                />
                Allow late joiners mid-match
              </label>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '1.15rem' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '0.88rem 2rem', fontSize: '1.06rem' }}
              disabled={isSuperAdmin || launching || !selectedQuizId}
              onClick={handleLaunch}
            >
              <Play size={18} fill="currentColor" />
              <span>{launching ? 'Launching Arena...' : `Launch ${activeModeObj.title}`}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
