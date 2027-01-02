// @vitest-environment jsdom
// A pinned spell's Cast on the Player tab (ticket #168; pss-5, psb-5; the row is 99-P2's). Brannoch as the layout page's
// ?p1=spells makes him: Marsh light ready twice (one cast), and a long-named spell with none left. What each row reads,
// and a spell that is not ready, are playerPage/playerPageLeft.test.tsx's. Invented names only (hard rule 2). Purposes:
//   Cast spends a casting with no toast, and the row's count follows; the log's Undo gives it back.
//   With no casting left, Cast stays a button and opens the pop-up from the button that says why; nothing is spent.
//   A cast that the database refuses says so in the same way, with no toast (#1398).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import type { CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { undoNewestFromLog } from '../../testing/logUndo.ts';
import { addP1Character, P1_CAMPAIGN, P1_LONG_SPELL } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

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

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

/** Brannoch with his pinned spells (?p1=spells), on the Player tab. */
async function caster() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack, head: 'spells' });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await within(await screen.findByRole('region', { name: 'Pinned' })).findByRole('button', { name: /^Marsh light/ });
  const campaign = String(world.tables.campaigns[0]!.id);
  return { user, campaign, me: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
}

/** A spell's row: the list item its name's button sits in. */
const row = (name: string) => within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: new RegExp(`^${name}`) }).closest('li')!;
const cast = () => world.tables.character_play[0]!.spells_cast as Record<string, number>;

describe('Cast on a pinned spell’s row (Player sitting piece 2)', () => {
  // Purpose: Cast spends a casting with no toast, as on the Magic tab; the count follows in place, and the log's Undo gives it back.
  it('casts with no toast, the count following, and the log’s Undo gives it back', async () => {
    const { user, campaign, me } = await caster();
    expect(row('Marsh light').textContent).toContain('1 of 2 left');
    await user.click(within(row('Marsh light')).getByRole('button', { name: 'Cast Marsh light' }));
    await waitFor(() => expect(cast()['1:marsh-light']).toBe(2));
    await waitFor(() => expect(row('Marsh light').textContent).toContain('0 of 2 left'));
    expect(screen.queryByText('Marsh light cast')).toBeNull();
    expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
    expect((await undoNewestFromLog(world, me, campaign, 'character.castSpell')).ok).toBe(true);
    await waitFor(() => expect(cast()['1:marsh-light']).toBe(1));
    await waitFor(() => expect(row('Marsh light').textContent).toContain('1 of 2 left'));
  });

  // Purpose: with no casting left, Cast is still a button, and its tap says why; nothing is spent.
  it('with none left, Cast stays a button and says why; nothing is spent', async () => {
    const { user } = await caster();
    const long = row('The Lady of the Lanterns');
    expect(long.textContent).toContain('0 of 2 left');
    await user.click(within(long).getByRole('button', { name: `Cast ${P1_LONG_SPELL}` }));
    const why = (await screen.findByText(`Can't cast ${P1_LONG_SPELL}`)).closest('[role="status"]')!;
    expect(why.closest('.button-tip')).not.toBeNull();
    expect(why.textContent).toMatch(/no castings of it left today/i);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cast()['1:lady-lanterns']).toBe(2);
  });

  // Purpose (#1398): a cast that the database refuses says so in the pop-up from the tapped Cast, with no toast; nothing
  // is spent.
  it('a refused cast is said from its Cast, not in a toast', async () => {
    const { user } = await caster();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => (name === 'cast_spell' ? Promise.resolve({ data: null, error: { message: 'Something broke.' } }) : rpc(name, args))) as never);
    await user.click(within(row('Marsh light')).getByRole('button', { name: 'Cast Marsh light' }));
    await waitFor(() => expect(document.querySelector('.button-tip')).not.toBeNull());
    expect(document.querySelector('.toast')).toBeNull();
    expect(cast()['1:marsh-light']).toBe(1);
  });
});
