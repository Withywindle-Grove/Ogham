// Records what Chromium ran on each page of a Playwright run, for scripts/layout-undrawn.mjs, which loads this file
// into the test workers (NODE_OPTIONS --import). It wraps chromium.launch, so no layout spec changes. Where
// UNDRAWN_OUT is not set it does nothing.
// A page that opens an address a second time drops what V8 counted on the first one, so the record is saved before
// each goto, reload or step back or forward, and recording starts again (retro of the visual reworks, finding 1:
// ConvertWithAi.tsx:35 was listed as undrawn, though the first of its two openings drew it). An address the app opens
// by itself is not caught.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const LEAVES_THE_PAGE = ['goto', 'reload', 'goBack', 'goForward'];

/** Makes `page` save its coverage before each new address and at its close. Returns the closing save. */
async function recordPage(page, { save, lost }) {
  const start = () => page.coverage.startJSCoverage({ resetOnNavigation: false });
  const stop = async () => {
    try {
      save(await page.coverage.stopJSCoverage());
    } catch (e) {
      lost(e);
    }
  };
  let closing;
  const finish = () => (closing ??= stop());
  await start();
  for (const name of LEAVES_THE_PAGE) {
    const leave = page[name].bind(page);
    page[name] = async (...args) => {
      if (!closing) {
        await stop();
        await start();
      }
      return leave(...args);
    };
  }
  const close = page.close.bind(page);
  page.close = async (...args) => {
    await finish();
    return close(...args);
  };
  return finish;
}

/**
 * Makes every page `browserType` opens from now on record its coverage: `save(entries)` gets each record, `lost(error)`
 * each one that could not be read.
 */
export function recordBrowser(browserType, sinks) {
  const launch = browserType.launch.bind(browserType);
  browserType.launch = async (...options) => {
    const browser = await launch(...options);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (...contextOptions) => {
      const context = await newContext(...contextOptions);
      const finishes = [];
      const newPage = context.newPage.bind(context);
      context.newPage = async () => {
        const page = await newPage();
        finishes.push(await recordPage(page, sinks));
        return page;
      };
      const close = context.close.bind(context);
      context.close = async (...args) => {
        await Promise.all(finishes.map((finish) => finish()));
        return close(...args);
      };
      return context;
    };
    return browser;
  };
}

const out = process.env.UNDRAWN_OUT;
if (out) {
  const { chromium } = await import('@playwright/test');
  const wanted = new Set(JSON.parse(readFileSync(path.join(out, 'files.json'), 'utf8')));
  let count = 0;
  recordBrowser(chromium, {
    save: (entries) => {
      const kept = entries.filter((entry) => wanted.has(new URL(entry.url).pathname.slice(1)));
      writeFileSync(path.join(out, `record-${process.pid}-${count++}.json`), JSON.stringify(kept));
    },
    lost: (e) => appendFileSync(path.join(out, 'lost.txt'), `${String(e.message).split('\n')[0]}\n`),
  });
}
