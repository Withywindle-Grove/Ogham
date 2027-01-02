// A fault in the code, for the guards' checks (#2694, #2696): the page's own file is served with a fault in the part.
import { expect, type Page } from '@playwright/test';

/**
 * `file` under src/, and the exported function in it that throws from now on; with `onlyIn`, in the campaign of that
 * name alone. Gives back how to mend it.
 */
export async function breakPart(page: Page, file: string, part: string, onlyIn?: string): Promise<() => Promise<void>> {
  const url = `**/src/${file}*`;
  await page.route(url, async (route) => {
    const code = await (await route.fetch()).text();
    const head = `export function ${part}(`;
    const start = code.indexOf(head);
    expect(start).toBeGreaterThan(-1);
    const when = onlyIn === undefined ? '' : `if (props.campaign.name === ${JSON.stringify(onlyIn)}) `;
    const body = `export function ${part}(props) { ${when}throw new Error('${part} is broken'); return ${part}Unbroken(props); }\nfunction ${part}Unbroken(`;
    // Not stored: with the real file's tag on it, the browser would show the broken one again after it is mended.
    await route.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store' }, body: code.slice(0, start) + body + code.slice(start + head.length) });
  });
  return () => page.unroute(url);
}
