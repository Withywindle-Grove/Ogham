// Playwright spells an expected failure `test.fail(title, body)`; the fix-branch guard reads `.fails` (bq-6). So a layout
// check written before its fix goes through `it`: `it.fails` is Playwright's expected failure, and `it` alone a plain
// test. The same wrapper stashCoin.spec.ts, stashTake.spec.ts and tap-through.spec.ts each keep for themselves, shared
// so a spec already on a fix branch can take it with an import line alone. Its `test` is the shared one (../fails.ts),
// so a page it opens waits for the web fonts like every other layout page.
import type { Page } from '@playwright/test';
import { test } from '../fails.ts';

type Body = (args: { page: Page }) => Promise<void>;

export const it = Object.assign((title: string, body: Body) => test(title, body), {
  fails: (title: string, body: Body) => test.fail(title, body),
});
