import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Hand,
  Repeat,
  Share2,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import type { DeckCheckState } from '../types/deckcheck';
import { TRIGGER_META } from '../utils/constants';
import { money, todayISO } from '../utils/format';
import { buildReport, milestoneText, monthTitle, reportMonths, type MonthlyReport as Report } from '../utils/report';
import { CARD_H, CARD_W, canvasToBlob, drawReportCard } from '../utils/shareCard';
import { Card, EmptyState, PrimaryButton, SectionTitle, Sheet, Toggle } from './ui';

function ShareSheet({ open, onClose, report }: { open: boolean; onClose: () => void; report: Report }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showNames, setShowNames] = useState(true);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (open && canvasRef.current) drawReportCard(canvasRef.current, report, { showNames });
  }, [open, report, showNames]);

  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), 3500);
    return () => window.clearTimeout(id);
  }, [note]);

  const fileName = `deckcheck-wrapped-${report.month}.png`;

  const save = async () => {
    if (!canvasRef.current) return;
    const blob = await canvasToBlob(canvasRef.current);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNote('Image saved.');
  };

  const share = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await canvasToBlob(canvasRef.current);
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `My DeckCheck Wrapped — ${monthTitle(report.month)}` });
      } else {
        await save(); // desktop browsers without file sharing
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return; // user closed the share sheet
      setNote('Couldn’t open the share menu — try Save image instead.');
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Share your report">
      <canvas
        ref={canvasRef}
        width={CARD_W}
        height={CARD_H}
        className="w-full rounded-2xl border border-slate-800"
        style={{ aspectRatio: `${CARD_W} / ${CARD_H}` }}
        role="img"
        aria-label="Preview of your shareable monthly report card"
      />
      <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-400">
        {showNames ? <Eye size={13} className="mt-0.5 shrink-0" /> : <EyeOff size={13} className="mt-0.5 shrink-0" />}
        The card shows totals only. Your “why do I want this?” notes are never included.
      </p>
      <div className="mt-3">
        <Toggle checked={showNames} onChange={setShowNames} label="Show card names" sub="Turn off to share only the numbers" />
      </div>
      {note && (
        <p role="status" className="mt-3 rounded-lg bg-slate-950 px-3 py-2 text-sm text-slate-200">
          {note}
        </p>
      )}
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
        <PrimaryButton onClick={() => void share()}>
          <Share2 size={16} /> Share
        </PrimaryButton>
        <button
          onClick={() => void save()}
          className="flex min-h-12 items-center gap-1.5 rounded-xl border border-slate-700 px-4 text-sm font-medium text-slate-200 hover:bg-slate-800"
        >
          <Download size={16} /> Save image
        </button>
      </div>
    </Sheet>
  );
}

