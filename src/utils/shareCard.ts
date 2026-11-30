/**
 * Draws the shareable "DeckCheck Wrapped" card (1080×1350, 4:5) on a canvas.
 * Privacy: only aggregate numbers and (optionally) card names are drawn — never journal reasons.
 */
import { TRIGGER_META } from './constants';
import { money } from './format';
import { milestoneText, monthTitle, type MonthlyReport } from './report';

export const CARD_W = 1080;
export const CARD_H = 1350;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const C = {
  bg1: '#0d0818',
  bg2: '#1d1144',
  panel: 'rgba(255,255,255,0.06)',
  line: 'rgba(255,255,255,0.12)',
  text: '#f4f0ff',
  dim: '#b9aedb',
  emerald: '#34d399',
  gold: '#fbbf24',
  rose: '#fb7185',
};

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Truncates text with an ellipsis to fit a width. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string | CanvasGradient,
  weight = 600,
  align: CanvasTextAlign = 'left',
  maxW?: number,
) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(maxW ? fit(ctx, s, maxW) : s, x, y);
}

/** Draws text at the largest size (down to `min`) that fits in `maxW`, so nothing gets cut off. */
function fitText(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  color: string,
  weight: number,
  align: CanvasTextAlign,
  min = 24,
) {
  let px = size;
  ctx.font = `${weight} ${px}px ${FONT}`;
  while (px > min && ctx.measureText(s).width > maxW) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${FONT}`;
  }
  text(ctx, s, x, y, px, color, weight, align, maxW);
}

export function drawReportCard(canvas: HTMLCanvasElement, r: MonthlyReport, opts: { showNames: boolean }): void {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  const bg = ctx.createLinearGradient(0, 0, CARD_W * 0.4, CARD_H);
  bg.addColorStop(0, C.bg1);
  bg.addColorStop(1, C.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const glow = ctx.createRadialGradient(CARD_W * 0.8, 120, 0, CARD_W * 0.8, 120, 620);
  glow.addColorStop(0, 'rgba(244,114,182,0.30)');
  glow.addColorStop(1, 'rgba(244,114,182,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const glow2 = ctx.createRadialGradient(100, CARD_H - 100, 0, 100, CARD_H - 100, 560);
  glow2.addColorStop(0, 'rgba(52,211,153,0.20)');
  glow2.addColorStop(1, 'rgba(52,211,153,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Foil frame
  const foil = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  foil.addColorStop(0, '#a78bfa');
  foil.addColorStop(0.5, '#f472b6');
  foil.addColorStop(1, '#fbbf24');
  ctx.lineWidth = 6;
  ctx.strokeStyle = foil;
  rr(ctx, 30, 30, CARD_W - 60, CARD_H - 60, 44);
  ctx.stroke();

  const PAD = 90;
  const IW = CARD_W - PAD * 2;

  // Header
  const wm = ctx.createLinearGradient(PAD, 0, PAD + 360, 0);
  wm.addColorStop(0, '#a78bfa');
  wm.addColorStop(0.55, '#f472b6');
  wm.addColorStop(1, '#fbbf24');
  text(ctx, 'DeckCheck', PAD, 150, 64, wm, 800);
  text(ctx, 'WRAPPED', CARD_W - PAD, 118, 30, C.dim, 700, 'right');
  text(ctx, monthTitle(r.month).toUpperCase(), CARD_W - PAD, 160, 36, C.text, 700, 'right');

  // Hero number
  text(ctx, 'FOMO RESISTED', PAD, 290, 34, C.emerald, 700);
  const amt = money(r.resistedAmount, r.resistedAmount % 1 !== 0);
  ctx.font = `800 ${amt.length > 8 ? 150 : 190}px ${FONT}`;
  ctx.fillStyle = C.text;
  ctx.textAlign = 'left';
  ctx.fillText(amt, PAD - 6, 470);
  text(
    ctx,
    r.resistedCount === 0
      ? 'No passes logged this month yet'
      : `kept in your pocket across ${r.resistedCount} pass${r.resistedCount === 1 ? '' : 'es'}`,
    PAD,
    530,
    36,
    C.dim,
    500,
  );

  // Milestone pill
  const ms = milestoneText(r);
  if (ms) {
    ctx.fillStyle = 'rgba(251,191,36,0.12)';
    rr(ctx, PAD, 575, IW, 96, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    fitText(ctx, ms, CARD_W / 2, 635, IW - 50, 42, C.gold, 700, 'center');
  }

  // Survival ring + stats
  const ringY = 806;
  const cx = PAD + 130;
  const rate = r.survivalRate;
  ctx.lineWidth = 28;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.arc(cx, ringY, 105, 0, Math.PI * 2);
  ctx.stroke();
  if (rate !== null && rate > 0) {
    ctx.strokeStyle = C.emerald;
    ctx.beginPath();
    ctx.arc(cx, ringY, 105, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * rate) / 100);
    ctx.stroke();
  }
  text(ctx, rate === null ? '—' : `${rate}%`, cx, ringY + 20, 64, C.text, 800, 'center');
  const sx = PAD + 310;
  text(ctx, 'COOLDOWN SURVIVAL', sx, ringY - 55, 28, C.dim, 700);
  text(ctx, `${r.resistedCount} passed · ${r.purchasedCount} bought`, sx, ringY - 5, 40, C.text, 700, 'left', IW - 310);
  const best = [...r.triggers].sort((a, b) => b.passed - a.passed)[0];
  if (r.vaultedCount > 0) {
    text(ctx, `${r.vaultedCount} item${r.vaultedCount === 1 ? '' : 's'} vaulted`, sx, ringY + 45, 32, C.dim, 500);
  }
  if (best && best.passed > 0) {
    const y = r.vaultedCount > 0 ? ringY + 95 : ringY + 50;
    text(ctx, 'TOP TEMPTATION BEATEN', sx, y, 24, C.dim, 700);
    fitText(ctx, TRIGGER_META[best.trigger].label, sx, y + 40, IW - 310, 36, C.emerald, 700, 'left', 26);
  }

  // Tiles
  const tileY = 950;
  const tileW = (IW - 30) / 2;
  const tile = (x: number, label: string, value: string, sub: string, color: string) => {
    ctx.fillStyle = C.panel;
    rr(ctx, x, tileY, tileW, 150, 28);
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, label, x + 30, tileY + 46, 24, C.dim, 700);
    text(ctx, value, x + 30, tileY + 104, 54, color, 800, 'left', tileW - 60);
    text(ctx, sub, x + 30, tileY + 136, 24, C.dim, 500, 'left', tileW - 60);
  };
  tile(
    PAD,
    r.dropsTotal > 0 ? 'PRICE DROPS DODGED' : 'PASSED ON',
    r.dropsTotal > 0 ? `↓ ${money(r.dropsTotal)}` : money(r.resistedAmount),
    r.dropsTotal > 0 ? 'cheaper after cooling down' : 'not spent on impulse',
    r.dropsTotal > 0 ? C.emerald : C.text,
  );
  tile(
    PAD + tileW + 30,
    'FUNDED BY TRADE-INS',
    r.spend.creditPct === null ? '—' : `${r.spend.creditPct}%`,
    r.spend.purchases ? `of ${money(r.spend.total)} in purchases` : 'no purchases logged',
    C.gold,
  );

  // Dodged bullets
  const listY = 1160;
  if (opts.showNames && r.dodged.length > 0) {
    text(ctx, 'DODGED BULLETS', PAD, listY, 24, C.dim, 700);
    r.dodged.slice(0, 2).forEach((d, i) => {
      const y = listY + 44 + i * 42;
      text(ctx, `• ${d.name}`, PAD, y, 32, C.text, 600, 'left', IW - 200);
      text(ctx, d.drop ? `${money(d.price)}  ↓${money(d.drop)}` : money(d.price), CARD_W - PAD, y, 32, C.rose, 700, 'right');
    });
  } else if (r.dodged.length > 0) {
    text(ctx, `Biggest pass: ${money(r.dodged[0].price)}`, PAD, listY + 30, 34, C.text, 600);
  }

  // Footer
  text(ctx, 'Play more. Regret less.', CARD_W / 2, CARD_H - 56, 28, C.dim, 600, 'center');
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image.'))), 'image/png'),
  );
}
