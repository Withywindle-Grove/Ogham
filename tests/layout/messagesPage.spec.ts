// Messages in the standard look (#2507; pictures messages-…, thread-… and new-message-…, approved by Francis 2026-12-29),
// in a real browser. Test pictures: test-results/layout-screens/messages-<state>-<width>-<scheme>.png. Purposes:
//   1. In each state nothing overlaps or scrolls sideways, axe finds no serious problem, and no older typeface is left.
//   2. The list is one raised tile with thin solid lines, none under the last row; the first row holds New message, with
//      as much space over it as under it. The space above the first name is the space at its side.
//   3. A thread opens on its end: the newest message and the whole field with its buttons are in view, and the first row
//      stays.
//   4. Attach and Send are equal halves, 56 px high, under the toggle, Send at the right; a player's Send fills the row.
//      The toggle is right beside its words.
//   5. To has its ⓘ right beside it; a tap opens the sentence.
//   6. A long name over a thread wraps beside Back, and never goes under the ✕.
//   7. Escape on a pop-up over the panel closes the pop-up alone. In an opened picture Tab goes round the pop-up, Escape
//      closes it alone, and the focus goes back to the picture in the thread (#2566).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { inkSpace, olderFamilies, rowSpace } from './panelPage.ts';
import { openTab } from './playerTabs.ts';

const panel = (page: Page) => page.locator('.log-panel');

