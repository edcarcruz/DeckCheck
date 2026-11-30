/** Color themes. The palettes themselves live in index.css as `[data-theme]` blocks. */
export type ThemeId = 'classic' | 'midnight' | 'gold' | 'holo';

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

export const DEFAULT_THEME: ThemeId = 'midnight';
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

export const applyTheme = (id: ThemeId): void => {
  document.documentElement.dataset.theme = id;
  const meta = THEMES.find((t) => t.id === id);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', meta?.bg ?? '#020617');
};

export const saveTheme = (id: ThemeId): void => {
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    /* storage unavailable */
  }
  applyTheme(id);
};
