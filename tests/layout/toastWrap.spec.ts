// The toast's words and its button (tw-1, 2026-11-13; tr-5, tr-12, tr-17; la-6), in WebKit at a phone (375) and at
// iPad landscape (1180).
// Purpose: a short toast keeps its words and its button on one row, at least 60 px tall (tr-11). On a phone (375) a
// toast whose words and button won't fit one row keeps its words across the toast and puts the button on its own
// line underneath, at the right (at least 44 px tall, at least 8 px below the words). From tablet width (1180) the
// words wrap beside the button and the button drops under only when it is wider than half the toast (tr-5, 43H3).
// Under 600 px the toast fills the width between the margins; from 600 px it is as wide as its words and never
// narrower than five taps (220 px, tr-17). The bar is inset by the same amount each side, inside the toast (tr-6; it no
// longer spans the full width: the light card's bar is inset, la-6, so that measure is replaced).
// Undo and a named action are both checked. The gallery's toasts are measured as they are, then given long words in
// the page (the layout is what's tested, not the words). Widths are compared with motion reduced, because the bar
// drains by transform (getBoundingClientRect includes it).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: width < 600 ? 812 : 820 });
  await page.goto('/gallery.html?theme=light');
  await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/**
 * The first two toasts of the gallery (Undo; the Reload action), each put in a toast host the screen's width less its
 * margins, as the app shows it (the gallery's specimen boxes are narrower). In the page's flow, at the top, not fixed to
 * the screen's foot, so both can be measured where they stand.
 */
async function inHost(page: Page) {
  await page.evaluate(() => {
    const page = document.createElement('div');
    page.style.inlineSize = '100vw';
    for (const toast of [...document.querySelectorAll('.toast')].slice(0, 2)) {
      const host = document.createElement('div');
      host.className = 'toast-host';
      host.style.position = 'static';
      host.style.margin = '0 var(--gutter) var(--space-4)';
      host.appendChild(toast);
      page.appendChild(host);
    }
    document.body.prepend(page);
    window.scrollTo(0, 0);
  });
}

const measure = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.toast')].slice(0, 2).map((toast) => {
      const box = (el: Element | null) => {
        const r = el!.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      return {
        host: box(toast.parentElement),
        toast: box(toast),
        words: box(toast.querySelector('.toast__words')),
        action: box(toast.querySelector('.toast__undo')),
        bar: box(toast.querySelector('.toast__bar')),
      };
    }),
  );

const middle = (b: Box) => (b.top + b.bottom) / 2;

test('a short toast keeps one row; a long one drops its button under its words on a phone (375 px)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 375);
  await inHost(page);
  const short = await measure(page);
  expect(short).toHaveLength(2);
  for (const t of short) {
    expect(t.toast.height, 'at least 60 px tall').toBeGreaterThanOrEqual(60 - 0.5);
    expect(Math.abs(middle(t.words) - middle(t.action)), 'one row').toBeLessThanOrEqual(2);
    expect(t.action.left, 'button beside').toBeGreaterThanOrEqual(t.words.right);
    // Under 600 px the toast's two sides are the host's (tr-12).
    expect(Math.abs(t.toast.left - t.host.left), 'fills the host').toBeLessThanOrEqual(1);
    expect(Math.abs(t.toast.right - t.host.right), 'fills the host').toBeLessThanOrEqual(1);
    // The bar, inset the same each side, inside the toast (tr-6).
    expect(Math.abs(t.bar.left - t.toast.left - (t.toast.right - t.bar.right)), 'bar inset evenly').toBeLessThanOrEqual(1);
    expect(t.bar.left - t.toast.left, 'bar inset').toBeGreaterThanOrEqual(8);
    expect(t.bar.bottom, 'bar inside').toBeLessThan(t.toast.bottom);
  }

  await page.evaluate(() => {
    const [undo, action] = [...document.querySelectorAll('.toast')];
    undo!.querySelector('.toast__text')!.textContent = 'Gave Lantern of the drowned causeway wardens to Mirelda Ashgrove-Thistlewaite of the Reedmere';
    action!.querySelector('.toast__text')!.textContent = 'Mirelda Ashgrove-Thistlewaite of the drowned causeway has joined the party.';
    action!.querySelector('.toast__undo')!.textContent = 'Play as Mirelda Ashgrove-Thistlewaite of the drowned causeway';
  });
  for (const t of await measure(page)) {
    expect(t.words.width, 'the words keep most of the width').toBeGreaterThanOrEqual(t.toast.width * 0.7);
    expect(t.action.top - t.words.bottom, 'gap above the button').toBeGreaterThanOrEqual(8 - 0.5);
    expect(t.action.height, 'button height').toBeGreaterThanOrEqual(44);
    expect(t.toast.right - t.action.right, 'button at the right').toBeLessThanOrEqual(8 + 1);
    expect(t.toast.right, 'on the screen').toBeLessThanOrEqual(375);
  }
});

