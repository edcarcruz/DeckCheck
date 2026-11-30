import type { DeckCheckState } from '../types/deckcheck';
import { parseState } from './schema';

/** Sync settings are per-device and deliberately kept out of JSON backups. */
const SYNC_KEY = 'deckcheck_v1_sync';

export interface SyncConfig {
  code: string;
  lastSyncedAt?: number;
}

export const loadSyncConfig = (): SyncConfig | null => {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    return typeof parsed.code === 'string' ? { code: parsed.code, lastSyncedAt: parsed.lastSyncedAt } : null;
  } catch {
    return null;
  }
};

export const saveSyncConfig = (config: SyncConfig | null): void => {
  try {
    if (config) localStorage.setItem(SYNC_KEY, JSON.stringify(config));
    else localStorage.removeItem(SYNC_KEY);
  } catch {
    /* storage unavailable */
  }
};

export class SyncError extends Error {
  constructor(
    message: string,
    readonly offline = false,
  ) {
    super(message);
  }
}

async function call(code: string, init?: RequestInit): Promise<DeckCheckState | null> {
  let res: Response;
  try {
    res = await fetch(`/api/sync/${encodeURIComponent(code)}`, {
      ...init,
      cache: 'no-store',
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new SyncError('Can’t reach the sync server. Changes will sync when you’re back online.', true);
  }
  let body: { state?: unknown; error?: string } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    throw new SyncError(`Sync server returned an unexpected response (HTTP ${res.status}).`);
  }
  if (!res.ok) throw new SyncError(body.error ?? `Sync failed (HTTP ${res.status}).`);
  return body.state ? parseState(body.state) : null;
}

/** Fetches the shared copy for a code, or null if nobody has synced to it yet. */
export const fetchRemote = (code: string) => call(code);

/** Sends this device's data; the server merges it and returns the combined result. */
export const pushAndMerge = async (code: string, state: DeckCheckState): Promise<DeckCheckState> => {
  const merged = await call(code, { method: 'POST', body: JSON.stringify(state) });
  if (!merged) throw new SyncError('Sync server did not return data.');
  return merged;
};
