import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import { getSocket, getParticipantJoinUrl, getToken } from '../api';
import sound from '../soundEngine';
import SoundToggle from '../components/SoundToggle';
import ThemeToggle from '../components/ThemeToggle';
import AnimatedNumber from '../components/AnimatedNumber';
import { getQuizThemeProps } from '../quizTheme';
import {
  Play, Pause, RotateCcw, StopCircle, Users, QrCode, Copy, Check,
  Shuffle, Plus, X, Trophy, Sparkles, ArrowLeft, Eye, CheckCircle
} from 'lucide-react';

const MODE_META = {
  tug_of_war: { icon: '⚔️', label: 'Tug of War' },
  vault_busters: { icon: '💎', label: 'Vault Busters' },
  summit_rush: { icon: '🏔️', label: 'Summit Rush' },
  spell_arena: { icon: '⚡', label: 'Spell Arena' },
  board_battle: { icon: '🎲', label: 'Tile Board Battle' }
};

function formatClock(sec) {
  const s = Math.max(0, sec || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export default function PlaygroundHost({ sessionId }) {
  const [snap, setSnap] = useState(null);
  const [socketObj, setSocketObj] = useState(null);
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [reactions, setReactions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const socket = getSocket();
    setSocketObj(socket);

    const joinAsHost = () => {
      socket.emit('pg-host-join', { sessionId, token: getToken() }, (res) => {
        if (res?.success && res.snapshot) {
          setSnap(res.snapshot);
        } else {
          setError(res?.error || 'Could not join Playground as host.');
        }
      });
    };

    const onState = (next) => {
      setSnap((prev) => {
        if (prev && prev.state !== 'ended' && next.state === 'ended') {
          sound.playFanfare();
          confetti({ particleCount: 220, spread: 105, origin: { y: 0.58 } });
        }
        return next;
      });
    };

    const onReaction = (r) => {
      const id = r.id || `${Date.now()}-${Math.random()}`;
      const leftPct = 10 + Math.floor(Math.random() * 80);
      setReactions((prev) => [...prev.slice(-22), { ...r, id, leftPct }]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== id));
      }, 2650);
    };

    socket.on('connect', joinAsHost);
    if (socket.connected) joinAsHost();
    else socket.connect();
    socket.on('pg-state', onState);
    socket.on('pg-reaction', onReaction);

    return () => {
      socket.emit('leave-session');
      socket.off('connect', joinAsHost);
      socket.off('pg-state', onState);
      socket.off('pg-reaction', onReaction);
    };
  }, [sessionId]);

  useEffect(() => {
    if (snap?.pin) {
      const url = getParticipantJoinUrl(snap.pin);
      QRCode.toDataURL(url, { width: 380, margin: 2, color: { dark: '#111827', light: '#ffffff' } })
        .then(setQrUrl)
        .catch(() => {});
    }
  }, [snap?.pin]);

  const sendAction = (action, data = {}) => {
    if (!socketObj) return;
    sound.init();
    sound.playSelect();
    socketObj.emit('pg-host-action', { sessionId, action, data }, (res) => {
      if (res && !res.success && res.error) alert(res.error);
    });
  };

  const joinUrl = snap?.pin ? getParticipantJoinUrl(snap.pin) : '';

  const handleCopy = () => {
    if (!joinUrl) return;
    navigator.clipboard.writeText(joinUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  if (error) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center' }}>
        <div className="glass-panel modal-panel" style={{ maxWidth: '460px', width: '100%' }}>
          <h2 style={{ color: 'var(--danger-text)', marginBottom: '0.65rem' }}>Playground Unavailable</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>{error}</p>
          <a href="#/admin/playground" className="btn btn-primary">Back to Playground Hub</a>
        </div>
      </div>
    );
  }

  if (!snap) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>Connecting to Playground Arena...</p>
      </div>
    );
  }

  const meta = MODE_META[snap.playgroundMode] || MODE_META.tug_of_war;
  const ropePct = Math.max(4, Math.min(96, 50 + (snap.ropePosition || 0) * 0.45));
  const players = snap.players || [];
  const teams = snap.teams || [];
  const activeTeam = teams[snap.activeTeamIndex || 0];
  const winnerTeam = teams.find((t) => t.id === snap.winnerTeamId);
  const topWinner = players[0];
  const pgTheme = getQuizThemeProps(snap.quizTheme);

  return (
    <div className={`app-container ${pgTheme.className}`} style={pgTheme.style}>
      {/* Floating Live Reactions */}
      <div className="reaction-stage">
        {reactions.map((r) => (
          <div key={r.id} className="reaction-bubble" style={{ left: `${r.leftPct}%` }}>
            <span style={{ fontSize: '1.3rem' }}>{r.emoji}</span>
            <span>{r.avatar} {r.nickname}</span>
          </div>
        ))}
      </div>

      {/* Host Navbar */}
      <header className="navbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <a href="#/admin/playground" className="btn btn-secondary" style={{ padding: '0.42rem 0.78rem', fontSize: '0.82rem' }}>
            <ArrowLeft size={15} /> Hub
          </a>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 900, color: 'var(--brand-primary-text)', textTransform: 'uppercase' }}>
              {meta.icon} {meta.label}
            </div>
            <h2 style={{ fontSize: 'clamp(1rem, 2.5vw, 1.35rem)', fontWeight: 900 }}>{snap.title}</h2>
          </div>
        </div>

        <div className="navbar-actions">
          {snap.playgroundMode !== 'board_battle' && (
            <div className={`pill tabular-nums ${snap.timeLeft <= 20 && snap.state === 'playing' ? 'pill-danger' : 'pill-warning'}`} style={{ fontSize: '0.95rem', fontWeight: 900 }}>
              ⏱ {formatClock(snap.timeLeft)}
            </div>
          )}
          <button type="button" className="btn btn-secondary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.84rem' }} onClick={() => setShowQr(true)}>
            <QrCode size={15} /> PIN: {snap.pin}
          </button>
          {snap.state === 'playing' && (
            <>
              <button type="button" className="btn btn-secondary" style={{ padding: '0.42rem 0.78rem', fontSize: '0.82rem' }} onClick={() => sendAction('pause')}>
                <Pause size={14} /> Pause
              </button>
              {snap.playgroundMode !== 'board_battle' && (
                <button type="button" className="btn btn-secondary" style={{ padding: '0.42rem 0.78rem', fontSize: '0.82rem' }} onClick={() => sendAction('add_time', { seconds: 60 })}>
                  <Plus size={14} /> 60s
                </button>
              )}
            </>
          )}
          {snap.state === 'paused' && (
            <button type="button" className="btn btn-primary" style={{ padding: '0.42rem 0.9rem', fontSize: '0.84rem' }} onClick={() => sendAction('resume')}>
              <Play size={14} fill="currentColor" /> Resume
            </button>
          )}
          <button type="button" className="btn btn-secondary" style={{ padding: '0.42rem 0.78rem', fontSize: '0.82rem' }} onClick={() => { confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 } }); }}>
            <Sparkles size={14} />
          </button>
          {snap.state !== 'ended' && (
            <button type="button" className="btn btn-danger" style={{ padding: '0.42rem 0.85rem', fontSize: '0.82rem' }} onClick={() => { if (window.confirm('End this Playground match and show final standings?')) sendAction('end'); }}>
              <StopCircle size={14} /> End
            </button>
          )}
          <SoundToggle />
          <ThemeToggle />
        </div>
      </header>

      <main className="dashboard-main" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* LOBBY STAGE */}
        {snap.state === 'lobby' && (
          <>
            <div className="host-lobby-presentation">
              <div className="glass-panel spotlight-card animate-pop" style={{ padding: '1.25rem', textAlign: 'center' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--brand-primary-text)', marginBottom: '0.5rem' }}>SCAN TO JOIN</div>
                {qrUrl && <img src={qrUrl} alt="QR" style={{ width: '190px', height: '190px', borderRadius: '12px', background: '#fff', padding: '6px' }} />}
              </div>

              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.9rem' }}>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Join at the home screen with Game PIN:
                </div>
                <div className="host-pin-box tabular-nums">{snap.pin}</div>
                <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" className="btn btn-secondary" onClick={handleCopy}>
                    {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Link Copied!' : 'Copy Join Link'}
                  </button>
                  {players.length >= 2 && snap.playgroundMode === 'tug_of_war' && (
                    <button type="button" className="btn btn-secondary" onClick={() => sendAction('shuffle_teams')}>
                      <Shuffle size={15} /> Shuffle Teams
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: '1.1rem', padding: '0.82rem 2rem' }}
                    onClick={() => sendAction('start')}
                  >
                    <Play size={19} fill="currentColor" /> Start {meta.label}
                  </button>
                </div>
              </div>
            </div>

            {snap.playgroundMode === 'board_battle' ? (
              <div className="glass-panel" style={{ padding: '1.35rem', textAlign: 'center' }}>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '0.4rem' }}>
                  Device-Free / Shared-Screen Mode Ready!
                </div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Students can optionally join on devices to cheer &amp; send reactions — or just click <strong>Start {meta.label}</strong> right away with <strong>{teams.length} teams</strong>!
                </p>
              </div>
            ) : (
              <div className="glass-panel" style={{ padding: '1.35rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Users size={18} /> Joined Players ({players.length})
                  </strong>
                </div>
                {players.length === 0 ? (
                  <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1.25rem' }}>Waiting for players to enter PIN {snap.pin}...</p>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                    {players.map((p) => {
                      const tm = teams.find((t) => t.id === p.teamId);
                      return (
                        <div key={p.id} className="lobby-chip animate-pop" style={{ borderColor: tm?.color }}>
                          <span>{p.avatar}</span>
                          <span>{p.nickname}</span>
                          {snap.playgroundMode === 'tug_of_war' && tm && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 900, color: tm.color }}>{tm.name.replace('Team ', '')}</span>
                          )}
                          <button type="button" onClick={() => sendAction('kick', { playerId: p.id })} style={{ background: 'none', border: 'none', color: 'var(--danger-text)', cursor: 'pointer' }}>
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* PLAYING / PAUSED ARENAS */}
        {(snap.state === 'playing' || snap.state === 'paused') && (
          <>
            {snap.state === 'paused' && (
              <div className="glass-panel" style={{ padding: '0.9rem 1.25rem', background: 'var(--warning-bg)', borderColor: 'var(--warning-border)', textAlign: 'center', fontWeight: 800, color: 'var(--warning-text)' }}>
                ⏸️ Match Paused — click Resume in the top bar whenever ready.
              </div>
            )}

            {/* 1. TUG OF WAR ARENA */}
            {snap.playgroundMode === 'tug_of_war' && (
              <div className="tug-arena">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 900, color: '#ea580c', textTransform: 'uppercase' }}>{teams[0]?.name}</div>
                    <div style={{ fontSize: '2.1rem', fontWeight: 900 }}><AnimatedNumber value={teams[0]?.score || 0} suffix=" pts" /></div>
                  </div>
                  <div className="shimmer-text" style={{ fontSize: '1.2rem', fontWeight: 900 }}>
                    {snap.ropePosition === 0 ? 'EVEN MATCH' : snap.ropePosition < 0 ? `${teams[0]?.name} PULLING!` : `${teams[1]?.name} PULLING!`}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 900, color: '#0f766e', textTransform: 'uppercase' }}>{teams[1]?.name}</div>
                    <div style={{ fontSize: '2.1rem', fontWeight: 900 }}><AnimatedNumber value={teams[1]?.score || 0} suffix=" pts" /></div>
                  </div>
                </div>
                <div className="tug-track">
                  <div className="tug-center-line" />
                  <div className="tug-knot" style={{ left: `${ropePct}%` }}>⚔️</div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                  <span>◀ {teams[0]?.name} Goal (-100)</span>
                  <span>Position: {snap.ropePosition}</span>
                  <span>{teams[1]?.name} Goal (+100) ▶</span>
                </div>
              </div>
            )}

            {/* 2. SUMMIT RUSH VERTICAL TRACK */}
            {snap.playgroundMode === 'summit_rush' && (
              <div className="summit-lanes">
                {players.slice(0, 12).map((p) => {
                  const pct = Math.max(0, Math.min(100, ((p.altitude || 0) / (snap.targetAltitude || 1000)) * 100));
                  return (
                    <div key={p.id} className="summit-lane">
                      <div style={{ position: 'absolute', top: '6px', fontSize: '0.72rem', fontWeight: 800, color: 'var(--brand-gold)' }}>🚩 1000m</div>
                      <div className="summit-fill" style={{ height: `${pct}%` }} />
                      <div className="summit-climber" style={{ bottom: `calc(${Math.min(82, pct)}% + 10px)` }}>
                        <div style={{ fontSize: '1.65rem' }}>{p.avatar}</div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 900 }}>{p.altitude}m</div>
                      </div>
                      <div style={{ position: 'relative', zIndex: 2, fontSize: '0.72rem', fontWeight: 800, padding: '0 4px', textAlign: 'center', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.nickname}
                      </div>
                    </div>
                  );
                })}
                {players.length === 0 && <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', alignSelf: 'center' }}>Waiting for climbers...</div>}
              </div>
            )}

            {/* 3. VAULT BUSTERS GRID */}
            {snap.playgroundMode === 'vault_busters' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '0.85rem' }}>
                {players.map((p, idx) => (
                  <div key={p.id} className="glass-panel spotlight-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', borderColor: p.hasShield ? 'var(--success-border)' : undefined }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 900, fontSize: '0.82rem', color: 'var(--text-muted)' }}>#{idx + 1}</span>
                      {p.hasShield && <span className="pill pill-success" style={{ fontSize: '0.7rem' }}>🛡️ Shield</span>}
                    </div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 900 }}>{p.avatar} {p.nickname}</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: 900, color: 'var(--brand-primary-text)' }}>
                      💎 <AnimatedNumber value={p.gems || 0} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 4. SPELL ARENA */}
            {snap.playgroundMode === 'spell_arena' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.85rem' }}>
                {players.map((p, idx) => {
                  const isFrozen = (p.frozenUntil || 0) > Date.now();
                  return (
                    <div key={p.id} className="glass-panel spotlight-card" style={{ padding: '1rem', borderColor: isFrozen ? '#0f766e' : undefined }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                        <span style={{ fontWeight: 900 }}>#{idx + 1} {p.avatar} {p.nickname}</span>
                        {isFrozen ? <span className="pill pill-info">❄️ Frozen</span> : p.hasShield ? <span className="pill pill-success">🛡️</span> : null}
                      </div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--brand-primary-text)', marginBottom: '0.45rem' }}>
                        <AnimatedNumber value={p.score || 0} suffix=" pts" />
                      </div>
                      <div className="energy-bar-track">
                        <div className="energy-bar-fill" style={{ width: `${p.energy || 0}%` }} />
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.25rem', fontWeight: 700 }}>
                        ⚡ Energy: {p.energy || 0}/100 {p.surgeCharges > 0 ? `· ✨ ${p.surgeCharges}× Surge` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 5. TILE BOARD BATTLE */}
            {snap.playgroundMode === 'board_battle' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${teams.length}, 1fr)`, gap: '0.85rem' }}>
                  {teams.map((t, idx) => (
                    <div
                      key={t.id}
                      className="glass-panel"
                      style={{
                        padding: '1rem 1.25rem',
                        textAlign: 'center',
                        border: idx === snap.activeTeamIndex ? `3px solid ${t.color}` : '1px solid var(--border-subtle)',
                        boxShadow: idx === snap.activeTeamIndex ? 'var(--shadow-glow)' : undefined
                      }}
                    >
                      <div style={{ fontSize: '0.75rem', fontWeight: 900, color: t.color, textTransform: 'uppercase' }}>
                        {idx === snap.activeTeamIndex ? '▶ Active Turn' : t.name}
                      </div>
                      <div style={{ fontWeight: 900, fontSize: '1.05rem' }}>{t.name}</div>
                      <div style={{ fontSize: '1.9rem', fontWeight: 900 }}><AnimatedNumber value={t.score || 0} /></div>
                    </div>
                  ))}
                </div>

                <div className="board-grid">
                  {(snap.boardTiles || []).map((tile) => (
                    <button
                      key={tile.index}
                      type="button"
                      disabled={tile.opened}
                      onClick={() => sendAction('board_pick_tile', { tileIndex: tile.index })}
                      className={`board-tile ${tile.opened ? 'opened' : ''}`}
                    >
                      <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>Tile {tile.number}</span>
                      <span style={{ fontSize: '1.5rem' }}>{tile.opened ? (tile.outcome === 'correct' ? '✓' : '✗') : tile.value}</span>
                      {tile.opened && tile.surprise && <span style={{ fontSize: '0.7rem' }}>{tile.surprise.replace('_', ' ')}</span>}
                    </button>
                  ))}
                </div>

                {/* Active Tile Question Modal */}
                {snap.activeTile && (
                  <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '720px', width: '100%', background: 'var(--bg-modal)', textAlign: 'center' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <span className="pill pill-warning">Tile #{snap.activeTile.number} · {snap.activeTile.value} pts</span>
                        <span className="pill pill-info">Turn: {activeTeam?.name}</span>
                        <button type="button" onClick={() => sendAction('board_close_tile')} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
                          <X size={20} />
                        </button>
                      </div>
                      {snap.activeTile.revealed && snap.activeTile.surprise && (
                        <div className="pill pill-warning" style={{ marginBottom: '0.75rem', fontSize: '0.9rem' }}>
                          🎁 Surprise Tile: {snap.activeTile.surprise.toUpperCase().replace('_', ' ')}!
                        </div>
                      )}
                      <h2 style={{ fontSize: 'clamp(1.35rem, 3.6vw, 1.95rem)', fontWeight: 900, marginBottom: '1rem', lineHeight: 1.35 }}>
                        {snap.activeTile.questionText}
                      </h2>
                      {snap.activeTile.mediaUrl && (
                        <img src={snap.activeTile.mediaUrl} alt="" style={{ maxHeight: '180px', borderRadius: '12px', marginBottom: '1rem' }} />
                      )}
                      {snap.activeTile.options?.length > 0 && (
                        <div className="responsive-grid-2" style={{ marginBottom: '1.1rem' }}>
                          {snap.activeTile.options.map((o, idx) => (
                            <div
                              key={o.id || idx}
                              style={{
                                padding: '0.75rem 1rem',
                                borderRadius: '12px',
                                fontWeight: 800,
                                background: snap.activeTile.revealed && o.is_correct ? 'var(--success-bg)' : 'var(--bg-surface-subtle)',
                                border: `1.5px solid ${snap.activeTile.revealed && o.is_correct ? 'var(--success-border)' : 'var(--border-subtle)'}`,
                                color: snap.activeTile.revealed && o.is_correct ? 'var(--success-text)' : 'var(--text-main)'
                              }}
                            >
                              {snap.activeTile.revealed && o.is_correct ? '✓ ' : ''}{o.option_text}
                            </div>
                          ))}
                        </div>
                      )}
                      {snap.activeTile.revealed ? (
                        <>
                          {snap.activeTile.correctOptions?.length > 0 && (
                            <div className="pill pill-success" style={{ marginBottom: '0.75rem', padding: '0.5rem 1rem', fontSize: '0.95rem' }}>
                              <CheckCircle size={16} /> Answer: {snap.activeTile.correctOptions.join(', ')}
                            </div>
                          )}
                          {snap.activeTile.explanation && (
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1rem' }}>{snap.activeTile.explanation}</p>
                          )}
                          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-primary" onClick={() => sendAction('board_award', { correct: true })}>
                              ✓ Award {activeTeam?.name}
                            </button>
                            <button type="button" className="btn btn-danger" onClick={() => sendAction('board_award', { correct: false })}>
                              ✗ Missed / Next Team
                            </button>
                          </div>
                        </>
                      ) : (
                        <button type="button" className="btn btn-accent" style={{ padding: '0.85rem 2rem', fontSize: '1.05rem' }} onClick={() => sendAction('board_reveal')}>
                          <Eye size={18} /> Reveal Answer
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Live Event Feed */}
            <div className="glass-panel" style={{ padding: '1rem 1.25rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 900, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.6rem' }}>
                Live Arena Feed
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {(snap.feed || []).length === 0 ? (
                  <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>Waiting for the first move...</span>
                ) : (
                  (snap.feed || []).slice(0, 8).map((f) => (
                    <span key={f.id} className="pill pill-info animate-pop">
                      {f.icon} {f.text}
                    </span>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* ENDED / FINAL PODIUM */}
        {snap.state === 'ended' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ padding: '2.25rem', textAlign: 'center' }}>
            <div className="crown-bob" style={{ fontSize: '3.4rem', marginBottom: '0.4rem' }}>👑</div>
            <h1 className="shimmer-text" style={{ fontSize: 'clamp(1.9rem, 5vw, 2.75rem)', fontWeight: 900, marginBottom: '0.4rem' }}>
              {winnerTeam ? `${winnerTeam.name} Wins!` : topWinner ? `${topWinner.avatar} ${topWinner.nickname} Wins!` : 'Match Complete!'}
            </h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
              Results have been saved automatically to Reports &amp; History.
            </p>

            {teams.length > 0 && ['tug_of_war', 'board_battle'].includes(snap.playgroundMode) && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                {[...teams].sort((a, b) => b.score - a.score).map((t, idx) => (
                  <div key={t.id} className="glass-panel" style={{ padding: '1rem 1.5rem', minWidth: '170px', borderColor: idx === 0 ? 'var(--brand-gold)' : undefined }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 800, color: t.color }}>#{idx + 1} {t.name}</div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 900 }}><AnimatedNumber value={t.score || 0} suffix=" pts" /></div>
                  </div>
                ))}
              </div>
            )}

            {players.length > 0 && (
              <div style={{ maxWidth: '640px', margin: '0 auto 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', textAlign: 'left' }}>
                {players.slice(0, 10).map((p, idx) => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', borderRadius: '10px', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontWeight: 800 }}>#{idx + 1} {p.avatar} {p.nickname}</span>
                    <span style={{ fontWeight: 900, color: 'var(--brand-primary-text)' }}>
                      {snap.playgroundMode === 'vault_busters' ? `💎 ${p.gems}` : snap.playgroundMode === 'summit_rush' ? `${p.altitude}m` : `${p.score} pts`}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={() => sendAction('reset')}>
                <RotateCcw size={16} /> Play Again
              </button>
              <a href="#/admin/playground" className="btn btn-primary">
                <Trophy size={16} /> Back to Playground Hub
              </a>
            </div>
          </div>
        )}
      </main>

      {showQr && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="glass-panel modal-panel" style={{ maxWidth: '420px', width: '100%', background: 'var(--bg-modal)', textAlign: 'center', position: 'relative' }}>
            <button type="button" onClick={() => setShowQr(false)} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}><X size={20} /></button>
            <h3 style={{ fontSize: '1.35rem', fontWeight: 900, marginBottom: '0.75rem' }}>Join Playground</h3>
            {qrUrl && <img src={qrUrl} alt="QR" style={{ width: '210px', height: '210px', borderRadius: '12px', background: '#fff', padding: '6px', marginBottom: '0.85rem' }} />}
            <div className="tabular-nums" style={{ fontSize: '2.2rem', fontWeight: 900, color: 'var(--brand-primary)', letterSpacing: '5px' }}>{snap.pin}</div>
          </div>
        </div>
      )}
    </div>
  );
}
