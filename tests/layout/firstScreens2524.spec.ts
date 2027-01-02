// Sign in, the name, Your campaigns, an invite and About this app in the standard look (#2524; project files
// 2479/8-campaigns-sign-in, approved by Francis 2026-12-29), in a real browser. Test pictures:
// test-results/layout-screens/first-screens-<state>-<width>-<scheme>.png. Purposes, in plain words:
//   1. In each state nothing overlaps or scrolls sideways, axe finds no serious problem, no word but the app's own name
//      is in an old typeface, titles are red (a campaign's own name black), and no line is dotted or double.
//   2. The two buttons of a pair have one size, stand 8 px apart and are 56 px high, the main one at the right; where
//      the words are too long on a phone they stand one above the other.
//   3. An invite's pair has its style from the first paint: nothing it needs comes with another page's stylesheet.
//   4. The way a new player comes in, from the link to Join, on a phone.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { SOURCE_PAGES } from './sourcePages.ts';

test.use({ baseURL: SOURCE_PAGES });

// The stand-in's accepted code (FAKE_EMAIL_CODE in src/testing/fakeDb.ts), copied: the spec stays clear of app modules.
const CODE = '246810';
const EMAIL = 'heron@lantern.example';
const INVITE = 'RQ7KX2MP';

const signedInByLink = (page: Page, more = '') => page.goto(`/layout.html?code=${CODE}&email=${encodeURIComponent(EMAIL)}${more}`);

async function noCampaigns(page: Page, more = '') {
  await signedInByLink(page, more);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('No campaigns yet.', { exact: true })).toBeVisible();
}

async function lookUp(page: Page, code: string) {
  await page.getByLabel('Have an invite code?').fill(code);
  await page.getByRole('button', { name: 'Look up' }).click();
}

interface State {
  name: string;
  open: (page: Page) => Promise<void>;
  /** The state's title and whether it is a campaign's own name; null for a state with none. */
  title: { words: string | RegExp; black?: true } | null;
}

const STATES: State[] = [
  {
    name: 'email',
    title: null,
    open: async (page) => {
      await page.goto('/layout.html');
      await expect(page.getByLabel('Email')).toBeVisible();
    },
  },
  {
    name: 'no-email',
    title: null,
    open: async (page) => {
      await page.goto('/layout.html');
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'wrong-code',
    title: { words: 'Check your email' },
    open: async (page) => {
      await page.goto(`/layout.html?code=135790&email=${encodeURIComponent(EMAIL)}`);
      await expect(page.getByRole('alert')).toContainText("That code didn't work.");
    },
  },
  {
    name: 'name',
    title: { words: 'What should we call you?' },
    open: async (page) => {
      await signedInByLink(page);
      await expect(page.getByLabel('Your name', { exact: true })).toBeVisible();
    },
  },
  {
    name: 'account-unread',
    title: null,
    open: async (page) => {
      await page.goto('/layout.html?as=gm&unread=profiles');
      await expect(page.getByRole('alert')).toContainText("Couldn't load your account.");
    },
  },
  { name: 'no-campaigns', title: { words: 'Your campaigns' }, open: noCampaigns },
  {
    name: 'campaigns',
    title: { words: 'Your campaigns' },
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await expect(page.getByRole('button', { name: /^The Drowned Marches/ })).toBeVisible();
    },
  },
  {
    name: 'campaigns-retired-open',
    title: { words: 'Your campaigns' },
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByText(/^Retired: \d+$/).click();
      await expect(page.getByRole('button', { name: /^The Old Fen Road/ })).toBeVisible();
      await page.locator('.invite-box').scrollIntoViewIfNeeded();
    },
  },
  {
    name: 'campaigns-unread',
    title: { words: 'Your campaigns' },
    open: async (page) => {
      await page.goto('/layout.html?as=gm&actors=live');
      await expect(page.getByRole('button', { name: /^The Drowned Marches/ })).toBeVisible();
      await page.evaluate(() => {
        (window as unknown as { harnessActors?: string }).harnessActors = 'fail';
        window.dispatchEvent(new Event('focus'));
      });
      await expect(page.getByRole('alert')).toContainText("Couldn't load your campaigns.");
    },
  },
  {
    name: 'no-code-typed',
    title: { words: 'Your campaigns' },
    open: async (page) => {
      await noCampaigns(page);
      await page.getByRole('button', { name: 'Look up' }).click();
      await expect(page.getByRole('alert')).toHaveText('Enter the code from your GM.');
    },
  },
  {
    name: 'invite',
    title: { words: /^The Drowned Marches/, black: true },
    open: async (page) => {
      await noCampaigns(page);
      await lookUp(page, INVITE);
      await expect(page.getByText("You're invited to join")).toBeVisible();
    },
  },
  {
    name: 'invite-already-in',
    title: { words: /^The Drowned Marches/, black: true },
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await lookUp(page, INVITE);
      await expect(page.getByText("You're already in this campaign.")).toBeVisible();
      // One way back, at the top.
      await expect(page.getByRole('button', { name: /campaigns/i })).toHaveCount(1);
    },
  },
  {
    name: 'invite-not-found',
    title: { words: 'Invite not found' },
    open: async (page) => {
      await noCampaigns(page);
      await lookUp(page, 'ZZZZ9999');
      await expect(page.getByText(/isn't valid, was deactivated or has expired/)).toBeVisible();
      // One way back, at the top (Francis, 29 Dec 2026).
      await expect(page.getByRole('button', { name: /campaigns/i })).toHaveCount(1);
    },
  },
  {
    name: 'invite-unread',
    title: null,
    open: async (page) => {
      await noCampaigns(page, '&unread=peek_invite');
      await lookUp(page, INVITE);
      await expect(page.getByRole('alert')).toContainText("Couldn't check the invite code.");
      // One way back, at the top; Try again stays.
      await expect(page.getByRole('button', { name: /campaigns/i })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    },
  },
  {
    name: 'info-start',
    title: null,
    open: async (page) => {
      await noCampaigns(page);
      await page.getByRole('button', { name: 'About Start a new campaign' }).click();
      await expect(page.getByRole('dialog', { name: 'Start a new campaign' })).toBeVisible();
    },
  },
  {
    name: 'info-invite',
    title: null,
    open: async (page) => {
      await noCampaigns(page);
      await page.getByRole('button', { name: 'About invite codes' }).click();
      await expect(page.getByRole('dialog', { name: 'Have an invite code?' })).toBeVisible();
    },
  },
  {
    name: 'info-name',
    title: null,
    open: async (page) => {
      await signedInByLink(page);
      await page.getByRole('button', { name: 'About Your name' }).click();
      await expect(page.getByRole('dialog', { name: 'Your name' })).toBeVisible();
    },
  },
  {
    name: 'about',
    title: { words: 'About this app' },
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: 'Account and device options' }).click();
      await page.getByRole('button', { name: 'About this app' }).click();
      await expect(page.getByRole('heading', { name: 'Credits' })).toBeVisible();
    },
  },
];

