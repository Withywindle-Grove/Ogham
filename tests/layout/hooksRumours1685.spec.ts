// The GM's Hooks and rumours sheet (scene-build SB13; #1685; page 97, frames 97-G41 to 97-G44, approved 2026-12-21), on
// the layout page's adventures (`hooksRumours=1`, `setting`, `messy`, `none`, `unread`; src/testing/layoutHooksRumours.ts), in a real browser
// at 1180 × 820, 1024 × 768, upright 820 × 1180, 1440 × 900 and 375 × 812, light and dark. Purposes, in plain words:
//   97-G41. Each adventure with hooks, then each rumours table by its place, a row each with its mark in the accent; no
//        title of the sheet's own (#1745), the first heading level with the ✕.
//   97-G42. The way back beside the ✕; each hook's row says who has it.
//   97-G43. The roll line, then twenty rows whose words all start at one place; false in the accent; a tick on a rumour
//        already heard; the last row is reached by scrolling.
//   97-G44. The words in a box with a line at its left, the truth after them; the party's wide row chosen at first, the
//        accent round it; one accent button, its icon at the left of its word.
//   The ⋯ menu's row, which opens the sheet in every test here.
//   Messy: very long names and words wrap, and a die of 1000 keeps its column.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
// Pictures: test-results/layout-screens/<frame>-<width>-<scheme>.png, to be set beside the frames.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'smaller tablet', width: 1024, height: 768 },
  { name: 'tablet upright', width: 820, height: 1180 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

async function open(page: Page, flag: string, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&hooksRumours=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.getByText('Hooks and rumours', { exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Hooks and rumours' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
}

/** The page's rules, then its picture. */
async function drawn(page: Page, frame: string, width: number, scheme: string) {
  await settled(page);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${frame}-${width}-${scheme}.png` });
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

const tap = (page: Page, name: string | RegExp) => page.getByRole('dialog').getByRole('button', { name }).click();

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Hooks and rumours (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
      const phone = size.width < 700;

      // Purpose: 97-G41 and 97-G42, the list and an adventure's hooks, as the header says.
      test('97-G41 and 97-G42: the list, and an adventure’s hooks', async ({ page }) => {
        await open(page, '1', scheme);
        const sheet = page.getByRole('dialog');
        await expect(sheet.locator('.dialog__title')).toHaveCount(0);
        await expect(sheet.getByRole('heading')).toHaveText(['Adventure hooks', 'Rumours']);
        await expect(sheet.locator('.open-card__title')).toHaveText(['The Drowned Harbour', 'The Lamp-keepers’ Feud', 'Saltwick', 'Saltwick Island']);
        const accent = await colourOf(page, '--accent');
        expect(await sheet.locator('.open-card__icon').first().evaluate((el) => getComputedStyle(el).color)).toBe(accent);
        const level = await sheet.evaluate((card) => {
          const mid = (el: Element) => (el.getBoundingClientRect().top + el.getBoundingClientRect().bottom) / 2;
          const words = document.createRange();
          words.selectNodeContents(card.querySelector('h3')!);
          const line = words.getBoundingClientRect();
          return Math.abs((line.top + line.bottom) / 2 - mid(card.querySelector('button[aria-label="Close"]')!));
        });
        expect(level).toBeLessThanOrEqual(4);
        // Each card is a raised tile with no box of its own (std-16, #2325).
        const boxes = await sheet.locator('.hooks-sheet__card').evaluateAll((els) => els.map((el) => { const s = getComputedStyle(el); return s.borderTopWidth === '0px' && s.boxShadow !== 'none'; }));
        expect(boxes).toEqual([true, true, true, true]);
        await drawn(page, '97-G41', size.width, scheme);

        await tap(page, 'The Drowned Harbour');
        const hooks = page.getByRole('dialog', { name: 'The Drowned Harbour' });
        await expect(hooks.getByRole('button', { name: 'Back to Hooks and rumours' })).toBeInViewport();
        await expect(hooks.locator('.open-card__summary')).toHaveText(['Given to the party, Day 1', /^Given to Wren of the Lantern Wardens, Day 1$/, 'Not given']);
        await drawn(page, '97-G42', size.width, scheme);
      });

      // Purpose: 97-G43, the rumours table, as the header says.
      test('97-G43: a rumours table', async ({ page }) => {
        await open(page, '1', scheme);
        await tap(page, /^Saltwick, /);
        const table = page.getByRole('dialog', { name: 'What they say in Saltwick' });
        const rows = table.locator('button.rumours__row');
        await expect(rows).toHaveCount(20);
        const lefts = await rows.locator('.rumours__words').evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().left))).size);
        expect(lefts).toBe(1);
        await expect(table.locator('button .rumours__heard svg')).toHaveCount(2);
        const accent = await colourOf(page, '--accent');
        const muted = await colourOf(page, '--muted');
        expect(await rows.nth(0).locator('.rumours__truth').evaluate((el) => getComputedStyle(el).color)).toBe(accent);
        expect(await rows.nth(4).locator('.rumours__truth').evaluate((el) => getComputedStyle(el).color)).toBe(muted);
        await drawn(page, '97-G43', size.width, scheme);
        await rows.last().scrollIntoViewIfNeeded();
        // Safari stops a scroll on a part of a pixel, so up to a hundredth of the row (less than 1 px) may be out.
        await expect(rows.last()).toBeInViewport({ ratio: 0.99 });
      });

      // Purpose: 97-G44, who hears a rumour, and a hook with all its words, as the header says; telling brings back the
      // table with the row in view.
      test('97-G44: who hears it', async ({ page }) => {
        await open(page, '1', scheme);
        await tap(page, /^Saltwick, /);
        await tap(page, /^17: /);
        const who = page.getByRole('dialog', { name: 'Who hears it?' });
        // No title of its own (Francis, 2026-12-28).
        await expect(who.locator('.dialog__title')).toHaveCount(0);
        const people = who.getByRole('radio');
        await expect(people.first()).toHaveAttribute('aria-checked', 'true');
        const edge = await colourOf(page, '--selected-edge');
        expect(await people.first().evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopColor, s.boxShadow]; })).toEqual([edge, 'none']);
        const widths = await people.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
        if (!phone) expect(widths[0]! / widths[1]!).toBeGreaterThan(1.9);
        await expect(who.locator('.button-primary')).toHaveCount(1);
        await expect(who.locator('.button-primary')).toBeInViewport({ ratio: 1 });
        await drawn(page, '97-G44', size.width, scheme);
        await tap(page, 'Tell the party');
        const row = page.getByRole('button', { name: /^17: .*Heard by the party, Day 1\.$/ });
        await expect(row).toBeInViewport({ ratio: 1 });
        await expect(row).toBeFocused();

        await tap(page, 'Back to Hooks and rumours');
        await tap(page, 'The Drowned Harbour');
        await tap(page, /^1\. /);
        await expect(who.getByRole('button', { name: 'End it for the party' })).toBeVisible();
        await drawn(page, '97-G44-hook', size.width, scheme);
      });

      // Purpose: End says so on the row and in a toast with Undo, and the focus stays in the sheet, on the list, though the
      // button it stood on has gone; Undo brings End back.
      test('ending a hook, and Undo', async ({ page }) => {
        await open(page, '1', scheme);
        await tap(page, 'The Drowned Harbour');
        await tap(page, /^1\. /);
        const who = page.getByRole('dialog', { name: 'Who hears it?' });
        await tap(page, 'End it for the party');
        // The pointer on the message holds it for as long as the checks take.
        await page.locator('.toast').hover();
        await expect(who.getByText('Ended', { exact: true })).toBeVisible();
        await expect(who.getByRole('list', { name: 'Who has it already' })).toBeFocused();
        const undo = page.getByRole('button', { name: 'Undo' });
        await expect(undo).toBeInViewport({ ratio: 1 });
        // The message never stands over the row it speaks of, nor over Tell.
        await settled(page);
        const boxes = await Promise.all([page.locator('.toast'), who.getByRole('list', { name: 'Who has it already' }), who.locator('.button-primary')].map((part) => part.boundingBox()));
        const [toast, told, tell] = boxes.map((box) => ({ top: box!.y, bottom: box!.y + box!.height }));
        for (const part of [told!, tell!]) expect(toast!.bottom <= part.top || toast!.top >= part.bottom).toBe(true);
        await drawn(page, '97-G44-ended', size.width, scheme);
        await undo.click();
        await expect(who.getByRole('button', { name: 'End it for the party' })).toBeVisible();
      });

      // Purpose: a read that fails is said in words with Try again, and never as "no hooks".
      test('a failed read', async ({ page }) => {
        await open(page, 'unread', scheme);
        await expect(page.getByRole('dialog').getByText(/^Couldn’t read the hooks and rumours/)).toBeVisible();
        await expect(page.getByText(/has no hooks/)).toHaveCount(0);
        await expect(page.getByRole('dialog').getByRole('button', { name: 'Try again' })).toBeInViewport({ ratio: 1 });
        await drawn(page, '97-G41-unread', size.width, scheme);
      });

      // Purpose: very long names and words wrap in every step, a die of 1000 keeps its column, and a refusal is said in a
      // pop-up from the button, whole on the screen.
      test('messy: long names and words, a die of 1000, a refusal', async ({ page }) => {
        await open(page, 'messy', scheme);
        await drawn(page, '97-G41-messy', size.width, scheme);
        await tap(page, /^The Long Drowning/);
        await drawn(page, '97-G42-messy', size.width, scheme);
        await tap(page, /^1\. The reeve/);
        await drawn(page, '97-G44-hook-messy', size.width, scheme);
        await tap(page, 'Tell the party');
        const refusal = page.getByRole('status').filter({ hasText: 'the party already has it' });
        await expect(refusal).toBeInViewport({ ratio: 1 });
        await drawn(page, '97-G44-refused', size.width, scheme);
        // The first tap closes the pop-up and does nothing else (92-8); the next one goes back.
        const close = page.getByRole('dialog', { name: 'Who hears it?' }).getByRole('button', { name: 'Close' });
        await close.click();
        await expect(refusal).toHaveCount(0);
        await close.click();
        await tap(page, 'Back to Hooks and rumours');
        await tap(page, /^The harbour office of the Seventh Sluice at Saltwick Stair/);
        const [range, words] = await page.locator('button.rumours__row').first().evaluate((el) => [el.children[0]!.getBoundingClientRect(), el.children[2]!.getBoundingClientRect()].map(({ left, right }) => ({ left, right })));
        expect(range!.right).toBeLessThanOrEqual(words!.left);
        await drawn(page, '97-G43-messy', size.width, scheme);
      });

      // Purpose (#2087): while the party is at no place of the setting rules', their section is folded: its heading alone,
      // below the adventures', is the control, at least 44 px high, in the headings' look; a tap opens it, another folds it.
      test('the setting rules folded, the party elsewhere', async ({ page }) => {
        await open(page, 'setting', scheme);
        const sheet = page.getByRole('dialog');
        const fold = sheet.getByRole('button', { name: 'Setting rules' });
        await fold.scrollIntoViewIfNeeded();
        await expect(fold).toHaveAttribute('aria-expanded', 'false');
        await expect(sheet.locator('.open-card')).toHaveCount(4);
        expect((await fold.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const looks = await sheet.getByRole('heading').evaluateAll((els) =>
          els.map((el) => {
            const words = getComputedStyle(el.querySelector('button') ?? el);
            return [words.color, words.fontSize, words.fontWeight, words.fontFamily, words.textTransform].join(' ');
          }),
        );
        expect(looks).toHaveLength(3);
        expect(new Set(looks).size).toBe(1);
        await drawn(page, '97-G41-setting-folded', size.width, scheme);
        await fold.click();
        await expect(fold).toHaveAttribute('aria-expanded', 'true');
        await expect(sheet.locator('.open-card')).toHaveCount(7);
        await fold.click();
        await expect(sheet.locator('.open-card')).toHaveCount(4);
      });

      // Purpose (#2087): the party at a place one of the setting rules' tables is heard at, their section starts open below
      // the adventures', its rows as the adventures'; the last row is reached by scrolling, and a hook of theirs opens as
      // an adventure's does.
      test('the setting rules, below the adventures', async ({ page }) => {
        await open(page, 'setting-here', scheme);
        const sheet = page.getByRole('dialog');
        const headings = sheet.getByRole('heading');
        await expect(headings).toHaveText(['Adventure hooks', 'Rumours', 'Setting rules']);
        await expect(sheet.locator('.open-card__title')).toHaveText(['The Drowned Harbour', 'The Lamp-keepers’ Feud', 'Saltwick', 'Saltwick Island', 'The Lantern Coast', 'The Reed Country', 'Talk of the road']);
        await expect(sheet.getByRole('button', { name: 'Setting rules' })).toHaveAttribute('aria-expanded', 'true');
        await drawn(page, '97-G41-setting',size.width, scheme);
        await sheet.locator('.open-card').last().scrollIntoViewIfNeeded();
        // As at the table's last row above: Safari stops a scroll on a part of a pixel.
        await expect(sheet.locator('.open-card').last()).toBeInViewport({ ratio: 0.99 });
        await drawn(page, '97-G41-setting-end', size.width, scheme);
        await tap(page, /^The Lantern Coast$/);
        await expect(page.getByRole('dialog', { name: 'The Lantern Coast' }).locator('.open-card__title')).toHaveText(['1. The reed cutters have stopped work', '2. A toll nobody set']);
      });

      // Purpose (#2087): the older Calls to adventure, on the card of a place where a hook's giver is, lists the setting
      // rules under their own heading below the adventures.
      test('the older Calls to adventure: the setting rules, below the adventures', async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto('/layout.html?as=gm&placePage=wreck&session=running&hooksRumours=setting-giver');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await page.getByRole('button', { name: /^Calls to adventure/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Calls to adventure' });
        await expect(sheet.getByRole('heading', { level: 3 })).toHaveText(['Adventures', 'Setting rules']);
        await expect(sheet.getByRole('group', { name: 'Setting rules' }).getByRole('button', { name: /^The Lantern Coast, 0 of 2 sent/ })).toBeInViewport({ ratio: 1 });
        await page.evaluate(() => document.fonts.ready);
        await drawn(page, '03-10-setting', size.width, scheme);
      });

      // Purpose: with no hooks and no rumours the sheet says so, and nothing else.
      test('nothing to tell', async ({ page }) => {
        await open(page, 'none', scheme);
        await expect(page.getByText('This campaign has no hooks and no rumours.')).toBeVisible();
        await drawn(page, '97-G41-none', size.width, scheme);
      });

      // Purpose: the ⋯ menu has the row, its icon at the left of its words, and the open menu keeps the page's rules.
      test('the row in the ⋯ menu', async ({ page }) => {
        await open(page, '1', scheme);
        await tap(page, 'Close');
        await page.getByRole('button', { name: 'Time options' }).click();
        const row = page.getByText('Hooks and rumours', { exact: true });
        // On a phone the menu is taller than the screen, and scrolls to it.
        await row.scrollIntoViewIfNeeded();
        await expect(row).toBeInViewport({ ratio: 1 });
        await settled(page);
        const [icon, words] = await row.evaluate((element) => {
          const range = document.createRange();
          range.selectNode([...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)!);
          const picture = element.closest('button, [role="menuitem"]')!.querySelector('svg')!.getBoundingClientRect();
          return [{ right: picture.right, middle: (picture.top + picture.bottom) / 2 }, { left: range.getBoundingClientRect().left, middle: (range.getBoundingClientRect().top + range.getBoundingClientRect().bottom) / 2 }];
        });
        expect(icon!.right).toBeLessThan(words!.left!);
        expect(Math.abs(icon!.middle - words!.middle)).toBeLessThanOrEqual(2);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1685-menu-${size.width}-${scheme}.png` });
      });
    });
  }
}
