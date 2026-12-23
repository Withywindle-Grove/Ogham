// The Pack tab's two picks (LR-5, #1026; page 85, approved 2026-12-10), in a real browser on the gallery's `pack-picks`
// section, at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * J2, the track (pt-38; 85-J): the buttons stand on the track with no fill of their own, each a 44 px target, one
//     height; the chosen one is raised on its own face, its words in the track's chosen colour;
//   * a ✓ follows each chosen button only where several can be chosen, never in a choice of one;
//   * long words and a big count are never cut (they make the list);
//   * K1 Rose, the leaving fill (pt-39; 85-K): Give, Use and Drop take its fill and edge; a plain button keeps the
//     button fill;
//   * every other group but a sheet's tabs keeps la-4's look (the button fill on each button, no track).
// The whole gallery's pictures and accessibility checks are gallery.spec.ts's.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const specimen = (page: Page, caption: string) =>
  page.locator('#pack-picks .gallery__specimen').filter({ has: page.getByText(caption, { exact: true }) });

/** A colour token as the browser draws it on a background (rgb), to compare with a computed style. */
const token = (page: Page, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('div');
    probe.style.background = `var(${n})`;
    document.body.append(probe);
    const drawn = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return drawn;
  }, name);

const style = (page: Page, caption: string, name: string) =>
  specimen(page, caption)
    .getByRole('button', { name, exact: true })
    .evaluate((b) => {
      const s = getComputedStyle(b);
      return { background: s.backgroundColor, color: s.color, shadow: s.boxShadow, border: s.borderTopColor, after: getComputedStyle(b, '::after').content };
    });

const ONE = 'J2: the track, a choice of one';
const SEVERAL = 'J2: a choice of several, a ✓ on each chosen one';
const LONG = 'J2: long words and a big count: the list';
const LEAVING = 'K1 Rose: the leaving fill, beside the Selected wash and a plain button';

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`the Pack tab's picks (${size.name}, ${theme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test.beforeEach(async ({ page }) => {
        await page.goto(`/gallery.html?theme=${theme}`);
        await page.locator('#pack-picks').scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
      });

      // Purpose: on the track the buttons have no fill of their own, share one height and are 44 px targets; the chosen
      // one stands on its raised face with its words in the chosen colour.
      test('J2: the track and the chosen one raised', async ({ page }) => {
        const group = specimen(page, ONE).locator('.button-group');
        expect(await group.evaluate((el) => el.classList.contains('button-group--track'))).toBe(true);
        expect(await group.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await token(page, '--track'));
        const boxes = await Promise.all((await group.locator('button').all()).map(async (b) => (await b.boundingBox())!));
        for (const b of boxes) {
          expect(b.height).toBeGreaterThanOrEqual(44);
          expect(b.width).toBeGreaterThanOrEqual(44);
          expect(Math.abs(b.height - boxes[0]!.height)).toBeLessThanOrEqual(0.5);
        }
        const chosen = await style(page, ONE, 'All');
        expect(chosen.background).toBe(await token(page, '--track-chosen'));
        expect(chosen.color).toBe(await token(page, '--track-chosen-text'));
        expect(chosen.shadow).not.toBe('none');
        const other = await style(page, ONE, 'Gear');
        expect(other.background).toBe('rgba(0, 0, 0, 0)');
        expect(other.color).toBe(await token(page, '--ink'));
        expect(other.shadow).toBe('none');
      });

      // Purpose: a tap chooses another; the raised face moves to it.
      test('J2: a tap moves the chosen one', async ({ page }) => {
        await specimen(page, ONE).getByRole('button', { name: 'Weapons', exact: true }).click();
        expect((await style(page, ONE, 'Weapons')).background).toBe(await token(page, '--track-chosen'));
        expect((await style(page, ONE, 'All')).background).toBe('rgba(0, 0, 0, 0)');
      });

      // Purpose: a ✓ follows each chosen one only where several can be chosen.
      test('J2: a ✓ only where several can be chosen', async ({ page }) => {
        for (const name of ['Wenna', 'Tamsin', 'Orrin']) expect((await style(page, SEVERAL, name)).after).toContain('✓');
        expect((await style(page, SEVERAL, 'Pell')).after).toBe('none');
        for (const name of ['All', 'Gear', 'Weapons', 'Armour']) expect((await style(page, ONE, name)).after).toBe('none');
      });

      // Purpose: no button's words are cut on the track; words too long for one row make the list.
      test('J2: nothing cut, long words make the list', async ({ page }) => {
        const cut = await page.locator('#pack-picks .button-group button').evaluateAll((all) =>
          all.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
        );
        expect(cut).toEqual([]);
        // On a tablet the row has room for all three; on a phone the long words make the list.
        if (size.name === 'phone') expect(await specimen(page, LONG).locator('.button-group').evaluate((el) => el.classList.contains('button-group--list'))).toBe(true);
      });

      // Purpose: Give, Use and Drop take K1 Rose's fill and edge; the plain button keeps the button fill.
      test('K1 Rose: the leaving fill', async ({ page }) => {
        const fill = await token(page, '--leaving-fill');
        const edge = await token(page, '--leaving-edge');
        for (const name of ['Give to', 'Use one', 'Drop']) {
          const s = await style(page, LEAVING, name);
          expect(s.background).toBe(fill);
          expect(s.border).toBe(edge);
          const b = (await specimen(page, LEAVING).getByRole('button', { name, exact: true }).boundingBox())!;
          expect(b.height).toBeGreaterThanOrEqual(44);
        }
        expect((await style(page, LEAVING, 'Party stash')).background).toBe(await token(page, '--button-fill'));
      });

      // Purpose: every other group keeps la-4's look: no track, and each button on the button fill. A sheet's tabs (#1742)
      // stand in the same part of the gallery and take the track on purpose, so they are not la-4's.
      test("la-4's groups keep their look", async ({ page }) => {
        const fill = await token(page, '--button-fill');
        const groups = page.locator('#button-group .button-group:not(.button-group--tabs)');
        expect(await groups.evaluateAll((all) => all.filter((g) => g.classList.contains('button-group--track')).length)).toBe(0);
        const backs = await groups.locator('button').evaluateAll((all) => all.map((b) => getComputedStyle(b).backgroundColor));
        expect(backs.length).toBeGreaterThan(0);
        for (const back of backs) expect(back).toBe(fill);
      });

      // Purpose: the frames as named pictures per width and theme, for sitting C beside 85-J (J2) and 85-K (K1).
      test('the pictures', async ({ page }) => {
        for (const [caption, name] of [
          [ONE, '85-J-J2-track'],
          [SEVERAL, '85-J-J2-track-several'],
          [LONG, '85-J-J2-track-long'],
          [LEAVING, '85-K-K1-leaving-fill'],
        ] as const) {
          await specimen(page, caption).screenshot({
            path: `test-results/layout-screens/${name}-${size.width}-${theme}.png`,
            animations: 'disabled',
          });
        }
      });
    });
  }
}
