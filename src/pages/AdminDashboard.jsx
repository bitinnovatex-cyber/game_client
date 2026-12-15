import React, { useState, useEffect } from 'react';
import { apiFetch, clearToken, getUserFromToken, getParticipantJoinUrl } from '../api';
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
  Mail,
  Send,
  Check,
  Copy,
  Key,
  UserPlus,
  Download,
  PauseCircle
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
  const [updatingUserId, setUpdatingUserId] = useState(null);

  // Email Service state
  const [emailStatus, setEmailStatus] = useState({ configured: false, sender: '' });
  const [emailRecipients, setEmailRecipients] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailQuizPin, setEmailQuizPin] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState(null);
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);

  // Report email & pagination state
  const [reportEmailTo, setReportEmailTo] = useState('');
  const [sendingReportEmail, setSendingReportEmail] = useState(false);
  const [reportEmailMsg, setReportEmailMsg] = useState('');
  const [loadingReportPage, setLoadingReportPage] = useState(false);

  // User Create / Password Reset / Self Change Password state
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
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
      fetchEmailStatus();
    }
  }, [isSuperAdmin]);

  const fetchEmailStatus = async () => {
    try {
      const data = await apiFetch('/api/email/status');
      setEmailStatus(data);
    } catch (err) {
      console.error('Failed to check email service status:', err);
    }
  };

  const handleVerifySmtp = async () => {
    setVerifyingSmtp(true);
    setEmailFeedback(null);
    try {
      const res = await apiFetch('/api/email/status?verify=1');
      setEmailStatus(prev => ({ ...prev, ...res }));
      setEmailFeedback(
        res.ok
          ? { type: 'success', text: `Email transport verified (${res.sender})` }
          : { type: 'error', text: res.error || 'Verification failed' }
      );
    } catch (err) {
      setEmailFeedback({ type: 'error', text: err.message });
    } finally {
      setVerifyingSmtp(false);
    }
  };

  const handleSendAdminEmail = async (e) => {
    e.preventDefault();
    setSendingEmail(true);
    setEmailFeedback(null);
    try {
      const cleanPin = emailQuizPin.trim();
      const res = await apiFetch('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({
          recipients: emailRecipients,
          subject: emailSubject,
          message: emailMessage,
          quizPin: cleanPin || undefined,
          joinUrl: cleanPin ? getParticipantJoinUrl(cleanPin) : undefined
        })
      });
      setEmailFeedback({ type: 'success', text: res.message || `Email sent to ${res.sentCount} recipient(s).` });
      setEmailSubject('');
      setEmailMessage('');
      setEmailQuizPin('');
    } catch (err) {
      setEmailFeedback({ type: 'error', text: err.message || 'Failed to send email' });
    } finally {
      setSendingEmail(false);
    }
  };

  const handleSendReportEmail = async (e) => {
    e.preventDefault();
    if (!selectedReport?.session?.id || !reportEmailTo.trim()) return;
    setSendingReportEmail(true);
    setReportEmailMsg('');
    try {
      const res = await apiFetch(`/api/email/session-report/${selectedReport.session.id}`, {
        method: 'POST',
        body: JSON.stringify({ recipients: reportEmailTo })
      });
      setReportEmailMsg(res.message || 'Report emailed successfully!');
      setReportEmailTo('');
    } catch (err) {
      setReportEmailMsg('Error: ' + (err.message || 'Failed to email report'));
    } finally {
      setSendingReportEmail(false);
    }
  };

  const fetchQuizzes = async () => {
    try {
      setLoading(true);
      const data = await apiFetch('/api/quizzes');
      const list = Array.isArray(data) ? data : (data?.quizzes || []);
      setQuizzes(list);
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
      const list = Array.isArray(data) ? data : (data?.history || []);
      setHistory(list);
    } catch (err) {
      console.error('Failed to load history:', err);
      setHistory([]);
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await apiFetch('/api/auth/users');
      const list = Array.isArray(data) ? data : (data?.users || []);
      setUserList(list);
    } catch (err) {
      console.error('Failed to load users:', err);
      setUserList([]);
    }
  };

  const handleUpdateUserStatus = async (userId, newStatus) => {
    setUpdatingUserId(userId);
    try {
      await apiFetch(`/api/auth/users/${userId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      });
      fetchUsers();
    } catch (err) {
      alert('Failed to update status: ' + err.message);
    } finally {
      setUpdatingUserId(null);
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
          status: newUserStatus
        })
      });
      setShowCreateUserModal(false);
      setNewUserEmail('');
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
      setChangePwdMsg(res.message || 'Password updated!');
      setCurrentPassword('');
      setNewSelfPassword('');
    } catch (err) {
      setChangePwdMsg('Error: ' + err.message);
    } finally {
      setChangingPwd(false);
    }
  };

  const handleHostQuiz = async (quizId) => {
    if (isSuperAdmin) {
      alert('Super Admin has read-only access. Please log in with a standard Admin account to host live quizzes.');
      return;
    }
    try {
      const res = await apiFetch('/api/sessions/launch', {
        method: 'POST',
        body: JSON.stringify({ quiz_id: quizId })
      });
      if (res.session?.id) {
        window.location.hash = `#/admin/host/${res.session.id}`;
      }
    } catch (err) {
      alert(err.message || 'Failed to launch live quiz session');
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
      alert('Super Admin has read-only access. Quiz deletion is restricted to the quiz owner.');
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
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [];
    lines.push(['Session', selectedReport.session.quiz_title, 'PIN', selectedReport.session.pin].map(esc).join(','));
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

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <header className="navbar">
        <div className="brand-logo">
          <span>PS SkillSift</span>
          <span className="brand-badge">{isSuperAdmin ? 'Super Admin' : 'Admin Hub'}</span>
        </div>

        <div className="navbar-actions">
          <div style={{
            background: isSuperAdmin ? 'linear-gradient(135deg, rgba(255,215,0,0.25), rgba(216,158,0,0.15))' : 'rgba(255,255,255,0.12)',
            border: isSuperAdmin ? '1px solid rgba(255,215,0,0.4)' : '1px solid rgba(255,255,255,0.15)',
            padding: '0.4rem 0.9rem',
            borderRadius: '20px', fontSize: '0.85rem', fontWeight: '800', color: isSuperAdmin ? '#ffd700' : '#ffda6b',
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
          }}>
            {isSuperAdmin ? <ShieldCheck size={16} style={{ flexShrink: 0 }} /> : <Shield size={16} style={{ flexShrink: 0 }} />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {isSuperAdmin ? '👑 Super Admin' : (currentUser?.email ? `👤 ${currentUser.email}` : '👤 Admin')}
            </span>
          </div>

          {!isSuperAdmin && (
            <button
              onClick={() => { setChangePwdMsg(''); setShowChangePwdModal(true); }}
              className="btn btn-secondary"
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
              title="Change Password"
            >
              <Key size={16} /> Password
            </button>
          )}

          <button
            onClick={handleLogout}
            className="btn btn-secondary"
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
            title="Log Out"
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="dashboard-main">
        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--card-border)', paddingBottom: '1rem', marginBottom: '2rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('users')}
              className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '0.65rem 1.5rem', position: 'relative' }}
            >
              <Users size={18} /> Admin Access & Requests ({safeUserList.length})
              {pendingUsersCount > 0 && (
                <span style={{
                  background: '#e21b3c', color: '#fff', fontSize: '0.75rem', fontWeight: '900',
                  padding: '2px 8px', borderRadius: '10px', marginLeft: '6px'
                }}>
                  {pendingUsersCount} pending
                </span>
              )}
            </button>
          )}

          <button
            onClick={() => setActiveTab('quizzes')}
            className={`btn ${activeTab === 'quizzes' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.65rem 1.5rem' }}
          >
            <Layers size={18} /> {isSuperAdmin ? `All Quizzes (${safeQuizzes.length})` : `My Quizzes (${safeQuizzes.length})`}
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`btn ${activeTab === 'history' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.65rem 1.5rem' }}
          >
            <FileText size={18} /> Reports & History ({safeHistory.length})
          </button>

          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('email')}
              className={`btn ${activeTab === 'email' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '0.65rem 1.5rem' }}
            >
              <Mail size={18} /> Email Service
            </button>
          )}

          {!isSuperAdmin && (
            <div style={{ marginLeft: 'auto' }}>
              <a
                href="#/admin/create"
                className="btn btn-accent"
                style={{ padding: '0.65rem 1.5rem' }}
              >
                <Plus size={18} /> Create New Quiz
              </a>
            </div>
          )}
        </div>

        {/* ===================================== */}
        {/* SUPER ADMIN: USER APPROVAL TAB */}
        {/* ===================================== */}
        {isSuperAdmin && activeTab === 'users' && (
          <div>
            <div className="glass-panel" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', background: 'rgba(70, 23, 143, 0.35)', border: '1px solid rgba(134, 76, 191, 0.4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <ShieldCheck size={24} color="#ffd700" style={{ flexShrink: 0 }} />
                <div>
                  <strong style={{ color: '#ffd700', fontSize: '1rem' }}>Super Admin Authorization Control</strong>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '2px 0 0' }}>
                    Create, approve, reject, reset passwords, or delete user accounts.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCreateUserModal(true)}
                className="btn btn-accent"
                style={{ padding: '0.55rem 1.1rem', fontSize: '0.88rem' }}
              >
                <UserPlus size={16} /> Create User
              </button>
            </div>

            {safeUserList.length === 0 ? (
              <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
                <Users size={48} color="rgba(255,255,255,0.3)" style={{ margin: '0 auto 1rem' }} />
                <h3 style={{ fontSize: '1.4rem', fontWeight: '800', marginBottom: '0.5rem' }}>No Registered Admins Yet</h3>
                <p style={{ color: 'var(--text-muted)' }}>
                  Prospective quiz hosts can register via the Sign Up page. When they register, their requests will appear here for your review.
                </p>
              </div>
            ) : (
              <div className="responsive-table-wrap">
                <table style={{ width: '100%', minWidth: '580px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.92rem' }}>
                  <thead style={{ background: 'rgba(255,255,255,0.08)' }}>
                    <tr>
                      <th style={{ padding: '1rem 1.25rem' }}>Admin Email</th>
                      <th style={{ padding: '1rem 1.25rem' }}>Requested Date</th>
                      <th style={{ padding: '1rem 1.25rem' }}>Current Status</th>
                      <th style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {safeUserList.map((u) => {
                      const isPending = u.status === 'pending';
                      const isApproved = u.status === 'approved';
                      const isRejected = u.status === 'rejected';

                      return (
                        <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                          <td style={{ padding: '1rem 1.25rem', fontWeight: '700' }}>
                            {u.email}
                          </td>
                          <td style={{ padding: '1rem 1.25rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            {new Date(u.created_at).toLocaleString()}
                          </td>
                          <td style={{ padding: '1rem 1.25rem' }}>
                            {isPending && (
                              <span style={{
                                background: 'rgba(216, 158, 0, 0.25)', color: '#ffda6b',
                                border: '1px solid #d89e00', padding: '0.25rem 0.75rem',
                                borderRadius: '12px', fontSize: '0.8rem', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                              }}>
                                <Clock size={13} /> Waiting Approval
                              </span>
                            )}
                            {isApproved && (
                              <span style={{
                                background: 'rgba(38, 137, 12, 0.25)', color: '#66ee88',
                                border: '1px solid #26890c', padding: '0.25rem 0.75rem',
                                borderRadius: '12px', fontSize: '0.8rem', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                              }}>
                                <CheckCircle size={13} /> Approved
                              </span>
                            )}
                            {isRejected && (
                              <span style={{
                                background: 'rgba(226, 27, 60, 0.25)', color: '#ff8899',
                                border: '1px solid #e21b3c', padding: '0.25rem 0.75rem',
                                borderRadius: '12px', fontSize: '0.8rem', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                              }}>
                                <XCircle size={13} /> Rejected
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              {!isApproved && (
                                <button
                                  disabled={updatingUserId === u.id}
                                  onClick={() => handleUpdateUserStatus(u.id, 'approved')}
                                  className="btn"
                                  style={{
                                    background: '#26890c', color: '#fff', padding: '0.4rem 0.75rem',
                                    fontSize: '0.82rem', borderRadius: '6px'
                                  }}
                                  title="Approve access"
                                >
                                  <UserCheck size={15} /> Approve
                                </button>
                              )}
                              {!isRejected && (
                                <button
                                  disabled={updatingUserId === u.id}
                                  onClick={() => handleUpdateUserStatus(u.id, 'rejected')}
                                  className="btn btn-secondary"
                                  style={{
                                    color: '#ff8899', borderColor: '#e21b3c', padding: '0.4rem 0.75rem',
                                    fontSize: '0.82rem', borderRadius: '6px'
                                  }}
                                  title="Reject access"
                                >
                                  <UserX size={15} /> Reject
                                </button>
                              )}
                              <button
                                onClick={() => handleResetUserPassword(u.id, u.email)}
                                className="btn btn-secondary"
                                style={{ padding: '0.4rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px' }}
                                title="Reset password"
                              >
                                <Key size={14} />
                              </button>
                              <button
                                onClick={() => handleDeleteUser(u.id, u.email)}
                                className="btn btn-secondary"
                                style={{ padding: '0.4rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', color: '#ff7777' }}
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
              <div className="glass-panel" style={{ padding: '1rem 1.25rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.65rem', background: 'rgba(19, 104, 206, 0.2)', border: '1px solid rgba(19, 104, 206, 0.4)' }}>
                <AlertTriangle size={20} color="#77b5fe" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: '0.88rem', color: '#cfe3ff' }}>
                  <strong>Super Admin Read-Only Mode:</strong> You can view all quizzes and see who created each quiz. Direct editing and hosting is reserved for individual quiz owners.
                </span>
              </div>
            )}

            {safeQuizzes.length === 0 && !loading ? (
              <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
                <Sparkles size={48} color="#ffda6b" style={{ margin: '0 auto 1rem' }} />
                <h3 style={{ fontSize: '1.5rem', fontWeight: '800', marginBottom: '0.5rem' }}>
                  No Quizzes Found
                </h3>
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                  {isSuperAdmin ? 'No users have created any quizzes yet.' : 'Create your first quiz with custom questions or generate them with Gemini AI in seconds!'}
                </p>
                {!isSuperAdmin && (
                  <a href="#/admin/create" className="btn btn-primary" style={{ padding: '0.75rem 2rem' }}>
                    <Plus size={18} /> Create First Quiz
                  </a>
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '1.25rem' }}>
                {safeQuizzes.map((quiz) => (
                  <div key={quiz.id} className="glass-panel animate-pop" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      {quiz.cover_image && (
                        <img
                          src={quiz.cover_image}
                          alt={quiz.title}
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          style={{ width: '100%', height: '130px', objectFit: 'cover', borderRadius: '10px', marginBottom: '0.9rem' }}
                        />
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <span style={{
                          background: 'rgba(255,255,255,0.15)', padding: '0.25rem 0.65rem',
                          borderRadius: '12px', fontSize: '0.8rem', fontWeight: '800', color: '#ffda6b'
                        }}>
                          {quiz.question_count || 0} Slides
                        </span>
                        {isSuperAdmin && (
                          <span style={{
                            background: 'rgba(134, 76, 191, 0.3)', border: '1px solid rgba(134, 76, 191, 0.5)',
                            padding: '0.2rem 0.6rem', borderRadius: '12px', fontSize: '0.75rem', fontWeight: '700', color: '#e0b8ff'
                          }}>
                            👤 {quiz.creator_email || 'Admin'}
                          </span>
                        )}
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {new Date(quiz.updated_at).toLocaleDateString()}
                        </span>
                      </div>

                      <h3 style={{ fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.5rem', lineHeight: '1.3' }}>
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1rem', lineHeight: '1.4' }}>
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    {!isSuperAdmin ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => handleHostQuiz(quiz.id)}
                          className="btn btn-primary"
                          style={{ flex: 1, minWidth: '120px', padding: '0.65rem 1rem', fontSize: '0.95rem' }}
                        >
                          <Play size={16} fill="#25076b" /> Host Live
                        </button>

                        <a
                          href={`#/admin/edit/${quiz.id}`}
                          className="btn btn-secondary"
                          style={{ padding: '0.65rem 0.85rem' }}
                          title="Edit Slides"
                        >
                          <Edit3 size={16} />
                        </a>

                        <button
                          onClick={() => handleDuplicateQuiz(quiz.id)}
                          className="btn btn-secondary"
                          style={{ padding: '0.65rem 0.85rem' }}
                          title="Duplicate Quiz"
                        >
                          <Copy size={16} />
                        </button>

                        <button
                          onClick={() => handleDeleteQuiz(quiz.id, quiz.title)}
                          className="btn btn-secondary"
                          style={{ padding: '0.65rem 0.85rem', color: '#ff7777' }}
                          title="Delete Quiz"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ marginTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        Created by: <strong style={{ color: '#ffda6b' }}>{quiz.creator_email || 'Admin'}</strong>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================================== */}
        {/* TAB 2: REPORTS & STUDENT ATTENDANCE */}
        {/* ===================================== */}
        {activeTab === 'history' && (
          <div>
            {safeHistory.length === 0 ? (
              <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
                <Trophy size={48} color="rgba(255,255,255,0.3)" style={{ margin: '0 auto 1rem' }} />
                <h3 style={{ fontSize: '1.4rem', fontWeight: '800', marginBottom: '0.5rem' }}>
                  No Completed Sessions Yet
                </h3>
                <p style={{ color: 'var(--text-muted)' }}>
                  Once a live quiz is hosted and finished, student attendance, choices, and scores will be stored here.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {safeHistory.map((h) => (
                  <div
                    key={h.id}
                    className="glass-panel"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '1.25rem 1.75rem',
                      flexWrap: 'wrap',
                      gap: '1rem'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <span>{h.quiz_title}</span>
                        {h.status === 'paused' && (
                          <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem', background: 'rgba(216,158,0,0.25)', border: '1px solid #d89e00', borderRadius: '10px', color: '#ffda6b', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                            <PauseCircle size={12} /> Paused
                          </span>
                        )}
                        {isSuperAdmin && h.creator_email && (
                          <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem', background: 'rgba(134,76,191,0.3)', borderRadius: '10px', color: '#ffda6b', fontWeight: '700' }}>
                            by {h.creator_email}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '1.5rem', color: 'var(--text-muted)', fontSize: '0.85rem', flexWrap: 'wrap' }}>
                        <span>PIN: <strong>{h.pin}</strong></span>
                        <span>Date: {new Date(h.started_at).toLocaleString()}</span>
                        <span>Players: <strong>{h.total_players}</strong></span>
                        <span>Top Score: <strong>{h.top_score}</strong> pts</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                      {!isSuperAdmin && h.status === 'paused' && (
                        <button
                          onClick={() => handleResumeSession(h.id)}
                          className="btn btn-accent"
                          style={{ padding: '0.55rem 1.25rem', fontSize: '0.9rem' }}
                        >
                          <Play size={16} /> Resume Quiz
                        </button>
                      )}
                      <button
                        onClick={() => handleViewReport(h.id, 1)}
                        className="btn btn-secondary"
                        style={{ padding: '0.55rem 1.25rem', fontSize: '0.9rem' }}
                      >
                        <Eye size={16} /> View Student Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {/* ===================================== */}
        {/* TAB 3: SUPER ADMIN EMAIL SERVICE */}
        {/* ===================================== */}
        {isSuperAdmin && activeTab === 'email' && (
          <div style={{ maxWidth: '780px', margin: '0 auto' }}>
            <div className="glass-panel" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Mail size={24} color="#ffda6b" />
                <div>
                  <div style={{ fontWeight: '800', fontSize: '1rem' }}>Admin Email Service</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    {emailStatus.configured
                      ? `Sender: ${emailStatus.sender || 'Configured'} (${(emailStatus.mode || 'smtp').toUpperCase()})`
                      : 'Email service is not configured in server environment.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleVerifySmtp}
                disabled={verifyingSmtp || !emailStatus.configured}
                className="btn btn-secondary"
                style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
              >
                <Check size={15} /> {verifyingSmtp ? 'Verifying...' : 'Test SMTP Connection'}
              </button>
            </div>

            {emailFeedback && (
              <div style={{
                background: emailFeedback.type === 'success' ? 'rgba(38, 137, 12, 0.25)' : 'rgba(226, 27, 60, 0.25)',
                border: `1px solid ${emailFeedback.type === 'success' ? '#26890c' : '#e21b3c'}`,
                color: emailFeedback.type === 'success' ? '#66ee88' : '#ff99aa',
                padding: '0.85rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.9rem'
              }}>
                {emailFeedback.text}
              </div>
            )}

            <form onSubmit={handleSendAdminEmail} className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-muted)' }}>
                    Recipients (comma or newline separated, max 50)
                  </label>
                  {isSuperAdmin && safeUserList.some(u => u.status === 'approved') && (
                    <button
                      type="button"
                      onClick={() => {
                        const approvedEmails = safeUserList.filter(u => u.status === 'approved').map(u => u.email).join(', ');
                        setEmailRecipients(approvedEmails);
                      }}
                      className="btn btn-secondary"
                      style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem' }}
                    >
                      Fill Approved Admins
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  required
                  value={emailRecipients}
                  onChange={(e) => setEmailRecipients(e.target.value)}
                  placeholder="student1@example.com, student2@example.com"
                  className="form-input"
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div className="responsive-grid-2-1">
                <div>
                  <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-muted)' }}>
                    Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Live Quiz Invitation / Announcement"
                    className="form-input"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-muted)' }}>
                    Quiz PIN (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={emailQuizPin}
                    onChange={(e) => setEmailQuizPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="e.g. 123456"
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-muted)' }}>
                  Message
                </label>
                <textarea
                  rows={5}
                  required
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  placeholder="Write your message or quiz instructions here..."
                  className="form-input"
                  style={{ resize: 'vertical' }}
                />
              </div>

              <button
                type="submit"
                disabled={sendingEmail || !emailStatus.configured}
                className="btn btn-primary"
                style={{ height: '48px', fontSize: '1rem' }}
              >
                <Send size={18} />
                <span>{sendingEmail ? 'Sending Email...' : 'Send Email'}</span>
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Detailed Student Report Modal */}
      {selectedReport && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '0.75rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{
            maxWidth: '1000px', width: '100%', maxHeight: '92vh', background: '#1c0842',
            display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '1rem', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: 'clamp(1.2rem, 3.8vw, 1.6rem)', fontWeight: '900' }}>
                  Session Report: {selectedReport.session.quiz_title}
                </h2>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                  PIN: {selectedReport.session.pin} • Total Players: {(selectedReport.players || []).length} • {selectedReport.session.ended_at ? `Ended: ${new Date(selectedReport.session.ended_at).toLocaleString()}` : `Started: ${new Date(selectedReport.session.started_at).toLocaleString()}`}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <button
                  onClick={handleDownloadCsv}
                  className="btn btn-accent"
                  style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
                >
                  <Download size={15} /> Download CSV
                </button>
                <button
                  onClick={() => { setSelectedReport(null); setReportEmailMsg(''); setReportEmailTo(''); }}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
                >
                  <X size={24} />
                </button>
              </div>
            </div>

            {isSuperAdmin && emailStatus.configured && (
              <form onSubmit={handleSendReportEmail} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '1rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.1)' }}>
                <Mail size={16} color="#ffda6b" />
                <input
                  type="text"
                  required
                  value={reportEmailTo}
                  onChange={(e) => setReportEmailTo(e.target.value)}
                  placeholder="Email this report to (e.g. teacher@example.com)"
                  className="form-input"
                  style={{ flex: 1, minWidth: '220px', padding: '0.45rem 0.75rem', fontSize: '0.88rem' }}
                />
                <button
                  type="submit"
                  disabled={sendingReportEmail}
                  className="btn btn-accent"
                  style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}
                >
                  <Send size={14} /> {sendingReportEmail ? 'Sending...' : 'Email Report'}
                </button>
                {reportEmailMsg && (
                  <span style={{ fontSize: '0.82rem', color: reportEmailMsg.startsWith('Error:') ? '#ff8899' : '#66ee88', fontWeight: '700' }}>
                    {reportEmailMsg}
                  </span>
                )}
              </form>
            )}

            <div style={{ overflowY: 'auto', flex: 1, paddingRight: '0.5rem' }}>
              {/* Leaderboard Table */}
              <h4 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem', color: '#ffda6b' }}>
                Student Leaderboard
              </h4>
              <div className="responsive-table-wrap" style={{ marginBottom: '2rem', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '480px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                  <thead style={{ background: 'rgba(255,255,255,0.1)' }}>
                    <tr>
                      <th style={{ padding: '0.75rem 1rem' }}>Rank</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Student Nickname</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Final Score</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Max Streak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedReport.players || []).map((p, idx) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: '800' }}>#{idx + 1}</td>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: '700' }}>{p.nickname}</td>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#ffda6b' }}>{p.score}</td>
                        <td style={{ padding: '0.75rem 1rem' }}>{p.streak} 🔥</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Per-Question Analytics Breakdown */}
              {Array.isArray(selectedReport.questionStats) && selectedReport.questionStats.length > 0 && (
                <>
                  <h4 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem', color: '#ffda6b' }}>
                    Per-Question Accuracy Analytics
                  </h4>
                  <div className="responsive-table-wrap" style={{ marginBottom: '2rem', borderRadius: '8px' }}>
                    <table style={{ width: '100%', minWidth: '520px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                      <thead style={{ background: 'rgba(255,255,255,0.1)' }}>
                        <tr>
                          <th style={{ padding: '0.65rem 1rem' }}>#</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Question</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Answered</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Accuracy</th>
                          <th style={{ padding: '0.65rem 1rem' }}>Avg Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedReport.questionStats.map((qs, idx) => (
                          <tr key={qs.question_id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                            <td style={{ padding: '0.6rem 1rem', fontWeight: '800' }}>{idx + 1}</td>
                            <td style={{ padding: '0.6rem 1rem', maxWidth: '300px' }}>{qs.question_text}</td>
                            <td style={{ padding: '0.6rem 1rem' }}>{qs.correct_count} / {qs.total_answers}</td>
                            <td style={{ padding: '0.6rem 1rem', fontWeight: '800', color: qs.accuracy_percent >= 50 ? '#66ee88' : '#ff8899' }}>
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

              {/* Individual Question Choices / Attendance Breakdown */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <h4 style={{ fontSize: '1.1rem', fontWeight: '800', color: '#ffda6b' }}>
                  Student Answers & Choices Detail {selectedReport.answersPagination ? `(${selectedReport.answersPagination.totalAnswers} total)` : ''}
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
              <div className="responsive-table-wrap" style={{ borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead style={{ background: 'rgba(255,255,255,0.1)' }}>
                    <tr>
                      <th style={{ padding: '0.75rem 1rem' }}>Student</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Question</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Choice Selected</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Result</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Time (s)</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Points</th>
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
                        <tr key={ans.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                          <td style={{ padding: '0.65rem 1rem', fontWeight: '700' }}>{ans.nickname}</td>
                          <td style={{ padding: '0.65rem 1rem', maxWidth: '280px' }}>{ans.question_text}</td>
                          <td style={{ padding: '0.65rem 1rem' }}>{ans.chosen_option_text || 'None'}</td>
                          <td style={{ padding: '0.65rem 1rem' }}>
                            {ans.is_correct ? (
                              <span style={{ color: '#44ff88', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <CheckCircle size={14} /> Correct
                              </span>
                            ) : (
                              <span style={{ color: '#ff6666', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <XCircle size={14} /> Wrong
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '0.65rem 1rem' }}>{((ans.time_taken_ms || 0) / 1000).toFixed(1)}s</td>
                          <td style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#ffda6b' }}>+{ans.points_awarded}</td>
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
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '440px', width: '100%', background: '#1c0842' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.35rem', fontWeight: '900' }}>Create User Account</h3>
              <button onClick={() => setShowCreateUserModal(false)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input type="email" required value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} placeholder="user@example.com" className="form-input" />
              <input type="password" required minLength={6} value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} placeholder="Password (min 6 chars)" className="form-input" />
              <select value={newUserStatus} onChange={(e) => setNewUserStatus(e.target.value)} className="form-input">
                <option value="approved">Approved (can log in immediately)</option>
                <option value="pending">Pending Approval</option>
              </select>
              <button type="submit" disabled={creatingUser} className="btn btn-accent">
                {creatingUser ? 'Creating...' : 'Create User'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* User: Change Own Password Modal */}
      {showChangePwdModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '420px', width: '100%', background: '#1c0842' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.35rem', fontWeight: '900' }}>Change Password</h3>
              <button onClick={() => setShowChangePwdModal(false)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            {changePwdMsg && (
              <div style={{
                marginBottom: '1rem', padding: '0.7rem', borderRadius: '8px', fontSize: '0.85rem',
                background: changePwdMsg.startsWith('Error:') ? 'rgba(226,27,60,0.25)' : 'rgba(38,137,12,0.25)',
                color: changePwdMsg.startsWith('Error:') ? '#ff8899' : '#66ee88'
              }}>
                {changePwdMsg}
              </div>
            )}
            <form onSubmit={handleSelfChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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
