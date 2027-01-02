// The print trial page (gallery-print.html; docs/specs/print-sheets.md, PRS1 and PRS4; #1975, #1978). Purposes, in
// plain words:
//   A. The page makes a PDF of two pages from the invented sheet and gives it to a PC as a download with the
//      character's name.
//   B. It fits an iPad and a phone: no sideways scroll, a target of 44 px or more, axe clean.
//   C. The app's own drawing (PRS4; #1978) puts the name and the portrait on the page, in their boxes, and a place
//      without a box stays as the empty sheet has it.
//   D. A character with more than its boxes hold gets one more page, and the PDF holds it.
//   E. The sheet's letters are loaded in two weights under a name of their own, so the app's headings keep theirs.
import { expect, type Page, test } from '@playwright/test';
import lowMarsh from '../../src/testing/printSheet/low-marsh.json' with { type: 'json' };
import { accessibilityProblems } from './checks.ts';
import { SOURCE_PAGES } from './sourcePages.ts';

test.use({ baseURL: SOURCE_PAGES });

/** The invented sheet is on A4, and a box is in tenths of a point: left, top, width, height. */
const A4 = { width: 5953, height: 8419 };
const boxOf = (show: string) => lowMarsh.printed.boxes.find((box) => box.page === 1 && box.show === show)!.box;

/** How dark a place of the first page is, from 0 (white) to 1 (black), as drawn and on the empty sheet. */
const darkness = (page: Page, place: number[]) =>
  page.evaluate(
    async ({ place, paper }) => {
      const [left, top, width, height] = place as [number, number, number, number];
      const drawn = document.querySelector<HTMLImageElement>('.print-trial__pages img')!;
      const empty = new Image();
      empty.src = '/src/testing/printSheet/low-marsh-front.png';
      await Promise.all([drawn.decode(), empty.decode()]);
      const [filled, before] = [drawn, empty].map((picture) => {
        const canvas = document.createElement('canvas');
        const scale = 1240 / paper.width;
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const pen = canvas.getContext('2d')!;
        pen.drawImage(picture, -left * scale, -top * scale, 1240, paper.height * scale);
        const dots = pen.getImageData(0, 0, canvas.width, canvas.height).data;
        let dark = 0;
        for (let i = 0; i < dots.length; i += 4) dark += 1 - (dots[i]! + dots[i + 1]! + dots[i + 2]!) / 765;
        return dark / (dots.length / 4);
      });
      return { filled: filled!, before: before! };
    },
    { place, paper: A4 },
  );

/** Taps the button on a PC, and reads the file that the page hands to the browser. */
async function pdfFrom(page: Page, address: string): Promise<{ name: string; pdf: string }> {
  await page.addInitScript(() => {
    const real = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (file: Blob) => {
      (window as unknown as { given: Blob }).given = file;
      return real(file);
    };
  });
  await page.goto(address);
  const button = page.getByRole('button', { name: 'Print or save' });
  await expect(button).toBeVisible({ timeout: 20_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const pdf = await page.evaluate(async () => new TextDecoder('latin1').decode(await (window as unknown as { given: Blob }).given.arrayBuffer()));
  return { name: download.suggestedFilename(), pdf };
}

test('A. the button gives a PDF of two pages', async ({ page }) => {
  const { name, pdf } = await pdfFrom(page, '/gallery-print.html');
  expect(name).toBe('Brannoch.pdf');
  expect(pdf.startsWith('%PDF-1.4')).toBe(true);
  expect(pdf).toContain('/Count 2');
  expect(pdf.match(/\/Width 2480 \/Height 3508/g)).toHaveLength(2);
  await expect(page.getByText('The PDF is downloaded.')).toBeVisible();
});

for (const [name, width, height] of [
  ['tablet', 1180, 820],
  ['phone', 375, 812],
] as const) {
  test(`B. it fits a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/gallery-print.html');
    const button = page.getByRole('button', { name: 'Print or save' });
    await expect(button).toBeVisible({ timeout: 20_000 });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(await accessibilityProblems(page)).toEqual([]);
  });
}

test('C. the name and the portrait are drawn in their boxes, and the edge of the page stays as it was', async ({ page }) => {
  await page.goto('/gallery-print.html');
  await expect(page.getByRole('img')).toHaveCount(2, { timeout: 20_000 });
  for (const show of ['name', 'portrait']) {
    const { filled, before } = await darkness(page, boxOf(show));
    expect(filled, `${show}: darker than the empty sheet`).toBeGreaterThan(before + 0.02);
  }
  const edge = await darkness(page, [0, 0, A4.width, 200]);
  expect(Math.abs(edge.filled - edge.before), 'the top edge of the page').toBeLessThan(0.005);
});

test('D. more than the boxes hold makes a third page, and the PDF holds it', async ({ page }) => {
  const { pdf } = await pdfFrom(page, '/gallery-print.html?laden');
  await expect(page.getByRole('img', { name: "Page 3 of 3, Brannoch's sheet" })).toBeVisible();
  expect(pdf).toContain('/Count 3');
  // How long the PDF took here and how large it is: for the run's log, never a pass or a fail.
  console.log((await page.getByRole('listitem').filter({ hasText: 'PDF' }).allInnerTexts()).join('; '));
});

test("E. the sheet's letters load in two weights under a name of their own", async ({ page }) => {
  await page.goto('/gallery-print.html');
  await expect(page.getByRole('img')).toHaveCount(2, { timeout: 20_000 });
  const faces = await page.evaluate(() => [...document.fonts].filter(({ family }) => family.includes('Printed sheet')).map(({ weight, status }) => `${weight} ${status}`));
  // Two files a weight: the Latin letters, and those with more marks.
  expect(faces.sort()).toEqual(['400 loaded', '400 loaded', '700 loaded', '700 loaded']);
});
