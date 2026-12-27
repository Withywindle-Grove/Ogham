// @vitest-environment jsdom
// The star on a trait the player picked, in the player's own view (ticket #747, FX2-6; spec fixes-loop-2, item 8; the
// Player tab's books, ptb-14). Seam 2: the Player tab rendered as the character's own player, on P1's Brannoch with two
// picked hedge gifts (`traits`). The other stars and the moves are playerPage/playerPageRight.test.tsx's and
// playerPageLeft.test.tsx's. Purposes, in plain words:
//   1. A picked gift has its star in the Abilities book.
//   2. The star pins it.
//   3. On the full character sheet neither the gift's entry nor the patron's has a star (pins are the Player tab's).
// Every name and number is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { openMenuItem } from '../../testing/playerTabs.ts';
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
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Brannoch with his two picked gifts, Sam signed in as his own player; `change` runs before the screen opens. */
async function asOwnPlayer(change: (id: string) => void = () => undefined) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const id = await addP1Character(world, { gm, sam, fenPack, head: 'traits' });
  world.tables.character_play.find((p) => p.actor_id === id)!.pins = [];
  change(id);
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return { user, stored: () => world.tables.character_play.find((p) => p.actor_id === id)!.pins };
}

const star = (dialog: HTMLElement) => within(dialog).queryByRole('button', { name: /^(Pin to top|Unpin)$/ });

describe('the star on a picked trait (FX2-6, item 8)', () => {
  // Purposes 1 and 2: the gift's star in the Abilities book pins it, from the player's own view.
  it('has its star in the Abilities book, which pins it', async () => {
    const { user, stored } = await asOwnPlayer();
    await user.click(await screen.findByRole('button', { name: 'Character' }));
    await user.click(screen.getByRole('button', { name: 'Abilities' }));
    const book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
    await user.click(book.getByRole('button', { name: 'Pin Bark hide to top' }));
    await vi.waitFor(() => expect(stored()).toEqual([{ kind: 'trait', key: 'Bark hide' }]));
    expect(await book.findByRole('button', { name: 'Unpin Bark hide' })).toBeTruthy();
  });

  // Purpose 3: the same gift from its chip on the full character sheet ("Picked: Hedge gifts") has none.
  it('puts no star on a picked trait’s entry on the full sheet', async () => {
    const { user } = await asOwnPlayer();
    await openMenuItem(user, 'Full character sheet');
    await user.click(await screen.findByRole('button', { name: /^Bark hide: open its entry$/ }));
    expect(star(await screen.findByRole('dialog', { name: 'Bark hide' }))).toBeNull();
  });

  // Purpose 3, B1: nor has the patron's.
  it('puts no star on the patron’s entry on the full sheet', async () => {
    const { user } = await asOwnPlayer((id) => {
      const bell = { id: 'p1-bell-keeper', name: 'The Bell Keeper', blurb: 'An old saint of drowned bells.' };
      world.tables.library_entries.push({ id: 'entry-p1-bell', pack_id: 'pack-p1-fen', kind: 'patron', pack_entry_id: bell.id, name: bell.name, data: bell });
      const actor = world.tables.actors.find((a) => a.id === id)!;
      actor.creation = { ...(actor.creation as Record<string, unknown>), patron: { id: bell.id } };
    });
    await openMenuItem(user, 'Full character sheet');
    await user.click(await screen.findByRole('button', { name: 'Patron The Bell Keeper: open its entry' }));
    expect(star(await screen.findByRole('dialog', { name: 'The Bell Keeper' }))).toBeNull();
  });
});
