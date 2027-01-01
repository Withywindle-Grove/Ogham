// The one Give sheet and Treasure here (#1672; page 97, frames 97-G27, 97-G28 and 97-G30, approved 2026-12-21 and 22), on
// the layout page's wreck with a crowd (the sheet from the Pack is packGive.spec.ts's;`give=crowd`: seven more to give to, one with a 52-letter
// name, a hireling and an animal; src/testing/layoutHarness.tsx), in a real browser at 1180 × 820, 1024 × 768, upright
// 820 × 1180, 1440 × 900 and 375 × 812, light and dark. Purposes, in plain words:
//   97-G27. Each person a row with a circle, two columns from a tablet up and one on a phone; a dashed circle for the
//        hireling, the animal and Someone else; each row a raised tile and the picked one with the wash, a 2 px edge and
//        no shadow, "Hireling" quiet under a hireling's name (105-6, #2325); Send to party stash, then Give, the
//        one accent, side by side (one above the other on a phone), in view as the sheet opens and scrolled to its end.
//        The title is the pop-up's one red title (std-5, #2321). A stack's title holds the count between − and +, all of it at first (pk-5, 2026-12-22).
//   Someone else: the name field and the foot are both in view once it is chosen.
//   97-G28. Every treasure at the place in a box, its hand 44 px or more at the right; the one red title; Send all
//        to party stash the one accent. Something of 999 and long words wrap inside their box.
//   97-G30. A treasure's own sheet: its name the red title beside the ✕ (std-5, #2384), its words under it, Destroy and
//        Give at the foot.
//   What was sent: a line under the boxes, with the send's toast over the page.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
// Pictures: test-results/layout-screens/give1672-<frame>-<width>-<scheme>.png, to be set beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'smaller tablet', width: 1024, height: 768 },
  { name: 'tablet upright', width: 820, height: 1180 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const LONG = 'Marisol Thistlewick-Fenhallow of the Lower Saltmarsh';

/** A sheet rising from the foot on a phone: wait until it has (only animations that end; never more than a second). */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

async function openWreck(page: Page, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto('/layout.html?as=gm&placePage=wreck&session=running&sf8=1&fx2=messy&give=crowd');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('button', { name: 'Open the treasure: Bronze ring' }).click();
  const list = page.getByRole('dialog', { name: 'Treasure here' });
  await expect(list).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
  return list;
}

/** The page's rules, then its picture. */
async function drawn(page: Page, frame: string, width: number, scheme: string) {
  await settled(page);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/give1672-${frame}-${width}-${scheme}.png` });
}

/** The colour a token stands for here, as the browser computes it. */
const colourOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const el = document.body.appendChild(document.createElement('i'));
    el.style.color = `var(${name})`;
    const colour = getComputedStyle(el).color;
    el.remove();
    return colour;
  }, token);
const titleColour = (sheet: Locator) => sheet.locator('.dialog__title').evaluate((el) => getComputedStyle(el).color);

/** A box as the browser draws it: its fill, its edge and whether it has a shadow. */
const surfaceOf = (l: Locator) =>
  l.evaluate((el) => { const s = getComputedStyle(el); return { fill: s.backgroundColor, edge: s.borderTopColor, width: s.borderTopWidth, shadow: s.boxShadow !== 'none' }; });

/** 105-6: a row is a raised tile on the pop-up; the picked one has the wash and a 2 px edge, and no shadow. */
async function expectPick(page: Page, picked: Locator, other: Locator) {
  await expect(picked).toHaveAttribute('aria-checked', 'true');
  await expect(other).toHaveAttribute('aria-checked', 'false');
  // The tile's fill is a mix in dark, so it is read as a background here, as the row draws it.
  const fill = await page.evaluate(() => {
    const el = document.body.appendChild(document.createElement('i'));
    el.style.background = 'var(--tile-fill)';
    const colour = getComputedStyle(el).backgroundColor;
    el.remove();
    return colour;
  });
  expect(await surfaceOf(picked)).toEqual({ fill: await colourOf(page, '--selected'), edge: await colourOf(page, '--selected-edge'), width: '2px', shadow: false });
  expect(await surfaceOf(other)).toEqual({ fill, edge: 'rgba(0, 0, 0, 0)', width: '2px', shadow: true });
}

/** A name's words stand beside the circle on every line, inside the row. */
async function expectWrapped(row: Locator) {
  const at = await row.evaluate((el) => {
    const circle = el.querySelector('.person-row__circle')!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el.querySelector('.person-row__name')!.firstChild!);
    const lines = [...range.getClientRects()];
    const own = el.getBoundingClientRect();
    return { afterCircle: Math.min(...lines.map((l) => l.left)) - circle.right, inside: own.right - Math.max(...lines.map((l) => l.right)), below: own.bottom - Math.max(...lines.map((l) => l.bottom)) };
  });
  expect(at.afterCircle).toBeGreaterThanOrEqual(8);
  expect(at.inside).toBeGreaterThanOrEqual(0);
  expect(at.below).toBeGreaterThanOrEqual(0);
}

/** The foot's buttons, whole inside the sheet and the screen, in their order: side by side, or a list where their words
 * do not fit (prt-6, #2321). */
async function expectFoot(page: Page, sheet: Locator, words: string[], list: boolean) {
  const buttons = sheet.locator('.dialog__actions button');
  await expect(buttons).toHaveText(words);
  const boxes = await buttons.evaluateAll((els) => els.map((el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, height: b.height }; }));
  // Each icon whole at the left of its word, level with it (was iconLeft.spec.ts's case for the hoard's Send all).
  const marks = await buttons.evaluateAll((els) =>
    els.map((el) => {
      const icon = el.querySelector('svg')!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNode([...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!);
      const word = range.getBoundingClientRect();
      return { gap: word.left - icon.right, width: icon.width, mid: (icon.top + icon.bottom) / 2, top: word.top, bottom: word.bottom };
    }),
  );
  for (const m of marks) {
    expect(m.gap).toBeGreaterThanOrEqual(-0.5);
    expect(m.width).toBeGreaterThanOrEqual(16);
    expect(m.mid).toBeGreaterThanOrEqual(m.top - 0.5);
    expect(m.mid).toBeLessThanOrEqual(m.bottom + 0.5);
  }
  const card = (await sheet.boundingBox())!;
  for (const b of boxes) {
    expect(b.height).toBeGreaterThanOrEqual(56);
    expect(b.y).toBeGreaterThanOrEqual(card.y);
    expect(b.bottom).toBeLessThanOrEqual(Math.min(card.y + card.height, page.viewportSize()!.height) + 0.5);
  }
  for (let i = 1; i < boxes.length; i++) {
    if (list) expect(boxes[i]!.y - boxes[i - 1]!.bottom).toBeGreaterThanOrEqual(7.5);
    else {
      expect(Math.abs(boxes[i]!.y - boxes[i - 1]!.y)).toBeLessThan(1);
      expect(boxes[i]!.x - boxes[i - 1]!.right).toBeGreaterThanOrEqual(7.5);
    }
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the one Give sheet (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
      const phone = size.width < 700;

      // Purpose: 97-G27 with 105-6's rows, raised tiles with circles in two columns (one on a phone), the picked one with
      // the wash and its edge and no shadow, a long name wrapped beside its circle, "Hireling" under the hireling's; the
      // foot in view as it opens and at the list's end; the one red title.
      test('97-G27: who gets it, and the foot in view', async ({ page }) => {
        const list = await openWreck(page, scheme);
        await list.getByRole('button', { name: 'Give bronze ring' }).click();
        const sheet = page.getByRole('dialog', { name: 'Give the bronze ring' });
        await settled(page);
        await expectFoot(page, sheet, ['Send to party stash', 'Give'], phone);
        const rows = sheet.getByRole('radio');
        await expect(rows).toHaveCount(10);
        await expect(rows.last()).toHaveText('Someone else');
        const lefts = await rows.evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().x))).size);
        expect(lefts).toBe(phone ? 1 : 2);
        const dashed = await rows.evaluateAll((els) => els.filter((el) => getComputedStyle(el.firstElementChild!).borderTopStyle === 'dashed').map((el) => el.querySelector('.person-row__name')!.textContent));
        expect(dashed).toEqual(['Hob', 'Mutt', 'Someone else']);
        await expect(rows.locator('.person-row__line')).toHaveText(['Hireling']);
        await rows.filter({ hasText: LONG }).click();
        await expectPick(page, rows.filter({ hasText: LONG }), rows.first());
        await expectWrapped(rows.filter({ hasText: LONG }));
        expect(await titleColour(sheet)).toBe(await colourOf(page, '--book-label'));
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        await drawn(page, '97-G27', size.width, scheme);
        await sheet.evaluate((card) => card.scrollTo({ top: card.scrollHeight }));
        await expect(rows.last()).toBeInViewport();
        await expectFoot(page, sheet, ['Send to party stash', 'Give'], phone);
      });

      // Purpose (pk-5): a stack of 999 has its count in the title, all of it at first: Give, −, the figure and + on one line,
      // each button 44 px, the thing after them; Someone else opens the name field, in view above the foot.
      test('97-G27 with a stack: how many, and someone else by name', async ({ page }) => {
        const list = await openWreck(page, scheme);
        await list.getByRole('button', { name: 'Give 999 iron nail' }).click();
        const sheet = page.getByRole('dialog', { name: 'Give 999 iron nail' });
        await expect(sheet.getByRole('textbox', { name: 'How many' })).toHaveValue('999');
        const title = sheet.locator('.dialog__title');
        const parts = await title.locator('button, input, .give-sheet__thing').evaluateAll((els) =>
          els.map((el) => { const b = el.getBoundingClientRect(); return { x: b.x, right: b.right, mid: (b.top + b.bottom) / 2, bottom: b.bottom, w: b.width, h: b.height, cut: el.scrollWidth > el.clientWidth + 1 && el.tagName === 'INPUT' }; }),
        );
        const [less, figure, more, thing] = parts as [typeof parts[0], typeof parts[0], typeof parts[0], typeof parts[0]];
        for (const button of [less, more]) expect(Math.min(button.w, button.h)).toBeGreaterThanOrEqual(43.5);
        expect(figure.cut).toBe(false);
        expect(less.right <= figure.x && figure.right <= more.x).toBe(true);
        expect(Math.abs(less.mid - more.mid)).toBeLessThan(1);
        // Beside them, or whole under them where the line is short.
        expect(thing.x >= more.right || thing.mid > more.bottom).toBe(true);
        expect(await titleColour(sheet)).toBe(await colourOf(page, '--book-label'));
        await sheet.getByRole('radio', { name: 'Someone else' }).click();
        const field = sheet.getByLabel('Who or what gets it');
        await field.fill('A ferryman on the Low Fen');
        await field.focus();
        await expect(field).toBeInViewport();
        const clearance = async () => {
          const box = (await field.boundingBox())!;
          const foot = (await sheet.locator('.dialog__actions').boundingBox())!;
          return foot.y - (box.y + box.height);
        };
        await expect.poll(clearance).toBeGreaterThanOrEqual(0);
        await expectFoot(page, sheet, ['Send to party stash', 'Give'], phone);
        await drawn(page, '97-G27-stack', size.width, scheme);
      });

      // Purpose: one more than the whole stack says why beside the button, on the screen; a gift to someone else leaves the
      // list and its toast says to whom, with Undo.
      test('97-G27 at its limit, and a gift outside the party', async ({ page }) => {
        const list = await openWreck(page, scheme);
        await list.getByRole('button', { name: 'Give 999 iron nail' }).click();
        const sheet = page.getByRole('dialog', { name: 'Give 999 iron nail' });
        await sheet.getByRole('button', { name: 'Raise How many' }).click();
        await expect(page.getByText('999 at most.')).toBeInViewport();
        await expect(page.getByText("That's the whole stack.")).toBeInViewport();
        await drawn(page, '97-G27-limit', size.width, scheme);
        await page.keyboard.press('Escape');
        await sheet.getByRole('radio', { name: 'Someone else' }).click();
        await sheet.getByLabel('Who or what gets it').fill('A ferryman on the Low Fen');
        await sheet.getByRole('button', { name: 'Give', exact: true }).click();
        const toast = page.locator('.toast').filter({ hasText: 'Gave 999 iron nail away to A ferryman on the Low Fen.' });
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(list.locator('.treasure-row')).toHaveCount(7);
        await drawn(page, '97-G28-outside', size.width, scheme);
      });

      // Purpose: 97-G28, each treasure in its box with its hand, the one red title and the one button in the accent.
      test('97-G28: all treasure here', async ({ page }) => {
        const list = await openWreck(page, scheme);
        await expect(list.locator('.treasure-row')).toHaveCount(8);
        const hands = await list.locator('.treasure-row__give').evaluateAll((els) =>
          els.map((el) => { const b = el.getBoundingClientRect(); const row = el.closest('li')!.getBoundingClientRect(); return { w: b.width, h: b.height, inside: b.right <= row.right && b.left >= row.left }; }),
        );
        for (const hand of hands) {
          expect(hand.w).toBeGreaterThanOrEqual(44);
          expect(hand.h).toBeGreaterThanOrEqual(44);
          expect(hand.inside).toBe(true);
        }
        expect(await titleColour(list)).toBe(await colourOf(page, '--book-label'));
        await expect(list.locator('.button-primary')).toHaveCount(1);
        await expectFoot(page, list, ['Send all to party stash'], phone);
        await drawn(page, '97-G28', size.width, scheme);
      });

      // Purpose: 97-G30, a treasure's own sheet with its name as the title (#2384): the name and the ✕ share the first
      // row, the words start under it; Destroy (#1674) and Give are under.
      test('97-G30: a treasure’s own sheet has its name as the title, beside the ✕', async ({ page }) => {
        const list = await openWreck(page, scheme);
        await list.getByRole('button', { name: /^Hooded lantern/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Hooded lantern' });
        await expect(sheet.getByRole('heading', { name: 'Hooded lantern' })).toHaveCount(1);
        await settled(page);
        const title = (await sheet.getByRole('heading', { name: 'Hooded lantern' }).boundingBox())!;
        const words = (await sheet.locator('.treasure-item').boundingBox())!;
        const close = (await sheet.getByRole('button', { name: 'Close' }).boundingBox())!;
        expect(close.x).toBeGreaterThanOrEqual(title.x + title.width - 1);
        expect(close.y).toBeLessThan(title.y + title.height);
        expect(words.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
        expect(close.width).toBeGreaterThanOrEqual(44);
        // Two short words are a row on a phone too (std-6, #2321).
        await expectFoot(page, sheet, ['Destroy', 'Give'], false);
        await drawn(page, '97-G30', size.width, scheme);
      });

      // Purpose: with something sent, its box leaves the list and a line of 44 px or more under the boxes says who has it;
      // the send's toast shows.
      test('what was sent stands under the list', async ({ page }) => {
        const list = await openWreck(page, scheme);
        await list.getByRole('button', { name: 'Give bronze ring' }).click();
        const sheet = page.getByRole('dialog', { name: 'Give the bronze ring' });
        await sheet.getByRole('radio', { name: LONG }).click();
        await sheet.getByRole('button', { name: 'Give', exact: true }).click();
        await expect(page.locator('.toast').filter({ hasText: `Sent to ${LONG}: bronze ring.` })).toBeVisible();
        await expect(list.locator('.treasure-row')).toHaveCount(7);
        const line = list.getByRole('button', { name: /^Bronze ring/ });
        await expect(line).toContainText(`Sent to ${LONG}`);
        await line.scrollIntoViewIfNeeded();
        expect((await line.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await drawn(page, '97-G28-sent', size.width, scheme);
      });    });
  }
}

// Purpose (#2325): at 375 px with Larger text a 52-letter name still wraps beside its circle, the second line stands
// under its name, and nothing is cut.
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the row to pick (375 px, Larger text, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
    test('a long name and a second line', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      const list = await openWreck(page, scheme);
      await list.getByRole('button', { name: 'Give bronze ring' }).click();
      const rows = page.getByRole('dialog', { name: 'Give the bronze ring' }).getByRole('radio');
      await rows.filter({ hasText: LONG }).click();
      await expectPick(page, rows.filter({ hasText: LONG }), rows.first());
      await expectWrapped(rows.filter({ hasText: LONG }));
      // The rows go on under the foot, and their shadows do not show beside it: the strip at its left is the same
      // picture with the shadows and without them.
      const foot = (await page.getByRole('dialog', { name: 'Give the bronze ring' }).locator('.dialog__actions').boundingBox())!;
      const beside = () => page.screenshot({ clip: { x: foot.x - 12, y: foot.y + 2, width: 12, height: foot.height - 2 } });
      const shown = await beside();
      const off = await page.addStyleTag({ content: '.person-row { box-shadow: none !important; }' });
      expect(shown.equals(await beside())).toBe(true);
      await off.evaluate((el) => (el as unknown as HTMLElement).remove());
      const hired = rows.filter({ has: page.locator('.person-row__line') });
      const name = (await hired.locator('.person-row__name').boundingBox())!;
      const line = (await hired.locator('.person-row__line').boundingBox())!;
      expect(line.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
      await drawn(page, '105-6P-larger', 375, scheme);
      await page.getByRole('dialog', { name: 'Give the bronze ring' }).evaluate((card) => card.scrollTo({ top: card.scrollHeight }));
      await expect(hired).toBeInViewport({ ratio: 1 });
      await drawn(page, '105-6P-larger-end', 375, scheme);
    });
  });
}
