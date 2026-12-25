// The new Player tab's level tile and its Experience pop-up (#1842; docs/specs/player-tab.md, PLT9; page 99, 99-P1, P25,
// P26, P34, Q14, Q15, Q20, approved 2026-12-22), the app's own screen on the layout page (`?new=player&p1=…&levelUp=…`),
// in light and dark at five widths. What it checks, in plain words:
//   1. Quiet, blue and gold look as page 99 draws them: the bar or the coloured edge, and a glow that stands still under
//      reduced motion and breathes without it.
//   2. The tile opens Experience, the needs, or the level-up preview; the needs' experience row opens Experience.
//   3. Long names, 0 and 999,999 and larger text keep inside the screen: no sideways scroll, targets of 44 px, nothing
//      cut, axe clean. Each is saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

const tile = (page: Page) => page.locator('.player-page__level .level-tile');

async function openPage(page: Page, query: string, look: 'quiet' | 'waits' | 'ready' | 'still') {
  await page.goto(`/layout.html?as=player&new=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator(`.player-page__level .level-tile--${look}`)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const picture = (name: string) => ({ path: `test-results/layout-screens/${name}.png` });

/** The page with the tile in view, saved. */
async function save(page: Page, name: string) {
  await tile(page).scrollIntoViewIfNeeded();
  await page.screenshot(picture(name));
}

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** The glow's own animation name, and the edge's colour beside the token's. */
const glow = (page: Page) =>
  tile(page).evaluate((el) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--level-tone)';
    el.append(probe);
    const tone = getComputedStyle(probe).color;
    probe.remove();
    return { moves: getComputedStyle(el, '::after').animationName, edge: getComputedStyle(el).boxShadow.includes(tone), bar: getComputedStyle(el.querySelector('.level-tile__fill')!).backgroundColor === tone };
  });

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;

    test.describe(`the level tile (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2: not enough experience: the figures and the bar, and Experience behind the tap with every row.
      test('quiet, and Experience', async ({ page }) => {
        await openPage(page, 'p1=1&partyXp=1&lastShare=1', 'quiet');
        await expect(tile(page)).toContainText('3,400 of 6,000 experience');
        const [bar, fill] = [(await page.locator('.level-tile__bar').boundingBox())!, (await page.locator('.level-tile__fill').boundingBox())!];
        expect(fill.width / bar.width).toBeGreaterThan(0.05);
        expect(fill.width).toBeLessThan(bar.width);
        await save(page, `level-tile-quiet-${at}`);
        await clean(page);
        await tile(page).click();
        const pop = page.getByRole('dialog', { name: 'Experience' });
        await expect(pop).toContainText('Not shared out yet');
        await page.screenshot(picture(`level-tile-experience-${at}`));
        await clean(page);
        await pop.getByRole('button', { name: /^Your share/ }).click();
        await expect(page.getByRole('dialog', { name: /77 XP$/ })).toBeVisible();
        await page.screenshot(picture(`level-tile-where-from-${at}`));
        await clean(page);
      });

      // Purpose 1, 2: blue, the needs behind it, and Experience over them from the experience row.
      test('blue, the needs, and Experience over them', async ({ page }) => {
        await openPage(page, 'p1=1&levelUp=gated&partyXp=1', 'waits');
        await expect(tile(page)).toContainText('Level 4 waits');
        expect(await glow(page)).toEqual({ moves: 'none', edge: true, bar: true });
        await save(page, `level-tile-blue-${at}`);
        await clean(page);
        await tile(page).click();
        const needs = page.getByRole('dialog', { name: 'Level 4 waits' });
        const row = needs.getByRole('button', { name: /: open Experience$/ });
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot(picture(`level-tile-needs-${at}`));
        await clean(page);
        await row.click();
        await expect(page.getByRole('dialog', { name: 'Experience' })).toBeVisible();
        await page.screenshot(picture(`level-tile-needs-experience-${at}`));
        await clean(page);
      });

      // Purpose 1, 2: gold, the preview behind it.
      test('gold, and the level-up preview', async ({ page }) => {
        await openPage(page, 'p1=1&levelUp=ready&partyXp=1', 'ready');
        await expect(tile(page)).toContainText('Level up');
        expect(await glow(page)).toEqual({ moves: 'none', edge: true, bar: true });
        await save(page, `level-tile-gold-${at}`);
        await clean(page);
        await tile(page).click();
        await expect(page.getByRole('dialog', { name: /reaches level 4$/ })).toBeVisible();
      });

      // Purpose 1, 2: a training under way: its week on the tile, and the experience row in its pop-up.
      test('a training under way', async ({ page }) => {
        await openPage(page, 'p1=1&levelUp=downtime&training=running', 'waits');
        await expect(tile(page)).toContainText('Training, week 1 of 3');
        await tile(page).click();
        await expect(page.getByRole('dialog', { name: 'Training for level 4' }).getByRole('button', { name: /: open Experience$/ })).toBeVisible();
        await page.screenshot(picture(`level-tile-training-${at}`));
        await clean(page);
      });

      // Purpose 3: a long character's name, 999,999 experience, long needs, a long day and place; larger text.
      test('long names and 999,999, in larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'p1=messy&levelUp=messy&partyXp=messy&lastShare=messy', 'waits');
        await save(page, `level-tile-messy-${at}`);
        await clean(page);
        await tile(page).click();
        await page.getByRole('button', { name: /: open Experience$/ }).click();
        await expect(page.getByRole('dialog', { name: 'Experience' })).toBeVisible();
        await page.screenshot(picture(`level-tile-messy-experience-${at}`));
        await clean(page);
      });

      // Purpose 3: no class, so no experience kept: the name and the level, no bar.
      test('no experience kept', async ({ page }) => {
        await openPage(page, 'p1=classless', 'still');
        await expect(page.locator('.level-tile__bar')).toHaveCount(0);
        await save(page, `level-tile-none-${at}`);
        await clean(page);
      });
    });
  }
}

test.describe('the glow with motion', () => {
  test.use({ viewport: SIZES[1], reducedMotion: 'no-preference' });

  // Purpose 1: the glow breathes only where the person hasn't asked for less motion.
  test('breathes, and stands still on the app’s own reduced motion', async ({ page }) => {
    await openPage(page, 'p1=1&levelUp=ready', 'ready');
    expect((await glow(page)).moves).toBe('level-tile-breathe');
    await page.evaluate(() => document.documentElement.setAttribute('data-motion', 'reduced'));
    expect((await glow(page)).moves).toBe('none');
  });
});
