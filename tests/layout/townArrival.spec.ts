// The arrival in a town (#2252; docs/specs/town.md, TWN6; mockups M103 to M105, approved 2026-12-27; the phone's by
// Claude), in a real browser on the layout page's invented lake town (layoutTownArrival.ts), at 1180, 1440 and 375 px,
// light and dark. What it checks, in plain words:
//   * it covers the whole screen, for the GM with Not now and End expedition at the foot, for a player with no button;
//   * the town's name is one size with its line: a name of 72 characters and one long word hold, and nothing is cut;
//   * at the campaign's first start in the town it is the same screen (#2844);
//   * with no picture the drawn skyline stands there; a picture that comes late moves no word;
//   * the words hold 4.5:1 on a white, a black and a black and white picture, measured on the screen's own dots;
//   * with reduced motion nothing moves;
//   * with a split party End expedition asks first, in a pop-up over the arrival;
//   * a refused Not now says why at its button; it stands over an open pop-up, which is there after it;
//   * from the GM's move to the arrival on the screen is under 1 second on the stand-in;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { ARRIVAL_ART } from '../../src/testing/arrivalPictures.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const PHONE = 375;
const arrival = (page: Page) => page.locator('.arrival');

async function openCampaign(page: Page, query: string) {
  // A player's copy of the picture is read by its link, which only the test can answer.
  await page.route('https://files.example/**', (route) => route.fulfill({ body: ARRIVAL_ART[new URLSearchParams(query).get('arrival')!] ?? '', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
}
async function openArrival(page: Page, query: string) {
  await openCampaign(page, query);
  // The first page of a run is built while it opens.
  await expect(arrival(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.arrival__words')).toContainText(/Day \d/);
}
/** The end of every fade and of the slow move, so that a picture is the same each time. */
const still = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().forEach((a) => {
      if (Number.isFinite(a.effect?.getComputedTiming().endTime as number)) a.finish();
    }),
  );
async function clean(page: Page) {
  const cut = await page.locator('.arrival p, .arrival h1, .arrival button').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
  expect(cut).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 1440, PHONE] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the arrival in a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1440 ? 900 : width === PHONE ? 812 : 820 }, colorScheme: scheme });
      const shot = async (page: Page, name: string) => {
        await still(page);
        await page.screenshot({ path: `test-results/layout-screens/arrival-${name}-${width}-${scheme}.png` });
      };

      // Purpose (M103): the GM's: the picture over the whole screen, the words in the middle, the two answers side by side,
      // one height, equal widths, 8 px apart, the main one at the right.
      test('the GM’s, with the picture', async ({ page }) => {
        await openArrival(page, 'as=gm&arrival=art');
        await expect(page.locator('.arrival__picture--shown')).toBeVisible();
        await expect(page.locator('.arrival__words')).toHaveText('The Pale ShoreSallowmereDay 14, 14 Reedmonth');
        const box = (await arrival(page).boundingBox())!;
        expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, width, page.viewportSize()!.height]);
        const not = (await page.getByRole('button', { name: 'Not now' }).boundingBox())!;
        const end = (await page.getByRole('button', { name: 'End expedition' }).boundingBox())!;
        expect(not.y).toBe(end.y);
        expect([not.height, end.height]).toEqual([56, 56]);
        expect(Math.abs(not.width - end.width)).toBeLessThan(1);
        expect(Math.abs(end.x - (not.x + not.width) - 8)).toBeLessThan(1);
        await shot(page, 'gm-art');
        await clean(page);
      });

      // Purpose (M104): a player's: the same words at the same height, and no button to be seen; a tap closes it.
      test('a player’s, closed by a tap', async ({ page }) => {
        await openArrival(page, 'as=gm&arrival=skyline');
        const gms = (await page.locator('.arrival__name').boundingBox())!;
        await openArrival(page, 'as=player&arrival=art');
        await expect(page.locator('.arrival__picture--shown')).toBeVisible();
        await expect(page.locator('.arrival__words')).toHaveText('The Pale ShoreSallowmereDay 14, 14 Reedmonth');
        await expect(page.getByRole('button', { name: /Not now|End expedition/ })).toHaveCount(0);
        await expect(page.locator('.arrival__close')).toHaveCSS('opacity', '0');
        await shot(page, 'player-art');
        const mine = (await page.locator('.arrival__name').boundingBox())!;
        expect(Math.abs(mine.y - gms.y)).toBeLessThan(1);
        await clean(page);
        await page.keyboard.press('Tab');
        await expect(page.locator('.arrival__close')).toHaveCSS('opacity', '1');
        await shot(page, 'player-close-focus');
        await page.mouse.click(width / 2, 200);
        await expect(arrival(page)).toHaveCount(0);
      });

      // Purpose (#2844): the campaign's first start in the town: the same screen, for the GM and for a player. A player knows
      // no region yet, so none is named to them.
      test('at the campaign’s first start', async ({ page }) => {
        await openArrival(page, 'as=gm&arrival=art&start=1');
        await expect(page.locator('.arrival__picture--shown')).toBeVisible();
        await expect(page.locator('.arrival__words')).toHaveText('The Pale ShoreSallowmereDay 1, 1 Reedmonth');
        await expect(arrival(page).getByRole('button')).toHaveText(['Not now', 'End expedition']);
        await shot(page, 'gm-first-start');
        await clean(page);
        await openArrival(page, 'as=player&arrival=art&start=1');
        await expect(page.locator('.arrival__picture--shown')).toBeVisible();
        await expect(page.locator('.arrival__words')).toHaveText('SallowmereDay 1, 1 Reedmonth');
        await shot(page, 'player-first-start');
        await clean(page);
      });

      // Purpose (M105): a town with no picture, by its size; one of no known size is drawn as a village.
      test('the skyline', async ({ page }) => {
        await openArrival(page, 'as=gm&arrival=skyline');
        await expect(page.locator('.arrival .skyline')).toBeVisible();
        await shot(page, 'gm-skyline');
        await clean(page);
        await openArrival(page, 'as=player&arrival=skyline&size=none&region=none&calendar=none');
        await expect(page.locator('.arrival__words')).toHaveText('SallowmereDay 14');
        await shot(page, 'player-skyline-no-size');
        await clean(page);
      });

      // Purpose (06, "Self-review"; messy data): a name of 72 characters with a long region, and a name of one long word.
      test('long names', async ({ page }) => {
        await openArrival(page, 'as=gm&arrival=art&name=long');
        await expect(page.locator('.arrival__picture--shown')).toBeVisible();
        await shot(page, 'gm-long');
        await clean(page);
        await openArrival(page, 'as=player&arrival=skyline&name=word');
        const name = page.locator('.arrival__name');
        expect(await name.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))).toBe(1);
        await shot(page, 'player-word');
        await clean(page);
      });

      // Purpose (criterion 6): the words hold 4.5:1 on any picture: the lightest dot round each line's words, with the words
      // made clear, against the words' own colour.
      test('words on a light, a dark and a busy picture', async ({ page }) => {
        for (const art of ['light', 'busy', 'dark']) {
          await openArrival(page, `as=gm&arrival=${art}`);
          await expect(page.locator('.arrival__picture--shown')).toBeVisible();
          await shot(page, `gm-on-${art}`);
          const lines = await page.locator('.arrival__line, .arrival__name, .arrival__buttons button').evaluateAll((els) =>
            els.map((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const { x, y, width: w, height } = range.getBoundingClientRect();
              return { words: el.textContent, colour: getComputedStyle(el).color, clip: { x, y, width: w, height } };
            }),
          );
          await page.addStyleTag({ content: '.arrival :is(p, h1, button) { color: transparent !important; text-shadow: none !important; } .arrival button svg { visibility: hidden; }' });
          for (const line of lines) {
            const dots = (await page.screenshot({ clip: line.clip })).toString('base64');
            const ratio = await page.evaluate(
              async ([png, colour]) => {
                const image = new Image();
                image.src = `data:image/png;base64,${png}`;
                await image.decode();
                const canvas = document.createElement('canvas');
                [canvas.width, canvas.height] = [image.width, image.height];
                const paint = canvas.getContext('2d')!;
                paint.drawImage(image, 0, 0);
                const light = (rgb: ArrayLike<number>) => [0.2126, 0.7152, 0.0722].reduce((sum, part, i) => sum + part * ((rgb[i]! / 255) <= 0.04045 ? rgb[i]! / 255 / 12.92 : ((rgb[i]! / 255 + 0.055) / 1.055) ** 2.4), 0);
                const { data } = paint.getImageData(0, 0, image.width, image.height);
                let lightest = 0;
                for (let i = 0; i < data.length; i += 4) lightest = Math.max(lightest, light(data.subarray(i, i + 3)));
                return (light(colour!.match(/[\d.]+/g)!.map(Number)) + 0.05) / (lightest + 0.05);
              },
              [dots, line.colour] as const,
            );
            expect(ratio, `${line.words} on ${art}`).toBeGreaterThanOrEqual(4.5);
          }
        }
      });

      // Purpose (criterion 4): the words stand first, over the skyline, and a picture that comes late moves none of them.
      test('a picture that comes late', async ({ page }) => {
        await openArrival(page, 'as=gm&arrival=art&late=1');
        await expect(page.locator('.arrival__picture')).toHaveCount(0);
        await shot(page, 'gm-before-the-picture');
        const places = () => page.locator('.arrival__line, .arrival__name, .arrival__buttons button').evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));
        const before = await places();
        await page.evaluate(() => window.__pictureComes!());
        await expect(page.locator('.arrival__picture--shown')).toBeVisible();
        expect(await places()).toEqual(before);
      });

      // Purpose (twn-87): with a split party End expedition asks first, in a pop-up over the arrival that takes the taps and
      // the keys; Cancel leaves the arrival. Also with a name of 72 characters.
      test('End expedition asks with a split party', async ({ page }) => {
        const ask = page.getByRole('dialog', { name: 'End expedition?' });
        for (const [name, query] of [['gm-asks', 'art'], ['gm-asks-long', 'skyline&name=long']] as const) {
          await openArrival(page, `as=gm&split=1&arrival=${query}`);
          await page.getByRole('button', { name: 'End expedition' }).click();
          await expect(ask.getByText(/^The party is split\. Group 2 also comes to Sallowmere.*\.$/)).toBeVisible();
          await expect.poll(() => ask.evaluate((el) => el.contains(document.activeElement))).toBe(true);
          const [cancel, end] = await Promise.all(['Cancel', 'End expedition'].map(async (words) => (await ask.getByRole('button', { name: words }).boundingBox())!));
          expect([cancel!.height, end!.height]).toEqual([56, 56]);
          expect(Math.abs(cancel!.width - end!.width)).toBeLessThan(1);
          // Side by side, the main one at the right; on a phone the foot stacks, as every pop-up's does, the main one last.
          if (width === PHONE) expect(end!.y).toBeGreaterThan(cancel!.y);
          else expect([end!.y, end!.x > cancel!.x]).toEqual([cancel!.y, true]);
          await shot(page, name);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await ask.getByRole('button', { name: 'Cancel' }).click();
          await expect(ask).toHaveCount(0);
          await expect(arrival(page)).toBeVisible();
        }
      });

      // Purpose: a refused Not now says why from its button, over the arrival, which stays.
      test('Not now refused', async ({ page }) => {
        await openArrival(page, 'as=gm&arrival=skyline&refuse=1');
        await page.getByRole('button', { name: 'Not now' }).click();
        await expect(page.getByText('No answer from the server. Try again.')).toBeVisible();
        await expect(arrival(page)).toBeVisible();
        await shot(page, 'gm-refused');
        await clean(page);
      });
    });
  }
}

