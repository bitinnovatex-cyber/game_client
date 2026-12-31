import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { apiFetch, getSocket } from '../api';
import sound from '../soundEngine';
import SoundToggle from '../components/SoundToggle';
import ThemeToggle from '../components/ThemeToggle';
import AnimatedNumber from '../components/AnimatedNumber';
import { getQuizThemeProps } from '../quizTheme';

const AVATARS = ['🦊', '🐼', '🦁', '🐸', '🚀', '⚡', '🎯', '🔥', '🦉', '🐙', '🦄', '🤖'];
const REACTIONS = ['🔥', '🤯', '👏', '😂', '⚡', '🎉'];
const COLOR_CLASSES = ['color-red', 'color-blue', 'color-yellow', 'color-green'];
const SHAPES = ['▲', '◆', '●', '■'];
const POWERUP_LABELS = {
  fifty_fifty: '✂️ 50/50',
  double_points: '⚡ 2× Points',
  streak_shield: '🛡️ Streak Shield'
};
const WAGER_OPTIONS = [
  { id: 'normal', label: 'Normal 1×', desc: 'Safe play' },
  { id: 'confident', label: 'Confident 1.3×', desc: '-150 if missed' },
  { id: 'all_in', label: 'All-In 1.6×', desc: '-300 if missed' }
];
const STORAGE_KEY = 'ps_skillsift_player_session';

function loadSavedPlayer(pin) {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (pin && parsed.pin && parsed.pin !== String(pin).trim()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function savePlayerSession(data) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

function clearPlayerSession() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {}
}

function CircularTimer({ timeLeft, totalTime }) {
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
          cx="41"
          cy="41"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.85s linear, stroke 0.25s ease' }}
        />
      </svg>
      <span className="circular-timer-text tabular-nums" style={{ color: isUrgent ? 'var(--danger-text)' : 'var(--text-main)' }}>
        {timeLeft}
      </span>
    </div>
  );
}

function RankDeltaBadge({ delta = 0 }) {
  if (!delta) return null;
  if (delta > 0) return <span className="rank-delta up">▲ +{delta}</span>;
  return <span className="rank-delta down">▼ {delta}</span>;
}

