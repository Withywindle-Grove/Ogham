// Reads a drawn page and names what is off the look (docs/design/look.md): the same check for a drawing and for a built
// screen. It sees shapes, colours and words; spacing, icon size, a colour's meaning and what was lost are for the
// session that answers docs/design/look-checklist.md.
//
// Usage: npm run look:check -- <page.html or http address> [--root <css>] [--tap <name>]... [--width <px>] [--dark]
//   --tap opens the screen first: the buttons to press, by their names, in order.
//   --root reads only one part of the page, such as '[data-frame="79-3"]'. Without it an open pop-up is read alone.
// From a script with its own browser: `await lookFaults(page, root)`, with a Playwright page.
// Exit 0: nothing off. Exit 1: faults. Exit 3: bad arguments, or the page or a button was not found.
// "look at" lines never fail the run: the trial of 29 Dec 2026 found these rules guess wrong too often.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromiumPath } from './frames.mjs';

/* global document, getComputedStyle, NodeFilter */
/** Runs in the page. Gives `[{ rule, sure, what }]`; `sure` false is a "look at". */
function readLook(rootSelector) {
  // The headings that the page keeps black: a place's own name on its card.
  const BLACK_HEADINGS = '.place-page__name';
  const found = [];
  const shown = (el) => {
    const box = el.getBoundingClientRect();
    return box.width > 2 && box.height > 2 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.visually-hidden');
  };
  const words = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
  const add = (rule, el, sure = true) => found.push({ rule, sure, what: `${el.tagName.toLowerCase()}${el.classList[0] ? `.${el.classList[0]}` : ''} "${words(el)}"` });
  const page = getComputedStyle(document.documentElement);
  /** A token's colour as the browser writes it, or null when the page does not have the token. */
  const colour = (token) => {
    if (!page.getPropertyValue(token).trim()) return null;
    const probe = document.createElement('i');
    probe.style.color = `var(${token})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  };

  const openDialog = [...document.querySelectorAll('.dialog')].filter(shown).pop();
  const root = rootSelector ? document.querySelector(rootSelector) : (openDialog ?? document.body);
  if (!root) return null;
  const all = [root, ...root.querySelectorAll('*')].filter(shown);
  if (!root.innerText.trim()) return null;
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim();
  const red = colour('--book-label');
  const main = colour('--accent');
  if (!red) found.push({ rule: 'heading colours not checked', sure: false, what: 'the page has no --book-label' });

  for (const el of all) {
    const style = getComputedStyle(el);
    const own = ownText(el);
    const face = style.fontFamily.split(',')[0].replace(/["']/g, '');
    if (/\p{L}{2}/u.test(own) && !/^(Bitter|Alegreya Sans SC)$/.test(face)) add(`typeface ${face}`, el);
    // In a long line the word may be the book's own.
    if (/\bAverage\b/.test(own)) add('the word "Average"', el, own.length <= 60);
    if (['Top', 'Bottom', 'Left', 'Right'].some((side) => /double|dotted/.test(style[`border${side}Style`]) && parseFloat(style[`border${side}Width`]) > 0)) {
      add('dotted or double line', el);
    }
    if (/^H[2-6]$/.test(el.tagName) && !el.closest('button') && !el.matches(BLACK_HEADINGS) && red && style.color !== red) add('heading not red', el);
    if (el.matches('.tile-surface') && el.parentElement?.closest('.tile-surface')) add('tile in a tile', el, false);
    if (el.tagName === 'INPUT' && (el.type === 'number' || el.inputMode === 'numeric') && !el.parentElement.querySelector('button')) {
      add('number with no − and +', el, false);
    }
    if (el.tagName !== 'BUTTON') continue;
    if (/^(Buy|Pay)\b/.test(el.textContent.trim())) add('"Buy" or "Pay" in a button, not the price', el);
    const height = el.getBoundingClientRect().height;
    const framed = parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none';
    const inPill = el.matches('.button-row > *, .stepper *') || getComputedStyle(el.parentElement).overflow === 'hidden';
    const round = style.borderTopLeftRadius.includes('%') || parseFloat(style.borderTopLeftRadius) >= height / 2 - 2;
    // 64 px and more is a row or a tile that can be tapped, not a button.
    if (framed && words(el) && height < 64 && !inPill && !round) add('square button', el);
    if (/^(About |What |More about)/i.test(el.getAttribute('aria-label') ?? '') && !el.textContent.trim() && gapToWords(el) > 24) {
      add('ⓘ away from its words', el, false);
    }
  }
  const mains = !main ? [] : all.filter((el) => el.tagName === 'BUTTON' && getComputedStyle(el).backgroundColor === main);
  if (mains.length > 1) found.push({ rule: 'more than one main button', sure: false, what: mains.map((el) => `"${words(el)}"`).join(', ') });
  return found;

  /** The px between an element and the nearest words at its left on the same line. */
  function gapToWords(el) {
    const box = el.getBoundingClientRect();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let gap = Infinity;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || el.contains(node)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) {
        if (line.width > 0 && line.bottom > box.top && line.top < box.bottom && line.right <= box.left + 14) gap = Math.min(gap, box.left - line.right);
      }
    }
    return gap;
  }
}

/** What is off the look on a Playwright page as it stands now; null when `root` is not on it or holds no words. */
export async function lookFaults(page, root) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(readLook, root);
}

/** The options from the command line, or { error }. */
export function parseArgs(argv) {
  const opts = { page: undefined, root: undefined, taps: [], width: 1180, dark: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dark') opts.dark = true;
    else if (['--root', '--tap', '--width'].includes(arg)) {
      const value = argv[(i += 1)];
      if (!value) return { error: `${arg} needs a value` };
      if (arg === '--tap') opts.taps.push(value);
      else if (arg === '--root') opts.root = value;
      else opts.width = Number(value);
    } else if (arg.startsWith('--')) return { error: `unknown option ${arg}` };
    else if (opts.page) return { error: 'name one page' };
    else opts.page = arg;
  }
  if (!opts.page) return { error: 'name a page: an .html file or an http address' };
  if (!Number.isInteger(opts.width) || opts.width < 320) return { error: '--width is a whole number of px, 320 or more' };
  return opts;
}

/** The report's lines: one for each rule, with how often and up to three places. */
export function report(faults) {
  const byRule = new Map();
  for (const fault of faults) byRule.set(fault.rule, [...(byRule.get(fault.rule) ?? []), fault]);
  return [...byRule]
    .sort(([, a], [, b]) => Number(b[0].sure) - Number(a[0].sure))
    .map(([rule, hits]) => {
      const more = hits.length > 3 ? `; and ${hits.length - 3} more` : '';
      return `${hits[0].sure ? 'off' : 'look at'}: ${rule} (${hits.length}): ${hits.slice(0, 3).map((hit) => hit.what).join('; ')}${more}`;
    });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.error) throw new Error(opts.error);
  const isFile = !/^https?:/.test(opts.page);
  if (isFile && !existsSync(opts.page)) throw new Error(`${opts.page} is not there`);
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: 820 }, colorScheme: opts.dark ? 'dark' : 'light', reducedMotion: 'reduce' });
    await page.goto(isFile ? pathToFileURL(resolve(opts.page)).href : opts.page);
    for (const name of opts.taps) {
      await page
        .getByRole('button', { name })
        .first()
        .click({ timeout: 10_000 })
        .catch(() => {
          throw new Error(`no button "${name}" could be pressed`);
        });
    }
    await page.waitForLoadState('networkidle');
    const faults = await lookFaults(page, opts.root);
    if (!faults) throw new Error(opts.root ? `nothing with words on the page matches ${opts.root}` : 'the page has no words: did it open?');
    for (const line of report(faults)) console.log(line);
    const off = faults.filter((fault) => fault.sure).length;
    console.log(`look:check: ${off} off, ${faults.length - off} to look at.`);
    process.exitCode = off > 0 ? 1 : 0;
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(`look:check: ${error.message.split('\n')[0]}`);
    process.exitCode = 3;
  });
}
