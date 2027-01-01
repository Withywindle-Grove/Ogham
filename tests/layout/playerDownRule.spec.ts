// The Down rule on the new Player tab (#1841; docs/specs/player-tab.md, PLT8; page 99, 99-P23, P24, G2, Q13, approved
// 2026-12-22), the app's own screen on the layout page (`?new=player&p1=…&down=…`), in light and dark at five widths.
// What it checks, in plain words:
//   1. The Down ring leads the rings, 84 px, and its tap opens the setting's rule with its source; the title is the
//      book's red; a player has no Dies.
//   2. The GM has Dies alone in the foot, as wide as it, 56 px high (#2321); after it the toast has Undo, and the rule no Dies.
//   3. A long rule scrolls inside its pop-up; with no words the pop-up says only the mark; larger text keeps inside.
//   Each is saved as a picture; no sideways scroll, targets of 44 px, nothing cut, axe clean.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

const ring = (page: Page) => page.locator('.player-page .status-ring-row > .status-ring').first();
const rule = (page: Page) => page.getByRole('dialog', { name: 'Down' });

async function openPage(page: Page, query: string, as: 'player' | 'gm' = 'player') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=${as}&new=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  if (as === 'gm') {
    await openTab(page, 'Players');
    await page.getByRole('button', { name: /^View Brannoch.*sheet$/ }).click();
  }
  await expect(ring(page)).toHaveAttribute('aria-label', 'Down. Details');
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;

    test.describe(`the Down rule (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1.
      test('the ring leads, and opens the rule with its source, for a player', async ({ page }) => {
        await openPage(page, 'p1=1&away=1&down=rule');
        await save(page, `99-P23-down-${at}`);
        const box = (await ring(page).boundingBox())!;
        expect([Math.round(box.width), Math.round(box.height)]).toEqual([84, 84]);
        await clean(page);
        await ring(page).click();
        await expect(rule(page)).toContainText('unless someone lights a lamp before the next dawn.');
        await expect(rule(page)).toContainText('Harm and healing, p. 52');
        await expect(rule(page).getByRole('button', { name: 'Dies' })).toHaveCount(0);
        const colours = await rule(page).evaluate((el) => {
          const probe = document.createElement('i');
          probe.style.color = 'var(--book-label)';
          el.append(probe);
          const red = getComputedStyle(probe).color;
          probe.remove();
          return [getComputedStyle(el.querySelector('h2')!).color, red];
        });
        expect(colours[0]).toBe(colours[1]);
        await save(page, `99-P24-down-rule-${at}`);
        await clean(page);
      });

      // Purpose 2.
      test('the GM has Dies, with Undo', async ({ page }) => {
        await openPage(page, 'p1=1&away=1&down=rule', 'gm');
        await ring(page).click();
        const dies = rule(page).getByRole('button', { name: 'Dies' });
        const [button, card] = [(await dies.boundingBox())!, (await rule(page).boundingBox())!];
        expect(button.height).toBeGreaterThanOrEqual(55.5);
        expect(button.width, 'as wide as the foot').toBeGreaterThan(card.width * 0.85);
        await save(page, `99-G2-down-rule-gm-${at}`);
        await clean(page);
        await dies.click();
        await expect(rule(page)).toHaveCount(0);
        await expect(page.getByText(/^Brannoch.* has died\.$/)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await save(page, `down-rule-died-${at}`);
        await clean(page);
        await ring(page).click();
        await expect(dies).toHaveCount(0);
      });

      // Purpose 3.
      test('a long rule, no words, and larger text', async ({ page }) => {
        test.slow(); // the app opens three times, with three axe checks: over 30 s on a slow GitHub machine
        await openPage(page, 'p1=messy&down=long&away=long', 'gm');
        await ring(page).click();
        await expect(rule(page)).toContainText('pp. 52–999');
        await save(page, `down-rule-long-${at}`);
        await clean(page);
        const dies = rule(page).getByRole('button', { name: 'Dies' });
        await dies.scrollIntoViewIfNeeded();
        await expect(dies).toBeInViewport({ ratio: 1 });
        await openPage(page, 'p1=1&down=bare');
        await ring(page).click();
        await expect(rule(page)).toContainText('Hit points are at or under 0.');
        await save(page, `down-rule-bare-${at}`);
        await clean(page);
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'p1=1&down=rule', 'gm');
        await ring(page).click();
        await expect(rule(page).getByRole('button', { name: 'Dies' })).toBeVisible();
        await save(page, `down-rule-larger-${at}`);
        await clean(page);
      });
    });
  }
}
