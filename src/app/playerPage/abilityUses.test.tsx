// @vitest-environment jsdom
// An ability's uses on its page in the Abilities book of the new Player tab (#2210; docs/specs/player-tab.md, "An ability
// with uses"; 99-P36, 99-Q22, ptb-29), on the app's own page. Its layout is tests/layout/playerAbilityUses.spec.ts's.
// Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { HERON_CALL, LONG_QUELL, MUD_STRIDE, QUELL } from '../../testing/layoutP1Ability.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER, type P1Head } from '../../testing/layoutP1Character.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let character = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** The Abilities book, open over the new Player tab. */
async function openBook({ head = 'abilitybook', change, as = 'player' }: { head?: P1Head; change?: () => void; as?: 'player' | 'gm' } = {}) {
  character = await addP1Character(world, { gm, sam, fenPack, head });
  change?.();
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(screen.getByRole('button', { name: 'Abilities' }));
  const book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
  const read = (name: string) => user.click(book.getByRole('button', { name }));
  return { user, book, read };
}

const page = () => document.querySelector<HTMLElement>('.open-book__page')!;
const uses = (name: string) => within(page()).getByRole('group', { name: new RegExp(`^${name}: `) }).getAttribute('aria-label');
const play = () => world.tables.character_play.find((p) => p.actor_id === character);
const spent = () => play()?.uses_spent as Record<string, number> | undefined;
const useEvents = () => world.tables.events.filter((e) => e.type === 'character.useAbility');

