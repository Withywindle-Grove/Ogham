// The Print pop-up of a character's official sheet (PRS5 of docs/specs/print-sheets.md, #1979; frames 101-5 to 101-10,
// on a phone 101-P2 to 101-P7, approved 2026-12-23), in a real browser: the app's own reads, drawing and PDF, on the
// invented Low Marsh sheet and the invented Brannoch (`?print=two|many|nopages`, src/testing/printLayout.tsx). In plain words:
//   1. While the pages are made, two empty pages of the sheet's paper stand there with "Making the pages" (101-6).
//   2. Then the pages show, two side by side on a tablet, with one button, "Print or save" (101-5); it gives a PDF with
//      the character's name. On a phone the next page shows at the edge, and the pages alone slide sideways (101-P2, P3).
//      The heading is the book's red, 24 px.
//   3. A character with more things than the lines hold: a third page shows at the edge (the frames draw no third page).
//   4. The GM's pop-up says what the paper shows (101-8).
//   5. Each thing that can fail has its words: no answer (101-7), no pages in the pack (101-9), a device that can't draw
//      them (101-10); Try again works, and stands only where it can help.
//   6. With no connection, the second open shows the same pages from this device.
//   7. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small, no accessibility fault; at
//      1440, 1180, 1024, 820 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for the pictures beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'wide', width: 1440, height: 900 },
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'small', width: 1024, height: 768 },
  { name: 'upright', width: 820, height: 1180 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const popUp = (page: Page) => page.getByRole('dialog', { name: 'Print' });
const pages = (page: Page) => popUp(page).getByRole('region', { name: 'Pages' }).getByRole('img');
const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

/** Opens the page with the pop-up on it. The portrait's link leads to the invented one. */
async function open(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/testing/printSheet/low-marsh-portrait.png', headers: { 'access-control-allow-origin': '*', 'content-type': 'image/png' } }));
  await page.goto(`/layout.html?print=${query}`);
  await popUp(page).waitFor();
}

/** How the stand-in database answers from now on (src/testing/printLayout.tsx). */
const net = (page: Page, to: 'live' | 'offline') => page.evaluate((next) => (window as unknown as { __printNet: (net: string) => void }).__printNet(next), to);

/** Nothing past the screen, no small target or text, no accessibility fault. */
async function sound(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the Print pop-up (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === 'phone';
      const named = (what: string) => `print-${what}-${size.width}-${scheme}`;

      // Purpose: 1 and 2 above, on every size: the pages take the empty ones' places and the pop-up stays where it is.
      test('makes the pages, then shows them with one button', async ({ page }) => {
        await open(page, 'two&net=held');
        await expect(popUp(page).getByRole('status')).toHaveText('Making the pages');
        await expect(popUp(page).getByRole('button', { name: 'Print or save' })).toHaveCount(0);
        await sound(page);
        await shot(page, named('making'));
        const before = await box(popUp(page));

        await net(page, 'live');
        await expect(pages(page)).toHaveCount(2);
        await expect(pages(page).nth(0)).toHaveAttribute('alt', 'Page 1 of 2, Brannoch’s sheet');
        await expect(popUp(page).getByText('The sheet shows what')).toHaveCount(0);
        const heading = popUp(page).getByRole('heading', { name: 'Print' });
        await expect(heading).toHaveCSS('color', scheme === 'dark' ? 'rgb(233, 135, 124)' : 'rgb(181, 72, 44)');
        await expect(heading).toHaveCSS('font-size', '24px');
        await sound(page);
        await shot(page, named('made'));
        const after = await box(popUp(page));
        expect(after.x).toBeCloseTo(before.x, 0);
        expect(after.width).toBeCloseTo(before.width, 0);

        const [first, second] = [await box(pages(page).nth(0)), await box(pages(page).nth(1))];
        expect(first.width / first.height).toBeCloseTo(210 / 297, 2);
        expect(first.y).toBeCloseTo(second.y, 0);
        expect(first.x).toBeGreaterThanOrEqual(after.x);
        // On a phone the second page is cut at the edge, so a person sees that there is more; else both are whole.
        const edge = after.x + after.width;
        if (phone) {
          expect(second.x).toBeLessThan(edge - 24);
          expect(second.x + second.width).toBeGreaterThan(edge);
        } else expect(second.x + second.width).toBeLessThanOrEqual(edge);
      });

      // Purpose: 3 above: a third page shows at the edge on every size, and only the pages slide sideways.
      test('shows that there is a third page', async ({ page }) => {
        await open(page, 'many');
        await expect(pages(page)).toHaveCount(3);
        await sound(page);
        await shot(page, named('three'));
        const dialog = await box(popUp(page));
        const edge = dialog.x + dialog.width;
        const cut = await box(pages(page).nth(phone ? 1 : 2));
        expect(cut.x).toBeLessThan(edge - 24);
        expect(cut.x + cut.width).toBeGreaterThan(edge);
        const last = pages(page).nth(2);
        await last.scrollIntoViewIfNeeded();
        await expect
          .poll(async () => {
            const { x, width } = await box(last);
            return x + width;
          })
          .toBeLessThanOrEqual(edge);
        expect(await page.evaluate(() => window.scrollX)).toBe(0);
        await shot(page, named('three-end'));
      });

      // Purpose: 4 above.
      test('tells the GM what the paper shows', async ({ page }) => {
        await open(page, 'two&as=gm');
        await expect(pages(page)).toHaveCount(2);
        await expect(popUp(page).getByText('The sheet shows what Sam knows.')).toBeVisible();
        await sound(page);
        await shot(page, named('gm'));
      });

      // Purpose: 5 above, no answer: the words, Try again, and the pages when the answer comes.
      test('says that the sheet did not load, and tries again', async ({ page }) => {
        await open(page, 'two&net=lost');
        await expect(popUp(page).getByRole('alert')).toHaveText('The sheet did not load. Check your connection, then try again.');
        await sound(page);
        await shot(page, named('not-loaded'));
        await net(page, 'live');
        await popUp(page).getByRole('button', { name: 'Try again' }).click();
        await expect(pages(page)).toHaveCount(2);
      });

      // Purpose: 5 above, a setting without its pages: the words only, for trying again can't help.
      test('says that the sheet’s pages are missing', async ({ page }) => {
        await open(page, 'nopages');
        await expect(popUp(page).getByRole('alert')).toHaveText('The sheet’s pages are missing. The GM can import the setting’s .zip again.');
        await expect(popUp(page).getByRole('button', { name: 'Try again' })).toHaveCount(0);
        await sound(page);
        await shot(page, named('no-pages'));
      });

      // Purpose: 5 above, a device that can't draw: its words, and Try again.
      test('says that the pages could not be made', async ({ page }) => {
        await page.addInitScript(() => {
          HTMLCanvasElement.prototype.toBlob = (done) => done(null);
        });
        await open(page, 'two');
        await expect(popUp(page).getByRole('alert')).toHaveText('The pages could not be made. Try again.');
        await expect(popUp(page).getByRole('button', { name: 'Try again' })).toBeVisible();
        await sound(page);
        await shot(page, named('not-made'));
      });
    });
  }
}

