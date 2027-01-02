import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

// The creation review's foot (#2401, "The standard look" in docs/06; before it, frames creation/final 22-G1 and 22-G8),
// measured in the gallery's first "Creation review" specimen in WebKit at 375 px and at the iPad (820 x 1180). Purposes,
// the same at both widths:
//   * no blank band: the gap between the hint's bottom and the first foot button below it is at most the foot's row
//     gap (8 px), and the hint is only its own lines tall;
//   * the three buttons have one height, and 8 px between them;
//   * "Start over" and "Save and leave" sit in one row, in that order, at one width;
//   * on a phone the pair are halves of the foot and the accent has the whole row under them; on the iPad the three
//     share one row and one width, "Send to the GM" at the foot's right edge;
//   * the review's foot has no Back (the bar's arrow goes back).
// The first test keeps the specimen's one-line hint; the second sets a two-line one.
// The third, the sent-back review's foot (clo-2; the pair as every creation step's since #2402, in place of 22-G5's own
// widths), on the harness's Moss (two parts ticked) at 375 px, the iPad and 1180 px: under a rule, "2 parts marked", then
// Back and "Send to the GM" at one width and one height, 8 px apart, Send last at the right; on a phone they are halves
// of the row; one Send on the screen, no Start over; Back goes to Your characters.
// The same screen's cards (22-G5): each keeps a "Change" at least 44 px tall, and no card holds a control inside a
// control (the card is not a button); the GM's note shows its author line.
// It looks as creation's own review (#2501; 106-5): creation's bar in place of the app's top row, with Messages and the
// Log before ⋯; raised tiles with no border, a marked one with an edge in the warning colour.

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

/** The three of the review's foot: one height and 8 px apart; one row of equal widths, or on a phone halves over Send. */
function threeStand(foot: Box, [startOver, saveLeave, send]: [Box, Box, Box], phone: boolean, at: string) {
  for (const b of [startOver, saveLeave]) expect(b.height, `one height (${at})`).toBeCloseTo(send.height, 0);
  expect(startOver.top, `the pair on one row (${at})`).toBeCloseTo(saveLeave.top, 0);
  expect(Math.abs(startOver.width - saveLeave.width), `the pair at one width (${at})`).toBeLessThanOrEqual(1);
  expect(saveLeave.left - startOver.right, `the pair in order, 8 px apart (${at})`).toBeCloseTo(8, 0);
  expect(Math.abs(foot.right - send.right), `Send at the right (${at})`).toBeLessThanOrEqual(1);
  if (phone) {
    expect(send.width, `Send has the whole row (${at})`).toBeCloseTo(foot.width, 0);
    expect(startOver.left, `the halves fill the row (${at})`).toBeCloseTo(foot.left, 0);
    expect(saveLeave.right, `the halves fill the row (${at})`).toBeCloseTo(foot.right, 0);
    expect(send.top - saveLeave.bottom, `Send 8 px under the pair (${at})`).toBeCloseTo(8, 0);
  } else {
    expect(send.top, `the three on one row (${at})`).toBeCloseTo(saveLeave.top, 0);
    expect(Math.abs(send.width - saveLeave.width), `the three at one width (${at})`).toBeLessThanOrEqual(1);
    expect(send.left - saveLeave.right, `the pair, then Send, 8 px apart (${at})`).toBeCloseTo(8, 0);
  }
}

test("the review's foot with a one-line hint: no band, one height, the quiet pair at one width, then Send (375 px and the iPad)", async ({ page }) => {
  test.slow(); // the whole gallery opens twice: over 30 s on a slow GitHub machine
  for (const size of [
    { name: 'phone', width: 375, height: 812, accentOwnRow: true },
    { name: 'iPad', width: 820, height: 1180, accentOwnRow: false },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/gallery.html?theme=light');
    await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => {
      const foot = document.querySelector('.creation-step__foot--stacked') as HTMLElement;
      const hintEl = foot.querySelector('.creation-step__hint') as HTMLElement;
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      const range = document.createRange();
      range.selectNodeContents(hintEl);
      const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
      const buttons = [...foot.querySelectorAll('button')].map((b) => ({ ...box(b), text: (b.textContent ?? '').trim(), accent: b.classList.contains('button-primary') }));
      return { foot: box(foot), hint: box(hintEl), lines, lineHeight: parseFloat(getComputedStyle(hintEl).lineHeight) || 20, buttons, backs: foot.querySelectorAll('.creation-step__foot-back').length };
    });
    const at = `${size.name}, ${size.width} px`;
    expect(m.lines, `a one-line hint (${at})`).toBe(1);
    expect(m.backs, `no Back (${at})`).toBe(0);
    expect(m.buttons.map((b) => b.text), at).toEqual(['Start over', 'Save and leave', 'Send to the GM']);
    const [startOver, saveLeave, send] = m.buttons as unknown as [Box, Box, Box & { accent: boolean }];
    const below = m.buttons.filter((b) => b.top >= m.hint.bottom - 1);
    if (below.length > 0) expect(Math.min(...below.map((b) => b.top)) - m.hint.bottom, `no blank band under the hint (${at})`).toBeLessThanOrEqual(8.5);
    expect(m.hint.height, `the hint is its own lines tall (${at})`).toBeLessThanOrEqual(m.lineHeight * m.lines + 2);
    expect(send.accent, at).toBe(true);
    threeStand(m.foot, [startOver, saveLeave, send], size.accentOwnRow, at);
  }
});

