// The button fill (LA1, #896; la-1 to la-3; page 79, 79-3, approved 2026-12-09), read in a real browser on the
// component gallery, light and dark. Purposes, in plain words:
//   1. An ordinary button and each button-like control the gallery draws (the stepper's − and +, the HP box's − and
//      +) are filled with the button fill, Linen in light and Vellum in dark.
//   2. Rows, chips, fold rows and the bare ✕ keep their own look: none of them takes the button fill.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

/** Each selector's first element's fill, and the button fill as the browser writes it. */
async function fills(page: Page, selectors: string[]) {
  return page.evaluate((list) => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--button-fill)';
    document.body.appendChild(probe);
    const buttonFill = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const found = Object.fromEntries(
      list.map((selector) => {
        const el = document.querySelector(selector);
        return [selector, el ? getComputedStyle(el).backgroundColor : 'missing'];
      }),
    );
    return { buttonFill, found };
  }, selectors);
}

for (const theme of ['light', 'dark'] as const) {
  test(`the button fill is on buttons and button-like controls, and off rows, chips, fold rows and ✕ (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`/gallery.html?theme=${theme}`);
    await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();

    const filled = ['.button-secondary:not([aria-pressed="true"])', '.stepper__step', '.hp-box .stepper__step'];
    const own = ['.list-row', '.chip', '.creation-fold', '.close-button'];
    const { buttonFill, found } = await fills(page, [...filled, ...own]);

    expect(buttonFill).not.toBe('rgba(0, 0, 0, 0)');
    for (const selector of filled) expect(found[selector], selector).toBe(buttonFill);
    for (const selector of own) {
      expect(found[selector], `${selector} is in the gallery`).not.toBe('missing');
      expect(found[selector], selector).not.toBe(buttonFill);
    }
  });
}
