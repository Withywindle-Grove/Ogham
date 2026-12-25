// The marching order's list ("Edit marching order", 97-P4) says nothing twice (#1745): it had the title "Marching order",
// whose words this file kept whole at 834 px (fix-marching-order-wrap). The title is gone, so the file checks what took
// its place. In a real browser on the layout page's invented harbour with a party of five, as the GM.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';

// Purpose: at a phone (375 px), the tablet held upright (834 px) and the tablet held sideways (1024 px) the list shows no
// title, "Front" stands on the ✕'s row over the first marcher, and the ✕ is a 44 px target at the right. It keeps a
// picture of the list at each width (test-results/layout-screens).
test('the marching order’s list has no title, and "Front" beside the ✕, at 375, 834 and 1024 px', async ({ page }) => {
  for (const width of [375, 834, 1024]) {
    await page.setViewportSize({ width, height: 1112 });
    await page.goto('/layout.html?as=gm&placePage=spot&session=running&party=five');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
    await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
    await page.locator('section.marching').getByRole('button', { name: 'Edit marching order' }).focus();
    await page.keyboard.press('Enter');
    const list = page.getByRole('dialog', { name: 'Marching order' });
    await expect(list).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await list.screenshot({ path: `test-results/layout-screens/marching-words-${width}.png` });
    await expect(list.getByRole('heading')).toHaveCount(0);
    await expect(list.getByText('Marching order')).toHaveCount(0);
    const boxes = [list, list.getByRole('button', { name: 'Close' }), list.getByText('Front', { exact: true }), list.getByRole('listitem').first()].map((l) => l.boundingBox());
    const [card, close, front, first] = (await Promise.all(boxes)).map((b) => b!);
    expect(Math.min(close!.width, close!.height), `${width} px: the ✕'s size`).toBeGreaterThanOrEqual(44);
    expect(card!.x + card!.width - (close!.x + close!.width), `${width} px: the ✕ at the right`).toBeLessThanOrEqual(24);
    expect(front!.y, `${width} px: "Front" on the ✕'s row`).toBeLessThan(close!.y + close!.height);
    expect(front!.y + front!.height, `${width} px: "Front" over the first marcher`).toBeLessThanOrEqual(first!.y);
  }
});
