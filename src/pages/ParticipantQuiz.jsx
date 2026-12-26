import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { API_BASE, apiFetch, getSocket } from '../api';
import sound from '../soundEngine';
import SoundToggle from '../components/SoundToggle';
import { 
  Triangle, 
  Diamond, 
  Circle, 
  Square, 
  Radio, 
  CheckCircle2, 
  XCircle, 
  Flame, 
  Trophy, 
  Users,
  Timer as TimerIcon,
  RefreshCw,
  Award,
  KeyRound,
  ArrowRight,
  PauseCircle
} from 'lucide-react';

const SHAPES = [
  { icon: Triangle, color: 'color-red', label: 'Red Triangle', bg: '#e21b3c' },
  { icon: Diamond, color: 'color-blue', label: 'Blue Diamond', bg: '#1368ce' },
  { icon: Circle, color: 'color-yellow', label: 'Yellow Circle', bg: '#d89e00' },
  { icon: Square, color: 'color-green', label: 'Green Square', bg: '#26890c' }
];

export default function ParticipantQuiz({ initialPin = '' }) {
  // Extract initial PIN from props, URL path, or query param (?pin=123456)
  const queryParams = new URLSearchParams(window.location.search);
  const urlPin = queryParams.get('pin') || '';
  const effectivePin = (initialPin || urlPin || '').trim();

  const [pinInput, setPinInput] = useState(effectivePin);
  const [activeQuizInfo, setActiveQuizInfo] = useState(null);
  const [checkingPin, setCheckingPin] = useState(false);
  const [pinError, setPinError] = useState('');

  const [nickname, setNickname] = useState(localStorage.getItem('skillsift_player_nick') || '');
  const [nicknameError, setNicknameError] = useState('');

  // Restore active quiz session token ONLY if previously created after joining with a PIN
  const [joinedPlayer, setJoinedPlayer] = useState(() => {
    try {
      const saved = localStorage.getItem('skillsift_active_player');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  // Game state: 'pin' | 'nickname' | 'lobby' | 'intro' | 'question' | 'answered' | 'result' | 'leaderboard' | 'paused' | 'podium' | 'kicked'
  const [gameState, setGameState] = useState(() => {
    const saved = localStorage.getItem('skillsift_active_player');
    return saved ? 'lobby' : 'pin';
  });

  const [completedPlayer, setCompletedPlayer] = useState(null);

  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [resultData, setResultData] = useState(null);
  const [leaderboardData, setLeaderboardData] = useState(null);
  const [isLastQuestion, setIsLastQuestion] = useState(false);
  const [myRank, setMyRank] = useState(null);
  const [podiumData, setPodiumData] = useState(null);
  const [lobbyCount, setLobbyCount] = useState(1);

  const socketRef = useRef(null);
  const activeQuizRef = useRef(null);
  const joinedPlayerRef = useRef(joinedPlayer);
  const localTimerRef = useRef(null);

  const clearLocalTimer = () => {
    if (localTimerRef.current) {
      clearInterval(localTimerRef.current);
      localTimerRef.current = null;
    }
  };

  const startQuestionTimer = (qData) => {
    clearLocalTimer();
    const timeLimit = qData?.timeLimit || 20;
    const startTime = qData?.qStartTime || Date.now();
    const endTime = startTime + (timeLimit * 1000);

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

  useEffect(() => {
    activeQuizRef.current = activeQuizInfo;
  }, [activeQuizInfo]);

  const clearActivePlayerStorage = () => {
    localStorage.removeItem('skillsift_active_player');
    localStorage.removeItem('skillsift_player_nick');
    sessionStorage.removeItem('skillsift_active_player');
    joinedPlayerRef.current = null;
  };

  useEffect(() => {
    fetch(`${API_BASE}/api/health`).catch(() => {});
  }, []);

  useEffect(() => {
    joinedPlayerRef.current = joinedPlayer;
    if (joinedPlayer) {
      localStorage.setItem('skillsift_active_player', JSON.stringify(joinedPlayer));
    } else {
      localStorage.removeItem('skillsift_active_player');
      sessionStorage.removeItem('skillsift_active_player');
    }
  }, [joinedPlayer]);

  // If initial PIN or scanned QR link was passed, automatically validate and jump to nickname screen
  useEffect(() => {
    if (!effectivePin) return;
    if (!joinedPlayer || (joinedPlayer.pin !== effectivePin && joinedPlayer.sessionId !== effectivePin)) {
      if (joinedPlayer) {
        clearActivePlayerStorage();
        setJoinedPlayer(null);
      }
      setPinInput(effectivePin);
      validateAndLookupPin(effectivePin);
    }
  }, [effectivePin]);

  // Validate Game PIN or Session UUID
  const validateAndLookupPin = async (pinToTest) => {
    const clean = (pinToTest || pinInput).trim();
    if (!clean) {
      setPinError('Please enter a valid Game PIN or scan QR code.');
      sound.playWrong();
      return;
    }

    setPinError('');
    setCheckingPin(true);
    sound.init();

    try {
      const res = await apiFetch(`/api/sessions/pin/${clean}`);
      if (res.valid && res.session) {
        setActiveQuizInfo(res.session);
        setPinInput(res.session.pin);
        setGameState('nickname');
        sound.playSelect();
      } else {
        setPinError('Quiz session not found or has concluded.');
        sound.playWrong();
      }
    } catch (err) {
      setPinError(err.message || 'Quiz session not found or has concluded.');
      sound.playWrong();
    } finally {
      setCheckingPin(false);
    }
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    validateAndLookupPin();
  };

  // Setup Socket.io listeners
  useEffect(() => {
    let cancelled = false;
    const socket = getSocket();
    socketRef.current = socket;

    const applyJoinState = (res) => {
      if (cancelled) return;
      if (res.gameState === 'podium' || res.gameState === 'finished') {
        clearActivePlayerStorage();
        setJoinedPlayer(null);
        setActiveQuizInfo(null);
        setPinInput('');
        setGameState('pin');
        return;
      }

      setCompletedPlayer(null);
      setJoinedPlayer(res.player);
      setActiveQuizInfo(prev => ({
        ...(prev || {}),
        id: res.player.sessionId,
        pin: res.player.pin,
        quizTitle: res.quizTitle || prev?.quizTitle || 'Live Quiz'
      }));
      if (res.playerCount !== undefined) {
        setLobbyCount(res.playerCount);
      }
      setGameState(res.gameState || 'lobby');
      setIsLastQuestion(!!res.isLastQuestion);
      if (res.currentQuestion) {
        setCurrentQuestion(res.currentQuestion);
        setTimeLeft(res.timeLeft || 0);
        if (res.answered) {
          setGameState('answered');
        } else if (res.gameState === 'question') {
          startQuestionTimer({ ...res.currentQuestion, qStartTime: Date.now(), timeLimit: res.timeLeft || res.currentQuestion.timeLimit });
        }
      }
      if (res.resultData) setResultData(res.resultData);
      if (res.leaderboardData) setLeaderboardData(res.leaderboardData);
      if (res.myRank) setMyRank(res.myRank);
      if (res.podiumData) setPodiumData(res.podiumData);
    };

    const handleConnect = () => {
      console.log('[Socket] Connected / Reconnected');
      const saved = joinedPlayerRef.current;
      if (saved) {
        socket.emit('join-lobby', {
          sessionId: saved.sessionId,
          pin: saved.pin,
          nickname: saved.nickname,
          playerId: saved.id,
          reconnectToken: saved.reconnectToken
        }, (res) => {
          if (cancelled) return;
          if (res && res.success) {
            console.log('[Socket] Re-attached successfully:', res);
            applyJoinState(res);
          } else {
            console.log('[Socket] Saved session is expired or inactive:', res?.error);
            clearActivePlayerStorage();
            setJoinedPlayer(null);
            setActiveQuizInfo(null);
            setGameState('pin');
          }
        });
      }
    };

    const onLobbyUpdate = (data) => {
      if (data.playerCount !== undefined) {
        setLobbyCount(data.playerCount);
      } else if (Array.isArray(data.players)) {
        setLobbyCount(data.players.length);
      }
      if (data.quizTitle) {
        setActiveQuizInfo(prev => prev ? ({ ...prev, quizTitle: data.quizTitle }) : { quizTitle: data.quizTitle });
      }
    };

    const onQuestionIntro = (data) => {
      clearLocalTimer();
      setGameState('intro');
      setCurrentQuestion(data);
      setSelectedOptionId(null);
      setResultData(null);
      setIsLastQuestion(false);
      sound.playSelect();
    };

    const onIntroTick = () => {
      sound.playTick();
    };

    const onQuestionStart = (data) => {
      clearLocalTimer();
      const alreadyAnswered = Array.isArray(data.answeredPlayerIds) &&
        joinedPlayerRef.current?.id &&
        data.answeredPlayerIds.includes(joinedPlayerRef.current.id);
      setGameState(alreadyAnswered ? 'answered' : 'question');
      setCurrentQuestion(data);
      setTimeLeft(data.timeLimit);
      if (!alreadyAnswered) {
        setSelectedOptionId(null);
      }
      setResultData(null);
      sound.playSelect();
      startQuestionTimer(data);
    };

    const onTimerTick = (data) => {
      setTimeLeft(data.timeLeft);
      if (data.timeLeft <= 0) {
        clearLocalTimer();
      }
    };

    const onQuestionResult = () => {
      clearLocalTimer();
      setGameState(prev => (prev === 'question' || prev === 'answered') ? 'result' : prev);
    };

    const onPlayerQuestionResult = (data) => {
      clearLocalTimer();
      setGameState('result');
      setResultData(data);
      if (data.isCorrect) {
        sound.playCorrect();
      } else {
        sound.playWrong();
      }
    };

    const onShowLeaderboard = (data) => {
      clearLocalTimer();
      setGameState('leaderboard');
      setLeaderboardData(data.leaderboard);
      setIsLastQuestion(!!data.isLastQuestion);
      if (data.myRank) setMyRank(data.myRank);
      sound.playSelect();
    };

    const onGamePaused = () => {
      clearLocalTimer();
      setGameState('paused');
      sound.playTick();
    };

    const onGamePodium = (data) => {
      clearLocalTimer();
      if (joinedPlayerRef.current) {
        setCompletedPlayer({
          id: joinedPlayerRef.current.id,
          nickname: joinedPlayerRef.current.nickname
        });
      }
      clearActivePlayerStorage();
      setJoinedPlayer(null);
      setGameState('podium');
      setPodiumData(data);
      sound.playFanfare();
      confetti({
        particleCount: 150,
        spread: 90,
        origin: { y: 0.6 }
      });
    };

    const onPlayerKicked = (data) => {
      clearLocalTimer();
      console.log('Kicked from game:', data);
      clearActivePlayerStorage();
      setNickname('');
      setGameState('kicked');
      setJoinedPlayer(null);
      sound.playWrong();
    };

    const onGameEnded = () => {
      clearLocalTimer();
      console.log('[Socket] Quiz has concluded by host. Resetting back to Game PIN.');
      clearActivePlayerStorage();
      setCompletedPlayer(null);
      setJoinedPlayer(null);
      setActiveQuizInfo(null);
      setPinInput('');
      setPinError('');
      setCurrentQuestion(null);
      setResultData(null);
      setLeaderboardData(null);
      setIsLastQuestion(false);
      setMyRank(null);
      setPodiumData(null);
      setGameState('pin');
      if (window.location.pathname !== '/' || window.location.search) {
        window.history.replaceState({}, '', '/');
      }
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
    socket.on('question-result', onQuestionResult);
    socket.on('player-question-result', onPlayerQuestionResult);
    socket.on('show-leaderboard', onShowLeaderboard);
    socket.on('game-paused', onGamePaused);
    socket.on('game-podium', onGamePodium);
    socket.on('player-kicked', onPlayerKicked);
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
      socket.off('question-result', onQuestionResult);
      socket.off('player-question-result', onPlayerQuestionResult);
      socket.off('show-leaderboard', onShowLeaderboard);
      socket.off('game-paused', onGamePaused);
      socket.off('game-podium', onGamePodium);
      socket.off('player-kicked', onPlayerKicked);
      socket.off('game-ended', onGameEnded);
    };
  }, []);

  // Join the game with nickname
  const handleJoinGame = (e) => {
    e.preventDefault();
    if (!nickname.trim()) {
      setNicknameError('Please enter a nickname!');
      return;
    }
    setNicknameError('');
    sound.init();

    const socket = getSocket();
    const cleanNick = nickname.trim();
    localStorage.setItem('skillsift_player_nick', cleanNick);

    const targetSessionId = activeQuizInfo?.id;
    const targetPin = activeQuizInfo?.pin;

    socket.emit('join-lobby', {
      sessionId: targetSessionId,
      pin: targetPin,
      nickname: cleanNick,
      playerId: joinedPlayerRef.current?.id,
      reconnectToken: joinedPlayerRef.current?.reconnectToken
    }, (res) => {
      if (res && res.success) {
        setJoinedPlayer(res.player);
        setActiveQuizInfo(prev => ({
          ...(prev || {}),
          id: res.player.sessionId,
          pin: res.player.pin,
          quizTitle: res.quizTitle || prev?.quizTitle || 'Live Quiz'
        }));
        if (res.playerCount !== undefined) {
          setLobbyCount(res.playerCount);
        }
        setGameState(res.gameState || 'lobby');
        setIsLastQuestion(!!res.isLastQuestion);
        if (res.currentQuestion) {
          setCurrentQuestion(res.currentQuestion);
          setTimeLeft(res.timeLeft || 0);
          if (res.answered) {
            setGameState('answered');
          } else if (res.gameState === 'question') {
            startQuestionTimer({ ...res.currentQuestion, qStartTime: Date.now(), timeLimit: res.timeLeft || res.currentQuestion.timeLimit });
          }
        }
        if (res.resultData) setResultData(res.resultData);
        if (res.leaderboardData) setLeaderboardData(res.leaderboardData);
        if (res.myRank) setMyRank(res.myRank);
        if (res.podiumData) setPodiumData(res.podiumData);
        sound.playSelect();
      } else {
        setNicknameError(res?.error || 'Failed to join game');
      }
    });
  };

  // Submit Answer
  const handleAnswerClick = (optionId) => {
    if (gameState !== 'question' || selectedOptionId) return;
    setSelectedOptionId(optionId);
    setGameState('answered');
    sound.playSelect();

    const socket = getSocket();
    socket.emit('submit-answer', {
      sessionId: activeQuizInfo?.id || joinedPlayer?.sessionId,
      playerId: joinedPlayer?.id,
      optionId
    }, (res) => {
      if (!res?.success) {
        console.error('Answer submission note:', res?.error);
        if (res?.error && res.error !== 'Already answered' && res.error !== 'Question not accepting answers') {
          setSelectedOptionId(null);
          setGameState('question');
        }
      }
    });
  };

  // ==========================================
  // RENDER: KICKED OUT BY HOST
  // ==========================================
  if (gameState === 'kicked') {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
        <div className="glass-panel animate-pop" style={{ maxWidth: '440px', width: '100%', padding: '3rem 2rem', background: '#250720' }}>
          <div style={{
            width: '80px', height: '80px', borderRadius: '50%', background: '#e21b3c',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem',
            boxShadow: '0 0 25px rgba(226, 27, 60, 0.6)'
          }}>
            <XCircle size={44} color="#fff" />
          </div>

          <h2 style={{ fontSize: '2rem', fontWeight: '900', marginBottom: '0.75rem', color: '#ff6677' }}>
            Removed by Host
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', marginBottom: '2rem', lineHeight: '1.5' }}>
            You have been removed from this live session by the quiz host.
          </p>

          <button
            onClick={() => {
              clearActivePlayerStorage();
              setGameState('pin');
              setJoinedPlayer(null);
              setActiveQuizInfo(null);
            }}
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.9rem' }}
          >
            Back to PIN Entry
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: 1. ENTER GAME PIN (INITIAL SCREEN)
  // ==========================================
  if (!joinedPlayer && gameState !== 'podium' && gameState !== 'finished' && (gameState === 'pin' || !activeQuizInfo)) {
    return (
      <div className="app-container" style={{ justifyContent: 'space-between' }}>
        <header className="navbar">
          <div className="brand-logo">
            <span>PS SkillSift</span>
            <span className="brand-badge">Live</span>
          </div>
          <div className="navbar-actions">
            <SoundToggle />
            <a href="#/login" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textDecoration: 'none', fontWeight: '600' }}>
              Host Login
            </a>
          </div>
        </header>

        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', textAlign: 'center' }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '440px', width: '100%' }}>
            <div style={{
              width: '72px', height: '72px', borderRadius: '50%',
              background: 'linear-gradient(135deg, #1368ce, #46178f)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1.5rem', boxShadow: 'var(--shadow-glow)'
            }}>
              <KeyRound size={36} color="#fff" />
            </div>

            <h1 style={{ fontSize: '2rem', fontWeight: '900', marginBottom: '0.5rem', letterSpacing: '-0.5px' }}>
              Enter Game PIN
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.5', marginBottom: '1.75rem' }}>
              Enter the 6-digit PIN displayed on the host's screen
            </p>

            {pinError && (
              <div style={{
                background: 'rgba(226, 27, 60, 0.25)', border: '1px solid #e21b3c',
                color: '#ff99aa', padding: '0.75rem', borderRadius: '8px', marginBottom: '1.25rem',
                fontSize: '0.88rem'
              }}>
                {pinError}
              </div>
            )}

            <form onSubmit={handlePinSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input
                type="text"
                pattern="[0-9]*"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Game PIN"
                className="form-input"
                style={{
                  fontSize: '1.8rem',
                  textAlign: 'center',
                  fontWeight: '900',
                  letterSpacing: '4px',
                  height: '64px'
                }}
                autoFocus
              />

              <button 
                type="submit" 
                disabled={checkingPin || pinInput.length < 6}
                className="btn btn-primary"
                style={{ height: '56px', fontSize: '1.2rem', marginTop: '0.5rem' }}
              >
                {checkingPin ? (
                  <>
                    <RefreshCw size={20} className="spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <span>Enter</span>
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            </form>
          </div>
        </main>

        <footer style={{ textAlign: 'center', padding: '1.5rem', color: 'rgba(255,255,255,0.4)', fontSize: '0.85rem' }}>
          PS SkillSift • Real-Time Isolated Quiz Rooms
        </footer>
      </div>
    );
  }

  // ==========================================
  // RENDER: 2. ENTER NICKNAME (STEP 2)
  // ==========================================
  if (!joinedPlayer && gameState === 'nickname' && activeQuizInfo) {
    return (
      <div className="app-container">
        <header className="navbar">
          <div className="brand-logo">
            <span>PS SkillSift</span>
            <span className="brand-badge">PIN: {activeQuizInfo.pin}</span>
          </div>
          <div className="navbar-actions">
            <SoundToggle />
            <button
              onClick={() => {
                setActiveQuizInfo(null);
                setGameState('pin');
              }}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.85rem', cursor: 'pointer' }}
            >
              Change PIN
            </button>
          </div>
        </header>

        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem' }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '440px', width: '100%', textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', padding: '0.5rem 1rem', background: 'rgba(255,255,255,0.1)', borderRadius: '20px', marginBottom: '1.25rem' }}>
              <span style={{ fontSize: '0.9rem', fontWeight: '700', color: '#ffda6b' }}>
                🎯 {activeQuizInfo.quizTitle || 'Live Quiz'}
              </span>
            </div>

            <h2 style={{ fontSize: '2rem', fontWeight: '900', marginBottom: '0.5rem' }}>
              Join the Game!
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '1.75rem' }}>
              Enter your name or nickname to display on the leaderboard
            </p>

            {nicknameError && (
              <div style={{ background: 'rgba(226, 27, 60, 0.25)', border: '1px solid #e21b3c', color: '#ff99aa', padding: '0.75rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.9rem' }}>
                {nicknameError}
              </div>
            )}

            <form onSubmit={handleJoinGame} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <input
                  type="text"
                  maxLength={25}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Enter your Name"
                  className="form-input"
                  style={{ fontSize: '1.2rem', textAlign: 'center', fontWeight: '700', height: '56px' }}
                  autoFocus
                />
              </div>

              <button 
                type="submit" 
                className="btn btn-primary"
                style={{ height: '56px', fontSize: '1.2rem', marginTop: '0.5rem' }}
              >
                OK, Go!
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // RENDER: 3. LOBBY WAITING SCREEN
  // ==========================================
  if (gameState === 'lobby' || (joinedPlayer && gameState === 'idle')) {
    return (
      <div className="app-container">
        <header className="navbar">
          <div className="brand-logo">
            <span>PS SkillSift</span>
            <span className="brand-badge">Lobby</span>
          </div>
          <div className="navbar-actions">
            <span style={{ fontWeight: '700', color: '#ffda6b', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>👤 {joinedPlayer?.nickname}</span>
            <SoundToggle />
          </div>
        </header>

        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', textAlign: 'center' }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '500px', width: '100%' }}>
            <div style={{
              width: '80px', height: '80px', borderRadius: '50%', background: '#26890c',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem',
              boxShadow: '0 0 20px rgba(38, 137, 12, 0.5)'
            }}>
              <CheckCircle2 size={44} color="#fff" />
            </div>

            <h2 style={{ fontSize: '2rem', fontWeight: '900', marginBottom: '0.5rem' }}>
              You're in!
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', marginBottom: '1.5rem' }}>
              See your nickname on the big screen?
            </p>

            <div style={{ background: 'rgba(255,255,255,0.1)', padding: '1.25rem', borderRadius: '12px', marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#ffffff' }}>
                {joinedPlayer?.nickname}
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                Game PIN: <strong>{activeQuizInfo?.pin || joinedPlayer?.pin || '---'}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: '#ffda6b', fontWeight: '700', fontSize: '0.95rem' }}>
              <Users size={18} />
              <span>{lobbyCount} {lobbyCount === 1 ? 'player' : 'players'} in lobby</span>
            </div>

            <div style={{ marginTop: '1.5rem', color: 'rgba(255,255,255,0.7)', fontSize: '0.9rem', fontStyle: 'italic' }}>
              Waiting for the host to start the quiz...
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // RENDER: 4. QUESTION INTRO (3-2-1 GET READY)
  // ==========================================
  if (gameState === 'intro') {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
        <div className="animate-pop">
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#ffda6b', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem' }}>
            Question {currentQuestion ? currentQuestion.questionIndex + 1 : 1} of {currentQuestion ? currentQuestion.totalQuestions : ''}
          </div>
          <h1 style={{ fontSize: 'clamp(1.85rem, 7vw, 2.8rem)', fontWeight: '900', marginBottom: '1.5rem' }}>
            Get Ready!
          </h1>
          <div style={{
            width: '90px', height: '90px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto',
            fontSize: '2.5rem', fontWeight: '900', border: '3px solid #ffffff'
          }}>
            ⚡
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: 5. ACTIVE QUESTION (4 OR 2 BUTTONS)
  // ==========================================
  if (gameState === 'question' || gameState === 'active') {
    const options = currentQuestion?.options || [];
    const isTwoChoice = options.length === 2;

    return (
      <div className="app-container">
        {/* Top Header */}
        <header className="navbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontWeight: '800', fontSize: '1.05rem' }}>Q{(currentQuestion?.questionIndex || 0) + 1}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>/ {currentQuestion?.totalQuestions || ''}</span>
          </div>

          {/* Central Timer Ring */}
          <div style={{
            background: timeLeft <= 5 ? '#e21b3c' : 'rgba(255,255,255,0.18)',
            padding: '0.35rem 0.95rem', borderRadius: '25px', display: 'flex',
            alignItems: 'center', gap: '0.4rem', fontWeight: '900', fontSize: '1.1rem',
            border: timeLeft <= 5 ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.3)',
            transition: 'all 0.2s'
          }}>
            <TimerIcon size={17} />
            <span>{timeLeft}s</span>
          </div>

          <div className="navbar-actions">
            <span style={{ fontWeight: '700', color: '#ffda6b', maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.9rem' }}>
              {joinedPlayer?.nickname}
            </span>
            <SoundToggle />
          </div>
        </header>

        {/* Question Prompt */}
        <div style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
          <div className="glass-panel" style={{ padding: '1rem 1.25rem', maxWidth: '850px', margin: '0 auto' }}>
            <h2 style={{ fontSize: 'clamp(1.1rem, 3.8vw, 1.45rem)', fontWeight: '800', lineHeight: '1.4' }}>
              {currentQuestion?.questionText || 'Look at the main screen for the question!'}
            </h2>
            {currentQuestion?.mediaUrl && (
              <div style={{ marginTop: '0.85rem' }}>
                <img
                  src={currentQuestion.mediaUrl}
                  alt="Question media"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  style={{ maxHeight: '180px', maxWidth: '100%', borderRadius: '10px', objectFit: 'contain' }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Answer Buttons Grid */}
        <main style={{ flex: 1, padding: '0.5rem 1rem 1.25rem', display: 'flex', flexDirection: 'column' }}>
          <div className="participant-answers-grid">
            {options.map((opt, idx) => {
              const shapeObj = SHAPES[opt.color_index !== undefined ? opt.color_index : idx % 4];
              const ShapeIcon = shapeObj.icon;

              return (
                <button
                  key={opt.id}
                  onClick={() => handleAnswerClick(opt.id)}
                  className={`participant-answer-btn ${shapeObj.color}`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.75rem',
                    padding: '1.5rem',
                    borderRadius: '16px',
                    border: 'none',
                    cursor: 'pointer',
                    boxShadow: 'var(--shadow-card)',
                    position: 'relative'
                  }}
                >
                  <ShapeIcon size={36} color="#ffffff" style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: 'clamp(1rem, 3.5vw, 1.25rem)', fontWeight: '800', color: '#ffffff', wordBreak: 'break-word' }}>
                    {opt.option_text}
                  </span>
                </button>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // RENDER: 6. ANSWER SUBMITTED WAITING SCREEN
  // ==========================================
  if (gameState === 'answered') {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
        <div className="glass-panel animate-pop" style={{ maxWidth: '440px', width: '100%', padding: '3rem 2rem' }}>
          <div style={{
            width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.15)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem'
          }}>
            <CheckCircle2 size={44} color="#ffda6b" />
          </div>

          <h2 style={{ fontSize: '2rem', fontWeight: '900', marginBottom: '0.5rem' }}>
            Answer Locked In!
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', marginBottom: '1.5rem' }}>
            Waiting for time to run out or other players to answer...
          </p>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: '#ffda6b', fontWeight: '700' }}>
            <TimerIcon size={18} />
            <span>Time Left: {timeLeft}s</span>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: 7. QUESTION RESULT
  // ==========================================
  if (gameState === 'result') {
    if (!resultData) {
      return (
        <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
          <div className="glass-panel animate-pop" style={{ maxWidth: '440px', width: '100%', padding: '3rem 2rem' }}>
            <div style={{
              width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem'
            }}>
              <TimerIcon size={44} color="#ffda6b" />
            </div>
            <h2 style={{ fontSize: '2rem', fontWeight: '900', marginBottom: '0.5rem' }}>
              Time's Up!
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem' }}>
              Calculating your score and rank...
            </p>
          </div>
        </div>
      );
    }

    const isCorrect = resultData.isCorrect;

    return (
      <div className="app-container" style={{
        alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem',
        background: isCorrect ? 'radial-gradient(circle at center, #1b5e20, #0a260d)' : 'radial-gradient(circle at center, #b71c1c, #400707)'
      }}>
        <div className="animate-pop" style={{ maxWidth: '440px', width: '100%' }}>
          <div style={{
            width: '90px', height: '90px', borderRadius: '50%',
            background: isCorrect ? '#26890c' : '#e21b3c',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem',
            boxShadow: isCorrect ? '0 0 30px rgba(38, 137, 12, 0.6)' : '0 0 30px rgba(226, 27, 60, 0.6)'
          }}>
            {isCorrect ? <CheckCircle2 size={54} color="#fff" /> : <XCircle size={54} color="#fff" />}
          </div>

          <h1 style={{ fontSize: '2.5rem', fontWeight: '900', marginBottom: '0.5rem' }}>
            {isCorrect ? 'Correct!' : 'Incorrect'}
          </h1>

          {isCorrect && (
            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#ffda6b', marginBottom: '1rem' }}>
              +{resultData.pointsAwarded} pts
            </div>
          )}

          {!isCorrect && resultData.correctOptions && resultData.correctOptions.length > 0 && (
            <div style={{
              background: 'rgba(38, 137, 12, 0.25)',
              border: '1px solid #26890c',
              borderRadius: '12px',
              padding: '0.65rem 1rem',
              color: '#4ade80',
              fontWeight: '700',
              fontSize: '1.05rem',
              marginBottom: '1rem'
            }}>
              Correct Choice: {resultData.correctOptions.map(o => o.option_text).join(', ')}
            </div>
          )}

          {resultData.streak > 1 && (
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
              background: 'rgba(255, 107, 0, 0.25)', border: '1px solid #ff6b00',
              padding: '0.4rem 1rem', borderRadius: '20px', color: '#ff8c37',
              fontWeight: '800', marginBottom: '1.5rem'
            }}>
              <Flame size={20} /> Streak of {resultData.streak}!
            </div>
          )}

          <div className="glass-panel" style={{ padding: '1.25rem', marginTop: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Rank</div>
                <div style={{ fontSize: '1.6rem', fontWeight: '900' }}>#{resultData.rank || 1}</div>
              </div>
              <div style={{ width: '1px', height: '35px', background: 'rgba(255,255,255,0.1)' }} />
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Score</div>
                <div style={{ fontSize: '1.6rem', fontWeight: '900', color: '#ffda6b' }}>{resultData.totalScore}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: 8. LEADERBOARD (TOP 5 + OWN RANK)
  // ==========================================
  if (gameState === 'leaderboard') {
    const inTop5 = (leaderboardData || []).some(p => p.id === joinedPlayer?.id);

    return (
      <div className="app-container">
        <header className="navbar">
          <div className="brand-logo">
            <span>PS SkillSift</span>
            <span className="brand-badge">Scoreboard</span>
          </div>
          <SoundToggle />
        </header>

        <main style={{ flex: 1, padding: '1.5rem 1rem', maxWidth: '600px', width: '100%', margin: '0 auto' }}>
          <h2 style={{ fontSize: 'clamp(1.4rem, 4.5vw, 1.8rem)', fontWeight: '900', textAlign: 'center', marginBottom: '1.25rem' }}>
            Scoreboard
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {(leaderboardData || []).map((p, idx) => {
              const isMe = p.id === joinedPlayer?.id;
              return (
                <div
                  key={p.id}
                  className="glass-panel"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '1rem 1.25rem',
                    border: isMe ? '2px solid #ffda6b' : '1px solid var(--card-border)',
                    background: isMe ? 'rgba(255, 218, 107, 0.15)' : 'rgba(255,255,255,0.06)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 0 }}>
                    <span style={{ fontSize: '1.2rem', fontWeight: '900', width: '32px', flexShrink: 0 }}>
                      #{p.rank || idx + 1}
                    </span>
                    <span style={{ fontSize: '1.1rem', fontWeight: '800', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.nickname} {isMe && '(You)'}
                    </span>
                  </div>

                  <div style={{ fontSize: '1.15rem', fontWeight: '900', color: '#ffda6b', flexShrink: 0 }}>
                    {p.score} pts
                  </div>
                </div>
              );
            })}
          </div>

          {myRank && !inTop5 && (
            <div style={{ marginTop: '1.25rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem', textAlign: 'center' }}>
                Your Position
              </div>
              <div
                className="glass-panel"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '1rem 1.25rem',
                  border: '2px solid #ffda6b',
                  background: 'rgba(255, 218, 107, 0.18)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 0 }}>
                  <span style={{ fontSize: '1.2rem', fontWeight: '900', color: '#ffda6b', flexShrink: 0 }}>
                    #{myRank.rank || '-'}
                  </span>
                  <span style={{ fontSize: '1.1rem', fontWeight: '800', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {myRank.nickname} (You)
                  </span>
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: '900', color: '#ffda6b', flexShrink: 0 }}>
                  {myRank.score} pts
                </div>
              </div>
            </div>
          )}

          <div style={{ textAlign: 'center', marginTop: '2rem', color: 'var(--text-muted)' }}>
            {isLastQuestion ? 'Final leaderboard coming up...' : 'Next question starting soon...'}
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // RENDER: 8.5 QUIZ PAUSED BY HOST
  // ==========================================
  if (gameState === 'paused') {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '1.25rem' }}>
        <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '460px', width: '100%' }}>
          <div style={{
            width: '78px', height: '78px', borderRadius: '50%', background: 'rgba(216, 158, 0, 0.25)',
            border: '2px solid #d89e00', display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 1.25rem', color: '#ffda6b'
          }}>
            <PauseCircle size={42} />
          </div>
          <h2 style={{ fontSize: 'clamp(1.5rem, 5vw, 2rem)', fontWeight: '900', marginBottom: '0.5rem' }}>
            Quiz Paused
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.5', marginBottom: '1.25rem' }}>
            The host has paused the quiz. Your progress and score are safely saved — stay on this screen to continue!
          </p>
          {myRank && (
            <div style={{ background: 'rgba(255,255,255,0.08)', padding: '0.75rem', borderRadius: '10px', fontSize: '0.95rem', fontWeight: '700' }}>
              {joinedPlayer?.nickname} • Current Score: <strong style={{ color: '#ffda6b' }}>{myRank.score} pts</strong>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: 9. FINAL PODIUM / GAME OVER
  // ==========================================
  if (gameState === 'podium' || gameState === 'finished') {
    const activeId = completedPlayer?.id || joinedPlayer?.id;
    const displayNick = completedPlayer?.nickname || joinedPlayer?.nickname || nickname;
    const podiumPlace = podiumData?.podium?.findIndex(p => p.id === activeId);
    const placedOnPodium = podiumPlace !== -1 && podiumPlace !== undefined;

    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '1.5rem' }}>
        <div className="animate-pop" style={{ maxWidth: '520px', width: '100%' }}>
          <div style={{
            width: '90px', height: '90px', borderRadius: '50%', background: '#ffd700',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem',
            color: '#111', boxShadow: '0 0 30px rgba(255, 215, 0, 0.6)'
          }}>
            <Trophy size={50} />
          </div>

          <h1 style={{ fontSize: 'clamp(1.85rem, 6vw, 2.5rem)', fontWeight: '900', marginBottom: '0.5rem' }}>
            {placedOnPodium ? 'Podium Finish! 🏆' : 'Quiz Complete! 🌟'}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', marginBottom: '2rem' }}>
            {podiumData?.quizTitle || 'Live Quiz'}
          </p>

          <div className="glass-panel modal-panel" style={{ marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '1.1rem', fontWeight: '700', color: '#ffda6b', marginBottom: '0.5rem' }}>
              {displayNick}
            </div>
            <div style={{ fontSize: 'clamp(1.35rem, 4.5vw, 1.8rem)', fontWeight: '900', marginBottom: '1rem' }}>
              {placedOnPodium ? `Place #${podiumPlace + 1} on the Podium!` : 'Great participation!'}
            </div>
            <div style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
              Out of {podiumData?.totalPlayers || 1} total players
            </div>
          </div>

          {Array.isArray(podiumData?.leaderboard) && podiumData.leaderboard.length > 0 && (
            <div className="glass-panel" style={{ padding: '1rem 1.25rem', marginBottom: '1.5rem', textAlign: 'left' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: '900', color: '#ffda6b', marginBottom: '0.65rem', textTransform: 'uppercase' }}>
                Final Leaderboard
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '220px', overflowY: 'auto' }}>
                {podiumData.leaderboard.slice(0, 20).map((p, idx) => {
                  const isMe = p.id === activeId;
                  return (
                    <div
                      key={p.id || idx}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        background: isMe ? 'rgba(255, 218, 107, 0.18)' : 'rgba(255,255,255,0.06)',
                        border: isMe ? '1px solid #ffda6b' : '1px solid transparent'
                      }}
                    >
                      <span style={{ fontWeight: '800', fontSize: '0.95rem' }}>
                        #{p.rank || idx + 1} {p.nickname} {isMe && '(You)'}
                      </span>
                      <span style={{ fontWeight: '900', color: '#ffda6b', fontSize: '0.95rem' }}>
                        {p.score} pts
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <button
            onClick={() => {
              clearActivePlayerStorage();
              setCompletedPlayer(null);
              setJoinedPlayer(null);
              setActiveQuizInfo(null);
              setPinInput('');
              setPinError('');
              setPodiumData(null);
              setMyRank(null);
              setGameState('pin');
              if (window.location.pathname !== '/' || window.location.search) {
                window.history.replaceState({}, '', '/');
              }
            }}
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.9rem' }}
          >
            Join Another Quiz
          </button>
        </div>
      </div>
    );
  }

  // Fallback safety
  return (
    <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
      <div className="glass-panel animate-pop" style={{ maxWidth: '440px', width: '100%', padding: '2.5rem 2rem' }}>
        <RefreshCw size={36} className="spin" style={{ color: '#ffda6b', margin: '0 auto 1.25rem' }} />
        <h2 style={{ fontSize: '1.6rem', fontWeight: '900', marginBottom: '0.5rem' }}>
          Connecting to Game...
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '1.5rem' }}>
          {joinedPlayer ? `Joined as ${joinedPlayer.nickname}. Waiting for host...` : 'Connecting to host session...'}
        </p>
        <button 
          onClick={() => {
            clearActivePlayerStorage();
            setJoinedPlayer(null);
            setActiveQuizInfo(null);
            setGameState('pin');
          }}
          className="btn btn-secondary"
          style={{ width: '100%' }}
        >
          Back to PIN Entry
        </button>
      </div>
    </div>
  );
}