/** Messages, from the top row (on a phone and for a player: from the menu). */
async function messages(page: Page, query = '', as = 'gm') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=${as}${query}`);
  await page.getByRole('button', { name: /^The Drowned Marches/ }).first().click();
  if (as === 'gm') await openTab(page, 'Players');
  const top = page.locator('.top-row').first();
  const button = top.getByRole('button', { name: /^Messages/ });
  const menu = top.getByRole('button', { name: 'Menu' });
  await expect(button.or(menu).first()).toBeVisible();
  if (await button.isVisible()) await button.click();
  else {
    await menu.click();
    await page.locator('.dialog--drawer:not(.dialog--preview)').getByRole('button', { name: /^Messages/ }).click();
  }
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByText('Loading…')).toHaveCount(0);
}

async function thread(page: Page, query = '&messages=thread', name: RegExp = /^Wren/) {
  await messages(page, query);
  await panel(page).getByRole('button', { name }).click();
  await expect(panel(page).getByLabel('Message', { exact: true })).toBeVisible();
}

async function newMessage(page: Page) {
  await messages(page, '&party=five');
  await panel(page).getByRole('button', { name: 'New message' }).click();
  await panel(page).getByRole('group', { name: 'To' }).getByRole('button').first().click();
}

interface State {
  name: string;
  open: (page: Page) => Promise<void>;
}

const STATES: State[] = [
  { name: 'list', open: (page) => messages(page, '&messages=thread') },
  { name: 'list-many', open: (page) => messages(page, '&messages=many') },
  {
    name: 'failed',
    open: async (page) => {
      await messages(page, '&messages=failed');
      await expect(panel(page).getByRole('alert')).toHaveText("Couldn't load the messages. Check your connection.");
    },
  },
  {
    name: 'thread',
    open: async (page) => {
      await thread(page);
      await panel(page).getByLabel('Message', { exact: true }).fill('He says a name you do not know: Sorrel.');
    },
  },
  { name: 'thread-many', open: (page) => thread(page, '&messages=many', /^Wilhelmina/) },
  {
    name: 'thread-empty',
    open: async (page) => {
      await thread(page, '');
      await expect(panel(page).getByText('No messages yet.')).toBeVisible();
    },
  },
  {
    name: 'waiting',
    open: async (page) => {
      await thread(page);
      await page.context().setOffline(true);
      await panel(page).getByLabel('Message', { exact: true }).fill('He says a name you do not know: Sorrel.');
      await panel(page).getByRole('button', { name: 'Send' }).click();
      await expect(panel(page).getByText('Sends when back online')).toBeVisible();
    },
  },
  { name: 'picture-gm', open: (page) => thread(page, '&messages=picture') },
  {
    name: 'player',
    open: async (page) => {
      await messages(page, '&messages=picture', 'player');
      await expect(panel(page).getByText('Gone from this device once you close it.')).toBeVisible();
    },
  },
  { name: 'player-two', open: (page) => messages(page, '&messages=two', 'player') },
  { name: 'new', open: newMessage },
  {
    name: 'attach',
    open: async (page) => {
      await thread(page);
      await panel(page).getByRole('button', { name: 'Attach' }).click();
      await expect(page.getByRole('dialog', { name: 'Attach' })).toBeVisible();
    },
  },
  {
    name: 'picture-full',
    open: async (page) => {
      await thread(page, '&messages=picture');
      await panel(page).getByRole('button', { name: /lantern-light/ }).click();
      await expect(page.locator('img.messages__full')).toBeVisible();
    },
  },
];

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  const phone = size.width < 700;
  const side = phone ? 16 : 24;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Messages (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      for (const state of STATES) {
        // Purpose 1.
        test(state.name, async ({ page }) => {
          await state.open(page);
          expect(await olderFamilies(panel(page))).toEqual([]);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/messages-${state.name}-${size.width}-${scheme}.png` });
        });
      }
    });
  }

  test.describe(`Messages, its rules (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light', reducedMotion: 'reduce' });

    // Purpose 2.
    test('the list is one raised tile, with even spaces and thin lines', async ({ page }) => {
      await messages(page, '&messages=thread');
      await expect(panel(page).locator('.messages__list.tile-surface')).toHaveCount(1);
      const under = await panel(page).locator('.messages__list > li').evaluateAll((rows) => rows.map((row) => `${getComputedStyle(row).borderBottomStyle} ${getComputedStyle(row).borderBottomWidth}`));
      expect(under.length).toBeGreaterThan(1);
      expect(under.pop()).toMatch(/ 0px$/);
      expect(new Set(under)).toEqual(new Set(['solid 1px']));
      const row = await rowSpace(panel(page));
      expect(Math.abs(row.over - row.under)).toBeLessThanOrEqual(1);
      const list = await inkSpace(panel(page).locator('.messages__list'), '.messages__name');
      expect(Math.abs(list.top - side)).toBeLessThanOrEqual(1);
      expect(Math.abs(list.side - side)).toBeLessThanOrEqual(1);
    });

    // Purposes 3 and 6.
    test('a long thread opens on its end, under a name that keeps clear of the ✕', async ({ page }) => {
      await thread(page, '&messages=many', /^Wilhelmina/);
      await expect(panel(page).locator('.messages__bubble').last()).toBeInViewport({ ratio: 0.5 });
      await expect(panel(page).getByRole('button', { name: 'Send' })).toBeInViewport({ ratio: 1 });
      await expect(panel(page).getByRole('button', { name: 'Back to Messages' })).toBeInViewport({ ratio: 1 });
      const box = async (role: 'heading' | 'button', name: RegExp) => (await panel(page).getByRole(role, { name }).boundingBox())!;
      const [back, title, close] = [await box('button', /^Back to/), await box('heading', /^Wilhelmina/), await box('button', /^Close$/)];
      expect(title.x).toBeGreaterThanOrEqual(back.x + back.width);
      expect(title.x + title.width).toBeLessThanOrEqual(close.x + 0.5);
      // Back and the ✕ stand on one line, the name's first.
      expect(Math.abs(back.y + back.height / 2 - (close.y + close.height / 2))).toBeLessThanOrEqual(2);

      // A player's page opens with the thread itself: it is on its end too.
      await messages(page, '&messages=picture', 'player');
      await expect(panel(page).getByRole('button', { name: 'Send' })).toBeInViewport({ ratio: 1 });
      await expect(panel(page).getByRole('button', { name: 'Close the message' })).toBeInViewport({ ratio: 1 });
    });

    // Purpose 4.
    test('Attach and Send are equal halves under the toggle; a player has Send alone', async ({ page }) => {
      await thread(page);
      const foot = panel(page).locator('.dialog__actions');
      await expect(foot.getByRole('button')).toHaveText(['Attach', 'Send']);
      const [attach, send] = await foot.getByRole('button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
      expect(Math.round(attach!.width)).toBe(Math.round(send!.width));
      expect([Math.round(attach!.height), Math.round(send!.height)]).toEqual([56, 56]);
      expect(Math.round(send!.left - attach!.right)).toBe(8);
      const toggle = (await panel(page).getByRole('switch', { name: 'Disappears once read' }).boundingBox())!;
      expect(toggle.y + toggle.height).toBeLessThanOrEqual(attach!.top);
      // The toggle stands beside its words, not at the far end of the tile.
      const [words, track] = await panel(page).locator('.switch > *').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().toJSON() as DOMRect));
      expect(Math.round(track!.left - words!.right)).toBeLessThanOrEqual(12);
      const field = await inkSpace(panel(page).locator('textarea'), 'textarea');
      expect(Math.abs(field.top - field.side)).toBeLessThanOrEqual(1);

      await messages(page, '&messages=thread', 'player');
      await expect(foot.getByRole('button')).toHaveText(['Send']);
      const [alone, whole] = [(await foot.getByRole('button').boundingBox())!, (await foot.boundingBox())!];
      expect(Math.round(alone.width)).toBe(Math.round(whole.width));
    });

    // Purpose 5.
    test('To has its ⓘ beside it, which opens the sentence', async ({ page }) => {
      await newMessage(page);
      const info = panel(page).getByRole('button', { name: /^Pick one or more characters/ });
      const gap = await panel(page).locator('.messages__to').evaluate((el) => {
        const word = el.querySelector('span')!.getBoundingClientRect();
        return el.querySelector('.info-button')!.getBoundingClientRect().left - word.right;
      });
      expect(gap).toBeLessThanOrEqual(8);
      const to = await inkSpace(panel(page).locator('.messages__composer'), '.messages__to > span');
      expect(Math.abs(to.top - side)).toBeLessThanOrEqual(1.5);
      await info.click();
      const words = page.getByRole('dialog', { name: 'To' });
      await expect(words.getByText("What everyone hears, say aloud.")).toBeVisible();
      expect(await olderFamilies(words)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/messages-to-${size.width}-light.png` });
    });

    // Purpose 7.
    test('Escape closes a pop-up over Messages and keeps the typed words', async ({ page }) => {
      await newMessage(page);
      const field = panel(page).getByLabel('Message', { exact: true });
      await field.fill('Sorrel is the ferryman.');
      await panel(page).getByRole('button', { name: /^Pick one or more characters/ }).click();
      await expect(page.getByRole('dialog', { name: 'To' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'To' })).toHaveCount(0);
      await expect(field).toHaveValue('Sorrel is the ferryman.');
    });

    // Purpose 7.
    test('an opened picture keeps Tab and Escape to itself', async ({ page }) => {
      await thread(page, '&messages=picture');
      const opener = panel(page).getByRole('button', { name: /^Open the picture/ }).first();
      await opener.focus();
      await page.keyboard.press('Enter');
      const picture = page.getByRole('dialog').last();
      await expect(picture).not.toHaveClass(/log-panel/);
      const stops = await picture.locator('button:visible').count();
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i <= stops; i += 1) {
          await page.keyboard.press(key);
          await expect(picture.locator(':focus')).toHaveCount(1);
        }
      }
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
      await expect(panel(page)).toBeVisible();
    });
  });
}
