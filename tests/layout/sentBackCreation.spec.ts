// A guided character that the GM sent back, on creation's review (#672; page creation/18), in a real browser, on the
// harness's Tam with the backstory ticked. In plain words:
//   * 18-A1, 18-A2: the GM's note stands first, over the cards; the marked card has its words; the foot has the count,
//     then Back and "Send to the GM" on one row;
//   * 18-B1 to B3: First spells opens from the review with the same note over it, and no step's words are cut;
//   * 18-C1: Send on a part that did not change opens the pop-up, with Fix as its one main button.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 375, height: 812, scheme: 'light' },
  { width: 375, height: 812, scheme: 'dark' },
] as const;
type View = (typeof VIEWS)[number];

async function checked(page: Page, name: string, view: View) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `test-results/layout-screens/672-${name}-${view.width}-${view.scheme}.png` });
  if ((await page.getByRole('dialog').count()) === 0) expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const view of VIEWS) {
  // Purpose: the note, the mark, the foot, a step and the pop-up hold together at each width and in each theme.
  test(`a sent-back character on creation's review (${view.width}, ${view.scheme})`, async ({ page }) => {
    if (view.scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.goto('/layout.html?as=new&creation=full&page124=sentback');
    await page.getByRole('button', { name: /The Fen Census/ }).click();
    await page.getByRole('button', { name: 'Open Tam' }).click();

    const note = page.getByRole('complementary', { name: 'Note from your GM' });
    await expect(note).toContainText('Priya, your GM, today');
    const cards = page.locator('.creation-review__part');
    await expect(page.locator('.creation-review__part--flagged')).toHaveCount(1);
    await expect(page.locator('.creation-review__part--flagged')).toContainText('Your GM asks for a change here');
    const noteBox = (await note.boundingBox())!;
    const firstCard = (await cards.first().boundingBox())!;
    expect(firstCard.y).toBeGreaterThanOrEqual(noteBox.y + noteBox.height);
    // The note is as wide as the two columns of cards under it.
    expect(Math.abs(noteBox.x - firstCard.x)).toBeLessThanOrEqual(1);
    const foot = page.locator('.creation-step__foot');
    await expect(foot).toContainText('1 part marked');
    const send = (await foot.getByRole('button', { name: 'Send to the GM' }).boundingBox())!;
    const back = (await foot.getByRole('button', { name: 'Back', exact: true }).boundingBox())!;
    expect(Math.abs(send.y - back.y)).toBeLessThanOrEqual(1);
    expect(back.x).toBeLessThan(send.x);
    await checked(page, 'review', view);

    await page.getByRole('button', { name: 'Send to the GM' }).click();
    const pop = page.getByRole('dialog', { name: /still to do$/ });
    await expect(pop.getByText('Backstory: your GM asks for a change.')).toBeVisible();
    expect(await pop.locator('.dialog__actions button').allTextContents()).toEqual(['Resend anyway', 'Fix Who they are']);
    expect(await pop.locator('.button-primary').count()).toBe(1);
    await checked(page, 'still-to-do', view);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Change First spells' }).click();
    await expect(page.getByRole('heading', { name: 'First spells' })).toBeVisible();
    await expect(note).toBeVisible();
    await checked(page, 'first-spells', view);
  });
}