describe('an ability’s uses, tapped on its page (99-P36)', () => {
  // Purpose: a ring gives a use back and a green mark spends one, each by the one command; the book stays open, and no
  // toast says what the marks already show.
  it('gives a use back and spends one, with no toast and the book open', async () => {
    const { user, book, read } = await openBook();
    await read(QUELL);
    await user.click(book.getByRole('button', { name: `Give back a use of ${QUELL}` }));
    await waitFor(() => expect(uses(QUELL)).toBe(`${QUELL}: 2 of 3 left`));
    await waitFor(() => expect(spent()).toMatchObject({ [QUELL]: 1 }));
    await user.click(book.getByRole('button', { name: `Use ${QUELL}` }));
    await waitFor(() => expect(uses(QUELL)).toBe(`${QUELL}: 1 of 3 left`));
    await waitFor(() => expect(spent()).toMatchObject({ [QUELL]: 2 }));
    expect(useEvents()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Abilities' })).toBeTruthy();
  });

  // Purpose: a kindred's ability and a power picked from a list are given back as the class's are.
  it('has the marks on a power picked from a list', async () => {
    const { user, book, read } = await openBook();
    await read(HERON_CALL);
    await user.click(book.getByRole('button', { name: `Give back a use of ${HERON_CALL}` }));
    await waitFor(() => expect(spent()).toEqual({ [QUELL]: 2 }));
    await waitFor(() => expect(uses(HERON_CALL)).toBe(`${HERON_CALL}: 3 of 3 left`));
  });
  it('has the marks on a kindred’s ability', async () => {
    const { user, book, read } = await openBook({ head: 'abilitybookmessy' });
    await read(MUD_STRIDE);
    await user.click(book.getByRole('button', { name: `Use ${MUD_STRIDE}` }));
    await waitFor(() => expect(spent()).toMatchObject({ [MUD_STRIDE]: 1 }));
  });

  // Purpose: an ability that comes at a later level has no uses to tap yet, though the pack gives it some.
  it('shows no Uses line for an ability not gained yet', async () => {
    const { read } = await openBook({
      change: () => {
        const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
        const data = warden.data as { abilities: unknown[] };
        data.abilities = [...data.abilities, { name: 'Dawn ward', fromLevel: 9, note: 'Holds until dawn.', uses: { count: 2, per: 'day' } }];
      },
    });
    await read('Dawn ward');
    expect(page().textContent).toContain('At level 9');
    expect(page().textContent).not.toContain('Uses');
    expect(page().querySelector('.embers')).toBeNull();
  });

  // Purpose: past five uses the two counts are tapped the same way, and each button is named with the count it shows.
  it('taps the counts of 999 uses', async () => {
    const { user, book, read } = await openBook({ head: 'abilitybookmessy' });
    await read(LONG_QUELL);
    await user.click(book.getByRole('button', { name: `Give back a use of ${LONG_QUELL}, ×998 used` }));
    expect(await book.findByRole('button', { name: `Use ${LONG_QUELL}, ×2 left` })).toBeTruthy();
    await waitFor(() => expect(spent()).toMatchObject({ [LONG_QUELL]: 997 }));
  });

  // Purpose: the first use makes the character's play row, which the log can't undo, so its toast has the Undo.
  it('says a first use with an Undo that gives it back', async () => {
    const { user, book, read } = await openBook({
      change: () => {
        world.tables.character_play = world.tables.character_play.filter((p) => p.actor_id !== character);
      },
    });
    await read(QUELL);
    await user.click(book.getByRole('button', { name: `Use ${QUELL}` }));
    expect(await screen.findByText(`Used ${QUELL}, 2 of 3 left`)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(spent()).toEqual({}));
    await waitFor(() => expect(uses(QUELL)).toBe(`${QUELL}: 3 of 3 left`));
  });

  // Purpose: when a second use lands while the first one's toast is up (from another device, or the GM's; a tap here
  // closes the toast), its Undo gives back one use, not both.
  it('gives back one use, not two, by the first toast’s Undo after a second use', async () => {
    const { user, book, read } = await openBook({
      change: () => {
        world.tables.character_play = world.tables.character_play.filter((p) => p.actor_id !== character);
      },
    });
    await read(QUELL);
    await user.click(book.getByRole('button', { name: `Use ${QUELL}` }));
    const undo = await screen.findByRole('button', { name: 'Undo' });
    await waitFor(() => expect(uses(QUELL)).toBe(`${QUELL}: 2 of 3 left`));
    play()!.uses_spent = { [QUELL]: 2 };
    await user.click(undo);
    await waitFor(() => expect(useEvents()).toHaveLength(2));
    expect(spent()).toEqual({ [QUELL]: 1 });
    await waitFor(() => expect(uses(QUELL)).toBe(`${QUELL}: 2 of 3 left`));
  });

  // Purpose: when the first toast's Undo can't read what is spent now, it says so and gives nothing back.
  it('says it couldn’t undo when the uses can’t be read', async () => {
    const { user, book, read } = await openBook({
      change: () => {
        world.tables.character_play = world.tables.character_play.filter((p) => p.actor_id !== character);
      },
    });
    await read(QUELL);
    await user.click(book.getByRole('button', { name: `Use ${QUELL}` }));
    const undo = await screen.findByRole('button', { name: 'Undo' });
    await waitFor(() => expect(uses(QUELL)).toBe(`${QUELL}: 2 of 3 left`));
    world.failTable('character_play', 'Failed to fetch');
    await user.click(undo);
    expect(await screen.findByText('Couldn’t undo that. Check your connection and try again.')).toBeTruthy();
    expect(spent()).toEqual({ [QUELL]: 1 });
    expect(useEvents()).toHaveLength(1);
  });

  // Purpose: a tap that did not save says so from the mark, over the open book, and the marks go back.
  it('says a refusal from the marks and puts them back', async () => {
    const { user, book, read } = await openBook();
    await read(QUELL);
    world.failTable('character_play', 'Failed to fetch');
    await user.click(book.getByRole('button', { name: `Give back a use of ${QUELL}` }));
    await waitFor(() => expect(document.querySelector('.button-tip__words')?.textContent).toBeTruthy());
    expect(uses(QUELL)).toBe(`${QUELL}: 1 of 3 left`);
    expect(spent()).toMatchObject({ [QUELL]: 2 });
    expect(screen.getByRole('dialog', { name: 'Abilities' })).toBeTruthy();
  });

  // Purpose: the marks work in the GM's view of the character, and the change is written as the GM's.
  it('lets the GM give a use back, as the GM', async () => {
    const { user, book, read } = await openBook({ as: 'gm' });
    await read(QUELL);
    await user.click(book.getByRole('button', { name: `Give back a use of ${QUELL}` }));
    await waitFor(() => expect(uses(QUELL)).toBe(`${QUELL}: 2 of 3 left`));
    await waitFor(() => expect(spent()).toMatchObject({ [QUELL]: 1 }));
    expect(useEvents().map((e) => e.actor_user_id)).toEqual([gm]);
  });
});

// Purpose: the left's pop-up keeps its own button alone; its marks are to read only (ptb-29).
it('keeps the marks in the left’s pop-up to read only', async () => {
  const { user } = await openBook();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await user.click(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: new RegExp(`^${QUELL}`) }));
  const sheet = await screen.findByRole('dialog', { name: new RegExp(QUELL) });
  expect(within(sheet).queryByRole('button', { name: /^Give back/ })).toBeNull();
  expect(sheet.querySelector('.use-dots')).toBeNull();
});
