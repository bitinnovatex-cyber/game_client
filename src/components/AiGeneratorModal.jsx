import React, { useState } from 'react';
import { apiFetch } from '../api';
import {
  Sparkles, X, Loader2, Upload, RefreshCw, Check, Trash2,
  Plus, ArrowLeft, Wand2, BookOpen, FileText
} from 'lucide-react';

const TYPE_META = {
  quiz_4: '4 Choices',
  quiz_2: 'True / False',
  multi_select: 'Multi-Select',
  ordering: 'Order Sequence',
  type_answer: 'Type Answer',
  poll: 'Poll'
};

const PRESETS = [
  {
    id: 'battle',
    label: '⚡ Live Battle',
    config: { count: 10, type: 'mixed', allowedTypes: ['quiz_4', 'quiz_2', 'multi_select', 'ordering'], difficulty: 'progressive', tone: 'engaging', audience: 'general', defaultTimeLimit: 20, defaultPoints: 1000 }
  },
  {
    id: 'exam',
    label: '🎯 Exam Prep',
    config: { count: 15, type: 'mixed', allowedTypes: ['quiz_4', 'multi_select', 'type_answer'], difficulty: 'hard', tone: 'exam_prep', audience: 'college', defaultTimeLimit: 30, defaultPoints: 1000 }
  },
  {
    id: 'warmup',
    label: '🚀 Rapid Warmup',
    config: { count: 5, type: 'quiz_2', allowedTypes: ['quiz_2', 'quiz_4'], difficulty: 'easy', tone: 'rapid_fire', audience: 'general', defaultTimeLimit: 10, defaultPoints: 1000 }
  },
  {
    id: 'scenario',
    label: '🧠 Scenario Lab',
    config: { count: 8, type: 'mixed', allowedTypes: ['quiz_4', 'multi_select', 'ordering'], difficulty: 'expert', tone: 'scenario', audience: 'professional', defaultTimeLimit: 45, defaultPoints: 2000 }
  }
];

const LANGUAGES = ['English', 'Tamil', 'Hindi', 'Spanish', 'French', 'German', 'Japanese', 'Portuguese', 'Arabic'];