export default function ParticipantQuiz({ initialPin = '' }) {
  // Phase: 'pin' | 'nickname' | 'lobby' | 'intro' | 'question' | 'answered' | 'result' | 'leaderboard' | 'paused' | 'redemption_intro' | 'podium' | 'kicked' | 'ended'
  const [phase, setPhase] = useState('pin');
  const [pinInput, setPinInput] = useState(initialPin || '');
  const [sessionInfo, setSessionInfo] = useState(null);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [player, setPlayer] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Shared gameplay state
  const [quizTitle, setQuizTitle] = useState('');
  const [quizTheme, setQuizTheme] = useState({});
  const [mode, setMode] = useState('live');
  const [playerCount, setPlayerCount] = useState(0);
  const [readyCount, setReadyCount] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [warmupTaps, setWarmupTaps] = useState(0);
  const [isLocked, setIsLocked] = useState(false);

  // Power-Ups, Wager & Floating Reactions
  const [powerUps, setPowerUps] = useState({ fifty_fifty: 1, double_points: 1, streak_shield: 1 });
  const [activePowerUps, setActivePowerUps] = useState({});
  const [eliminatedOptionIds, setEliminatedOptionIds] = useState([]);
  const [wagerTier, setWagerTier] = useState('normal');
  const [floatingReactions, setFloatingReactions] = useState([]);

  // Active question state
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [questionTotalTime, setQuestionTotalTime] = useState(20);
  const [introData, setIntroData] = useState({ questionIndex: 0, totalQuestions: 0, questionText: '', countdown: 3 });
  const [timeLeft, setTimeLeft] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [multiSelectedIds, setMultiSelectedIds] = useState([]);
  const [orderedItems, setOrderedItems] = useState([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Result & score state
  const [resultData, setResultData] = useState(null);
  const [questionOutcomes, setQuestionOutcomes] = useState({});
  const [leaderboardData, setLeaderboardData] = useState({ leaderboard: [], myRank: null, isLastQuestion: false });
  const [podiumData, setPodiumData] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  // Self-paced & Redemption Round state
  const [spQuestions, setSpQuestions] = useState([]);
  const [spIndex, setSpIndex] = useState(0);
  const [spResult, setSpResult] = useState(null);
  const [spReviewLog, setSpReviewLog] = useState([]);
  const [showReview, setShowReview] = useState(false);
  const [missedIds, setMissedIds] = useState([]);
  const [redemptionQueue, setRedemptionQueue] = useState([]);
  const [redemptionIdx, setRedemptionIdx] = useState(0);
  const [inRedemption, setInRedemption] = useState(false);
  const [redemptionsRemaining, setRedemptionsRemaining] = useState(2);
  const spStartRef = useRef(Date.now());

  const socketRef = useRef(null);
  const playerRef = useRef(null);
  const phaseRef = useRef(phase);

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const initQuestionInputs = (q) => {
    setSelectedOptionId(null);
    setMultiSelectedIds([]);
    setTextAnswer('');
    setWagerTier('normal');
    setActivePowerUps({});
    setEliminatedOptionIds([]);
    if (q?.type === 'ordering') {
      setOrderedItems([...(q.options || [])]);
    } else {
      setOrderedItems([]);
    }
  };

  const spawnFloatingReaction = (emoji, senderName = '', senderAvatar = '') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const leftPct = 10 + Math.floor(Math.random() * 76);
    setFloatingReactions((prev) => [...prev.slice(-18), { id, emoji, senderName, senderAvatar, leftPct }]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2650);
  };

  const lookupPin = async (rawPin, silent = false) => {
    const clean = String(rawPin || '').replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      if (!silent) setError('Please enter a valid 6-digit Game PIN.');
      return null;
    }
    setLoading(true);
    if (!silent) setError('');
    try {
      const data = await apiFetch(`/api/sessions/pin/${clean}`);
      if (!data?.valid || !data.session) {
        setError('No active session found for this PIN.');
        return null;
      }
      if (data.session.mode === 'playground') {
        window.location.hash = `#/playground/${data.session.pin}`;
        return null;
      }
      setSessionInfo(data.session);
      setQuizTitle(data.session.quizTitle || 'Quiz Session');
      setMode(data.session.mode || 'live');
      setPlayerCount(data.session.playerCount || 0);
      return data.session;
    } catch (err) {
      setError(err.message || 'Session not found or already ended.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialPin) return;
    const clean = String(initialPin).replace(/\D/g, '').slice(0, 6);
    setPinInput(clean);
    if (clean.length === 6) {
      (async () => {
        const sess = await lookupPin(clean, true);
        if (!sess) return;
        const saved = loadSavedPlayer(clean);
        if (saved && saved.sessionId === sess.id && saved.playerId && saved.reconnectToken) {
          setNickname(saved.nickname || '');
          setAvatar(saved.avatar || AVATARS[0]);
          if (sess.mode === 'self_paced') {
            await joinSelfPaced(sess, saved.nickname, saved.avatar || AVATARS[0], saved.playerId, saved.reconnectToken);
          } else {
            connectLiveSocket(sess, saved.nickname, saved.avatar || AVATARS[0], saved.playerId, saved.reconnectToken);
          }
        } else {
          setPhase('nickname');
        }
      })();
    }
  }, [initialPin]);

  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, []);

  // Desktop keyboard shortcuts [1-4] for choice options
  useEffect(() => {
    if (phase !== 'question' || !currentQuestion || submitting) return;
    if (!['quiz_4', 'quiz_2', 'poll', 'multi_select'].includes(currentQuestion.type)) return;
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < (currentQuestion.options || []).length) {
        const opt = currentQuestion.options[idx];
        if (eliminatedOptionIds.includes(opt.id)) return;
        if (currentQuestion.type === 'multi_select') {
          setMultiSelectedIds((prev) => (prev.includes(opt.id) ? prev.filter((x) => x !== opt.id) : [...prev, opt.id]));
          sound.playSelect();
        } else if (mode === 'self_paced') {
          handleSelfPacedSubmit({ optionId: opt.id });
        } else {
          handleLiveSubmitAnswer({ optionId: opt.id });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    sound.init();
    const sess = await lookupPin(pinInput);
    if (!sess) return;
    const saved = loadSavedPlayer(sess.pin);
    if (saved && saved.sessionId === sess.id && saved.playerId && saved.reconnectToken) {
      setNickname(saved.nickname || '');
      setAvatar(saved.avatar || AVATARS[0]);
      if (sess.mode === 'self_paced') {
        await joinSelfPaced(sess, saved.nickname, saved.avatar || AVATARS[0], saved.playerId, saved.reconnectToken);
      } else {
        connectLiveSocket(sess, saved.nickname, saved.avatar || AVATARS[0], saved.playerId, saved.reconnectToken);
      }
    } else {
      setPhase('nickname');
    }
  };

  // --- LIVE MODE SOCKET CONNECTION ---
  const connectLiveSocket = (sess, nick, chosenAvatar, existingPlayerId = null, existingToken = null) => {
    setLoading(true);
    setError('');
    if (socketRef.current) {
      socketRef.current.emit('leave-session');
      ['connect', 'connect_error', 'lobby-update', 'live-reaction', 'question-intro', 'intro-tick', 'question-start', 'timer-tick', 'player-question-result', 'question-result', 'show-leaderboard', 'game-paused', 'game-podium', 'player-kicked', 'game-ended']
        .forEach((ev) => socketRef.current.off(ev));
      socketRef.current = null;
    }

    const socket = getSocket();
    socketRef.current = socket;

    const applyJoinState = (res) => {
      setLoading(false);
      if (!res || !res.success) {
        setError(res?.error || 'Could not join this session.');
        if (existingPlayerId) clearPlayerSession();
        setPhase('nickname');
        return;
      }

      const joinedPlayer = res.player;
      setPlayer(joinedPlayer);
      setIsReady(Boolean(joinedPlayer.ready));
      setQuizTitle(res.quizTitle || sess.quizTitle || 'Quiz');
      if (res.quizTheme) setQuizTheme(res.quizTheme);
      setMode(res.mode || 'live');
      setPlayerCount(res.playerCount || 1);
      setReadyCount(res.readyCount || 0);
      setIsLocked(Boolean(res.isLocked));
      if (res.powerUps) setPowerUps(res.powerUps);
      if (res.activePowerUps) setActivePowerUps(res.activePowerUps);
      if (Array.isArray(res.eliminatedOptionIds)) setEliminatedOptionIds(res.eliminatedOptionIds);

      savePlayerSession({
        sessionId: joinedPlayer.sessionId,
        pin: joinedPlayer.pin,
        playerId: joinedPlayer.id,
        nickname: joinedPlayer.nickname,
        avatar: joinedPlayer.avatar,
        reconnectToken: joinedPlayer.reconnectToken
      });

      if (res.podiumData) {
        setPodiumData(res.podiumData);
        setPhase('podium');
        return;
      }

      const gs = res.gameState;
      if (gs === 'paused') {
        setPhase('paused');
      } else if (gs === 'lobby') {
        setPhase('lobby');
      } else if (gs === 'intro') {
        setIntroData({
          questionIndex: res.currentQuestion?.questionIndex ?? res.currentQIndex ?? 0,
          totalQuestions: res.currentQuestion?.totalQuestions ?? 1,
          questionText: res.currentQuestion?.questionText || '',
          countdown: res.timeLeft ?? 3
        });
        setPhase('intro');
      } else if (gs === 'question') {
        setCurrentQuestion(res.currentQuestion);
        setQuestionTotalTime(res.currentQuestion?.timeLimit || 20);
        setTimeLeft(res.timeLeft ?? res.currentQuestion?.timeLimit ?? 20);
        initQuestionInputs(res.currentQuestion);
        if (res.activePowerUps) setActivePowerUps(res.activePowerUps);
        if (Array.isArray(res.eliminatedOptionIds)) setEliminatedOptionIds(res.eliminatedOptionIds);
        setPhase(res.answered ? 'answered' : 'question');
      } else if (gs === 'result') {
        setCurrentQuestion(res.currentQuestion || null);
        if (res.resultData) {
          setResultData(res.resultData);
          if (typeof res.resultData.totalScore === 'number') setScore(res.resultData.totalScore);
          if (typeof res.resultData.streak === 'number') setStreak(res.resultData.streak);
        }
        setPhase('result');
      } else if (gs === 'leaderboard') {
        setLeaderboardData(res.leaderboardData ? { leaderboard: res.leaderboardData, myRank: res.myRank, isLastQuestion: res.isLastQuestion } : { leaderboard: [], myRank: res.myRank, isLastQuestion: res.isLastQuestion });
        setPhase('leaderboard');
      } else if (gs === 'podium') {
        setPodiumData(res.podiumData || null);
        setPhase('podium');
      } else {
        setPhase('lobby');
      }
    };

    const emitJoin = () => {
      socket.emit('join-lobby', {
        sessionId: sess.id,
        pin: sess.pin,
        nickname: nick,
        avatar: chosenAvatar,
        playerId: existingPlayerId || playerRef.current?.id,
        reconnectToken: existingToken || playerRef.current?.reconnectToken
      }, applyJoinState);
    };

    socket.on('connect', emitJoin);
    if (socket.connected) {
      emitJoin();
    } else {
      socket.connect();
    }
    socket.on('connect_error', () => {
      setLoading(false);
      setError('Connection error. Retrying...');
    });
    socket.on('lobby-update', (data) => {
      if (typeof data?.playerCount === 'number') setPlayerCount(data.playerCount);
      if (typeof data?.readyCount === 'number') setReadyCount(data.readyCount);
      if (typeof data?.isLocked === 'boolean') setIsLocked(data.isLocked);
    });
    socket.on('live-reaction', (data) => {
      if (data?.emoji) spawnFloatingReaction(data.emoji, data.nickname, data.avatar);
    });
    socket.on('question-intro', (data) => {
      setResultData(null);
      initQuestionInputs(null);
      setIntroData({
        questionIndex: data.questionIndex,
        totalQuestions: data.totalQuestions,
        questionText: data.questionText || '',
        countdown: data.countdown ?? 3
      });
      setPhase('intro');
    });
    socket.on('intro-tick', (data) => {
      setIntroData((prev) => ({ ...prev, countdown: data.timeLeft ?? data.countdown ?? 0 }));
    });
    socket.on('question-start', (q) => {
      setCurrentQuestion(q);
      setQuestionTotalTime(q.timeLimit || 20);
      setTimeLeft(q.timeLimit || 20);
      setResultData(null);
      initQuestionInputs(q);
      setPhase('question');
    });
    socket.on('timer-tick', (data) => {
      setTimeLeft(data.timeLeft);
      if (data.timeLeft > 0 && phaseRef.current === 'question') {
        if (data.timeLeft <= 5) sound.playHurryTick();
        else sound.playTick();
      }
    });
    socket.on('player-question-result', (res) => {
      setResultData(res);
      if (res.powerUps) setPowerUps(res.powerUps);
      if (typeof res.totalScore === 'number') setScore(res.totalScore);
      if (typeof res.streak === 'number') setStreak(res.streak);
      setQuestionOutcomes((prev) => ({
        ...prev,
        [currentQuestion?.questionIndex ?? 0]: res.isPoll ? 'poll' : (res.isCorrect ? 'correct' : 'wrong')
      }));
      if (!res.isPoll) {
        if (res.isCorrect) {
          sound.playCorrect();
          confetti({ particleCount: res.streak >= 3 ? 110 : res.streak >= 2 ? 75 : 42, spread: 70, origin: { y: 0.72 } });
        } else {
          sound.playWrong();
        }
      }
      setPhase('result');
    });
    socket.on('question-result', (data) => {
      setResultData((prev) => prev || {
        isCorrect: false,
        isPoll: data?.isPoll,
        pointsAwarded: 0,
        totalScore: score,
        streak: 0,
        explanation: data?.explanation || '',
        correctOptionIds: data?.correctOptionIds || [],
        correctOptions: data?.correctOptions || []
      });
      setPhase((curr) => (curr === 'question' || curr === 'answered' ? 'result' : curr));
    });
    socket.on('show-leaderboard', (data) => {
      setLeaderboardData({
        leaderboard: data?.leaderboard || [],
        myRank: data?.myRank || null,
        isLastQuestion: Boolean(data?.isLastQuestion)
      });
      setPhase('leaderboard');
    });
    socket.on('game-paused', (data) => {
      if (data?.paused === false) {
        const from = data?.resumedState;
        if (from === 'question') setPhase(selectedOptionId || textAnswer ? 'answered' : 'question');
        else if (from === 'result') setPhase('result');
        else if (from === 'leaderboard') setPhase('leaderboard');
        else if (from === 'intro') setPhase('intro');
        else setPhase('lobby');
      } else {
        setPhase('paused');
      }
    });
    socket.on('game-podium', (data) => {
      sound.playFanfare();
      confetti({ particleCount: 180, spread: 100, origin: { y: 0.62 } });
      setPodiumData(data);
      setPhase('podium');
    });
    socket.on('player-kicked', () => {
      clearPlayerSession();
      setPhase('kicked');
      socket.emit('leave-session');
    });
    socket.on('game-ended', () => {
      if (phaseRef.current !== 'podium') setPhase('ended');
    });
  };

  // --- SELF-PACED MODE ---
  const joinSelfPaced = async (sess, nick, chosenAvatar, existingPlayerId = null, existingToken = null) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/api/sessions/${sess.id}/self-paced/join`, {
        method: 'POST',
        body: JSON.stringify({
          nickname: nick,
          avatar: chosenAvatar,
          playerId: existingPlayerId || undefined,
          reconnectToken: existingToken || undefined
        })
      });

      const joined = data.player;
      setPlayer(joined);
      setQuizTitle(data.quizTitle || sess.quizTitle || 'Challenge');
      if (data.quizTheme) setQuizTheme(data.quizTheme);
      setMode('self_paced');
      setScore(data.score || 0);
      setStreak(data.streak || 0);
      if (data.powerUps) setPowerUps(data.powerUps);
      if (data.activePowerUps) setActivePowerUps(data.activePowerUps);
      setMissedIds(data.missedQuestionIds || []);
      setRedemptionsRemaining(data.redemptionsRemaining ?? 2);
      setInRedemption(false);

      savePlayerSession({
        sessionId: joined.sessionId,
        pin: joined.pin,
        playerId: joined.id,
        nickname: joined.nickname,
        avatar: joined.avatar,
        reconnectToken: joined.reconnectToken
      });

      const qs = data.questions || [];
      const answeredSet = new Set(data.answeredQuestionIds || []);
      setSpQuestions(qs);

      const firstUnanswered = qs.findIndex((q) => !answeredSet.has(q.id));
      if (firstUnanswered === -1) {
        const eligibleRedemption = qs.filter((q) => (data.missedQuestionIds || []).includes(q.id)).slice(0, data.redemptionsRemaining ?? 0);
        if (eligibleRedemption.length > 0) {
          setRedemptionQueue(eligibleRedemption);
          setPhase('redemption_intro');
        } else {
          await fetchSelfPacedLeaderboard(joined.sessionId, joined.id);
          setPhase('podium');
        }
      } else {
        setSpIndex(firstUnanswered);
        setCurrentQuestion(qs[firstUnanswered]);
        initQuestionInputs(qs[firstUnanswered]);
        setSpResult(null);
        spStartRef.current = Date.now();
        setPhase('question');
      }
    } catch (err) {
      if (existingPlayerId) clearPlayerSession();
      setError(err.message || 'Could not join challenge.');
      setPhase('nickname');
    } finally {
      setLoading(false);
    }
  };

  const fetchSelfPacedLeaderboard = async (sessionId, playerId) => {
    try {
      const data = await apiFetch(`/api/sessions/${sessionId}/self-paced/leaderboard?playerId=${encodeURIComponent(playerId)}`);
      const lb = data.leaderboard || [];
      setPodiumData({
        quizTitle,
        podium: lb.slice(0, 3),
        leaderboard: lb,
        totalPlayers: data.totalPlayers || lb.length,
        myRank: data.myRank
      });
    } catch (err) {
      setError(err.message || 'Failed to load standings.');
    }
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    sound.init();
    const cleanNick = nickname.trim();
    if (!cleanNick) {
      setError('Please enter a display name.');
      return;
    }
    if (!sessionInfo) {
      setPhase('pin');
      return;
    }
    if (sessionInfo.mode === 'self_paced') {
      await joinSelfPaced(sessionInfo, cleanNick, avatar);
    } else {
      connectLiveSocket(sessionInfo, cleanNick, avatar);
    }
  };

  const handleToggleReady = () => {
    if (!socketRef.current || !player) return;
    sound.playSelect();
    socketRef.current.emit('player-toggle-ready', { sessionId: player.sessionId, playerId: player.id }, (res) => {
      if (res?.success) {
        setIsReady(Boolean(res.ready));
        setReadyCount(res.readyCount ?? 0);
      }
    });
  };

  const handleWarmupTap = () => {
    sound.init();
    sound.playTick();
    setWarmupTaps((prev) => {
      const next = prev + 1;
      if (next % 10 === 0) {
        sound.playCorrect();
        confetti({ particleCount: 32, spread: 55, origin: { y: 0.7 } });
      }
      return next;
    });
  };

  const handleSendReaction = (emoji) => {
    sound.init();
    sound.playSelect();
    if (mode === 'live' && socketRef.current && player) {
      socketRef.current.emit('send-reaction', { sessionId: player.sessionId, playerId: player.id, emoji });
    } else {
      spawnFloatingReaction(emoji, player?.nickname, player?.avatar);
    }
  };

  const handleActivatePowerUp = async (type) => {
    if (!player || phase !== 'question' || submitting || inRedemption) return;
    if ((powerUps[type] || 0) <= 0 || activePowerUps[type]) return;
    sound.init();
    sound.playSelect();

    if (mode === 'self_paced') {
      try {
        const res = await apiFetch(`/api/sessions/${player.sessionId}/self-paced/powerup`, {
          method: 'POST',
          body: JSON.stringify({
            playerId: player.id,
            reconnectToken: player.reconnectToken,
            questionId: currentQuestion?.id,
            type
          })
        });
        if (res.powerUps) setPowerUps(res.powerUps);
        if (res.activePowerUps) setActivePowerUps(res.activePowerUps);
        if (Array.isArray(res.eliminatedOptionIds) && res.eliminatedOptionIds.length > 0) {
          setEliminatedOptionIds(res.eliminatedOptionIds);
        }
      } catch (err) {
        setError(err.message || 'Could not use power-up.');
      }
    } else if (socketRef.current) {
      socketRef.current.emit('use-powerup', { sessionId: player.sessionId, playerId: player.id, type }, (res) => {
        if (res?.success) {
          if (res.powerUps) setPowerUps(res.powerUps);
          if (res.activePowerUps) setActivePowerUps(res.activePowerUps);
          if (Array.isArray(res.eliminatedOptionIds) && res.eliminatedOptionIds.length > 0) {
            setEliminatedOptionIds(res.eliminatedOptionIds);
          }
        } else if (res?.error) {
          setError(res.error);
        }
      });
    }
  };

  const handleMoveOrderedItem = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= orderedItems.length) return;
    sound.playSelect();
    setOrderedItems((prev) => {
      const next = [...prev];
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const handleLiveSubmitAnswer = ({ optionId = null, optionIds = null, orderedIds = null, answer = '' }) => {
    if (!socketRef.current || !player || submitting || phase !== 'question') return;
    sound.playSelect();
    setSubmitting(true);
    if (optionId) setSelectedOptionId(optionId);
    socketRef.current.emit('submit-answer', {
      sessionId: player.sessionId,
      playerId: player.id,
      optionId,
      optionIds,
      orderedIds,
      answerText: answer,
      wagerTier: currentQuestion?.type === 'poll' ? 'normal' : wagerTier
    }, (res) => {
      setSubmitting(false);
      if (res && res.success) {
        setPhase('answered');
      } else if (res?.error) {
        setError(res.error);
      }
    });
  };

  const handleSelfPacedSubmit = async ({ optionId = null, optionIds = null, orderedIds = null, answer = '' }) => {
    if (!player || !currentQuestion || submitting || spResult) return;
    sound.playSelect();
    setSubmitting(true);
    setError('');
    if (optionId) setSelectedOptionId(optionId);
    const timeTakenMs = Math.max(0, Date.now() - spStartRef.current);

    try {
      const res = await apiFetch(`/api/sessions/${player.sessionId}/self-paced/answer`, {
        method: 'POST',
        body: JSON.stringify({
          playerId: player.id,
          reconnectToken: player.reconnectToken,
          questionId: currentQuestion.id,
          optionId,
          optionIds,
          orderedIds,
          answerText: answer,
          wagerTier: currentQuestion.type === 'poll' || inRedemption ? 'normal' : wagerTier,
          isRedemption: inRedemption,
          timeTakenMs
        })
      });
      setSpResult(res);
      if (res.powerUps) setPowerUps(res.powerUps);
      if (typeof res.totalScore === 'number') setScore(res.totalScore);
      if (typeof res.streak === 'number') setStreak(res.streak);

      if (!inRedemption) {
        setQuestionOutcomes((prev) => ({
          ...prev,
          [spIndex]: res.isPoll ? 'poll' : (res.isCorrect ? 'correct' : 'wrong')
        }));
        if (!res.isPoll && !res.isCorrect) {
          setMissedIds((prev) => (prev.includes(currentQuestion.id) ? prev : [...prev, currentQuestion.id]));
        }
      } else {
        setRedemptionsRemaining((r) => Math.max(0, r - 1));
      }

      const yourText = optionIds
        ? (currentQuestion.options || []).filter((o) => optionIds.includes(o.id)).map((o) => o.option_text).join(', ')
        : orderedIds
          ? orderedIds.map((id) => (currentQuestion.options || []).find((o) => o.id === id)?.option_text || '').join(' → ')
          : optionId
            ? (currentQuestion.options || []).find((o) => o.id === optionId)?.option_text || ''
            : answer;

      setSpReviewLog((prev) => [
        ...prev,
        {
          questionText: `${inRedemption ? '[Redemption] ' : ''}${currentQuestion.questionText}`,
          type: currentQuestion.type,
          yourAnswer: yourText,
          correctAnswers: (res.correctOptions || []).map((c) => (typeof c === 'string' ? c : c?.option_text)).filter(Boolean),
          isCorrect: res.isCorrect,
          isPoll: res.isPoll,
          pointsAwarded: res.pointsAwarded,
          explanation: res.explanation || ''
        }
      ]);

      if (!res.isPoll) {
        if (res.isCorrect) {
          sound.playCorrect();
          confetti({ particleCount: res.streak >= 3 ? 110 : res.streak >= 2 ? 75 : 42, spread: 70, origin: { y: 0.72 } });
        } else {
          sound.playWrong();
        }
      }
      setPhase('result');
    } catch (err) {
      setError(err.message || 'Could not submit answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const startRedemptionRound = () => {
    if (redemptionQueue.length === 0) return;
    sound.playSelect();
    setInRedemption(true);
    setRedemptionIdx(0);
    setCurrentQuestion(redemptionQueue[0]);
    initQuestionInputs(redemptionQueue[0]);
    setSpResult(null);
    spStartRef.current = Date.now();
    setPhase('question');
  };

  const skipRedemptionToPodium = async () => {
    sound.playFanfare();
    confetti({ particleCount: 160, spread: 100, origin: { y: 0.62 } });
    await fetchSelfPacedLeaderboard(player.sessionId, player.id);
    setPhase('podium');
  };

  const handleSelfPacedNext = async () => {
    if (inRedemption) {
      const nextR = redemptionIdx + 1;
      if (nextR >= redemptionQueue.length) {
        await skipRedemptionToPodium();
        return;
      }
      setRedemptionIdx(nextR);
      setCurrentQuestion(redemptionQueue[nextR]);
      initQuestionInputs(redemptionQueue[nextR]);
      setSpResult(null);
      spStartRef.current = Date.now();
      setPhase('question');
      return;
    }

    const nextIdx = spIndex + 1;
    if (nextIdx >= spQuestions.length) {
      const eligible = spQuestions.filter((q) => missedIds.includes(q.id)).slice(0, redemptionsRemaining);
      if (eligible.length > 0) {
        setRedemptionQueue(eligible);
        setPhase('redemption_intro');
        return;
      }
      await skipRedemptionToPodium();
      return;
    }
    setSpIndex(nextIdx);
    setCurrentQuestion(spQuestions[nextIdx]);
    initQuestionInputs(spQuestions[nextIdx]);
    setSpResult(null);
    spStartRef.current = Date.now();
    setPhase('question');
  };

  const handleLeave = () => {
    clearPlayerSession();
    if (socketRef.current) {
      socketRef.current.emit('leave-session');
      ['connect', 'connect_error', 'lobby-update', 'live-reaction', 'question-intro', 'intro-tick', 'question-start', 'timer-tick', 'player-question-result', 'question-result', 'show-leaderboard', 'game-paused', 'game-podium', 'player-kicked', 'game-ended']
        .forEach((ev) => socketRef.current.off(ev));
      socketRef.current = null;
    }
    setPlayer(null);
    setSessionInfo(null);
    setPodiumData(null);
    setResultData(null);
    setSpResult(null);
    setInRedemption(false);
    setMissedIds([]);
    setRedemptionQueue([]);
    setScore(0);
    setStreak(0);
    setError('');
    setPhase('pin');
    window.location.hash = '#/';
  };

  const activeResult = mode === 'self_paced' ? spResult : resultData;
  const fullBoard = podiumData?.leaderboard || podiumData?.podium || [];
  const myPodiumEntry = fullBoard.find((p) => p.id === player?.id);
  const totalQCount = currentQuestion?.totalQuestions || spQuestions.length || 0;
  const currentQIdx = currentQuestion?.questionIndex ?? spIndex;
  const isFever = streak >= 3 && ['question', 'answered', 'result', 'leaderboard'].includes(phase);
  const themeProps = getQuizThemeProps(quizTheme);

  return (
    <div className={`app-container ${['pin', 'nickname'].includes(phase) ? '' : themeProps.className}`} style={['pin', 'nickname'].includes(phase) ? undefined : themeProps.style}>
      {/* Full-Screen Overdrive / Blaze Vignette when on a 3+ Streak */}
      {isFever && <div className="fever-vignette" aria-hidden="true" />}

      {/* Live Floating Emoji Reaction Stage */}
      <div className="reaction-stage">
        {floatingReactions.map((r) => (
          <div key={r.id} className="reaction-bubble" style={{ left: `${r.leftPct}%` }}>
            <span style={{ fontSize: '1.28rem' }}>{r.emoji}</span>
            {r.senderName && <span>{r.senderAvatar} {r.senderName}</span>}
          </div>
        ))}
      </div>

      <nav className="navbar">
        <div className="brand-logo" onClick={() => { window.location.hash = '#/'; }} style={{ cursor: 'pointer' }}>
          <div className="brand-mark">PS</div>
          <span className="shimmer-text">PS SkillSift</span>
          {player && <span className="brand-badge">{player.avatar || '🦊'} {player.nickname}</span>}
        </div>
        <div className="navbar-actions">
          {player && phase !== 'pin' && phase !== 'nickname' && (
            <div className="pill pill-info" title="Current Score">
              <AnimatedNumber value={score} suffix=" pts" />
            </div>
          )}
          {streak >= 2 && (
            <div className="streak-badge">🔥 {streak} streak</div>
          )}
          <SoundToggle />
          <ThemeToggle />
          {player && (
            <button type="button" className="btn btn-secondary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.84rem' }} onClick={handleLeave}>
              Leave
            </button>
          )}
        </div>
      </nav>

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', gap: '1rem' }}>
        {error && phase !== 'pin' && phase !== 'nickname' && (
          <div className="pill pill-danger" style={{ position: 'fixed', bottom: '1.25rem', left: '50%', transform: 'translateX(-50%)', zIndex: 95, padding: '0.6rem 1.1rem' }}>
            {error}
          </div>
        )}

        {/* 1. ENTER PIN */}
        {phase === 'pin' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '470px', padding: '2.5rem 2.2rem', textAlign: 'center' }}>
            <div className="pill pill-warning" style={{ marginBottom: '0.9rem' }}>⚡ Interactive Quiz Arena</div>
            <h1 className="shimmer-text" style={{ fontSize: '2.35rem', fontWeight: 900, marginBottom: '0.55rem', letterSpacing: '-0.6px' }}>
              Enter the Arena
            </h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.6rem', lineHeight: 1.5 }}>
              Type the 6-digit Game PIN to battle live with wagers, power-ups, multi-select, ordering challenges &amp; instant reactions.
            </p>
            {error && <div className="pill pill-danger" style={{ marginBottom: '1rem', width: '100%', justifyContent: 'center', padding: '0.6rem' }}>{error}</div>}
            <form onSubmit={handlePinSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="form-input tabular-nums"
                placeholder="000000"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ textAlign: 'center', fontSize: '2.25rem', fontWeight: 900, letterSpacing: '0.3em', padding: '0.95rem' }}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" style={{ padding: '0.95rem', fontSize: '1.08rem' }} disabled={loading || pinInput.length !== 6}>
                {loading ? 'Checking PIN...' : 'Enter Arena'}
              </button>
            </form>
            <div style={{ marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-subtle)' }}>
              <button type="button" className="btn btn-secondary" style={{ fontSize: '0.85rem', padding: '0.5rem 1.05rem' }} onClick={() => { window.location.hash = '#/login'; }}>
                Host / Creator Sign In
              </button>
            </div>
          </div>
        )}

        {/* 2. NICKNAME & AVATAR */}
        {phase === 'nickname' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '510px', padding: '2rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
              <div className="pill pill-success" style={{ marginBottom: '0.6rem' }}>
                {mode === 'self_paced' ? '⚡ Self-Paced Challenge' : '🎯 Live Arena'} · PIN {sessionInfo?.pin}
              </div>
              <h2 className="shimmer-text" style={{ fontSize: '1.6rem', fontWeight: 900, marginBottom: '0.25rem' }}>{quizTitle}</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Pick your avatar and claim your arena name</p>
            </div>

            {error && <div className="pill pill-danger" style={{ marginBottom: '1rem', width: '100%', justifyContent: 'center', padding: '0.6rem' }}>{error}</div>}

            <form onSubmit={handleJoinSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.55rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Choose Avatar
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', justifyContent: 'center' }}>
                  {AVATARS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => { sound.init(); sound.playSelect(); setAvatar(av); }}
                      className={`avatar-pill ${avatar === av ? 'active' : ''}`}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Your Name
                </div>
                <input
                  type="text"
                  maxLength={24}
                  className="form-input"
                  placeholder="Enter your nickname..."
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  autoFocus
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPhase('pin')}>
                  Back
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={loading || !nickname.trim()}>
                  {loading ? 'Joining...' : mode === 'self_paced' ? 'Start Challenge' : 'Join Lobby'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* 3. INTERACTIVE LOBBY */}
        {phase === 'lobby' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '640px', padding: '2.15rem', textAlign: 'center' }}>
            <div className="animate-float" style={{ fontSize: '4rem', marginBottom: '0.35rem', cursor: 'pointer', userSelect: 'none' }} onClick={handleWarmupTap} title="Tap to charge!">
              {player?.avatar || '🦊'}
            </div>
            <h2 className="shimmer-text" style={{ fontSize: '1.9rem', fontWeight: 900, marginBottom: '0.25rem' }}>
              You&apos;re in, {player?.nickname}!
            </h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Waiting for the host to launch <strong>{quizTitle}</strong>
            </p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
              <span className="pill pill-info tabular-nums">{playerCount} Players Joined</span>
              <span className="pill pill-success tabular-nums">{readyCount} / {playerCount} Ready</span>
              {isLocked && <span className="pill pill-warning">Lobby Locked</span>}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center', marginBottom: '1.35rem' }}>
              <button
                type="button"
                onClick={handleToggleReady}
                className={`btn ${isReady ? 'btn-primary' : 'btn-secondary'}`}
                style={{ minWidth: '175px' }}
              >
                {isReady ? '✓ Ready to Play!' : '✋ Mark Myself Ready'}
              </button>
              <button
                type="button"
                onClick={handleWarmupTap}
                className="btn btn-accent tabular-nums"
              >
                ⚡ Warmup Charge ({warmupTaps})
              </button>
            </div>

            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '0.5rem' }}>
              Send Live Reaction to Big Screen
            </div>
            <div className="reaction-dock">
              {REACTIONS.map((em) => (
                <button key={em} type="button" className="reaction-btn" onClick={() => handleSendReaction(em)}>
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 4. QUESTION INTRO */}
        {phase === 'intro' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '640px', padding: '2.75rem', textAlign: 'center' }}>
            <div className="pill pill-info" style={{ marginBottom: '1rem' }}>
              Question {introData.questionIndex + 1} of {introData.totalQuestions}
            </div>
            <h2 style={{ fontSize: '1.75rem', marginBottom: '1.5rem', lineHeight: 1.35 }}>
              {introData.questionText || 'Get ready!'}
            </h2>
            <div className="shimmer-text tabular-nums countdown-beat" key={`cd-${introData.countdown}`} style={{ fontSize: '4.25rem', fontWeight: 900 }}>
              {introData.countdown}
            </div>
          </div>
        )}

        {/* 4.5 SELF-PACED REDEMPTION INTRO */}
        {phase === 'redemption_intro' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '540px', padding: '2.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: '3.4rem', marginBottom: '0.6rem' }} className="animate-float">⚡</div>
            <div className="pill pill-warning" style={{ marginBottom: '0.75rem' }}>Second-Chance Round</div>
            <h2 className="shimmer-text" style={{ fontSize: '1.9rem', fontWeight: 900, marginBottom: '0.5rem' }}>
              Redemption Round!
            </h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: 1.55 }}>
              You can retry <strong>{redemptionQueue.length} missed question{redemptionQueue.length === 1 ? '' : 's'}</strong> right now for <strong>50% comeback points</strong> before the final standings!
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" style={{ padding: '0.85rem 1.7rem' }} onClick={startRedemptionRound}>
                ⚡ Start Redemption
              </button>
              <button type="button" className="btn btn-secondary" onClick={skipRedemptionToPodium}>
                Skip to Standings
              </button>
            </div>
          </div>
        )}

        {/* 5. ACTIVE QUESTION */}
        {phase === 'question' && currentQuestion && (
          <div style={{ width: '100%', maxWidth: '920px', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
            {!inRedemption && totalQCount > 1 && (
              <div className="progress-map">
                {Array.from({ length: totalQCount }).map((_, idx) => {
                  const outcome = questionOutcomes[idx];
                  const cls = outcome === 'correct' || outcome === 'poll'
                    ? 'done-correct'
                    : outcome === 'wrong'
                      ? 'done-wrong'
                      : idx === currentQIdx
                        ? 'current'
                        : '';
                  return <div key={idx} className={`progress-step ${cls}`} />;
                })}
              </div>
            )}

            <div key={`qcard-${currentQIdx}-${inRedemption ? 'r' : 'm'}`} className={`glass-panel spotlight-card ${themeProps.animClass}`} style={{ padding: '1.35rem 1.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span className="pill pill-info tabular-nums">
                    {inRedemption ? `⚡ Redemption ${redemptionIdx + 1}/${redemptionQueue.length}` : `Question ${currentQIdx + 1} of ${totalQCount || 1}`}
                  </span>
                  {currentQuestion.type === 'multi_select' && <span className="pill pill-warning">Pick All That Apply</span>}
                  {currentQuestion.type === 'ordering' && <span className="pill pill-warning">Arrange in Order</span>}
                  {currentQuestion.type === 'poll' && <span className="pill pill-warning">Opinion Poll</span>}
                  {currentQuestion.type === 'type_answer' && <span className="pill pill-warning">Type Answer</span>}
                  {activePowerUps.double_points && <span className="pill pill-warning">⚡ 2× ACTIVE</span>}
                  {activePowerUps.streak_shield && <span className="pill pill-success">🛡️ SHIELD ARMED</span>}
                </div>
                {mode === 'live' && <CircularTimer timeLeft={timeLeft} totalTime={questionTotalTime} />}
              </div>

              <h2 style={{ fontSize: 'clamp(1.2rem, 3.2vw, 1.55rem)', lineHeight: 1.35, marginBottom: currentQuestion.mediaUrl ? '0.9rem' : 0 }}>
                {currentQuestion.questionText}
              </h2>

              {currentQuestion.mediaUrl && (
                <div style={{ textAlign: 'center', marginTop: '0.75rem' }}>
                  <img
                    src={currentQuestion.mediaUrl}
                    alt="Question media"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    style={{ maxHeight: '220px', maxWidth: '100%', borderRadius: '12px', objectFit: 'contain' }}
                  />
                </div>
              )}
            </div>

            {/* Confidence Wager & Power-Ups Bar (hidden during Poll & Redemption) */}
            {currentQuestion.type !== 'poll' && !inRedemption && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                <div className="wager-bar">
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Stake:</span>
                  {WAGER_OPTIONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      title={w.desc}
                      className={`wager-chip ${wagerTier === w.id ? 'active' : ''}`}
                      onClick={() => { sound.playSelect(); setWagerTier(w.id); }}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>

                <div className="powerup-bar">
                  <button
                    type="button"
                    className={`powerup-btn ${activePowerUps.fifty_fifty ? 'active' : ''}`}
                    disabled={
                      (powerUps.fifty_fifty || 0) <= 0 ||
                      Boolean(activePowerUps.fifty_fifty) ||
                      ['type_answer', 'ordering'].includes(currentQuestion.type) ||
                      (currentQuestion.options || []).length < 3
                    }
                    onClick={() => handleActivatePowerUp('fifty_fifty')}
                  >
                    <span>✂️ 50/50</span>
                    <span className="powerup-count tabular-nums">×{powerUps.fifty_fifty || 0}</span>
                  </button>
                  <button
                    type="button"
                    className={`powerup-btn ${activePowerUps.double_points ? 'active' : ''}`}
                    disabled={(powerUps.double_points || 0) <= 0 || Boolean(activePowerUps.double_points)}
                    onClick={() => handleActivatePowerUp('double_points')}
                  >
                    <span>⚡ 2× Points</span>
                    <span className="powerup-count tabular-nums">×{powerUps.double_points || 0}</span>
                  </button>
                  <button
                    type="button"
                    className={`powerup-btn ${activePowerUps.streak_shield ? 'active' : ''}`}
                    disabled={(powerUps.streak_shield || 0) <= 0 || Boolean(activePowerUps.streak_shield)}
                    onClick={() => handleActivatePowerUp('streak_shield')}
                  >
                    <span>🛡️ Shield</span>
                    <span className="powerup-count tabular-nums">×{powerUps.streak_shield || 0}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Answer Inputs by Question Type */}
            {currentQuestion.type === 'type_answer' ? (
              <form
                className="glass-panel spotlight-card"
                style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!textAnswer.trim()) return;
                  if (mode === 'self_paced') handleSelfPacedSubmit({ answer: textAnswer.trim() });
                  else handleLiveSubmitAnswer({ answer: textAnswer.trim() });
                }}
              >
                <input
                  type="text"
                  className="form-input"
                  placeholder="Type your answer (minor typos forgiven on longer answers)..."
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  style={{ fontSize: '1.2rem', padding: '1rem' }}
                  autoFocus
                />
                <button type="submit" className="btn btn-primary" style={{ padding: '0.88rem', fontSize: '1.05rem' }} disabled={submitting || !textAnswer.trim()}>
                  {submitting ? 'Submitting...' : 'Submit Answer'}
                </button>
              </form>
            ) : currentQuestion.type === 'ordering' ? (
              <div className="ordering-list">
                {orderedItems.map((item, idx) => (
                  <div key={item.id} className={`ordering-item opt-stagger-${Math.min(idx + 1, 4)}`}>
                    <span className="ordering-badge tabular-nums">#{idx + 1}</span>
                    <span style={{ flex: 1, fontWeight: 800, fontSize: '1.02rem' }}>{item.option_text}</span>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <button type="button" className="btn btn-secondary" style={{ padding: '0.38rem 0.65rem' }} disabled={idx === 0} onClick={() => handleMoveOrderedItem(idx, -1)}>
                        ↑
                      </button>
                      <button type="button" className="btn btn-secondary" style={{ padding: '0.38rem 0.65rem' }} disabled={idx === orderedItems.length - 1} onClick={() => handleMoveOrderedItem(idx, 1)}>
                        ↓
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '0.92rem', fontSize: '1.05rem', marginTop: '0.35rem' }}
                  disabled={submitting || orderedItems.length === 0}
                  onClick={() => {
                    const orderedIds = orderedItems.map((i) => i.id);
                    if (mode === 'self_paced') handleSelfPacedSubmit({ orderedIds });
                    else handleLiveSubmitAnswer({ orderedIds });
                  }}
                >
                  {submitting ? 'Locking...' : 'Lock Sequence Order'}
                </button>
              </div>
            ) : currentQuestion.type === 'multi_select' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div className={themeProps.answersClass}>
                  {(currentQuestion.options || []).map((opt, idx) => {
                    const colorIdx = typeof opt.color_index === 'number' ? opt.color_index : idx;
                    const colorClass = COLOR_CLASSES[colorIdx % COLOR_CLASSES.length];
                    const shape = SHAPES[colorIdx % SHAPES.length];
                    const isEliminated = eliminatedOptionIds.includes(opt.id);
                    const isPicked = multiSelectedIds.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={submitting || isEliminated}
                        className={`participant-answer-btn opt-stagger-${Math.min(idx + 1, 4)} ${colorClass} ${isPicked ? 'multi-selected' : ''} ${isEliminated ? 'option-eliminated' : ''}`}
                        onClick={() => {
                          sound.playSelect();
                          setMultiSelectedIds((prev) => (prev.includes(opt.id) ? prev.filter((x) => x !== opt.id) : [...prev, opt.id]));
                        }}
                      >
                        <span className="keyboard-key">{isPicked ? '✓' : idx + 1}</span>
                        <span style={{ fontSize: '1.35rem', opacity: 0.92 }}>{shape}</span>
                        <span style={{ flex: 1, textAlign: 'left' }}>{opt.option_text}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '0.92rem', fontSize: '1.05rem', maxWidth: '420px', width: '100%', margin: '0 auto' }}
                  disabled={submitting || multiSelectedIds.length === 0}
                  onClick={() => {
                    if (mode === 'self_paced') handleSelfPacedSubmit({ optionIds: multiSelectedIds });
                    else handleLiveSubmitAnswer({ optionIds: multiSelectedIds });
                  }}
                >
                  {submitting ? 'Submitting...' : `Lock In ${multiSelectedIds.length} Selected`}
                </button>
              </div>
            ) : (
              <div className={themeProps.answersClass} key={`opts-${currentQIdx}-${inRedemption ? 'r' : 'm'}`}>
                {(currentQuestion.options || []).map((opt, idx) => {
                  const colorIdx = typeof opt.color_index === 'number' ? opt.color_index : idx;
                  const colorClass = COLOR_CLASSES[colorIdx % COLOR_CLASSES.length];
                  const shape = SHAPES[colorIdx % SHAPES.length];
                  const isEliminated = eliminatedOptionIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={submitting || isEliminated}
                      className={`participant-answer-btn opt-stagger-${Math.min(idx + 1, 4)} ${colorClass} ${isEliminated ? 'option-eliminated' : ''}`}
                      onClick={() => {
                        if (mode === 'self_paced') handleSelfPacedSubmit({ optionId: opt.id });
                        else handleLiveSubmitAnswer({ optionId: opt.id });
                      }}
                    >
                      <span className="keyboard-key">{idx + 1}</span>
                      <span style={{ fontSize: '1.35rem', opacity: 0.92 }}>{shape}</span>
                      <span style={{ flex: 1, textAlign: 'left' }}>{opt.option_text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 6. ANSWER LOCKED IN */}
        {phase === 'answered' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '480px', padding: '2.25rem', textAlign: 'center' }}>
            <div style={{ fontSize: '3.2rem', marginBottom: '0.65rem' }} className="animate-float">🔒</div>
            <h2 className="shimmer-text" style={{ fontSize: '1.7rem', fontWeight: 900, marginBottom: '0.45rem' }}>Answer Locked In!</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>Waiting for timer or host to reveal results...</p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
              <CircularTimer timeLeft={timeLeft} totalTime={questionTotalTime} />
            </div>
            <div className="reaction-dock">
              {REACTIONS.map((em) => (
                <button key={em} type="button" className="reaction-btn" onClick={() => handleSendReaction(em)}>
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 7. QUESTION RESULT */}
        {phase === 'result' && activeResult && (
          <div
            className={`glass-panel spotlight-card ${!activeResult.isPoll && !activeResult.isCorrect && !(activeResult.creditFactor > 0) ? 'animate-shake' : 'animate-pop'}`}
            style={{ width: '100%', maxWidth: '590px', padding: '2.2rem', textAlign: 'center' }}
          >
            <div className={activeResult.isCorrect && !activeResult.isPoll ? 'shockwave-burst' : ''} style={{ fontSize: '3.6rem', marginBottom: '0.5rem' }}>
              {activeResult.isPoll ? '🗳️' : activeResult.isCorrect ? '✅' : activeResult.creditFactor > 0 ? '🟡' : '❌'}
            </div>
            <h2 style={{ fontSize: '1.9rem', fontWeight: 900, marginBottom: '0.3rem' }}>
              {activeResult.isPoll
                ? 'Vote Recorded!'
                : activeResult.isCorrect
                  ? activeResult.closeMatch ? 'Close Match — Accepted!' : 'Nailed It!'
                  : activeResult.creditFactor > 0
                    ? `Partial Credit (${Math.round(activeResult.creditFactor * 100)}%)`
                    : 'Not Quite!'}
            </h2>
            {!activeResult.isPoll && (
              <div
                style={{
                  fontSize: '1.45rem',
                  fontWeight: 900,
                  color: activeResult.pointsAwarded > 0 ? 'var(--success-text)' : activeResult.pointsAwarded < 0 ? 'var(--danger-text)' : 'var(--text-muted)',
                  marginBottom: '0.85rem'
                }}
                className={`tabular-nums ${activeResult.pointsAwarded > 0 ? 'float-points-badge' : ''}`}
              >
                {activeResult.pointsAwarded > 0 ? `+${activeResult.pointsAwarded.toLocaleString()} pts` : `${activeResult.pointsAwarded.toLocaleString()} pts`}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.15rem' }}>
              <span className="pill pill-info">Total: <AnimatedNumber value={activeResult.totalScore ?? score} suffix=" pts" /></span>
              {activeResult.rank && <span className="pill pill-success tabular-nums">Rank #{activeResult.rank}</span>}
              <RankDeltaBadge delta={activeResult.rankDelta || 0} />
              {(activeResult.streak ?? streak) >= 2 && <span className="streak-badge">🔥 {activeResult.streak ?? streak} Streak</span>}
              {activeResult.doubleUsed && activeResult.pointsAwarded > 0 && <span className="pill pill-warning">⚡ 2× Doubled!</span>}
              {activeResult.wagerPenalty > 0 && <span className="pill pill-danger">Stake Lost: -{activeResult.wagerPenalty}</span>}
              {activeResult.shieldUsed && <span className="pill pill-success">🛡️ Streak Saved!</span>}
              {activeResult.bonusPowerUp && (
                <span className="pill pill-warning">
                  🎁 Unlocked {POWERUP_LABELS[activeResult.bonusPowerUp] || 'Power-Up'}!
                </span>
              )}
            </div>

            {!activeResult.isCorrect && !activeResult.isPoll && Array.isArray(activeResult.correctOptions) && activeResult.correctOptions.length > 0 && (
              <div style={{ background: 'var(--bg-surface-muted)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '0.85rem 1rem', marginBottom: '1rem', textAlign: 'left' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--success-text)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  {currentQuestion?.type === 'ordering' ? 'Exact Order' : 'Correct Answer'}
                </div>
                <div style={{ fontWeight: 700 }}>
                  {activeResult.correctOptions
                    .map((c) => (typeof c === 'string' ? c : c?.option_text))
                    .filter(Boolean)
                    .join(currentQuestion?.type === 'ordering' ? ' → ' : ', ')}
                </div>
              </div>
            )}

            {activeResult.explanation && (
              <div style={{ background: 'var(--brand-primary-soft)', border: '1px solid var(--brand-primary)', borderRadius: '12px', padding: '0.9rem 1rem', marginBottom: '1.15rem', textAlign: 'left' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--brand-primary-text)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  Explanation
                </div>
                <div style={{ fontSize: '0.95rem', lineHeight: 1.45 }}>{activeResult.explanation}</div>
              </div>
            )}

            {mode === 'self_paced' ? (
              <button type="button" className="btn btn-primary" style={{ width: '100%', padding: '0.88rem', fontSize: '1.05rem', marginBottom: '1rem' }} onClick={handleSelfPacedNext}>
                {inRedemption
                  ? (redemptionIdx + 1 >= redemptionQueue.length ? 'See Final Standings & Review' : 'Next Redemption Question →')
                  : (spIndex + 1 >= spQuestions.length ? (missedIds.length > 0 && redemptionsRemaining > 0 ? 'Continue to Redemption →' : 'View Final Standings & Review') : 'Next Question →')}
              </button>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '0.9rem' }}>Waiting for host to advance...</p>
            )}

            <div className="reaction-dock">
              {REACTIONS.map((em) => (
                <button key={em} type="button" className="reaction-btn" onClick={() => handleSendReaction(em)}>
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 8. LIVE LEADERBOARD */}
        {phase === 'leaderboard' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '650px', padding: '2rem', textAlign: 'center' }}>
            <div style={{ marginBottom: '1.25rem' }}>
              <div className="pill pill-info" style={{ marginBottom: '0.5rem' }}>
                {leaderboardData.isLastQuestion ? 'Final Standings Incoming' : 'Live Standings'}
              </div>
              <h2 className="shimmer-text" style={{ fontSize: '1.8rem', fontWeight: 900 }}>Leaderboard</h2>
              {leaderboardData.myRank && (
                <p style={{ color: 'var(--text-muted)' }}>
                  You are currently <strong>#{leaderboardData.myRank.rank || leaderboardData.myRank}</strong>{' '}
                  <RankDeltaBadge delta={leaderboardData.myRank.rankDelta || 0} />
                </p>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '340px', overflowY: 'auto', marginBottom: '1.15rem', textAlign: 'left' }}>
              {(leaderboardData.leaderboard || []).slice(0, 15).map((entry, idx) => {
                const isMe = entry.id === player?.id;
                return (
                  <div
                    key={entry.id}
                    className={`animate-rise stagger-${Math.min(idx + 1, 6)}`}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '0.78rem 1rem', borderRadius: '12px',
                      background: isMe ? 'var(--brand-primary-soft)' : 'var(--bg-surface-muted)',
                      border: isMe ? '1.5px solid var(--brand-primary)' : '1px solid var(--border-subtle)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <span className="tabular-nums" style={{ fontWeight: 900, minWidth: '1.75rem' }}>#{entry.rank}</span>
                      <span style={{ fontSize: '1.25rem' }}>{entry.avatar || '🦊'}</span>
                      <span style={{ fontWeight: isMe ? 800 : 600 }}>{entry.nickname} {isMe ? '(You)' : ''}</span>
                      <RankDeltaBadge delta={entry.rankDelta || 0} />
                    </div>
                    <span className="tabular-nums" style={{ fontWeight: 900 }}>
                      <AnimatedNumber value={entry.score || 0} suffix=" pts" />
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="reaction-dock">
              {REACTIONS.map((em) => (
                <button key={em} type="button" className="reaction-btn" onClick={() => handleSendReaction(em)}>
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 9. PAUSED */}
        {phase === 'paused' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '460px', padding: '2.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>⏸️</div>
            <h2 style={{ fontSize: '1.65rem', marginBottom: '0.5rem' }}>Session Paused</h2>
            <p style={{ color: 'var(--text-muted)' }}>The host paused the arena. Hang tight, we&apos;ll resume shortly!</p>
          </div>
        )}

        {/* 10. FINAL PODIUM, FULL LEADERBOARD & SELF-PACED REVIEW */}
        {phase === 'podium' && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '780px', padding: '2rem', textAlign: 'center' }}>
            <div style={{ marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '3.2rem', marginBottom: '0.35rem' }} className="crown-bob">👑</div>
              <h2 className="shimmer-text" style={{ fontSize: '2.05rem', fontWeight: 900, marginBottom: '0.25rem' }}>{quizTitle || 'Final Results'}</h2>
              {myPodiumEntry && (
                <p style={{ color: 'var(--text-muted)' }}>
                  You finished <strong>#{myPodiumEntry.rank}</strong> out of {podiumData?.totalPlayers || fullBoard.length} with{' '}
                  <strong><AnimatedNumber value={myPodiumEntry.score || 0} suffix=" pts" /></strong>!
                </p>
              )}
            </div>

            {fullBoard.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: '320px', overflowY: 'auto', marginBottom: '1.25rem', textAlign: 'left' }}>
                {fullBoard.map((entry) => {
                  const isMe = entry.id === player?.id;
                  const medal = entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`;
                  return (
                    <div
                      key={entry.id}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '0.82rem 1rem', borderRadius: '12px',
                        background: isMe ? 'var(--brand-primary-soft)' : 'var(--bg-surface-muted)',
                        border: isMe ? '1.5px solid var(--brand-primary)' : '1px solid var(--border-subtle)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <span className="tabular-nums" style={{ fontWeight: 800, minWidth: '2rem' }}>{medal}</span>
                        <span style={{ fontSize: '1.3rem' }}>{entry.avatar || '🦊'}</span>
                        <span style={{ fontWeight: isMe ? 800 : 600 }}>{entry.nickname} {isMe ? '(You)' : ''}</span>
                      </div>
                      <span className="tabular-nums" style={{ fontWeight: 900 }}>{(entry.score || 0).toLocaleString()} pts</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '1.15rem' }}>
              {mode === 'self_paced' && spReviewLog.length > 0 && (
                <button type="button" className="btn btn-accent" onClick={() => setShowReview((v) => !v)}>
                  {showReview ? 'Hide Question Review' : `Review Answers (${spReviewLog.length})`}
                </button>
              )}
              {mode === 'self_paced' && player && (
                <button type="button" className="btn btn-secondary" onClick={() => fetchSelfPacedLeaderboard(player.sessionId, player.id)}>
                  Refresh Standings
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={handleLeave}>
                Join Another Session
              </button>
            </div>

            {showReview && spReviewLog.length > 0 && (
              <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
                {spReviewLog.map((item, i) => (
                  <div key={i} style={{ padding: '0.85rem 1rem', borderRadius: '12px', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                      <span style={{ fontWeight: 800 }}>Q{i + 1}. {item.questionText}</span>
                      <span className={`pill ${item.isPoll ? 'pill-info' : item.isCorrect ? 'pill-success' : 'pill-danger'}`}>
                        {item.isPoll ? 'Poll' : item.isCorrect ? `+${item.pointsAwarded} pts` : 'Missed'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      <strong>Your answer:</strong> {item.yourAnswer || '—'}
                      {!item.isCorrect && !item.isPoll && item.correctAnswers?.length > 0 && (
                        <> · <strong style={{ color: 'var(--success-text)' }}>Correct:</strong> {item.correctAnswers.join(', ')}</>
                      )}
                    </div>
                    {item.explanation && (
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                        💡 {item.explanation}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="reaction-dock">
              {REACTIONS.map((em) => (
                <button key={em} type="button" className="reaction-btn" onClick={() => handleSendReaction(em)}>
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 11. KICKED / ENDED */}
        {(phase === 'kicked' || phase === 'ended') && (
          <div className="glass-panel spotlight-card animate-pop" style={{ width: '100%', maxWidth: '460px', padding: '2.25rem', textAlign: 'center' }}>
            <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>{phase === 'kicked' ? '🚪' : '🏁'}</div>
            <h2 style={{ fontSize: '1.6rem', marginBottom: '0.5rem' }}>
              {phase === 'kicked' ? 'Removed from Session' : 'Session Ended'}
            </h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
              {phase === 'kicked'
                ? 'The host removed you from this game session.'
                : 'Thanks for playing! This game session has closed.'}
            </p>
            <button type="button" className="btn btn-primary" onClick={handleLeave}>
              Back to Home
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
