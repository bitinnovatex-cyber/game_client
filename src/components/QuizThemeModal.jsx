import React from 'react';
import { Palette, X, Play } from 'lucide-react';
import {
  THEME_PRESETS,
  CARD_STYLES,
  FONT_STYLES,
  BACKDROP_STYLES,
  LAYOUT_STYLES,
  ANIMATION_STYLES,
  resolveQuizTheme,
  getQuizThemeProps
} from '../quizTheme';

export default function QuizThemeModal({ theme, onChange, onClose }) {
  const t = resolveQuizTheme(theme);
  const [animKey, setAnimKey] = React.useState(0);
  const previewProps = getQuizThemeProps(t);

  const update = (patch) => {
    onChange({ ...t, ...patch });
    if (patch.animation) setAnimKey((k) => k + 1);
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1040, padding: '1rem'
    }}>
      <div className="glass-panel modal-panel" style={{
        maxWidth: '900px', width: '100%', maxHeight: '90vh', background: 'var(--bg-modal)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.85rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Palette size={20} style={{ color: 'var(--brand-primary)' }} />
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>Quiz Custom UI &amp; Animations</h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Applies automatically when hosting Live, Self-Paced, or Playground</div>
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(260px, 1fr)', gap: '1.25rem', overflowY: 'auto', flex: 1 }}>
          {/* Controls Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem', paddingRight: '0.25rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>Color Palette</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: '0.45rem' }}>
                {THEME_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => update({ preset: p.id, primaryColor: p.primary, accentColor: p.accent })}
                    className={`theme-swatch-card ${t.preset === p.id ? 'active' : ''}`}
                  >
                    <span className="theme-swatch-dot" style={{ background: `linear-gradient(135deg, ${p.primary}, ${p.accent})` }} />
                    <span>{p.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => update({ preset: 'custom' })}
                  className={`theme-swatch-card ${t.preset === 'custom' ? 'active' : ''}`}
                >
                  <span className="theme-swatch-dot" style={{ background: `linear-gradient(135deg, ${t.primaryColor}, ${t.accentColor})` }} />
                  <span>Custom Colors</span>
                </button>
              </div>
              {t.preset === 'custom' && (
                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.65rem', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 700 }}>
                    Primary
                    <input type="color" value={t.primaryColor} onChange={(e) => update({ primaryColor: e.target.value })} />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 700 }}>
                    Accent
                    <input type="color" value={t.accentColor} onChange={(e) => update({ accentColor: e.target.value })} />
                  </label>
                </div>
              )}
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Card Style</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {CARD_STYLES.map((c) => (
                  <button key={c.id} type="button" className={`btn ${t.cardStyle === c.id ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.36rem 0.72rem', fontSize: '0.78rem' }} onClick={() => update({ cardStyle: c.id })}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Backdrop</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {BACKDROP_STYLES.map((b) => (
                  <button key={b.id} type="button" className={`btn ${t.backdrop === b.id ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.36rem 0.72rem', fontSize: '0.78rem' }} onClick={() => update({ backdrop: b.id })}>
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="responsive-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Typography</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {FONT_STYLES.map((f) => (
                    <button key={f.id} type="button" className={`btn ${t.fontStyle === f.id ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.34rem 0.65rem', fontSize: '0.76rem' }} onClick={() => update({ fontStyle: f.id })}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Answer Layout</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {LAYOUT_STYLES.map((l) => (
                    <button key={l.id} type="button" className={`btn ${t.layout === l.id ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.34rem 0.65rem', fontSize: '0.76rem' }} onClick={() => update({ layout: l.id })}>
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Question Play Animation</span>
                <button type="button" className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.72rem' }} onClick={() => setAnimKey((k) => k + 1)}>
                  <Play size={11} /> Test Anim
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {ANIMATION_STYLES.map((a) => (
                  <button key={a.id} type="button" className={`btn ${t.animation === a.id ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.36rem 0.72rem', fontSize: '0.78rem' }} onClick={() => update({ animation: a.id })}>
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Themed Preview Column */}
          <div
            className={previewProps.className}
            style={{
              ...previewProps.style,
              borderRadius: '18px',
              border: '1.5px solid var(--border-strong)',
              padding: '1.1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
              justifyContent: 'center',
              minHeight: '340px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="pill" style={{ background: 'color-mix(in srgb, var(--qt-primary) 14%, transparent)', color: 'var(--qt-primary)' }}>Q 1 / 10</span>
              <span className="pill pill-warning tabular-nums">⏱ 20s</span>
            </div>
            <div key={`q-${animKey}`} className={`glass-panel ${previewProps.animClass}`} style={{ padding: '1rem', textAlign: 'center' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>Which principle keeps interfaces easy to scan?</h3>
            </div>
            <div
              key={`opts-${animKey}`}
              style={{
                display: t.layout === 'list_stack' ? 'flex' : 'grid',
                flexDirection: 'column',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.5rem'
              }}
            >
              {['Visual hierarchy', 'Random colors', 'Tiny text', 'Cluttered motion'].map((label, idx) => (
                <div
                  key={label}
                  className={`opt-stagger-${idx + 1} ${['color-red', 'color-blue', 'color-yellow', 'color-green'][idx]}`}
                  style={{
                    padding: '0.68rem 0.8rem',
                    borderRadius: previewProps.style['--qt-radius'],
                    fontSize: '0.8rem',
                    fontWeight: 800
                  }}
                >
                  {idx + 1}. {label}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem', marginTop: '0.9rem' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done — Remember to Save Quiz
          </button>
        </div>
      </div>
    </div>
  );
}
