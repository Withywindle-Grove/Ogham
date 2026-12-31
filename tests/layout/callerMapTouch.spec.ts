// A finger's tap on a ring of the caller's map on a phone (#2390; the review of 2026-12-30), in a real browser on the
// layout page's invented harbour. The pop-up opens when the finger is lifted, and the browser's click comes after it:
// that click must not land on the sheet that has just come up under the finger.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, reducedMotion: 'reduce' });

// Purpose: with the ring low on the screen, where the sheet's button comes to stand, the tap opens the pop-up and sends nothing.
test('a finger on a ring low on the screen opens its pop-up and presses nothing in it', async ({ page }) => {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto('/layout.html?as=player&placePage=spot&session=running&ways=1&map=shown&caller=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await page.getByRole('button', { name: /show the map whole/ }).click();
  const ring = page.getByRole('button', { name: /^Suggest Unexplored/ });
  await expect(ring).toBeVisible();
  const middle = async () => {
    const at = (await ring.boundingBox())!;
    return { x: at.x + at.width / 2, y: at.y + at.height / 2 };
  };
  // Zoomed until the picture is taller than its frame, then moved down as far as it goes.
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  const frame = (await page.locator('.map-picture').boundingBox())!;
  const from = await middle();
  // At the left of the zoom's row, which stands over the picture's foot.
  const by = { x: 80 - from.x,y: frame.y + frame.height - 40 - from.y };
  const start = { x: frame.x + frame.width / 2, y: frame.y + 150 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + by.x, start.y + by.y, { steps: 6 });
  await page.mouse.up();
  const at = await middle();
  expect(at.y, 'the ring is where the sheet comes up').toBeGreaterThan(620);

  await page.touchscreen.tap(at.x, at.y);
  const sheet = page.getByRole('dialog', { name: 'Unexplored', exact: true });
  await expect(sheet).toBeVisible();
  const card = (await sheet.boundingBox())!;
  expect(at.y, 'the finger was over the sheet').toBeGreaterThan(card.y);
  await page.waitForTimeout(500); // a late click would come by now
  await expect(sheet).toBeVisible();
  await expect(page.getByText('Sent to the GM')).toHaveCount(0);
});
