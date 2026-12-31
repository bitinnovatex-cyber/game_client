import React, { useState, useEffect } from 'react';
import { apiFetch, getUserFromToken } from '../api';
import ThemeToggle from '../components/ThemeToggle';
import AiGeneratorModal from '../components/AiGeneratorModal';
import QuizThemeModal from '../components/QuizThemeModal';
import { DEFAULT_QUIZ_THEME, resolveQuizTheme, getQuizThemeProps } from '../quizTheme';
import {
  Plus,
  Trash2,
  Copy,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Save,
  ArrowLeft,
  Clock,
  Award,
  Triangle,
  Diamond,
  Circle,
  Square,
  CheckCircle,
  Image as ImageIcon,
  Loader2,
  X,
  ShieldAlert,
  Upload,
  Shuffle,
  MessageSquare,
  Type,
  BarChart2,
  Palette
} from 'lucide-react';

const SHAPES = [
  { icon: Triangle, color: 'color-red', label: 'Red Triangle' },
  { icon: Diamond, color: 'color-blue', label: 'Blue Diamond' },
  { icon: Circle, color: 'color-yellow', label: 'Yellow Circle' },
  { icon: Square, color: 'color-green', label: 'Green Square' }
];

const TYPE_LABELS = {
  quiz_4: '4 Choices',
  quiz_2: 'True / False',
  multi_select: 'Multi-Select',
  ordering: 'Order Sequence',
  type_answer: 'Type Answer',
  poll: 'Poll'
};

const DEFAULT_QUESTION = () => ({
  question_text: '',
  type: 'quiz_4',
  time_limit: 20,
  points: 1000,
  media_url: '',
  explanation: '',
  options: [
    { option_text: '', is_correct: true, color_index: 0 },
    { option_text: '', is_correct: false, color_index: 1 },
    { option_text: '', is_correct: false, color_index: 2 },
    { option_text: '', is_correct: false, color_index: 3 }
  ]
});

