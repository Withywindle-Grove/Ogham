// The dark pop-up's control edge (sp-22, 2026-11-30; spec supplement-switches, C6, ticket #324), in a real browser on a
// phone (375 px) and a tablet held sideways (1180 px), on the shared P1-like character (layout.html?as=player&p1=1).
// Purposes, in plain words:
//   1. In dark mode, a secondary button's edge in a pop-up ("Got it" on a save's pop-up) stands out at 3 to 1 or more
//      from the pop-up behind it, so the GM sees what they can tap.
//   2. In dark mode, a secondary button on a sheet (one outside any pop-up) does the same against the ground it sits on.
//   3. In light mode nothing moved: the same buttons measure at 3 to 1 or more too (the token changed in dark only).
//   4. The button's own fill is the button fill (la-1, la-2; page 79, approved 2026-12-09), Linen or Vellum, not the
//      ground's colour. The edge is measured against the ground only: page 79's table keeps the edge at 3 to 1 on every
//      ground, and against Vellum it is 2.7 to 1 (the fill and the edge both mark the button there).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';

async function openPlayer(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

/** A button's edge against its own fill and against the first opaque ground behind it. */
async function edge(button: Locator) {
  return button.evaluate((el) => {
    const rgba = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const [R, G, B] = [r!, g!, b!].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * R! + 0.7152 * G! + 0.0722 * B!;
    };
    const ratio = (a: number[], b: number[]) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const opaque = (c: string) => {
      const v = rgba(c);
      return v.length === 3 || (v.length === 4 && v[3] === 1);
    };
    let ground = el.parentElement;
    while (ground && !opaque(getComputedStyle(ground).backgroundColor)) ground = ground.parentElement;
    const groundColour = ground ? getComputedStyle(ground).backgroundColor : getComputedStyle(document.body).backgroundColor;
    const line = rgba(getComputedStyle(el).borderTopColor);
    return {
      onGround: ratio(line, rgba(groundColour)),
      fill: getComputedStyle(el).backgroundColor,
      buttonFill: (() => {
        // The token resolved to a colour the way the browser writes one, for comparing with the computed fill.
        const probe = document.createElement('span');
        probe.style.backgroundColor = 'var(--button-fill)';
        el.appendChild(probe);
        const colour = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return colour;
      })(),
      width: parseFloat(getComputedStyle(el).borderTopWidth),
    };
  });
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['dark', 'light'] as const) {
    test(`a secondary button's edge is at least 3:1 in a pop-up and on a sheet (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, size.width, size.height, scheme);

      // On a sheet: the first secondary button outside any pop-up.
      const onSheet = page.locator('.button-secondary:visible').first();
      await expect(onSheet).toBeVisible();
      const sheet = await edge(onSheet);
      expect(sheet.width).toBeGreaterThan(0);
      expect(sheet.onGround).toBeGreaterThanOrEqual(3);
      expect(sheet.fill).toBe(sheet.buttonFill);

      // In a pop-up: a save's "Got it".
      const tile = page.getByRole('button', { name: /: where it comes from$/ }).filter({ hasText: 'Mire' }).first();
      await tile.scrollIntoViewIfNeeded();
      await tile.click();
      const dialog = page.getByRole('dialog').last();
      const gotIt = dialog.getByRole('button', { name: 'Got it' });
      await expect(gotIt).toHaveClass(/button-secondary/);
      const popup = await edge(gotIt);
      expect(popup.width).toBeGreaterThan(0);
      expect(popup.onGround).toBeGreaterThanOrEqual(3);
      expect(popup.fill).toBe(popup.buttonFill);
      await dialog.screenshot({ path: `test-results/layout-screens/control-edge-popup-${size.width}-${scheme}.png` });
    });
  }
}
