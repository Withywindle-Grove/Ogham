// `npm run pack:trial -- book` (spec pack-creator-test-book, TB1): prints the invented test book to its PDF with the
// browser Playwright already uses, and keeps the source's stamp beside it (pack-trial-stamp.mjs).
//
// The source is scripts/fixtures/pack-trial/book/source/: book.css, and the book's parts as *.html, joined in name
// order. A part holds whole pages, <section class="page" data-page="<printed number>">; a page is one sheet of the
// PDF, so nothing flows from one page to the next by itself. Words that do not fit, a contents line that names no
// heading on its page, or a font that did not load stop the print: the PDF would be wrong with nobody seeing it.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromiumPath } from './frames.mjs';
import { BOOK_DIR, BOOK_PDF, stampBook } from './pack-trial-stamp.mjs';

const SOURCE = join(BOOK_DIR, 'source');

/** The whole book as one HTML page; its links are read from the source's folder. */
function bookHtml() {
  const files = readdirSync(SOURCE).sort();
  const parts = files.filter((name) => name.endsWith('.html'));
  // A page opened from a file can't fetch another file, so each *.json is put in the page, under its name.
  const data = files.filter((name) => name.endsWith('.json')).map((name) => `<script type="application/json" id="${name.slice(0, -5)}">${readFileSync(join(SOURCE, name), 'utf8')}</script>`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mire Rules</title>
<base href="${pathToFileURL(SOURCE).href}/"><link rel="stylesheet" href="book.css"></head><body>
${data.join('\n')}
${parts.map((name) => readFileSync(join(SOURCE, name), 'utf8')).join('\n')}</body></html>`;
}

/** Runs in the browser: what is wrong with the pages as they are laid out, one line each. */
function pageFaults() {
  const faults = [];
  const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const name = (page) => (page.dataset.page ? `page ${page.dataset.page}` : `the page "${words(page).slice(0, 20)}"`);
  for (const page of document.querySelectorAll('.page')) {
    // A column that overflows makes a third column, to the right.
    for (const box of [page, ...page.querySelectorAll('.columns')]) {
      if (box.scrollHeight > box.clientHeight || box.scrollWidth > box.clientWidth) faults.push(`${name(page)}: its words do not fit`);
    }
  }
  for (const line of document.querySelectorAll('.contents li')) {
    const [title, number] = [...line.children].map(words);
    const headings = [...document.querySelectorAll(`[data-page="${number}"] :is(h1, h2, h3, h4)`)].map(words);
    if (!headings.includes(title)) faults.push(`the contents page gives "${title}" on page ${number}, which has no such heading`);
  }
  for (const font of document.fonts) if (font.status === 'error') faults.push(`the font ${font.family} did not load`);
  return faults;
}

/** Opens the book in the browser, laid out as it is printed, and gives what `work(tab)` gives. */
export async function withBook(work) {
  const { chromium } = await import('@playwright/test');
  const temporary = mkdtempSync(join(tmpdir(), 'pack-trial-'));
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  try {
    const html = join(temporary, 'book.html');
    writeFileSync(html, bookHtml());
    const tab = await browser.newPage();
    await tab.emulateMedia({ media: 'print' });
    await tab.goto(pathToFileURL(html).href);
    await tab.evaluate(() => document.fonts.ready);
    return await work(tab);
  } finally {
    await browser.close();
    rmSync(temporary, { recursive: true, force: true });
  }
}

/** The step, given the words after its name; gives the exit code. */
export async function run() {
  const faults = await withBook(async (tab) => {
    const found = await tab.evaluate(pageFaults);
    if (found.length === 0) await tab.pdf({ path: join(BOOK_DIR, BOOK_PDF), preferCSSPageSize: true, printBackground: true });
    return found;
  });
  if (faults.length > 0) {
    console.error(`The book was not printed:\n${faults.map((fault) => `- ${fault}`).join('\n')}`);
    return 1;
  }
  console.log(`Printed ${join(BOOK_DIR, BOOK_PDF)}\nThe book's stamp: ${stampBook()}`);
  return 0;
}
