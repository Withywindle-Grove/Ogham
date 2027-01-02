// Checks shared by the layout and gallery tests: sideways scrolling, tap targets, text sizes, accessibility.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/** A pin star's look, by the colours the browser computes: is it the accent, the muted ink, and what is its ground? */
export const pinStarLook = (star: Locator) =>
  star.evaluate((el) => {
    const colourOf = (token: string) => {
      const probe = document.createElement('span');
      probe.style.color = `var(${token})`;
      el.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    };
    const { color, backgroundColor } = getComputedStyle(el);
    return { accent: color === colourOf('--accent'), muted: color === colourOf('--muted'), ground: backgroundColor };
  });
/** Pinned, a pop-up's star is the accent with no ground (99-P20, P21, Q11). */
export const PINNED_STAR = { accent: true, muted: false, ground: 'rgba(0, 0, 0, 0)' };

/** The contrast of an element's words on the nearest filled ground under them. For words that axe gives no answer on: it
 *  leaves a short word's contrast open ("pseudoContent") where a part around it draws a large pseudo-element (#2216). */
export const contrast = (at: Locator) =>
  at.evaluate((el) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const light = (colour: string) => {
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    let under: Element | null = el;
    while (under && /^(rgba\(0, 0, 0, 0\)|transparent)$/.test(getComputedStyle(under).backgroundColor)) under = under.parentElement;
    const [a, b] = [light(getComputedStyle(el).color), light(getComputedStyle(under ?? document.body).backgroundColor)].sort((x, y) => y - x);
    return (a! + 0.05) / (b! + 0.05);
  });

/** Waits until the page has settled: no CSS transition still running anywhere on it (#246). Every shared measuring
 *  helper here calls it before it reads a box or a colour, so no check measures a sheet still rising or a button
 *  still fading (a box read mid-move has the wrong size or place; a colour read mid-fade can be dark on dark). Only
 *  transitions are waited for, not CSS animations (keyframes): an animation is a designed running thing, such as the
 *  toast's 6 s drain bar, a skeleton pulse or a spinner, and waiting for it would fail every page that shows one. The
 *  wait covers the whole page, even when a check reads one part: a move anywhere can shift or recolour the part being
 *  read, and a long finite transition is a fault worth knowing about. After two seconds it fails loudly, naming the
 *  helper and each transition still running (its property, its element and its length). */
export async function waitForSettled(page: Page, helper: string): Promise<void> {
  try {
    await page.waitForFunction(
      () => document.getAnimations().every((a) => !(a instanceof CSSTransition) || a.playState !== 'running'),
      undefined,
      { timeout: 2000 },
    );
  } catch (error) {
    const running = await page
      .evaluate(() =>
        document
          .getAnimations()
          .filter((a): a is CSSTransition => a instanceof CSSTransition && a.playState === 'running')
          .map((a) => {
            const target = (a.effect as KeyframeEffect | null)?.target;
            const duration = a.effect?.getComputedTiming().duration;
            return `${a.transitionProperty} on <${target?.tagName.toLowerCase() ?? '?'}>, ${duration} ms`;
          }),
      )
      .catch(() => [] as string[]);
    throw new Error(`${helper}: the page did not settle in 2 s; still running: ${running.join('; ') || 'nothing found'}`, {
      cause: error,
    });
  }
}

/** The parts a locator finds, for a loop that checks each (#1245): first waits until it finds at least `atLeast`, and
 *  fails if it never does, so a loop over them never passes by running zero times. `{ atLeast: 0 }` says that none
 *  is a right answer here. The lint rule tome/layout-loop-runs asks for this, or a count asserted before the loop. */
export async function allOf(locator: Locator, { atLeast }: { atLeast: number }): Promise<Locator[]> {
  if (atLeast > 0) {
    await expect
      .poll(() => locator.count(), { message: `allOf: expected at least ${atLeast} of ${String(locator)}` })
      .toBeGreaterThanOrEqual(atLeast);
  }
  return locator.all();
}

/** The words and boxes under `root` in an old typeface, by the browser's computed style: the look has Bitter, and Alegreya
 *  Sans SC for a tile's small name (docs/design/look.md, Typeface). An empty box counts too: its first word has its face. */
