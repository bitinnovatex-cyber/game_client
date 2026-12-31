import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { getSocket } from '../api';
import sound from '../soundEngine';
import SoundToggle from '../components/SoundToggle';
import ThemeToggle from '../components/ThemeToggle';
import AnimatedNumber from '../components/AnimatedNumber';
import { getQuizThemeProps } from '../quizTheme';

const AVATARS = ['🦊', '🐼', '🦁', '🐸', '🚀', '⚡', '🎯', '🔥', '🦉', '🐙', '🦄', '🤖'];
const REACTIONS = ['🔥', '🤯', '👏', '😂', '⚡', '🎉'];
const COLOR_CLASSES = ['color-red', 'color-blue', 'color-yellow', 'color-green'];
const SHAPES = ['▲', '◆', '●', '■'];
const PG_STORAGE_KEY = 'ps_skillsift_pg_player';

export default function PlaygroundPlayer({ pin = '' }) {
  const [phase, setPhase] = useState('join'); // 'join' | 'play' | 'kicked'
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [player, setPlayer] = useState(null);
  const [snap, setSnap] = useState(null);
  const [question, setQuestion] = useState(null);
  const [feedback, setFeedback] = useState(null); // { isCorrect, message, pointsAwarded, correctOptions, explanation }
  const [multiSelected, setMultiSelected] = useState([]);
  const [orderedItems, setOrderedItems] = useState([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [showTargetModal, setShowTargetModal] = useState(null); // 'vault_raid' | 'spell_freeze' | null
  const [actionToast, setActionToast] = useState('');
  const [reactions, setReactions] = useState([]);
  const [nowMs, setNowMs] = useState(Date.now());

  const socketRef = useRef(null);

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (question?.type === 'ordering') {
      setOrderedItems([...(question.options || [])]);
    } else {
      setOrderedItems([]);
    }
    setMultiSelected([]);
    setTextAnswer('');
  }, [question?.id, question?.index]);

  const showToast = (msg) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(''), 2800);
  };

  const connectAndJoin = (nick, av, existingId = null, existingToken = null) => {
    setLoading(true);
    setError('');
    if (socketRef.current) {
      socketRef.current.emit('leave-session');
      ['connect', 'pg-state', 'pg-reaction', 'pg-kicked'].forEach((ev) => socketRef.current.off(ev));
    }
    const socket = getSocket();
    socketRef.current = socket;

    const doJoin = () => {
      socket.emit('pg-player-join', {
        pin,
        nickname: nick,
        avatar: av,
        playerId: existingId,
        reconnectToken: existingToken
      }, (res) => {
        setLoading(false);
        if (!res?.success) {
          setError(res?.error || 'Could not join Playground.');
          if (existingId) {
            try { sessionStorage.removeItem(PG_STORAGE_KEY); } catch {}
          }
          return;
        }
        setPlayer(res.player);
        setSnap(res.snapshot);
        setQuestion(res.currentQuestion || null);
        setPhase('play');
        try {
          sessionStorage.setItem(PG_STORAGE_KEY, JSON.stringify({
            pin,
            playerId: res.player.id,
            reconnectToken: res.player.reconnectToken,
            nickname: res.player.nickname,
            avatar: res.player.avatar
          }));
        } catch {}
      });
    };

    socket.on('connect', doJoin);
    if (socket.connected) doJoin();
    else socket.connect();
    socket.on('pg-state', (nextSnap) => {
      setSnap(nextSnap);
      if (player) {
        const updated = (nextSnap.players || []).find((p) => p.id === player.id);
        if (updated) setPlayer((prev) => ({ ...prev, ...updated }));
      }
    });
    socket.on('pg-reaction', (r) => {
      const id = r.id || `${Date.now()}-${Math.random()}`;
      const leftPct = 10 + Math.floor(Math.random() * 80);
      setReactions((prev) => [...prev.slice(-16), { ...r, id, leftPct }]);
      setTimeout(() => setReactions((prev) => prev.filter((x) => x.id !== id)), 2650);
    });
    socket.on('pg-kicked', () => {
      try { sessionStorage.removeItem(PG_STORAGE_KEY); } catch {}
      setPhase('kicked');
      socket.emit('leave-session');
    });
  };

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(PG_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.pin === pin && saved.playerId && saved.reconnectToken) {
          setNickname(saved.nickname || '');
          setAvatar(saved.avatar || AVATARS[0]);
          connectAndJoin(saved.nickname, saved.avatar || AVATARS[0], saved.playerId, saved.reconnectToken);
        }
      }
    } catch {}
    return () => {
      if (socketRef.current) {
        socketRef.current.emit('leave-session');
        ['connect', 'pg-state', 'pg-reaction', 'pg-kicked'].forEach((ev) => socketRef.current.off(ev));
      }
    };
  }, [pin]);

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    sound.init();
    if (!nickname.trim()) return setError('Enter your nickname.');
    connectAndJoin(nickname.trim(), avatar);
  };

  const handleAnswer = (payload) => {
    if (!socketRef.current || !player || !snap) return;
    sound.playSelect();
    socketRef.current.emit('pg-player-answer', {
      sessionId: snap.id,
      playerId: player.id,
      ...payload
    }, (res) => {
      if (!res?.success) {
        showToast(res?.error || 'Could not submit.');
        return;
      }
      if (res.player) setPlayer((prev) => ({ ...prev, ...res.player }));
      if (!res.isPoll) {
        if (res.isCorrect) {
          sound.playCorrect();
          confetti({ particleCount: 55, spread: 65, origin: { y: 0.72 } });
        } else {
          sound.playWrong();
        }
      }
      setFeedback(res);
      if (res.nextQuestion) {
        setTimeout(() => {
          setQuestion(res.nextQuestion);
          setFeedback(null);
        }, res.isCorrect ? 850 : 1450);
      }
    });
  };

  const handleAction = (action, data = {}) => {
    if (!socketRef.current || !player || !snap) return;
    sound.playSelect();
    socketRef.current.emit('pg-player-action', {
      sessionId: snap.id,
      playerId: player.id,
      action,
      data
    }, (res) => {
      if (res?.player) setPlayer((prev) => ({ ...prev, ...res.player }));
      if (res?.message) showToast(res.message);
      else if (res && !res.success && res.error && action !== 'react') showToast(res.error);
      setShowTargetModal(null);
    });
  };

  const myLiveState = snap?.players?.find((p) => p.id === player?.id) || player;
  const frozenSecondsLeft = myLiveState?.frozenUntil && myLiveState.frozenUntil > nowMs
    ? Math.ceil((myLiveState.frozenUntil - nowMs) / 1000)
    : 0;
  const myTeam = snap?.teams?.find((t) => t.id === myLiveState?.teamId);
  const rivals = (snap?.players || []).filter((p) => p.id !== player?.id);
  const pgTheme = getQuizThemeProps(snap?.quizTheme);

  return (
    <div className={`app-container ${snap ? pgTheme.className : ''}`} style={snap ? pgTheme.style : undefined}>
      {/* Frozen Overlay (Spell Arena) */}
      {frozenSecondsLeft > 0 && (
        <div className="frozen-overlay">
          <div style={{ fontSize: '4.5rem', marginBottom: '0.5rem' }}>❄️</div>
          <h1 style={{ fontSize: '2.2rem', fontWeight: 900 }}>FROZEN!</h1>
          <p style={{ fontSize: '1.25rem', fontWeight: 800 }}>Thawing in {frozenSecondsLeft}s...</p>
        </div>
      )}

      {/* Floating Reactions */}
      <div className="reaction-stage">
        {reactions.map((r) => (
          <div key={r.id} className="reaction-bubble" style={{ left: `${r.leftPct}%` }}>
            <span style={{ fontSize: '1.25rem' }}>{r.emoji}</span>
            <span>{r.avatar} {r.nickname}</span>
          </div>
        ))}
      </div>

      {actionToast && (
        <div className="pill pill-warning animate-pop" style={{ position: 'fixed', bottom: '1.25rem', left: '50%', transform: 'translateX(-50%)', zIndex: 95, padding: '0.65rem 1.25rem', fontSize: '0.92rem' }}>
          {actionToast}
        </div>
      )}

      <nav className="navbar">
        <div className="brand-logo" onClick={() => { window.location.hash = '#/'; }} style={{ cursor: 'pointer' }}>
          <span className="brand-mark">PS</span>
          <span className="shimmer-text">Playground</span>
          {player && <span className="brand-badge">{player.avatar} {player.nickname}</span>}
        </div>
        <div className="navbar-actions">
          {snap?.playgroundMode === 'vault_busters' && myLiveState && (
            <span className="pill pill-warning">💎 <AnimatedNumber value={myLiveState.gems || 0} /></span>
          )}
          {snap?.playgroundMode === 'summit_rush' && myLiveState && (
            <span className="pill pill-success">🧗 {myLiveState.altitude || 0}m</span>
          )}
          {snap?.playgroundMode === 'spell_arena' && myLiveState && (
            <span className="pill pill-info">⚡ {myLiveState.energy || 0}/100</span>
          )}
          {myLiveState && phase === 'play' && snap?.playgroundMode !== 'board_battle' && (
            <span className="pill pill-info"><AnimatedNumber value={myLiveState.score || 0} suffix=" pts" /></span>
          )}
          <SoundToggle />
          <ThemeToggle />
        </div>
      </nav>

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', gap: '1rem' }}>
        {phase === 'join' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '480px', padding: '2rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.15rem' }}>
              <span className="pill pill-warning">PIN {pin}</span>
              <h1 className="shimmer-text" style={{ fontSize: '1.85rem', fontWeight: 900, marginTop: '0.5rem' }}>Join Playground Arena</h1>
            </div>
            {error && <div className="pill pill-danger" style={{ width: '100%', justifyContent: 'center', marginBottom: '1rem', padding: '0.6rem' }}>{error}</div>}
            <form onSubmit={handleJoinSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'center' }}>
                {AVATARS.map((av) => (
                  <button key={av} type="button" onClick={() => setAvatar(av)} className={`avatar-pill ${avatar === av ? 'active' : ''}`}>
                    {av}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={24}
                className="form-input"
                placeholder="Enter your arena nickname..."
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" style={{ padding: '0.88rem' }} disabled={loading || !nickname.trim()}>
                {loading ? 'Entering...' : 'Enter Playground'}
              </button>
            </form>
          </div>
        )}

        {phase === 'kicked' && (
          <div className="glass-panel modal-panel" style={{ maxWidth: '420px', textAlign: 'center' }}>
            <h2>Removed from Arena</h2>
            <p style={{ color: 'var(--text-muted)', margin: '0.75rem 0 1.25rem' }}>The host removed you from this session.</p>
            <a href="#/" className="btn btn-primary">Back Home</a>
          </div>
        )}

        {phase === 'play' && snap && (
          <>
            {/* Lobby / Board Battle / Paused / Ended states */}
            {snap.state === 'lobby' && (
              <div className="glass-panel spotlight-card animate-pop" style={{ maxWidth: '540px', width: '100%', padding: '2.25rem', textAlign: 'center' }}>
                <div className="animate-float" style={{ fontSize: '3.8rem', marginBottom: '0.4rem' }}>{player?.avatar}</div>
                <h2 className="shimmer-text" style={{ fontSize: '1.85rem', fontWeight: 900, marginBottom: '0.35rem' }}>
                  Welcome, {player?.nickname}!
                </h2>
                {myTeam && snap.playgroundMode === 'tug_of_war' && (
                  <div className="pill pill-warning" style={{ marginBottom: '0.75rem', borderColor: myTeam.color }}>
                    Assigned to {myTeam.name}
                  </div>
                )}
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
                  Waiting for host to launch <strong>{snap.title}</strong>...
                </p>
                <div className="reaction-dock">
                  {REACTIONS.map((em) => (
                    <button key={em} type="button" className="reaction-btn" onClick={() => handleAction('react', { emoji: em })}>{em}</button>
                  ))}
                </div>
              </div>
            )}

            {snap.state === 'paused' && (
              <div className="glass-panel modal-panel" style={{ maxWidth: '440px', textAlign: 'center' }}>
                <div style={{ fontSize: '3rem' }}>⏸️</div>
                <h2>Arena Paused</h2>
                <p style={{ color: 'var(--text-muted)' }}>Waiting for the host to resume...</p>
              </div>
            )}

            {snap.state === 'playing' && snap.playgroundMode === 'board_battle' && (
              <div className="glass-panel spotlight-card" style={{ maxWidth: '560px', width: '100%', padding: '2rem', textAlign: 'center' }}>
                <div className="pill pill-warning" style={{ marginBottom: '0.65rem' }}>🎲 Shared-Screen Mode</div>
                <h2 style={{ marginBottom: '0.4rem' }}>Watch the Big Screen!</h2>
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
                  Current turn: <strong>{snap.teams?.[snap.activeTeamIndex]?.name}</strong>. Cheer your team with live reactions!
                </p>
                <div className="reaction-dock">
                  {REACTIONS.map((em) => (
                    <button key={em} type="button" className="reaction-btn" onClick={() => handleAction('react', { emoji: em })}>{em}</button>
                  ))}
                </div>
              </div>
            )}

            {/* ACTIVE DEVICE GAMEPLAY */}
            {snap.state === 'playing' && snap.playgroundMode !== 'board_battle' && (
              <div style={{ width: '100%', maxWidth: '880px', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                {/* Mode-Specific Interactive Action Bar */}
                {snap.playgroundMode === 'tug_of_war' && (
                  <div className="glass-panel" style={{ padding: '0.85rem 1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 900 }}>
                      <span style={{ color: '#ea580c' }}>{snap.teams?.[0]?.name}: {snap.teams?.[0]?.score || 0}</span>
                      <span>Your Team: {myTeam?.name}</span>
                      <span style={{ color: '#0f766e' }}>{snap.teams?.[1]?.name}: {snap.teams?.[1]?.score || 0}</span>
                    </div>
                    <div className="tug-track" style={{ height: '14px', margin: '0.55rem 0 0' }}>
                      <div className="tug-center-line" />
                      <div className="tug-knot" style={{ width: '24px', height: '24px', fontSize: '0.75rem', left: `${Math.max(4, Math.min(96, 50 + (snap.ropePosition || 0) * 0.45))}%` }}>⚔️</div>
                    </div>
                  </div>
                )}

                {snap.playgroundMode === 'vault_busters' && myLiveState?.pendingVaultAction && (
                  <div className="glass-panel animate-pop" style={{ padding: '1rem 1.25rem', background: 'var(--warning-bg)', borderColor: 'var(--warning-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <strong>💎 Vault Action Unlocked!</strong>
                    <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }} onClick={() => setShowTargetModal('vault_raid')} disabled={rivals.length === 0}>
                        🔓 Raid Rival
                      </button>
                      <button type="button" className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }} onClick={() => handleAction('vault_shield')}>
                        🛡️ Fortify My Vault
                      </button>
                    </div>
                  </div>
                )}

                {snap.playgroundMode === 'spell_arena' && (
                  <div className="glass-panel" style={{ padding: '0.85rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    <div className="energy-bar-track">
                      <div className="energy-bar-fill" style={{ width: `${myLiveState?.energy || 0}%` }} />
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'center' }}>
                      <button type="button" className="powerup-btn" disabled={(myLiveState?.energy || 0) < 40 || rivals.length === 0} onClick={() => setShowTargetModal('spell_freeze')}>
                        ❄️ Freeze (40⚡)
                      </button>
                      <button type="button" className="powerup-btn" disabled={(myLiveState?.energy || 0) < 35 || myLiveState?.hasShield} onClick={() => handleAction('spell_shield')}>
                        🛡️ Shield (35⚡)
                      </button>
                      <button type="button" className="powerup-btn" disabled={(myLiveState?.energy || 0) < 60} onClick={() => handleAction('spell_surge')}>
                        ✨ 2× Surge (60⚡)
                      </button>
                    </div>
                  </div>
                )}

                {/* Question Feedback Flash */}
                {feedback ? (
                  <div className={`glass-panel ${feedback.isCorrect || feedback.isPoll ? 'animate-pop' : 'animate-shake'}`} style={{ padding: '2rem', textAlign: 'center' }}>
                    <div style={{ fontSize: '3rem' }}>{feedback.isPoll ? '🗳️' : feedback.isCorrect ? '✅' : '❌'}</div>
                    <h2 style={{ fontSize: '1.65rem', fontWeight: 900, margin: '0.4rem 0' }}>
                      {feedback.isPoll ? 'Recorded!' : feedback.isCorrect ? (feedback.closeMatch ? 'Close Match!' : 'Correct!') : 'Missed!'}
                    </h2>
                    {feedback.pointsAwarded > 0 && <div style={{ fontWeight: 900, color: 'var(--success-text)' }}>+{feedback.pointsAwarded} pts</div>}
                    {feedback.modeGain?.type === 'pull' && <div className="pill pill-warning" style={{ marginTop: '0.5rem' }}>⚔️ Pulled +{feedback.modeGain.amount}m!</div>}
                    {feedback.modeGain?.type === 'gems' && <div className="pill pill-warning" style={{ marginTop: '0.5rem' }}>💎 +{feedback.modeGain.amount} Gems! Vault action unlocked!</div>}
                    {feedback.modeGain?.type === 'altitude' && <div className="pill pill-success" style={{ marginTop: '0.5rem' }}>🧗 Climbed +{feedback.modeGain.amount}m!</div>}
                    {feedback.modeGain?.type === 'energy' && <div className="pill pill-info" style={{ marginTop: '0.5rem' }}>⚡ +{feedback.modeGain.amount} Energy!</div>}
                    {!feedback.isCorrect && feedback.correctOptions?.length > 0 && (
                      <div style={{ marginTop: '0.75rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                        <strong>Correct:</strong> {feedback.correctOptions.join(', ')}
                      </div>
                    )}
                    {feedback.explanation && <div style={{ marginTop: '0.5rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>{feedback.explanation}</div>}
                  </div>
                ) : question && (
                  <>
                    <div key={`pgq-${question.index}`} className={`glass-panel spotlight-card ${pgTheme.animClass}`} style={{ padding: '1.35rem 1.65rem' }}>
                      <span className="pill pill-info" style={{ marginBottom: '0.55rem' }}>Question {question.index + 1} / {question.total}</span>
                      <h2 style={{ fontSize: 'clamp(1.18rem, 3.2vw, 1.5rem)', lineHeight: 1.35 }}>{question.questionText}</h2>
                      {question.mediaUrl && <img src={question.mediaUrl} alt="" style={{ maxHeight: '180px', borderRadius: '10px', marginTop: '0.75rem' }} />}
                    </div>

                    {question.type === 'type_answer' ? (
                      <form className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }} onSubmit={(e) => { e.preventDefault(); if (textAnswer.trim()) handleAnswer({ answerText: textAnswer.trim() }); }}>
                        <input type="text" className="form-input" placeholder="Type your answer..." value={textAnswer} onChange={(e) => setTextAnswer(e.target.value)} autoFocus />
                        <button type="submit" className="btn btn-primary">Submit</button>
                      </form>
                    ) : question.type === 'ordering' ? (
                      <div className="ordering-list">
                        {orderedItems.map((it, idx) => (
                          <div key={it.id} className="ordering-item">
                            <span className="ordering-badge">#{idx + 1}</span>
                            <span style={{ flex: 1, fontWeight: 800 }}>{it.option_text}</span>
                            <button type="button" className="btn btn-secondary" style={{ padding: '0.35rem 0.65rem' }} disabled={idx === 0} onClick={() => setOrderedItems((prev) => { const n = [...prev]; [n[idx - 1], n[idx]] = [n[idx], n[idx - 1]]; return n; })}>↑</button>
                            <button type="button" className="btn btn-secondary" style={{ padding: '0.35rem 0.65rem' }} disabled={idx === orderedItems.length - 1} onClick={() => setOrderedItems((prev) => { const n = [...prev]; [n[idx + 1], n[idx]] = [n[idx], n[idx + 1]]; return n; })}>↓</button>
                          </div>
                        ))}
                        <button type="button" className="btn btn-primary" onClick={() => handleAnswer({ orderedIds: orderedItems.map((i) => i.id) })}>Lock Order</button>
                      </div>
                    ) : question.type === 'multi_select' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                        <div className="participant-answers-grid">
                          {(question.options || []).map((opt, idx) => {
                            const cIdx = opt.color_index ?? idx;
                            const picked = multiSelected.includes(opt.id);
                            return (
                              <button key={opt.id} type="button" className={`participant-answer-btn ${COLOR_CLASSES[cIdx % 4]} ${picked ? 'multi-selected' : ''}`} onClick={() => setMultiSelected((prev) => prev.includes(opt.id) ? prev.filter((x) => x !== opt.id) : [...prev, opt.id])}>
                                <span className="keyboard-key">{picked ? '✓' : idx + 1}</span>
                                <span>{SHAPES[cIdx % 4]}</span>
                                <span style={{ flex: 1, textAlign: 'left' }}>{opt.option_text}</span>
                              </button>
                            );
                          })}
                        </div>
                        <button type="button" className="btn btn-primary" style={{ maxWidth: '380px', width: '100%', margin: '0 auto' }} disabled={multiSelected.length === 0} onClick={() => handleAnswer({ optionIds: multiSelected })}>
                          Lock {multiSelected.length} Selected
                        </button>
                      </div>
                    ) : (
                      <div className={pgTheme.answersClass} key={`pgo-${question.index}`}>
                        {(question.options || []).map((opt, idx) => {
                          const cIdx = opt.color_index ?? idx;
                          return (
                            <button key={opt.id} type="button" className={`participant-answer-btn opt-stagger-${Math.min(idx + 1, 4)} ${COLOR_CLASSES[cIdx % 4]}`} onClick={() => handleAnswer({ optionId: opt.id })}>
                              <span>{SHAPES[cIdx % 4]}</span>
                              <span style={{ flex: 1, textAlign: 'left' }}>{opt.option_text}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <div className="reaction-dock">
                    {REACTIONS.map((em) => (
                      <button key={em} type="button" className="reaction-btn" onClick={() => handleAction('react', { emoji: em })}>{em}</button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {snap.state === 'ended' && (
              <div className="glass-panel spotlight-card animate-pop" style={{ maxWidth: '580px', width: '100%', padding: '2.25rem', textAlign: 'center' }}>
                <div className="crown-bob" style={{ fontSize: '3.2rem' }}>🏆</div>
                <h2 className="shimmer-text" style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>Match Over!</h2>
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
                  Final score: <strong>{myLiveState?.score || 0} pts</strong>
                  {snap.playgroundMode === 'vault_busters' ? ` · 💎 ${myLiveState?.gems || 0} Gems` : ''}
                  {snap.playgroundMode === 'summit_rush' ? ` · ${myLiveState?.altitude || 0}m` : ''}
                </p>
                <a href="#/" className="btn btn-primary" onClick={() => { try { sessionStorage.removeItem(PG_STORAGE_KEY); } catch {} }}>
                  Play Another Game
                </a>
              </div>
            )}
          </>
        )}
      </main>

      {/* Target Picker Modal (Vault Raid / Spell Freeze) */}
      {showTargetModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 110, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="glass-panel modal-panel" style={{ maxWidth: '420px', width: '100%', background: 'var(--bg-modal)' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 900, marginBottom: '0.85rem' }}>
              {showTargetModal === 'vault_raid' ? '🔓 Pick a Vault to Raid' : '❄️ Pick a Rival to Freeze'}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: '280px', overflowY: 'auto', marginBottom: '1rem' }}>
              {rivals.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="btn btn-secondary"
                  style={{ justifyContent: 'space-between', width: '100%' }}
                  onClick={() => handleAction(showTargetModal, { targetPlayerId: r.id })}
                >
                  <span>{r.avatar} {r.nickname} {r.hasShield ? '🛡️' : ''}</span>
                  <span style={{ fontWeight: 900, color: 'var(--brand-primary-text)' }}>
                    {showTargetModal === 'vault_raid' ? `💎 ${r.gems}` : `${r.score} pts`}
                  </span>
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={() => setShowTargetModal(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
