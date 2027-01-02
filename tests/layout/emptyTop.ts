// The window's empty top (#2161), measured: shared by the checks of what scrolls or sticks under it.
import type { Page } from '@playwright/test';

/** The px at the window's top that stay empty where the device reports no larger inset (`--top-clear`). */
export const CLEAR = 24;

/** Whether the window's top `height` px look the same with the page's words and parts hidden: only the ground is there. */
export async function topIsEmpty(page: Page, height = CLEAR): Promise<boolean> {
  const clip = { x: 0, y: 0, width: page.viewportSize()!.width, height };
  const drawn = await page.screenshot({ clip });
  const hide = await page.addStyleTag({ content: '#root { visibility: hidden !important; } #root * { visibility: hidden !important; }' });
  const bare = await page.screenshot({ clip });
  await hide.evaluate((el) => (el as unknown as { remove: () => void }).remove());
  return drawn.equals(bare);
}
