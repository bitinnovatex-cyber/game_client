export const THEME_PRESETS = [
  { id: 'ember', label: 'Studio Ember', primary: '#c2410c', accent: '#d97706', soft: 'rgba(194, 65, 12, 0.1)', surfaceTint: '#fffaf5', darkTint: '#12100e' },
  { id: 'ocean', label: 'Cobalt Slate', primary: '#1d4ed8', accent: '#0284c7', soft: 'rgba(29, 78, 216, 0.1)', surfaceTint: '#f5f9ff', darkTint: '#0d1320' },
  { id: 'forest', label: 'Academic Emerald', primary: '#047857', accent: '#0f766e', soft: 'rgba(4, 120, 87, 0.1)', surfaceTint: '#f4fbf7', darkTint: '#0c1612' },
  { id: 'midnight', label: 'Executive Navy', primary: '#0f172a', accent: '#2563eb', soft: 'rgba(15, 23, 42, 0.08)', surfaceTint: '#f8fafc', darkTint: '#0a0f1c' },
  { id: 'bronze', label: 'Warm Bronze', primary: '#92400e', accent: '#b45309', soft: 'rgba(146, 64, 14, 0.1)', surfaceTint: '#fcf9f4', darkTint: '#15110c' },
  { id: 'arctic', label: 'Crisp Teal', primary: '#0f766e', accent: '#0369a1', soft: 'rgba(15, 118, 110, 0.1)', surfaceTint: '#f2fbfb', darkTint: '#0a1417' }
];

export const CARD_STYLES = [
  { id: 'rounded', label: 'Modern Rounded', radius: '16px' },
  { id: 'sharp', label: 'Architectural Sharp', radius: '8px' },
  { id: 'elevated', label: 'Elevated Lifted', radius: '18px' },
  { id: 'outlined', label: 'Clean Outlined', radius: '14px' }
];

export const FONT_STYLES = [
  { id: 'modern', label: 'Modern Sans', family: "'Plus Jakarta Sans', 'Inter', sans-serif" },
  { id: 'editorial', label: 'Editorial Serif', family: "Georgia, 'Times New Roman', serif" },
  { id: 'technical', label: 'Crisp Mono Accent', family: "'Inter', -apple-system, sans-serif" }
];

export const BACKDROP_STYLES = [
  { id: 'solid', label: 'Minimal Solid' },
  { id: 'grid', label: 'Precision Grid' },
  { id: 'gradient', label: 'Subtle Wash' },
  { id: 'spotlight', label: 'Stage Spotlight' }
];

export const LAYOUT_STYLES = [
  { id: 'grid_2x2', label: '2×2 Tile Grid' },
  { id: 'list_stack', label: 'Stacked List' }
];

export const ANIMATION_STYLES = [
  { id: 'smooth', label: 'Spring Slide' },
  { id: 'snappy', label: 'Tactile Snap' },
  { id: 'cinematic', label: '3D Card Flip' },
  { id: 'kinetic', label: 'Kinetic Bounce' }
];

export const DEFAULT_QUIZ_THEME = {
  preset: 'ember',
  primaryColor: '#c2410c',
  accentColor: '#d97706',
  cardStyle: 'rounded',
  fontStyle: 'modern',
  backdrop: 'grid',
  layout: 'grid_2x2',
  animation: 'smooth'
};

export function resolveQuizTheme(raw = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const presetObj = THEME_PRESETS.find((p) => p.id === input.preset) || THEME_PRESETS[0];
  const hexOk = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
  const isCustom = input.preset === 'custom';

  const primary = isCustom && hexOk(input.primaryColor) ? input.primaryColor.trim() : presetObj.primary;
  const accent = isCustom && hexOk(input.accentColor) ? input.accentColor.trim() : presetObj.accent;
  const cardStyle = CARD_STYLES.some((c) => c.id === input.cardStyle) ? input.cardStyle : DEFAULT_QUIZ_THEME.cardStyle;
  const fontStyle = FONT_STYLES.some((f) => f.id === input.fontStyle) ? input.fontStyle : DEFAULT_QUIZ_THEME.fontStyle;
  const backdrop = BACKDROP_STYLES.some((b) => b.id === input.backdrop) ? input.backdrop : DEFAULT_QUIZ_THEME.backdrop;
  const layout = LAYOUT_STYLES.some((l) => l.id === input.layout) ? input.layout : DEFAULT_QUIZ_THEME.layout;
  const animation = ANIMATION_STYLES.some((a) => a.id === input.animation) ? input.animation : DEFAULT_QUIZ_THEME.animation;

  return {
    preset: isCustom ? 'custom' : presetObj.id,
    primaryColor: primary,
    accentColor: accent,
    cardStyle,
    fontStyle,
    backdrop,
    layout,
    animation,
    surfaceTint: presetObj.surfaceTint,
    darkTint: presetObj.darkTint
  };
}

export function getQuizThemeProps(rawTheme) {
  const t = resolveQuizTheme(rawTheme);
  const cardMeta = CARD_STYLES.find((c) => c.id === t.cardStyle) || CARD_STYLES[0];
  const fontMeta = FONT_STYLES.find((f) => f.id === t.fontStyle) || FONT_STYLES[0];

  return {
    theme: t,
    className: `quiz-themed quiz-backdrop-${t.backdrop} quiz-card-${t.cardStyle} quiz-font-${t.fontStyle}`,
    animClass: `anim-enter-${t.animation}`,
    answersClass: t.layout === 'list_stack' ? 'answers-list-stack' : 'participant-answers-grid',
    style: {
      '--qt-primary': t.primaryColor,
      '--qt-accent': t.accentColor,
      '--qt-radius': cardMeta.radius,
      '--qt-font': fontMeta.family,
      '--brand-primary': t.primaryColor,
      '--brand-accent': t.accentColor,
      '--brand-primary-text': t.primaryColor,
      '--brand-gradient': `linear-gradient(135deg, ${t.primaryColor} 0%, ${t.accentColor} 100%)`
    }
  };
}