test('from tablet width a long toast keeps Undo beside its words; a button wider than half drops under (1180 px)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 1180);
  await inHost(page);
  for (const t of await measure(page)) {
    expect(t.toast.width, 'a short toast is narrower than the host').toBeLessThan(t.host.width - 1);
    expect(t.toast.height, 'at least 60 px tall').toBeGreaterThanOrEqual(60 - 0.5);
  }
  await page.evaluate(() => {
    const [undo, action] = [...document.querySelectorAll('.toast')];
    undo!.querySelector('.toast__text')!.textContent =
      'Gave Lantern of the drowned causeway wardens and the reed-grey stole of the heron to Mirelda Ashgrove-Thistlewaite of the Reedmere';
    action!.querySelector('.toast__text')!.textContent = 'Mirelda Ashgrove-Thistlewaite of the drowned causeway has joined the party.';
    action!.querySelector('.toast__undo')!.textContent = 'Play as Mirelda Ashgrove-Thistlewaite of the drowned causeway and the Reedmere';
  });
  const [undo, action] = await measure(page);
  // Undo stays beside the wrapped words, in their row band, at least 44 px tall and 8 px clear of them.
  expect(undo!.words.height, 'the words wrap').toBeGreaterThan(40);
  expect(undo!.action.left - undo!.words.right, 'Undo beside, 8 px clear').toBeGreaterThanOrEqual(8 - 0.5);
  expect(undo!.action.top, 'Undo in the words’ band').toBeGreaterThanOrEqual(undo!.words.top - 1);
  expect(undo!.action.bottom, 'Undo in the words’ band').toBeLessThanOrEqual(undo!.words.bottom + 1);
  expect(undo!.action.height).toBeGreaterThanOrEqual(44);
  // A button wider than half the toast drops under, at the right.
  expect(action!.action.top - action!.words.bottom, 'the wide button under').toBeGreaterThanOrEqual(8 - 0.5);
  expect(action!.toast.right - action!.action.right, 'at the right').toBeLessThanOrEqual(8 + 1);
});

// Purpose: "Saved" (words only) is never narrower than five taps from tablet width, so its bar reads as a countdown (tr-17).
test('a words-only toast is at least 220 px wide (1180 px)', async ({ page }) => {
  await open(page, 1180);
  const width = await page.evaluate(() => {
    const saved = [...document.querySelectorAll('.toast')].find((t) => t.querySelector('.toast__text')!.textContent === 'Saved')!;
    return saved.getBoundingClientRect().width;
  });
  expect(width).toBeGreaterThanOrEqual(220 - 0.5);
});

// Purpose: an action whose own label is too long for one line wraps it with every line ending at the right, not
// centred, so the action still reads as sitting at the toast's right (375 px).
test("a long action label's lines end at the toast's right (375 px)", async ({ page }) => {
  await open(page, 375);
  const lines = await page.evaluate(() => {
    const action = [...document.querySelectorAll('.toast')][1]!;
    action.querySelector('.toast__text')!.textContent = 'Mirelda Ashgrove-Thistlewaite of the drowned causeway has joined the party.';
    const button = action.querySelector('.toast__undo')!;
    button.textContent = 'Play as Mirelda Ashgrove-Thistlewaite of the drowned causeway';
    const range = document.createRange();
    range.selectNodeContents(button);
    const tops = new Map<number, number>();
    for (const r of range.getClientRects()) tops.set(Math.round(r.top), Math.max(tops.get(Math.round(r.top)) ?? 0, r.right));
    const padding = parseFloat(getComputedStyle(button).paddingRight) + parseFloat(getComputedStyle(button).borderRightWidth);
    return { rights: [...tops.values()], end: button.getBoundingClientRect().right - padding };
  });
  expect(lines.rights.length).toBeGreaterThanOrEqual(2);
  for (const right of lines.rights) expect(Math.abs(lines.end - right)).toBeLessThanOrEqual(2);
});

// Purpose (sm-1, the lead's toast words): the sun and moon flip's longer toast, "Out and about today: On. Active
// tonight: Off." with Undo, follows the toast's rule at 375 px: on one row, or its Undo under the words.
test("the town switches' two-part toast keeps the toast's rule (375 px)", async ({ page }) => {
  await open(page, 375);
  const t = await page.evaluate(() => {
    const toast = [...document.querySelectorAll('.toast')][0]!;
    toast.querySelector('.toast__text')!.textContent = 'Out and about today: On. Active tonight: Off.';
    const box = (el: Element | null) => {
      const r = el!.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    return { toast: box(toast), words: box(toast.querySelector('.toast__words')), action: box(toast.querySelector('.toast__undo')) };
  });
  const oneRow = Math.abs(middle(t.words) - middle(t.action)) <= 2;
  if (oneRow) {
    expect(t.action.left).toBeGreaterThanOrEqual(t.words.right);
  } else {
    expect(t.action.top - t.words.bottom).toBeGreaterThanOrEqual(8 - 0.5);
    expect(t.action.height).toBeGreaterThanOrEqual(44);
  }
  expect(t.toast.right).toBeLessThanOrEqual(375);
});

// Purpose: holding the bar still for the width checks must not hide a bar that stopped draining. With motion allowed,
// the bar's scale shrinks over a short wait. The gallery's toasts run for minutes, so the change in a second is under a
// pixel: it is read from the bar's computed transform (its horizontal scale), not from its box.
test('with motion allowed, the bar still drains (375 px)', async ({ page }) => {
  // The configs turn motion off for every spec; this test is about motion, so it turns it back on.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 375);
  const scale = () =>
    page.evaluate(() => {
      const t = getComputedStyle(document.querySelector('.toast .toast__bar')!).transform;
      return t === 'none' ? 1 : new DOMMatrixReadOnly(t).a;
    });
  const first = await scale();
  await page.waitForTimeout(1000);
  expect(await scale()).toBeLessThan(first);
});
