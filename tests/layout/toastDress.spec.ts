// The toast's dress, its seconds and its hold (la-6, mockup 79-8 T1; plan dec-17 T1 and T2; tr-2 to tr-22, less tr-1),
// in a real browser (WebKit in CI; the hold's three traps are WebKit's to prove, tr-22). What it checks, in plain words:
//   1. Every toast of the gallery is the light card: the pop-up's back, a hair edge, the card corner, at least 60 px tall,
//      a mark in a round 24 px disc whose top is level with the words' first line and no word under it; the error's
//      disc is the danger colour; no toast has a ✕ to close it; Undo is the small button. At 375 and 1180, light and dark.
//      Each is saved as a picture beside 79-8 T1.
//   2. The long error's real seconds: at 375 px it takes more than two lines, so it gets one second more; the one-line
//      error does not (read from the toast's own time).
//   3. On a phone the page colour runs under the toast down to the tab bar, the screen's whole width, behind the toast;
//      at 1180 there is none; none while a pop-up is open.
//   4. The bar stops while held and moves again after.
//   5. The hold's three traps, on a touch pointer: a finger on Undo holds nothing and its tap runs Undo once; a finger
//      on the words selects nothing (the body carries user-select and touch-callout none); a finger on the body holds
//      the toast, and lifted, cancelled or slid off, the bar moves again.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const;

