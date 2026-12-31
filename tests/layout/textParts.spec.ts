// The section heading, the small name and the error line in a real browser (#2324; page 105, frames 105-5 and 105-5P,
// approved 2026-12-27). No app screen draws the heading or the small name yet, so they are measured in the component
// gallery, as the raised tile was.
// What it checks, in plain words:
//   1. The heading is Bitter bold, 20 px, red (std-23), 24 px above and 8 px below, with no space above the first one; the small
//      name is Alegreya Sans SC, 16 px, ink, its words as written; the error line is 16 px on its band.
//   2. In a pop-up, whose parts already stand apart, the heading has the same 24 and 8 px.
//   3. At the Larger text size too: no word cut or broken, no control under 44 px, no accessibility problem.
//   4. In the app: a town's Sell and a new campaign's Setting rules step say that they could not load, as an alert.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openGallery(page: Page, theme: string, text: 'standard' | 'larger' = 'standard') {
  await page.goto(`/gallery.html?theme=${theme}&size=${text}`);
  await expect(page.locator('#text-parts .section-heading')).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
}

/** A piece's face, size and weight, and its colours beside the tokens they must be. */
const lookOf = (page: Page, selector: string, colour: string) =>
  page
    .locator(`#text-parts ${selector}`)
    .first()
    .evaluate((el, token) => {
      const style = getComputedStyle(el);
      const probe = document.createElement('i');
      probe.style.color = `var(${token})`;
      el.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return { face: style.fontFamily.split(',')[0]!.replace(/["']/g, ''), size: style.fontSize, weight: style.fontWeight, capitals: style.textTransform, colour: style.color === want };
    }, colour);

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`The heading, the small name and the error line (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose 1, and the pictures.
      test('have the frame’s look and space', async ({ page }) => {
        await openGallery(page, scheme);
        expect(await lookOf(page, '.section-heading', '--book-label')).toEqual({ face: 'Bitter', size: '20px', weight: '700', capitals: 'none', colour: true });
        expect(await lookOf(page, '.small-name', '--ink')).toEqual({ face: 'Alegreya Sans SC', size: '16px', weight: '700', capitals: 'none', colour: true });
        expect(await lookOf(page, '.error-line', '--warning')).toEqual({ face: 'Bitter', size: '16px', weight: '400', capitals: 'none', colour: true });
        const specimen = page.locator('#text-parts .gallery__text-parts').first();
        const gaps = await specimen.locator('.section-heading').evaluateAll((els) =>
          els.map((el) => {
            const box = el.getBoundingClientRect();
            const before = el.previousElementSibling?.getBoundingClientRect().bottom ?? el.parentElement!.getBoundingClientRect().top;
            return [Math.round(box.top - before), Math.round(el.nextElementSibling!.getBoundingClientRect().top - box.bottom)];
          }),
        );
        expect(gaps).toEqual([
          [0, 8],
          [24, 8],
        ]);
        await specimen.screenshot({ path: `test-results/layout-screens/text-parts-${size.width}-${scheme}.png` });
      });

      // Purpose 2.
      test('the heading has the same space in a pop-up', async ({ page }) => {
        await openGallery(page, scheme);
        const gaps = await page.evaluate(() => {
          const pop = document.createElement('div');
          pop.className = 'dialog';
          pop.innerHTML = '<div>One boat</div><h3 class="section-heading">Saves</h3><div>Two lanterns</div>';
          document.body.append(pop);
          const [above, heading, below] = [...pop.children].map((el) => el.getBoundingClientRect());
          pop.remove();
          return [Math.round(heading!.top - above!.bottom), Math.round(below!.top - heading!.bottom)];
        });
        expect(gaps).toEqual([24, 8]);
      });

      // Purpose 3.
      test('stay whole at the Larger text size', async ({ page }) => {
        await openGallery(page, scheme, 'larger');
        // An error line with a button holds its words in a part of their own (#2694).
        const broken = await page.locator('#text-parts :is(.section-heading, .small-name, .error-line:not(.error-line--action), .error-line__words)').evaluateAll((els) =>
          els.flatMap((el) => {
            const text = el.firstChild as Text;
            return [...text.data.matchAll(/\S+/g)].filter((word) => {
              const range = document.createRange();
              range.setStart(text, word.index);
              range.setEnd(text, word.index + word[0].length);
              const rects = [...range.getClientRects()];
              return new Set(rects.map((r) => Math.round(r.top))).size > 1 || rects.some((r) => r.right > window.innerWidth);
            }).map(([word]) => word);
          }),
        );
        expect(broken).toEqual([]);
        const low = await page.locator('#text-parts button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).filter((r) => Math.min(r.width, r.height) < 44).length);
        expect(low).toBe(0);
        expect(await accessibilityProblems(page, '#text-parts')).toEqual([]);
        await page.locator('#text-parts .gallery__text-parts').first().screenshot({ path: `test-results/layout-screens/text-parts-larger-${size.width}-${scheme}.png` });
      });

      // Purpose 4.
      test('the two mended lines stand in the app, whole and spoken', async ({ page }) => {
        const fits = async (name: string) => {
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/error-line-${name}-${size.width}-${scheme}.png` });
        };
        await page.goto('/layout.html?as=player&playersTown=3&unread=sell');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Scene');
        await page.getByRole('region', { name: /^In Reedmouth/ }).getByRole('button', { name: 'Sell' }).click();
        await expect(page.getByRole('dialog', { name: 'Sell…' }).getByRole('alert')).toHaveText("Couldn't load your pack. Check your connection and try again.");
        await fits('sell');

        await page.goto(`/layout.html?code=246810&email=${encodeURIComponent('nell@lantern.example')}&unread=library`);
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
        await page.getByLabel('Campaign name').fill('The Heron Road');
        await page.getByRole('button', { name: 'Next: setting rules' }).click();
        await expect(page.getByRole('alert')).toHaveText("Couldn't load your library. You can still go on, and add setting rules later.");
        await fits('library');
      });
    });
  }
}
