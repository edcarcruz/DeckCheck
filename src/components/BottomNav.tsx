import { BarChart3, Lock, Settings, Wallet } from 'lucide-react';
import type { TabId } from '../types/deckcheck';

const TABS: { id: TabId; label: string; Icon: typeof Lock }[] = [
  { id: 'vault', label: 'Vault', Icon: Lock },
  { id: 'budget', label: 'Budget', Icon: Wallet },
  { id: 'insights', label: 'Insights', Icon: BarChart3 },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export function BottomNav({
  tab,
  onChange,
  vaultBadge,
}: {
  tab: TabId;
  onChange: (t: TabId) => void;
  vaultBadge: number;
}) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/90 backdrop-blur-lg pb-safe">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <li key={id}>
              <button
                onClick={() => onChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  active ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {active && <span className="absolute top-0 h-0.5 w-10 rounded-full bg-emerald-400" />}
                <span className="relative">
                  <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                  {id === 'vault' && vaultBadge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-emerald-950">
                      {vaultBadge}
                    </span>
                  )}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
