// The row of choices in a real browser (#2322; page 105, frames 105-3 and 105-3P, approved 2026-12-27), on the gallery's
// `choice-row` section, at 1180 and 375 px, light and dark; its look since std-51 (page 125, frame 125-10, approved
// 2027-01-01; #2820). What it checks, in plain words:
//   1. The rows take the frame's shapes, 48 px high, words of 20 px (16 on a phone); the row is one soft track, and the
//      picked part a raised pill 4 px inside its part, its words bold and in ink, the others muted. With nothing picked
//      every word is in ink. Answers that act at once keep their lines.
//   2. A pick moves no part, though its words turn bold.
//   3. A row takes two rows and then the list as its box gets narrower, and comes back as it gets wider.
//   4. Nothing of the row cuts a focus mark: each part is round, and the row does not hide what leaves a part.
//   8. With movement on, the pill glides to the tapped part, in every shape, and ends where the still one is; a tap on the
//      way acts at once. With Reduce Motion on, nothing runs.
//   9. A state's own colour tints the pill; a choice that players do not see has the closed eye before its word.
//  10. At any width of its box, a part's words keep the room beside them, so none runs past the pill.
//   5. At the Larger text size too: no word cut, no control under 44 px, no accessibility problem.
//   6. The five units of the time row: one line on a tablet, three and then two on a phone (97-H32).
//   7. A text size picked while the row is on the screen: it is measured again, and no word is cut.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const row = (page: Page, label: string) => page.locator('#choice-row').getByRole('group', { name: label, exact: true });
const linesOf = (page: Page, label: string) =>
  row(page, label)
    .getByRole('button')
    .evaluateAll((parts) => {
      const tops = parts.map((p) => Math.round(p.getBoundingClientRect().top));
      return [...new Set(tops)].map((top) => tops.filter((t) => t === top).length);
    });