export default function SlideStudio({ quizId }) {
  const currentUser = getUserFromToken();
  const isSuperAdmin = currentUser?.role === 'superadmin';

  const [title, setTitle] = useState('New Quiz');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [quizTheme, setQuizTheme] = useState(DEFAULT_QUIZ_THEME);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [previewAnimKey, setPreviewAnimKey] = useState(0);
  const [slides, setSlides] = useState([DEFAULT_QUESTION()]);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // AI Studio Modal & Inline Polish State
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiPolishBusy, setAiPolishBusy] = useState(''); // '' | 'explanation' | 'rewrite' | 'distractors'

  // Bulk Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');

  useEffect(() => {
    if (quizId && quizId !== 'new') {
      loadQuiz(quizId);
    }
  }, [quizId]);

  const loadQuiz = async (id) => {
    try {
      setLoading(true);
      const data = await apiFetch(`/api/quizzes/${id}`);
      setTitle(data.title || 'Untitled Quiz');
      setDescription(data.description || '');
      setCoverImage(data.cover_image || '');
      setShuffleOptions(!!data.shuffle_options);
      setShuffleQuestions(!!data.shuffle_questions);
      setQuizTheme(resolveQuizTheme(data.theme));
      if (data.questions && data.questions.length > 0) {
        setSlides(data.questions);
      }
    } catch (err) {
      setErrorMsg('Failed to load quiz: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const currentSlide = slides[activeSlideIndex] || slides[0] || DEFAULT_QUESTION();

  const updateCurrentSlide = (updates) => {
    setSlides(prev => {
      if (activeSlideIndex < 0 || activeSlideIndex >= prev.length) return prev;
      const copy = [...prev];
      copy[activeSlideIndex] = { ...copy[activeSlideIndex], ...updates };
      return copy;
    });
  };

  const isBlankDefaultSlide = (slide) => {
    if (!slide) return false;
    const hasQuestion = Boolean(slide.question_text && slide.question_text.trim());
    const hasOptionText = (slide.options || []).some(o => o.option_text && o.option_text.trim());
    return !hasQuestion && !hasOptionText;
  };

  const handleAddSlide = () => {
    const newSlide = DEFAULT_QUESTION();
    setSlides(prev => {
      const next = [...prev, newSlide];
      setActiveSlideIndex(next.length - 1);
      return next;
    });
  };

  const handleDuplicateSlide = (index, e) => {
    e.stopPropagation();
    const slideToCopy = JSON.parse(JSON.stringify(slides[index]));
    setSlides(prev => {
      const copy = [...prev];
      copy.splice(index + 1, 0, slideToCopy);
      return copy;
    });
    setActiveSlideIndex(index + 1);
  };

  const handleDeleteSlide = (index, e) => {
    e.stopPropagation();
    if (slides.length <= 1) {
      alert('A quiz must have at least one slide!');
      return;
    }
    setSlides(prev => prev.filter((_, i) => i !== index));
    if (index < activeSlideIndex) {
      setActiveSlideIndex(prev => Math.max(0, prev - 1));
    } else if (activeSlideIndex >= slides.length - 1) {
      setActiveSlideIndex(Math.max(0, slides.length - 2));
    }
  };

  const handleMoveSlide = (index, direction, e) => {
    e.stopPropagation();
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= slides.length) return;
    setSlides(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
    setActiveSlideIndex(targetIndex);
  };

  const handleOptionTextChange = (optIndex, text) => {
    const updatedOptions = (currentSlide.options || []).map((opt, idx) =>
      idx === optIndex ? { ...opt, option_text: text } : opt
    );
    updateCurrentSlide({ options: updatedOptions });
  };

  const handleToggleCorrect = (optIndex) => {
    if (currentSlide.type === 'poll' || currentSlide.type === 'type_answer') return;
    const opts = currentSlide.options || [];
    if (currentSlide.type === 'quiz_2') {
      const updatedOptions = opts.map((opt, i) => ({
        ...opt,
        is_correct: i === optIndex
      }));
      updateCurrentSlide({ options: updatedOptions });
      return;
    }

    const currentlyCorrectCount = opts.filter(o => o.is_correct).length;
    if (opts[optIndex]?.is_correct && currentlyCorrectCount <= 1) {
      return;
    }
    const updatedOptions = opts.map((opt, i) =>
      i === optIndex ? { ...opt, is_correct: !opt.is_correct } : opt
    );
    updateCurrentSlide({ options: updatedOptions });
  };

  const handleTypeChange = (newType) => {
    if (newType === 'quiz_2') {
      updateCurrentSlide({
        type: 'quiz_2',
        options: [
          { option_text: 'True', is_correct: true, color_index: 1 },
          { option_text: 'False', is_correct: false, color_index: 0 }
        ]
      });
    } else if (newType === 'multi_select') {
      updateCurrentSlide({
        type: 'multi_select',
        points: currentSlide.points === 0 ? 1000 : currentSlide.points,
        options: [
          { option_text: '', is_correct: true, color_index: 0 },
          { option_text: '', is_correct: true, color_index: 1 },
          { option_text: '', is_correct: false, color_index: 2 },
          { option_text: '', is_correct: false, color_index: 3 }
        ]
      });
    } else if (newType === 'ordering') {
      updateCurrentSlide({
        type: 'ordering',
        points: currentSlide.points === 0 ? 1000 : currentSlide.points,
        options: [
          { option_text: '', is_correct: true, color_index: 0 },
          { option_text: '', is_correct: true, color_index: 1 },
          { option_text: '', is_correct: true, color_index: 2 },
          { option_text: '', is_correct: true, color_index: 3 }
        ]
      });
    } else if (newType === 'type_answer') {
      updateCurrentSlide({
        type: 'type_answer',
        options: [
          { option_text: '', is_correct: true, color_index: 0 },
          { option_text: '', is_correct: true, color_index: 1 }
        ]
      });
    } else if (newType === 'poll') {
      updateCurrentSlide({
        type: 'poll',
        points: 0,
        options: [
          { option_text: '', is_correct: false, color_index: 0 },
          { option_text: '', is_correct: false, color_index: 1 },
          { option_text: '', is_correct: false, color_index: 2 },
          { option_text: '', is_correct: false, color_index: 3 }
        ]
      });
    } else {
      updateCurrentSlide({
        type: 'quiz_4',
        points: currentSlide.points === 0 ? 1000 : currentSlide.points,
        options: [
          { option_text: '', is_correct: true, color_index: 0 },
          { option_text: '', is_correct: false, color_index: 1 },
          { option_text: '', is_correct: false, color_index: 2 },
          { option_text: '', is_correct: false, color_index: 3 }
        ]
      });
    }
  };

  const handleSaveQuiz = async () => {
    if (!title.trim()) {
      setErrorMsg('Please provide a quiz title!');
      return;
    }

    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      if (!s.question_text || !s.question_text.trim()) {
        setActiveSlideIndex(i);
        setErrorMsg(`Slide ${i + 1} is missing a question. Please enter question text before saving.`);
        return;
      }
      const nonEmptyOpts = (s.options || []).filter(o => o.option_text && o.option_text.trim());
      if (s.type === 'type_answer') {
        if (nonEmptyOpts.length < 1) {
          setActiveSlideIndex(i);
          setErrorMsg(`Slide ${i + 1} (Type Answer) needs at least 1 accepted answer.`);
          return;
        }
      } else {
        if (nonEmptyOpts.length < 2) {
          setActiveSlideIndex(i);
          setErrorMsg(`Slide ${i + 1} needs at least 2 answer choices filled in.`);
          return;
        }
        if (s.type !== 'poll') {
          const hasCorrect = (s.options || []).some(o => o.is_correct && o.option_text && o.option_text.trim());
          if (!hasCorrect) {
            setActiveSlideIndex(i);
            setErrorMsg(`Slide ${i + 1} must have at least one non-empty option marked as correct.`);
            return;
          }
        }
      }
    }

    setSaving(true);
    setErrorMsg('');
    setSaveSuccess(false);

    try {
      const normalizedSlides = slides.map(s => ({
        ...s,
        options: s.type === 'type_answer'
          ? (s.options || []).filter(o => o.option_text && o.option_text.trim()).map((o, idx) => ({ ...o, is_correct: true, color_index: idx }))
          : s.options
      }));

      const payload = {
        title: title.trim(),
        description: description.trim(),
        cover_image: coverImage.trim(),
        shuffle_options: shuffleOptions,
        shuffle_questions: shuffleQuestions,
        theme: resolveQuizTheme(quizTheme),
        questions: normalizedSlides
      };

      if (quizId && quizId !== 'new') {
        await apiFetch(`/api/quizzes/${quizId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      } else {
        const res = await apiFetch('/api/quizzes', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        if (res.quiz?.id) {
          window.location.hash = `#/admin/edit/${res.quiz.id}`;
        }
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save quiz');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyAiQuestions = (newQuestions, mode = 'append') => {
    if (!Array.isArray(newQuestions) || newQuestions.length === 0) return;
    if (mode === 'replace') {
      setSlides([...newQuestions]);
      setActiveSlideIndex(0);
    } else {
      setSlides(prev => {
        if (prev.length === 1 && isBlankDefaultSlide(prev[0])) {
          setActiveSlideIndex(0);
          return [...newQuestions];
        }
        setActiveSlideIndex(prev.length);
        return [...prev, ...newQuestions];
      });
    }
    setShowAiModal(false);
  };

  const handleAiPolishSlide = async (mode) => {
    if (isReadOnly || aiPolishBusy) return;
    if (!currentSlide?.question_text?.trim()) {
      setErrorMsg('Type a question first before using AI Polish.');
      return;
    }
    setAiPolishBusy(mode);
    setErrorMsg('');
    try {
      const res = await apiFetch('/api/quizzes/ai-enhance', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          question: currentSlide,
          style: 'clearer, sharper, and more engaging'
        })
      });
      if (mode === 'explanation' && res.explanation) {
        updateCurrentSlide({ explanation: res.explanation });
      } else if (mode === 'rewrite' && res.question) {
        updateCurrentSlide({
          question_text: res.question.question_text,
          options: res.question.options,
          explanation: res.question.explanation || currentSlide.explanation
        });
      } else if (mode === 'distractors' && Array.isArray(res.options)) {
        updateCurrentSlide({ options: res.options });
      }
    } catch (err) {
      setErrorMsg('AI Polish failed: ' + (err.message || 'Please try again'));
    } finally {
      setAiPolishBusy('');
    }
  };

  const parseCsvRow = (line) => {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const handleBulkImport = () => {
    setImportError('');
    const raw = importText.trim();
    if (!raw) {
      setImportError('Paste CSV or JSON questions first.');
      return;
    }

    try {
      let imported = [];
      if (raw.startsWith('[') || raw.startsWith('{')) {
        const parsed = JSON.parse(raw);
        const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.questions) ? parsed.questions : []);
        imported = arr.map((q) => {
          const opts = (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o, idx) => ({
            option_text: String(o.option_text || `Choice ${idx + 1}`),
            is_correct: !!o.is_correct,
            color_index: Number.isInteger(o.color_index) ? o.color_index : idx
          }));
          if (opts.length > 0 && !opts.some(o => o.is_correct)) opts[0].is_correct = true;
          return {
            question_text: String(q.question_text || 'Imported Question'),
            type: ['quiz_2', 'quiz_4', 'type_answer', 'poll'].includes(q.type) ? q.type : (opts.length === 2 ? 'quiz_2' : 'quiz_4'),
            time_limit: parseInt(q.time_limit, 10) || 20,
            points: Number.isFinite(Number(q.points)) ? Number(q.points) : 1000,
            media_url: String(q.media_url || ''),
            explanation: String(q.explanation || ''),
            options: opts
          };
        });
      } else {
        const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        lines.forEach((line, lineIdx) => {
          const cols = parseCsvRow(line);
          if (lineIdx === 0 && cols[0].toLowerCase().includes('question')) return;
          const qText = cols[0];
          const optTexts = [cols[1], cols[2], cols[3], cols[4]].filter(v => v !== undefined && v !== '');
          if (!qText || optTexts.length < 2) return;

          const correctRaw = (cols[5] || '1').toUpperCase();
          const correctTokens = correctRaw.split(/[;|/ ]+/).filter(Boolean);
          const correctIdxSet = new Set();
          correctTokens.forEach((tok) => {
            if (['1', 'A'].includes(tok)) correctIdxSet.add(0);
            else if (['2', 'B'].includes(tok)) correctIdxSet.add(1);
            else if (['3', 'C'].includes(tok)) correctIdxSet.add(2);
            else if (['4', 'D'].includes(tok)) correctIdxSet.add(3);
          });
          if (correctIdxSet.size === 0) correctIdxSet.add(0);

          const isTwo = optTexts.length === 2;
          const options = optTexts.slice(0, 4).map((text, idx) => ({
            option_text: text,
            is_correct: correctIdxSet.has(idx),
            color_index: isTwo ? (idx === 0 ? 1 : 0) : idx
          }));

          imported.push({
            question_text: qText,
            type: isTwo ? 'quiz_2' : 'quiz_4',
            time_limit: parseInt(cols[6], 10) || 20,
            points: cols[7] !== undefined && cols[7] !== '' && Number.isFinite(Number(cols[7])) ? Number(cols[7]) : 1000,
            media_url: '',
            explanation: cols[8] || '',
            options
          });
        });
      }

      if (imported.length === 0) {
        setImportError('No valid questions found. Check the CSV/JSON format.');
        return;
      }

      setSlides(prev => {
        if (prev.length === 1 && isBlankDefaultSlide(prev[0])) {
          setActiveSlideIndex(0);
          return [...imported];
        }
        setActiveSlideIndex(prev.length);
        return [...prev, ...imported];
      });
      setImportText('');
      setShowImportModal(false);
    } catch (err) {
      setImportError('Parse failed: ' + err.message);
    }
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setImportText(String(ev.target?.result || ''));
    };
    reader.readAsText(file);
  };

  if (loading) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 size={40} className="spin" style={{ color: 'var(--brand-primary)' }} />
        <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>Loading quiz studio...</p>
      </div>
    );
  }

  if (isSuperAdmin && (!quizId || quizId === 'new')) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
        <div className="glass-panel animate-pop" style={{ maxWidth: '480px', width: '100%', padding: '2.5rem 2rem' }}>
          <ShieldAlert size={48} style={{ color: 'var(--warning-text)', margin: '0 auto 1.25rem' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: '900', marginBottom: '0.75rem' }}>
            Super Admin Read-Only
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.5', marginBottom: '2rem' }}>
            Super Admin can inspect existing quizzes and reports in read-only mode. Creating new quizzes is reserved for Creator/Host accounts.
          </p>
          <a href="#/admin" className="btn btn-primary" style={{ width: '100%' }}>
            Return to Admin Panel
          </a>
        </div>
      </div>
    );
  }

  const isReadOnly = isSuperAdmin;

  return (
    <div className="app-container studio-app">
      {/* Top Studio Header */}
      <header className="navbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', flex: 1, minWidth: '220px' }}>
          <a href="#/admin" className="btn btn-secondary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.84rem' }}>
            <ArrowLeft size={16} /> Back
          </a>

          <input
            type="text"
            value={title}
            readOnly={isReadOnly}
            onChange={(e) => { if (!isReadOnly) setTitle(e.target.value); }}
            placeholder="Enter Quiz Title..."
            style={{
              background: 'transparent',
              border: 'none',
              borderBottom: '2px solid var(--border-strong)',
              color: 'var(--text-main)',
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(1rem, 3.2vw, 1.22rem)',
              fontWeight: '800',
              padding: '0.2rem 0.45rem',
              outline: 'none',
              width: 'min(300px, 100%)',
              flex: '1 1 170px'
            }}
          />
        </div>

        <div className="navbar-actions">
          {isReadOnly ? (
            <>
              <span className="pill pill-info">
                <ShieldAlert size={14} /> Read-Only Inspector
              </span>
              <span className="pill pill-warning">
                Shuffle Qs: {shuffleQuestions ? 'ON' : 'OFF'} · Opts: {shuffleOptions ? 'ON' : 'OFF'}
              </span>
              <ThemeToggle />
            </>
          ) : (
            <>
              {saveSuccess && (
                <span className="pill pill-success">
                  <CheckCircle size={14} /> Saved!
                </span>
              )}

              <button
                type="button"
                onClick={() => setShuffleQuestions(v => !v)}
                className={`btn ${shuffleQuestions ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}
                title="Shuffle question order for each live session"
              >
                <Shuffle size={14} /> {shuffleQuestions ? 'Shuffle Qs: ON' : 'Shuffle Qs'}
              </button>

              <button
                type="button"
                onClick={() => setShuffleOptions(v => !v)}
                className={`btn ${shuffleOptions ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}
                title="Shuffle answer option order for each live session"
              >
                <Shuffle size={14} /> {shuffleOptions ? 'Shuffle Opts: ON' : 'Shuffle Opts'}
              </button>

              <button
                type="button"
                onClick={() => setShowThemeModal(true)}
                className="btn btn-secondary"
                style={{ padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}
                title="Customize this quiz's colors, cards, backdrop & animations"
              >
                <Palette size={14} /> Theme
              </button>

              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="btn btn-secondary"
                style={{ padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}
                title="Bulk import questions from CSV or JSON"
              >
                <Upload size={14} /> Import
              </button>

              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                className="btn btn-accent"
                style={{ padding: '0.48rem 0.95rem', fontSize: '0.84rem' }}
              >
                <Sparkles size={15} /> AI Creator
              </button>

              <ThemeToggle />

              <button
                type="button"
                onClick={handleSaveQuiz}
                disabled={saving}
                className="btn btn-primary"
                style={{ padding: '0.48rem 1.15rem', fontSize: '0.86rem' }}
              >
                <Save size={15} /> {saving ? 'Saving...' : 'Save Quiz'}
              </button>
            </>
          )}
        </div>
      </header>

      {errorMsg && (
        <div style={{
          background: 'var(--danger-bg)', borderBottom: '1px solid var(--danger-border)',
          color: 'var(--danger-text)', padding: '0.55rem 1.5rem', fontSize: '0.86rem', fontWeight: '700',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
        }}>
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}><X size={16} /></button>
        </div>
      )}

      {/* Main Studio Body */}
      <div className="slide-studio-container">
        {/* Left Thumbnails Panel */}
        <aside className="slide-sidebar">
          <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Slides ({slides.length})
          </div>

          <div className="slide-sidebar-list">
            {slides.map((s, idx) => (
              <div
                key={idx}
                onClick={() => setActiveSlideIndex(idx)}
                className={`slide-thumb ${activeSlideIndex === idx ? 'active' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--brand-primary-text)' }}>
                    #{idx + 1} • {TYPE_LABELS[s.type] || '4 Choices'}
                  </span>
                  {!isReadOnly && (
                    <div style={{ display: 'flex', gap: '0.2rem' }}>
                      <button
                        onClick={(e) => handleMoveSlide(idx, -1, e)}
                        disabled={idx === 0}
                        style={{ background: 'none', border: 'none', color: idx === 0 ? 'var(--border-strong)' : 'var(--text-main)', cursor: 'pointer' }}
                        title="Move Up"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        onClick={(e) => handleMoveSlide(idx, 1, e)}
                        disabled={idx === slides.length - 1}
                        style={{ background: 'none', border: 'none', color: idx === slides.length - 1 ? 'var(--border-strong)' : 'var(--text-main)', cursor: 'pointer' }}
                        title="Move Down"
                      >
                        <ChevronDown size={14} />
                      </button>
                      <button
                        onClick={(e) => handleDuplicateSlide(idx, e)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}
                        title="Duplicate"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        onClick={(e) => handleDeleteSlide(idx, e)}
                        style={{ background: 'none', border: 'none', color: 'var(--danger-text)', cursor: 'pointer' }}
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </div>

                <div style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '8px',
                  padding: '0.45rem',
                  fontSize: '0.75rem',
                  height: '48px',
                  overflow: 'hidden',
                  color: 'var(--text-secondary)'
                }}>
                  {s.question_text || <em>Empty Question</em>}
                </div>
              </div>
            ))}

            {!isReadOnly && (
              <button
                onClick={handleAddSlide}
                className="btn btn-secondary"
                style={{
                  border: '2px dashed var(--border-strong)',
                  padding: '0.7rem',
                  fontSize: '0.88rem',
                  width: '100%',
                  marginTop: '0.25rem'
                }}
              >
                <Plus size={16} /> Add Slide
              </button>
            )}
          </div>
        </aside>

        {/* Center Canvas */}
        <main className="slide-editor-main">
          {/* Settings Bar */}
          <div className="slide-settings-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-muted)', marginRight: '0.2rem' }}>Type:</span>
              {isReadOnly ? (
                <span className="pill pill-info">{TYPE_LABELS[currentSlide.type] || '4 Choices'}</span>
              ) : (
                [
                  { id: 'quiz_4', label: '4 Choices' },
                  { id: 'quiz_2', label: 'True / False' },
                  { id: 'multi_select', label: 'Multi-Select' },
                  { id: 'ordering', label: 'Order Sequence' },
                  { id: 'type_answer', label: 'Type Answer', icon: Type },
                  { id: 'poll', label: 'Poll', icon: BarChart2 }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleTypeChange(t.id)}
                    className={`btn ${currentSlide.type === t.id ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '0.38rem 0.72rem', fontSize: '0.78rem' }}
                  >
                    {t.label}
                  </button>
                ))
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Clock size={15} style={{ color: 'var(--brand-primary)' }} />
                <select
                  disabled={isReadOnly}
                  value={currentSlide.time_limit || 20}
                  onChange={(e) => { if (!isReadOnly) updateCurrentSlide({ time_limit: parseInt(e.target.value, 10) }); }}
                  className="form-input"
                  style={{ width: '95px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                >
                  {[10, 20, 30, 45, 60, 90, 120].map(sec => (
                    <option key={sec} value={sec}>{sec} sec</option>
                  ))}
                </select>
              </div>

              {currentSlide.type !== 'poll' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Award size={15} style={{ color: 'var(--brand-accent)' }} />
                  <select
                    disabled={isReadOnly}
                    value={currentSlide.points ?? 1000}
                    onChange={(e) => { if (!isReadOnly) updateCurrentSlide({ points: parseInt(e.target.value, 10) }); }}
                    className="form-input"
                    style={{ width: '130px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                  >
                    <option value={1000}>Standard (1000)</option>
                    <option value={2000}>Double (2000)</option>
                    <option value={0}>No Points (0)</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Question Input Card */}
          <div className="question-input-card">
            <textarea
              rows={2}
              readOnly={isReadOnly}
              value={currentSlide.question_text || ''}
              onChange={(e) => { if (!isReadOnly) updateCurrentSlide({ question_text: e.target.value }); }}
              placeholder="Start typing your question..."
              className="question-textarea"
            />
            {currentSlide.media_url && (
              <div style={{ marginTop: '0.75rem', textAlign: 'center' }}>
                <img
                  src={currentSlide.media_url}
                  alt="Question media preview"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  style={{ maxHeight: '140px', maxWidth: '100%', borderRadius: '10px', objectFit: 'contain' }}
                />
              </div>
            )}
            {!isReadOnly && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.8rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
                <button type="button" className="btn btn-secondary" style={{ padding: '0.32rem 0.7rem', fontSize: '0.76rem' }} disabled={!!aiPolishBusy} onClick={() => handleAiPolishSlide('explanation')}>
                  {aiPolishBusy === 'explanation' ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />} AI Explain
                </button>
                <button type="button" className="btn btn-secondary" style={{ padding: '0.32rem 0.7rem', fontSize: '0.76rem' }} disabled={!!aiPolishBusy} onClick={() => handleAiPolishSlide('rewrite')}>
                  {aiPolishBusy === 'rewrite' ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />} AI Rewrite
                </button>
                {['quiz_4', 'multi_select'].includes(currentSlide.type) && (
                  <button type="button" className="btn btn-secondary" style={{ padding: '0.32rem 0.7rem', fontSize: '0.76rem' }} disabled={!!aiPolishBusy} onClick={() => handleAiPolishSlide('distractors')}>
                    {aiPolishBusy === 'distractors' ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />} Smarter Wrong Options
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Metadata & Media Inputs */}
          <div className="responsive-grid-2">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', padding: '0.5rem 0.85rem', borderRadius: '10px' }}>
              <ImageIcon size={17} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <input
                type="text"
                readOnly={isReadOnly}
                value={currentSlide.media_url || ''}
                onChange={(e) => { if (!isReadOnly) updateCurrentSlide({ media_url: e.target.value }); }}
                placeholder="Question Image URL (optional)"
                className="form-input"
                style={{ fontSize: '0.84rem', padding: '0.35rem 0.65rem' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', padding: '0.5rem 0.85rem', borderRadius: '10px' }}>
              <MessageSquare size={17} style={{ color: 'var(--brand-primary)', flexShrink: 0 }} />
              <input
                type="text"
                readOnly={isReadOnly}
                value={currentSlide.explanation || ''}
                onChange={(e) => { if (!isReadOnly) updateCurrentSlide({ explanation: e.target.value }); }}
                placeholder="Answer explanation shown after reveal (optional)"
                className="form-input"
                style={{ fontSize: '0.84rem', padding: '0.35rem 0.65rem' }}
              />
            </div>
          </div>

          {/* Quiz Cover & Description */}
          <div className="responsive-grid-2" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', padding: '0.55rem 0.85rem', borderRadius: '10px' }}>
            <input
              type="text"
              readOnly={isReadOnly}
              value={coverImage}
              onChange={(e) => { if (!isReadOnly) setCoverImage(e.target.value); }}
              placeholder="Quiz Cover Image URL (optional)"
              className="form-input"
              style={{ fontSize: '0.84rem', padding: '0.35rem 0.65rem' }}
            />
            <input
              type="text"
              readOnly={isReadOnly}
              value={description}
              onChange={(e) => { if (!isReadOnly) setDescription(e.target.value); }}
              placeholder="Short quiz description (optional)"
              className="form-input"
              style={{ fontSize: '0.84rem', padding: '0.35rem 0.65rem' }}
            />
          </div>

          {/* Answer Editor: Type Answer vs Ordering vs Multi/Single Choice Cards */}
          {currentSlide.type === 'type_answer' ? (
            <div className="glass-panel spotlight-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
                Accepted Answers (case-insensitive &amp; typo-tolerant for answers 5+ chars)
              </div>
              {(currentSlide.options || []).slice(0, 4).map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  readOnly={isReadOnly}
                  value={opt.option_text || ''}
                  onChange={(e) => { if (!isReadOnly) handleOptionTextChange(idx, e.target.value); }}
                  placeholder={idx === 0 ? 'Primary accepted answer (required)' : `Alternate accepted answer ${idx} (optional)`}
                  className="form-input"
                  style={{ fontWeight: '700' }}
                />
              ))}
            </div>
          ) : currentSlide.type === 'ordering' ? (
            <div className="glass-panel spotlight-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
                Correct Sequence Order (items are automatically scrambled for participants!)
              </div>
              {(currentSlide.options || []).slice(0, 4).map((opt, idx) => (
                <div key={idx} className="ordering-item">
                  <span className="ordering-badge">#{idx + 1}</span>
                  <input
                    type="text"
                    readOnly={isReadOnly}
                    value={opt.option_text || ''}
                    onChange={(e) => { if (!isReadOnly) handleOptionTextChange(idx, e.target.value); }}
                    placeholder={`Step ${idx + 1} in the exact right order`}
                    className="form-input"
                    style={{ fontWeight: '700' }}
                  />
                </div>
              ))}
            </div>
          ) : (
            <>
              {(currentSlide.type === 'quiz_4' || currentSlide.type === 'multi_select') && (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {currentSlide.type === 'multi_select'
                    ? 'Multi-Select: Check 2 or more correct answers. Players earn full or partial credit!'
                    : 'Tip: Click the check circle on any option to mark one or multiple correct answers.'}
                </div>
              )}
              {currentSlide.type === 'poll' && (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Poll mode collects live audience opinions with no right or wrong answer.
                </div>
              )}

              <div className="answers-grid">
                {(currentSlide.options || []).map((opt, idx) => {
                  const shapeObj = SHAPES[opt.color_index !== undefined ? opt.color_index : idx % 4];
                  const ShapeIcon = shapeObj.icon;
                  const isCorrect = !!opt.is_correct;

                  return (
                    <div
                      key={idx}
                      className={`answer-card ${shapeObj.color} ${isCorrect && currentSlide.type !== 'poll' ? 'selected' : ''}`}
                    >
                      <div className="answer-shape-icon">
                        <ShapeIcon size={26} strokeWidth={2.5} />
                      </div>

                      <input
                        type="text"
                        readOnly={isReadOnly}
                        value={opt.option_text || ''}
                        onChange={(e) => { if (!isReadOnly) handleOptionTextChange(idx, e.target.value); }}
                        placeholder={`Option ${idx + 1}`}
                        className="answer-input"
                      />

                      {currentSlide.type !== 'poll' && (
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => { if (!isReadOnly) handleToggleCorrect(idx); }}
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '50%',
                            border: '2px solid #ffffff',
                            background: isCorrect ? '#16a34a' : 'rgba(0,0,0,0.28)',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: isReadOnly ? 'default' : 'pointer',
                            flexShrink: 0
                          }}
                          title={isReadOnly ? (isCorrect ? 'Correct choice' : 'Incorrect choice') : (isCorrect ? 'Correct choice' : 'Mark as correct answer')}
                        >
                          {isCorrect ? <CheckCircle size={20} /> : null}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>

        {/* Live Participant Phone Preview */}
        {(() => {
          const tp = getQuizThemeProps(quizTheme);
          return (
            <aside className="phone-preview-sidebar">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--brand-primary-text)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Live Preview
                </span>
                <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem' }} onClick={() => setPreviewAnimKey((k) => k + 1)}>
                  ▶ Anim
                </button>
              </div>
              <div className={`phone-preview-frame ${tp.className}`} style={tp.style}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="pill pill-info" style={{ fontSize: '0.7rem' }}>{TYPE_LABELS[currentSlide.type] || '4 Choices'}</span>
                  <span className="pill pill-warning tabular-nums" style={{ fontSize: '0.7rem' }}>⏱ {currentSlide.time_limit || 20}s</span>
                </div>
                <div key={`pq-${previewAnimKey}-${activeSlideIndex}`} className={`glass-panel ${tp.animClass}`} style={{ padding: '0.85rem', textAlign: 'center', fontSize: '0.92rem', fontWeight: '800', minHeight: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {currentSlide.question_text || 'Your question appears here...'}
                </div>
                {currentSlide.type === 'type_answer' ? (
                  <div style={{ padding: '0.75rem', borderRadius: tp.style['--qt-radius'], border: '1.5px solid var(--border-strong)', background: 'var(--input-bg)', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                    Type your answer...
                  </div>
                ) : currentSlide.type === 'ordering' ? (
                  <div key={`po-${previewAnimKey}-${activeSlideIndex}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {(currentSlide.options || []).slice(0, 4).map((opt, idx) => (
                      <div key={idx} className={`ordering-item opt-stagger-${idx + 1}`} style={{ padding: '0.5rem 0.65rem', fontSize: '0.78rem' }}>
                        <span className="ordering-badge" style={{ width: '24px', height: '24px', fontSize: '0.72rem' }}>{idx + 1}</span>
                        <span style={{ fontWeight: '700' }}>{opt.option_text || `Step ${idx + 1}`}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    key={`pc-${previewAnimKey}-${activeSlideIndex}`}
                    style={{
                      display: tp.theme.layout === 'list_stack' ? 'flex' : 'grid',
                      flexDirection: 'column',
                      gridTemplateColumns: '1fr',
                      gap: '0.5rem'
                    }}
                  >
                    {(currentSlide.options || []).map((opt, idx) => {
                      const s = SHAPES[opt.color_index !== undefined ? opt.color_index : idx % 4];
                      return (
                        <div key={idx} className={`opt-stagger-${idx + 1} ${s.color}`} style={{ borderRadius: tp.style['--qt-radius'], padding: '0.62rem 0.78rem', fontSize: '0.82rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <span>{idx + 1}.</span>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {opt.option_text || `Option ${idx + 1}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          );
        })()}
      </div>

      {/* Bulk Import Modal */}
      {showImportModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem'
        }}>
          <div className="glass-panel animate-pop modal-panel" style={{ maxWidth: '580px', width: '100%', background: 'var(--bg-modal)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Upload size={20} style={{ color: 'var(--brand-primary)' }} />
                <h3 style={{ fontSize: '1.3rem', fontWeight: '900' }}>Bulk Import Questions</h3>
              </div>
              <button onClick={() => setShowImportModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', lineHeight: '1.5', marginBottom: '1rem' }}>
              Upload a <code>.csv</code> or <code>.json</code> file, or paste CSV rows:<br />
              <code>question_text, opt1, opt2, opt3, opt4, correct (1-4 or 1;3), time_limit, points, explanation</code>
            </p>
            {importError && (
              <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '0.7rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.85rem' }}>
                {importError}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <input type="file" accept=".csv,.json,.txt" onChange={handleImportFile} style={{ color: 'var(--text-main)', fontSize: '0.85rem' }} />
              <textarea
                rows={7}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={'What is 2+2?, 3, 4, 5, 6, 2, 20, 1000, Two plus two equals four.'}
                className="form-input"
                style={{ fontFamily: 'monospace', fontSize: '0.84rem', resize: 'vertical' }}
              />
              <button onClick={handleBulkImport} className="btn btn-primary">
                <Upload size={16} /> Import Questions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Per-Quiz Custom UI Theme Builder Modal */}
      {showThemeModal && (
        <QuizThemeModal
          theme={quizTheme}
          onChange={setQuizTheme}
          onClose={() => setShowThemeModal(false)}
        />
      )}

      {/* Enhanced 2-Stage AI Question Studio Modal */}
      {showAiModal && (
        <AiGeneratorModal
          existingQuestions={slides}
          onClose={() => setShowAiModal(false)}
          onApply={handleApplyAiQuestions}
        />
      )}
    </div>
  );
}
