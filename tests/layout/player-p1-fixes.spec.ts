// The Player screen brought to frame P1 (Francis's approval of 19 Nov 2026 with its fixes; `dec13-fix-p1-departures`), on
// the shared P1-like character (layout.html?as=player&p1=1). Purposes, in plain words:
//   1. On a tablet held sideways ≡ opens the drawer, whose Sections show the three tabs in words, "Player", "Scene",
//      "Pack" (the Menu bar, mpd-2, #1168; the folded menu of mn-1 is retired).
//   2. The tiles' labels are plain case (no small capitals), and the hit points box keeps its small-capitals label.
//   (3 and 4 were of the old page's rows and its Movement card, gone with #1850.)
// The two fixes of the same approval (`dec-13-p1-fixes`):
//   5. (The "Full character sheet" heading's size: the heading left the Player tab, tfr-4; its test went on Francis's yes
//      of 20 Nov 2026.)
//   6. Off the Player screen the Pack tab's row names take the folio heading weight, as page 85 draws them (85-A1), and
//      the full sheet's own page keeps the book's regular weight (opened from the menu's "Full character sheet"; the tab's row is gone, tfr-5), whose bar keeps its page
//      heading.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { openTab } from './playerTabs.ts';

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

test('≡ opens the drawer with the three sections in words (tablet held sideways)', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openPlayer(page);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  await page.locator('.top-row--menu-bar').getByRole('button', { name: 'Menu' }).click();
  const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
  for (const name of ['Player', 'Scene', 'Pack']) await expect(drawer.getByRole('button', { name, exact: true })).toBeVisible();
});

test('the tiles’ labels are plain case; the hit points label keeps its small capitals', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openPlayer(page);
  const variant = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontVariantCaps);
  expect(await variant('.vitals__tiles .stat-tile__label')).toBe('normal');
  expect(await variant('.score-row .stat-tile__label')).toBe('normal');
  expect(await variant('.save-tiles .stat-tile__label')).toBe('normal');
});

// A row's name as it is drawn (the item's, the light's or a list row's), and the weight it is set in, beside the book's
// bold token as read in the same place.
const NAME = '.pack__name, .light-block__name, .list-row__title';
async function nameWeight(row: Locator) {
  const name = row.locator(NAME).first();
  await expect(name).toBeVisible();
  return name.evaluate((el) => {
    const style = getComputedStyle(el);
    return { weight: style.fontWeight, bold: style.getPropertyValue('--weight-book-name').trim(), regular: style.getPropertyValue('--weight-book-text').trim() };
  });
}

test('the Pack tab’s row names are in the folio heading weight, as page 85 draws them; the full sheet’s own page keeps the regular weight', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPlayer(page);
  // The full sheet's own page (from the menu): its bar keeps the page's heading, and its skill rows stay regular.
  await openFullSheetFromMenu(page);
  const skills = page.getByRole('region', { name: 'Skills' });
  await expect(skills).toBeVisible();
  await expect(page.locator('.top-row__title', { hasText: /^Full sheet$/ })).toBeVisible();
  await expect(page.locator('.sheet__pane-title')).toHaveCount(0);
  const onPage = await nameWeight(skills.locator('.list-row').filter({ hasText: /^Hark/ }));
  expect(onPage.weight).toBe(onPage.regular);
  // The Pack tab's rows: the list's folio heading weight, as page 85 draws them (85-A1, approved 2026-12-10; fix B of
  // PR 1053), which replaces page 08's book bold (PK1, PK6; K29) on the Pack tab.
  await page.getByRole('button', { name: /^Back to / }).first().click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await openTab(page, 'Pack');
  // The shown tab's row (the Player tab stays drawn, hidden, with At hand's own: SB-5).
  const knife = page.locator('.pack__item:visible').filter({ hasText: /^Eel knife/ }).first();
  const name = knife.locator(NAME).first();
  await expect(name).toBeVisible();
  const onPack = await name.evaluate((el) => ({ weight: getComputedStyle(el).fontWeight, folio: getComputedStyle(el).getPropertyValue('--weight-folio-heading').trim() }));
  expect(onPack.folio).toBe('600');
  expect(onPack.weight).toBe(onPack.folio);
});

// tf-A5 (the test feedback of 19 Nov 2026, item 11): the experience bar is the experience over the next level's figure,
// as the line beside it reads (P1 and P2 draw 60 % under "2,400 of 4,000"). Brannoch is level 3 with 3,400 of 6,000.
//   7. On the full sheet's own page the bar's filled width matches the line's two numbers, and is never empty above 0
//      experience.
async function barAgainstLine(bar: Locator, line: Locator) {
  const [have, of] = ((await line.innerText()).match(/[\d,]+/g) ?? []).map((n) => Number(n.replace(/,/g, '')));
  const drawn = await bar.evaluate((el) => (el.firstElementChild as HTMLElement).getBoundingClientRect().width / el.clientWidth);
  return { drawn, read: have! / of! };
}

test('the full sheet’s own page: the experience bar fills to the line’s two numbers', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPlayer(page);
  await openFullSheetFromMenu(page);
  const level = page.getByRole('region', { name: 'Level' }).filter({ has: page.locator('.advancement__bar') }).first();
  await expect(level).toBeVisible();
  const line = level.locator('.list-row__sub');
  await expect(line).toHaveText('3,400 of 6,000 experience');
  const { drawn, read } = await barAgainstLine(level.locator('.advancement__bar'), line);
  expect(drawn).toBeGreaterThan(0);
  expect(Math.abs(drawn - read)).toBeLessThanOrEqual(0.01);
});
