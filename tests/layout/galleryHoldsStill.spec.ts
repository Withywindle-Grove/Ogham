// The gallery stays as it is while a section's picture is taken again and again, as the picture check does until two
// shots match. On PR 2768 the phone's dark picture of "− and +" never held still: it stood 55 px too low in some shots
// (#2770). In plain words: when the page moves, this test names what moved it.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

test.use({ viewport: { width: 375, height: 812 }, reducedMotion: 'no-preference' });

/** Notes each change of the page from here on: where it is scrolled to, the window, and what stands at which height. */
async function watchPage(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { moves: string[] }).moves = log;
    const parts = [...document.querySelectorAll<HTMLElement>('.gallery > *, .gallery__head *')];
    const name = (el: Element) => el.id || `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`;
    const read = () => {
      const now = new Map<string, number>([
        ['scrollY', window.scrollY],
        ['innerHeight', window.innerHeight],
        ['clientHeight', document.documentElement.clientHeight],
        ['visual top', window.visualViewport?.offsetTop ?? 0],
        ['room at the top', parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0],
      ]);
      parts.forEach((el, i) => {
        const box = el.getBoundingClientRect();
        now.set(`${i} ${name(el)} top`, Math.round(box.top + window.scrollY));
        now.set(`${i} ${name(el)} height`, Math.round(box.height));
      });
      return now;
    };
    let last = read();
    log.push(`start: scrollY ${last.get('scrollY')}, room ${last.get('room at the top')}`);
    const step = () => {
      const now = read();
      const changed = [...now].filter(([key, value]) => Math.abs(value - (last.get(key) ?? 0)) > 1);
      // The first parts only: all those below one that grows move with it.
      if (changed.length > 0) log.push(changed.slice(0, 6).map(([key, value]) => `${key} ${last.get(key)} to ${value}`).join(', '));
      last = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // The page's own code that moves it, or moves the focus.
    for (const call of ['scrollTo', 'scrollBy', 'scroll'] as const) {
      const real = window[call].bind(window) as (...args: unknown[]) => void;
      (window as unknown as Record<string, unknown>)[call] = (...args: unknown[]) => {
        log.push(`window.${call}(${JSON.stringify(args)})`);
        real(...args);
      };
    }
    const into = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, ...args) {
      log.push(`scrollIntoView on ${name(this)}`);
      into.apply(this, args);
    };
    document.addEventListener('focusin', (event) => log.push(`focus on ${name(event.target as Element)}`));
  });
}

// Purpose: a second picture of a tall section does not move the page, and is the same picture.
test('the page does not move between two pictures of one section (phone)', async ({ page, browserName }) => {
  test.skip(browserName === 'chromium', 'Chromium draws the page in another window size for a picture of a tall section');
  // Each shot in this long page takes seconds on GitHub's machines: they ran out at the default 30 s.
  test.setTimeout(300_000);
  await page.goto('/gallery.html?theme=dark');
  await page.evaluate(() => document.fonts.ready);
  await watchPage(page);
  const section = page.locator('#minus-plus');
  const pictures: string[] = [];
  for (let shot = 1; shot <= 10; shot++) {
    await page.evaluate((n) => (window as unknown as { moves: string[] }).moves.push(`-- shot ${n}`), shot);
    pictures.push((await section.screenshot({ animations: 'disabled' })).toString('base64'));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  const moves = await page.evaluate(() => (window as unknown as { moves: string[] }).moves);
  const kinds = [...new Set(pictures)];
  const told = `pictures: ${pictures.map((p) => kinds.indexOf(p) + 1).join(', ')}\n${moves.join('\n')}`;
  expect(kinds.length, told).toBe(1);
  // After the first shot has brought the section into view, nothing moves.
  expect(moves.slice(moves.indexOf('-- shot 2')).filter((line) => !line.startsWith('--')), told).toEqual([]);
});
