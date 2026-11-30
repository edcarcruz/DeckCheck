import type { Category, TriggerTag } from '../types/deckcheck';

export const STORAGE_KEY = 'deckcheck_v1';
export const HOUR_MS = 3600 * 1000;
export const COOLDOWN_DEFAULT_HOURS = 48;
export const COOLDOWN_EXTENDED_HOURS = 72;
export const HIGH_COST_THRESHOLD = 50;

export const CATEGORIES: Category[] = ['singles', 'sealed', 'events'];
export const TRIGGERS: TriggerTag[] = ['planned', 'deal', 'fomo', 'tilt'];

export const CATEGORY_META: Record<Category, { label: string; short: string; hint: string }> = {
  singles: { label: 'Singles & Upgrades', short: 'Singles', hint: 'Staples, upgrades, playsets' },
  sealed: { label: 'Sealed & Ripping', short: 'Sealed', hint: 'Boxes, packs, bundles' },
  events: { label: 'Events & Supplies', short: 'Events', hint: 'Entries, sleeves, mats' },
};

export const TRIGGER_META: Record<
  TriggerTag,
  { label: string; emotional: boolean; chip: string; bar: string; dot: string; blurb: string }
> = {
  planned: {
    label: 'Planned',
    emotional: false,
    chip: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-400',
    blurb: 'On the list before I walked in.',
  },
  deal: {
    label: 'Good Deal',
    emotional: false,
    chip: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
    bar: 'bg-sky-500',
    dot: 'bg-sky-400',
    blurb: 'Genuinely under market for something I use.',
  },
  fomo: {
    label: 'Hype / FOMO',
    emotional: true,
    chip: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    bar: 'bg-amber-500',
    dot: 'bg-amber-400',
    blurb: 'Spoilers, pulls, or “it might spike.”',
  },
  tilt: {
    label: 'Tilt / Stress',
    emotional: true,
    chip: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
    bar: 'bg-rose-500',
    dot: 'bg-rose-400',
    blurb: 'Just lost, bad day, need a win.',
  },
};

export const GROUNDING_PROMPTS = [
  'Take three slow breaths. The card will still exist in 48 hours.',
  'Prices on hyped cards usually cool off after the first week.',
  'Picture your deck list. Where does this actually slot in?',
  'Wanting it is fine. You don’t have to act on it right now.',
  'Go play a game with what you already own. Notice the urge fade.',
  'Future you gets a vote too. Let them decide.',
  'Is this the card you want, or the feeling of opening it?',
];

export const COUNTER_CHECK_QUESTIONS: { q: string; flagIf: boolean; hint: string }[] = [
  {
    q: 'Are you tilted from a recent match?',
    flagIf: true,
    hint: 'Losses spike “I deserve a win” spending. Cool down first.',
  },
  {
    q: 'Would you still want this if nobody saw you open or play it?',
    flagIf: false,
    hint: 'If the thrill is the audience, the value fades fast.',
  },
  {
    q: 'Does this fit your current deck goal?',
    flagIf: false,
    hint: 'Off-plan pieces tend to end up in the binder of regret.',
  },
];