async function gallery(page: Page, width: number, theme: 'light' | 'dark', height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto(`/gallery.html?theme=${theme}`);
  await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test.describe('the toast’s dress (la-6, 79-8 T1)', () => {
  for (const size of SIZES) {
    for (const theme of ['light', 'dark'] as const) {
      // Purpose 1.
      test(`the light card, its mark and its button (${size.name}, ${theme})`, async ({ page }) => {
        await gallery(page, size.width, theme);
        const toasts = await page.evaluate(() => {
          const popup = getComputedStyle(document.documentElement).getPropertyValue('--popup').trim();
          const probe = document.createElement('span');
          probe.style.color = popup;
          document.body.appendChild(probe);
          const popupColour = getComputedStyle(probe).color;
          probe.style.color = 'var(--danger)';
          const danger = getComputedStyle(probe).color;
          probe.remove();
          return [...document.querySelectorAll('.toast')].map((toast) => {
            const style = getComputedStyle(toast);
            const mark = toast.querySelector('.toast__mark')!;
            const markBox = mark.getBoundingClientRect();
            const text = toast.querySelector('.toast__text')!;
            const range = document.createRange();
            range.selectNodeContents(text);
            const lines = [...range.getClientRects()];
            const first = lines[0]!;
            return {
              words: text.textContent,
              back: style.backgroundColor === popupColour,
              edge: parseFloat(style.borderTopWidth),
              corner: style.borderTopLeftRadius,
              height: toast.getBoundingClientRect().height,
              mark: { width: markBox.width, height: markBox.height, round: getComputedStyle(mark).borderTopLeftRadius },
              markMiddle: (markBox.top + markBox.bottom) / 2,
              firstLineMiddle: (first.top + first.bottom) / 2,
              wordsLeft: Math.min(...lines.map((l) => l.left)),
              markRight: markBox.right,
              error: toast.classList.contains('toast--error'),
              errorDisc: getComputedStyle(mark).backgroundColor === danger,
              buttons: [...toast.querySelectorAll('button')].map((b) => ({ name: b.textContent, small: b.classList.contains('button-secondary--small'), height: b.getBoundingClientRect().height })),
            };
          });
        });
        expect(toasts.length).toBeGreaterThanOrEqual(6);
        for (const t of toasts) {
          const where = `"${t.words}" at ${size.name}, ${theme}`;
          expect(t.back, `pop-up back ${where}`).toBe(true);
          expect(t.edge, `hair edge ${where}`).toBe(1);
          expect(t.corner, `card corner ${where}`).toBe('8px');
          expect(t.height, `at least 60 px ${where}`).toBeGreaterThanOrEqual(60 - 0.5);
          expect(t.mark.width, `disc ${where}`).toBe(24);
          expect(t.mark.height, `disc ${where}`).toBe(24);
          expect(parseFloat(t.mark.round), `round disc ${where}`).toBeGreaterThanOrEqual(12);
          expect(Math.abs(t.markMiddle - t.firstLineMiddle), `mark level with the first line ${where}`).toBeLessThanOrEqual(2);
          expect(t.wordsLeft, `no word under the mark ${where}`).toBeGreaterThanOrEqual(t.markRight);
          expect(t.errorDisc, `the danger disc only on an error ${where}`).toBe(t.error);
          for (const b of t.buttons) {
            expect(b.name, `no close ✕ ${where}`).not.toMatch(/✕|×|Close/);
            expect(b.small, `small button ${where}`).toBe(true);
            expect(b.height, `44 px button ${where}`).toBeGreaterThanOrEqual(44);
          }
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        // The built toasts, for sitting C beside 79-8 T1.
        const first = page.locator('.toast').first();
        const last = page.locator('.toast').last();
        await first.scrollIntoViewIfNeeded();
        const top = (await first.boundingBox())!;
        const foot = (await last.boundingBox())!;
        await page.setViewportSize({ width: size.width, height: Math.ceil(foot.y + foot.height - top.y + 48) });
        await first.evaluate((el) => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 24));
        await page.screenshot({ path: `test-results/layout-screens/898-toast-${size.name}-${theme}.png` });
      });
    }
  }

  // Purpose 2: the error's seconds are measured in a real browser (tr-15, tr-16; page 92 part 2, ⚑ 8: 3 s, and 6 over
  // two lines). The gallery's errors run on a long time so they stay put; an error over two lines reports twice the
  // time it was given, the one-line one the time it was given.
  test('the long error reports twice its time at 375 px; the short one does not', async ({ page }) => {
    await gallery(page, 375, 'light');
    const times = await page.evaluate(() =>
      [...document.querySelectorAll('.toast--error')].map((t) => (t as HTMLElement).style.getPropertyValue('--toast-time')),
    );
    expect(times).toEqual(['600s', '1200s']);
  });
});

test.describe('the band under a phone’s toast (tr-18)', () => {
  /**
   * The page colour under the toast: its box, read from the tab bar's ::before, which draws it (null when there is
   * none), with the tab bar's top and the toast's box beside it.
   */
  const band = (page: Page) =>
    page.evaluate(() => {
      // A tablet has no tab bar at all (the Menu bar, mpd-1): no band.
      const navElement = document.querySelector('.section-nav');
      if (!navElement) return null;
      const before = getComputedStyle(navElement, '::before');
      if (before.content === 'none' || before.content === 'normal') return null;
      const nav = navElement.getBoundingClientRect();
      const probe = document.createElement('span');
      probe.style.color = 'var(--page)';
      document.body.appendChild(probe);
      const page = getComputedStyle(probe).color;
      probe.remove();
      const toast = document.querySelector('.toast-host > .toast')!.getBoundingClientRect();
      const bottom = nav.bottom - parseFloat(before.bottom);
      return {
        left: nav.left + parseFloat(before.left),
        right: nav.right - parseFloat(before.right),
        top: bottom - parseFloat(before.height),
        bottom,
        pageColour: before.backgroundColor === page,
        // The tab bar sits under the toast's host, so what it draws is behind the toast.
        behind: Number(getComputedStyle(navElement).zIndex) < Number(getComputedStyle(document.querySelector('.toast-host')!).zIndex),
        navTop: nav.top,
        toastTop: toast.top,
        toastBottom: toast.bottom,
      };
    });

  for (const theme of ['light', 'dark'] as const) {
    // Purpose 3.
    test(`on a phone the page colour fills the gap under the toast, to the tab bar (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.goto('/layout.html?as=player&finds=none');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await expect(page.locator('.player-head')).toBeVisible();
      await page.evaluate(() => (window as unknown as { __stashArrives: (n: string, q: number) => Promise<void> }).__stashArrives('Reed basket', 1));
      await expect(page.locator('.toast')).toBeVisible();
      const b = await band(page);
      expect(b).not.toBeNull();
      expect(b!.left).toBeLessThanOrEqual(0.5);
      expect(b!.right).toBeGreaterThanOrEqual(375 - 0.5);
      expect(b!.top, 'starts behind the toast').toBeGreaterThan(b!.toastTop);
      expect(b!.top, 'starts behind the toast').toBeLessThan(b!.toastBottom);
      expect(Math.abs(b!.bottom - b!.navTop), 'ends at the tab bar').toBeLessThanOrEqual(1);
      expect(b!.pageColour).toBe(true);
      expect(b!.behind).toBe(true);
      await page.screenshot({ path: `test-results/layout-screens/898-toast-band-375-${theme}.png` });
    });
  }

  // Purpose 3: no band from 600 px.
  test('at 1180 px there is no band', async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/layout.html?as=player&finds=none');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await expect(page.locator('.player-head')).toBeVisible();
    await page.evaluate(() => (window as unknown as { __stashArrives: (n: string, q: number) => Promise<void> }).__stashArrives('Reed basket', 1));
    await expect(page.locator('.toast')).toBeVisible();
    expect(await band(page)).toBeNull();
    await page.screenshot({ path: 'test-results/layout-screens/898-toast-tablet-1180-light.png' });
  });
});

test.describe('the hold (tr-2, tr-15, tr-22)', () => {
  const scale = (page: Page, nth = 0) =>
    page.evaluate((n) => {
      const t = getComputedStyle(document.querySelectorAll('.toast .toast__bar')[n]!).transform;
      return t === 'none' ? 1 : new DOMMatrixReadOnly(t).a;
    }, nth);
  /** A touch pointer's event on an element, as a finger sends it. */
  const touch = (page: Page, selector: string, type: string) =>
    page.evaluate(
      ([s, t]) => {
        const el = document.querySelector(s!)!;
        const box = el.getBoundingClientRect();
        el.dispatchEvent(
          new PointerEvent(t!, { bubbles: true, cancelable: true, composed: true, pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: box.left + 4, clientY: box.top + 4, relatedTarget: t === 'pointerout' ? document.body : null }),
        );
      },
      [selector, type],
    );
  const held = (page: Page) => page.evaluate(() => document.querySelector('.toast')!.classList.contains('toast--held'));
  const quick = (page: Page) =>
    // The gallery's toast runs for 10 minutes; at 20 seconds its bar moves enough in a second to read.
    page.evaluate(() => (document.querySelector('.toast') as HTMLElement).style.setProperty('--toast-time', '20s'));

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await gallery(page, 375, 'light');
    await quick(page);
  });

  // Purpose 4: the bar stops while a pointer is over the toast, and moves again once it leaves.
  test('the bar stops under a pointer and moves again after', async ({ page }) => {
    await page.locator('.toast').first().hover();
    // React draws a pointer's arrival a moment after it (a continuous event): read once the hold is seen and the paused
    // bar has had a frame, then allow it three frames of its 20 s (WebKit read 4 ms of drift, #1051).
    await expect.poll(() => held(page)).toBe(true);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const a = await scale(page);
    await page.waitForTimeout(800);
    expect(Math.abs((await scale(page)) - a)).toBeLessThanOrEqual(3 / (20 * 60));
    await page.mouse.move(0, 0);
    await page.waitForTimeout(800);
    expect(await scale(page)).toBeLessThan(a);
  });

  // Purpose 5, trap one: a finger kept on Undo and lifted is a tap on Undo, run once; it held nothing.
  test('a finger on Undo holds nothing, and lifted there runs Undo once', async ({ page }) => {
    await touch(page, '.toast .toast__undo', 'pointerdown');
    expect(await held(page)).toBe(false);
    await page.waitForTimeout(500);
    await touch(page, '.toast .toast__undo', 'pointerup');
    await page.locator('.toast .toast__undo').first().click();
    // The gallery's Undo takes its toast away and offers "Show a toast" in its place.
    await expect(page.getByRole('button', { name: 'Show a toast' })).toBeVisible();
  });

  // Purpose 5, trap two: a long press on the words selects nothing and asks the phone for no menu.
  test('a finger on the words selects nothing', async ({ page }) => {
    await touch(page, '.toast .toast__text', 'pointerdown');
    await page.waitForTimeout(600);
    await touch(page, '.toast .toast__text', 'pointerup');
    const body = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('.toast')!);
      return { select: s.userSelect || s.getPropertyValue('-webkit-user-select'), callout: s.getPropertyValue('-webkit-touch-callout'), chosen: String(window.getSelection()) };
    });
    expect(body.select).toBe('none');
    // Chromium and desktop WebKit know no touch-callout and report it empty; an engine that knows it (Safari on a
    // phone, where it matters) must report it.
    const knows = await page.evaluate(() => CSS.supports('-webkit-touch-callout', 'none'));
    if (knows) expect(body.callout).toBe('none');
    else expect(body.callout).toBe('');
    expect(body.chosen).toBe('');
  });

  // Purpose 5, trap three: a finger on the body holds; lifted, cancelled or slid off, each in its own run, the bar
  // moves again.
  for (const end of ['pointerup', 'pointercancel', 'pointerout'] as const) {
    test(`a finger on the body holds it, and ${end} lets it go on`, async ({ page }) => {
      await touch(page, '.toast .toast__text', 'pointerdown');
      expect(await held(page)).toBe(true);
      // The paused bar settles on the next frame.
      await page.waitForTimeout(100);
      const a = await scale(page);
      await page.waitForTimeout(700);
      expect(await scale(page)).toBe(a);
      await touch(page, end === 'pointerout' ? '.toast' : '.toast .toast__text', end);
      // React draws pointerout's leave as a continuous event, a task later than a lift or a cancel (WebKit read the
      // hold before it, #1051): wait for the release to be drawn.
      await expect.poll(() => held(page)).toBe(false);
      await page.waitForTimeout(700);
      expect(await scale(page)).toBeLessThan(a);
    });
  }
});