test("the review's foot with a two-line hint: no band, one height, the quiet pair at one width, then Send (375 px and the iPad)", async ({ page }) => {
  test.slow(); // the whole gallery opens twice: over 30 s on a slow GitHub machine
  for (const size of [
    { name: 'phone', width: 375, height: 812, accentOwnRow: true },
    { name: 'iPad', width: 820, height: 1180, accentOwnRow: false },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/gallery.html?theme=light');
    await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    // Two lines at both widths, each the full width of the foot: the iPad's are longer.
    const hint = `Languages: pick 1 more. Weapon skills: pick 2 more.${size.accentOwnRow ? '' : ' Backgrounds: pick 1 more. First spells: pick 2 more. Gear: 2 gp over what you have to spend.'}`;
    const m = await page.evaluate((words) => {
      const foot = document.querySelector('.creation-step__foot--stacked') as HTMLElement;
      const hintEl = foot.querySelector('.creation-step__hint') as HTMLElement;
      hintEl.textContent = words;
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      const range = document.createRange();
      range.selectNodeContents(hintEl);
      const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
      const buttons = [...foot.querySelectorAll('button')].map((b) => ({ ...box(b), text: (b.textContent ?? '').trim(), accent: b.classList.contains('button-primary') }));
      return { foot: box(foot), hint: box(hintEl), lines, lineHeight: parseFloat(getComputedStyle(hintEl).lineHeight) || 20, buttons, backs: foot.querySelectorAll('.creation-step__foot-back').length };
    }, hint);
    const at = `${size.name}, ${size.width} px`;
    expect(m.lines, `a two-line hint (${at})`).toBe(2);
    expect(m.backs, `no Back (${at})`).toBe(0);
    expect(m.buttons.map((b) => b.text), at).toEqual(['Start over', 'Save and leave', 'Send to the GM']);
    const [startOver, saveLeave, send] = m.buttons as unknown as [Box, Box, Box & { accent: boolean }];
    const below = m.buttons.filter((b) => b.top >= m.hint.bottom - 1);
    if (below.length > 0) expect(Math.min(...below.map((b) => b.top)) - m.hint.bottom, `no blank band under the hint (${at})`).toBeLessThanOrEqual(8.5);
    expect(m.hint.height, `the hint is its own lines tall (${at})`).toBeLessThanOrEqual(m.lineHeight * m.lines + 2);
    expect(send.accent, at).toBe(true);
    threeStand(m.foot, [startOver, saveLeave, send], size.accentOwnRow, at);
  }
});

test("the sent-back review: creation's bar, raised tiles, a marked one with its edge; the count, then Back and Send to the GM at one width and one height, no Start over; each card's Change 44 px, nothing nested; Back goes to Your characters (375 px, the iPad and 1180 px)", async ({ page }) => {
  test.slow();
  for (const size of [
    { name: 'phone', width: 375, height: 812, scheme: 'light' },
    { name: 'phone', width: 375, height: 812, scheme: 'dark' },
    { name: 'iPad', width: 820, height: 1180, scheme: 'light' },
    { name: 'tablet', width: 1180, height: 820, scheme: 'light' },
    { name: 'tablet', width: 1180, height: 820, scheme: 'dark' },
  ]) {
    const at = `${size.name}, ${size.width} px, ${size.scheme}`;
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/layout.html?as=player');
    await page.evaluate((theme) => localStorage.setItem('grimoire.theme', theme), size.scheme);
    await page.reload();
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Your characters', exact: true }).click();
    await page.getByRole('button', { name: 'Open Moss of the Reed Ferry' }).click();
    await expect(page.getByRole('complementary', { name: 'Note from your GM' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => {
      const foot = document.querySelector('.creation-step__foot') as HTMLElement;
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      const buttons = [...foot.querySelectorAll('button')].map((b) => ({ ...box(b), text: (b.textContent ?? '').trim(), accent: b.classList.contains('button-primary') }));
      return { foot: box(foot), state: foot.querySelector('.creation-step__hint')?.textContent ?? null, buttons, rule: getComputedStyle(foot).borderTopStyle };
    });
    expect(m.state, at).toBe('2 parts marked');
    expect(m.rule, `a rule above the foot (${at})`).toBe('solid');
    expect(m.buttons.map((b) => b.text), at).toEqual(['Back', 'Send to the GM']);
    const [back, send] = m.buttons;
    expect(send!.accent, at).toBe(true);
    expect(back!.accent, at).toBe(false);
    expect(back!.top, `Back and Send in one row (${at})`).toBeCloseTo(send!.top, 0);
    expect(send!.left - back!.right, `Back, then Send, 8 px apart (${at})`).toBeCloseTo(8, 0);
    expect(Math.abs(m.foot.right - send!.right), `Send at the right (${at})`).toBeLessThanOrEqual(1);
    expect(Math.abs(back!.width - send!.width), `Back and Send one width (${at})`).toBeLessThanOrEqual(1);
    if (size.width < 700) expect(back!.left, `halves of the row (${at})`).toBeCloseTo(m.foot.left, 0);
    else expect(back!.left - m.foot.left, `the pair at the right, not stretched (${at})`).toBeGreaterThan(40);
    for (const b of [back!, send!]) expect(b.height, `56 px high (${at})`).toBeCloseTo(56, 0);
    await page.screenshot({ path: `test-results/layout-screens/2501-sent-back-${size.width}-${size.scheme}.png`, fullPage: true });
    expect(await wrapProblems(page), at).toEqual([]);
    expect(await layoutProblems(page), at).toEqual([]);
    expect(await accessibilityProblems(page), at).toEqual([]);
    // Creation's bar (#2501): the app's top row is away; Back at the left, the name in the page's middle, Messages, the
    // Log and ⋯ at the right in one row; on a phone the name stands under them.
    await expect(page.locator('.top-row'), at).toBeHidden();
    const bar = page.locator('.creation-step__bar--app');
    const name = bar.getByRole('heading', { level: 1, name: 'Moss of the Reed Ferry' });
    const tops: number[] = [];
    for (const button of ['Back', /^Messages/, 'Log', 'More']) {
      const b = (await bar.getByRole('button', { name: button }).boundingBox())!;
      expect(Math.min(b.width, b.height), `${String(button)} is a 44 px target (${at})`).toBeGreaterThanOrEqual(44);
      tops.push(b.y + b.height / 2);
    }
    expect(Math.max(...tops) - Math.min(...tops), `the bar's buttons in one row (${at})`).toBeLessThanOrEqual(1);
    const title = (await name.boundingBox())!;
    expect(Math.abs(title.x + title.width / 2 - size.width / 2), `the name in the middle (${at})`).toBeLessThanOrEqual(1);
    if (size.width < 600) expect(title.y, `the name under the icons (${at})`).toBeGreaterThan(tops[0]!);
    // The tiles are raised, with no border; the GM's message is above them; a marked one has the warning colour's edge.
    const look = await page.evaluate(() => {
      const warning = getComputedStyle(document.querySelector('.creation-review__flag')!).color;
      const noteBottom = document.querySelector('.pinned-note')!.getBoundingClientRect().bottom;
      return [...document.querySelectorAll('.creation-review__part')].map((tile) => {
        const css = getComputedStyle(tile);
        return {
          under: tile.getBoundingClientRect().top - noteBottom,
          raised: css.boxShadow !== 'none',
          border: parseFloat(css.borderTopWidth) > 0 && css.borderTopStyle !== 'none',
          marked: tile.querySelector('.creation-review__flag') !== null,
          edge: css.outlineStyle === 'solid' && css.outlineColor === warning,
        };
      });
    });
    expect(look.map((t) => t.marked), at).toEqual([false, true, true]);
    for (const t of look) {
      expect(t.under, `under the GM's message (${at})`).toBeGreaterThanOrEqual(11.5);
      expect([t.raised, t.border, t.edge], `raised, no border, an edge only when marked (${at})`).toEqual([true, false, t.marked]);
    }
    const cards = await page.evaluate(() =>
      [...document.querySelectorAll('.creation-review__part')].map((card) => ({
        title: card.querySelector('h2')?.textContent ?? '',
        card: card.tagName,
        changes: [...card.querySelectorAll('button')].map((b) => ({ text: (b.textContent ?? '').trim(), height: b.getBoundingClientRect().height })),
        nested: card.querySelectorAll('button button, a button, button a, [role="button"] button').length,
      })),
    );
    expect(cards.length, at).toBeGreaterThan(1);
    for (const c of cards) {
      expect(c.card, `${c.title}: the card is not a button (${at})`).not.toBe('BUTTON');
      expect(c.changes.map((b) => b.text), `${c.title}: its own Change (${at})`).toEqual(['Change']);
      expect(c.changes[0]!.height, `${c.title}: Change is a 44 px target (${at})`).toBeGreaterThanOrEqual(44);
      expect(c.nested, `${c.title}: no control inside a control (${at})`).toBe(0);
    }
    await expect(page.getByRole('complementary', { name: 'Note from your GM' }), `the author line (${at})`).toContainText('Priya, your GM, today');
    await expect(page.getByRole('button', { name: 'Send to the GM' }), `one Send (${at})`).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Start over' }), at).toHaveCount(0);
    await page.locator('.creation-step__foot').getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('button', { name: 'Open Moss of the Reed Ferry' }), `Back goes to Your characters (${at})`).toBeVisible();
  }
});
