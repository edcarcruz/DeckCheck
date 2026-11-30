import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { Category, TriggerTag } from '../types/deckcheck';
import { CATEGORIES, CATEGORY_META, TRIGGERS, TRIGGER_META } from '../utils/constants';
import { money, parseMoney } from '../utils/format';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`sleeve rounded-2xl border border-slate-800 bg-slate-900 shadow-lg shadow-black/30 ${className}`}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between px-1">
      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{children}</h2>
      {action}
    </div>
  );
}

export function TriggerChip({ trigger }: { trigger: TriggerTag }) {
  const m = TRIGGER_META[trigger];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${m.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
}

/** Bottom sheet / drawer used for every modal flow. */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-rise relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-b-0 border-slate-800 bg-slate-900 pb-safe">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-5 py-4 backdrop-blur">
          <div className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-700" />
          <h3 className="text-base font-semibold">{title}</h3>
          <button
            onClick={onClose}
            className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        <div className="px-5 pb-6 pt-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
  group = false,
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
  /** Set for button groups: renders a labelled group instead of a <label>, which would name only the first button. */
  group?: boolean;
}) {
  if (group) {
    const id = `grp-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
    return (
      <div className="mb-4" role="group" aria-labelledby={id}>
        <span id={id} className="mb-1.5 block text-sm font-medium text-slate-300">
          {label}
        </span>
        {children}
        {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      </div>
    );
  }
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-sm font-medium text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-base text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';

export function MoneyInput({
  value,
  onChange,
  autoFocus,
  placeholder = '0.00',
}: {
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">$</span>
      <input
        inputMode="decimal"
        autoFocus={autoFocus}
        className={`${inputClass} tabular pl-7`}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
      />
    </div>
  );
}

export function CategoryPicker({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {CATEGORIES.map((c) => (
        <button
          type="button"
          key={c}
          onClick={() => onChange(c)}
          className={`min-h-12 rounded-xl border px-2 py-2 text-sm font-medium transition ${
            value === c
              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
          }`}
        >
          {CATEGORY_META[c].short}
        </button>
      ))}
    </div>
  );
}

export function TriggerPicker({
  value,
  onChange,
}: {
  value: TriggerTag | null;
  onChange: (t: TriggerTag) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {TRIGGERS.map((t) => {
        const m = TRIGGER_META[t];
        const active = value === t;
        return (
          <button
            type="button"
            key={t}
            onClick={() => onChange(t)}
            className={`min-h-14 rounded-xl border px-3 py-2 text-left transition ${
              active ? m.chip : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <span className={`h-2 w-2 rounded-full ${m.dot}`} />
              {m.label}
            </span>
            <span className="mt-0.5 block text-[11px] leading-tight opacity-80">{m.blurb}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  sub,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  sub?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-left disabled:opacity-40"
      role="switch"
      aria-checked={checked}
    >
      <span>
        <span className="block text-sm font-medium text-slate-200">{label}</span>
        {sub && <span className="block text-xs text-slate-500">{sub}</span>}
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? 'bg-emerald-500' : 'bg-slate-700'}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-6' : 'left-1'}`}
        />
      </span>
    </button>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  tone = 'emerald',
  type = 'button',
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'emerald' | 'amber' | 'rose' | 'slate';
  type?: 'button' | 'submit';
  className?: string;
}) {
  const tones = {
    emerald: 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400',
    amber: 'bg-amber-500 text-amber-950 hover:bg-amber-400',
    rose: 'bg-rose-500 text-rose-950 hover:bg-rose-400',
    slate: 'bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 disabled:active:scale-100 ${tones[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

/** Tap-to-edit dollar amount used for monthly and category limits. */
export function InlineMoneyEdit({
  value,
  onSave,
  className = '',
  label,
  unit = '$',
}: {
  value: number;
  onSave: (n: number) => void;
  className?: string;
  label: string;
  /** '$' shows currency; '%' shows a percentage. */
  unit?: '$' | '%';
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(String(value));
      requestAnimationFrame(() => ref.current?.select());
    }
  }, [editing, value]);

  const commit = () => {
    onSave(parseMoney(draft));
    setEditing(false);
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Edit ${label}`}
        className={`group inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-slate-800 ${className}`}
      >
        <span className="tabular">{unit === '%' ? `${value}%` : money(value)}</span>
        <Pencil size={13} className="text-slate-500 group-hover:text-slate-300" />
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      {unit === '$' && <span className="text-slate-500">$</span>}
      <input
        ref={ref}
        inputMode="decimal"
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9.]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setEditing(false);
        }}
        onBlur={commit}
        className="tabular w-20 rounded-lg border border-emerald-500 bg-slate-950 px-2 py-1 text-right text-sm focus:outline-none"
      />
      {unit === '%' && <span className="text-slate-500">%</span>}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={commit}
        className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-emerald-950"
        aria-label="Save"
      >
        <Check size={16} />
      </button>
    </span>
  );
}

export function EmptyState({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-800 px-6 py-10 text-center">
      <div className="mb-3 text-slate-600">{icon}</div>
      <p className="font-medium text-slate-300">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{body}</p>
    </div>
  );
}
