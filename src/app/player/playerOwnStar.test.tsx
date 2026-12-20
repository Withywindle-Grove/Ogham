// @vitest-environment jsdom
// The star in the player's own view, and the moves (ticket #747, FX2-6; spec fixes-loop-2, items 8 and 4; page 72,
// frame 72-B1, approved 2026-12-07; B1). Seam 2: the Player tab rendered as the character's own player, on P1's
// Brannoch with two picked hedge gifts (`traits`). Purposes, in plain words:
//   1. Signed in as the character's own player, every way into an ability's or a trait's pop-up on the Player tab shows
//      the star: the Abilities row, the Traits row, a "Picked:" chip under Traits, Details' own line for a picked gift,
//      a pinned row in the right column's list and a trait with uses there.
//   2. A pinned one's pop-up ends with one row, "Order in At hand" and two icon buttons named for the entry ("Move Oath
//      of light up in At hand", "… down …"); the first pinned one has no up button and the last no down button; a tap
//      moves it at once and the pop-up stays open.
//   3. At the limit of pins the star stays a button, and a tap says why.
// Every name and number is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { PIN_LIMIT } from '../../modules/characters/playState.ts';
import { tipSays } from '../../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // A landscape tablet: two columns, the full sheet's foot beside.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /min-width:\s*(1024|700|600)px/.test(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Pins = { kind: 'trait' | 'spell'; key: string }[];

/** Brannoch with his two picked gifts, Sam signed in as his own player; `pins` set before the screen opens. */
async function asOwnPlayer(pins: Pins = []) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const id = await addP1Character(world, { gm, sam, fenPack, head: 'traits' });
  world.tables.character_play.find((p) => p.actor_id === id)!.pins = pins;
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  const stored = () => world.tables.character_play.find((p) => p.actor_id === id)!.pins as Pins;
  return { user, stored };
}

const star = (dialog: HTMLElement) => within(dialog).queryByRole('button', { name: /^(Pin to top|Unpin)$/ });