// Purpose (criterion 6): with reduced motion all of it stands at once and nothing moves; without it the words fade in and
// the picture comes closer.
for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test.describe(`motion: ${reducedMotion}`, () => {
    test.use({ viewport: { width: 1180, height: 820 } });
    test('moves only where it may', async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await openArrival(page, 'as=gm&arrival=art');
      const moving = await page.evaluate(() => ['.arrival__art', '.arrival__words'].map((part) => getComputedStyle(document.querySelector(part)!).animationName));
      expect(moving).toEqual(reducedMotion === 'reduce' ? ['none', 'none'] : ['arrival-closer', 'arrival-in']);
      const fade = await page.locator('.arrival__picture').evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
      expect(fade > 0).toBe(reducedMotion !== 'reduce');
    });
  });
}

test.describe('as it comes', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  // Purpose (criterion 8): it comes over an open pop-up with words half typed; both are there after it.
  test('over a pop-up with words in it', async ({ page }) => {
    await openCampaign(page, 'as=player&arrival=skyline&wait=1');
    await page.getByRole('button', { name: /^Hit points .* Type a value$/ }).click();
    const field = page.getByRole('dialog', { name: 'Hit points' }).getByRole('spinbutton');
    await field.fill('9');
    await page.evaluate(() => window.__arrive!());
    await expect(arrival(page)).toBeVisible();
    await page.mouse.click(590, 200);
    await expect(arrival(page)).toHaveCount(0);
    await expect(field).toHaveValue('9');
    await expect(field).toBeFocused();
  });

  // Purpose (criterion 7): from the GM's move to the arrival on the screen, for the GM and for a player, on the stand-in.
  for (const as of ['gm', 'player']) {
    test(`within a second (${as})`, async ({ page }) => {
      await openCampaign(page, `as=${as}&arrival=skyline&wait=1`);
      await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const took = await page.evaluate(async () => {
        const start = performance.now();
        const shown = new Promise<number>((done) => {
          const watch = new MutationObserver(() => {
            if (!document.querySelector('.arrival')) return;
            watch.disconnect();
            requestAnimationFrame(() => done(performance.now() - start));
          });
          watch.observe(document.body, { childList: true });
        });
        await window.__arrive!();
        return shown;
      });
      test.info().annotations.push({ type: 'time', description: `${as}: ${Math.round(took)} ms` });
      console.log(`arrival on the stand-in, ${as}: ${Math.round(took)} ms`);
      expect(took).toBeLessThan(1000);
    });
  }
});