export const oldTypefaces = (root: Locator): Promise<string[]> =>
  root.evaluate((top) =>
    [top, ...top.querySelectorAll('*')].flatMap((el) => {
      const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && /\p{L}|\d/u.test(n.textContent ?? ''));
      if ((!own && !el.matches('input, textarea')) || el.getClientRects().length === 0) return [];
      const face = getComputedStyle(el).fontFamily.split(',')[0]!.replace(/["']/g, '');
      return /^(Bitter|Alegreya Sans SC)$/.test(face) ? [] : [`${face}: ${el.getAttribute('aria-label') ?? el.textContent}`];
    }),
  );

/** Problems with the page as it stands: sideways scrolling, small tap targets, small text. It first waits for the
 *  page to settle (waitForSettled), so each box is measured where it comes to rest. */
export async function layoutProblems(page: Page): Promise<string[]> {
  await waitForSettled(page, 'layoutProblems');
  return page.evaluate(() => {
    const problems: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > window.innerWidth + 1) {
      problems.push(`scrolls sideways: page is ${root.scrollWidth}px wide in a ${window.innerWidth}px window`);
    }
    const visible = (el: Element) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return box.width > 2 && box.height > 2 && style.visibility !== 'hidden' && style.display !== 'none';
    };
    const describe = (el: Element) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;

    // Tap targets: buttons, links (a Link in text is a `role=link` span, pw-5), form boxes, labels that act as
    // buttons (the photo choosers), and anything else with an interactive role or in the tab order (retro loop 6,
    // change 5: a `role=button` span or a `tabindex=0` row is tapped like a button). One query, so an element that
    // matches twice is measured once.
    const targets = document.querySelectorAll(
      'button, a[href], [role=link], [role=button], [role=switch], [role=checkbox], [tabindex="0"], select, textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]), label[for], .check',
    );
    for (const el of targets) {
      if (!visible(el)) continue;
      // A label beside its own box isn't a separate target.
      if (el.tagName === 'LABEL' && !el.matches('.portrait-picker__add, .portrait-picker__change, .quick-portrait__label')) continue;
      const height = el.getBoundingClientRect().height;
      if (height < 43.5) problems.push(`small tap target (${Math.round(height)}px tall): ${describe(el)}`);
    }

    // Button groups line up (tf-9, 2026-11-03): buttons side by side in one flex row, on the same line, share their
    // top, middle or bottom (within a pixel). A button pinned to the top beside one pinned to the bottom fails.
    const rows = new Set<Element>();
    for (const el of document.querySelectorAll('button')) if (el.parentElement) rows.add(el.parentElement);
    for (const row of rows) {
      const style = getComputedStyle(row);
      if (!style.display.endsWith('flex') || style.flexDirection.startsWith('column')) continue;
      const buttons = [...row.children].filter((el) => el.tagName === 'BUTTON' && visible(el)).map((el) => ({ el, box: el.getBoundingClientRect() }));
      for (let i = 1; i < buttons.length; i++) {
        const [a, b] = [buttons[i - 1]!, buttons[i]!];
        const sameLine = a.box.top < b.box.bottom && b.box.top < a.box.bottom;
        if (!sameLine) continue;
        const level = (x: number, y: number) => Math.abs(x - y) <= 1;
        if (!level(a.box.top, b.box.top) && !level(a.box.bottom, b.box.bottom) && !level(a.box.top + a.box.height / 2, b.box.top + b.box.height / 2)) {
          problems.push(`buttons out of line: ${describe(a.el)} and ${describe(b.el)}`);
        }
      }
    }

    // A − + pill stands whole (#2477): −, the number and + wholly inside it, within a pixel, and a typed number inside
    // its box. The pill cuts off what is wider than it (`overflow: hidden`), so a + that is cut makes nothing scroll.
    for (const pill of document.querySelectorAll('.stepper')) {
      if (!visible(pill)) continue;
      const room = pill.getBoundingClientRect();
      for (const part of pill.children) {
        if (!visible(part)) continue; // words for a screen reader alone
        const at = part.getBoundingClientRect();
        const over = Math.max(room.left - at.left, at.right - room.right, room.top - at.top, at.bottom - room.bottom);
        const name = part.getAttribute('aria-label') ?? part.textContent?.trim() ?? '';
        if (over > 1) problems.push(`− + pill cut off (${Math.round(over)}px past its edge): ${part.tagName.toLowerCase()} "${name}"`);
        if (part instanceof HTMLInputElement && part.value !== '' && part.scrollWidth > part.clientWidth + 1) {
          problems.push(`number cut off in its pill (${part.scrollWidth}px in ${part.clientWidth}px): "${part.value}" in "${name}"`);
        }
      }
    }

    // Text sizes: body at least 16px; nothing under 14px (the type scale's floor, ruled 2026-10-25; no
    // exception since #2574; 06, Type).
    const body = parseFloat(getComputedStyle(document.body).fontSize);
    if (body < 16) problems.push(`body text is ${body}px`);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!el || seen.has(el) || !node.textContent?.trim() || !visible(el)) continue;
      seen.add(el);
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 13.95) problems.push(`text under 14px (${size}px): ${describe(el)}`);
    }
    return problems;
  });
}

/** Serious or critical accessibility problems axe finds on the page, in short words. */
/** `within` limits the check to one part (an open pop-up, whose dimmed page behind it isn't being read). */
/** Axe reads colours as they are at that instant, so it first waits for the page to settle (waitForSettled: a button
 *  whose text turns dark at once while its background fades from the accent would read as dark on dark). The wait
 *  covers the whole page, even when `within` limits axe to one part. */
export async function accessibilityProblems(page: Page, within?: string): Promise<string[]> {
  await waitForSettled(page, 'accessibilityProblems');
  // label-content-name-mismatch is off until #505: axe 4.14 turns it on (experimental, so not run, in 4.13), and many
  // of the app's spoken names don't hold the words shown.
  const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(['label-content-name-mismatch']);
  const results = await (within ? axe.include(within) : axe).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join('; ')})`);
}
