/**
 * DeckCheck Cloudflare Worker.
 * Static files (the PWA) are served straight from `dist/` by Workers Static Assets.
 * This script only handles `/api/*`: device sync, backed by one Durable Object per sync code.
 */
import { DurableObject } from 'cloudflare:workers';
import type { DeckCheckState } from '../src/types/deckcheck';
import { parseState } from '../src/utils/schema';
import { isValidCode, mergeStates, normalizeCode } from '../src/utils/sync';

interface Env {
  SYNC: DurableObjectNamespace<SyncSpace>;
  ASSETS: Fetcher;
}

const MAX_BODY_BYTES = 1_000_000;

/** Holds the shared state for a single sync code. Requests are processed one at a time. */
export class SyncSpace extends DurableObject<Env> {
  async read(): Promise<DeckCheckState | null> {
    return (await this.ctx.storage.get<DeckCheckState>('state')) ?? null;
  }

  async merge(incoming: DeckCheckState): Promise<DeckCheckState> {
    const current = await this.read();
    const merged = mergeStates(current ?? incoming, incoming);
    await this.ctx.storage.put('state', merged);
    await this.ctx.storage.put('updatedAt', Date.now());
    return merged;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/api\/sync\/([^/]+)\/?$/);
    if (!match) {
      if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
      return env.ASSETS.fetch(request);
    }

    const code = normalizeCode(decodeURIComponent(match[1]));
    if (!isValidCode(code)) return json({ error: 'Invalid sync code' }, 400);
    const space = env.SYNC.get(env.SYNC.idFromName(code));

    if (request.method === 'GET') {
      return json({ state: await space.read() });
    }

    if (request.method === 'POST') {
      const declared = Number(request.headers.get('content-length') ?? 0);
      if (declared > MAX_BODY_BYTES) return json({ error: 'Data too large' }, 413);
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return json({ error: 'Data too large' }, 413);
      let incoming: DeckCheckState;
      try {
        incoming = parseState(JSON.parse(text));
      } catch (err) {
        return json({ error: err instanceof Error ? err.message : 'Invalid data' }, 400);
      }
      return json({ state: await space.merge(incoming) });
    }

    return json({ error: 'Method not allowed' }, 405);
  },
} satisfies ExportedHandler<Env>;
