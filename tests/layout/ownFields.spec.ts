// A setting's own fields in the standard look (#2483; no mockup: approved shared parts, page 105 and ds-1c), in a real
// browser, at the four places that draw them. What it checks, in plain words:
//   * a Yes/No is the toggle, its whole row 44 px high; a number stands between − and +, 56 by 48 px, a year in a box;
//   * the name of a field and the control under it stay whole beside a long name, at 375 px and with Larger text;
//   * a tap on + over words says why, beside the button.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light', larger: false },
  { width: 1180, height: 820, scheme: 'dark', larger: false },
  { width: 375, height: 812, scheme: 'light', larger: false },
  { width: 375, height: 812, scheme: 'dark', larger: false },
  { width: 1180, height: 820, scheme: 'light', larger: true },
  { width: 375, height: 812, scheme: 'light', larger: true },
] as const;

const KIN = 'Kin still living beyond the Saltwick breakwater';
const LAMP = 'Carries a lamp for the drowned bells of the Lower Causeway';

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }).click();
const box = async (at: Locator) => (await at.boundingBox())!;

async function toCensus(page: Page, extra = '') {
  await page.goto(`/layout.html?as=new&creation=full&ownFields=long${extra}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
}

/** Guided creation on Who they are. */
async function toWho(page: Page, extra = '') {
  await toCensus(page, extra);
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling');
  await tap(page, 'Next');
  for (const [name, value] of [['Lore', '13'], ['Wit', '10'], ['Grit', '13']] as const) await page.getByLabel(name, { exact: true }).fill(value);
  await tap(page, 'Next');
  await pick(page, 'Stone kin');
  await pick(page, 'Reed Witch');
  await tap(page, 'Decide later');
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('Adjust scores');
  await tap(page, 'Next');
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('Who they are');
}

async function toPlayer(page: Page, extra = '') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&new=player&p1=1&ownFields=long${extra}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
}

/** The toggle's row is a 44 px target; − and + are 56 by 48, on one line with the number, inside the page. */
async function sizes(page: Page, width: number) {
  // None in the number's pop-up and in the book's Figures.
  for (const toggle of await allOf(page.getByRole('switch', { name: LAMP }), { atLeast: 0 })) expect((await box(toggle)).height).toBeGreaterThanOrEqual(44);
  if ((await page.getByRole('textbox', { name: KIN }).count()) === 0) return;
  const [less, number, more] = [await box(page.getByRole('button', { name: `Lower ${KIN}` })), await box(page.getByRole('textbox', { name: KIN })), await box(page.getByRole('button', { name: `Raise ${KIN}` }))];
  for (const end of [less, more]) expect([Math.round(end.width), Math.round(end.height)]).toEqual([56, 48]);
  expect([less.y, more.y]).toEqual([number.y, number.y]);
  expect(number.width).toBeGreaterThanOrEqual(72);
  expect(more.x + more.width).toBeLessThanOrEqual(width);
}

async function checked(page: Page, name: string, width: number, fullPage = true) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.evaluate(() => document.fonts.ready);
  // From the top: a whole page taken half scrolled has its sticky row over the middle.
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });
  await sizes(page, width);
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const { width, height, scheme, larger } of VIEWS) {
  const at = `${width}-${scheme}${larger ? '-larger' : ''}`;
  test.describe(`a setting's own fields at ${at}`, () => {
    test.beforeEach(async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width, height });
      await page.addInitScript(([theme, size]) => {
        localStorage.setItem('grimoire.theme', theme!);
        if (size) localStorage.setItem('grimoire.textSize', size);
      }, [scheme, larger ? 'larger' : ''] as const);
    });

    // Purpose: in creation's tiles the pill fits half a row, and the toggle takes the height of the tile beside it.
    test('Who they are', async ({ page }) => {
      await toWho(page);
      await page.getByRole('switch', { name: LAMP }).click();
      await tap(page, `Raise ${KIN}`);
      await expect(page.getByRole('textbox', { name: KIN })).toHaveValue('1');
      await checked(page, `own-fields-who-${at}`, width);
      await page.getByRole('textbox', { name: KIN }).fill('many');
      await tap(page, `Raise ${KIN}`);
      await expect(page.getByText(`${KIN} must be a whole number (it can be negative).`)).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/own-fields-who-refused-${at}.png` });
    });

    // Purpose: a Yes/No with an explanation has its ⓘ right after the name, a target of its own that opens the words and
    // leaves the toggle as it was (#2403).
    test('a Yes/No with an ⓘ', async ({ page }) => {
      await toWho(page, '&literate=yesno');
      const toggle = page.getByRole('switch', { name: 'Literacy' });
      const about = page.getByRole('button', { name: 'About Literacy' });
      const [name, info, control] = [await box(page.getByText('Literacy', { exact: true })), await box(about), await box(toggle)];
      expect(Math.min(info.width, info.height)).toBeGreaterThanOrEqual(44);
      expect(control.height).toBeGreaterThanOrEqual(44);
      expect(info.x - (name.x + name.width)).toBeLessThanOrEqual(12);
      expect(control.x).toBeGreaterThanOrEqual(info.x + info.width);
      await checked(page, `own-fields-about-${at}`, width);
      await about.click();
      await expect(page.getByRole('dialog', { name: 'Literacy' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
    });

    // Purpose: Freeform draws the same two controls, a name over each number and beside each toggle.
    test('Freeform', async ({ page }) => {
      await toCensus(page);
      await page.getByRole('button', { name: /^Freeform/ }).click();
      await page.getByRole('switch', { name: LAMP }).click();
      await tap(page, `Lower ${KIN}`);
      await expect(page.getByRole('textbox', { name: KIN })).toHaveValue('-1');
      await checked(page, `own-fields-freeform-${at}`, width);
    });

    // Purpose: the full sheet's edit pop-up holds one field: the number, the toggle, and a year in a plain box.
    test('the edit pop-up', async ({ page }) => {
      await toPlayer(page);
      await openFullSheetFromMenu(page);
      await tap(page, 'Edit');
      for (const [name, part] of [[KIN, 'number'], [LAMP, 'toggle'], ['Year of birth', 'year']] as const) {
        await page.getByRole('button', { name: new RegExp(`^${name}:`) }).click();
        const sheet = page.getByRole('dialog', { name });
        await expect(sheet).toBeVisible();
        await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
        await expect(sheet.locator('.stepper')).toHaveCount(part === 'number' ? 1 : 0);
        await checked(page, `own-fields-popup-${part}-${at}`, width, false);
        await sheet.getByRole('button', { name: 'Close' }).click();
      }
    });

    // Purpose: the Edit book draws them in its parts: the numbers under Figures, the toggle under Background.
    test('the Edit book', async ({ page }) => {
      await toPlayer(page);
      await tap(page, 'Character options');
      await tap(page, 'Edit');
      const book = page.getByRole('dialog', { name: 'Edit' });
      for (const part of ['Figures', 'Background'] as const) {
        const back = book.getByRole('button', { name: 'Back to Edit' });
        if (await back.isVisible()) await back.click();
        await book.getByRole('button', { name: part, exact: true }).click();
        const own = part === 'Figures' ? page.getByRole('textbox', { name: KIN }) : page.getByRole('switch', { name: LAMP });
        await own.scrollIntoViewIfNeeded();
        await expect(own).toBeInViewport();
        await checked(page, `own-fields-book-${part.toLowerCase()}-${at}`, width, false);
      }
    });
  });
}
