// The map tile (#1669; 97-G1) and the map pop-up (December dec-7 piece 5a; mc-43, mc-43a), in a real browser on the
// layout page's invented harbour (`?mapParts=1`; `loading` and `failed` for those frames). The old map card left with the
// old Scene (#1693). What it checks, in plain words:
//   * the tile is the picture alone at the column's width, with no words and no tools; the pop-up's tools stand in one
//     row, every one 44 px high (one height in a row, p2p-16; page 23, frame LA1);
//   * a tap on the picture opens the pop-up fitted, the whole picture inside its frame, Fit marked;
//   * the figure sits to the left of the two magnifiers; zoom in enlarges the picture past its frame, Fit returns;
//   * on a phone the pop-up is the screen's whole width (a sheet since #1676);
//   * the loading and failed frames show their words and no tools;
//   * the map wanted (5m-2; `wanted`, `sending`, `long`): one row, its title and file, + Map a 44 px target;
//   * nothing scrolls sideways and axe finds no serious problem, in light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openPopup(page: Page) {
  await page.getByRole('button', { name: /show the map whole/ }).click();
  const dialog = page.getByRole('dialog', { name: 'The Drowned Harbour: The map' });
  await dialog.waitFor();
  await expect(dialog.locator('img.map-picture__img[data-ready]')).toBeVisible();
  return dialog;
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the map's parts (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (#1669; 97-G1): the tile is the picture alone at its column's width, cut at the tile's edges, a target of
      // 44 px or more, with no words and no tools, and the page passes the layout and accessibility checks.
      test('the tile: the picture alone, cut at its edges', async ({ page }) => {
        await page.goto('/layout.html?mapParts=1');
        const picture = page.getByRole('button', { name: /show the map whole/ });
        await expect(page.locator('img.map-tile__picture[data-ready]')).toHaveCount(1);
        const tile = page.locator('.map-tile');
        const [p, t, column] = await Promise.all([picture.boundingBox(), tile.boundingBox(), page.locator('.gallery__map-card').boundingBox()]);
        if (!p || !t || !column) throw new Error('not drawn');
        expect(Math.abs(t.width - column.width)).toBeLessThanOrEqual(1);
        expect(p.height).toBeGreaterThanOrEqual(44);
        expect(p.x + p.width).toBeLessThanOrEqual(t.x + t.width + 1);
        expect(p.y + p.height).toBeLessThanOrEqual(t.y + t.height + 1);
        await expect(tile).toHaveText('');
        await expect(tile.getByRole('button')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (p2p-16, ruled 2026-11-18; page 23, frame LA1): the map's tools, in one row over the pop-up's foot (zoom
      // out, zoom in, Fit), measure 44 px high each and start on one line; the eye stands beside the ✕.
      test('the pop-up: every tool in the row measures 44 px high', async ({ page }) => {
        await page.goto('/layout.html?mapParts=1');
        const dialog = await openPopup(page);
        const tools = await dialog.getByRole('group', { name: 'Zoom' }).getByRole('button').evaluateAll((els) =>
          els.map((tool) => {
            const box = tool.getBoundingClientRect();
            return { name: tool.getAttribute('aria-label') ?? tool.textContent ?? '', height: Math.round(box.height), top: Math.round(box.top) };
          }),
        );
        expect(tools.map((t) => t.name)).toEqual(['Zoom out', 'Zoom in', 'Fit']);
        for (const tool of tools) expect(tool, tool.name).toEqual({ name: tool.name, height: 44, top: tools[0]!.top });
        await expect(dialog.locator('.dialog__head .eye-toggle')).toHaveCount(1);
      });

      // Purpose: a tap opens the pop-up fitted, the picture whole inside its frame; zoom in makes it larger than its
      // frame and lifts the Fit mark; Fit brings the whole picture back.
      test('the pop-up: fitted, zoomed, and Fit again', async ({ page }) => {
        await page.goto('/layout.html?mapParts=1');
        const dialog = await openPopup(page);
        const frame = dialog.locator('.map-popup__body .map-picture');
        const img = dialog.locator('img.map-picture__img');
        const fit = dialog.getByRole('button', { name: 'Fit' });
        await expect(fit).toHaveAttribute('aria-pressed', 'true');
        const [f, i] = await Promise.all([frame.boundingBox(), img.boundingBox()]);
        if (!f || !i) throw new Error('not drawn');
        expect(i.x).toBeGreaterThanOrEqual(f.x - 1);
        expect(i.x + i.width).toBeLessThanOrEqual(f.x + f.width + 1);
        expect(i.y + i.height).toBeLessThanOrEqual(f.y + f.height + 1);
        // The figure, then the two magnifiers, then Fit, left to right.
        const xs = await Promise.all([dialog.locator('.map-popup__percent'), dialog.getByRole('button', { name: 'Zoom out' }), dialog.getByRole('button', { name: 'Zoom in' }), fit].map(async (l) => (await l.boundingBox())!.x));
        expect([...xs].sort((a, b) => a - b)).toEqual(xs);
        await dialog.getByRole('button', { name: 'Zoom in' }).click();
        await dialog.getByRole('button', { name: 'Zoom in' }).click();
        await expect(fit).toHaveAttribute('aria-pressed', 'false');
        const zoomed = (await img.boundingBox())!;
        expect(zoomed.width).toBeGreaterThan(i.width * 2);
        await fit.click();
        await expect(fit).toHaveAttribute('aria-pressed', 'true');
        if (size.name === 'phone') {
          const box = (await page.getByRole('dialog').boundingBox())!;
          expect(Math.round(box.width)).toBe(size.width);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: while the picture is on its way the pop-up says so with a still block and no tools; when it fails it
      // says so plainly with Try again.
      test('the pop-up: loading and failed', async ({ page }) => {
        await page.goto('/layout.html?mapParts=loading&open=1');
        await expect(page.getByRole('dialog').getByText('The picture is on its way.')).toBeVisible();
        await expect(page.getByRole('group', { name: 'Zoom' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await page.goto('/layout.html?mapParts=failed&open=1');
        await expect(page.getByRole('dialog').getByText('The map’s picture couldn’t load.')).toBeVisible();
        await expect(page.getByRole('dialog').getByRole('button', { name: 'Try again' })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Zoom' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (dec-7 5m-2, frames 2c and 4d): the map wanted is one row: the title, the file's name under it, and
      // "+ Map" at the right as a 44 px target; while the file is sent the button gives way to one line; a long title
      // and file name wrap inside the row and nothing scrolls sideways.
      test('the map wanted: the title, the file, + Map; sending; long words', async ({ page }) => {
        await page.goto('/layout.html?mapParts=wanted');
        const add = page.getByRole('button', { name: '+ Map' });
        const [title, file, button] = await Promise.all([
          page.getByText('The Drowned Harbour, the harbour chart').boundingBox(),
          page.getByText('harbour-chart.png').boundingBox(),
          add.boundingBox(),
        ]);
        if (!title || !file || !button) throw new Error('not drawn');
        expect(file.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
        expect(button.x).toBeGreaterThan(title.x + title.width - 1);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?mapParts=sending');
        await expect(page.getByRole('status')).toHaveText('Uploading the map…');
        await expect(page.getByRole('button', { name: '+ Map' })).toHaveCount(0);
        await page.goto('/layout.html?mapParts=long');
        expect((await page.getByRole('button', { name: '+ Map' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (re-audit New 2 and its question, 25 Nov): a map the pack brought shows no file-name line, fetching or
      // not; on a phone its "+ Map from the pack" (or the fetching line) goes under the title, so the title keeps to two
      // lines; after a failed fetch "or choose a file" stands under the retry as a 44 px target.
      test("the pack's map row: no file line, under the title on a phone, or choose a file after a failure", async ({ page }) => {
        const phone = size.width < 600;
        for (const state of ['packed', 'fetching', 'fetchFailed'] as const) {
          await page.goto(`/layout.html?mapParts=${state}`);
          const row = page.locator('.map-wanted');
          await expect(row).toBeVisible();
          await expect(row.locator('.map-wanted__file')).toHaveCount(0);
          const title = row.locator('.map-wanted__title');
          const lines = await title.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
          expect(lines).toBeLessThanOrEqual(2);
          const action = state === 'fetching' ? row.getByRole('status') : row.getByRole('button', { name: '+ Map from the pack' });
          const [t, a] = [(await title.boundingBox())!, (await action.boundingBox())!];
          if (phone) expect(a.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
          else expect(a.x).toBeGreaterThan(t.x + t.width - 1);
          if (state === 'fetchFailed') {
            const choose = (await row.getByRole('button', { name: 'or choose a file' }).boundingBox())!;
            expect(choose.height).toBeGreaterThanOrEqual(44);
            expect(choose.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
          }
          await page.screenshot({ path: `test-results/layout-screens/pack-map-row-${state}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        }
      });
    });
  }
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'a folded phone, 280 px', width: 280, height: 1000 },
] as const) {
  test.describe(`the map tile and its pop-up on a narrow screen (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    // Purpose (in place of the old card's title, which the tile has not): on a folded phone too, the pop-up's tools stay
    // on one line inside the screen.
    test('the tile fits, and the pop-up keeps its tools on one line', async ({ page }) => {
      await page.goto('/layout.html?mapParts=1');
      await expect(page.locator('img.map-tile__picture[data-ready]')).toHaveCount(1);
      expect(await layoutProblems(page)).toEqual([]);
      const dialog = await openPopup(page);
      const tools = await dialog.getByRole('group', { name: 'Zoom' }).getByRole('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), right: r.right })));
      expect(tools).toHaveLength(3);
      for (const tool of tools) {
        expect(tool.top).toBe(tools[0]!.top);
        expect(tool.right).toBeLessThanOrEqual(size.width);
      }
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