export default function AiGeneratorModal({ existingQuestions = [], onClose, onApply }) {
  const [stage, setStage] = useState('configure'); // 'configure' | 'review'
  const [sourceTab, setSourceTab] = useState('topic'); // 'topic' | 'notes'

  // Configuration state
  const [topic, setTopic] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [count, setCount] = useState(10);
  const [type, setType] = useState('mixed');
  const [allowedTypes, setAllowedTypes] = useState(['quiz_4', 'quiz_2', 'multi_select', 'ordering', 'type_answer']);
  const [difficulty, setDifficulty] = useState('progressive');
  const [audience, setAudience] = useState('general');
  const [tone, setTone] = useState('engaging');
  const [language, setLanguage] = useState('English');
  const [defaultTimeLimit, setDefaultTimeLimit] = useState(20);
  const [defaultPoints, setDefaultPoints] = useState(1000);
  const [includeExplanations, setIncludeExplanations] = useState(true);
  const [avoidExisting, setAvoidExisting] = useState(true);
  const [instructions, setInstructions] = useState('');

  // Generation & Review state
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [regenIndex, setRegenIndex] = useState(null);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState([]); // [{ ...question, _id, _selected: true }]
  const [applyMode, setApplyMode] = useState('append'); // 'append' | 'replace'

  const applyPreset = (preset) => {
    const c = preset.config;
    setCount(c.count);
    setType(c.type);
    setAllowedTypes(c.allowedTypes);
    setDifficulty(c.difficulty);
    setTone(c.tone);
    setAudience(c.audience);
    setDefaultTimeLimit(c.defaultTimeLimit);
    setDefaultPoints(c.defaultPoints);
  };

  const toggleAllowedType = (tId) => {
    setAllowedTypes((prev) => {
      if (prev.includes(tId)) {
        return prev.length <= 1 ? prev : prev.filter((x) => x !== tId);
      }
      return [...prev, tId];
    });
  };

  const handleNotesUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setSourceText(String(ev.target?.result || '').slice(0, 16000));
      setSourceTab('notes');
    };
    reader.readAsText(file);
  };

  const buildPayload = (overrideCount, extraAvoid = []) => ({
    topic: topic.trim(),
    sourceText: sourceText.trim(),
    count: overrideCount ?? count,
    type,
    allowedTypes,
    difficulty,
    audience,
    tone,
    language,
    defaultTimeLimit,
    defaultPoints,
    includeExplanations,
    instructions: instructions.trim(),
    avoidQuestions: [
      ...(avoidExisting ? existingQuestions.map((q) => q.question_text).filter(Boolean) : []),
      ...extraAvoid
    ]
  });

  const handleGenerate = async () => {
    if (!topic.trim() && !sourceText.trim()) {
      setError('Enter a topic prompt or paste/upload source study notes.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/quizzes/generate-ai', {
        method: 'POST',
        body: JSON.stringify(buildPayload())
      });
      const qs = Array.isArray(res?.questions) ? res.questions : [];
      if (qs.length === 0) {
        setError('No valid questions returned. Try refining your prompt.');
        return;
      }
      setDrafts(qs.map((q, i) => ({ ...q, _id: `${Date.now()}-${i}-${Math.random()}`, _selected: true })));
      setStage('review');
    } catch (err) {
      setError(err.message || 'AI generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateMore = async () => {
    setError('');
    setLoadingMore(true);
    try {
      const res = await apiFetch('/api/quizzes/generate-ai', {
        method: 'POST',
        body: JSON.stringify(buildPayload(5, drafts.map((d) => d.question_text)))
      });
      const qs = Array.isArray(res?.questions) ? res.questions : [];
      if (qs.length > 0) {
        setDrafts((prev) => [
          ...prev,
          ...qs.map((q, i) => ({ ...q, _id: `${Date.now()}-more-${i}-${Math.random()}`, _selected: true }))
        ]);
      }
    } catch (err) {
      setError(err.message || 'Could not generate extra questions.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleRegenerateSingle = async (idx) => {
    const target = drafts[idx];
    if (!target) return;
    setRegenIndex(idx);
    setError('');
    try {
      const res = await apiFetch('/api/quizzes/ai-enhance', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'single_question',
          topic: topic.trim(),
          sourceText: sourceText.trim(),
          difficulty,
          audience,
          tone,
          language,
          question: target,
          avoidQuestions: drafts.map((d) => d.question_text)
        })
      });
      if (res?.question) {
        setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...res.question, _id: d._id, _selected: d._selected } : d)));
      }
    } catch (err) {
      setError(err.message || 'Could not regenerate this question.');
    } finally {
      setRegenIndex(null);
    }
  };

  const handleConfirmImport = () => {
    const chosen = drafts
      .filter((d) => d._selected)
      .map(({ _id, _selected, difficulty: _diff, ...clean }) => clean);
    if (chosen.length === 0) {
      setError('Select at least 1 question to add.');
      return;
    }
    onApply(chosen, applyMode);
  };

  const selectedCount = drafts.filter((d) => d._selected).length;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(10px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050, padding: '1rem'
    }}>
      <div className="glass-panel animate-pop modal-panel" style={{
        maxWidth: stage === 'review' ? '860px' : '740px',
        width: '100%',
        maxHeight: '92vh',
        background: 'var(--bg-modal)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.85rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'var(--brand-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
              <Sparkles size={20} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.3rem', fontWeight: 900 }}>AI Question Studio</h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {stage === 'configure' ? 'Step 1 of 2 — Configure source, difficulty, mix & rules' : `Step 2 of 2 — Review, edit & pick drafts (${selectedCount}/${drafts.length} selected)`}
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
            <X size={22} />
          </button>
        </div>

        {error && (
          <div className="pill pill-danger" style={{ padding: '0.65rem 1rem', marginBottom: '0.85rem', width: '100%', justifyContent: 'center' }}>
            {error}
          </div>
        )}

        {/* STAGE 1: CONFIGURE */}
        {stage === 'configure' && (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '0.25rem' }}>
            {/* Quick Presets */}
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                Quick Presets
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {PRESETS.map((p) => (
                  <button key={p.id} type="button" className="btn btn-secondary" style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem' }} onClick={() => applyPreset(p)}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Source Input Tabs */}
            <div style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '14px', padding: '0.95rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.7rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className={`btn ${sourceTab === 'topic' ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.36rem 0.8rem', fontSize: '0.8rem' }} onClick={() => setSourceTab('topic')}>
                  <BookOpen size={14} /> Topic Prompt
                </button>
                <button type="button" className={`btn ${sourceTab === 'notes' ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.36rem 0.8rem', fontSize: '0.8rem' }} onClick={() => setSourceTab('notes')}>
                  <FileText size={14} /> Paste / Upload Notes
                </button>
                <label className="btn btn-secondary" style={{ padding: '0.36rem 0.8rem', fontSize: '0.8rem', marginLeft: 'auto', cursor: 'pointer' }}>
                  <Upload size={14} /> Upload .txt / .md
                  <input type="file" accept=".txt,.md,.csv" onChange={handleNotesUpload} style={{ display: 'none' }} />
                </label>
              </div>

              {sourceTab === 'topic' ? (
                <textarea
                  rows={3}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Data Structures & Time Complexity, Thermodynamics Laws, Modern Indian History, React Hooks..."
                  className="form-input"
                  autoFocus
                />
              ) : (
                <>
                  <textarea
                    rows={5}
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value.slice(0, 16000))}
                    placeholder="Paste lecture notes, articles, syllabus bullet points, or textbook passages here (up to 16,000 characters)..."
                    className="form-input"
                    style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}
                  />
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textAlign: 'right', marginTop: '0.3rem' }}>
                    {sourceText.length.toLocaleString()} / 16,000 chars
                  </div>
                </>
              )}
            </div>

            {/* Core Options Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Questions</label>
                <select value={count} onChange={(e) => setCount(parseInt(e.target.value, 10))} className="form-input">
                  {[3, 5, 8, 10, 15, 20, 25, 30, 40, 50].map((n) => (
                    <option key={n} value={n}>{n} Questions</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Question Mix</label>
                <select value={type} onChange={(e) => setType(e.target.value)} className="form-input">
                  <option value="mixed">Smart Mix (Recommended)</option>
                  <option value="quiz_4">4-Choice Only</option>
                  <option value="multi_select">Multi-Select Only</option>
                  <option value="ordering">Order Sequence Only</option>
                  <option value="quiz_2">True / False Only</option>
                  <option value="type_answer">Type Answer Only</option>
                  <option value="poll">Opinion Poll Only</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Difficulty</label>
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="form-input">
                  <option value="progressive">Progressive Ramp</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                  <option value="expert">Expert</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Audience</label>
                <select value={audience} onChange={(e) => setAudience(e.target.value)} className="form-input">
                  <option value="general">General</option>
                  <option value="school">School</option>
                  <option value="high_school">High School</option>
                  <option value="college">College / Univ</option>
                  <option value="professional">Professional</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Style / Tone</label>
                <select value={tone} onChange={(e) => setTone(e.target.value)} className="form-input">
                  <option value="engaging">Fun &amp; Engaging</option>
                  <option value="exam_prep">Exam Prep</option>
                  <option value="scenario">Real-World Scenarios</option>
                  <option value="academic">Formal Academic</option>
                  <option value="rapid_fire">Rapid Fire (Short)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Language</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value)} className="form-input">
                  {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Default Timer</label>
                <select value={defaultTimeLimit} onChange={(e) => setDefaultTimeLimit(parseInt(e.target.value, 10))} className="form-input">
                  {[10, 15, 20, 30, 45, 60, 90].map((s) => <option key={s} value={s}>{s} sec</option>)}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Default Points</label>
                <select value={defaultPoints} onChange={(e) => setDefaultPoints(parseInt(e.target.value, 10))} className="form-input">
                  <option value={1000}>Standard (1000)</option>
                  <option value={2000}>Double (2000)</option>
                  <option value={0}>Practice (0)</option>
                </select>
              </div>
            </div>

            {type === 'mixed' && (
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                  Include Types in Smart Mix
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {Object.entries(TYPE_META).map(([tid, label]) => {
                    const active = allowedTypes.includes(tid);
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => toggleAllowedType(tid)}
                        className={`btn ${active ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ padding: '0.34rem 0.72rem', fontSize: '0.76rem' }}
                      >
                        {active ? '✓ ' : ''}{label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Custom Instructions (optional)
              </label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. Focus on conceptual traps, avoid year trivia, include code output reasoning..."
                className="form-input"
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 700, cursor: 'pointer' }}>
                <input type="checkbox" checked={includeExplanations} onChange={(e) => setIncludeExplanations(e.target.checked)} />
                Generate answer explanations
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 700, cursor: 'pointer' }}>
                <input type="checkbox" checked={avoidExisting} onChange={(e) => setAvoidExisting(e.target.checked)} />
                Avoid duplicating current quiz slides ({existingQuestions.length})
              </label>
            </div>
          </div>
        )}

        {/* STAGE 2: REVIEW & CHERRY-PICK DRAFTS */}
        {stage === 'review' && (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.8rem', paddingRight: '0.25rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" style={{ padding: '0.35rem 0.72rem', fontSize: '0.78rem' }} onClick={() => setDrafts((p) => p.map((d) => ({ ...d, _selected: true })))}>
                  Select All
                </button>
                <button type="button" className="btn btn-secondary" style={{ padding: '0.35rem 0.72rem', fontSize: '0.78rem' }} onClick={() => setDrafts((p) => p.map((d) => ({ ...d, _selected: false })))}>
                  Clear
                </button>
                <button type="button" className="btn btn-secondary" style={{ padding: '0.35rem 0.72rem', fontSize: '0.78rem' }} disabled={loadingMore} onClick={handleGenerateMore}>
                  {loadingMore ? <Loader2 size={13} className="spin" /> : <Plus size={13} />} Generate 5 More
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>Import as:</span>
                <select value={applyMode} onChange={(e) => setApplyMode(e.target.value)} className="form-input" style={{ width: 'auto', padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}>
                  <option value="append">Append to Quiz</option>
                  <option value="replace">Replace All Slides</option>
                </select>
              </div>
            </div>

            {drafts.map((d, idx) => (
              <div
                key={d._id}
                style={{
                  padding: '0.95rem 1.05rem',
                  borderRadius: '14px',
                  background: d._selected ? 'var(--bg-surface-subtle)' : 'var(--bg-surface)',
                  border: `1.5px solid ${d._selected ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
                  opacity: d._selected ? 1 : 0.62
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.55rem', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontWeight: 900 }}>
                    <input
                      type="checkbox"
                      checked={d._selected}
                      onChange={() => setDrafts((p) => p.map((x, i) => (i === idx ? { ...x, _selected: !x._selected } : x)))}
                    />
                    <span>#{idx + 1}</span>
                    <span className="pill pill-info">{TYPE_META[d.type] || d.type}</span>
                    {d.difficulty && <span className="pill pill-warning">{d.difficulty}</span>}
                  </label>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.3rem 0.62rem', fontSize: '0.76rem' }}
                      disabled={regenIndex === idx}
                      onClick={() => handleRegenerateSingle(idx)}
                      title="Replace this question with a fresh AI alternative"
                    >
                      {regenIndex === idx ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Swap
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.3rem 0.55rem', color: 'var(--danger-text)' }}
                      onClick={() => setDrafts((p) => p.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={d.question_text}
                  onChange={(e) => setDrafts((p) => p.map((x, i) => (i === idx ? { ...x, question_text: e.target.value } : x)))}
                  className="form-input"
                  style={{ fontWeight: 800, marginBottom: '0.55rem', fontSize: '0.92rem' }}
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                  {(d.options || []).map((o, oi) => (
                    <span
                      key={oi}
                      className={`pill ${d.type === 'ordering' ? 'pill-info' : (o.is_correct && d.type !== 'poll' ? 'pill-success' : 'pill-warning')}`}
                      style={{ fontSize: '0.76rem' }}
                    >
                      {d.type === 'ordering' ? `#${oi + 1} ` : (o.is_correct && d.type !== 'poll' ? '✓ ' : '')}
                      {o.option_text}
                    </span>
                  ))}
                </div>

                <input
                  type="text"
                  value={d.explanation || ''}
                  onChange={(e) => setDrafts((p) => p.map((x, i) => (i === idx ? { ...x, explanation: e.target.value } : x)))}
                  placeholder="Optional explanation..."
                  className="form-input"
                  style={{ fontSize: '0.8rem', padding: '0.42rem 0.7rem' }}
                />
              </div>
            ))}
          </div>
        )}

        {/* Footer Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.9rem', marginTop: '0.9rem', flexWrap: 'wrap' }}>
          {stage === 'review' ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setStage('configure')}>
                <ArrowLeft size={15} /> Edit Settings
              </button>
              <button type="button" className="btn btn-primary" disabled={selectedCount === 0} onClick={handleConfirmImport}>
                <Check size={16} /> {applyMode === 'replace' ? `Replace with ${selectedCount} Slides` : `Add ${selectedCount} Selected Slides`}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn btn-accent" disabled={loading} onClick={handleGenerate} style={{ padding: '0.75rem 1.7rem', fontSize: '0.98rem' }}>
                {loading ? (
                  <><Loader2 size={17} className="spin" /> Generating {count} Drafts...</>
                ) : (
                  <><Wand2 size={17} /> Generate {count} Draft Questions</>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
