import React, { useState, useEffect } from 'react';
import { apiFetch, clearToken, setToken, getUserFromToken } from '../api';
import ThemeToggle from '../components/ThemeToggle';
import {
  Plus,
  Play,
  Edit3,
  Trash2,
  LogOut,
  FileText,
  Layers,
  Users,
  Trophy,
  Clock,
  CheckCircle,
  XCircle,
  Eye,
  X,
  Sparkles,
  Shield,
  ShieldCheck,
  UserCheck,
  UserX,
  AlertTriangle,
  Copy,
  Key,
  UserPlus,
  Download,
  PauseCircle,
  Tag,
  Search,
  Radio,
  Compass
} from 'lucide-react';

export default function AdminDashboard() {
  const currentUser = getUserFromToken();
  const isSuperAdmin = currentUser?.role === 'superadmin';

  const [activeTab, setActiveTab] = useState(isSuperAdmin ? 'users' : 'quizzes'); // 'users' | 'quizzes' | 'history'
  const [quizzes, setQuizzes] = useState([]);
  const [history, setHistory] = useState([]);
  const [userList, setUserList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState(null);
  const [inspectQuiz, setInspectQuiz] = useState(null); // { quiz, tab: 'questions'|'history', loading, details, history, error }
  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [loadingReportPage, setLoadingReportPage] = useState(false);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [quizSearch, setQuizSearch] = useState('');

  // Host Launch Mode Modal
  const [launchQuizTarget, setLaunchQuizTarget] = useState(null);
  const [launchingMode, setLaunchingMode] = useState('');

  // Super Admin Private Nickname / Approval Modal
  const [nicknameModalUser, setNicknameModalUser] = useState(null); // { user, mode: 'nickname' | 'approve' }
  const [nicknameInput, setNicknameInput] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);

  // User Create / Self Change Password state
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserNickname, setNewUserNickname] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserStatus, setNewUserStatus] = useState('approved');
  const [creatingUser, setCreatingUser] = useState(false);

  const [showChangePwdModal, setShowChangePwdModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newSelfPassword, setNewSelfPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [changePwdMsg, setChangePwdMsg] = useState('');

  useEffect(() => {
    fetchQuizzes();
    fetchHistory();
    if (isSuperAdmin) {
      fetchUsers();
    }
  }, [isSuperAdmin]);

  const fetchQuizzes = async () => {
    try {
      setLoading(true);
      const data = await apiFetch('/api/quizzes');
      setQuizzes(Array.isArray(data) ? data : (data?.quizzes || []));
    } catch (err) {
      console.error('Failed to load quizzes:', err);
      setQuizzes([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async () => {
    try {
      const data = await apiFetch('/api/sessions/history');
      setHistory(Array.isArray(data) ? data : (data?.history || []));
    } catch (err) {
      console.error('Failed to load history:', err);
      setHistory([]);
    }
  };

  const openQuizInspector = async (quiz, initialTab = 'questions') => {
    setInspectQuiz({ quiz, tab: initialTab, loading: true, details: null, history: [], error: '' });
    try {
      const [details, quizHist] = await Promise.all([
        apiFetch(`/api/quizzes/${quiz.id}`),
        apiFetch(`/api/sessions/history?quiz_id=${encodeURIComponent(quiz.id)}`)
      ]);
      setInspectQuiz({
        quiz,
        tab: initialTab,
        loading: false,
        details: details || null,
        history: Array.isArray(quizHist) ? quizHist : (quizHist?.history || []),
        error: ''
      });
    } catch (err) {
      setInspectQuiz((prev) => prev ? { ...prev, loading: false, error: err.message || 'Failed to load quiz details.' } : null);
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await apiFetch('/api/auth/users');
      setUserList(Array.isArray(data) ? data : (data?.users || []));
    } catch (err) {
      console.error('Failed to load users:', err);
      setUserList([]);
    }
  };

  const handleUpdateUserStatus = async (userId, newStatus, optionalNickname) => {
    setUpdatingUserId(userId);
    try {
      const body = { status: newStatus };
      if (typeof optionalNickname === 'string') {
        body.admin_nickname = optionalNickname;
      }
      await apiFetch(`/api/auth/users/${userId}/status`, {
        method: 'PUT',
        body: JSON.stringify(body)
      });
      await fetchUsers();
    } catch (err) {
      alert('Failed to update status: ' + err.message);
    } finally {
      setUpdatingUserId(null);
    }
  };

  const openNicknameModal = (user, mode = 'nickname') => {
    setNicknameModalUser({ user, mode });
    setNicknameInput(user.admin_nickname || '');
  };

  const handleSaveNicknameModal = async (e) => {
    e.preventDefault();
    if (!nicknameModalUser) return;
    setSavingNickname(true);
    try {
      const { user, mode } = nicknameModalUser;
      if (mode === 'approve') {
        await handleUpdateUserStatus(user.id, 'approved', nicknameInput.trim());
      } else {
        await apiFetch(`/api/auth/users/${user.id}/nickname`, {
          method: 'PUT',
          body: JSON.stringify({ admin_nickname: nicknameInput.trim() })
        });
        await fetchUsers();
      }
      setNicknameModalUser(null);
      setNicknameInput('');
    } catch (err) {
      alert('Failed to save private nickname: ' + err.message);
    } finally {
      setSavingNickname(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      await apiFetch('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newUserEmail,
          password: newUserPassword,
          status: newUserStatus,
          admin_nickname: newUserNickname.trim()
        })
      });
      setShowCreateUserModal(false);
      setNewUserEmail('');
      setNewUserNickname('');
      setNewUserPassword('');
      setNewUserStatus('approved');
      fetchUsers();
    } catch (err) {
      alert('Failed to create user: ' + err.message);
    } finally {
      setCreatingUser(false);
    }
  };

  const handleResetUserPassword = async (userId, email) => {
    const newPwd = window.prompt(`Enter new password for ${email} (min 6 chars):`);
    if (!newPwd) return;
    if (newPwd.length < 6) {
      alert('Password must be at least 6 characters.');
      return;
    }
    try {
      await apiFetch(`/api/auth/users/${userId}/password`, {
        method: 'PUT',
        body: JSON.stringify({ newPassword: newPwd })
      });
      alert(`Password updated for ${email}`);
    } catch (err) {
      alert('Failed to reset password: ' + err.message);
    }
  };

  const handleDeleteUser = async (userId, email) => {
    if (!window.confirm(`Permanently delete user "${email}"?`)) return;
    try {
      await apiFetch(`/api/auth/users/${userId}`, { method: 'DELETE' });
      fetchUsers();
    } catch (err) {
      alert('Failed to delete user: ' + err.message);
    }
  };

  const handleSelfChangePassword = async (e) => {
    e.preventDefault();
    setChangingPwd(true);
    setChangePwdMsg('');
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword: newSelfPassword })
      });
      if (res.token) {
        setToken(res.token);
      }
      setChangePwdMsg(res.message || 'Password updated!');
      setCurrentPassword('');
      setNewSelfPassword('');
    } catch (err) {
      setChangePwdMsg('Error: ' + err.message);
    } finally {
      setChangingPwd(false);
    }
  };

  const handleLaunchSession = async (quizId, mode = 'live') => {
    if (isSuperAdmin) {
      alert('Super Admin has read-only access. Please log in with a standard Admin account to host quizzes.');
      return;
    }
    setLaunchingMode(mode);
    try {
      const res = await apiFetch('/api/sessions/launch', {
        method: 'POST',
        body: JSON.stringify({ quiz_id: quizId, mode })
      });
      if (res.session?.id) {
        setLaunchQuizTarget(null);
        window.location.hash = `#/admin/host/${res.session.id}`;
      }
    } catch (err) {
      alert(err.message || 'Failed to launch quiz session');
    } finally {
      setLaunchingMode('');
    }
  };

  const handleResumeSession = async (sessionId) => {
    if (isSuperAdmin) return;
    try {
      const res = await apiFetch(`/api/sessions/${sessionId}/resume`, { method: 'POST' });
      if (res.session?.id) {
        window.location.hash = `#/admin/host/${res.session.id}`;
      }
    } catch (err) {
      alert(err.message || 'Failed to resume paused session');
    }
  };

  const handleDuplicateQuiz = async (quizId) => {
    if (isSuperAdmin) return;
    try {
      await apiFetch(`/api/quizzes/${quizId}/duplicate`, { method: 'POST' });
      fetchQuizzes();
    } catch (err) {
      alert(err.message || 'Failed to duplicate quiz');
    }
  };

  const handleDeleteQuiz = async (quizId, title) => {
    if (isSuperAdmin) {
      alert('Super Admin has read-only access.');
      return;
    }
    if (confirm(`Are you sure you want to delete "${title}"?`)) {
      try {
        await apiFetch(`/api/quizzes/${quizId}`, { method: 'DELETE' });
        fetchQuizzes();
      } catch (err) {
        alert(err.message || 'Failed to delete quiz');
      }
    }
  };

  const handleViewReport = async (sessionId, page = 1) => {
    try {
      setLoadingReportPage(true);
      const data = await apiFetch(`/api/sessions/${sessionId}/report?page=${page}&limit=50`);
      setSelectedReport(data);
    } catch (err) {
      alert('Failed to load report: ' + err.message);
    } finally {
      setLoadingReportPage(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!selectedReport) return;
    const esc = (v) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = [];
    lines.push(['Session', selectedReport.session.quiz_title, 'PIN', selectedReport.session.pin, 'Mode', selectedReport.session.mode || 'live'].map(esc).join(','));
    lines.push('');
    lines.push(['--- LEADERBOARD ---'].map(esc).join(','));
    lines.push(['Rank', 'Nickname', 'Score', 'Max Streak'].map(esc).join(','));
    (selectedReport.players || []).forEach((p, idx) => {
      lines.push([idx + 1, p.nickname, p.score, p.streak].map(esc).join(','));
    });

    if (Array.isArray(selectedReport.questionStats) && selectedReport.questionStats.length > 0) {
      lines.push('');
      lines.push(['--- PER-QUESTION ACCURACY ---'].map(esc).join(','));
      lines.push(['Slide', 'Question', 'Total Answers', 'Correct', 'Accuracy %', 'Avg Time (s)'].map(esc).join(','));
      selectedReport.questionStats.forEach((qs, idx) => {
        lines.push([
          idx + 1,
          qs.question_text,
          qs.total_answers,
          qs.correct_count,
          qs.accuracy_percent,
          ((qs.avg_time_ms || 0) / 1000).toFixed(1)
        ].map(esc).join(','));
      });
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report_${(selectedReport.session.quiz_title || 'quiz').replace(/[^a-z0-9]/gi, '_')}_${selectedReport.session.pin}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLogout = () => {
    clearToken();
    window.location.hash = '#/login';
  };

  const safeUserList = Array.isArray(userList) ? userList : [];
  const safeQuizzes = Array.isArray(quizzes) ? quizzes : [];
  const safeHistory = Array.isArray(history) ? history : [];
  const pendingUsersCount = safeUserList.filter(u => u && u.status === 'pending').length;

  const filteredUsers = safeUserList.filter((u) => {
    const matchesStatus = userStatusFilter === 'all' || u.status === userStatusFilter;
    const q = userSearch.trim().toLowerCase();
    const matchesSearch = !q ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.admin_nickname || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const filteredQuizzes = safeQuizzes.filter((q) => {
    const term = quizSearch.trim().toLowerCase();
    if (!term) return true;
    return (q.title || '').toLowerCase().includes(term) ||
      (q.description || '').toLowerCase().includes(term) ||
      (q.creator_email || '').toLowerCase().includes(term) ||
      (q.creator_nickname || '').toLowerCase().includes(term);
  });

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <header className="navbar">
        <div className="brand-logo">
          <span className="brand-mark">PS</span>
          <span>PS SkillSift</span>
          <span className="brand-badge">{isSuperAdmin ? 'Admin Panel' : 'Creator Hub'}</span>
        </div>

        <div className="navbar-actions">
          <div style={{
            background: isSuperAdmin ? 'var(--brand-gold-soft)' : 'var(--brand-primary-soft)',
            border: `1px solid ${isSuperAdmin ? 'var(--warning-border)' : 'var(--success-border)'}`,
            padding: '0.38rem 0.85rem',
            borderRadius: '999px', fontSize: '0.82rem', fontWeight: '800',
            color: isSuperAdmin ? 'var(--warning-text)' : 'var(--brand-primary-text)',
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            maxWidth: '230px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
          }}>
            {isSuperAdmin ? <ShieldCheck size={15} style={{ flexShrink: 0 }} /> : <Shield size={15} style={{ flexShrink: 0 }} />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {isSuperAdmin ? 'Super Admin' : (currentUser?.email || 'Host')}
            </span>
          </div>

          <ThemeToggle />

          {!isSuperAdmin && (
            <button
              onClick={() => { setChangePwdMsg(''); setShowChangePwdModal(true); }}
              className="btn btn-secondary"
              style={{ padding: '0.45rem 0.85rem', fontSize: '0.85rem' }}
              title="Change Password"
            >
              <Key size={15} /> Password
            </button>
          )}

          <button
            onClick={handleLogout}
            className="btn btn-secondary"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.85rem' }}
            title="Log Out"
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="dashboard-main">
        {/* Quick Stats Strip */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem'
        }}>
          {isSuperAdmin && (
            <div className="glass-panel" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Accounts</div>
                <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: '900', marginTop: '0.15rem' }}>{safeUserList.length}</div>
              </div>
              <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'var(--warning-bg)', color: 'var(--warning-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Users size={22} />
              </div>
            </div>
          )}

          <div className="glass-panel" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                {isSuperAdmin ? 'Total Quizzes' : 'My Quizzes'}
              </div>
              <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: '900', marginTop: '0.15rem' }}>{safeQuizzes.length}</div>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'var(--brand-primary-soft)', color: 'var(--brand-primary-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Layers size={22} />
            </div>
          </div>

          <div className="glass-panel" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Sessions & Reports</div>
              <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: '900', marginTop: '0.15rem' }}>{safeHistory.length}</div>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'var(--info-bg)', color: 'var(--info-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Trophy size={22} />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '0.75rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('users')}
              className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '0.6rem 1.25rem' }}
            >
              <Users size={17} /> Users & Nicknames ({safeUserList.length})
              {pendingUsersCount > 0 && (
                <span style={{
                  background: '#c2410c', color: '#fff', fontSize: '0.72rem', fontWeight: '900',
                  padding: '2px 8px', borderRadius: '999px', marginLeft: '4px'
                }}>
                  {pendingUsersCount} pending
                </span>
              )}
            </button>
          )}

          <button
            onClick={() => setActiveTab('quizzes')}
            className={`btn ${activeTab === 'quizzes' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.6rem 1.25rem' }}
          >
            <Layers size={17} /> {isSuperAdmin ? `All Quizzes (${safeQuizzes.length})` : `My Quizzes (${safeQuizzes.length})`}
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`btn ${activeTab === 'history' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.6rem 1.25rem' }}
          >
            <FileText size={17} /> Reports & History ({safeHistory.length})
          </button>

          <a
            href="#/admin/playground"
            className="btn btn-accent"
            style={{ padding: '0.6rem 1.25rem' }}
          >
            <Sparkles size={17} /> Playground
          </a>

          {!isSuperAdmin && (
            <div style={{ marginLeft: 'auto' }}>
              <a
                href="#/admin/create"
                className="btn btn-primary"
                style={{ padding: '0.65rem 1.35rem' }}
              >
                <Plus size={18} /> Create New Quiz
              </a>
            </div>
          )}
        </div>

        {/* ===================================== */}
        {/* SUPER ADMIN: USERS & PRIVATE NICKNAMES TAB */}
        {/* ===================================== */}
        {isSuperAdmin && activeTab === 'users' && (
          <div>
            <div className="glass-panel" style={{
              padding: '1.15rem 1.4rem', marginBottom: '1.25rem',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem',
              borderLeft: '4px solid var(--brand-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <ShieldCheck size={24} style={{ color: 'var(--brand-primary)', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: '1rem' }}>Access Control & Private Admin Nicknames</strong>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', margin: '2px 0 0' }}>
                    Approve or reject access requests and assign private nicknames. Nicknames are strictly private and visible only in this Admin Panel.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCreateUserModal(true)}
                className="btn btn-primary"
                style={{ padding: '0.55rem 1.1rem', fontSize: '0.88rem' }}
              >
                <UserPlus size={16} /> Create User
              </button>
            </div>

            {/* Search & Status Filters */}
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '380px' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by nickname or email..."
                  className="form-input"
                  style={{ paddingLeft: '2.35rem', paddingTop: '0.55rem', paddingBottom: '0.55rem', fontSize: '0.88rem' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {['all', 'pending', 'approved', 'rejected'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setUserStatusFilter(st)}
                    className={`btn ${userStatusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '0.45rem 0.9rem', fontSize: '0.8rem', textTransform: 'capitalize' }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
                <Users size={44} style={{ color: 'var(--text-muted)', margin: '0 auto 0.9rem', opacity: 0.5 }} />
                <h3 style={{ fontSize: '1.3rem', fontWeight: '800', marginBottom: '0.4rem' }}>No Matching Users</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  {safeUserList.length === 0
                    ? 'When prospective quiz hosts register via Request Access, their requests will appear here for your approval.'
                    : 'Try clearing your search or status filter.'}
                </p>
              </div>
            ) : (
              <div className="responsive-table-wrap">
                <table style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                  <thead style={{ background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <tr>
                      <th style={{ padding: '0.9rem 1.15rem', fontWeight: '800' }}>Private Nickname (Only You)</th>
                      <th style={{ padding: '0.9rem 1.15rem', fontWeight: '800' }}>Email</th>
                      <th style={{ padding: '0.9rem 1.15rem', fontWeight: '800' }}>Quizzes</th>
                      <th style={{ padding: '0.9rem 1.15rem', fontWeight: '800' }}>Requested</th>
                      <th style={{ padding: '0.9rem 1.15rem', fontWeight: '800' }}>Status</th>
                      <th style={{ padding: '0.9rem 1.15rem', fontWeight: '800', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => {
                      const isPending = u.status === 'pending';
                      const isApproved = u.status === 'approved';
                      const isRejected = u.status === 'rejected';

                      return (
                        <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.9rem 1.15rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              {u.admin_nickname ? (
                                <span className="pill pill-info" style={{ fontSize: '0.82rem' }}>
                                  <Tag size={12} /> {u.admin_nickname}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem', fontStyle: 'italic' }}>
                                  No nickname
                                </span>
                              )}
                              <button
                                onClick={() => openNicknameModal(u, 'nickname')}
                                className="btn btn-secondary"
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', borderRadius: '6px' }}
                                title="Edit private nickname"
                              >
                                <Edit3 size={12} />
                              </button>
                            </div>
                          </td>
                          <td style={{ padding: '0.9rem 1.15rem', fontWeight: '700' }}>
                            {u.email}
                          </td>
                          <td style={{ padding: '0.9rem 1.15rem', fontWeight: '700' }} className="tabular-nums">
                            {u.quiz_count || 0}
                          </td>
                          <td style={{ padding: '0.9rem 1.15rem', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                            {new Date(u.created_at).toLocaleDateString()}
                          </td>
                          <td style={{ padding: '0.9rem 1.15rem' }}>
                            {isPending && (
                              <span className="pill pill-warning">
                                <Clock size={13} /> Waiting Approval
                              </span>
                            )}
                            {isApproved && (
                              <span className="pill pill-success">
                                <CheckCircle size={13} /> Approved
                              </span>
                            )}
                            {isRejected && (
                              <span className="pill pill-danger">
                                <XCircle size={13} /> Rejected
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '0.9rem 1.15rem', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              {!isApproved && (
                                <button
                                  disabled={updatingUserId === u.id}
                                  onClick={() => openNicknameModal(u, 'approve')}
                                  className="btn btn-primary"
                                  style={{ padding: '0.38rem 0.75rem', fontSize: '0.8rem', borderRadius: '8px' }}
                                  title="Approve access & assign nickname"
                                >
                                  <UserCheck size={14} /> Approve
                                </button>
                              )}
                              {!isRejected && (
                                <button
                                  disabled={updatingUserId === u.id}
                                  onClick={() => handleUpdateUserStatus(u.id, 'rejected')}
                                  className="btn btn-secondary"
                                  style={{
                                    color: 'var(--danger-text)', borderColor: 'var(--danger-border)',
                                    padding: '0.38rem 0.75rem', fontSize: '0.8rem', borderRadius: '8px'
                                  }}
                                  title="Reject access"
                                >
                                  <UserX size={14} /> Reject
                                </button>
                              )}
                              <button
                                onClick={() => handleResetUserPassword(u.id, u.email)}
                                className="btn btn-secondary"
                                style={{ padding: '0.38rem 0.6rem', fontSize: '0.8rem', borderRadius: '8px' }}
                                title="Reset password"
                              >
                                <Key size={14} />
                              </button>
                              <button
                                onClick={() => handleDeleteUser(u.id, u.email)}
                                className="btn btn-secondary"
                                style={{ padding: '0.38rem 0.6rem', fontSize: '0.8rem', borderRadius: '8px', color: 'var(--danger-text)' }}
                                title="Delete user"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ===================================== */}
        {/* TAB 1: QUIZZES */}
        {/* ===================================== */}
        {activeTab === 'quizzes' && (
          <div>
            {isSuperAdmin && (
              <div className="glass-panel" style={{
                padding: '0.95rem 1.25rem', marginBottom: '1.25rem',
                display: 'flex', alignItems: 'center', gap: '0.65rem',
                background: 'var(--info-bg)', borderColor: 'var(--info-border)'
              }}>
                <AlertTriangle size={20} style={{ color: 'var(--info-text)', flexShrink: 0 }} />
                <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  <strong>Super Admin Read-Only View:</strong> You can inspect all quizzes and see which user (by private nickname & email) created each quiz.
                </span>
              </div>
            )}

            {safeQuizzes.length > 0 && (
              <div style={{ position: 'relative', maxWidth: '380px', marginBottom: '1.25rem' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={quizSearch}
                  onChange={(e) => setQuizSearch(e.target.value)}
                  placeholder="Search quizzes..."
                  className="form-input"
                  style={{ paddingLeft: '2.35rem', paddingTop: '0.55rem', paddingBottom: '0.55rem', fontSize: '0.88rem' }}
                />
              </div>
            )}

            {filteredQuizzes.length === 0 && !loading ? (
              <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
                <Sparkles size={46} style={{ color: 'var(--brand-primary)', margin: '0 auto 1rem' }} />
                <h3 style={{ fontSize: '1.4rem', fontWeight: '800', marginBottom: '0.5rem' }}>
                  {safeQuizzes.length === 0 ? 'No Quizzes Yet' : 'No Matching Quizzes'}
                </h3>
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                  {isSuperAdmin
                    ? 'No users have created any quizzes yet.'
                    : 'Create an interactive quiz with multiple choice, true/false, type-answer, polls, or Gemini AI!'}
                </p>
                {!isSuperAdmin && safeQuizzes.length === 0 && (
                  <a href="#/admin/create" className="btn btn-primary" style={{ padding: '0.75rem 1.75rem' }}>
                    <Plus size={18} /> Create First Quiz
                  </a>
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 310px), 1fr))', gap: '1.25rem' }}>
                {filteredQuizzes.map((quiz) => (
                  <div key={quiz.id} className="glass-panel animate-pop" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      {quiz.cover_image ? (
                        <img
                          src={quiz.cover_image}
                          alt={quiz.title}
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          style={{ width: '100%', height: '132px', objectFit: 'cover', borderRadius: '10px', marginBottom: '0.9rem' }}
                        />
                      ) : (
                        <div style={{
                          height: '8px', borderRadius: '999px', marginBottom: '0.9rem',
                          background: 'linear-gradient(90deg, var(--brand-primary), var(--brand-accent))'
                        }} />
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                        <span className="pill pill-success">
                          {quiz.question_count || 0} Questions
                        </span>
                        {isSuperAdmin && (
                          <span className="pill pill-info">
                            {quiz.creator_nickname ? `${quiz.creator_nickname} (${quiz.creator_email})` : (quiz.creator_email || 'Admin')}
                          </span>
                        )}
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {new Date(quiz.updated_at).toLocaleDateString()}
                        </span>
                      </div>

                      <h3 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '0.4rem', lineHeight: '1.3' }}>
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.75rem', lineHeight: '1.45' }}>
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    {!isSuperAdmin ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1.15rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.95rem', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => setLaunchQuizTarget(quiz)}
                          className="btn btn-primary"
                          style={{ flex: 1, minWidth: '125px', padding: '0.6rem 0.95rem', fontSize: '0.92rem' }}
                        >
                          <Play size={15} fill="currentColor" /> Host Quiz
                        </button>

                        <button
                          onClick={() => openQuizInspector(quiz, 'history')}
                          className="btn btn-secondary"
                          style={{ padding: '0.6rem 0.8rem' }}
                          title="Quiz History"
                        >
                          <Clock size={15} />
                        </button>

                        <a
                          href={`#/admin/edit/${quiz.id}`}
                          className="btn btn-secondary"
                          style={{ padding: '0.6rem 0.8rem' }}
                          title="Edit Slides"
                        >
                          <Edit3 size={15} />
                        </a>

                        <button
                          onClick={() => handleDuplicateQuiz(quiz.id)}
                          className="btn btn-secondary"
                          style={{ padding: '0.6rem 0.8rem' }}
                          title="Duplicate Quiz"
                        >
                          <Copy size={15} />
                        </button>

                        <button
                          onClick={() => handleDeleteQuiz(quiz.id, quiz.title)}
                          className="btn btn-secondary"
                          style={{ padding: '0.6rem 0.8rem', color: 'var(--danger-text)' }}
                          title="Delete Quiz"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ marginTop: '1.15rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                          Owner: <strong style={{ color: 'var(--text-main)' }}>{quiz.creator_nickname ? `${quiz.creator_nickname} — ` : ''}{quiz.creator_email || 'Admin'}</strong>
                        </div>
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <button
                            onClick={() => openQuizInspector(quiz, 'questions')}
                            className="btn btn-primary"
                            style={{ flex: 1, minWidth: '115px', padding: '0.5rem 0.75rem', fontSize: '0.82rem' }}
                          >
                            <Eye size={14} /> View Questions
                          </button>
                          <button
                            onClick={() => openQuizInspector(quiz, 'history')}
                            className="btn btn-secondary"
                            style={{ padding: '0.5rem 0.75rem', fontSize: '0.82rem' }}
                          >
                            <Clock size={14} /> History
                          </button>
                          <a
                            href={`#/admin/edit/${quiz.id}`}
                            className="btn btn-secondary"
                            style={{ padding: '0.5rem 0.75rem', fontSize: '0.82rem' }}
                            title="Open Read-Only Slide View"
                          >
                            <Layers size={14} /> Slides
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================================== */}
        {/* TAB 2: REPORTS & HISTORY */}
        {/* ===================================== */}
        {activeTab === 'history' && (
          <div>
            {safeHistory.length === 0 ? (
              <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
                <Trophy size={46} style={{ color: 'var(--text-muted)', margin: '0 auto 1rem', opacity: 0.5 }} />
                <h3 style={{ fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.45rem' }}>
                  No Sessions Recorded Yet
                </h3>
                <p style={{ color: 'var(--text-muted)' }}>
                  Host a Live Quiz or Self-Paced Challenge to view detailed analytics, accuracy, and leaderboards here.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {safeHistory.map((h) => (
                  <div
                    key={h.id}
                    className="glass-panel"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '1.15rem 1.5rem',
                      flexWrap: 'wrap',
                      gap: '1rem'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '1.18rem', fontWeight: '800', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span>{h.quiz_title}</span>
                        <span className={`pill ${h.mode === 'self_paced' ? 'pill-info' : h.mode === 'playground' ? 'pill-warning' : 'pill-success'}`}>
                          {h.mode === 'self_paced' ? 'Self-Paced' : h.mode === 'playground' ? 'Playground' : 'Live'}
                        </span>
                        {h.status === 'paused' && (
                          <span className="pill pill-warning">
                            <PauseCircle size={12} /> Paused
                          </span>
                        )}
                        {h.mode === 'self_paced' && h.status === 'active' && (
                          <span className="pill pill-success">
                            <Radio size={12} /> Open
                          </span>
                        )}
                        {isSuperAdmin && (h.creator_nickname || h.creator_email) && (
                          <span className="pill pill-warning">
                            by {h.creator_nickname || h.creator_email}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '1.35rem', color: 'var(--text-muted)', fontSize: '0.84rem', flexWrap: 'wrap' }}>
                        <span>PIN: <strong style={{ color: 'var(--text-main)' }}>{h.pin}</strong></span>
                        <span>Date: {new Date(h.started_at).toLocaleString()}</span>
                        <span>Players: <strong style={{ color: 'var(--text-main)' }}>{h.total_players}</strong></span>
                        <span>Top Score: <strong style={{ color: 'var(--brand-primary-text)' }}>{h.top_score}</strong> pts</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                      {!isSuperAdmin && h.status === 'paused' && (
                        <button
                          onClick={() => handleResumeSession(h.id)}
                          className="btn btn-primary"
                          style={{ padding: '0.5rem 1.1rem', fontSize: '0.88rem' }}
                        >
                          <Play size={15} /> Resume Quiz
                        </button>
                      )}
                      {!isSuperAdmin && h.mode === 'self_paced' && h.status === 'active' && (
                        <button
                          onClick={() => { window.location.hash = `#/admin/host/${h.id}`; }}
                          className="btn btn-accent"
                          style={{ padding: '0.5rem 1.1rem', fontSize: '0.88rem' }}
                        >
                          <Compass size={15} /> Monitor Challenge
                        </button>
                      )}
                      <button
                        onClick={() => handleViewReport(h.id, 1)}
                        className="btn btn-secondary"
                        style={{ padding: '0.5rem 1.1rem', fontSize: '0.88rem' }}
                      >
                        <Eye size={15} /> View Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Launch Mode Modal (Wayground Live vs Self-Paced) */}
      {launchQuizTarget && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '560px', width: '100%', background: 'var(--bg-modal)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <h3 style={{ fontSize: '1.35rem', fontWeight: '900' }}>Choose Quiz Mode</h3>
              <button onClick={() => setLaunchQuizTarget(null)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
              Hosting <strong>{launchQuizTarget.title}</strong> ({launchQuizTarget.question_count || 0} questions)
            </p>

            <div className="responsive-grid-2">
              <button
                type="button"
                disabled={!!launchingMode}
                onClick={() => handleLaunchSession(launchQuizTarget.id, 'live')}
                className="glass-panel"
                style={{
                  padding: '1.25rem', textAlign: 'left', cursor: 'pointer',
                  border: '2px solid var(--brand-primary)', background: 'var(--brand-primary-soft)',
                  display: 'flex', flexDirection: 'column', gap: '0.5rem', color: 'var(--text-main)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--brand-primary-text)', fontWeight: '900', fontSize: '1.05rem' }}>
                  <Radio size={20} /> Live Host-Paced
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: '1.45', margin: 0 }}>
                  Classic projector-ready live game: Question → Answer Reveal → Scoreboard repeated, then Final Leaderboard.
                </p>
                <span style={{ marginTop: 'auto', fontSize: '0.82rem', fontWeight: '800', color: 'var(--brand-primary-text)' }}>
                  {launchingMode === 'live' ? 'Starting...' : 'Start Live Session →'}
                </span>
              </button>

              <button
                type="button"
                disabled={!!launchingMode}
                onClick={() => handleLaunchSession(launchQuizTarget.id, 'self_paced')}
                className="glass-panel"
                style={{
                  padding: '1.25rem', textAlign: 'left', cursor: 'pointer',
                  border: '2px solid var(--brand-accent)', background: 'var(--warning-bg)',
                  display: 'flex', flexDirection: 'column', gap: '0.5rem', color: 'var(--text-main)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--brand-accent)', fontWeight: '900', fontSize: '1.05rem' }}>
                  <Compass size={20} /> Self-Paced Challenge
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: '1.45', margin: 0 }}>
                  Wayground-style async challenge: students join via PIN/QR anytime and complete questions at their own pace.
                </p>
                <span style={{ marginTop: 'auto', fontSize: '0.82rem', fontWeight: '800', color: 'var(--brand-accent)' }}>
                  {launchingMode === 'self_paced' ? 'Starting...' : 'Start Challenge →'}
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={!!launchingMode}
              onClick={() => {
                setLaunchQuizTarget(null);
                window.location.hash = '#/admin/playground';
              }}
              className="glass-panel spotlight-card"
              style={{
                marginTop: '0.9rem', width: '100%', padding: '1.1rem 1.25rem', textAlign: 'left', cursor: 'pointer',
                border: '2px solid var(--border-strong)', background: 'var(--bg-surface-subtle)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem', color: 'var(--text-main)'
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: '900', fontSize: '1.02rem', color: 'var(--brand-primary-text)' }}>
                  <Sparkles size={18} /> Playground Arcade (5 Live Game Modes)
                </div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0.2rem 0 0' }}>
                  Tug of War, Vault Busters, Summit Rush, Spell Arena &amp; Tile Board Battle!
                </p>
              </div>
              <span style={{ fontWeight: '900', color: 'var(--brand-primary-text)', whiteSpace: 'nowrap' }}>Open →</span>
            </button>
          </div>
        </div>
      )}

      {/* Super Admin: Private Nickname / Approve Request Modal */}
      {nicknameModalUser && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1002, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '440px', width: '100%', background: 'var(--bg-modal)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '900' }}>
                {nicknameModalUser.mode === 'approve' ? 'Approve Access & Assign Nickname' : 'Edit Private Nickname'}
              </h3>
              <button onClick={() => setNicknameModalUser(null)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', marginBottom: '1rem', lineHeight: '1.45' }}>
              User: <strong style={{ color: 'var(--text-main)' }}>{nicknameModalUser.user.email}</strong><br />
              This nickname is strictly private and visible only to you in the Admin Panel.
            </p>
            <form onSubmit={handleSaveNicknameModal} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', marginBottom: '0.35rem', color: 'var(--text-secondary)' }}>
                  Private Nickname (optional)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="e.g. jaison, swedha akka, friend..."
                  className="form-input"
                  autoFocus
                />
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setNicknameModalUser(null)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={savingNickname} className="btn btn-primary">
                  {savingNickname
                    ? 'Saving...'
                    : nicknameModalUser.mode === 'approve'
                      ? 'Approve & Save'
                      : 'Save Nickname'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detailed Student Report Modal */}
      {selectedReport && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '0.75rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{
            maxWidth: '1000px', width: '100%', maxHeight: '92vh', background: 'var(--bg-modal)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.15rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.9rem', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: 'clamp(1.2rem, 3.8vw, 1.55rem)', fontWeight: '900' }}>
                  Session Report: {selectedReport.session.quiz_title}
                </h2>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: '0.25rem' }}>
                  PIN: {selectedReport.session.pin} • Mode: {(selectedReport.session.mode || 'live') === 'self_paced' ? 'Self-Paced' : 'Live'} • Players: {(selectedReport.players || []).length}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <button
                  onClick={handleDownloadCsv}
                  className="btn btn-primary"
                  style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
                >
                  <Download size={15} /> Download CSV
                </button>
                <button
                  onClick={() => setSelectedReport(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}
                >
                  <X size={24} />
                </button>
              </div>
            </div>

            <div style={{ overflowY: 'auto', flex: 1, paddingRight: '0.35rem' }}>
              <h4 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '0.65rem', color: 'var(--brand-primary-text)' }}>
                Student Leaderboard
              </h4>
              <div className="responsive-table-wrap" style={{ marginBottom: '1.75rem' }}>
                <table style={{ width: '100%', minWidth: '480px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead style={{ background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <tr>
                      <th style={{ padding: '0.7rem 1rem' }}>Rank</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Student</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Final Score</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Max Streak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedReport.players || []).map((p, idx) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.7rem 1rem', fontWeight: '800' }}>#{idx + 1}</td>
                        <td style={{ padding: '0.7rem 1rem', fontWeight: '700' }}>{p.avatar || '🎯'} {p.nickname}</td>
                        <td style={{ padding: '0.7rem 1rem', fontWeight: '800', color: 'var(--brand-primary-text)' }}>{p.score}</td>
                        <td style={{ padding: '0.7rem 1rem' }}>{p.streak} 🔥</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {Array.isArray(selectedReport.questionStats) && selectedReport.questionStats.length > 0 && (
                <>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '0.65rem', color: 'var(--brand-primary-text)' }}>
                    Per-Question Accuracy Analytics
                  </h4>
                  <div className="responsive-table-wrap" style={{ marginBottom: '1.75rem' }}>
                    <table style={{ width: '100%', minWidth: '520px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                      <thead style={{ background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                        <tr>
                          <th style={{ padding: '0.65rem 1rem' }}>#</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Question</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Correct</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Accuracy</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Avg Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedReport.questionStats.map((qs, idx) => (
                          <tr key={qs.question_id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.6rem 1rem', fontWeight: '800' }}>{idx + 1}</td>
                            <td style={{ padding: '0.6rem 1rem', maxWidth: '300px' }}>{qs.question_text}</td>
                            <td style={{ padding: '0.6rem 1rem' }}>{qs.correct_count} / {qs.total_answers}</td>
                            <td style={{ padding: '0.6rem 1rem', fontWeight: '800', color: qs.accuracy_percent >= 50 ? 'var(--success-text)' : 'var(--danger-text)' }}>
                              {qs.accuracy_percent}%
                            </td>
                            <td style={{ padding: '0.6rem 1rem' }}>{((qs.avg_time_ms || 0) / 1000).toFixed(1)}s</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--brand-primary-text)' }}>
                  Student Answers Detail {selectedReport.answersPagination ? `(${selectedReport.answersPagination.totalAnswers} total)` : ''}
                </h4>
                {selectedReport.answersPagination && selectedReport.answersPagination.totalPages > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      disabled={loadingReportPage || selectedReport.answersPagination.page <= 1}
                      onClick={() => handleViewReport(selectedReport.session.id, selectedReport.answersPagination.page - 1)}
                      className="btn btn-secondary"
                      style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}
                    >
                      Prev
                    </button>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Page {selectedReport.answersPagination.page} of {selectedReport.answersPagination.totalPages}
                    </span>
                    <button
                      disabled={loadingReportPage || selectedReport.answersPagination.page >= selectedReport.answersPagination.totalPages}
                      onClick={() => handleViewReport(selectedReport.session.id, selectedReport.answersPagination.page + 1)}
                      className="btn btn-secondary"
                      style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
              <div className="responsive-table-wrap">
                <table style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead style={{ background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <tr>
                      <th style={{ padding: '0.7rem 1rem' }}>Student</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Question</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Answer</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Result</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Time</th>
                      <th style={{ padding: '0.7rem 1rem' }}>Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(!selectedReport.answers || selectedReport.answers.length === 0) ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No individual answers logged for this session.
                        </td>
                      </tr>
                    ) : (
                      selectedReport.answers.map((ans) => (
                        <tr key={ans.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: '700' }}>{ans.nickname}</td>
                          <td style={{ padding: '0.6rem 1rem', maxWidth: '280px' }}>{ans.question_text}</td>
                          <td style={{ padding: '0.6rem 1rem' }}>{ans.chosen_option_text || 'None'}</td>
                          <td style={{ padding: '0.6rem 1rem' }}>
                            {ans.is_correct ? (
                              <span style={{ color: 'var(--success-text)', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <CheckCircle size={14} /> Correct
                              </span>
                            ) : (
                              <span style={{ color: 'var(--danger-text)', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <XCircle size={14} /> Wrong
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '0.6rem 1rem' }}>{((ans.time_taken_ms || 0) / 1000).toFixed(1)}s</td>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: '800', color: 'var(--brand-primary-text)' }}>+{ans.points_awarded}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin: Create User Modal */}
      {showCreateUserModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '440px', width: '100%', background: 'var(--bg-modal)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.15rem' }}>
              <h3 style={{ fontSize: '1.3rem', fontWeight: '900' }}>Create User Account</h3>
              <button onClick={() => setShowCreateUserModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <input type="text" maxLength={100} value={newUserNickname} onChange={(e) => setNewUserNickname(e.target.value)} placeholder="Private Nickname (optional, only visible to you)" className="form-input" />
              <input type="email" required value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} placeholder="user@example.com" className="form-input" />
              <input type="password" required minLength={6} value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} placeholder="Password (min 6 chars)" className="form-input" />
              <select value={newUserStatus} onChange={(e) => setNewUserStatus(e.target.value)} className="form-input">
                <option value="approved">Approved (can log in immediately)</option>
                <option value="pending">Pending Approval</option>
              </select>
              <button type="submit" disabled={creatingUser} className="btn btn-primary">
                {creatingUser ? 'Creating...' : 'Create User'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Read-Only Quiz Inspector Modal (Questions + Per-Quiz History) */}
      {inspectQuiz && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{
            maxWidth: '860px', width: '100%', maxHeight: '88vh', background: 'var(--bg-modal)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.9rem', marginBottom: '0.9rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.3rem' }}>
                  <span className="pill pill-info">{isSuperAdmin ? 'Read-Only View' : 'Quiz Overview'}</span>
                  {inspectQuiz.details?.creator_email && isSuperAdmin && (
                    <span className="pill pill-warning">
                      Owner: {inspectQuiz.details.creator_nickname ? `${inspectQuiz.details.creator_nickname} (${inspectQuiz.details.creator_email})` : inspectQuiz.details.creator_email}
                    </span>
                  )}
                </div>
                <h3 style={{ fontSize: '1.4rem', fontWeight: '900' }}>{inspectQuiz.quiz.title}</h3>
                {inspectQuiz.details && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    Shuffle Questions: <strong>{inspectQuiz.details.shuffle_questions ? 'ON' : 'OFF'}</strong> · Shuffle Options: <strong>{inspectQuiz.details.shuffle_options ? 'ON' : 'OFF'}</strong>
                  </div>
                )}
              </div>
              <button onClick={() => setInspectQuiz(null)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
                <X size={22} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setInspectQuiz((p) => p ? { ...p, tab: 'questions' } : null)}
                className={`btn ${inspectQuiz.tab === 'questions' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}
              >
                <Layers size={15} /> Questions ({inspectQuiz.details?.questions?.length ?? inspectQuiz.quiz.question_count ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setInspectQuiz((p) => p ? { ...p, tab: 'history' } : null)}
                className={`btn ${inspectQuiz.tab === 'history' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}
              >
                <Clock size={15} /> Quiz History ({inspectQuiz.history?.length || 0})
              </button>
              <a
                href={`#/admin/edit/${inspectQuiz.quiz.id}`}
                onClick={() => setInspectQuiz(null)}
                className="btn btn-secondary"
                style={{ padding: '0.45rem 1rem', fontSize: '0.85rem', marginLeft: 'auto' }}
              >
                <Eye size={15} /> Open Slide View
              </a>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', paddingRight: '0.25rem' }}>
              {inspectQuiz.loading ? (
                <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>Loading quiz details &amp; history...</div>
              ) : inspectQuiz.error ? (
                <div className="pill pill-danger" style={{ padding: '0.75rem 1rem' }}>{inspectQuiz.error}</div>
              ) : inspectQuiz.tab === 'questions' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {(inspectQuiz.details?.questions || []).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No questions added to this quiz yet.</div>
                  ) : (
                    (inspectQuiz.details?.questions || []).map((q, idx) => {
                      const typeMap = {
                        quiz_4: '4 Choices',
                        quiz_2: 'True / False',
                        multi_select: 'Multi-Select',
                        ordering: 'Order Sequence',
                        type_answer: 'Type Answer',
                        poll: 'Poll'
                      };
                      const opts = Array.isArray(q.options) ? q.options : [];
                      const orderedOpts = q.type === 'ordering'
                        ? [...opts].sort((a, b) => (a.color_index ?? 0) - (b.color_index ?? 0))
                        : opts;

                      return (
                        <div key={q.id || idx} style={{ padding: '1rem 1.15rem', borderRadius: '14px', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: '900', color: 'var(--brand-primary-text)' }}>Q{idx + 1}</span>
                              <span className="pill pill-info">{typeMap[q.type] || q.type}</span>
                            </div>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '700' }}>
                              {q.time_limit || 20}s · {q.type === 'poll' ? 'No points' : `${q.points ?? 1000} pts`}
                            </span>
                          </div>

                          <div style={{ fontWeight: '800', fontSize: '1.02rem', marginBottom: '0.65rem', lineHeight: '1.35' }}>
                            {q.question_text}
                          </div>

                          {q.media_url && (
                            <img src={q.media_url} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ maxHeight: '120px', borderRadius: '8px', marginBottom: '0.65rem' }} />
                          )}

                          {q.type === 'type_answer' ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                              {opts.filter((o) => o.option_text).map((o, oi) => (
                                <span key={o.id || oi} className="pill pill-success">✓ {o.option_text}</span>
                              ))}
                            </div>
                          ) : q.type === 'ordering' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              {orderedOpts.map((o, oi) => (
                                <div key={o.id || oi} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                                  <span className="ordering-badge" style={{ width: '24px', height: '24px', fontSize: '0.72rem' }}>#{oi + 1}</span>
                                  <span style={{ fontWeight: '700' }}>{o.option_text}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.45rem' }}>
                              {opts.map((o, oi) => {
                                const isRight = q.type !== 'poll' && !!o.is_correct;
                                return (
                                  <div
                                    key={o.id || oi}
                                    style={{
                                      padding: '0.5rem 0.75rem',
                                      borderRadius: '10px',
                                      fontSize: '0.88rem',
                                      fontWeight: isRight ? '800' : '600',
                                      background: isRight ? 'var(--success-bg)' : 'var(--bg-surface)',
                                      border: `1px solid ${isRight ? 'var(--success-border)' : 'var(--border-subtle)'}`,
                                      color: isRight ? 'var(--success-text)' : 'var(--text-secondary)'
                                    }}
                                  >
                                    {isRight ? '✓ ' : ''}{o.option_text}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {q.explanation && (
                            <div style={{ marginTop: '0.6rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                              <strong>Explanation:</strong> {q.explanation}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {(inspectQuiz.history || []).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No sessions have been run for this quiz yet.</div>
                  ) : (
                    (inspectQuiz.history || []).map((h) => (
                      <div key={h.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem', padding: '0.95rem 1.15rem', borderRadius: '12px', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                            <strong>PIN: {h.pin}</strong>
                            <span className={`pill ${h.mode === 'self_paced' ? 'pill-info' : 'pill-success'}`}>
                              {h.mode === 'self_paced' ? 'Self-Paced' : 'Live'}
                            </span>
                            {h.status === 'paused' && <span className="pill pill-warning">Paused</span>}
                            {h.mode === 'self_paced' && h.status === 'active' && <span className="pill pill-success">Open</span>}
                          </div>
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                            <span>{new Date(h.started_at).toLocaleString()}</span>
                            <span>Players: <strong>{h.total_players}</strong></span>
                            <span>Top: <strong>{h.top_score}</strong> pts</span>
                            <span>Avg: <strong>{h.avg_score}</strong> pts</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '0.45rem 0.9rem', fontSize: '0.84rem' }}
                          onClick={() => handleViewReport(h.id, 1)}
                        >
                          <Eye size={14} /> View Report
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User: Change Own Password Modal */}
      {showChangePwdModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '420px', width: '100%', background: 'var(--bg-modal)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.15rem' }}>
              <h3 style={{ fontSize: '1.3rem', fontWeight: '900' }}>Change Password</h3>
              <button onClick={() => setShowChangePwdModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            {changePwdMsg && (
              <div style={{
                marginBottom: '1rem', padding: '0.7rem', borderRadius: '8px', fontSize: '0.85rem', fontWeight: '600',
                background: changePwdMsg.startsWith('Error:') ? 'var(--danger-bg)' : 'var(--success-bg)',
                color: changePwdMsg.startsWith('Error:') ? 'var(--danger-text)' : 'var(--success-text)'
              }}>
                {changePwdMsg}
              </div>
            )}
            <form onSubmit={handleSelfChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current Password" className="form-input" />
              <input type="password" required minLength={6} value={newSelfPassword} onChange={(e) => setNewSelfPassword(e.target.value)} placeholder="New Password (min 6 chars)" className="form-input" />
              <button type="submit" disabled={changingPwd} className="btn btn-primary">
                {changingPwd ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
