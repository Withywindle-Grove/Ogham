// #1133 group e (rules 3 and 4 on the Scene's sheets and cards; Francis's pick of 19 Dec 2026, "Take your advice"):
// the changed cards and pop-ups at 1180 px and 375 px, light, with no sideways scrolling, 44 px taps and no
// accessibility problem; a picture of each is saved as layout-screens/1133c-e-<screen>-<width>-light.png for Francis
// to approve before the merge. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';
import { expectTab, openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

async function openFenTrek(page: Page, as: 'gm' | 'player', name: RegExp) {
  await page.goto(`/layout.html?as=${as}`);
  await page.getByRole('button', { name }).click();
  if (as === 'player') await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: as === 'player' ? /^(Heron Rise|Fen trek), day/ : /^Fen trek/ }).first()).toBeVisible();
}

const SCENES: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    // The GM's camp (C-3, C-34): the talk's answers with their icons; the night note behind the ⓘ beside its name.
    name: 'camp',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Reed Camp/);
      await expect(page.getByText('Set watches').first()).toBeVisible();
      await expect(page.getByText(/Next day asks it first/)).toHaveCount(0);
    },
  },
  {
    // The GM's day (C-11, C-13): Set by hand with its quill, Found the way and Still lost with theirs.
    name: 'wilderness-day',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Long Fen Road/);
      await expect(page.getByRole('button', { name: 'Set by hand' }).locator('svg')).toHaveCount(1);
      await expect(page.getByRole('group', { name: 'Lost' }).getByRole('button', { name: 'Found the way' }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // Set by hand (C-14, C-48): the number with its ⓘ beside it, Save and Cancel with their icons; the how-to is off
    // the face.
    name: 'set-by-hand',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Long Fen Road/);
      await page.getByRole('button', { name: 'Set by hand' }).click();
      const pop = page.getByRole('dialog', { name: /^Today's / });
      await expect(pop.getByRole('button', { name: /^A whole number of / })).toBeVisible();
      await expect(pop.getByText(/Clear it to work it out/)).toHaveCount(0);
    },
  },
  {
    // The reminder card (C-5, C-6): −1, +1 and Modifier with their icons.
    name: 'scene-check',
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await expectTab(page, 'Scene');
      await page.getByRole('button', { name: 'Start session' }).click();
      await page.getByRole('button', { name: 'Depart' }).click();
      await departStart(page);
      await page.getByRole('button', { name: 'Next turn' }).click();
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeVisible();
      await page.getByRole('button', { name: 'Next turn' }).click();
      await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
      const due = page.getByRole('dialog', { name: 'Notices' }).getByRole('region', { name: 'Due' });
      await expect(due.getByRole('button', { name: '+ Modifier, Wandering check' }).locator('svg')).toHaveCount(1);
    },
  },
  // The review's finding 1 (the rows it found with no picture), added in its fix round:
  {
    // A secret activity's sheet (C-1): Ask the GM and Cancel with their icons.
    name: 'activity-secret',
    open: async (page) => {
      await openFenTrek(page, 'player', /The Long Fen Road/);
      await page.getByRole('button', { name: /^Scout ahead/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Scout ahead' });
      await expect(sheet.getByRole('button', { name: 'Ask the GM' }).locator('svg')).toHaveCount(1);
      await expect(sheet.getByRole('button', { name: 'Cancel' }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // An activity's sheet with a chance (C-2): It worked, It didn't work and Cancel with their icons.
    name: 'activity-chance',
    open: async (page) => {
      await openFenTrek(page, 'player', /The Long Fen Road/);
      await page.getByRole('button', { name: /^Cut reeds/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Cut reeds' });
      for (const name of ['It worked', "It didn't work", 'Cancel']) await expect(sheet.getByRole('button', { name }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // The watches' + Add with everyone on a watch (C-39, C-40): the fact with its ⓘ, and the cap's ⓘ at the right.
    name: 'camp-watch',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Reed Camp/);
      await page.getByRole('button', { name: 'Add to the 1st watch' }).click();
      const pop = page.getByRole('dialog', { name: 'Add to the 1st watch' });
      await expect(pop.getByText('Everyone is on a watch.')).toBeVisible();
      await expect(pop.getByRole('button', { name: 'To move someone here, take them off their watch first (✕).' })).toBeVisible();
      await expect(pop.getByRole('button', { name: /^Up to \d on each watch\.$/ })).toBeVisible();
    },
  },
  {
    // The new reminder's sheet (C-8, C-43): Make the reminder with its icon; what each kind shows behind the ⓘ under Kind.
    name: 'reminder-new',
    open: async (page) => {
      await openReminders(page);
      await page.getByRole('dialog', { name: /Reminders$/ }).getByRole('button', { name: '+ Reminder' }).click();
      const sheet = page.getByRole('dialog', { name: 'New reminder' });
      await expect(sheet.getByRole('button', { name: 'Make the reminder' }).locator('svg')).toHaveCount(1);
      await expect(sheet.getByRole('button', { name: /^A check shows Hit and Miss/ })).toBeVisible();
    },
  },
  {
    // A made reminder's sheet (C-8): Save the changes and Stop it with their icons.
    name: 'reminder-change',
    open: async (page) => {
      await openReminders(page);
      await page.getByRole('dialog', { name: /Reminders$/ }).getByRole('group', { name: 'Reminders to come' }).getByRole('button').first().click();
      const sheet = page.getByRole('dialog', { name: 'Change the reminder' });
      for (const name of ['Save the changes', /^(Stop it|Start it again)$/]) await expect(sheet.getByRole('button', { name }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // The GM's rest panel (C-10): Minimise, Everyone rests and No one rests with their icons.
    name: 'rest-panel',
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Weary Causeway/ }).click();
      await expectTab(page, 'Scene');
      await page.getByRole('button', { name: 'Next turn' }).click();
      await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
      await page.getByRole('dialog', { name: 'Urgent' }).getByRole('button', { name: 'Answer, Rest is due' }).click();
      const panel = page.getByRole('dialog', { name: /Rest is due$/ });
      for (const name of ['Everyone rests', 'No one rests']) await expect(panel.getByRole('button', { name }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // The player's rest prompt (C-9): Rest and Push on with their icons.
    name: 'rest-prompt',
    open: async (page) => {
      await page.goto('/layout.html?as=player&restDue=1');
      await page.getByRole('button', { name: /The Weary Causeway/ }).click();
      await openTab(page, 'Scene');
      const prompt = page.getByRole('region', { name: 'Rest due' });
      for (const name of ['Rest', 'Push on']) await expect(prompt.getByRole('button', { name, exact: true }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // The players' day (C-12): Force march with its icon.
    name: 'force-march',
    open: async (page) => {
      await openFenTrek(page, 'player', /The Long Fen Road/);
      await expect(page.getByRole('button', { name: 'Force march' }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // Move the party (C-14): Move with the footprints, Cancel with its icon.
    name: 'move',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Long Fen Road/);
      await page.getByRole('button', { name: 'Move', exact: true }).click();
      const pop = page.getByRole('dialog', { name: 'Move the party' });
      for (const name of ['Move', 'Cancel']) await expect(pop.getByRole('button', { name, exact: true }).locator('svg')).toHaveCount(1);
    },
  },
];

/** A lone scene's name and what it shows. */
type Lone = [string, (page: Page) => Promise<void>];

const iconOn = (page: Page, name: string | RegExp) => expect(page.getByRole('button', { name, exact: typeof name === 'string' }).locator('svg')).toHaveCount(1);

const LONE: Lone[] = [
  // A secret check's result card (C-7, C-41, C-42): Done, Reveal to players and Message with icons, neither line.
  ['hit-secret', async (page) => {
    for (const name of ['Done', 'Reveal to players', 'Message']) await iconOn(page, name);
    await expect(page.getByText('Players see this result.')).toHaveCount(0);
  }],
  // The same once shown (C-42): no Reveal, "Players see this result." on the card.
  ['hit-shown', async (page) => {
    await iconOn(page, 'Done');
    await expect(page.getByText('Players see this result.')).toBeVisible();
  }],
  // No season yet (C-50): the ⓘ beside Which season?, or beside Today's roll with none.
  ['weather-season', async (page) => {
    await expect(page.getByRole('button', { name: 'Which season?' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^No season yet: / })).toBeVisible();
  }],
  ['weather-noseason', async (page) => {
    await expect(page.getByRole('button', { name: 'Which season?' })).toHaveCount(0);
    await expect(page.locator('.weather-sheet__label').getByRole('button', { name: /^No season yet: / })).toBeVisible();
  }],
  // An escape roll (C-17): Enter roll, and once sent Change roll, with the dice and the quill.
  ['escape-enter', async (page) => iconOn(page, 'Enter roll')],
  ['escape-sent', async (page) => iconOn(page, 'Change roll')],
  // The GM's cards for a secret activity (C-18, C-62, C-63): Yes and No with icons; the fact's ⓘ; "Gives" with its ⓘ.
  ['ask-gone', async (page) => {
    for (const name of ['Yes', 'No']) await iconOn(page, name);
    await expect(page.getByRole('button', { name: 'Answer from what you know; Yes takes no cost.' })).toBeVisible();
  }],
  ['ask-secret', async (page) => {
    await expect(page.getByText('Gives: 1d3 Reed bundle')).toBeVisible();
    await expect(page.getByRole('button', { name: 'You add it to their pack.' })).toBeVisible();
  }],
  // Pick the base (C-64): the ⓘ beside the ask.
  ['base', async (page) => {
    await expect(page.getByRole('button', { name: /^Its armour class waits for the base\./ })).toBeVisible();
  }],
  // The camp's sleep roll (C-4): Slept well with its icon, Slept badly without.
  ['camp-sleep', async (page) => {
    await expect(page.getByRole('button', { name: 'Slept well' }).first().locator('svg')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Slept badly' }).first().locator('svg')).toHaveCount(0);
  }],
  // A quick camp (C-35): "Quick camp" with its ⓘ, the how-to off the face.
  ['camp-quick', async (page) => {
    await expect(page.getByRole('button', { name: /^Quick camp: one tap/ })).toBeVisible();
    await expect(page.getByText(/^Quick camp: one tap/)).toHaveCount(0);
  }],
  // No firewood in the packs (C-36): the fact only.
  ['camp-fuel', async (page) => {
    await page.getByRole('button', { name: 'Add firewood from packs' }).click();
    await expect(page.getByRole('dialog', { name: 'Add firewood from packs' }).getByText('No firewood in your packs.')).toBeVisible();
  }],
  // Move with a pack that names no terrain (C-47): no terrain, no line about it.
  ['move-noterrain', async (page) => {
    const pop = page.getByRole('dialog', { name: 'Move the party' });
    await expect(pop.getByRole('group', { name: 'Terrain' })).toHaveCount(0);
    await expect(pop.getByText(/names no terrain/)).toHaveCount(0);
    for (const name of ['Move', 'Cancel']) await expect(pop.getByRole('button', { name, exact: true }).locator('svg')).toHaveCount(1);
  }],
];

/** The rows no app scene reaches, drawn alone (src/testing/la1133cEScenes.tsx; the driver's ask of 19 Dec 2026). */
const LONE_SCENES = LONE.map(([name, check]) => ({
  name,
  open: async (page: Page) => {
    await page.goto(`/layout.html?as=gm&la1133cE=${name}`);
    await check(page);
  },
}));

/** The GM's Reminders sheet, from the time's ⋯ (sceneSheets.spec.ts's way in). */
async function openReminders(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spots&session=running');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('region', { name: 'Locations' })).toBeVisible();
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.locator('.more-menu__panel').getByRole('button', { name: 'Reminders' }).click();
}

for (const size of SIZES) {
  test.describe(`${size.width}px, light`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    for (const scene of [...SCENES, ...LONE_SCENES]) {
      test(`${scene.name}: no sideways scrolling, taps at least 44px, readable text, accessible`, async ({ page }) => {
        await scene.open(page);
        // A pop-up is drawn as the screen shows it (a full-page picture slides the page out from under its overlay).
        const popUp = (await page.getByRole('dialog').count()) > 0;
        await page.screenshot({ path: `test-results/layout-screens/1133c-e-${scene.name}-${size.width}-light.png`, fullPage: !popUp });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }
  });
}
