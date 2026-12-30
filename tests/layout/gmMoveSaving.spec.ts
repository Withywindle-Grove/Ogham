// The GM's Scene while a tap shown at once waits for the database, and when it is refused (#2302, #2315; review of PR
// 2338, finding 2), in a real browser on the layout page's invented jetty. No frame draws these states: they are the
// built page and the built pop-up (P-6, "Still saving…"; 92-8). What it checks, in plain words, at 1180 px and 375 px, light and dark:
//   1. A move on its way (that write alone held back, `&net=live` with `window.harnessNet`): the ways on are closed, the
//      new place's name and words stand with no eye, and a tap on Move on says "Still saving…". Once the
//      answer is in, the eyes are there and Move on works again.
//   2. A refused eye on the Region sheet and in Hidden here (`&taps=live` with `window.harnessTaps`): the eye is back as
//      it was, and a pop-up at it says why.
//   3. Everywhere: nothing runs past the screen, no target under 44 px (layoutProblems), and no serious accessibility problem.
//   4. Move on keeps its place while a move is saved and while the new place's map is read (#2345): the map's room
//      stands, empty.
//   5. The marching order's "waiting" tag (#2357), while a lit light waits for the move's read, moves nothing (#2345) and
//      touches no circle, at 820 px too.
// Named pictures go to test-results/layout-screens (2338-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { moveToWreck, openRegion, travelOn } from './gmTiles.ts';

async function openScene(page: Page, more: string) {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&map=added&party=six&ways=1${more}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}