/** What on the page still has an older look: a word not in the two faces (the app's own name is), a dotted or double line. */
const olderLook = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const box = el.getBoundingClientRect();
      if (box.width < 2 || box.height < 2 || el.closest('.wordmark, .visually-hidden')) continue;
      const style = getComputedStyle(el);
      const own = el instanceof HTMLInputElement ? 'an input' : [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
      const face = style.fontFamily.split(',')[0]!.replace(/["']/g, '');
      if (/\p{L}{2}/u.test(own) && face !== 'Bitter' && face !== 'Alegreya Sans SC') found.push(`${face}: ${own}`);
      for (const side of ['Top', 'Bottom'] as const) {
        if (/dotted|double/.test(style[`border${side}Style`]) && parseFloat(style[`border${side}Width`]) > 0) found.push(`${style[`border${side}Style`]}: ${el.className}`);
      }
    }
    return found;
  });

/** A token's colour as the browser writes it. */
const colour = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${name})`;
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, token);

/** The boxes of a pair of buttons, by their words, left or upper first. */
async function pair(page: Page, first: string | RegExp, second: string | RegExp) {
  const a = (await page.getByRole('button', { name: first }).boundingBox())!;
  const b = (await page.getByRole('button', { name: second }).boundingBox())!;
  return { a, b, stacked: b.y >= a.y + a.height };
}

async function isPair(page: Page, first: string | RegExp, second: string | RegExp, stacked: boolean) {
  const { a, b, stacked: is } = await pair(page, first, second);
  expect(is).toBe(stacked);
  expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
  for (const box of [a, b]) expect(Math.round(box.height)).toBe(56);
  const gap = stacked ? b.y - a.y - a.height : b.x - a.x - a.width;
  expect(Math.abs(gap - 8)).toBeLessThanOrEqual(1);
}

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the first screens (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme });

      for (const state of STATES) {
        // Purpose 1, for this state.
        test(`${state.name}: the standard look, clean`, async ({ page }) => {
          await state.open(page);
          await page.evaluate(() => document.fonts.ready);
          expect(await olderLook(page)).toEqual([]);
          if (state.title) {
            const title = page.getByRole('heading', { name: state.title.words }).first();
            await expect(title).toHaveCSS('color', await colour(page, state.title.black ? '--ink' : '--book-label'));
            await expect(title).toHaveCSS('font-size', '24px');
          }
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/first-screens-${state.name}-${size.width}-${scheme}.png` });
        });
      }
    });
  }

  test.describe(`the first screens' buttons (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });
    const phone = size.width === 375;

    // Purpose 2: under Sign in, beside each other on a tablet with the countdown running too, one above the other on a phone.
    test('the two under Sign in', async ({ page }) => {
      await STATES.find((s) => s.name === 'wrong-code')!.open(page);
      await isPair(page, /^Send a new code/, 'Use a different email', phone);
      await page.getByRole('button', { name: /^Send a new code/ }).click();
      await expect(page.getByText('We sent a new code.')).toBeVisible();
      await isPair(page, /^Send a new code \(\d+s\)/, 'Use a different email', phone);
      await page.screenshot({ path: `test-results/layout-screens/first-screens-new-code-${size.width}-light.png` });
    });

    // Purpose 2: Not now at the left, Join at the right; and the account that can't be loaded, its Try again at the right.
    test('an invite, and an account that cannot be loaded', async ({ page }) => {
      await STATES.find((s) => s.name === 'invite')!.open(page);
      await isPair(page, 'Not now', 'Join', false);
      await STATES.find((s) => s.name === 'account-unread')!.open(page);
      await isPair(page, 'Sign out', 'Try again', false);
    });

    // Purpose 1: the start button is a standard one, its words on one line beside its ⓘ; a campaign is a tile with no frame.
    test('the start button and a campaign', async ({ page }) => {
      await STATES.find((s) => s.name === 'campaigns')!.open(page);
      const start = page.getByRole('button', { name: '+ Start a new campaign (as GM)' });
      expect(Math.round((await start.boundingBox())!.height)).toBe(56);
      await expect(start).toHaveCSS('border-top-style', 'solid');
      const row = page.getByRole('button', { name: /^The Drowned Marches/ });
      await expect(row).toHaveCSS('border-top-width', '0px');
      expect(await row.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
    });

    // Purpose 3: the campaign screens' code, which older styles came with, never arrives, and the pair has its style.
    test('an invite has its style without the other pages', async ({ page }) => {
      await page.route(/\/src\/app\/(Characters|GmCampaign|NewCampaign)\.(tsx|css)/, (route) => route.abort());
      await STATES.find((s) => s.name === 'invite')!.open(page);
      await isPair(page, 'Not now', 'Join', false);
    });
  });

  // Purposes 1 and 2 with Larger text: nothing is cut or runs over.
  test.describe(`the first screens with Larger text (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });
    for (const name of ['wrong-code', 'name', 'no-campaigns', 'campaigns', 'invite', 'about']) {
      test(`${name}`, async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await STATES.find((s) => s.name === name)!.open(page);
        await page.evaluate(() => document.fonts.ready);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/first-screens-${name}-${size.width}-larger.png` });
      });
    }
  });
}

// Purpose 4: the link's code waits while the new player signs in, then opens the invite; Join goes on to the character.
test.describe('from an invite link to Join (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light' });
  test('email, code, name, invite, Join', async ({ page }) => {
    const shot = (step: string) => page.screenshot({ path: `test-results/layout-screens/first-screens-way-${step}.png` });
    // What main.tsx keeps of the address /join/CODE (pendingInvite.ts); the layout page has no such address.
    await page.addInitScript((code) => sessionStorage.setItem('grimoire.pendingInvite', code), INVITE);
    await page.goto('/layout.html');
    await expect(page.getByText(`Sign in to join with invite code ${INVITE}.`)).toBeVisible();
    await shot('1-email');
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await shot('2-code');
    await page.getByLabel('Sign-in code').fill(CODE);
    await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
    await shot('3-name');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText("You're invited to join")).toBeVisible();
    await shot('4-invite');
    await page.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(page.getByText("You're invited to join")).toHaveCount(0);
    // Creation's first page (#2402).
    await expect(page.getByRole('heading', { name: 'New character', exact: true })).toBeVisible();
  });

  // Purpose: Not now leaves the invite for Your campaigns.
  test('Not now goes to Your campaigns', async ({ page }) => {
    await STATES.find((s) => s.name === 'invite')!.open(page);
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(page.getByRole('heading', { name: 'Your campaigns' })).toBeVisible();
  });
});
