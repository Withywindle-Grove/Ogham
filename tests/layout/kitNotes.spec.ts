// A kit's notes on creation's Gear step (cl-5, cl-14; spec creation-loop, ticket #610; page 63, frames 63-B1 to 63-B4,
// approved with fixes 2026-12-05), in a real browser on a phone (375 px) and a tablet held sideways (1180 × 820), in
// light and dark, with a kit whose name is long and whose price is 999. Purposes, in plain words:
//   1. Taken, the Warden's kit's card shows "Note: <notes>" under what it gave, "Note:" in bold, in ink (not muted), at
//      14 px or more (63-B1, B3); the long-named kit wraps and nothing runs past the screen; every target is 44 px and
//      8 px apart, and the page passes the accessibility check.
//   2. The kit's entry from its ⓘ has the "Note" line right after About (63-B2, B4), and still fits.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const NOTE = 'If your class can’t use a spear, take a bog sling in its place.';
const LONG = 'Kit of the Night Ferry across the Drowned Causeway, with every lamp and pole it needs';

/** Guided creation in The Fen Muster to the Gear step. */
async function toGear(page: Page) {
  await page.getByRole('button', { name: /The Fen Muster/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  const h1 = () => page.getByRole('heading', { level: 1 }).first();
  // A one-of-many pick moves on by itself (ct-1); otherwise Next.
  const pick = async (name: string) => {
    const title = await h1().textContent();
    await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
    await page.waitForTimeout(150);
    if ((await h1().textContent()) === title) await page.getByRole('button', { name: 'Next', exact: true }).click();
  };
  await expect(h1()).toHaveText(/^Scores/);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await pick('Bog folk');
  await pick('Lantern Warden');
  if ((await h1().textContent()) === 'Adjust scores') await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1()).toHaveText('Who they are');
  await page.getByLabel('Name').first().fill('Tam');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1()).toHaveText(/^Gear/);
}

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`Gear: a kit's notes on its card once taken and in its entry (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=new&gear=1&kitNotes=1');
      await toGear(page);

      // 63-B2, B4: the entry, the Note line right after About.
      await page.getByRole('button', { name: /^Warden's kit/ }).click();
      const entry = page.getByRole('dialog', { name: "Warden's kit" });
      await expect(entry).toBeVisible();
      const labels = await entry.locator('dt, .book-label').allTextContents();
      expect(labels.slice(0, 2)).toEqual(['About', 'Note']);
      await expect(entry).toContainText(NOTE);
      expect(await fits(page)).toBe(true);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/63-B2-kit-entry-${size.width}-${scheme}.png` });
      await entry.getByRole('button', { name: 'Close' }).first().click();
      await expect(entry).toBeHidden();

      // 63-B1, B3: taken, the note under its lines, in ink.
      await page.getByRole('checkbox', { name: "Pick Warden's kit" }).click();
      const card = page.locator('.pick-row', { has: page.getByRole('button', { name: /^Warden's kit/ }) });
      const note = card.locator('.pick-row__note');
      await expect(note).toHaveText(`Note: ${NOTE}`);
      await expect(note.locator('strong')).toHaveText('Note:');
      const [noteColour, ink, size14] = await note.evaluate((el) => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--ink)';
        el.appendChild(probe);
        const inkColour = getComputedStyle(probe).color;
        probe.remove();
        return [getComputedStyle(el).color, inkColour, parseFloat(getComputedStyle(el).fontSize)];
      });
      expect(noteColour).toBe(ink);
      expect(size14).toBeGreaterThanOrEqual(14);
      // The long-named kit at 999 wraps in its row.
      await expect(page.getByRole('button', { name: new RegExp(`^${LONG}`) })).toBeVisible();
      expect(await fits(page)).toBe(true);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/63-B1-kit-taken-note-${size.width}-${scheme}.png` });
    });
  }
}