const flag = (page: Page, name: 'harnessNet' | 'harnessTaps', value: string) => page.evaluate(([key, to]) => Object.assign(window, { [key!]: to }), [name, value]);

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's taps on their way (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      const shoot = async (page: Page, name: string) => {
        await page.screenshot({ path: `test-results/layout-screens/2338-${name}-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };

      // Purpose 1.
      test('a move on its way: the new place with no eye, and why a tap waits', async ({ page }) => {
        test.setTimeout(90_000);
        await openScene(page, '&net=live');
        // To the wreck, which has no words of its own, and back to the jetty, which has.
        await moveToWreck(page);
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await travelOn(page);
        const travel = page.getByRole('dialog', { name: 'Move on', exact: true });
        const eyes = page.locator('.place-page__card .eye-toggle');
        await flag(page, 'harnessNet', 'move_between_places');
        await travel.getByRole('button', { name: /^1\. The jetty – rowing/ }).click();
        await expect(travel).toHaveCount(0);
        await expect(page.locator('.place-page__name')).toContainText('The jetty');
        await expect(page.locator('.place-page__card').getByText('Three things on the jetty are worth a look:')).toBeVisible();
        await expect(eyes).toHaveCount(0);
        await shoot(page, 'move-on-its-way');
        const saving = page.getByText('Still saving…');
        await travelOn(page);
        await expect(saving).toBeVisible();
        await shoot(page, 'move-still-saving');
        await page.keyboard.press('Escape');
        await expect(saving).toHaveCount(0);
        await page.evaluate(() => (window as unknown as { harnessRelease: () => void }).harnessRelease());
        await expect(eyes).not.toHaveCount(0);
        await expect(async () => {
          await travelOn(page);
          await expect(travel).toBeVisible({ timeout: 500 });
        }).toPass({ timeout: 15_000 });
      });

      // Purpose 4.
      test('Move on keeps its place from the tap on a way until the new place’s map is read', async ({ page }) => {
        test.setTimeout(90_000);
        // The map's file is served: a map that fails to load says so in words, which take more room than the picture.
        await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
        const picture = page.locator('.map-tile__picture[data-ready]');
        await openScene(page, '&net=live');
        await expect(picture).toBeVisible();
        await moveToWreck(page);
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await expect(picture).toBeVisible();
        await travelOn(page);
        const travel = page.getByRole('dialog', { name: 'Move on', exact: true });
        await flag(page, 'harnessNet', 'move_between_places');
        // Where Move on stands, noted at each frame the browser draws: a jump that lasts one frame counts.
        await page.evaluate(() => {
          const w = window as unknown as { movedTo: number[] };
          w.movedTo = [];
          const look = () => {
            const tile = [...document.querySelectorAll('.scene-page button')].find((b) => b.textContent?.trim() === 'Move on');
            const at = tile ? Math.round(tile.getBoundingClientRect().top + window.scrollY) : -1;
            if (w.movedTo.at(-1) !== at) w.movedTo.push(at);
            requestAnimationFrame(look);
          };
          look();
        });
        const stoodAt = () => page.evaluate(() => (window as unknown as { movedTo: number[] }).movedTo);
        await travel.getByRole('button', { name: /^1\. The jetty – rowing/ }).click();
        await expect(page.locator('.place-page__name')).toContainText('The jetty');
        // The old place's map is not shown under the new name: its room is empty.
        await expect(page.locator('.map-tile')).toHaveCount(1);
        await expect(page.locator('.map-tile')).toBeHidden();
        await shoot(page, 'move-keeps-its-place');
        await page.evaluate(() => (window as unknown as { harnessRelease: () => void }).harnessRelease());
        await expect(page.locator('.place-page__card .eye-toggle')).not.toHaveCount(0);
        await expect(picture).toBeVisible();
        const places = await stoodAt();
        expect(places[0]).toBeGreaterThan(0);
        expect(places).toHaveLength(1);
      });

      /** Taps the first eye of `sheet`, refused: it stands as before, and the pop-up at it says why. */
      const refused = async (page: Page, sheet: Locator, name: string) => {
        const eye = sheet.locator('.eye-toggle').first();
        const before = await eye.getAttribute('aria-checked');
        await flag(page, 'harnessTaps', 'refuse');
        await eye.click();
        await expect(page.getByText("You don't have permission to do that.")).toBeVisible();
        await expect(eye).toHaveAttribute('aria-checked', before!);
        await expect(page.locator('.toast')).toHaveCount(0);
        await shoot(page, name);
      };

      // Purpose 2.
      test('a refused eye on the Region sheet', async ({ page }) => {
        await openScene(page, '&taps=live');
        await refused(page, await openRegion(page, 'Rules'), 'region-eye-refused');
      });

      // Purpose 2.
      test('a refused eye in Hidden here', async ({ page }) => {
        await openScene(page, '&taps=live&outdoors=1&daylight=1&caller=1');
        await page.locator('.place-page__card').getByRole('button', { name: 'Hidden here' }).click();
        await refused(page, page.getByRole('dialog', { name: 'Hidden here' }), 'hidden-eye-refused');
      });
    });
  }
}

// Purpose 5: the tag takes no room, so nothing under it moves, and at every width it stands inside the card, 4 px or more
// from each circle with its flame.
for (const size of [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the "waiting" tag (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      test('Move on keeps its place while the lights wait for the move’s read, and the tag touches no circle', async ({ page }) => {
        test.setTimeout(90_000);
        await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
        await openScene(page, '&net=live');
        await expect(page.locator('.map-tile__picture[data-ready]')).toBeVisible();
        const moveOn = page.getByRole('button', { name: 'Move on', exact: true });
        const stands = async () => Math.round((await moveOn.boundingBox())!.y + (await page.evaluate(() => window.scrollY)));
        const before = await stands();
        await travelOn(page);
        await flag(page, 'harnessNet', 'move_between_places');
        await page.getByRole('dialog', { name: 'Move on', exact: true }).getByRole('button', { name: /^2\. The wreck – rowing/ }).click();
        await expect(page.locator('.place-page__name')).toContainText('The wreck');
        const card = page.locator('.marching');
        const tag = card.getByText('waiting', { exact: true });
        const untagged = await stands();
        await expect(tag).toHaveCount(0);
        // At 820 px the page is one column, and the wreck's card, with no words, is shorter than the jetty's.
        if (size.width !== 820) expect(untagged).toBe(before);
        // The move is saved, and every read after it waits.
        await page.evaluate(() => {
          const w = window as unknown as { harnessRelease: () => void; harnessNet: string };
          w.harnessRelease();
          w.harnessNet = 'hold';
        });
        await expect(tag).toBeVisible();
        expect(await stands()).toBe(untagged);
        const at = (await tag.boundingBox())!;
        const foot = at.y + at.height;
        for (const part of await allOf(card.locator('.party-circle__disc, .party-circle__badge'), { atLeast: 7 })) {
          const c = (await part.boundingBox())!;
          const apart = Math.max(c.y - foot, at.y - (c.y + c.height), at.x - (c.x + c.width), c.x - (at.x + at.width));
          expect(apart, 'the room between the tag and a circle').toBeGreaterThanOrEqual(4);
        }
        // In the card, so clear of what stands round it.
        const edge = (await card.boundingBox())!;
        expect(at.y).toBeGreaterThanOrEqual(edge.y);
        expect(at.x + at.width).toBeLessThanOrEqual(edge.x + edge.width);
        await page.screenshot({ path: `test-results/layout-screens/2338-lights-wait-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.evaluate(() => (window as unknown as { harnessRelease: () => void }).harnessRelease());
        await expect(tag).toHaveCount(0);
        expect(await stands()).toBe(untagged);
      });
    });
  }
}
