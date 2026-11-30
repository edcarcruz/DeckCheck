import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, OctagonAlert, RotateCcw } from 'lucide-react';
import { COUNTER_CHECK_QUESTIONS } from '../utils/constants';
import { PrimaryButton } from './ui';

/**
 * "LGS Counter Check": a 3-question interactive pause before an impulse buy.
 * Renders inside a Sheet; the parent decides what "proceed" and "vault" mean.
 */
export function CounterCheck({
  onProceed,
  onVault,
  proceedLabel = 'Log it anyway',
  vaultLabel = 'Send to Cooldown Vault',
}: {
  onProceed?: () => void;
  onVault?: () => void;
  proceedLabel?: string;
  vaultLabel?: string;
}) {
  const [answers, setAnswers] = useState<boolean[]>([]);
  const step = answers.length;
  const done = step >= COUNTER_CHECK_QUESTIONS.length;
  const flags = answers.filter((a, i) => a === COUNTER_CHECK_QUESTIONS[i].flagIf);

  if (!done) {
    const q = COUNTER_CHECK_QUESTIONS[step];
    return (
      <div>
        <div className="mb-4 flex gap-1.5">
          {COUNTER_CHECK_QUESTIONS.map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full transition ${i < step ? 'bg-emerald-500' : i === step ? 'bg-slate-500' : 'bg-slate-800'}`}
            />
          ))}
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Question {step + 1} of {COUNTER_CHECK_QUESTIONS.length}
        </p>
        <p key={step} className="animate-pop mt-2 text-xl font-semibold leading-snug text-slate-100">
          {q.q}
        </p>
        <p className="mt-2 text-sm text-slate-400">{q.hint}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <PrimaryButton tone="slate" onClick={() => setAnswers([...answers, true])} className="min-h-14 text-base">
            Yes
          </PrimaryButton>
          <PrimaryButton tone="slate" onClick={() => setAnswers([...answers, false])} className="min-h-14 text-base">
            No
          </PrimaryButton>
        </div>
        {step > 0 && (
          <button
            type="button"
            onClick={() => setAnswers(answers.slice(0, -1))}
            className="mt-4 w-full py-2 text-sm text-slate-400 hover:text-slate-300"
          >
            Back
          </button>
        )}
      </div>
    );
  }

  const verdict =
    flags.length === 0
      ? {
          icon: <CheckCircle2 size={28} />,
          tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
          title: 'Clear-headed buy',
          body: 'No red flags. If it fits the budget, this looks like a deliberate choice.',
        }
      : flags.length === 1
        ? {
            icon: <AlertTriangle size={28} />,
            tone: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
            title: 'One yellow flag',
            body: 'Something’s nudging you. A cooldown costs nothing and keeps the option open.',
          }
        : {
            icon: <OctagonAlert size={28} />,
            tone: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
            title: 'Strong signal to wait',
            body: 'This reads like an emotional buy. Vault it and let future-you decide.',
          };

  return (
    <div className="animate-pop">
      <div className={`rounded-2xl border p-4 ${verdict.tone}`}>
        <div className="flex items-center gap-3">
          {verdict.icon}
          <div>
            <p className="font-semibold">{verdict.title}</p>
            <p className="text-sm opacity-90">{verdict.body}</p>
          </div>
        </div>
      </div>
      <ul className="mt-4 space-y-2">
        {COUNTER_CHECK_QUESTIONS.map((q, i) => {
          const flagged = answers[i] === q.flagIf;
          return (
            <li key={q.q} className="flex items-start gap-2 text-sm">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${flagged ? 'bg-rose-400' : 'bg-emerald-400'}`} />
              <span className="text-slate-300">
                {q.q} <span className="font-semibold text-slate-100">{answers[i] ? 'Yes' : 'No'}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-6 space-y-2">
        {onVault && (
          <PrimaryButton tone={flags.length ? 'emerald' : 'slate'} onClick={onVault}>
            <Lock size={16} /> {vaultLabel}
          </PrimaryButton>
        )}
        {onProceed && (
          <PrimaryButton tone={flags.length ? 'slate' : 'emerald'} onClick={onProceed}>
            {proceedLabel}
          </PrimaryButton>
        )}
        <button
          type="button"
          onClick={() => setAnswers([])}
          className="flex w-full items-center justify-center gap-1.5 py-2 text-sm text-slate-400 hover:text-slate-300"
        >
          <RotateCcw size={14} /> Retake check
        </button>
      </div>
    </div>
  );
}