/** Opens a foot row's list ("Abilities", "Traits") and, in it, the named one. */
async function fromFoot(user: ReturnType<typeof userEvent.setup>, row: 'Abilities' | 'Traits', name: RegExp, entry: string) {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${row}`) }));
  const list = await screen.findByRole('dialog', { name: row });
  await user.click(within(list).getByRole('button', { name }));
  return screen.findByRole('dialog', { name: entry });
}

describe('the star in the player’s own view (FX2-6, item 8)', () => {
  // Purpose 1: the Abilities row's entry.
  it('shows the star on an ability opened from the Abilities row', async () => {
    const { user } = await asOwnPlayer();
    expect(star(await fromFoot(user, 'Abilities', /^Oath of light/, 'Oath of light'))).toBeTruthy();
  });

  // Purpose 1: the Traits row's entry (a kindred's trait).
  it('shows the star on a trait opened from the Traits row', async () => {
    const { user } = await asOwnPlayer();
    expect(star(await fromFoot(user, 'Traits', /^Small/, 'Small'))).toBeTruthy();
  });

  // Purpose 1: a picked gift's chip under Traits ("Picked: Hedge gifts").
  it('shows the star on a picked trait opened from its chip under Traits', async () => {
    const { user } = await asOwnPlayer();
    expect(star(await fromFoot(user, 'Traits', /^Bark hide: open its entry$/, 'Bark hide'))).toBeTruthy();
  });

  // Purpose 1: the same gift from Details' own line.
  it('shows the star on a picked trait opened from Details', async () => {
    const { user } = await asOwnPlayer();
    const details = await screen.findByRole('region', { name: 'Details' });
    const fold = within(details).getByRole('button', { name: 'Details' });
    if (fold.getAttribute('aria-expanded') !== 'true') await user.click(fold);
    await user.click(await within(details).findByRole('button', { name: /: Bark hide.*\. Open$/ }));
    expect(star(await screen.findByRole('dialog', { name: 'Bark hide' }))).toBeTruthy();
  });

  // Purpose 1: a pinned row in the right column's list, and a trait with uses there.
  it('shows the star on a pinned row and on a trait with uses in the right column', async () => {
    const { user } = await asOwnPlayer([{ kind: 'trait', key: 'Bark hide' }]);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await user.click(await within(list).findByRole('button', { name: 'Bark hide, pinned' }));
    const pinned = await screen.findByRole('dialog', { name: 'Bark hide' });
    expect(star(pinned)?.getAttribute('aria-pressed')).toBe('true');
    await user.click(within(pinned).getByRole('button', { name: 'Got it' }));
    await user.click(within(list).getByRole('button', { name: /^Steady flame/ }));
    expect(star(await screen.findByRole('dialog', { name: 'Steady flame' }))).toBeTruthy();
  });

  // Purpose 1, B1: the patron's entry has no star (a pinned patron waits for a later loop, with a frame).
  it('puts no star on the patron’s entry', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const id = await addP1Character(world, { gm, sam, fenPack, head: 'traits' });
    const bell = { id: 'p1-bell-keeper', name: 'The Bell Keeper', blurb: 'An old saint of drowned bells.' };
    world.tables.library_entries.push({ id: 'entry-p1-bell', pack_id: 'pack-p1-fen', kind: 'patron', pack_entry_id: bell.id, name: bell.name, data: bell });
    const actor = world.tables.actors.find((a) => a.id === id)!;
    actor.creation = { ...(actor.creation as Record<string, unknown>), patron: { id: bell.id } };
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await user.click(await screen.findByRole('button', { name: /^Patron/ }));
    await user.click(await screen.findByRole('button', { name: 'Patron The Bell Keeper: open its entry' }));
    expect(star(await screen.findByRole('dialog', { name: 'The Bell Keeper' }))).toBeNull();
  });

  // Purpose 1: the star pins the picked gift, from the player's own view.
  it('pins a picked trait from its star', async () => {
    const { user, stored } = await asOwnPlayer();
    const entry = await fromFoot(user, 'Traits', /^Bark hide: open its entry$/, 'Bark hide');
    await user.click(star(entry)!);
    await vi.waitFor(() => expect(stored()).toEqual([{ kind: 'trait', key: 'Bark hide' }]));
  });
});

describe('the moves in a pinned one’s pop-up (FX2-6, item 4)', () => {
  const three: Pins = [
    { kind: 'trait', key: 'Oath of light' },
    { kind: 'trait', key: 'Small' },
    { kind: 'trait', key: 'Bark hide' },
  ];

  // Purpose 2: the first has only down, named for it, with the words; a tap moves it and the pop-up stays open.
  it('draws "Order in At hand" with a named down button on the first, which moves it at once and stays open', async () => {
    const { user, stored } = await asOwnPlayer(three);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await user.click(await within(list).findByRole('button', { name: /^Oath of light, pinned/ }));
    const entry = await screen.findByRole('dialog', { name: 'Oath of light' });
    const moves = within(entry).getByRole('group', { name: 'Order in At hand' });
    expect(within(moves).getByText('Order in At hand')).toBeTruthy();
    expect(within(moves).queryByRole('button', { name: 'Move Oath of light up in At hand' })).toBeNull();
    await user.click(within(moves).getByRole('button', { name: 'Move Oath of light down in At hand' }));
    await vi.waitFor(() => expect(stored().map((p) => p.key)).toEqual(['Small', 'Oath of light', 'Bark hide']));
    // Still open, and now in the middle: both buttons.
    const after = await screen.findByRole('dialog', { name: 'Oath of light' });
    expect(await within(after).findByRole('button', { name: 'Move Oath of light up in At hand' })).toBeTruthy();
    expect(within(after).getByRole('button', { name: 'Move Oath of light down in At hand' })).toBeTruthy();
  });

  // Purpose 2: the last has only up.
  it('gives the last pinned one no down button', async () => {
    const { user, stored } = await asOwnPlayer(three);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await user.click(await within(list).findByRole('button', { name: /^Bark hide, pinned/ }));
    const entry = await screen.findByRole('dialog', { name: 'Bark hide' });
    expect(within(entry).queryByRole('button', { name: 'Move Bark hide down in At hand' })).toBeNull();
    await user.click(within(entry).getByRole('button', { name: 'Move Bark hide up in At hand' }));
    await vi.waitFor(() => expect(stored().map((p) => p.key)).toEqual(['Oath of light', 'Bark hide', 'Small']));
    expect(screen.getByRole('dialog', { name: 'Bark hide' })).toBeTruthy();
  });

  // Purpose 2: a trait with uses, pinned, carries the same row in its own pop-up.
  it('draws the same row in a pinned trait with uses’ pop-up', async () => {
    const { user } = await asOwnPlayer([{ kind: 'trait', key: 'Steady flame' }, ...three]);
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await user.click(await within(list).findByRole('button', { name: /^Steady flame/ }));
    const entry = await screen.findByRole('dialog', { name: 'Steady flame' });
    const moves = within(entry).getByRole('group', { name: 'Order in At hand' });
    expect(within(moves).getByRole('button', { name: 'Move Steady flame down in At hand' })).toBeTruthy();
    expect(within(moves).queryByRole('button', { name: 'Move Steady flame up in At hand' })).toBeNull();
  });
});

describe('the star at the limit of pins (FX2-6)', () => {
  // Purpose 3: the star stays a button and says why in the pop-up from the star.
  it('keeps the star a button at the limit, and the pop-up from the star says why', async () => {
    const full: Pins = Array.from({ length: PIN_LIMIT }, (_, i) => ({ kind: 'spell', key: `spell-${i}` }));
    const { user, stored } = await asOwnPlayer(full);
    const entry = await fromFoot(user, 'Abilities', /^Oath of light/, 'Oath of light');
    const button = star(entry)!;
    expect(button.hasAttribute('disabled')).toBe(false);
    await user.click(button);
    expect(await tipSays("Can't pin Oath of light")).toBeTruthy();
    expect(stored()).toHaveLength(PIN_LIMIT);
  });
});
