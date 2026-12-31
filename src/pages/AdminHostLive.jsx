import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import { apiFetch, getSocket, getParticipantJoinUrl, getToken } from '../api';
import sound from '../soundEngine';
import SoundToggle from '../components/SoundToggle';
import ThemeToggle from '../components/ThemeToggle';
import AnimatedNumber from '../components/AnimatedNumber';
import { getQuizThemeProps } from '../quizTheme';
import {
  Users,
  Play,
  SkipForward,
  ArrowRight,
  Trophy,
  Flame,
  CheckCircle,
  X,
  Triangle,
  Diamond,
  Circle,
  Square,
  UserX,
  Search,
  QrCode,
  Copy,
  Check,
  Lock,
  Unlock,
  Pause,
  StopCircle,
  MessageSquare,
  Compass,
  RefreshCw,
  Zap,
  Sparkles
} from 'lucide-react';

const SHAPES = [
  { icon: Triangle, color: 'color-red', label: 'Red Triangle' },
  { icon: Diamond, color: 'color-blue', label: 'Blue Diamond' },
  { icon: Circle, color: 'color-yellow', label: 'Yellow Circle' },
  { icon: Square, color: 'color-green', label: 'Green Square' }
];

const POWERUP_TEXT = {
  fifty_fifty: '✂️ 50/50',
  double_points: '⚡ 2× Points',
  streak_shield: '🛡️ Streak Shield'
};

function HostCircularTimer({ timeLeft, totalTime }) {
  const limit = Math.max(1, totalTime || 20);
  const pct = Math.max(0, Math.min(1, timeLeft / limit));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);
  const isUrgent = timeLeft <= 5 && timeLeft > 0;
  const strokeColor = timeLeft <= 5 ? 'var(--brand-red)' : timeLeft <= Math.ceil(limit * 0.4) ? 'var(--brand-accent)' : 'var(--brand-primary)';

  return (
    <div className={`circular-timer-wrap ${isUrgent ? 'urgent' : ''}`}>
      <svg width="82" height="82" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="41" cy="41" r={radius} fill="none" stroke="var(--border-subtle)" strokeWidth="7" />
        <circle
          cx="41" cy="41" r={radius} fill="none" stroke={strokeColor} strokeWidth="7"
          strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.85s linear, stroke 0.25s ease' }}
        />
      </svg>
      <span className="circular-timer-text tabular-nums" style={{ color: isUrgent ? 'var(--danger-text)' : 'var(--text-main)' }}>
        {timeLeft}
      </span>
    </div>
  );
}

