import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  Lock,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';

type FinishAction = 'keep' | 'clear';

interface Step {
  id: string;
  icon: ReactNode;
  title: string;
  lead: string;
  body: ReactNode;
}

const Bullet = ({ children }: { children: ReactNode }) => (
  <li className="flex gap-2.5 text-sm leading-relaxed text-slate-300">
    <Check size={16} className="mt-0.5 shrink-0 text-emerald-400" />
    <span>{children}</span>
  </li>
);

const Mock = ({ children }: { children: ReactNode }) => (
  <div className="my-4 rounded-2xl border border-slate-800 bg-slate-950 p-3.5" aria-hidden="true">
    {children}
  </div>
);

const STEPS: Step[] = [
  {
    id: 'welcome',
    icon: <ShieldCheck size={30} />,
    title: 'Welcome to DeckCheck',
    lead: 'Play more. Regret less.',
    body: (
      <>
        <p className="text-sm leading-relaxed text-slate-300">
          A budget tracker for trading card game players with one twist: it helps you{' '}
          <strong className="text-slate-100">pause before you buy</strong>.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Most hobby overspending happens in the moment: spoiler season, a stream pull, or a rough night of losses.
          DeckCheck gives you three tools to stay in control, without taking the fun out of the hobby.
        </p>
        <ul className="mt-4 space-y-2.5">
          <Bullet>
            <strong className="text-slate-100">Cooldown Vault:</strong> park wants for 48 hours first
          </Bullet>
          <Bullet>
            <strong className="text-slate-100">Budget buckets:</strong> know what you can spend on singles, sealed and events
          </Bullet>
          <Bullet>
            <strong className="text-slate-100">Mindset insights:</strong> see what actually drives your spending
          </Bullet>
        </ul>
      </>
    ),
  },
  {
    id: 'vault',
    icon: <Lock size={30} />,
    title: 'The 48-hour Cooldown Vault',
    lead: 'Want it? Vault it first.',
    body: (
      <>
        <Mock>
          <div className="flex items-baseline justify-between text-xs font-medium uppercase tracking-wide text-amber-300">
            <span>Cooling down</span>
            <span className="tabular font-mono text-xl font-bold">33:36:59</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full w-2/5 rounded-full bg-amber-500" />
          </div>
        </Mock>
        <ul className="space-y-2.5">
          <Bullet>
            Tap <strong className="text-slate-100">+ Tempted? Vault it</strong>, pick what’s driving the urge (Planned, Good
            Deal, Hype/FOMO or Tilt) and write why you want it.
          </Bullet>
          <Bullet>A live timer locks the buy button: 48 hours, or 72 for anything over $50.</Bullet>
          <Bullet>
            When it unlocks, choose <strong className="text-slate-100">Resisted</strong> (the money counts toward your “FOMO
            Resisted” total) or a <strong className="text-slate-100">Mindful Purchase</strong>.
          </Bullet>
        </ul>
        <p className="mt-3 text-xs text-slate-400">
          Trying the demo card? Use “Demo: Fast-Forward +48h” on it to skip the wait.
        </p>
      </>
    ),
  },
  {
    id: 'prices',
    icon: <Search size={30} />,
    title: 'Check the real price',
    lead: 'Live card prices and hype alerts.',
    body: (
      <>
        <Mock>
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-amber-300">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span className="text-xs font-semibold">Hype Spike Alert (+50% vs 30d avg)</span>
          </div>
          <span className="tabular mt-2 inline-flex rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
            ↓ $8.50 since vaulted
          </span>
        </Mock>
        <ul className="space-y-2.5">
          <Bullet>
            Search for a card with keywords: a name plus its <strong className="text-slate-100">set, rarity or type</strong>,
            in any order. The price, set and art fill in for you.
          </Bullet>
          <Bullet>A warning appears when a card is far above its 30-day average, which is a classic hype spike.</Bullet>
          <Bullet>While a card cools down, you’ll see whether its price dropped, proof that waiting pays off.</Bullet>
        </ul>
        <p className="mt-3 text-xs text-slate-400">
          Live price lookup doesn’t cover every game, and sealed products are priced by you. Any item can be typed in
          manually, for any game.
        </p>
      </>
    ),
  },
  {
    id: 'budget',
    icon: <Wallet size={30} />,
    title: 'Budget with buckets',
    lead: 'Your monthly limit, split how you like.',
    body: (
      <>
        <Mock>
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full w-[60%] bg-emerald-500" />
            <div className="h-full w-[18%] bg-amber-500" />
            <div className="h-full w-[10%] bg-rose-500" />
          </div>
          <div className="tabular mt-1.5 flex justify-between text-xs text-slate-400">
            <span>Under 75%</span>
            <span>75–89%</span>
            <span>90%+</span>
          </div>
        </Mock>
        <ul className="space-y-2.5">
          <Bullet>
            Set a monthly limit, then split it into <strong className="text-slate-100">Singles</strong>,{' '}
            <strong className="text-slate-100">Sealed</strong> and <strong className="text-slate-100">Events</strong>, in
            dollars or percentages (Budget tab → Edit).
          </Bullet>
          <Bullet>The bar shifts from green to amber to red as you spend, so you can see trouble coming.</Bullet>
          <Bullet>
            Sold or traded cards? Log it as <strong className="text-slate-100">Trade-In / Sell Credit</strong> and use it
            to fund your next want.
          </Bullet>
        </ul>
      </>
    ),
  },
  {
    id: 'mindset',
    icon: <BarChart3 size={30} />,
    title: 'Understand your habits',
    lead: 'Insights, a counter check and monthly Wrapped.',
    body: (
      <ul className="space-y-3">
        <li className="rounded-xl border border-slate-800 bg-slate-950 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <ClipboardCheck size={16} className="text-emerald-400" /> LGS Counter Check
          </p>
          <p className="mt-1 text-sm text-slate-300">
            Three honest questions to answer before an impulse buy at the store: are you tilted, would you still want it if
            nobody saw, and does it fit your deck?
          </p>
        </li>
        <li className="rounded-xl border border-slate-800 bg-slate-950 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <BarChart3 size={16} className="text-emerald-400" /> Insights
          </p>
          <p className="mt-1 text-sm text-slate-300">
            See planned versus emotional spending, and which triggers you beat most often.
          </p>
        </li>
        <li className="rounded-xl border border-slate-800 bg-slate-950 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <ShieldCheck size={16} className="text-emerald-400" /> Monthly report
          </p>
          <p className="mt-1 text-sm text-slate-300">
            A “Wrapped” summary of the money you kept, with a share image that leaves your private notes out.
          </p>
        </li>
      </ul>
    ),
  },
  {
    id: 'private',
    icon: <Smartphone size={30} />,
    title: 'Yours, private and offline',
    lead: 'No account. Works at the counter with no signal.',
    body: (
      <>
        <ul className="space-y-2.5">
          <Bullet>
            Everything is stored <strong className="text-slate-100">on your device</strong>. There’s no account to make and
            nothing is sold or tracked.
          </Bullet>
          <Bullet>
            <strong className="text-slate-100">Install it</strong> for offline use. On iPhone/iPad: Share → Add to Home
            Screen. On Android: browser menu → Install app.
          </Bullet>
          <Bullet>
            <span className="inline-flex items-center gap-1 text-slate-100">
              <Cloud size={14} /> Sync
            </span>{' '}
            your phone and tablet with a private code, in Settings. Type it in or just scan the QR code with the in-app
            camera. Back up to a file there too.
          </Bullet>
          <Bullet>You can replay this tour any time from Settings.</Bullet>
        </ul>
      </>
    ),
  },
];

