// Playwright's `test`, with `test.fails` as another name for its `test.fail` (a test that must fail). On a fix- branch
// the failing test comes first, marked `.fails` (bq-6), and the guard (scripts/guard-tests.mjs) knows that mark by
// Vitest's name; this lets a layout check be written the same way, then the fix removes `.fails` alone.
// Its `page` also waits for the web fonts on every layout or gallery page it opens (`fontsAfterDrawing`), and then for
// the first page to have its list (`firstPageOpened`), so the layout specs take `test` from here, never from '@playwright/test'.
import { test as base, type Page, type Response } from '@playwright/test';

/** How long a page may stay empty after it opens before it is opened again (#217). A page draws in about 0.1 s, and
 * 1.5 s at the most, in a whole suite run; a page still empty at 15 s has stopped, not slowed. */
export const FIRST_DRAW_MS = 15_000;

/** What a page saw that can leave it empty: a script error, a request that failed or was refused (#217). */
const seen = new WeakMap<Page, string[]>();

function watch(page: Page): void {
  const lines: string[] = [];
  seen.set(page, lines);
  const note = (line: string) => {
    if (lines.length < 20) lines.push(line.slice(0, 300));
  };
  page.on('pageerror', (error) => note(`script error: ${error.message}`));
  page.on('requestfailed', (request) => note(`request failed: ${request.url()} ${request.failure()?.errorText ?? ''}`));
  page.on('response', (response) => {
    if (response.status() >= 400) note(`request refused: ${response.status()} ${response.url()}`);
  });
}

async function drawn(page: Page, timeout: number): Promise<boolean> {
  return page
    .locator('#root > *')
    .first()
    .waitFor({ state: 'attached', timeout })
    .then(() => true)
    .catch(() => false);
}

/**
 * Waits until the page has drawn, then until every web font it declares has loaded (retro of loop 2, finding 4).
 * `document.fonts.ready` alone, straight after `goto`, resolves at once: React has drawn nothing yet, so no font has
 * been asked for; the fonts start at the first layout, and until they come the fallback font wraps text differently
 * (the map card's title moved its row 38 px). Loading every declared face, not only the ones drawn so far, also covers
 * a face first used after a tap. For a page opened outside the `page` fixture (a context of its own), call it by hand.
 *
 * A page that never draws (its script failed to load, or stopped: once in a whole run before this wait, #210) is
 * opened again once, by `reopen`: the test is given the time it lost, and the report keeps a `page-reopened` note with
 * what the page saw. Still empty after that, it fails with that list (#217).
 */
export async function fontsAfterDrawing(
  page: Page,
  reopen: () => Promise<unknown> = () => page.reload(),
  firstDraw = FIRST_DRAW_MS,
): Promise<void> {
  if (!seen.has(page)) watch(page);
  if (!(await drawn(page, firstDraw))) {
    const before = (seen.get(page) ?? []).join('\n') || 'nothing: no script error and no failed request';
    const info = base.info();
    info.annotations.push({ type: 'page-reopened', description: `${page.url()} stayed empty for ${firstDraw} ms; it saw:\n${before}` });
    info.setTimeout(info.timeout + firstDraw);
    seen.get(page)?.splice(0);
    await reopen();
    if (!(await drawn(page, firstDraw))) {
      const after = (seen.get(page) ?? []).join('\n') || 'nothing: no script error and no failed request';
      throw new Error(`${page.url()} stayed empty, opened twice (${firstDraw} ms each). First it saw:\n${before}\nThen:\n${after}`);
    }
  }
  await page.evaluate(async () => {
    const loads: Promise<FontFace>[] = [];
    document.fonts.forEach((face) => loads.push(face.load()));
    await Promise.all(loads);
    await document.fonts.ready;
  });
}

/**
 * What Your campaigns shows before its list is there: the app's own code on its way, the account, then the list. No
 * other screen's "Opening…" counts, so the same fault on one of them still fails its test.
 */
const OPENING = ['.shell__main > .skeleton', '.shell__main > .book-faces > p[role="status"]', '.picker > p[role="status"]'].join(', ');

/**
 * Waits until Your campaigns has its list. "+ Start a new campaign" shows before the list does, and the list then pushes
 * it down: a tap in that instant is lost (seen in a recorded WebKit run). That is a fault of the app with a ticket of
 * its own, which #2866 names; when it is repaired, this wait can go. A list that does not come in `most` ms is no
 * failure here: the test goes on, and the report keeps a `list-not-there` note.
 */
export async function firstPageOpened(page: Page, most = 3_000): Promise<void> {
  const there = await page.locator(OPENING).first().waitFor({ state: 'detached', timeout: most }).then(() => true, () => false);
  if (!there) base.info().annotations.push({ type: 'list-not-there', description: `${page.url()} still said "Opening…" after ${most} ms` });
}

const own = base.extend({
  // `provide` is Playwright's `use` (renamed: the React hooks lint takes `use` for a hook).
  // Every page of the test's context is watched from its start, the fixture's `page` and any `context.newPage()`.
  context: async ({ context }, provide) => {
    context.on('page', watch);
    await provide(context);
  },
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      let response: Response | null = await goto(url, options);
      if (/\/(layout|gallery)\.html/.test(url)) {
        await fontsAfterDrawing(page, async () => {
          response = await goto(url, options);
        });
        if (/\/layout\.html/.test(url)) await firstPageOpened(page);
      }
      return response;
    };
    await provide(page);
  },
});

export const test = Object.assign(own, { fails: own.fail });
