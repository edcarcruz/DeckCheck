import { useState } from 'react';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { AddExpenseSheet } from './AddExpenseSheet';
import { AddVaultSheet, type VaultPrefill } from './AddVaultSheet';
import { CounterCheck } from './CounterCheck';
import { Sheet } from './ui';

/** Standalone "LGS Counter Check" drawer, opened before an in-store impulse buy. */
export function CounterCheckSheet({
  open,
  onClose,
  store,
}: {
  open: boolean;
  onClose: () => void;
  store: DeckCheckStore;
}) {
  const [next, setNext] = useState<'none' | 'vault' | 'log'>('none');
  const [prefill, setPrefill] = useState<VaultPrefill | undefined>(undefined);

  return (
    <>
      <Sheet open={open} onClose={onClose} title="LGS Counter Check">
        <p className="mb-4 text-sm text-slate-400">
          Standing at the counter with something in hand? Pause for three honest answers.
        </p>
        <CounterCheck
          onVault={() => {
            onClose();
            setPrefill(undefined);
            setNext('vault');
          }}
          onProceed={() => {
            onClose();
            setNext('log');
          }}
          proceedLabel="I’m clear — log the purchase"
        />
      </Sheet>
      <AddVaultSheet
        open={next === 'vault'}
        prefill={prefill}
        onClose={() => setNext('none')}
        onSubmit={store.addVaultItem}
      />
      <AddExpenseSheet
        open={next === 'log'}
        onClose={() => setNext('none')}
        store={store}
        skipCheck
        onVaultInstead={(p) => {
          setPrefill(p);
          setNext('vault');
        }}
      />
    </>
  );
}
