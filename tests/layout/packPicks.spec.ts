// The Pack tab's two picks (LR-5, #1026; page 85, approved 2026-12-10), in a real browser on the gallery's `pack-picks`
// section, at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * the types are the row of choices (#2322): a tap moves the raised pill;
//   * long words and a big count are never cut (they make the list);
//   * K1 Rose, the leaving fill (pt-39; 85-K): Give, Use and Drop take its fill and edge; a plain button keeps the
//     button fill;
//   * a group of actions keeps la-4's look (the button fill on each button, no track).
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
      return { background: s.backgroundColor, color: s.color, border: s.borderTopColor };
    });

const ONE = 'The types: a row of choices';
const LONG = 'Long words and a big count: two rows, or the list';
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

      // Purpose: a tap chooses another type; the pill moves to it. (The row's own look: choiceRow.spec.ts.)
      test('the types: a tap moves the chosen one', async ({ page }) => {
        const pill = (name: string) =>
          specimen(page, ONE)
            .getByRole('button', { name, exact: true })
            .evaluate((b) => {
              const s = getComputedStyle(b, '::before');
              return s.content === 'none' ? null : s.backgroundColor;
            });
        const drawn = await token(page, '--choice-pill');
        expect([await pill('All'), await pill('Weapons')]).toEqual([drawn, null]);
        await specimen(page, ONE).getByRole('button', { name: 'Weapons', exact: true }).click();
        expect([await pill('All'), await pill('Weapons')]).toEqual([null, drawn]);
      });

      // Purpose: no button's words are cut; words too long for two rows make the list on a phone.
      test('nothing cut, long words make the list', async ({ page }) => {
        const cut = await page.locator('#pack-picks :is(.button-group, .button-row) button').evaluateAll((all) =>
          all.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
        );
        expect(cut).toEqual([]);
        if (size.name === 'phone') await expect(specimen(page, LONG).locator('.button-row')).toHaveAttribute('data-shape', 'list');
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

      // Purpose: a group of actions keeps la-4's look: no track, and each button on the button fill.
      test("la-4's groups keep their look", async ({ page }) => {
        const fill = await token(page, '--button-fill');
        const groups = page.locator('#button-group .button-group');
        expect(await groups.evaluateAll((all) => all.filter((g) => g.classList.contains('button-group--track')).length)).toBe(0);
        const backs = await groups.locator('button').evaluateAll((all) => all.map((b) => getComputedStyle(b).backgroundColor));
        expect(backs.length).toBeGreaterThan(0);
        for (const back of backs) expect(back).toBe(fill);
      });

      // Purpose: the pieces as named pictures per width and theme, for sitting C; the leaving fill beside 85-K.
      test('the pictures', async ({ page }) => {
        // Three pictures of the whole gallery's page: on a slow CI machine they pass 30 s (31 Dec).
        test.slow();
        for (const [caption, name] of [
          [ONE, 'pack-types'],
          [LONG, 'pack-types-long'],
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