async function openGallery(page: Page, theme: string, text: 'standard' | 'larger' = 'standard') {
  await page.goto(`/gallery.html?theme=${theme}&size=${text}`);
  await expect(row(page, 'Tongue')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

// Purpose 8. The pill's place is read from the running movement, held at its start and let go to its end.
for (const size of SIZES) {
  test.describe(`The gliding pill (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'no-preference' });

    test('glides to the tapped part in every shape, and ends in its place', async ({ page }) => {
      await openGallery(page, 'light');
      for (const [label, from, to] of [
        ['Time', 'Hours', 'Days'],
        ['How long', 'Until removed', 'Turns'],
        ['Text size', 'Large', 'Larger'],
        ['The bell', 'Leave it with the ferryman', 'Take it along, and hope'],
        ['Go to rows', '30s', '10s'],
      ] as const) {
        const seen = await row(page, label).evaluate(
          async (el, names) => {
            const part = (name: string) => [...el.children].find((p) => p.textContent === name) as HTMLElement;
            const [was, now] = [part(names[0]), part(names[1])];
            now.click();
            await new Promise(requestAnimationFrame);
            const [move] = el.getAnimations({ subtree: true });
            if (!move) return 'no movement';
            move.pause();
            move.currentTime = 0;
            const pill = getComputedStyle(now, '::before');
            const at = new DOMMatrix(pill.transform);
            const near = (a: number, b: number) => Math.abs(a - b) < 1.5;
            const start = near(now.offsetLeft + at.e, was.offsetLeft) && near(now.offsetTop + at.f, was.offsetTop) && near(parseFloat(pill.width), was.offsetWidth - 8) && near(parseFloat(pill.height), was.offsetHeight - 8);
            move.play();
            await move.finished;
            const own = getComputedStyle(now, '::before');
            const end = own.transform === 'none' && near(parseFloat(own.width), now.offsetWidth - 8) && near(parseFloat(own.height), now.offsetHeight - 8);
            return { start, end, pressed: now.getAttribute('aria-pressed') };
          },
          [from, to] as const,
        );
        expect(seen, label).toEqual({ start: true, end: true, pressed: 'true' });
      }
    });

    test('a tap on the way acts at once', async ({ page }) => {
      await openGallery(page, 'light');
      const time = row(page, 'Time');
      const picked = await time.evaluate(async (el) => {
        const parts = [...el.children] as HTMLElement[];
        parts[2]!.click();
        await new Promise(requestAnimationFrame);
        parts[0]!.click();
        await new Promise(requestAnimationFrame);
        return [parts.map((p) => p.getAttribute('aria-pressed')), el.getAnimations({ subtree: true }).length];
      });
      expect(picked).toEqual([['true', 'false', 'false'], 1]);
    });
  });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The row of choices (${size.name}, ${scheme})`, () => {
      const phone = size.name === 'phone';
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose 1, and the pictures.
      test('has the frame’s shapes and look', async ({ page }) => {
        await openGallery(page, scheme);
        expect(await linesOf(page, 'Tongue')).toEqual([2]);
        expect(await linesOf(page, 'Time')).toEqual([3]);
        expect(await linesOf(page, 'Way')).toEqual([4]);
        expect(await linesOf(page, 'Way of exploring')).toEqual([2, 2]);
        expect(await linesOf(page, 'The bell')).toEqual([1, 1, 1]);
        expect(await linesOf(page, 'Text size')).toEqual([2, 1]);
        const look = await row(page, 'Time').evaluate((el) => {
          const colour = (token: string) => {
            const probe = el.appendChild(document.createElement('i'));
            probe.style.color = `var(${token})`;
            const drawn = getComputedStyle(probe).color;
            probe.remove();
            return drawn;
          };
          const of = (part: Element) => {
            const s = getComputedStyle(part);
            const pill = getComputedStyle(part, '::before');
            return {
              height: part.getBoundingClientRect().height,
              face: s.fontFamily.split(',')[0]!.replace(/["']/g, ''),
              size: s.fontSize,
              weight: s.fontWeight,
              ink: s.color === colour('--ink'),
              muted: s.color === colour('--muted'),
              pill: pill.content === 'none' ? null : { fill: pill.backgroundColor === colour('--choice-pill'), height: pill.height, inside: pill.left, raised: pill.boxShadow !== 'none' },
            };
          };
          const track = getComputedStyle(el);
          return { height: el.getBoundingClientRect().height, track: track.backgroundColor === colour('--choice-track'), line: track.borderTopColor === colour('--choice-track-line'), hours: of(el.children[1]!), days: of(el.children[2]!) };
        });
        const part = { height: 48, face: 'Bitter', size: phone ? '16px' : '20px' };
        expect(look).toEqual({
          height: 50,
          track: true,
          line: true,
          hours: { ...part, weight: '700', ink: true, muted: false, pill: { fill: true, height: '40px', inside: '4px', raised: true } },
          days: { ...part, weight: '400', ink: false, muted: true, pill: null },
        });
        const words = (label: string) => row(page, label).getByRole('button').first().evaluate((el) => getComputedStyle(el).color);
        const ink = await page.evaluate(() => getComputedStyle(document.body).color);
        expect([await words('Load'), await words('Who won?')]).toEqual([ink, ink]);
        expect(await row(page, 'Who won?').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(await row(page, 'Load').evaluate((el) => getComputedStyle(el).backgroundColor));
        await page.locator('#choice-row').screenshot({ path: `test-results/layout-screens/choice-row-${size.width}-${scheme}.png` });
      });

      // Purpose 2.
      test('a pick moves no part', async ({ page }) => {
        await openGallery(page, scheme);
        // Against the row's own corner: the tap scrolls the long page to it.
        const boxes = () =>
          row(page, 'Load').evaluate((el) => {
            const at = el.getBoundingClientRect();
            return [...el.children].map((p) => p.getBoundingClientRect()).map((p) => [p.left - at.left, p.top - at.top, p.width, p.height].map((n) => Math.round(n * 10) / 10));
          });
        const before = await boxes();
        await row(page, 'Load').getByRole('button', { name: 'In slots' }).click();
        await expect(row(page, 'Load').getByRole('button', { name: 'In slots' })).toHaveAttribute('aria-pressed', 'true');
        expect(await boxes()).toEqual(before);
      });

      // Purposes 3 and 4.
      test('two rows, then the list, and back; each part round', async ({ page }) => {
        await openGallery(page, scheme);
        const ways = row(page, 'Way of exploring');
        const box = async (width: number) => ways.evaluate((el, px) => ((el.parentElement!.style.inlineSize = `${px}px`), undefined), width);
        const round = async () => {
          expect(await ways.getByRole('button').evaluateAll((parts) => parts.map((p) => getComputedStyle(p).borderRadius))).toEqual(['24px', '24px', '24px', '24px']);
          await expect(ways).toHaveCSS('overflow', 'visible');
        };
        await box(700);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([4]);
        await round();
        await box(320);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([2, 2]);
        await round();
        await expect(ways).toHaveCSS('border-radius', '24px');
        await box(180);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([1, 1, 1, 1]);
        await round();
        await box(700);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([4]);
      });

      // Purpose 10: the trap's "Disarmed" and "Spell book: 3" ran past their pill on a phone (#2820, its own pictures).
      test('at any width of its box, the words keep their room inside the pill', async ({ page }) => {
        await openGallery(page, scheme);
        const near = await page.locator('#choice-row').evaluate(async (section) => {
          const rows = [...section.querySelectorAll<HTMLElement>('.button-row--choice:not(.button-row--slide):not(.level-tabs)')];
          const found: string[] = [];
          for (let width = 420; width >= 200; width -= 20) {
            for (const el of rows) el.parentElement!.style.inlineSize = `${width}px`;
            // The row is shaped in the frame after its box's change.
            for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
            for (const el of rows) {
              for (const part of el.children) {
                const words = part.querySelector('.button-row__words')!.getBoundingClientRect();
                const box = part.getBoundingClientRect();
                if (words.left - box.left < 7 || box.right - words.right < 7) found.push(`${width}: ${part.textContent}`);
              }
            }
          }
          return { rows: rows.length > 5, found };
        });
        expect(near).toEqual({ rows: true, found: [] });
      });

      // Purpose 9.
      test('a state’s own colour, and the closed eye', async ({ page }) => {
        await openGallery(page, scheme);
        const fill = (label: string, name: string) => row(page, label).getByRole('button', { name, exact: true }).evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
        expect(await fill('The snare', 'Safe')).not.toBe(await fill('Load', 'In coins'));
        expect(await fill('The snare', 'Safe')).not.toBe(await fill('Make', 'Fine, not shown to players'));
        expect(await row(page, 'Make').getByRole('button').evaluateAll((parts) => parts.map((p) => p.querySelectorAll('svg').length))).toEqual([0, 1, 1]);
      });

      // Purpose 8, the still half: the test set-up asks for Reduce Motion.
      test('nothing runs with Reduce Motion on', async ({ page }) => {
        await openGallery(page, scheme);
        const time = row(page, 'Time');
        await time.getByRole('button', { name: 'Days' }).click();
        expect(await time.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      });

      // Purpose 5.
      test('stays whole at the Larger text size', async ({ page }) => {
        await openGallery(page, scheme, 'larger');
        const wrong = await page.locator('#choice-row .button-row > button').evaluateAll((parts) =>
          parts.filter((p) => p.scrollWidth > p.clientWidth + 1 || Math.min(p.getBoundingClientRect().width, p.getBoundingClientRect().height) < 44).map((p) => p.textContent),
        );
        expect(wrong).toEqual([]);
        expect(await accessibilityProblems(page, '#choice-row')).toEqual([]);
        await page.locator('#choice-row').screenshot({ path: `test-results/layout-screens/choice-row-larger-${size.width}-${scheme}.png` });
      });

      // Purpose 7.
      test('takes a new text size while it stands open', async ({ page }) => {
        await openGallery(page, scheme);
        const parts = page.locator('#choice-row .button-row > button');
        const cut = () => parts.evaluateAll((all) => all.filter((p) => p.scrollWidth > p.clientWidth + 1).map((p) => p.textContent));
        expect(await cut()).toEqual([]);
        // As the Text size row does it (applyTextSize).
        await page.evaluate(() => {
          document.documentElement.style.setProperty('--text-scale', '1.25');
          document.documentElement.dataset.textSize = 'larger';
        });
        await expect.poll(() => parts.first().evaluate((p) => getComputedStyle(p).fontSize)).toBe(phone ? '20px' : '25px');
        await expect.poll(cut).toEqual([]);
      });

      // Purpose 6: as wide as the status list's pop-up leaves them.
      test('five units: one line by their words, or three and then two', async ({ page }) => {
        await openGallery(page, scheme);
        const units = row(page, 'How long');
        await units.scrollIntoViewIfNeeded();
        expect(await linesOf(page, 'How long')).toEqual(phone ? [3, 2] : [5]);
        const [least, right] = await units.evaluate((el) => [Math.min(...[...el.children].map((p) => p.getBoundingClientRect().width)), el.getBoundingClientRect().right]);
        expect(least).toBeGreaterThanOrEqual(44);
        expect(right).toBeLessThanOrEqual(size.width);
      });
    });
  }
}
