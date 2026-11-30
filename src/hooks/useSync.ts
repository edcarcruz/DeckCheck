import { useCallback, useEffect, useRef, useState } from 'react';
import type { DeckCheckStore } from './useDeckCheckStore';
import { fingerprint, generateCode, isValidCode, normalizeCode, prepareForSync } from '../utils/sync';
import { SyncError, fetchRemote, loadSyncConfig, pushAndMerge, saveSyncConfig, type SyncConfig } from '../utils/syncClient';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

const DEBOUNCE_MS = 1500;
const POLL_MS = 60_000;

/**
 * Keeps this device in sync with others that share the same sync code.
 * Syncs on start, shortly after each change, when the app comes back to the
 * foreground or online, and every minute while open.
 */
export function useSync(store: DeckCheckStore) {
  const [config, setConfig] = useState<SyncConfig | null>(loadSyncConfig);
  const [status, setStatus] = useState<SyncStatus>(config ? 'idle' : 'off');
  const [error, setError] = useState<string | null>(null);

  const stateRef = useRef(store.state);
  stateRef.current = store.state;
  const configRef = useRef(config);
  configRef.current = config;
  const lastSyncedPrint = useRef<string | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const { applyRemote } = store;

  const updateConfig = useCallback((next: SyncConfig | null) => {
    saveSyncConfig(next);
    setConfig(next);
  }, []);

  const runSync = useCallback((): Promise<void> => {
    const cfg = configRef.current;
    if (!cfg) return Promise.resolve();
    if (inFlight.current) {
      again.current = true;
      return inFlight.current;
    }
    const task = (async () => {
      setStatus('syncing');
      try {
        const local = prepareForSync(stateRef.current);
        const merged = await pushAndMerge(cfg.code, local);
        if (configRef.current?.code !== cfg.code) return; // turned off / switched mid-flight
        // Merge rather than replace, so edits made during the request survive.
        applyRemote(merged);
        if (local !== stateRef.current) applyRemote(local);
        lastSyncedPrint.current = fingerprint(merged);
        updateConfig({ code: cfg.code, lastSyncedAt: Date.now() });
        setError(null);
        setStatus('idle');
      } catch (err) {
        const offline = err instanceof SyncError && err.offline;
        setStatus(offline ? 'offline' : 'error');
        setError(err instanceof Error ? err.message : 'Sync failed.');
      }
    })().finally(() => {
      inFlight.current = null;
      if (again.current) {
        again.current = false;
        void runSync();
      }
    });
    inFlight.current = task;
    return task;
  }, [applyRemote, updateConfig]);

  // Sync shortly after local changes (skips when nothing differs from the last synced copy).
  useEffect(() => {
    if (!config) return;
    if (lastSyncedPrint.current === fingerprint(store.state)) return;
    const id = window.setTimeout(() => void runSync(), lastSyncedPrint.current === null ? 0 : DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [store.state, config, runSync]);

  // Foreground / reconnect / periodic sync.
  useEffect(() => {
    if (!config) return;
    const onVisible = () => document.visibilityState === 'visible' && void runSync();
    const onOnline = () => void runSync();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void runSync();
    }, POLL_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.clearInterval(id);
    };
  }, [config, runSync]);

  /** Starts a new sync group with this device's data. Returns the new code. */
  const createSync = useCallback(async () => {
    const code = generateCode();
    lastSyncedPrint.current = null;
    configRef.current = { code };
    updateConfig({ code });
    await runSync();
    return code;
  }, [runSync, updateConfig]);

  /** Joins an existing sync group. This device's own data is merged in; demo items are left out. */
  const joinSync = useCallback(
    async (rawCode: string) => {
      const code = normalizeCode(rawCode);
      if (!isValidCode(code)) throw new SyncError('That code doesn’t look right — it should be 20 letters and numbers.');
      setStatus('syncing');
      let remote;
      try {
        remote = await fetchRemote(code);
      } catch (err) {
        setStatus(configRef.current ? 'idle' : 'off');
        throw err;
      }
      if (!remote) {
        setStatus(configRef.current ? 'idle' : 'off');
        throw new SyncError('No synced data found for that code. Check it on your other device.');
      }
      store.dropLocalSamples();
      applyRemote(remote);
      lastSyncedPrint.current = null;
      configRef.current = { code };
      updateConfig({ code });
      // Let React apply the merged state before pushing it back.
      await new Promise((r) => window.setTimeout(r, 0));
      await runSync();
    },
    [applyRemote, runSync, store, updateConfig],
  );

  /** Stops syncing on this device. Data stays here and on the other devices. */
  const leaveSync = useCallback(() => {
    configRef.current = null;
    lastSyncedPrint.current = null;
    updateConfig(null);
    setStatus('off');
    setError(null);
  }, [updateConfig]);

  return {
    enabled: !!config,
    code: config?.code ?? null,
    lastSyncedAt: config?.lastSyncedAt ?? null,
    status,
    error,
    syncNow: runSync,
    createSync,
    joinSync,
    leaveSync,
  };
}

export type SyncController = ReturnType<typeof useSync>;
