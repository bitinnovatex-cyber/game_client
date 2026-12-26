import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import { apiFetch, getSocket, getParticipantJoinUrl, getBaseDomain, getToken } from '../api';
import sound from '../soundEngine';
import SoundToggle from '../components/SoundToggle';
import { 
  Users, 
  Play, 
  SkipForward, 
  ArrowRight, 
  Trophy, 
  Flame, 
  Timer, 
  CheckCircle, 
  X, 
  Sparkles,
  Triangle,
  Diamond,
  Circle,
  Square,
  BarChart2,
  UserX,
  Search,
  QrCode,
  Copy,
  Check,
  ExternalLink,
  Lock,
  Unlock,
  Pause,
  StopCircle
} from 'lucide-react';

const SHAPES = [
  { icon: Triangle, color: 'color-red', label: 'Red Triangle', bg: '#e21b3c' },
  { icon: Diamond, color: 'color-blue', label: 'Blue Diamond', bg: '#1368ce' },
  { icon: Circle, color: 'color-yellow', label: 'Yellow Circle', bg: '#d89e00' },
  { icon: Square, color: 'color-green', label: 'Green Square', bg: '#26890c' }
];

export default function AdminHostLive({ sessionId }) {
  const [session, setSession] = useState(null);
  const [gameState, setGameState] = useState('lobby'); // 'lobby' | 'intro' | 'question' | 'result' | 'leaderboard' | 'podium'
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

  // QR Code & Join Link state
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Players Management Modal state (available at all stages)
  const [showPlayerModal, setShowPlayerModal] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');

  const socketRef = useRef(null);
  const localTimerRef = useRef(null);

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
        color: {
          dark: '#130338',
          light: '#ffffff'
        },
        errorCorrectionLevel: 'M'
      }).then(dataUri => {
        setQrCodeUrl(dataUri);
      }).catch(err => {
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

  useEffect(() => {
    let cancelled = false;
    clearLocalTimer();
    setSession(null);
    setGameState('lobby');
    setPlayers([]);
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
    const socket = getSocket();
    socketRef.current = socket;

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
      // Join room as Host (also runs on reconnect so host never loses room membership)
      socket.emit('host-join', { sessionId, token: getToken() }, (res) => {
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
          if (res.game.resultData) {
            setResultData(res.game.resultData);
          }
          if (Array.isArray(res.game.leaderboard)) {
            setLeaderboard(res.game.leaderboard);
          }
          if (res.game.podiumData) {
            setPodiumData(res.game.podiumData);
          }
        } else {
          alert(res?.error || 'Could not connect to session as host');
          window.location.hash = '#/admin';
        }
      });
    };

    const onLobbyUpdate = (data) => {
      if (!isForThisSession(data)) return;
      if (data.players) {
        setPlayers(data.players);
      }
      setSession(prev => prev ? ({
        ...prev,
        pin: data.pin || prev.pin,
        title: data.quizTitle || prev.title
      }) : prev);
    };

    const onQuestionIntro = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      setGameState('intro');
      setCurrentQuestion(data);
      setAnsweredCount(0);
      setResultData(null);
      sound.playSelect();
    };

    const onIntroTick = () => {
      sound.playTick();
    };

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
      if (data.answeredCount !== undefined) {
        setAnsweredCount(data.answeredCount);
      }
      if (data.timeLeft <= 0) {
        clearLocalTimer();
      }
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
      confetti({
        particleCount: 200,
        spread: 100,
        origin: { y: 0.6 }
      });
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

    const onGameEnded = (data) => {
      if (!isForThisSession(data)) return;
      clearLocalTimer();
      window.location.hash = '#/admin';
    };

    socket.on('connect', handleConnect);
    if (socket.connected) {
      handleConnect();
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
    socket.on('game-ended', onGameEnded);

    return () => {
      cancelled = true;
      clearLocalTimer();
      socket.emit('leave-session');
      socket.off('connect', handleConnect);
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
      socket.off('game-ended', onGameEnded);
    };
  }, [sessionId]);

  // Host Controls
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
      if (res && res.success) {
        setIsLocked(!!res.isLocked);
      }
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
    if (window.confirm('Stop the quiz now and show the final podium based on current scores?')) {
      sound.playFanfare();
      socketRef.current.emit('host-stop-quiz', { sessionId });
    }
  };

  const handleEndSession = async () => {
    if (confirm('Are you sure you want to end this game session?')) {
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

  // Universal Player Management Modal (Callable from any stage)
  const renderPlayerModal = () => {
    if (!showPlayerModal) return null;
    return (
      <div style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem'
      }}>
        <div className="glass-panel animate-pop" style={{
          maxWidth: '560px', width: '100%', maxHeight: '85vh', background: '#1c0842',
          display: 'flex', flexDirection: 'column', padding: '1.75rem', overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Users size={22} color="#ffda6b" />
              <h3 style={{ fontSize: '1.35rem', fontWeight: '900' }}>Manage Players ({players.length})</h3>
            </div>
            <button
              onClick={() => setShowPlayerModal(false)}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
            >
              <X size={22} />
            </button>
          </div>

          <div style={{ position: 'relative', marginBottom: '1rem' }}>
            <Search size={18} color="rgba(255,255,255,0.4)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder="Search player nickname..."
              className="form-input"
              style={{ paddingLeft: '2.5rem', fontSize: '0.95rem' }}
            />
          </div>

          <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.6rem', paddingRight: '0.3rem' }}>
            {filteredPlayers.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                {players.length === 0 ? 'No players have joined yet.' : `No players found matching "${playerSearch}"`}
              </div>
            ) : (
              filteredPlayers.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.75rem 1rem',
                    background: 'rgba(255,255,255,0.08)',
                    borderRadius: '10px',
                    border: '1px solid rgba(255,255,255,0.1)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{
                      width: '34px', height: '34px', borderRadius: '50%', background: 'linear-gradient(135deg, #1368ce, #46178f)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '0.9rem'
                    }}>
                      {p.nickname.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontWeight: '800', fontSize: '1.05rem' }}>{p.nickname}</div>
                      <div style={{ fontSize: '0.75rem', color: '#ffda6b' }}>Score: {p.score || 0} pts</div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleKickPlayer(p.id, p.nickname)}
                    className="btn btn-danger"
                    style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem', borderRadius: '6px' }}
                    title={`Kick ${p.nickname}`}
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

  // Standalone QR Code Modal (can be summoned at any stage, e.g. for late joiners)
  const renderQrModal = () => {
    if (!showQrModal) return null;
    return (
      <div style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1rem'
      }}>
        <div className="glass-panel animate-pop" style={{
          maxWidth: '520px', width: '100%', background: '#1c0842', padding: '2rem', textAlign: 'center', position: 'relative',
          border: '2px solid rgba(255,255,255,0.2)', borderRadius: '24px'
        }}>
          <button
            onClick={() => setShowQrModal(false)}
            style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
          >
            <X size={24} />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
            <QrCode size={26} color="#ffda6b" />
            <h3 style={{ fontSize: '1.6rem', fontWeight: '900' }}>Join Live Quiz</h3>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '1.25rem' }}>
            Scan with smartphone camera to jump straight into the game!
          </p>

          {qrCodeUrl && (
            <div style={{
              display: 'inline-block',
              padding: '12px',
              background: '#ffffff',
              borderRadius: '20px',
              boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
              marginBottom: '1.25rem'
            }}>
              <img src={qrCodeUrl} alt="Join QR Code" style={{ width: '250px', height: '250px', display: 'block', borderRadius: '10px' }} />
            </div>
          )}

          <div style={{
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: '14px',
            padding: '0.9rem',
            marginBottom: '1.25rem'
          }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '800', marginBottom: '0.2rem' }}>
              GAME PIN
            </div>
            <div style={{ fontSize: '2.5rem', fontWeight: '900', color: '#ffda6b', letterSpacing: '5px' }}>
              {session?.pin}
            </div>
            <div style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.7)', marginTop: '0.35rem', wordBreak: 'break-all' }}>
              {joinUrl}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
            <button
              onClick={handleCopyLink}
              className="btn btn-primary"
              style={{ padding: '0.65rem 1.4rem', fontSize: '0.95rem' }}
            >
              {copiedLink ? <Check size={16} color="#4ade80" /> : <Copy size={16} />}
              <span>{copiedLink ? 'Link Copied!' : 'Copy Direct Link'}</span>
            </button>
            <button
              onClick={() => setShowQrModal(false)}
              className="btn btn-secondary"
              style={{ padding: '0.65rem 1.4rem', fontSize: '0.95rem' }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!session) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.2rem' }}>Connecting to live session...</p>
      </div>
    );
  }

  // ==========================================
  // STAGE 1: LOBBY
  // ==========================================
  if (gameState === 'lobby') {
    return (
      <div className="app-container" style={{ justifyContent: 'space-between' }}>
        <header className="navbar">
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '800' }}>Hosting Quiz</div>
            <h2 style={{ fontSize: 'clamp(1.15rem, 3.5vw, 1.6rem)', fontWeight: '900' }}>{session.title}</h2>
          </div>

          <div className="navbar-actions">
            <button
              onClick={handleCopyLink}
              className="btn btn-secondary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
              title="Copy join link to clipboard"
            >
              {copiedLink ? <Check size={16} color="#4ade80" /> : <Copy size={16} />}
              <span>{copiedLink ? 'Link Copied!' : 'Copy Link'}</span>
            </button>
            <button
              onClick={handleToggleLock}
              className="btn btn-secondary"
              style={{
                padding: '0.5rem 1rem',
                fontSize: '0.85rem',
                borderColor: isLocked ? '#e21b3c' : undefined,
                color: isLocked ? '#ff99aa' : undefined
              }}
              title={isLocked ? 'Unlock lobby to allow new players' : 'Lock lobby to block new players'}
            >
              {isLocked ? <Lock size={16} /> : <Unlock size={16} />}
              <span>{isLocked ? 'Lobby Locked' : 'Lock Lobby'}</span>
            </button>
            <button
              onClick={() => setShowPlayerModal(true)}
              className="btn btn-secondary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
            >
              <Users size={16} /> Players ({players.length})
            </button>
            <SoundToggle />
            <button onClick={handleEndSession} className="btn btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
              <X size={16} /> Cancel Game
            </button>
          </div>
        </header>

        {/* Projector-Optimized Dual Presentation: QR Code + Big Game PIN */}
        <div className="host-lobby-presentation">
          {/* QR Code Presentation Box */}
          <div className="glass-panel animate-pop" style={{
            padding: '1.25rem',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            background: 'rgba(255,255,255,0.08)',
            border: '2px solid rgba(255,255,255,0.2)',
            boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
            borderRadius: '24px',
            maxWidth: '100%'
          }}>
            <div style={{ fontSize: '1rem', fontWeight: '800', color: '#ffda6b', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <QrCode size={22} />
              <span>SCAN TO JOIN INSTANTLY</span>
            </div>

            {qrCodeUrl ? (
              <div style={{
                background: '#ffffff',
                padding: '10px',
                borderRadius: '16px',
                boxShadow: '0 8px 30px rgba(0,0,0,0.3)',
                display: 'inline-block'
              }}>
                <img
                  src={qrCodeUrl}
                  alt="Scan to join quiz"
                  style={{ width: 'min(220px, 55vw)', height: 'auto', display: 'block', borderRadius: '8px' }}
                />
              </div>
            ) : (
              <div style={{ width: '200px', height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                Generating QR...
              </div>
            )}

            <div style={{ marginTop: '0.75rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Scan with phone camera
            </div>
          </div>

          {/* Big PIN & Direct Link Details */}
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', maxWidth: '420px' }}>
            <div style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
              Or join on your browser with Game PIN:
            </div>

            <div className="animate-pop host-pin-box">
              {session.pin}
            </div>

            <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                onClick={handleCopyLink}
                className="btn btn-secondary"
                style={{ padding: '0.5rem 1.25rem', fontSize: '0.9rem' }}
                title="Copy direct join link to clipboard"
              >
                {copiedLink ? <Check size={16} color="#4ade80" /> : <Copy size={16} />}
                <span>{copiedLink ? 'Link Copied!' : 'Copy Direct Link'}</span>
              </button>
            </div>

            <div style={{ marginTop: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', fontSize: '1.35rem', fontWeight: '800', color: '#ffda6b' }}>
              <Users size={26} />
              <span>{players.length} Students Joined</span>
            </div>
          </div>
        </div>

        {/* Joined Players Grid with Kick Controls - Optimized for up to 1000 players */}
        <main style={{ flex: 1, padding: '1rem 1.25rem', overflowY: 'auto' }}>
          {players.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)', fontSize: '1.2rem', marginTop: '1.5rem' }}>
              Waiting for participants to scan QR code or enter PIN...
            </div>
          ) : (
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.85rem',
              justifyContent: 'center',
              alignItems: 'center',
              maxWidth: '1200px',
              margin: '0 auto'
            }}>
              {players.slice(0, 60).map((p) => (
                <div
                  key={p.id}
                  className="animate-pop"
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    backdropFilter: 'blur(8px)',
                    border: '1px solid rgba(255,255,255,0.25)',
                    padding: '0.5rem 1.15rem',
                    borderRadius: '25px',
                    fontSize: '1.15rem',
                    fontWeight: '800',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    boxShadow: 'var(--shadow-sm)'
                  }}
                >
                  <span>{p.nickname}</span>
                  <button
                    onClick={() => handleKickPlayer(p.id, p.nickname)}
                    style={{
                      background: 'rgba(226, 27, 60, 0.4)',
                      border: 'none',
                      borderRadius: '50%',
                      width: '24px',
                      height: '24px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffaaaa',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    title={`Kick ${p.nickname}`}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}

              {players.length > 60 && (
                <div style={{
                  background: 'rgba(255, 218, 107, 0.2)',
                  border: '1px solid rgba(255, 218, 107, 0.4)',
                  padding: '0.5rem 1.25rem',
                  borderRadius: '25px',
                  fontSize: '1.1rem',
                  fontWeight: '800',
                  color: '#ffda6b'
                }}>
                  + {players.length - 60} more students joined
                </div>
              )}
            </div>
          )}
        </main>

        {/* Footer with Start Quiz Button */}
        <footer style={{
          padding: '1rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'rgba(0,0,0,0.3)',
          borderTop: '1px solid var(--card-border)'
        }}>
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            {players.length === 0
              ? 'Waiting for students to join (or start now and let late joiners scan the QR code).'
              : `${players.length} participant${players.length === 1 ? '' : 's'} ready • ${session.totalQuestions || 0} question${(session.totalQuestions || 0) === 1 ? '' : 's'}`}
          </span>
          <button
            onClick={handleStartQuiz}
            className="btn btn-primary"
            style={{
              fontSize: 'clamp(1.05rem, 3.5vw, 1.4rem)',
              padding: '0.85rem 2rem'
            }}
          >
            <Play size={24} fill="#25076b" /> Start Quiz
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
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '1.5rem' }}>
        <div className="animate-pop">
          <div style={{ fontSize: 'clamp(1rem, 3vw, 1.4rem)', fontWeight: '800', color: '#ffda6b', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem' }}>
            Question {(currentQuestion?.questionIndex ?? 0) + 1} of {currentQuestion?.totalQuestions || session.totalQuestions || 1}
          </div>
          <h1 style={{ fontSize: 'clamp(1.75rem, 6vw, 3.5rem)', fontWeight: '900', maxWidth: '850px', lineHeight: '1.3' }}>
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

    return (
      <div className="app-container">
        {/* Top Bar with Late-Join QR Access */}
        <header className="navbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ fontSize: '1.15rem', fontWeight: '900' }}>
              Question {(currentQuestion.questionIndex ?? 0) + 1} / {currentQuestion.totalQuestions || session.totalQuestions || 1}
            </span>
          </div>

          <div className="navbar-actions">
            <button
              onClick={() => setShowQrModal(true)}
              className="btn btn-secondary"
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
              title="Show QR Code and PIN for late joiners"
            >
              <QrCode size={16} /> QR / PIN: {session?.pin}
            </button>

            <button
              onClick={() => setShowPlayerModal(true)}
              className="btn btn-secondary"
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
            >
              <Users size={16} /> Players ({players.length})
            </button>

            <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#ffda6b' }}>
              Answers: <strong>{answeredCount}</strong> / {players.length}
            </div>

            <button onClick={handleSkipQuestion} className="btn btn-primary" style={{ padding: '0.5rem 1.15rem', fontSize: '0.9rem' }}>
              <SkipForward size={16} /> Show Answer
            </button>
            <button onClick={handlePauseQuiz} className="btn btn-secondary" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem', color: '#ffda6b' }}>
              <Pause size={15} /> Pause
            </button>
            <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
              <StopCircle size={15} /> Stop Quiz
            </button>
            <SoundToggle />
          </div>
        </header>

        {/* Question Prompt */}
        <div style={{ padding: '1rem 1rem 0.5rem', textAlign: 'center' }}>
          <div className="glass-panel modal-panel" style={{ maxWidth: '1000px', margin: '0 auto' }}>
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

        {/* Central Timer & Answers Count */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '1rem 0' }}>
          <div style={{
            width: '90px',
            height: '90px',
            borderRadius: '50%',
            background: timeLeft <= 5 ? '#e21b3c' : '#1368ce',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '2.5rem',
            fontWeight: '900',
            color: '#fff',
            boxShadow: 'var(--shadow-lg)'
          }}>
            {timeLeft}
          </div>
        </div>

        {/* 4 Colored Options Cards Display */}
        <main className="host-main-pad">
          <div className="answers-grid" style={{ maxWidth: '1100px', margin: '0 auto' }}>
            {options.map((opt, idx) => {
              const shapeObj = SHAPES[opt.color_index !== undefined ? opt.color_index : idx % 4];
              const ShapeIcon = shapeObj.icon;

              return (
                <div
                  key={opt.id || idx}
                  className={`answer-card ${shapeObj.color}`}
                  style={{
                    padding: '1.25rem 1.5rem',
                    fontSize: 'clamp(1rem, 3.2vw, 1.4rem)',
                    fontWeight: '800',
                    cursor: 'default'
                  }}
                >
                  <div className="answer-shape-icon">
                    <ShapeIcon size={34} strokeWidth={2.5} />
                  </div>
                  <span style={{ wordBreak: 'break-word' }}>{opt.option_text}</span>
                </div>
              );
            })}
          </div>
        </main>

        <footer style={{
          padding: '0.85rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'rgba(0,0,0,0.3)',
          borderTop: '1px solid var(--card-border)'
        }}>
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Step 1 of 3: Question • Waiting for answers ({answeredCount}/{players.length})
          </span>
          <button onClick={handleSkipQuestion} className="btn btn-primary" style={{ padding: '0.65rem 1.65rem', fontSize: '1.05rem' }}>
            <SkipForward size={18} />
            <span>Skip Timer & Show Answer</span>
          </button>
        </footer>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 4: QUESTION ANSWER REVEAL (BAR CHART)
  // ==========================================
  if (gameState === 'result' && resultData) {
    const stats = resultData.answerStats || [0, 0, 0, 0];
    const maxVal = Math.max(...stats, 1);
    const correctOptions = resultData.correctOptions || [];
    const allOptions = resultData.options || [];

    return (
      <div className="app-container">
        <header className="navbar">
          <div style={{ fontSize: '1.15rem', fontWeight: '900' }}>
            Question {(resultData.questionIndex ?? 0) + 1} Answer
          </div>

          <div className="navbar-actions">
            <button
              onClick={() => setShowPlayerModal(true)}
              className="btn btn-secondary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
            >
              <Users size={16} /> Players ({players.length})
            </button>
            <button onClick={handlePauseQuiz} className="btn btn-secondary" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem', color: '#ffda6b' }}>
              <Pause size={15} /> Pause
            </button>
            <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
              <StopCircle size={15} /> Stop Quiz
            </button>
            <button onClick={handleShowLeaderboard} className="btn btn-primary" style={{ padding: '0.65rem 1.75rem', fontSize: '1.1rem' }}>
              <span>Show Scoreboard</span>
              <ArrowRight size={20} />
            </button>
            <SoundToggle />
          </div>
        </header>

        <div style={{ padding: '1rem', textAlign: 'center' }}>
          <h2 style={{ fontSize: 'clamp(1.2rem, 3.8vw, 1.6rem)', fontWeight: '800', maxWidth: '850px', margin: '0 auto' }}>
            {resultData.questionText}
          </h2>
        </div>

        {/* Answer Distribution Bar Chart */}
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '1rem' }}>
          <div className="stat-bar-container" style={{ maxWidth: '850px', width: '100%', margin: '0 auto' }}>
            {stats.map((count, idx) => {
              const matchingOpt = allOptions.find(o => o.color_index === idx);
              if (allOptions.length > 0 && !matchingOpt) return null;
              const shapeObj = SHAPES[idx];
              const ShapeIcon = shapeObj.icon;
              const heightPercent = Math.max((count / maxVal) * 100, 15);
              const isCorrect = matchingOpt ? matchingOpt.is_correct : correctOptions.some(o => o.color_index === idx);

              return (
                <div key={idx} className="stat-bar-column">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.5rem' }}>
                    {isCorrect && (
                      <span style={{
                        background: '#26890c',
                        color: '#fff',
                        borderRadius: '50%',
                        width: '22px',
                        height: '22px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.8rem',
                        fontWeight: '900',
                        boxShadow: '0 0 10px rgba(38,137,12,0.8)'
                      }}>
                        ✓
                      </span>
                    )}
                    <span style={{ fontSize: '1.3rem', fontWeight: '900', color: isCorrect ? '#4ade80' : '#fff' }}>
                      {count}
                    </span>
                  </div>
                  <div
                    className={`stat-bar-fill ${shapeObj.color}`}
                    style={{
                      height: `${heightPercent}%`,
                      border: isCorrect ? '3px solid #ffffff' : 'none',
                      boxShadow: isCorrect ? '0 0 20px rgba(74, 222, 128, 0.6)' : 'none'
                    }}
                  >
                    <ShapeIcon size={28} />
                  </div>
                  {matchingOpt && (
                    <div style={{
                      marginTop: '0.6rem',
                      fontSize: '0.95rem',
                      fontWeight: '700',
                      color: isCorrect ? '#4ade80' : 'rgba(255,255,255,0.9)',
                      textAlign: 'center',
                      maxWidth: '180px',
                      wordBreak: 'break-word',
                      lineHeight: '1.2'
                    }}>
                      {matchingOpt.option_text}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Correct Answers Revealed */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'center', marginTop: '2.5rem' }}>
            {correctOptions.map((opt) => (
              <div
                key={opt.id}
                className="animate-pop"
                style={{
                  background: '#26890c',
                  border: '2px solid #ffffff',
                  padding: '0.75rem 1.25rem',
                  borderRadius: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  fontSize: 'clamp(1rem, 3.5vw, 1.35rem)',
                  fontWeight: '900',
                  boxShadow: '0 0 25px rgba(38, 137, 12, 0.7)'
                }}
              >
                <CheckCircle size={28} />
                <span>Correct Answer: {opt.option_text}</span>
              </div>
            ))}
          </div>
        </main>

        <footer style={{
          padding: '0.85rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'rgba(0,0,0,0.3)',
          borderTop: '1px solid var(--card-border)'
        }}>
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Step 2 of 3: Answer Reveal • Next: Scoreboard
          </span>
          <button onClick={handleShowLeaderboard} className="btn btn-primary" style={{ padding: '0.65rem 1.75rem', fontSize: '1.1rem' }}>
            <span>Show Scoreboard</span>
            <ArrowRight size={20} />
          </button>
        </footer>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 5: SCOREBOARD (BETWEEN QUESTIONS)
  // ==========================================
  if (gameState === 'leaderboard') {
    const qNum = (currentQuestion?.questionIndex ?? resultData?.questionIndex ?? 0) + 1;
    const totalQ = currentQuestion?.totalQuestions || session.totalQuestions || 1;

    return (
      <div className="app-container">
        <header className="navbar">
          <div style={{ fontSize: '1.15rem', fontWeight: '900' }}>
            Scoreboard • Q{qNum} / {totalQ}
          </div>

          <div className="navbar-actions">
            <button
              onClick={() => setShowPlayerModal(true)}
              className="btn btn-secondary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
            >
              <Users size={16} /> Players ({players.length})
            </button>
            <button onClick={handlePauseQuiz} className="btn btn-secondary" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem', color: '#ffda6b' }}>
              <Pause size={15} /> Pause
            </button>
            <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
              <StopCircle size={15} /> Stop Quiz
            </button>
            {isLastQuestion ? (
              <button onClick={handleShowPodium} className="btn btn-primary" style={{ padding: '0.65rem 2rem', fontSize: '1.15rem' }}>
                <Trophy size={20} /> Show Final Leaderboard
              </button>
            ) : (
              <button onClick={handleNextQuestion} className="btn btn-primary" style={{ padding: '0.65rem 2rem', fontSize: '1.15rem' }}>
                <span>Next Question</span>
                <ArrowRight size={20} />
              </button>
            )}
            <SoundToggle />
          </div>
        </header>

        <main style={{ flex: 1, padding: '1.25rem', maxWidth: '800px', width: '100%', margin: '0 auto' }}>
          <h1 style={{ fontSize: 'clamp(1.75rem, 5vw, 2.5rem)', fontWeight: '900', textAlign: 'center', marginBottom: '0.35rem' }}>
            Scoreboard
          </h1>
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
            {isLastQuestion ? 'All questions complete — ready for Final Leaderboard!' : `Top standings after Question ${qNum} of ${totalQ}`}
          </p>

          {leaderboard.length === 0 ? (
            <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No scores recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {leaderboard.map((p, idx) => (
                <div
                  key={p.id}
                  className="glass-panel animate-pop"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '1.25rem 2rem',
                    border: idx === 0 ? '2px solid #ffd700' : '1px solid var(--card-border)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
                    <div style={{
                      width: '42px', height: '42px', borderRadius: '50%',
                      background: idx === 0 ? '#ffd700' : idx === 1 ? '#c0c0c0' : idx === 2 ? '#cd7f32' : 'rgba(255,255,255,0.2)',
                      color: idx <= 2 ? '#111' : '#fff', fontWeight: '900', fontSize: '1.2rem',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      {idx + 1}
                    </div>
                    <span style={{ fontSize: '1.4rem', fontWeight: '800' }}>
                      {p.nickname}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
                    {p.streak > 1 && (
                      <span className="streak-badge"><Flame size={14} /> Streak {p.streak}</span>
                    )}
                    <span style={{ fontSize: '1.6rem', fontWeight: '900', color: '#ffda6b' }}>
                      {p.score}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>

        <footer style={{
          padding: '0.85rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'rgba(0,0,0,0.3)',
          borderTop: '1px solid var(--card-border)'
        }}>
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            {isLastQuestion
              ? 'All questions answered! View the final leaderboard & podium.'
              : `Step 3 of 3: Scoreboard • ${totalQ - qNum} question${totalQ - qNum === 1 ? '' : 's'} remaining`}
          </span>
          {isLastQuestion ? (
            <button onClick={handleShowPodium} className="btn btn-primary" style={{ padding: '0.65rem 2rem', fontSize: '1.15rem' }}>
              <Trophy size={20} /> Show Final Leaderboard
            </button>
          ) : (
            <button onClick={handleNextQuestion} className="btn btn-primary" style={{ padding: '0.65rem 2rem', fontSize: '1.15rem' }}>
              <span>Next Question</span>
              <ArrowRight size={20} />
            </button>
          )}
        </footer>

        {renderPlayerModal()}
        {renderQrModal()}
      </div>
    );
  }

  // ==========================================
  // STAGE 5.5: QUIZ PAUSED (SAVED IN DB)
  // ==========================================
  if (gameState === 'paused') {
    return (
      <div className="app-container" style={{ justifyContent: 'space-between' }}>
        <header className="navbar">
          <div>
            <div style={{ fontSize: '0.8rem', color: '#ffda6b', textTransform: 'uppercase', fontWeight: '800' }}>Quiz Paused</div>
            <h2 style={{ fontSize: 'clamp(1.15rem, 3.5vw, 1.6rem)', fontWeight: '900' }}>{session.title}</h2>
          </div>

          <div className="navbar-actions">
            <button onClick={() => setShowQrModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
              <QrCode size={16} /> PIN: {session?.pin}
            </button>
            <button onClick={() => setShowPlayerModal(true)} className="btn btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}>
              <Users size={16} /> Players ({players.length})
            </button>
            <SoundToggle />
          </div>
        </header>

        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', textAlign: 'center' }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '520px', width: '100%' }}>
            <div style={{
              width: '76px', height: '76px', borderRadius: '50%', background: 'rgba(216, 158, 0, 0.25)',
              border: '2px solid #d89e00', display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1.25rem', color: '#ffda6b'
            }}>
              <Pause size={38} />
            </div>
            <h1 style={{ fontSize: 'clamp(1.6rem, 5vw, 2.2rem)', fontWeight: '900', marginBottom: '0.5rem' }}>
              Quiz Paused
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.5', marginBottom: '1.5rem' }}>
              All participant scores and answers have been saved safely. Resume now, finish with current scores, or exit to your dashboard and continue later.
            </p>
            {pausedInfo && (
              <div style={{ background: 'rgba(255,255,255,0.07)', padding: '0.85rem', borderRadius: '10px', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                PIN: <strong style={{ color: '#ffda6b' }}>{session.pin}</strong> • Slide{' '}
                <strong>{Math.max(1, (pausedInfo.currentQIndex ?? 0) + 1)}</strong> of <strong>{pausedInfo.totalQuestions || session.totalQuestions}</strong>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <button onClick={handleResumeQuiz} className="btn btn-primary" style={{ width: '100%', padding: '0.85rem' }}>
                <Play size={18} fill="#25076b" /> Resume Quiz
              </button>
              <button onClick={handleStopQuizEarly} className="btn btn-danger" style={{ width: '100%', padding: '0.8rem' }}>
                <StopCircle size={18} /> Stop Quiz & Show Final Results
              </button>
              <button onClick={() => { window.location.hash = '#/admin'; }} className="btn btn-secondary" style={{ width: '100%', padding: '0.8rem' }}>
                Save & Back to Dashboard (Continue Later)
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

    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'space-between', padding: '1rem', gap: '1.25rem' }}>
        <header className="navbar" style={{ width: '100%', borderRadius: '12px' }}>
          <div className="brand-logo">
            <span>PS SkillSift</span>
            <span className="brand-badge">Final Leaderboard</span>
          </div>

          <div className="navbar-actions">
            <button
              onClick={() => setShowPlayerModal(true)}
              className="btn btn-secondary"
              style={{ padding: '0.6rem 1.25rem', fontSize: '0.9rem' }}
            >
              <Users size={16} /> Players ({players.length})
            </button>
            <SoundToggle />
            <button
              onClick={() => {
                if (socketRef.current) {
                  socketRef.current.emit('host-close-podium', { sessionId });
                }
                window.location.hash = '#/admin';
              }}
              className="btn btn-primary"
              style={{ padding: '0.6rem 1.5rem' }}
            >
              Back to Dashboard
            </button>
          </div>
        </header>

        <div style={{ textAlign: 'center', padding: '0.5rem' }}>
          <h1 style={{ fontSize: 'clamp(1.75rem, 6vw, 3rem)', fontWeight: '900', marginBottom: '0.5rem', letterSpacing: '-0.5px' }}>
            🎉 Final Leaderboard & Podium 🎉
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 'clamp(0.95rem, 3vw, 1.2rem)' }}>
            {podiumData.quizTitle} • {podiumData.totalPlayers} Total Players
          </p>
        </div>

        {/* 3D-styled Podium Stairs */}
        <div className="podium-container">
          {/* 2nd Place */}
          <div className="podium-step podium-step-2 animate-pop">
            <div style={{ padding: '1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2rem' }}>🥈</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800' }}>{second?.nickname || '-'}</div>
              <div style={{ fontSize: '1.1rem', fontWeight: '900', color: '#333' }}>{second?.score || 0} pts</div>
            </div>
            <div style={{ marginTop: 'auto', marginBottom: '1.5rem', fontSize: '2.5rem', fontWeight: '900' }}>2</div>
          </div>

          {/* 1st Place */}
          <div className="podium-step podium-step-1 animate-pop">
            <div style={{ padding: '1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem' }}>👑</div>
              <div style={{ fontSize: '1.45rem', fontWeight: '900' }}>{first?.nickname || '-'}</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#442200' }}>{first?.score || 0} pts</div>
            </div>
            <div style={{ marginTop: 'auto', marginBottom: '1.5rem', fontSize: '3rem', fontWeight: '900' }}>1</div>
          </div>

          {/* 3rd Place */}
          <div className="podium-step podium-step-3 animate-pop">
            <div style={{ padding: '1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2rem' }}>🥉</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800' }}>{third?.nickname || '-'}</div>
              <div style={{ fontSize: '1.05rem', fontWeight: '900', color: '#eee' }}>{third?.score || 0} pts</div>
            </div>
            <div style={{ marginTop: 'auto', marginBottom: '1.5rem', fontSize: '2.2rem', fontWeight: '900' }}>3</div>
          </div>
        </div>

        {/* Full Final Leaderboard */}
        {finalList.length > 0 && (
          <div className="glass-panel" style={{ width: '100%', maxWidth: '800px', padding: '1.25rem 1.5rem' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '900', color: '#ffda6b', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Trophy size={18} /> Final Leaderboard
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: '300px', overflowY: 'auto' }}>
              {finalList.map((p, idx) => (
                <div
                  key={p.id || idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.75rem 1rem',
                    borderRadius: '10px',
                    background: idx === 0 ? 'rgba(255, 215, 0, 0.16)' : 'rgba(255, 255, 255, 0.06)',
                    border: idx === 0 ? '1px solid rgba(255, 215, 0, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <span style={{ fontWeight: '900', width: '32px', color: idx < 3 ? '#ffda6b' : '#fff' }}>
                      #{p.rank || idx + 1}
                    </span>
                    <span style={{ fontWeight: '800', fontSize: '1.05rem' }}>{p.nickname}</span>
                  </div>
                  <span style={{ fontWeight: '900', color: '#ffda6b', fontSize: '1.1rem' }}>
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
      <p style={{ color: 'var(--text-muted)', fontSize: '1.15rem' }}>Synchronizing live quiz stage...</p>
    </div>
  );
}