export default function AdminHostLive({ sessionId }) {
  const [session, setSession] = useState(null);
  const [gameState, setGameState] = useState('lobby'); // 'lobby' | 'intro' | 'question' | 'result' | 'leaderboard' | 'paused' | 'podium' | 'self_paced'
  const [players, setPlayers] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [resultData, setResultData] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [isLastQuestion, setIsLastQuestion] = useState(false);
  const [podiumData, setPodiumData] = useState(null);
  const [isLocked, setIsLocked] = useState(false);
  const [pausedInfo, setPausedInfo] = useState(null);

  // Self-paced monitor state
  const [selfPacedPlayers, setSelfPacedPlayers] = useState([]);

  // QR Code & Join Link state
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Connection diagnostics state
  const [connectError, setConnectError] = useState('');
  const [slowConnect, setSlowConnect] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  // Players Management Modal state
  const [showPlayerModal, setShowPlayerModal] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');

  // Interactive Stage: Auto-Flow, Floating Reactions & Live Power-Up Feed
  const [autoFlow, setAutoFlow] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [powerUpFeed, setPowerUpFeed] = useState([]);

  const socketRef = useRef(null);
  const localTimerRef = useRef(null);
  const autoFlowTimerRef = useRef(null);

  const clearLocalTimer = () => {
    if (localTimerRef.current) {
      clearInterval(localTimerRef.current);
      localTimerRef.current = null;
    }
  };

  const joinUrl = session?.pin ? getParticipantJoinUrl(session.pin) : '';

  useEffect(() => {
    if (session?.pin) {
      const url = getParticipantJoinUrl(session.pin);
      QRCode.toDataURL(url, {
        width: 420,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
        errorCorrectionLevel: 'M'
      }).then(setQrCodeUrl).catch(err => {
        console.error('Failed to generate QR code:', err);
      });
    }
  }, [session?.pin]);

  const handleCopyLink = () => {
    if (!joinUrl) return;
    navigator.clipboard.writeText(joinUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }).catch(() => {
      prompt('Copy this join link:', joinUrl);
    });
  };

  const handleKickPlayer = (playerId, nickname) => {
    if (!socketRef.current) return;
    if (window.confirm(`Kick "${nickname}" out of the quiz?`)) {
      sound.playTick();
      socketRef.current.emit('host-kick-player', { sessionId, playerId }, (res) => {
        if (res && res.success) {
          setPlayers(prev => prev.filter(p => p.id !== playerId));
        } else {
          alert(res?.error || 'Could not kick player');
        }
      });
    }
  };

  // Poll Self-Paced challenge status when in self_paced mode
  useEffect(() => {
    if (gameState !== 'self_paced') return;
    let active = true;
    const poll = async () => {
      try {
        const data = await apiFetch(`/api/sessions/${sessionId}/self-paced/host-status`);
        if (!active) return;
        if (data.session) setSession(data.session);
        setSelfPacedPlayers(data.players || []);
      } catch (err) {
        console.error('Self-paced poll error:', err);
      }
    };
    const interval = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [gameState, sessionId]);

  useEffect(() => {
    if (autoFlowTimerRef.current) {
      clearTimeout(autoFlowTimerRef.current);
      autoFlowTimerRef.current = null;
    }
    if (!autoFlow) return;
    if (gameState === 'result') {
      autoFlowTimerRef.current = setTimeout(() => {
        handleShowLeaderboard();
      }, 5000);
    } else if (gameState === 'leaderboard') {
      autoFlowTimerRef.current = setTimeout(() => {
        if (isLastQuestion) handleShowPodium();
        else handleNextQuestion();
      }, 4500);
    }
    return () => {
      if (autoFlowTimerRef.current) {
        clearTimeout(autoFlowTimerRef.current);
        autoFlowTimerRef.current = null;
      }
    };
  }, [autoFlow, gameState, isLastQuestion]);

  const spawnHostReaction = (data) => {
    if (!data?.emoji) return;
    const id = data.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const leftPct = 8 + Math.floor(Math.random() * 80);
    setFloatingReactions((prev) => [...prev.slice(-24), {
      id,
      emoji: data.emoji,
      senderName: data.nickname || '',
      senderAvatar: data.avatar || '🎯',
      leftPct
    }]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2650);
  };

  useEffect(() => {
    let cancelled = false;
    clearLocalTimer();
    setSession(null);
    setGameState('lobby');
    setPlayers([]);
    setSelfPacedPlayers([]);
    setCurrentQuestion(null);
    setTimeLeft(0);
    setAnsweredCount(0);
    setResultData(null);
    setLeaderboard([]);
    setIsLastQuestion(false);
    setPodiumData(null);
    setPausedInfo(null);
    setIsLocked(false);

    sound.init();
    setConnectError('');
    setSlowConnect(false);
    const slowTimer = setTimeout(() => setSlowConnect(true), 4000);
    const socket = getSocket();
    socketRef.current = socket;

    const onConnectError = (err) => {
      if (cancelled) return;
      setConnectError(err?.message || 'Unable to reach live server. Retrying...');
    };

    const isForThisSession = (data) => !data?.sessionId || data.sessionId === sessionId;

    const startCountdownTimer = (qData, fallbackTimeLeft = 0) => {
      clearLocalTimer();
      const limit = qData?.timeLimit ?? fallbackTimeLeft ?? 20;
      const startTime = qData?.qStartTime || Date.now();
      const endTime = startTime + (limit * 1000);

      localTimerRef.current = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        setTimeLeft(remaining);
        if (remaining <= 5 && remaining > 0) {
          sound.playHurryTick();
        } else if (remaining > 5) {
          sound.playTick();
        }
        if (remaining <= 0) {
          clearLocalTimer();
        }
      }, 1000);
    };

    const handleConnect = () => {
      socket.emit('host-join', { sessionId, token: getToken() }, async (res) => {
        if (cancelled) return;
        if (res && res.success) {
          setSession(res.game);
          setPlayers(res.game.players || []);
          setGameState(res.game.state || 'lobby');
          setIsLocked(!!res.game.isLocked);
          setIsLastQuestion(!!res.game.isLastQuestion);
          if (res.game.state === 'paused') {
            setPausedInfo({
              pausedFromState: res.game.pausedFromState,
              currentQIndex: res.game.currentQIndex,
              totalQuestions: res.game.totalQuestions,
              timeLeft: res.game.timeLeft
            });
          }
          if (res.game.currentQuestion) {
            setCurrentQuestion(res.game.currentQuestion);
            setTimeLeft(res.game.timeLeft || 0);
            setAnsweredCount(res.game.answeredCount || 0);
            if (res.game.state === 'question') {
              startCountdownTimer({ ...res.game.currentQuestion, qStartTime: Date.now(), timeLimit: res.game.timeLeft || 0 }, res.game.timeLeft);
            }
          }
          if (res.game.resultData) setResultData(res.game.resultData);
          if (Array.isArray(res.game.leaderboard)) setLeaderboard(res.game.leaderboard);
          if (res.game.podiumData) setPodiumData(res.game.podiumData);
        } else {
          // Check if this is a Self-Paced Challenge session stored in DB
          try {
            const spData = await apiFetch(`/api/sessions/${sessionId}/self-paced/host-status`);
            if (cancelled) return;
            if (spData && spData.session) {
              setSession(spData.session);
              setSelfPacedPlayers(spData.players || []);
              setGameState('self_paced');
              return;
            }
          } catch (_) {}
          if (!cancelled) {
            alert(res?.error || 'Could not connect to session as host');
            window.location.hash = '#/admin';
          }
        }
      });
    };

    const onLobbyUpdate = (data) => {
      if (!isForThisSession(data)) return;
      if (data.players) setPlayers(data.players);
      setSession(prev => prev ? ({ ...prev, pin: data.pin || prev.pin, title: data.quizTitle || prev.title }) : prev);
    };

    const onQuestionIntro = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      setGameState('intro');
      setCurrentQuestion(data);
      setAnsweredCount(0);
      setResultData(null);
      setPowerUpFeed([]);
      sound.playSelect();
    };

    const onIntroTick = () => { sound.playTick(); };

    const onQuestionStart = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      setGameState('question');
      setCurrentQuestion(data);
      setTimeLeft(data.timeLimit);
      setAnsweredCount(0);
      sound.playSelect();
      startCountdownTimer(data, data.timeLimit);
    };

    const onTimerTick = (data) => {
      if (!isForThisSession(data)) return;
      setTimeLeft(data.timeLeft);
      if (data.answeredCount !== undefined) setAnsweredCount(data.answeredCount);
      if (data.timeLeft <= 0) clearLocalTimer();
    };

    const onAnswerCountUpdate = (data) => {
      if (!isForThisSession(data)) return;
      setAnsweredCount(data.answeredCount);
    };

    const onQuestionResult = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      setGameState('result');
      setResultData(data);
      sound.playCorrect();
    };

    const onShowLeaderboard = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      setGameState('leaderboard');
      setLeaderboard(data.leaderboard || []);
      setIsLastQuestion(!!data.isLastQuestion);
      sound.playSelect();
    };

    const onGamePodium = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      setGameState('podium');
      setPodiumData(data);
      sound.playFanfare();
      confetti({ particleCount: 200, spread: 100, origin: { y: 0.6 } });
    };

    const onGamePaused = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      setPausedInfo(data);
      setGameState('paused');
    };

    const onLobbyLockUpdate = (data) => {
      if (!isForThisSession(data)) return;
      setIsLocked(!!data.isLocked);
    };

    const onLiveReaction = (data) => {
      if (!isForThisSession(data)) return;
      spawnHostReaction(data);
    };

    const onPowerUpUsed = (data) => {
      if (!isForThisSession(data)) return;
      setPowerUpFeed((prev) => [data, ...prev].slice(0, 6));
      sound.playSelect();
    };

    const onGameEnded = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      window.location.hash = '#/admin';
    };

    socket.on('connect', handleConnect);
    socket.on('connect_error', onConnectError);
    if (socket.connected) {
      handleConnect();
    } else {
      socket.connect();
    }

    socket.on('lobby-update', onLobbyUpdate);
    socket.on('question-intro', onQuestionIntro);
    socket.on('intro-tick', onIntroTick);
    socket.on('question-start', onQuestionStart);
    socket.on('timer-tick', onTimerTick);
    socket.on('answer-count-update', onAnswerCountUpdate);
    socket.on('question-result', onQuestionResult);
    socket.on('show-leaderboard', onShowLeaderboard);
    socket.on('game-podium', onGamePodium);
    socket.on('game-paused', onGamePaused);
    socket.on('lobby-lock-update', onLobbyLockUpdate);
    socket.on('live-reaction', onLiveReaction);
    socket.on('powerup-used', onPowerUpUsed);
    socket.on('game-ended', onGameEnded);

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
      clearLocalTimer();
      socket.emit('leave-session');
      socket.off('connect', handleConnect);
      socket.off('connect_error', onConnectError);
      socket.off('lobby-update', onLobbyUpdate);
      socket.off('question-intro', onQuestionIntro);
      socket.off('intro-tick', onIntroTick);
      socket.off('question-start', onQuestionStart);
      socket.off('timer-tick', onTimerTick);
      socket.off('answer-count-update', onAnswerCountUpdate);
      socket.off('question-result', onQuestionResult);
      socket.off('show-leaderboard', onShowLeaderboard);
      socket.off('game-podium', onGamePodium);
      socket.off('game-paused', onGamePaused);
      socket.off('lobby-lock-update', onLobbyLockUpdate);
      socket.off('live-reaction', onLiveReaction);
      socket.off('powerup-used', onPowerUpUsed);
      socket.off('game-ended', onGameEnded);
    };
  }, [sessionId, retryTick]);

  const handleStartQuiz = () => {
    if (!socketRef.current) return;
    sound.playSelect();
    socketRef.current.emit('host-start-quiz', { sessionId });
  };

  const handleNextQuestion = () => {
    if (!socketRef.current) return;
    sound.playSelect();
    socketRef.current.emit('host-next-question', { sessionId });
  };

  const handleSkipQuestion = () => {
    if (!socketRef.current) return;
    sound.playTick();
    socketRef.current.emit('host-skip-question', { sessionId });
  };

  const handleShowLeaderboard = () => {
    if (!socketRef.current) return;
    sound.playSelect();
    socketRef.current.emit('host-show-leaderboard', { sessionId });
  };

  const handleShowPodium = () => {
    if (!socketRef.current) return;
    sound.playFanfare();
    socketRef.current.emit('host-show-podium', { sessionId });
  };

  const handleToggleLock = () => {
    if (!socketRef.current) return;
    sound.playTick();
    socketRef.current.emit('host-toggle-lock', { sessionId }, (res) => {
      if (res && res.success) setIsLocked(!!res.isLocked);
    });
  };

  const handlePauseQuiz = () => {
    if (!socketRef.current) return;
    sound.playTick();
    socketRef.current.emit('host-pause-quiz', { sessionId });
  };

  const handleResumeQuiz = () => {
    if (!socketRef.current) return;
    sound.playSelect();
    socketRef.current.emit('host-resume-quiz', { sessionId });
  };

  const handleStopQuizEarly = () => {
    if (!socketRef.current) return;
    if (window.confirm('Stop the quiz now and show the final leaderboard based on current scores?')) {
      sound.playFanfare();
      socketRef.current.emit('host-stop-quiz', { sessionId });
    }
  };

  const handleEndSession = async () => {
    if (confirm('Are you sure you want to end this session?')) {
      try {
        await apiFetch(`/api/sessions/${sessionId}/end`, { method: 'POST' });
        window.location.hash = '#/admin';
      } catch (err) {
        alert(err.message);
      }
    }
  };

  const filteredPlayers = players.filter(p =>
    p.nickname.toLowerCase().includes(playerSearch.toLowerCase())
  );

  const renderPlayerModal = () => {
    if (!showPlayerModal) return null;
    return (
      <div style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem'
      }}>
        <div className="glass-panel animate-pop" style={{
          maxWidth: '540px', width: '100%', maxHeight: '85vh', background: 'var(--bg-modal)',
          display: 'flex', flexDirection: 'column', padding: '1.5rem', overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Users size={20} style={{ color: 'var(--brand-primary)' }} />
              <h3 style={{ fontSize: '1.25rem', fontWeight: '900' }}>Manage Players ({players.length})</h3>
            </div>
            <button onClick={() => setShowPlayerModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
              <X size={22} />
            </button>
          </div>

          <div style={{ position: 'relative', marginBottom: '1rem' }}>
            <Search size={17} style={{ color: 'var(--text-muted)', position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder="Search player nickname..."
              className="form-input"
              style={{ paddingLeft: '2.4rem', fontSize: '0.92rem' }}
            />
          </div>

          <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {filteredPlayers.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                {players.length === 0 ? 'No players have joined yet.' : `No players found matching "${playerSearch}"`}
              </div>
            ) : (
              filteredPlayers.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0.7rem 0.95rem', background: 'var(--bg-surface-subtle)',
                    borderRadius: '12px', border: '1px solid var(--border-subtle)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontSize: '1.45rem' }}>{p.avatar || '🎯'}</span>
                    <div>
                      <div style={{ fontWeight: '800', fontSize: '1rem' }}>{p.nickname}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--brand-primary-text)', fontWeight: '700' }}>Score: {p.score || 0} pts</div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleKickPlayer(p.id, p.nickname)}
                    className="btn btn-danger"
                    style={{ padding: '0.38rem 0.75rem', fontSize: '0.78rem', borderRadius: '8px' }}
                  >
                    <UserX size={14} /> Kick
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderQrModal = () => {
    if (!showQrModal) return null;
    return (
      <div style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1rem'
      }}>
        <div className="glass-panel animate-pop" style={{
          maxWidth: '480px', width: '100%', background: 'var(--bg-modal)', padding: '1.75rem', textAlign: 'center', position: 'relative'
        }}>
          <button onClick={() => setShowQrModal(false)} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
            <X size={22} />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
            <QrCode size={24} style={{ color: 'var(--brand-primary)' }} />
            <h3 style={{ fontSize: '1.45rem', fontWeight: '900' }}>Join Quiz</h3>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.15rem' }}>
            Scan with phone camera or enter PIN
          </p>

          {qrCodeUrl && (
            <div style={{ display: 'inline-block', padding: '10px', background: '#ffffff', borderRadius: '18px', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-md)', marginBottom: '1.15rem' }}>
              <img src={qrCodeUrl} alt="Join QR Code" style={{ width: '230px', height: '230px', display: 'block', borderRadius: '8px' }} />
            </div>
          )}

          <div style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '14px', padding: '0.85rem', marginBottom: '1.15rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '800' }}>GAME PIN</div>
            <div className="tabular-nums" style={{ fontSize: '2.35rem', fontWeight: '900', color: 'var(--brand-primary)', letterSpacing: '5px' }}>{session?.pin}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem', wordBreak: 'break-all' }}>{joinUrl}</div>
          </div>

          <div style={{ display: 'flex', gap: '0.7rem', justifyContent: 'center' }}>
            <button onClick={handleCopyLink} className="btn btn-primary">
              {copiedLink ? <Check size={16} /> : <Copy size={16} />}
              <span>{copiedLink ? 'Link Copied!' : 'Copy Join Link'}</span>
            </button>
            <button onClick={() => setShowQrModal(false)} className="btn btn-secondary">Close</button>
          </div>
        </div>
      </div>
    );
  };

  if (!session) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
        <div className="glass-panel modal-panel" style={{ maxWidth: '460px', width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
          <RefreshCw size={36} className="spin" style={{ color: 'var(--brand-primary)' }} />
          <h2 style={{ fontSize: '1.35rem', fontWeight: 900 }}>Connecting to session...</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.5 }}>
            {connectError
              ? `Connection issue: ${connectError}`
              : slowConnect
                ? 'Still connecting to the live server. Free-tier servers can take a few seconds to respond, or click Retry below.'
                : 'Establishing real-time connection to your quiz arena...'}
          </p>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={() => setRetryTick((t) => t + 1)}>
              <RefreshCw size={15} /> Retry Connection
            </button>
            <a href="#/admin" className="btn btn-secondary">
              Back to Dashboard
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // SELF-PACED CHALLENGE MONITOR
  // ==========================================
  if (gameState === 'self_paced') {
    return (
      <div className="app-container">
        <header className="navbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span className="brand-mark">PS</span>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--brand-accent)', fontWeight: '800', textTransform: 'uppercase' }}>Self-Paced Challenge</div>
              <h2 style={{ fontSize: 'clamp(1.05rem, 3vw, 1.4rem)', fontWeight: '900' }}>{session.title}</h2>
            </div>
          </div>

          <div className="navbar-actions">
            <button onClick={() => setShowQrModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
              <QrCode size={15} /> PIN: {session.pin}
            </button>
            <button onClick={handleCopyLink} className="btn btn-primary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
              {copiedLink ? <Check size={15} /> : <Copy size={15} />}
              <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
            </button>
            <ThemeToggle />
            <button onClick={handleEndSession} className="btn btn-danger" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
              <StopCircle size={15} /> End Challenge
            </button>
            <a href="#/admin" className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
              Dashboard
            </a>
          </div>
        </header>

        <main className="dashboard-main">
          <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Share Challenge PIN</div>
              <div className="tabular-nums" style={{ fontSize: '2.5rem', fontWeight: '900', color: 'var(--brand-primary)', letterSpacing: '5px' }}>{session.pin}</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Students can join anytime and finish {session.totalQuestions} questions at their own pace.
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {qrCodeUrl && (
                <img src={qrCodeUrl} alt="QR" style={{ width: '96px', height: '96px', borderRadius: '12px', background: '#fff', padding: '4px', border: '1px solid var(--border-subtle)' }} />
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: '900', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Compass size={20} style={{ color: 'var(--brand-accent)' }} /> Live Progress ({selfPacedPlayers.length} Participants)
            </h3>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <RefreshCw size={13} /> Auto-updating
            </span>
          </div>

          {selfPacedPlayers.length === 0 ? (
            <div className="glass-panel" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              Waiting for participants to enter PIN <strong>{session.pin}</strong>...
            </div>
          ) : (
            <div className="responsive-table-wrap">
              <table style={{ width: '100%', minWidth: '520px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.92rem' }}>
                <thead style={{ background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <tr>
                    <th style={{ padding: '0.85rem 1rem' }}>Rank</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Participant</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Progress</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Streak</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {selfPacedPlayers.map((p, idx) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.8rem 1rem', fontWeight: '900' }}>#{p.rank || idx + 1}</td>
                      <td style={{ padding: '0.8rem 1rem', fontWeight: '800' }}>{p.avatar || '🎯'} {p.nickname}</td>
                      <td style={{ padding: '0.8rem 1rem' }}>
                        <span className={`pill ${(p.answered_count || 0) >= session.totalQuestions ? 'pill-success' : 'pill-info'}`}>
                          {p.answered_count || 0} / {session.totalQuestions}
                        </span>
                      </td>
                      <td style={{ padding: '0.8rem 1rem' }}>{p.streak > 1 ? `🔥 ${p.streak}` : '—'}</td>
                      <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontWeight: '900', color: 'var(--brand-primary-text)' }} className="tabular-nums">
                        {p.score} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 1: LOBBY
  // ==========================================
  if (gameState === 'lobby') {
    const readyTotal = players.filter((p) => p.ready).length;
    const ht = getQuizThemeProps(session?.quizTheme);
    return (
      <div className={`app-container ${ht.className}`} style={{ ...ht.style, justifyContent: 'space-between' }}>
        <div className="reaction-stage">
          {floatingReactions.map((r) => (
            <div key={r.id} className="reaction-bubble" style={{ left: `${r.leftPct}%` }}>
              <span style={{ fontSize: '1.35rem' }}>{r.emoji}</span>
              <span>{r.senderAvatar} {r.senderName}</span>
            </div>
          ))}
        </div>
        <header className="navbar">
          <div>
            <div style={{ fontSize: '0.76rem', color: 'var(--brand-primary-text)', textTransform: 'uppercase', fontWeight: '800' }}>Hosting Live Quiz</div>
            <h2 style={{ fontSize: 'clamp(1.1rem, 3.2vw, 1.5rem)', fontWeight: '900' }}>{session.title}</h2>
          </div>

          <div className="navbar-actions">
            <button
              onClick={() => setAutoFlow((v) => !v)}
              className={`btn ${autoFlow ? 'btn-accent' : 'btn-secondary'}`}
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}
              title="Automatically advance Answer Reveal -> Scoreboard -> Next Question"
            >
              <Zap size={15} /> {autoFlow ? 'Auto-Flow: ON' : 'Auto-Flow: OFF'}
            </button>
            <button
              onClick={() => { sound.playSelect(); confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 } }); }}
              className="btn btn-secondary"
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}
              title="Fire hype confetti"
            >
              <Sparkles size={15} /> Hype
            </button>
            <button onClick={handleCopyLink} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
              {copiedLink ? <Check size={15} /> : <Copy size={15} />}
              <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
            </button>
            <button
              onClick={handleToggleLock}
              className="btn btn-secondary"
              style={{
                padding: '0.45rem 0.9rem', fontSize: '0.84rem',
                borderColor: isLocked ? 'var(--danger-border)' : undefined,
                color: isLocked ? 'var(--danger-text)' : undefined
              }}
            >
              {isLocked ? <Lock size={15} /> : <Unlock size={15} />}
              <span>{isLocked ? 'Locked' : 'Lock Lobby'}</span>
            </button>
            <button onClick={() => setShowPlayerModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
              <Users size={15} /> Players ({players.length})
            </button>
            <ThemeToggle />
            <SoundToggle />
            <button onClick={handleEndSession} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
              <X size={15} /> Cancel
            </button>
          </div>
        </header>

        <div className="host-lobby-presentation">
          <div className="glass-panel animate-pop" style={{ padding: '1.25rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--brand-primary-text)', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <QrCode size={18} />
              <span>SCAN TO JOIN</span>
            </div>
            {qrCodeUrl ? (
              <div style={{ background: '#ffffff', padding: '10px', borderRadius: '14px', border: '1px solid var(--border-subtle)' }}>
                <img src={qrCodeUrl} alt="Scan to join quiz" style={{ width: 'min(200px, 50vw)', height: 'auto', display: 'block', borderRadius: '6px' }} />
              </div>
            ) : (
              <div style={{ width: '190px', height: '190px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                Generating QR...
              </div>
            )}
          </div>

          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '420px' }}>
            <div style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
              Join with Game PIN:
            </div>
            <div className="animate-pop host-pin-box tabular-nums">
              {session.pin}
            </div>
            <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '1.2rem', fontWeight: '800', color: 'var(--brand-primary-text)' }}>
                <Users size={21} />
                <span>{players.length} Joined</span>
              </div>
              {players.length > 0 && (
                <span className="pill pill-success tabular-nums" style={{ fontSize: '0.92rem' }}>
                  ✓ {readyTotal} / {players.length} Ready
                </span>
              )}
            </div>
          </div>
        </div>

        <main style={{ flex: 1, padding: '0.75rem 1.25rem', overflowY: 'auto' }}>
          {players.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '1.05rem', marginTop: '1rem' }}>
              Waiting for participants to scan QR code or enter PIN...
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center', maxWidth: '1100px', margin: '0 auto' }}>
              {players.slice(0, 60).map((p) => (
                <div
                  key={p.id}
                  className={`lobby-chip animate-pop ${p.ready ? 'ready' : ''}`}
                >
                  <span>{p.avatar || '🎯'}</span>
                  <span>{p.nickname}</span>
                  {p.ready && <span style={{ color: 'var(--success-text)', fontSize: '0.85rem' }}>✓</span>}
                  <button
                    onClick={() => handleKickPlayer(p.id, p.nickname)}
                    style={{
                      background: 'var(--danger-bg)', border: 'none', borderRadius: '50%',
                      width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: 'var(--danger-text)', cursor: 'pointer'
                    }}
                    title={`Kick ${p.nickname}`}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              {players.length > 60 && (
                <div className="pill pill-info" style={{ padding: '0.5rem 1rem', fontSize: '0.95rem' }}>
                  + {players.length - 60} more joined
                </div>
              )}
            </div>
          )}
        </main>

        <footer className="host-footer-bar">
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            {players.length === 0
              ? 'Waiting for students to join (you can start anytime and let late joiners scan the QR code).'
              : `${players.length} participant${players.length === 1 ? '' : 's'} ready • ${session.totalQuestions || 0} question${(session.totalQuestions || 0) === 1 ? '' : 's'}`}
          </span>
          <button onClick={handleStartQuiz} className="btn btn-primary" style={{ fontSize: '1.15rem', padding: '0.8rem 2rem' }}>
            <Play size={20} fill="currentColor" /> Start Quiz
          </button>
        </footer>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 2: QUESTION INTRO
  // ==========================================
  if (gameState === 'intro') {
    const ht = getQuizThemeProps(session?.quizTheme);
    return (
      <div className={`app-container ${ht.className}`} style={{ ...ht.style, alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '1.5rem' }}>
        <div className={ht.animClass}>
          <span className="pill pill-success" style={{ fontSize: '0.95rem', padding: '0.4rem 1rem', marginBottom: '1rem' }}>
            Question {(currentQuestion?.questionIndex ?? 0) + 1} of {currentQuestion?.totalQuestions || session.totalQuestions || 1}
          </span>
          <h1 style={{ fontSize: 'clamp(1.75rem, 5.5vw, 3.25rem)', fontWeight: '900', maxWidth: '860px', lineHeight: '1.28', marginTop: '0.75rem' }}>
            {currentQuestion?.questionText}
          </h1>
        </div>
        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 3: LIVE QUESTION COUNTDOWN
  // ==========================================
  if (gameState === 'question' && currentQuestion) {
    const options = currentQuestion.options || [];
    const totalLimit = currentQuestion.timeLimit || 20;
    const progressPct = Math.max(0, Math.min(100, (timeLeft / totalLimit) * 100));
    const ht = getQuizThemeProps(session?.quizTheme);

    return (
      <div className={`app-container ${ht.className}`} style={ht.style}>
        <div className="reaction-stage">
          {floatingReactions.map((r) => (
            <div key={r.id} className="reaction-bubble" style={{ left: `${r.leftPct}%` }}>
              <span style={{ fontSize: '1.35rem' }}>{r.emoji}</span>
              <span>{r.senderAvatar} {r.senderName}</span>
            </div>
          ))}
        </div>
        <header className="navbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span style={{ fontSize: '1.1rem', fontWeight: '900' }}>
              Question {(currentQuestion.questionIndex ?? 0) + 1} / {currentQuestion.totalQuestions || session.totalQuestions || 1}
            </span>
          </div>

          <div className="navbar-actions">
            <button
              onClick={() => setAutoFlow((v) => !v)}
              className={`btn ${autoFlow ? 'btn-accent' : 'btn-secondary'}`}
              style={{ padding: '0.42rem 0.85rem', fontSize: '0.84rem' }}
            >
              <Zap size={15} /> {autoFlow ? 'Auto-Flow: ON' : 'Auto-Flow: OFF'}
            </button>
            <button onClick={() => setShowQrModal(true)} className="btn btn-secondary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.84rem' }}>
              <QrCode size={15} /> PIN: {session?.pin}
            </button>
            <button onClick={() => setShowPlayerModal(true)} className="btn btn-secondary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.84rem' }}>
              <Users size={15} /> Players ({players.length})
            </button>
            <div className="pill pill-info tabular-nums" style={{ fontSize: '0.9rem', padding: '0.42rem 0.85rem' }}>
              Answers: {answeredCount} / {players.length}
            </div>
            <button onClick={handleSkipQuestion} className="btn btn-primary" style={{ padding: '0.48rem 1rem', fontSize: '0.88rem' }}>
              <SkipForward size={15} /> Show Answer
            </button>
            <button onClick={handlePauseQuiz} className="btn btn-secondary" style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem' }}>
              <Pause size={15} /> Pause
            </button>
            <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem' }}>
              <StopCircle size={15} /> Stop
            </button>
            <ThemeToggle />
            <SoundToggle />
          </div>
        </header>

        {/* Smooth Timer Progress Bar */}
        <div style={{ width: '100%', height: '6px', background: 'var(--border-subtle)' }}>
          <div style={{
            height: '100%', width: `${progressPct}%`,
            background: timeLeft <= 5 ? 'var(--brand-red)' : 'var(--brand-primary)',
            transition: 'width 0.8s linear, background-color 0.25s ease'
          }} />
        </div>

        <div style={{ padding: '1rem 1rem 0.5rem', textAlign: 'center' }}>
          <div key={`hq-${currentQuestion.questionIndex}`} className={`glass-panel modal-panel ${ht.animClass}`} style={{ maxWidth: '980px', margin: '0 auto' }}>
            <h1 style={{ fontSize: 'clamp(1.25rem, 4vw, 2rem)', fontWeight: '900', lineHeight: '1.35' }}>
              {currentQuestion.questionText}
            </h1>
            {currentQuestion.mediaUrl && (
              <div style={{ marginTop: '1rem' }}>
                <img
                  src={currentQuestion.mediaUrl}
                  alt="Question media"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  style={{ maxHeight: '220px', maxWidth: '100%', borderRadius: '12px', objectFit: 'contain' }}
                />
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', margin: '0.75rem 0' }}>
          <HostCircularTimer timeLeft={timeLeft} totalTime={totalLimit} />
          {powerUpFeed.length > 0 && (
            <div className="host-activity-feed">
              {powerUpFeed.slice(0, 4).map((evt) => (
                <span key={evt.id} className="pill pill-warning animate-pop">
                  {evt.avatar} {evt.nickname} activated {POWERUP_TEXT[evt.type] || evt.type}!
                </span>
              ))}
            </div>
          )}
        </div>

        <main className="host-main-pad">
          {currentQuestion.type === 'type_answer' ? (
            <div className="glass-panel" style={{ maxWidth: '640px', width: '100%', margin: '0 auto', padding: '2rem', textAlign: 'center', alignSelf: 'center' }}>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '0.4rem' }}>
                Type-Answer Question
              </div>
              <p style={{ color: 'var(--text-muted)' }}>
                Participants are typing their answers on their devices...
              </p>
            </div>
          ) : (
            <div className="answers-grid" style={{ maxWidth: '1100px', margin: '0 auto' }}>
              {options.map((opt, idx) => {
                const shapeObj = SHAPES[opt.color_index !== undefined ? opt.color_index : idx % 4];
                const ShapeIcon = shapeObj.icon;
                return (
                  <div
                    key={opt.id || idx}
                    className={`answer-card ${shapeObj.color}`}
                    style={{ padding: '1.25rem 1.5rem', fontSize: 'clamp(1rem, 3vw, 1.35rem)', fontWeight: '800', cursor: 'default' }}
                  >
                    <div className="answer-shape-icon">
                      <ShapeIcon size={32} strokeWidth={2.5} />
                    </div>
                    <span style={{ wordBreak: 'break-word' }}>{opt.option_text}</span>
                  </div>
                );
              })}
            </div>
          )}
        </main>

        <footer className="host-footer-bar">
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Step 1 of 3: Question • {answeredCount} of {players.length} answered
          </span>
          <button onClick={handleSkipQuestion} className="btn btn-primary" style={{ padding: '0.65rem 1.5rem', fontSize: '1rem' }}>
            <SkipForward size={17} /> Skip Timer & Show Answer
          </button>
        </footer>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 4: ANSWER REVEAL
  // ==========================================
  if (gameState === 'result' && resultData) {
    const stats = resultData.answerStats || [0, 0, 0, 0];
    const maxVal = Math.max(...stats, 1);
    const correctOptions = resultData.correctOptions || [];
    const allOptions = resultData.options || [];
    const ht = getQuizThemeProps(session?.quizTheme);

    return (
      <div className={`app-container ${ht.className}`} style={ht.style}>
        <div className="reaction-stage">
          {floatingReactions.map((r) => (
            <div key={r.id} className="reaction-bubble" style={{ left: `${r.leftPct}%` }}>
              <span style={{ fontSize: '1.35rem' }}>{r.emoji}</span>
              <span>{r.senderAvatar} {r.senderName}</span>
            </div>
          ))}
        </div>
        <header className="navbar">
          <div style={{ fontSize: '1.1rem', fontWeight: '900' }}>
            Question {(resultData.questionIndex ?? 0) + 1} Answer
          </div>

          <div className="navbar-actions">
            <button onClick={() => setShowPlayerModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
              <Users size={15} /> Players ({players.length})
            </button>
            <button onClick={handlePauseQuiz} className="btn btn-secondary" style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem' }}>
              <Pause size={15} /> Pause
            </button>
            <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem' }}>
              <StopCircle size={15} /> Stop
            </button>
            <button onClick={handleShowLeaderboard} className="btn btn-primary" style={{ padding: '0.55rem 1.4rem', fontSize: '1rem' }}>
              <span>Show Scoreboard</span>
              <ArrowRight size={18} />
            </button>
            <ThemeToggle />
            <SoundToggle />
          </div>
        </header>

        <div style={{ padding: '1rem', textAlign: 'center' }}>
          <h2 style={{ fontSize: 'clamp(1.2rem, 3.6vw, 1.55rem)', fontWeight: '800', maxWidth: '850px', margin: '0 auto 0.65rem' }}>
            {resultData.questionText}
          </h2>
          {!resultData.isPoll && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              {typeof resultData.accuracyPct === 'number' && (
                <span className="pill pill-info tabular-nums">
                  🎯 Class Accuracy: {resultData.accuracyPct}% ({resultData.correctCount || 0}/{resultData.answeredCount || 0})
                </span>
              )}
              {resultData.fastestCorrect && (
                <span className="pill pill-warning tabular-nums">
                  ⚡ Fastest Correct: {resultData.fastestCorrect.avatar} {resultData.fastestCorrect.nickname} ({(resultData.fastestCorrect.timeTakenMs / 1000).toFixed(2)}s)
                </span>
              )}
              {resultData.responseSpeedBuckets && (
                <span className="pill pill-success tabular-nums">
                  ⏱ &lt;3s: {resultData.responseSpeedBuckets.fast} · 3–8s: {resultData.responseSpeedBuckets.steady} · &gt;8s: {resultData.responseSpeedBuckets.late}
                </span>
              )}
            </div>
          )}
          {Array.isArray(resultData.streakCallouts) && resultData.streakCallouts.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.55rem' }}>
              {resultData.streakCallouts.slice(0, 3).map((c) => (
                <span key={c.id} className="streak-badge animate-pop">
                  {c.avatar} {c.nickname}: {c.streak >= 3 ? `${c.streak}× Streak!` : `▲ +${c.rankDelta} Jump!`}
                </span>
              ))}
            </div>
          )}
        </div>

        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0.75rem 1rem 1.5rem' }}>
          {resultData.type === 'type_answer' && Array.isArray(resultData.textCloud) && resultData.textCloud.length > 0 && (
            <div className="glass-panel spotlight-card word-cloud animate-pop">
              {resultData.textCloud.map((item, idx) => (
                <span
                  key={`${item.text}-${idx}`}
                  className={`word-cloud-tag ${item.isCorrect ? 'correct' : ''}`}
                  style={{ fontSize: `${Math.min(1.65, 0.92 + (item.count - 1) * 0.18)}rem` }}
                >
                  {item.text} {item.count > 1 ? `×${item.count}` : ''}
                </span>
              ))}
            </div>
          )}
          {resultData.type === 'ordering' && correctOptions.length > 0 && (
            <div className="ordering-list" style={{ marginBottom: '1rem' }}>
              {correctOptions.map((opt, idx) => (
                <div key={opt.id || idx} className="ordering-item animate-rise">
                  <span className="ordering-badge">#{idx + 1}</span>
                  <span style={{ fontWeight: '800', fontSize: '1.08rem' }}>{opt.option_text}</span>
                </div>
              ))}
            </div>
          )}
          {resultData.type !== 'type_answer' && resultData.type !== 'ordering' && (
            <div className="stat-bar-container" style={{ maxWidth: '850px', width: '100%', margin: '0 auto' }}>
              {stats.map((count, idx) => {
                const matchingOpt = allOptions.find(o => o.color_index === idx);
                if (allOptions.length > 0 && !matchingOpt) return null;
                const shapeObj = SHAPES[idx];
                const ShapeIcon = shapeObj.icon;
                const heightPercent = Math.max((count / maxVal) * 100, 15);
                const isCorrect = !resultData.isPoll && (matchingOpt ? matchingOpt.is_correct : correctOptions.some(o => o.color_index === idx));

                return (
                  <div key={idx} className="stat-bar-column">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.45rem' }}>
                      {isCorrect && (
                        <span style={{
                          background: '#059669', color: '#fff', borderRadius: '50%',
                          width: '22px', height: '22px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '0.8rem', fontWeight: '900'
                        }}>
                          ✓
                        </span>
                      )}
                      <span className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: '900', color: isCorrect ? 'var(--success-text)' : 'var(--text-main)' }}>
                        {count}
                      </span>
                    </div>
                    <div
                      className={`stat-bar-fill ${shapeObj.color}`}
                      style={{
                        height: `${heightPercent}%`,
                        border: isCorrect ? '3px solid var(--text-main)' : 'none',
                        boxShadow: isCorrect ? '0 0 18px rgba(5, 150, 105, 0.5)' : 'none'
                      }}
                    >
                      <ShapeIcon size={26} />
                    </div>
                    {matchingOpt && (
                      <div style={{
                        marginTop: '0.5rem', fontSize: '0.9rem', fontWeight: '700',
                        color: isCorrect ? 'var(--success-text)' : 'var(--text-secondary)',
                        textAlign: 'center', maxWidth: '180px', wordBreak: 'break-word', lineHeight: '1.2'
                      }}>
                        {matchingOpt.option_text}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!resultData.isPoll && correctOptions.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', justifyContent: 'center', marginTop: '1.75rem' }}>
              {correctOptions.map((opt) => (
                <div
                  key={opt.id || opt.option_text}
                  className="animate-pop"
                  style={{
                    background: '#059669', color: '#ffffff',
                    padding: '0.75rem 1.35rem', borderRadius: '14px',
                    display: 'flex', alignItems: 'center', gap: '0.6rem',
                    fontSize: 'clamp(1rem, 3.2vw, 1.25rem)', fontWeight: '900',
                    boxShadow: 'var(--shadow-md)'
                  }}
                >
                  <CheckCircle size={24} />
                  <span>Correct Answer: {opt.option_text}</span>
                </div>
              ))}
            </div>
          )}

          {resultData.explanation && (
            <div className="glass-panel" style={{ maxWidth: '720px', width: '100%', margin: '1.25rem auto 0', padding: '1rem 1.25rem', display: 'flex', alignItems: 'flex-start', gap: '0.75rem', borderLeft: '4px solid var(--brand-primary)' }}>
              <MessageSquare size={20} style={{ color: 'var(--brand-primary)', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--brand-primary-text)', marginBottom: '0.2rem' }}>Explanation</div>
                <div style={{ fontSize: '0.96rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>{resultData.explanation}</div>
              </div>
            </div>
          )}
        </main>

        <footer className="host-footer-bar">
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Step 2 of 3: Answer Reveal • Next: Scoreboard
          </span>
          <button onClick={handleShowLeaderboard} className="btn btn-primary" style={{ padding: '0.65rem 1.65rem', fontSize: '1.05rem' }}>
            <span>Show Scoreboard</span>
            <ArrowRight size={19} />
          </button>
        </footer>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 5: SCOREBOARD
  // ==========================================
  if (gameState === 'leaderboard') {
    const qNum = (currentQuestion?.questionIndex ?? resultData?.questionIndex ?? 0) + 1;
    const totalQ = currentQuestion?.totalQuestions || session.totalQuestions || 1;
    const ht = getQuizThemeProps(session?.quizTheme);

    return (
      <div className={`app-container ${ht.className}`} style={ht.style}>
        <div className="reaction-stage">
          {floatingReactions.map((r) => (
            <div key={r.id} className="reaction-bubble" style={{ left: `${r.leftPct}%` }}>
              <span style={{ fontSize: '1.35rem' }}>{r.emoji}</span>
              <span>{r.senderAvatar} {r.senderName}</span>
            </div>
          ))}
        </div>
        <header className="navbar">
          <div style={{ fontSize: '1.1rem', fontWeight: '900' }}>
            Scoreboard • Q{qNum} / {totalQ}
          </div>

          <div className="navbar-actions">
            <button onClick={() => setShowPlayerModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
              <Users size={15} /> Players ({players.length})
            </button>
            <button onClick={handlePauseQuiz} className="btn btn-secondary" style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem' }}>
              <Pause size={15} /> Pause
            </button>
            <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem' }}>
              <StopCircle size={15} /> Stop
            </button>
            {isLastQuestion ? (
              <button onClick={handleShowPodium} className="btn btn-primary" style={{ padding: '0.55rem 1.5rem', fontSize: '1rem' }}>
                <Trophy size={18} /> Show Final Leaderboard
              </button>
            ) : (
              <button onClick={handleNextQuestion} className="btn btn-primary" style={{ padding: '0.55rem 1.5rem', fontSize: '1rem' }}>
                <span>Next Question</span>
                <ArrowRight size={18} />
              </button>
            )}
            <ThemeToggle />
            <SoundToggle />
          </div>
        </header>

        <main style={{ flex: 1, padding: '1.5rem 1.25rem', maxWidth: '800px', width: '100%', margin: '0 auto' }}>
          <h1 style={{ fontSize: 'clamp(1.75rem, 5vw, 2.35rem)', fontWeight: '900', textAlign: 'center', marginBottom: '0.3rem' }}>
            Scoreboard
          </h1>
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
            {isLastQuestion ? 'All questions complete — ready for the Final Leaderboard!' : `Top standings after Question ${qNum} of ${totalQ}`}
          </p>

          {leaderboard.length === 0 ? (
            <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No scores recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {leaderboard.map((p, idx) => (
                <div
                  key={p.id}
                  className="glass-panel leaderboard-row-anim"
                  style={{
                    animationDelay: `${idx * 0.06}s`,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '1.1rem 1.5rem',
                    border: idx === 0 ? '2px solid var(--brand-gold)' : '1px solid var(--border-subtle)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div style={{
                      width: '38px', height: '38px', borderRadius: '50%',
                      background: idx === 0 ? '#fbbf24' : idx === 1 ? '#cbd5e1' : idx === 2 ? '#fb923c' : 'var(--bg-surface-muted)',
                      color: idx <= 2 ? '#0f172a' : 'var(--text-main)', fontWeight: '900', fontSize: '1.05rem',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      {idx + 1}
                    </div>
                    <span style={{ fontSize: '1.35rem' }}>{p.avatar || '🎯'}</span>
                    <span style={{ fontSize: '1.25rem', fontWeight: '800' }}>{p.nickname}</span>
                    {p.rankDelta > 0 && <span className="rank-delta up">▲ +{p.rankDelta}</span>}
                    {p.rankDelta < 0 && <span className="rank-delta down">▼ {p.rankDelta}</span>}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    {p.streak > 1 && <span className="streak-badge"><Flame size={14} /> {p.streak}</span>}
                    <span className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: '900', color: 'var(--brand-primary-text)' }}>
                      <AnimatedNumber value={p.score || 0} />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>

        <footer className="host-footer-bar">
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            {isLastQuestion
              ? 'All questions complete! Show the Final Leaderboard.'
              : `Step 3 of 3: Scoreboard • ${totalQ - qNum} question${totalQ - qNum === 1 ? '' : 's'} left`}
          </span>
          {isLastQuestion ? (
            <button onClick={handleShowPodium} className="btn btn-primary" style={{ padding: '0.65rem 1.75rem', fontSize: '1.08rem' }}>
              <Trophy size={19} /> Show Final Leaderboard
            </button>
          ) : (
            <button onClick={handleNextQuestion} className="btn btn-primary" style={{ padding: '0.65rem 1.75rem', fontSize: '1.08rem' }}>
              <span>Next Question</span>
              <ArrowRight size={19} />
            </button>
          )}
        </footer>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 5.5: QUIZ PAUSED
  // ==========================================
  if (gameState === 'paused') {
    return (
      <div className="app-container" style={{ justifyContent: 'space-between' }}>
        <header className="navbar">
          <div>
            <div style={{ fontSize: '0.76rem', color: 'var(--warning-text)', textTransform: 'uppercase', fontWeight: '800' }}>Quiz Paused</div>
            <h2 style={{ fontSize: 'clamp(1.1rem, 3.2vw, 1.5rem)', fontWeight: '900' }}>{session.title}</h2>
          </div>
          <div className="navbar-actions">
            <button onClick={() => setShowQrModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
              <QrCode size={15} /> PIN: {session?.pin}
            </button>
            <button onClick={() => setShowPlayerModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}>
              <Users size={15} /> Players ({players.length})
            </button>
            <ThemeToggle />
            <SoundToggle />
          </div>
        </header>

        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', textAlign: 'center' }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '500px', width: '100%' }}>
            <div style={{
              width: '72px', height: '72px', borderRadius: '50%', background: 'var(--warning-bg)',
              border: '2px solid var(--warning-border)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1.25rem', color: 'var(--warning-text)'
            }}>
              <Pause size={36} />
            </div>
            <h1 style={{ fontSize: '1.85rem', fontWeight: '900', marginBottom: '0.5rem' }}>Quiz Paused</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', lineHeight: '1.5', marginBottom: '1.35rem' }}>
              All scores and answers are saved safely. Resume now, stop early, or return to your dashboard to continue later.
            </p>
            {pausedInfo && (
              <div style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', padding: '0.8rem', borderRadius: '10px', marginBottom: '1.35rem', fontSize: '0.88rem' }}>
                PIN: <strong>{session.pin}</strong> • Slide <strong>{Math.max(1, (pausedInfo.currentQIndex ?? 0) + 1)}</strong> of <strong>{pausedInfo.totalQuestions || session.totalQuestions}</strong>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              <button onClick={handleResumeQuiz} className="btn btn-primary" style={{ width: '100%', padding: '0.82rem' }}>
                <Play size={17} fill="currentColor" /> Resume Quiz
              </button>
              <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ width: '100%', padding: '0.78rem' }}>
                <StopCircle size={17} /> Stop Quiz & Show Final Leaderboard
              </button>
              <button onClick={() => { window.location.hash = '#/admin'; }} className="btn btn-secondary" style={{ width: '100%', padding: '0.78rem' }}>
                Save & Back to Dashboard
              </button>
            </div>
          </div>
        </main>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 6: FINAL LEADERBOARD & PODIUM
  // ==========================================
  if (gameState === 'podium' && podiumData) {
    const podium = podiumData.podium || [];
    const finalList = Array.isArray(podiumData.leaderboard) && podiumData.leaderboard.length > 0
      ? podiumData.leaderboard
      : podium.map((p, idx) => ({ ...p, rank: idx + 1, streak: 0 }));
    const first = podium[0];
    const second = podium[1];
    const third = podium[2];
    const ht = getQuizThemeProps(session?.quizTheme);

    return (
      <div className={`app-container ${ht.className}`} style={{ ...ht.style, alignItems: 'center', justifyContent: 'space-between', padding: '1rem', gap: '1.25rem' }}>
        <header className="navbar" style={{ width: '100%', borderRadius: '14px' }}>
          <div className="brand-logo">
            <span className="brand-mark">PS</span>
            <span>PS SkillSift</span>
            <span className="brand-badge">Final Leaderboard</span>
          </div>

          <div className="navbar-actions">
            <button onClick={() => setShowPlayerModal(true)} className="btn btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.86rem' }}>
              <Users size={15} /> Players ({players.length})
            </button>
            <ThemeToggle />
            <SoundToggle />
            <button
              onClick={() => {
                if (socketRef.current) socketRef.current.emit('host-close-podium', { sessionId });
                window.location.hash = '#/admin';
              }}
              className="btn btn-primary"
              style={{ padding: '0.55rem 1.35rem' }}
            >
              Back to Dashboard
            </button>
          </div>
        </header>

        <div style={{ textAlign: 'center', padding: '0.25rem' }}>
          <h1 className="shimmer-text" style={{ fontSize: 'clamp(1.85rem, 5.5vw, 2.9rem)', fontWeight: '900', marginBottom: '0.35rem' }}>
            <span className="crown-bob">👑</span> Final Leaderboard &amp; Podium
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem' }}>
            {podiumData.quizTitle} • {podiumData.totalPlayers} Total Players
          </p>
        </div>

        <div className="podium-container">
          <div className="podium-step podium-step-2">
            <div style={{ padding: '0.9rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.85rem' }}>{second?.avatar || '🥈'}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: '800' }}>{second?.nickname || '-'}</div>
              <div className="tabular-nums" style={{ fontSize: '1rem', fontWeight: '900' }}><AnimatedNumber value={second?.score || 0} suffix=" pts" /></div>
            </div>
            <div style={{ marginTop: 'auto', marginBottom: '1.25rem', fontSize: '2.35rem', fontWeight: '900' }}>2</div>
          </div>

          <div className="podium-step podium-step-1">
            <div style={{ padding: '0.9rem', textAlign: 'center' }}>
              <div className="crown-bob" style={{ fontSize: '2.5rem' }}>{first?.avatar || '👑'}</div>
              <div style={{ fontSize: '1.35rem', fontWeight: '900' }}>{first?.nickname || '-'}</div>
              <div className="tabular-nums" style={{ fontSize: '1.15rem', fontWeight: '900' }}><AnimatedNumber value={first?.score || 0} suffix=" pts" /></div>
            </div>
            <div style={{ marginTop: 'auto', marginBottom: '1.25rem', fontSize: '2.75rem', fontWeight: '900' }}>1</div>
          </div>

          <div className="podium-step podium-step-3">
            <div style={{ padding: '0.9rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.85rem' }}>{third?.avatar || '🥉'}</div>
              <div style={{ fontSize: '1.1rem', fontWeight: '800' }}>{third?.nickname || '-'}</div>
              <div className="tabular-nums" style={{ fontSize: '0.95rem', fontWeight: '900' }}><AnimatedNumber value={third?.score || 0} suffix=" pts" /></div>
            </div>
            <div style={{ marginTop: 'auto', marginBottom: '1.25rem', fontSize: '2.1rem', fontWeight: '900' }}>3</div>
          </div>
        </div>

        {finalList.length > 0 && (
          <div className="glass-panel" style={{ width: '100%', maxWidth: '800px', padding: '1.25rem 1.5rem' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: '900', color: 'var(--brand-primary-text)', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Trophy size={18} /> Full Final Leaderboard
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '300px', overflowY: 'auto' }}>
              {finalList.map((p, idx) => (
                <div
                  key={p.id || idx}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0.7rem 0.95rem', borderRadius: '10px',
                    background: idx === 0 ? 'var(--warning-bg)' : 'var(--bg-surface-subtle)',
                    border: `1px solid ${idx === 0 ? 'var(--warning-border)' : 'var(--border-subtle)'}`
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span className="tabular-nums" style={{ fontWeight: '900', width: '32px', color: idx < 3 ? 'var(--brand-gold)' : 'var(--text-muted)' }}>
                      #{p.rank || idx + 1}
                    </span>
                    <span style={{ fontSize: '1.2rem' }}>{p.avatar || '🎯'}</span>
                    <span style={{ fontWeight: '800', fontSize: '1rem' }}>{p.nickname}</span>
                  </div>
                  <span className="tabular-nums" style={{ fontWeight: '900', color: 'var(--brand-primary-text)', fontSize: '1.05rem' }}>
                    {p.score} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  return (
    <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
      <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>Synchronizing live quiz stage...</p>
    </div>
  );
}
