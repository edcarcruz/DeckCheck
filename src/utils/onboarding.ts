/** First-run welcome tour. The "seen" flag is per device and deliberately not part of backups or sync. */
const SEEN_KEY = 'deckcheck_v1_welcome';
const DATA_KEY = 'deckcheck_v1';

/**
 * True only for a genuinely new device: no tour flag and no saved data. Evaluated once at module load,
 * before the store writes its first (sample) data, so existing users are never interrupted by an update.
 */
export const isFirstVisit: boolean = (() => {
  try {
    return localStorage.getItem(SEEN_KEY) === null && localStorage.getItem(DATA_KEY) === null;
  } catch {
    return false; // can't remember the answer, so don't nag on every launch
  }
})();

export const markWelcomeSeen = (): void => {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage unavailable */
  }
};
