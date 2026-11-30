/** Color themes. The palettes themselves live in index.css as `[data-theme]` blocks. */
export type ThemeId = 'auto' | 'light' | 'classic' | 'midnight' | 'gold' | 'holo';

/** A theme that is actually painted ("auto" resolves to one of these). */
export type ResolvedThemeId = Exclude<ThemeId, 'auto'>;

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  blurb: string;
  /** Page background (also the browser/status bar color). */
  bg: string;
  /** Card surface. */
  card: string;
  /** Foil accent gradient, for the picker swatch. */
  foil: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'auto',
    name: 'Automatic',
    blurb: 'Light or dark to match your phone’s setting.',
    bg: 'linear-gradient(90deg,#f5f3fb 50%,#0d0818 50%)',
    card: 'linear-gradient(90deg,#ffffff 50%,#17102a 50%)',
    foil: 'linear-gradient(135deg,#7c3aed,#f472b6,#fbbf24)',
  },
  {
    id: 'light',
    name: 'Light',
    blurb: 'Bright and crisp for daylight and busy store lighting.',
    bg: '#f5f3fb',
    card: '#ffffff',
    foil: 'linear-gradient(135deg,#059669,#0284c7,#7c3aed)',
  },
  {
    id: 'classic',
    name: 'Classic Slate',
    blurb: 'The original matte sleeve look, with brighter text.',
    bg: '#020617',
    card: '#0f172a',
    foil: 'linear-gradient(135deg,#34d399,#38bdf8)',
  },
  {
    id: 'midnight',
    name: 'Midnight Foil',
    blurb: 'Deep navy with a cyan-to-violet holo shimmer.',
    bg: '#060b1f',
    card: '#0d1530',
    foil: 'linear-gradient(135deg,#22d3ee,#818cf8,#e879f9)',
  },
  {
    id: 'gold',
    name: 'Mythic Gold',
    blurb: 'Warm charcoal with a gold-foil rare frame.',
    bg: '#0e0c0a',
    card: '#181512',
    foil: 'linear-gradient(135deg,#fde68a,#f59e0b,#fb923c)',
  },
  {
    id: 'holo',
    name: 'Holo Violet',
    blurb: 'Rich purple with a pink-and-gold rainbow foil.',
    bg: '#0d0818',
    card: '#17102a',
    foil: 'linear-gradient(135deg,#a78bfa,#f472b6,#fbbf24)',
  },
];

export const DEFAULT_THEME: ThemeId = 'holo';
const THEME_KEY = 'deckcheck_v1_theme';

const isTheme = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);

export const loadTheme = (): ThemeId => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return isTheme(saved) ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
};

const SYSTEM_DARK: ResolvedThemeId = 'holo';
const lightQuery = (): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: light)')
    : null;

/** Resolves "auto" using the device's light/dark preference. */
export const resolveTheme = (id: ThemeId): ResolvedThemeId =>
  id === 'auto' ? (lightQuery()?.matches ? 'light' : SYSTEM_DARK) : id;

let current: ThemeId = DEFAULT_THEME;
let watching = false;

export const applyTheme = (id: ThemeId): void => {
  current = id;
  const resolved = resolveTheme(id);
  document.documentElement.dataset.theme = resolved;
  const solid = THEMES.find((t) => t.id === resolved)?.bg ?? '#020617';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', solid);
  // Follow the phone's setting live while "Automatic" is selected.
  if (!watching) {
    watching = true;
    lightQuery()?.addEventListener('change', () => {
      if (current === 'auto') applyTheme('auto');
    });
  }
};

export const saveTheme = (id: ThemeId): void => {
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    /* storage unavailable */
  }
  applyTheme(id);
};
