// The review of guided creation and the foot that every step shares (#2401; page 106, frames 106-5 and 106-S4, approved
// 2026-12-28; the foot follows "The standard look", docs/06), in a real browser on the creation world
// (?as=new&creation=full). What it checks, in plain words:
//   * the review's tiles stand in two columns on a tablet, the left one first, and in one on a phone; the figures in
//     Derived values have no box; the spells of one source stand in one line;
//   * the foot of a step, of Freeform and of the review: one height, one width, 8 px apart, the main button last; on a
//     phone the pair is the whole row; the words stay on one line, with Larger text too;
//   * the main button keeps its width while it says "Sending…", and Back does not move;
//   * the pop-up of a refused tap has the page's typeface and stays inside the tiles' edges;
//   * no list of creation has a line under its last row;
//   * the states that page 106 does not draw: To finish, a tile with a warning, an approval, a send that failed, a step
//     opened from the review (untouched and changed), long names and Larger text.
// It saves a picture of every step in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 375, height: 812, scheme: 'light' },
  { width: 375, height: 812, scheme: 'dark' },
] as const;

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string | RegExp) => page.getByRole('checkbox', { name: typeof name === 'string' ? `Pick ${name}` : name, exact: true }).click();
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const box = async (at: Locator) => (await at.boundingBox())!;
const footButtons = (page: Page) => page.locator('.creation-step__actions > button');

interface Walk {
  kept?: Record<string, string>;
  query?: string;
  name?: string;
  /** Patron, spells and backgrounds put off with Decide later. */
  later?: boolean;
  /** Runs on each step as it is left, filled in. */
  at?: (step: string) => Promise<void>;
}

