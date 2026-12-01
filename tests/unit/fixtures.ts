import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Real TCGdex API responses captured for offline tests. */
const here = dirname(fileURLToPath(import.meta.url));
export const fixture = <T = unknown>(name: string): T =>
  JSON.parse(readFileSync(join(here, '../fixtures/tcgdex', `${name}.json`), 'utf8')) as T;
