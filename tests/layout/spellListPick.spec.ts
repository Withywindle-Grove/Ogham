// The spell list picked at the top of First spells (cl-4, cl-12; page 63, frames 63-A1 to A6, approved with fixes
// 2026-12-05), in a real browser (?as=new&gear=1&spelllist=1: the Marsh Chaplain casting from a choice of two lists,
// one with a long name). Purposes, in plain words:
//   1. 63-A1: with no list picked, "Your spell list" holds the two lists alone, with no line under them (#1133 R4-56,
//      Francis 2026-12-19: "The spells follow once a list is picked." removed; the foot's hint says it), and the foot
//      says "Pick a spell list first"; nothing runs past the screen, every target is 44 px, and it passes the
//      accessibility check. At 1180 × 820 and 375, light and dark.
//   2. 63-A2: a list picked, its spells follow (the given one, then Pick 2), the same checks.
//   3. 63-A3: the list changed after a spell was picked: the toast names the spell put back (cl-12), with Undo.
//   4. 63-A4: the PC window (1440) keeps the one centred column.
//   5. #2376 (Francis, 2026-12-28: "too small and only runs in a narrow column"; &note=1): the class's note is at the
//      normal reading size, 16 px, and its lines run the width of the group under it.
//   6. #2379 (&later=1): a chaplain made at level 2 rolls a rite and gains one more, two tables in one style, the second
//      with its level in the heading.
// Each frame's picture is saved into layout-screens for sitting C. Every name is invented.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();
const hint = (page: Page) => page.locator('.creation-step__hint');
const LONG = 'Lamp lore of the Lantern Wardens’ Long Night, as the zine’s last issue writes it';

/** Guided creation in The Fen Muster to its spells step, as the Marsh Chaplain (at level 2 with `second`). */
async function toFirstSpells(page: Page, step = 'First spells', second = false) {
  await page.getByRole('button', { name: /The Fen Muster/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  // A one-of-many pick moves on by itself (ct-1); otherwise Next.
  const pick = async (name: string) => {
    const title = await h1(page).textContent();
    await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
    await page.waitForTimeout(150);
    if ((await h1(page).textContent()) === title) await next(page);
  };
  await expect(h1(page)).toHaveText(/^Scores/);
  await next(page);
  await pick('Bog folk');
  await pick('Marsh Chaplain');
  if ((await h1(page).textContent()) === 'Adjust scores') await next(page);
  await expect(h1(page)).toHaveText('Who they are');
  await page.getByLabel('Name').first().fill('Tam');
  if (second) await page.getByRole('button', { name: 'More starting level' }).click();
  await next(page);
  await expect(h1(page)).toHaveText(step);
  // The class pick's Undo toast gone first, so the pictures show the step alone.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}

async function checked(page: Page, shot: string) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const) {
    test(`63-A1 to A3: the spell list's pick, its spells, a change with its toast (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=new&gear=1&spelllist=1');
      await toFirstSpells(page);

      // 63-A1: the pick alone.
      const lists = page.getByRole('group', { name: /^Your spell list/ });
      await expect(lists).toContainText('Pick 1');
      await expect(lists.getByText(LONG)).toBeVisible();
      await expect(page.getByText('The spells follow once a list is picked.')).toHaveCount(0);
      await expect(hint(page)).toHaveText('Pick a spell list first');
      await checked(page, `63-A1-no-list-${size.name}-${scheme}`);

      // 63-A2: Marsh rites picked, its spells follow.
      await page.getByRole('checkbox', { name: 'Pick Marsh rites' }).click();
      await expect(lists).toContainText('1 of 1 picked');
      await page.getByRole('checkbox', { name: 'Pick Mend the Net' }).click();
      await expect(hint(page)).toHaveText('1 spell to go');
      await checked(page, `63-A2-list-picked-${size.name}-${scheme}`);

      // 63-A3: the long list picked instead; the spell picked goes, named in the toast, with Undo.
      await page.getByRole('checkbox', { name: `Pick ${LONG}` }).click();
      await expect(page.locator('.toast')).toContainText(`${LONG} picked. Mend the Net put back.`);
      await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toBeVisible();
      await expect(hint(page)).toHaveText('2 spells to go');
      await checked(page, `63-A3-list-changed-${size.name}-${scheme}`);
    });
  }

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const) {
    test(`#2376: the class's note at reading size, as wide as the group under it (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=new&gear=1&spelllist=1&note=1');
      await toFirstSpells(page);
      await page.getByRole('checkbox', { name: 'Pick Marsh rites' }).click();
      const note = page.getByText(/^Marsh rites: Some folk/);
      await expect(note).toHaveCSS('font-size', '16px');
      const group = (await page.getByRole('group', { name: /^From your class/ }).boundingBox())!;
      // The words' own lines, not the paragraph's box: the longest one ends within a word of the group's edge.
      const widest = await note.evaluate((p) => {
        const range = document.createRange();
        range.selectNodeContents(p.firstChild!);
        return Math.max(...[...range.getClientRects()].map((r) => r.width));
      });
      expect(widest, 'the note fills the column').toBeGreaterThan(group.width - 110);
      await note.scrollIntoViewIfNeeded();
      await checked(page, `2376-rules-text-${size.name}-${scheme}`);
    });
  }

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const) {
    test(`#2379: a later level's rite on the same table as the first roll (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=new&gear=1&spelllist=1&later=1');
      await toFirstSpells(page, 'Magic', true);
      const later = page.getByRole('group', { name: /^Marsh rites: 1 more by level 2/ });
      await expect(page.locator('.book-tap-table')).toHaveCount(2);
      // On the row's number: on a phone the middle of a short row is the ⓘ after its name (#2404).
      const onNumber = { position: { x: 20, y: 20 } };
      await page.getByRole('radio', { name: /Fog Hand/ }).first().click(onNumber);
      await later.getByRole('radio', { name: /Mend the Net/ }).click(onNumber);
      await expect(hint(page)).toHaveText(/^All picked: 2 yours/);
      await later.scrollIntoViewIfNeeded();
      await checked(page, `2379-later-rite-${size.name}-${scheme}`);
    });
  }

for (const scheme of ['light', 'dark'] as const) {
  test(`63-A4: a list picked in a PC window keeps the one centred column (1440, ${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/layout.html?as=new&gear=1&spelllist=1');
    await toFirstSpells(page);
    await page.getByRole('checkbox', { name: 'Pick Marsh rites' }).click();
    await page.getByRole('checkbox', { name: 'Pick Mend the Net' }).click();
    // The column is centred: as much room to its left as to its right.
    const box = (await page.getByRole('group', { name: /^Your spell list/ }).boundingBox())!;
    expect(Math.abs(box.x - (1440 - box.x - box.width)), 'the column centred').toBeLessThan(24);
    await checked(page, `63-A4-list-picked-pc-${scheme}`);
  });
}