test.describe('the Print pop-up’s button and its copy on the device', () => {
  test.use({ viewport: { width: 1180, height: 820 }, reducedMotion: 'reduce' });

  // Purpose: 2 above: a computer gets the PDF as a download, named for the character, and the pop-up stays open.
  test('gives a PDF with the character’s name', async ({ page }) => {
    await open(page, 'two');
    const download = page.waitForEvent('download');
    await popUp(page).getByRole('button', { name: 'Print or save' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('Brannoch.pdf');
    expect(await file.failure()).toBeNull();
    await expect(pages(page)).toHaveCount(2);
  });

  // Purpose: 6 above, on the browser's own store: the same words on the same paper, with every request unanswered. The
  // portrait is not kept on the device, so the first open has none either here (its link gives nothing).
  test('shows the same pages from this device with no connection', async ({ page }) => {
    await open(page, 'two');
    await page.unroute('https://files.example/**');
    await page.route('https://files.example/**', (route) => route.abort());
    await popUp(page).getByRole('button', { name: 'Close' }).click();
    const openAgain = () => page.getByRole('button', { name: 'Print', exact: true }).click();
    const pictures = () =>
      pages(page).evaluateAll((all) =>
        Promise.all(
          all.map(async (img) => {
            const bytes = await (await fetch((img as HTMLImageElement).src)).arrayBuffer();
            return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].join(' ');
          }),
        ),
      );
    await openAgain();
    await expect(pages(page)).toHaveCount(2);
    const online = await pictures();
    await popUp(page).getByRole('button', { name: 'Close' }).click();
    await expect(popUp(page)).toHaveCount(0);

    await net(page, 'offline');
    await openAgain();
    await expect(pages(page)).toHaveCount(2);
    expect(await pictures()).toEqual(online);
  });

  // Purpose: the empty pages are in the browser's own store after a print, and none is left there after a sign-out.
  test('keeps the empty pages on the device until sign-out', async ({ page }) => {
    const kept = () =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open('grimoire-packs');
            request.onerror = () => reject(new Error('no store'));
            request.onsuccess = () => {
              const db = request.result;
              const count = db.transaction('sheetPages', 'readonly').objectStore('sheetPages').count();
              count.onsuccess = () => {
                db.close();
                resolve(count.result);
              };
            };
          }),
      );
    await open(page, 'two');
    await expect(pages(page)).toHaveCount(2);
    await expect.poll(kept).toBe(2);
    await page.evaluate(() => (window as unknown as { __signOut: () => Promise<void> }).__signOut());
    await expect.poll(kept).toBe(0);
  });
});