/**
 * First-run welcome + guide. Skippable at any step; closes with Escape. Swipe or use the arrow keys to move.
 */
export function Welcome({ onFinish }: { onFinish: (action: FinishAction) => void }) {
  const [i, setI] = useState(0);
  const last = i === STEPS.length - 1;
  const step = STEPS[i];
  const nextRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const go = (n: number) => setI(Math.min(STEPS.length - 1, Math.max(0, n)));

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
    nextRef.current?.focus({ preventScroll: true });
  }, [i]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFinish('keep');
      if (e.key === 'ArrowRight') setI((n) => Math.min(STEPS.length - 1, n + 1));
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onFinish]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div
        className="foil-frame flex h-[100dvh] w-full max-w-md flex-col sm:h-[min(92dvh,760px)] sm:rounded-[26px] sm:p-[1.5px]"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 60) go(i + (dx < 0 ? 1 : -1));
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col bg-slate-900 sm:rounded-[24.5px]">
          <div className="flex items-center justify-between px-5 pb-1 pt-[max(1rem,env(safe-area-inset-top))]">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400" aria-live="polite">
              Step {i + 1} of {STEPS.length}
            </p>
            <button
              onClick={() => onFinish('keep')}
              className="flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Skip <X size={15} />
            </button>
          </div>

          <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-2">
            <div key={step.id} className="animate-pop">
              <span className="foil-frame inline-flex rounded-2xl p-[1.5px]">
                <span className="flex h-16 w-16 items-center justify-center rounded-[14.5px] bg-slate-950 text-emerald-300">
                  {step.icon}
                </span>
              </span>
              <h2 id="welcome-title" className="mt-4 text-2xl font-extrabold tracking-tight text-slate-50">
                {step.title}
              </h2>
              <p className="foil-text mt-0.5 text-base font-semibold">{step.lead}</p>
              <div className="mt-4">{step.body}</div>
            </div>
          </div>

          <div className="border-t border-slate-800 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mb-3 flex justify-center gap-1.5" role="tablist" aria-label="Tour progress">
              {STEPS.map((s, n) => (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={n === i}
                  aria-label={`Go to step ${n + 1}: ${s.title}`}
                  onClick={() => go(n)}
                  className="flex h-6 items-center px-0.5"
                >
                  <span className={`h-1.5 rounded-full transition-all ${n === i ? 'foil-bar w-6' : 'w-1.5 bg-slate-700'}`} />
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              {i > 0 && (
                <button
                  onClick={() => go(i - 1)}
                  className="flex min-h-12 items-center justify-center gap-1 rounded-xl border border-slate-700 px-4 text-sm font-medium text-slate-200 hover:bg-slate-800"
                  aria-label="Previous step"
                >
                  <ChevronLeft size={18} /> Back
                </button>
              )}
              <button
                ref={nextRef}
                onClick={() => (last ? onFinish('keep') : go(i + 1))}
                className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 active:scale-[0.98]"
              >
                {last ? (
                  'Let’s go'
                ) : (
                  <>
                    Next <ChevronRight size={18} />
                  </>
                )}
              </button>
            </div>
            {last && (
              <button
                onClick={() => onFinish('clear')}
                className="mt-2 min-h-10 w-full rounded-lg text-sm text-slate-300 hover:bg-slate-800"
              >
                Clear the demo data and start fresh
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
