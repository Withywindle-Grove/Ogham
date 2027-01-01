// The gallery stays where it is while a section's picture is taken again and again, as the picture check does until two
// shots match. In plain words: the page keeps no room at its top for a top row that it does not have. With that room,
// Safari's engine moved the page by the row's height for each shot of a section taller than the window; a shot taken
// during the move showed the section too low, and the picture of "− and +" never held still (PR 2768, 55 px; #2770).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

test.use({ viewport: { width: 375, height: 812 }, reducedMotion: 'no-preference' });

/** Where the page stands after each of six shots of the section. */
async function places(page: Page): Promise<number[]> {
  const found: number[] = [];
  for (let shot = 0; shot < 6; shot++) {
    await page.locator('#minus-plus').screenshot({ animations: 'disabled' });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    found.push(await page.evaluate(() => window.scrollY));
  }
  return found;
}

// Purpose: a second picture of a tall section does not move the page.
test('the page does not move between two pictures of one section (phone)', async ({ page, browserName }) => {
  test.skip(browserName === 'chromium', 'Chromium draws the page in another window size for a picture of a tall section');
  // Each shot in this long page takes seconds on GitHub's machines: twelve of them ran out at the default 30 s.
  test.setTimeout(300_000);
  await page.goto('/gallery.html?theme=dark');
  await page.evaluate(() => document.fonts.ready);
  const still = await places(page);
  // The same page with the room put back: it moves, so this test can see the fault.
  await page.addStyleTag({ content: 'html { scroll-padding-top: 55px !important; }' });
  const moved = await places(page);
  const both = `without the room: ${still.join(', ')}; with it: ${moved.join(', ')}`;
  expect(new Set(still).size, both).toBe(1);
  expect(new Set(moved).size, both).toBeGreaterThan(1);
});