export function MonthlyReport({ state }: { state: DeckCheckState }) {
  const months = useMemo(() => reportMonths(state), [state]);
  const [month, setMonth] = useState(months[0]);
  const [shareOpen, setShareOpen] = useState(false);
  const idx = Math.max(0, months.indexOf(month));
  const report = useMemo(() => buildReport(state, months[idx]), [state, months, idx]);
  const ms = milestoneText(report);
  const isCurrent = months[idx] === todayISO().slice(0, 7);

  const maxRow = Math.max(1, ...report.triggers.map((t) => t.passed + t.bought));
  const spend = report.spend;

  return (
    <div>
      <div className="mt-4 flex items-center justify-between">
        <button
          onClick={() => setMonth(months[idx + 1])}
          disabled={idx >= months.length - 1}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 disabled:opacity-30"
          aria-label="Previous month"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="text-center">
          <label className="sr-only" htmlFor="report-month">
            Report month
          </label>
          <select
            id="report-month"
            value={months[idx]}
            onChange={(e) => setMonth(e.target.value)}
            className="cursor-pointer rounded-lg bg-transparent px-2 py-1 text-center text-lg font-bold text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          >
            {months.map((m) => (
              <option key={m} value={m} className="bg-slate-900 text-base font-normal">
                {monthTitle(m)}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-400">{isCurrent ? 'This month so far' : 'Past month'}</p>
        </div>
        <button
          onClick={() => setMonth(months[idx - 1])}
          disabled={idx <= 0}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 disabled:opacity-30"
          aria-label="Next month"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {!report.hasData ? (
        <div className="mt-4">
          <EmptyState
            icon={<Sparkles size={34} />}
            title={`Nothing logged for ${monthTitle(report.month)}`}
            body="Vault a tempting card or log a purchase and your report will fill in."
          />
        </div>
      ) : (
        <>
          <div className="foil-frame mt-4 rounded-[18px] p-[1.5px]">
            <Card className="!rounded-[16.5px] !border-0 p-5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
                <ShieldCheck size={14} /> FOMO resisted
              </p>
              <p className="tabular mt-1 text-5xl font-extrabold tracking-tight text-slate-50">
                {money(report.resistedAmount)}
              </p>
              <p className="mt-1 text-sm text-slate-400">
                {report.resistedCount === 0
                  ? 'No passes logged this month yet.'
                  : `across ${report.resistedCount} pass${report.resistedCount === 1 ? '' : 'es'}`}
              </p>
              {ms && (
                <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm font-semibold text-amber-300">
                  That’s {ms}.
                </p>
              )}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-950 p-3">
                  <p className="tabular text-xl font-bold text-emerald-300">
                    {report.survivalRate === null ? '—' : `${report.survivalRate}%`}
                  </p>
                  <p className="text-xs text-slate-400">survival rate</p>
                </div>
                <div className="rounded-xl bg-slate-950 p-3">
                  <p className="tabular text-xl font-bold text-slate-100">{report.resistedCount}</p>
                  <p className="text-xs text-slate-400">passed</p>
                </div>
                <div className="rounded-xl bg-slate-950 p-3">
                  <p className="tabular text-xl font-bold text-slate-100">{report.purchasedCount}</p>
                  <p className="text-xs text-slate-400">bought after</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Survival rate = items you passed on out of everything you decided on after the cooldown.
                {report.vaultedCount > 0 && ` ${report.vaultedCount} vaulted this month.`}
              </p>
            </Card>
          </div>

          <button
            onClick={() => setShareOpen(true)}
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 active:scale-[0.98]"
          >
            <Share2 size={17} /> Share Monthly Report
          </button>

          <SectionTitle>Temptation triggers</SectionTitle>
          <Card className="p-4">
            {report.triggers.length === 0 ? (
              <p className="py-3 text-center text-sm text-slate-400">No vault decisions this month.</p>
            ) : (
              <ul className="space-y-4">
                {report.triggers.map((t) => {
                  const total = t.passed + t.bought;
                  return (
                    <li key={t.trigger}>
                      <div className="mb-1 flex items-baseline justify-between text-sm">
                        <span className="flex items-center gap-1.5 text-slate-200">
                          <span className={`h-2 w-2 rounded-full ${TRIGGER_META[t.trigger].dot}`} />
                          {TRIGGER_META[t.trigger].label}
                        </span>
                        <span className="tabular text-slate-400">
                          {t.passed} passed · {t.bought} bought
                        </span>
                      </div>
                      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-800" style={{ width: `${(total / maxRow) * 100}%`, minWidth: '25%' }}>
                        <div className="h-full bg-emerald-500" style={{ width: `${(t.passed / total) * 100}%` }} />
                        <div className="h-full bg-slate-600" style={{ width: `${(t.bought / total) * 100}%` }} />
                      </div>
                      {t.passed > 0 && (
                        <p className="mt-1 text-xs text-slate-400">{money(t.passedAmount)} kept from this trigger</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <SectionTitle>Dodged bullets</SectionTitle>
          {report.dodged.length === 0 ? (
            <EmptyState icon={<Hand size={30} />} title="No passes yet" body="Items you resist show up here." />
          ) : (
            <ul className="divide-y divide-slate-800 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
              {report.dodged.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                  {d.imageUrl ? (
                    <img src={d.imageUrl} alt="" loading="lazy" className="h-[50px] w-9 shrink-0 rounded object-cover" />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                      <Hand size={16} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-100">{d.name}</span>
                    {d.drop && (
                      <span className="tabular mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
                        <TrendingDown size={12} /> price fell {money(d.drop, true)} after you passed
                      </span>
                    )}
                  </span>
                  <span className="tabular text-sm font-semibold text-emerald-300">{money(d.price)}</span>
                </li>
              ))}
            </ul>
          )}
          {report.dropsTotal > 0 && (
            <p className="mt-2 px-1 text-xs text-slate-400">
              Waiting was worth {money(report.dropsTotal, true)} in market price drops across your passes.
            </p>
          )}

          <SectionTitle>Circular collector ratio</SectionTitle>
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-300">
                <Repeat size={18} />
              </span>
              <div className="flex-1">
                <p className="tabular text-2xl font-bold text-slate-100">
                  {spend.creditPct === null ? '—' : `${spend.creditPct}%`}
                  <span className="ml-1.5 text-sm font-normal text-slate-400">funded by trade-ins</span>
                </p>
                <p className="text-xs text-slate-400">
                  {spend.purchases === 0
                    ? 'No purchases logged this month.'
                    : `${spend.creditFunded} of ${spend.purchases} purchase${spend.purchases === 1 ? '' : 's'} used credit`}
                </p>
              </div>
            </div>
            {spend.total > 0 && (
              <>
                <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-sky-400" style={{ width: `${(spend.credit / spend.total) * 100}%` }} />
                  <div className="h-full bg-slate-500" style={{ width: `${(spend.cash / spend.total) * 100}%` }} />
                </div>
                <div className="tabular mt-1.5 flex justify-between text-xs text-slate-400">
                  <span>
                    <span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400" />
                    Credit {money(spend.credit, true)}
                  </span>
                  <span>
                    <span className="mr-1 inline-block h-2 w-2 rounded-full bg-slate-500" />
                    Cash {money(spend.cash, true)}
                  </span>
                </div>
              </>
            )}
            <p className="mt-3 text-xs text-slate-400">
              {report.creditEarned > 0
                ? `You added ${money(report.creditEarned, true)} in sell/trade-in credit this month.`
                : 'No new sell/trade-in credit logged this month.'}
            </p>
          </Card>
        </>
      )}

      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} report={report} />
    </div>
  );
}
