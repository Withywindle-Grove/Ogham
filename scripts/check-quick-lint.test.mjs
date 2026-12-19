// The quick check's lint has the full lint's heap (#1417 item 3, a follow-up of PR 972): `npm run lint` runs eslint with
// node's heap raised (32652fd5), and the quick check's lint of the changed files must too (through NODE_OPTIONS, which
// npx hands on to eslint's node), or a large change runs it out of memory there first. `lintEnv` is the env the quick
// check hands its eslint step (review of PR 1445, nit 4).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINT_HEAP, lintEnv } from './check-quick.mjs';

describe('the quick check’s lint (#1417 item 3)', () => {
  // Purpose: the quick check gives eslint the same heap flag as `npm run lint` in package.json.
  it('gives eslint the same heap as npm run lint', () => {
    const lint = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts.lint;
    const heap = /--max-old-space-size=\d+/.exec(lint)?.[0];
    expect(heap).toBeTruthy();
    expect(LINT_HEAP).toBe(heap);
  });

  // Purpose: the env handed to eslint carries the heap flag in NODE_OPTIONS, keeps what NODE_OPTIONS already held, and
  // keeps every other variable.
  it('adds the heap flag to NODE_OPTIONS and keeps the rest of the env', () => {
    expect(lintEnv({ PATH: '/bin' })).toEqual({ PATH: '/bin', NODE_OPTIONS: LINT_HEAP });
    expect(lintEnv({ PATH: '/bin', NODE_OPTIONS: '--trace-warnings' })).toEqual({ PATH: '/bin', NODE_OPTIONS: `--trace-warnings ${LINT_HEAP}` });
  });
});