async function open(page: Page, { kept = {}, query = '' }: Walk = {}) {
  await page.addInitScript((all) => Object.entries(all).forEach(([key, value]) => localStorage.setItem(`grimoire.${key}`, value)), kept);
  await page.goto(`/layout.html?as=new&creation=full${query}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
}

/** Guided creation from its first step to the review: a stone kin Reed Witch. */
async function toReview(page: Page, walk: Walk = {}) {
  const { name = 'Tam', later = false, query = '', at } = walk;
  await open(page, walk);
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.evaluate(() => document.fonts.ready);
  const leave = async (step: string, put: 'Next' | 'Decide later' = 'Next') => {
    await at?.(step);
    await tap(page, put);
  };
  await pick(page, 'Kindred, then calling');
  await leave('01-method');
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await leave('02-scores');
  await expect(h1(page)).toHaveText('Kindred');
  await at?.('03-kindred');
  await pick(page, 'Stone kin');
  await expect(h1(page)).toHaveText('Class');
  await at?.('04-class');
  await pick(page, 'Reed Witch');
  await expect(h1(page)).toHaveText('Patron');
  if (!later) await pick(page, 'The Drowned Lamp');
  await leave('05-patron', later ? 'Decide later' : 'Next');
  await expect(h1(page)).toHaveText('Adjust scores');
  await leave('06-adjust-scores');
  await expect(h1(page)).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await pick(page, 'Reed');
  await leave('07-who-they-are');
  await expect(h1(page)).toHaveText('First spells');
  if (!later) {
    await pick(page, 'Reed whisper');
    await pick(page, 'Mire grip');
    // On its number: on a phone the middle of a short row is the ⓘ after its name (#2404).
    await page.getByRole('radio', { name: /Damp wick/ }).click({ position: { x: 20, y: 20 } });
    await pick(page, 'Frog chorus');
    await pick(page, 'Dry boots');
  }
  await leave('08-first-spells', later ? 'Decide later' : 'Next');
  await expect(h1(page)).toHaveText('Gear');
  // A kit that is not the class's own stays in its fold.
  if (query.includes('approval')) await page.getByText(/needs? the GM's approval/).first().click();
  await pick(page, /^Pick Witch's kit/);
  await leave('09-gear');
  await expect(h1(page)).toHaveText('Languages');
  await pick(page, 'Reedspeak');
  await leave('10-languages');
  await expect(h1(page)).toHaveText('Weapon skills');
  await pick(page, 'Eel knife');
  await leave('11-weapon-skills');
  await expect(h1(page)).toHaveText('Stone kin backgrounds');
  if (!later) await pick(page, '1–2: Causeway mason');
  await leave('12-backgrounds', later ? 'Decide later' : 'Next');
  await expect(h1(page)).toHaveText('Details');
  await leave('13-details');
  await expect(h1(page)).toHaveText(name);
  await expect(page.locator('.creation-review')).toBeVisible();
}

/** The picture (a toast gone first: it waits while the pointer is on it), then the layout checks. */
async function checked(page: Page, name: string, fullPage = true) {
  await page.mouse.move(1, 1);
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });
  expect(await wrapProblems(page), name).toEqual([]);
  expect(await layoutProblems(page), name).toEqual([]);
  expect(await accessibilityProblems(page), name).toEqual([]);
}

/** Each foot button: its box, and on how many lines its words stand. */
const footNow = (page: Page) =>
  footButtons(page).evaluateAll((buttons) =>
    buttons.map((b) => {
      const r = b.getBoundingClientRect();
      const words = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      const tops = new Set<number>();
      while (words.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(words.currentNode);
        for (const line of range.getClientRects()) if (line.width > 0) tops.add(Math.round(line.top));
      }
      return { words: b.textContent!.trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, lines: tops.size, size: parseFloat(getComputedStyle(b).fontSize) };
    }),
  );

/** The pair: one height and one width, 8 px apart, on one line; at the right end, or on a phone the whole row. */
async function pairStands(page: Page, words: [string, string], at: string) {
  const foot = await footNow(page);
  expect(foot.map((b) => b.words), at).toEqual(words);
  const [back, main] = foot as [(typeof foot)[number], (typeof foot)[number]];
  const row = await box(page.locator('.creation-step__foot'));
  expect(main.height, `56 px (${at})`).toBeGreaterThanOrEqual(56);
  expect(back.height, `one height (${at})`).toBeCloseTo(main.height, 0);
  expect(Math.abs(back.width - main.width), `one width (${at})`).toBeLessThanOrEqual(1);
  expect(main.left - back.right, `8 px apart (${at})`).toBeCloseTo(8, 0);
  expect(back.top, `side by side (${at})`).toBeCloseTo(main.top, 0);
  expect(main.right, `at the row's end (${at})`).toBeCloseTo(row.x + row.width, 0);
  if (page.viewportSize()!.width < 700) expect(back.left, `the whole row (${at})`).toBeCloseTo(row.x, 0);
  for (const b of foot) expect(b.lines, `${b.words} on one line (${at})`).toBe(1);
}

/**
 * The quiet pair, Decide later and Help me choose (#2492): at the left of the page's pair on a tablet, over it on a phone,
 * where it is the whole row; one height, one width, 8 px apart, each on one line. Answers with the words it has.
 */
async function asideStands(page: Page, at: string): Promise<string> {
  const buttons = await page.locator('.dialog__actions--aside > button').evaluateAll((all) =>
    all.map((b) => {
      const r = b.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents([...b.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!);
      return { words: b.textContent!.trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, lines: range.getClientRects().length, size: getComputedStyle(b).fontSize };
    }),
  );
  if (buttons.length === 0) return '';
  const row = await box(page.locator('.creation-step__foot'));
  const [first] = await footNow(page);
  const [one, two] = buttons as [(typeof buttons)[number], (typeof buttons)[number] | undefined];
  expect(one.left, `at the left (${at})`).toBeCloseTo(row.x, 0);
  for (const b of buttons) expect([b.height, b.lines, b.size], `${b.words}: 56 px, one line, 16 px (${at})`).toEqual([56, 1, '16px']);
  if (two) {
    expect(two.width, `one width (${at})`).toBeCloseTo(one.width, 0);
    expect(two.left - one.right, `8 px apart (${at})`).toBeCloseTo(8, 0);
  }
  if (page.viewportSize()!.width >= 700) expect(one.top, `on the pair's line (${at})`).toBeCloseTo(first!.top, 0);
  else {
    expect((two ?? one).right, `the whole row (${at})`).toBeCloseTo(row.x + row.width, 0);
    expect(first!.top - one.bottom, `8 px over the pair (${at})`).toBeCloseTo(8, 0);
  }
  return buttons.map((b) => b.words).join(', ');
}

/** The lists of the page whose last row has a line under it. The lines to write on of Freeform are fields, not rows. */
const linesUnderLast = (page: Page) =>
  page.locator('.creation-step__content').evaluate((content) =>
    [...content.querySelectorAll('*')].flatMap((el) => {
      const style = getComputedStyle(el);
      if (parseFloat(style.borderBottomWidth) === 0 || parseFloat(style.borderTopWidth) > 0 || el.closest('.freeform-line')) return [];
      if (el.getClientRects().length === 0 || /^(th|thead)$/i.test(el.tagName)) return [];
      const row = /^td$/i.test(el.tagName) ? el.parentElement! : el;
      // The line under a list's head stands over its first row.
      if (el.closest('.book-tap-head')) return [];
      return row.nextElementSibling === null ? [`${el.tagName.toLowerCase()}.${el.className}`] : [];
    }),
  );

for (const { width, height, scheme } of VIEWS) {
  const at = `${width}-${scheme}`;
  const wide = width >= 700;
  test.describe(`creation at ${at}`, () => {
    test.use({ viewport: { width, height } });

    // Purpose: every step of the walk has the shared foot as the standard look has it, and no line under a last row.
    test('every step, then the review as 106-5 and 106-S4', async ({ page }) => {
      test.slow();
      const seen: string[] = [];
      const asides: string[] = [];
      await toReview(page, {
        kept: { theme: scheme },
        at: async (step) => {
          seen.push(step);
          await pairStands(page, [step === '01-method' ? 'Save and leave' : 'Back', 'Next'], step);
          asides.push(await asideStands(page, step));
          expect(await linesUnderLast(page), step).toEqual([]);
          await checked(page, `106-step-${step}-${at}`);
        },
      });
      expect(seen).toHaveLength(13);
      // The walk met the quiet pair in both its forms: the two together, and Help me choose alone.
      expect(asides).toEqual(expect.arrayContaining(['Decide later, Help me choose', 'Help me choose']));

      const tiles = await Promise.all((await allOf(page.locator('.creation-review__column > section'), { atLeast: 10 })).map(box));
      // No step number and no line (#2402): the cards start 16 px under the bar.
      const bar = await box(page.locator('.creation-step__bar'));
      expect(tiles[0]!.y - bar.y - bar.height, '16 px under the bar').toBeCloseTo(16, 0);
      const lefts = [...new Set(tiles.map((t) => Math.round(t.x)))];
      expect(lefts, 'the columns').toHaveLength(wide ? 2 : 1);
      for (const [i, tile] of tiles.entries()) if (i > 0 && Math.round(tile.x) === Math.round(tiles[i - 1]!.x)) expect(tile.y - tiles[i - 1]!.y - tiles[i - 1]!.height, '12 px apart').toBeCloseTo(12, 0);
      const titles = await page.locator('.creation-review .section-heading').allTextContents();
      expect(titles).toEqual(['Kindred, class and patron', 'Scores', 'Who they are', 'First spells', 'Gear', 'Languages', 'Weapon skills', 'Stone kin backgrounds', 'Details']);
      const spells = page.getByRole('region', { name: 'First spells' });
      await expect(spells.locator('.creation-review__line')).toHaveText(['Glimmer, Reed whisper, Mire grip, Damp wick, Frog chorus, Dry boots']);
      await expect(spells.getByText('From your class')).toHaveCount(1);
      expect(await linesUnderLast(page)).toEqual([]);

      // The foot's three: one height, one width, 8 px apart; on a phone two halves, then Send in the row under them.
      const [over, leave, send] = await footNow(page);
      expect([over!.words, leave!.words, send!.words]).toEqual(['Start over', 'Save and leave', 'Send to the GM']);
      for (const b of [over!, leave!, send!]) {
        expect(b.height, b.words).toBeCloseTo(56, 0);
        expect(b.lines, b.words).toBe(1);
      }
      expect(Math.abs(over!.width - leave!.width)).toBeLessThanOrEqual(1);
      expect(leave!.left - over!.right).toBeCloseTo(8, 0);
      if (wide) {
        expect(Math.abs(send!.width - leave!.width)).toBeLessThanOrEqual(1);
        expect(send!.left - leave!.right).toBeCloseTo(8, 0);
      } else {
        expect(send!.top - leave!.bottom).toBeCloseTo(8, 0);
        expect(send!.left).toBeCloseTo(over!.left, 0);
        expect(send!.right).toBeCloseTo(leave!.right, 0);
      }
      await checked(page, `106-5-review-${at}`);

      await page.getByRole('region', { name: 'Derived values' }).locator('summary').click();
      for (const figure of await allOf(page.locator('.creation-review__tiles .stat-tile'), { atLeast: 8 })) {
        await expect(figure).toHaveCSS('border-top-width', '0px');
        await expect(figure).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      }
      await checked(page, `106-S4-derived-${at}`);

      // A step opened from the review: one plain way back while nothing has changed; then Back, and Done as the main one.
      await tap(page, 'Change Languages');
      await expect(page.getByText('From the review', { exact: true })).toBeVisible();
      const alone = footButtons(page);
      await expect(alone).toHaveText(['Back to review']);
      await expect(alone).toHaveClass(/button-secondary/);
      await checked(page, `106-nd-from-review-untouched-${at}`);
      await pick(page, 'Reedspeak');
      await expect(footButtons(page).last()).toHaveClass(/button-primary/);
      await checked(page, `106-nd-from-review-changed-${at}`);
    });

    // Purpose: Freeform's foot, at rest, while it sends and after a refused tap.
    test('the foot of Freeform: at rest, refused, "Sending…"', async ({ page }) => {
      await open(page, { kept: { theme: scheme }, query: '&slow=1' });
      await page.getByRole('button', { name: /^Freeform/ }).click();
      await page.evaluate(() => document.fonts.ready);
      await pairStands(page, ['Back', 'Send to the GM'], 'Freeform');
      expect(await linesUnderLast(page)).toEqual([]);
      await checked(page, `106-freeform-foot-${at}`);
      await tap(page, 'Send to the GM');
      const tip = page.locator('body > .button-tip');
      await expect(tip).toBeVisible();
      await tipStands(page, tip);
      await page.screenshot({ path: `test-results/layout-screens/106-freeform-refused-${at}.png` });
      await page.keyboard.press('Escape');

      await page.getByLabel('Name', { exact: true }).fill('Tam');
      await page.getByLabel('Hit points', { exact: true }).fill('5');
      await page.getByRole('button', { name: 'Reed', exact: true }).click();
      const before = await footNow(page);
      // The words change for a moment only: the foot is measured as they do.
      await page.evaluate(() => {
        const main = document.querySelector('.creation-step__next')!;
        const held = window as unknown as { going?: unknown };
        new MutationObserver(() => {
          if (main.textContent !== 'Sending…' || held.going) return;
          held.going = [...document.querySelectorAll('.creation-step__actions > button')].map((b) => {
            const r = b.getBoundingClientRect();
            return { left: r.left, width: r.width, height: r.height };
          });
        }).observe(main, { subtree: true, childList: true, characterData: true });
      });
      await tap(page, 'Send to the GM');
      await expect.poll(() => page.evaluate(() => (window as unknown as { going?: unknown }).going ?? null)).not.toBeNull();
      const going = await page.evaluate(() => (window as unknown as { going: { left: number; width: number; height: number }[] }).going);
      for (const [i, b] of going.entries()) {
        expect(b.width, 'its width').toBeCloseTo(before[i]!.width, 0);
        expect(b.left, 'its place').toBeCloseTo(before[i]!.left, 0);
        expect(b.height, 'its height').toBeCloseTo(before[i]!.height, 0);
      }
    });

    // Purpose: a refused tap on a step: the pop-up in the page's typeface, inside the tiles' edges, at the main button.
    test('the pop-up of a refused tap', async ({ page }) => {
      await open(page, { kept: { theme: scheme } });
      await page.getByRole('button', { name: /^Guided/ }).click();
      await page.evaluate(() => document.fonts.ready);
      await tap(page, 'Next');
      const tip = page.locator('body > .button-tip');
      await expect(tip).toBeVisible();
      await tipStands(page, tip);
      await page.screenshot({ path: `test-results/layout-screens/106-step-refused-${at}.png` });
    });
  });
}

/** The pop-up has the page's typeface, stands inside the tiles' edges, and on a tablet ends where the main button ends. */
async function tipStands(page: Page, tip: Locator) {
  const face = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
  expect(await face('body > .button-tip .button-tip__title')).toBe(await face('.creation-step__title'));
  const [card, step, main] = [await box(tip), await box(page.locator('.creation-step')), await box(footButtons(page).last())];
  expect(card.x).toBeGreaterThanOrEqual(step.x - 0.5);
  expect(card.x + card.width).toBeLessThanOrEqual(step.x + step.width + 0.5);
  if (page.viewportSize()!.width >= 700) expect(card.x + card.width).toBeCloseTo(main.x + main.width, 0);
}

for (const width of [1180, 375] as const) {
  const height = width === 375 ? 812 : 820;
  test.describe(`the review's other states at ${width}`, () => {
    test.use({ viewport: { width, height } });

    // Purpose: steps put off, a kit that the class can't use, and the foot of a campaign with no approval.
    test('To finish, a tile with a warning, and "Add to the party"', async ({ page }) => {
      test.slow();
      await toReview(page, { query: '&review2401=atonce,coat', later: true });
      const finish = page.getByRole('region', { name: 'To finish' });
      await expect(finish.getByRole('button', { name: /Do it now$/ })).toHaveCount(3);
      const [tiles, last] = [await box(page.locator('.creation-review')), await box(finish)];
      expect(last.y - tiles.y - tiles.height, '12 px under the tiles').toBeCloseTo(12, 0);
      // A spell put off keeps its reason.
      await expect(page.getByRole('region', { name: 'First spells' })).toContainText('to finish');
      await expect(page.getByRole('region', { name: 'Gear' }).locator('.warning-line')).toHaveCount(1);
      await expect(footButtons(page).last()).toHaveText('Add to the party');
      // "Do it now" stands on one line beside a long name of a step.
      for (const words of await allOf(finish.locator('.to-finish__action'), { atLeast: 3 })) expect((await box(words)).height).toBeLessThan(36);
      // The last button has the whole row on a phone, so its words, wider than a half, do not make the foot's smaller.
      for (const b of await footNow(page)) expect(b.size, b.words).toBe(20);
      // Nobody approves here, so the line that asks for the patron does not say so (#2402).
      await expect(page.getByText(/^Choose a patron first: .* needs one\.$/).first()).toBeVisible();
      await expect(page.getByText(/before your GM can approve/)).toHaveCount(0);
      await checked(page, `106-nd-review-to-finish-${width}-light`);
    });

    // Purpose: what the GM must approve stands above both columns, and a kit for another class says so.
    test('a thing that needs special approval', async ({ page }) => {
      test.slow();
      await toReview(page, { query: '&gear2400=approval' });
      const first = page.locator('.creation-review > section').first();
      await expect(first).toContainText('special approval');
      const [card, columns] = [await box(first), await box(page.locator('.creation-review__columns'))];
      expect(card.width).toBeCloseTo(columns.width, 0);
      expect(columns.y - card.y - card.height).toBeCloseTo(12, 0);
      await checked(page, `106-nd-review-approval-${width}-light`);
    });

    // Purpose: a send that failed: its pop-up, then the foot's line, with the main button to try again.
    test('a send that failed', async ({ page }) => {
      test.slow();
      await toReview(page, { query: '&send=refuse' });
      await tap(page, 'Send to the GM');
      const sheet = page.getByRole('dialog', { name: 'Not sent' });
      await expect(sheet).toBeVisible();
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await page.screenshot({ path: `test-results/layout-screens/106-nd-review-not-sent-${width}-light.png` });
      await sheet.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(page.getByRole('status', { name: 'Step status' })).toContainText("Couldn't send it");
      await checked(page, `106-nd-review-send-failed-${width}-light`);
    });

    // Purpose: Larger text and a long name: the foot's words stay on one line, on a step, on Freeform and on the review.
    test('Larger text and a long name', async ({ page }) => {
      test.slow();
      await toReview(page, {
        kept: { textSize: 'larger' },
        name: 'Tamsin Underbough of the Drowned Causeway Lanternwrights',
        at: async (step) => {
          for (const b of await footNow(page)) expect(b.lines, `${step}: ${b.words}`).toBeLessThanOrEqual(1);
          if (step === '09-gear' || step === '06-adjust-scores') await checked(page, `106-step-${step}-larger-${width}-light`);
        },
      });
      for (const b of await footNow(page)) expect(b.lines, b.words).toBe(1);
      // The title wraps between its words (#2402): each word stands on one line; Back and ⋯ keep the first row.
      const cut = await h1(page).evaluate((el) => {
        const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!;
        return [...text.textContent!.matchAll(/\S+/g)].flatMap((word) => {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1 ? [word[0]] : [];
        });
      });
      expect(cut).toEqual([]);
      const [back, more] = [await box(page.getByRole('button', { name: 'Back', exact: true })), await box(page.getByRole('button', { name: 'More', exact: true }))];
      expect(back.y + back.height / 2).toBeCloseTo(more.y + more.height / 2, 0);
      expect((await box(h1(page))).x).toBeGreaterThanOrEqual(0);
      await page.getByRole('region', { name: 'Derived values' }).locator('summary').click();
      await checked(page, `106-5-review-larger-${width}-light`);
    });

    test('Freeform with Larger text', async ({ page }) => {
      await open(page, { kept: { textSize: 'larger' } });
      await page.getByRole('button', { name: /^Freeform/ }).click();
      await page.evaluate(() => document.fonts.ready);
      for (const b of await footNow(page)) expect(b.lines, b.words).toBe(1);
      await checked(page, `106-freeform-foot-larger-${width}-light`);
    });
  });
}
