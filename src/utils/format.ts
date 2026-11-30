export const money = (n: number, cents = false): string =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents || !Number.isInteger(n) ? 2 : 0,
    maximumFractionDigits: cents ? 2 : Number.isInteger(n) ? 0 : 2,
  }).format(n);

export const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Formats a millisecond duration as HH:MM:SS (hours may exceed 24). */
export const countdown = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
};

export const todayISO = (d = new Date()): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const monthKey = (d = new Date()): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;

export const monthLabel = (d = new Date()): string =>
  d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export const shortDate = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const relativeTime = (ts: number, now = Date.now()): string => {
  const diff = now - ts;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
};

export const uid = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

export const roundMoney = (n: number): number => Math.round(n * 100) / 100;

export const parseMoney = (raw: string): number => {
  const n = Number.parseFloat(raw.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? roundMoney(n) : 0;
};
