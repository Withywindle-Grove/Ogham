// @vitest-environment jsdom
// "In town" as three tiles (town-rest piece K2, #279; spec docs/specs/town-rest.md "Piece K" and seam 1, "the players'
// town (K, C)"; l5b-4, l5b-5a; page 54, frame 54-7, approved 2026-11-29). The town's actions as the player sees them,
// on the stand-in database, with an invented town. In plain words:
//   * "Things to do" counts what its pop-up lists ("3 here": the mode's activities and the setting's town services
//     both), and has no line at all when nothing is listed;
//   * each tile opens the pop-up its button opened before K2, and nothing else changes in them;
//   * "Where you stay" and the stay line are gone, even with a lodging shown and a stay chosen;
//   * in the GM's view as the player, the tiles' pop-ups write nothing: Ask for and Sell say only Sam can send, Things
//     to do's Send to the GM says the same, and the kept lodging pop-up's Stay here says only Sam can choose.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Activity } from '../modules/expedition/modes.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import type { SceneTown } from '../modules/expedition/townPlaces.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { PlayerViewContext } from './playerView.ts';
import { TownActions } from './TownActions.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  localStorage.removeItem('grimoire.overnightSeen');
});
afterEach(() => cleanup());

const STALL = { key: 'service:buy-gear', name: 'The Tinker’s Stall', kind: 'shop', open: true };
const INN = { key: 'lodging:the lantern rest', name: 'The Lantern Rest', kind: 'lodging', open: true };
const rules: TownRules = {
  services: [
    { id: 'buy-gear', name: 'The Tinker’s Stall', kind: 'buy', note: 'Rope, lamps and the like.' },
    { id: 'bathhouse', name: 'The Bathhouse', kind: 'other', note: 'Hot water for a copper.' },
  ] as TownRules['services'],
  lodgings: [{ name: 'The Lantern Rest', rate: '2 sp a night' }] as unknown as TownRules['lodgings'],
  lifestyles: [],
};
const activity = (id: string, name: string) => ({ id, name, cost: null, result: 'A rumour', note: null }) as unknown as Activity;
const TWO = [activity('hear-gossip', 'Hear the gossip'), activity('mend-nets', 'Mend the nets')];

/** Sam's Wren in Quay Gate, the GM having shown the places given; rendered as the player, or in the GM's view of Sam. */
function town({ places = [STALL, INN], activities = TWO, setting = rules, view = false, stayOpen = false } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  // A stay chosen before, as the lodging command stores it: still no stay line (l5b-4).
  world.tables.requests.push({ id: 'req-stay', campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'lodging', direction: 'playerAsks', text: 'Staying at The Lantern Rest', cost_text: '2 sp a night', prompt: { ...INN, listed: true, rate: '2 sp a night', at: 0, town: 'Quay Gate' }, entry: null, status: 'answered', answer_kind: 'yesNo', answer: { kind: 'stay' }, answered_at: '2026-11-30T10:00:00Z', reply: null, undone: false, version: 1, created_by: sam, created_at: '2026-11-30T10:00:00Z' } as never);
  const me = view ? gm : sam;
  world.signInAs(me);
  const user: CurrentUser = { id: me, roles: { [campaign]: view ? 'gm' : 'player' } };
  const sceneTown: SceneTown = { group: 1, name: 'Quay Gate', places };
  const part = (
    <ToastHost>
      <TownActions
        db={world.db}
        user={user}
        campaign={{ id: campaign, name: 'The Ash Barrows', role: view ? 'gm' : 'player', line: null }}
        town={sceneTown}
        rules={setting}
        setting={null}
        character={{ id: wren, name: 'Wren' }}
        activities={activities}
        stepWords={(steps) => `${steps} parts of the day`}
        now={0}
        units={null}
        stayOpen={stayOpen}
      />
    </ToastHost>
  );
  render(view ? <PlayerViewContext.Provider value={{ player: 'Sam', character: 'Wren', goToWaiting: () => undefined }}>{part}</PlayerViewContext.Provider> : part);
  return { written: () => ({ events: world.tables.events.length, requests: world.tables.requests.length }) };
}

const actions = () => within(screen.getByRole('region', { name: 'In Quay Gate: Wren' }));
const tile = (name: string) => actions().getByRole('button', { name });

describe('"In town" as three tiles (K2)', () => {
  // Purpose (l5b-4, 54-7 A): three tiles, each its mark, its name as the button's name and its quiet line: "Buy
  // something", "An item, to a buyer", and "3 here" counting both the mode's activities and the setting's town service.
  it('draws three tiles with their quiet lines, "3 here" counting everything Things to do lists', () => {
    town();
    const tiles = actions().getAllByRole('button');
    expect(tiles.map((b) => b.getAttribute('aria-labelledby') && document.getElementById(b.getAttribute('aria-labelledby')!)?.textContent)).toEqual(['Ask for', 'Sell', 'Things to do']);
    expect(tile('Ask for').getAttribute('aria-describedby')).toBeTruthy();
    expect(within(tile('Ask for')).getByText('Buy something')).toBeTruthy();
    expect(within(tile('Sell')).getByText('An item, to a buyer')).toBeTruthy();
    expect(within(tile('Things to do')).getByText('3 here')).toBeTruthy();
    for (const b of tiles) expect(b.querySelector('svg.icon')).toBeTruthy();
  });

  // Purpose (54-7 C and D): with no shop shown there is no "Ask for" tile; with nothing listed to do, "Things to do"
  // keeps its name and has no line at all (not "0 here").
  it('has no Ask for with no shop shown, and no line on Things to do with nothing listed', () => {
    town({ places: [INN], activities: [], setting: { ...rules, services: [] } });
    expect(actions().queryByRole('button', { name: 'Ask for' })).toBeNull();
    expect(actions().getAllByRole('button')).toHaveLength(2);
    expect(tile('Things to do').textContent).toBe('Things to do');
    expect(tile('Things to do').getAttribute('aria-describedby')).toBeNull();
    expect(actions().queryByText(/here$/)).toBeNull();
  });

  // Purpose (l5b-4, finding 10): "Where you stay" and the stay line leave the screen, even with a lodging shown and a
  // stay already stored.
  it('has no Where you stay and no stay line', () => {
    town();
    expect(screen.queryByRole('button', { name: /Where you stay/ })).toBeNull();
    expect(screen.queryByText(/stays at|nowhere to stay/)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (spec, piece K: "each tile opens the pop-up its button opens today"): each tile opens its own pop-up.
  it('opens each pop-up from its tile', async () => {
    town();
    const user = userEvent.setup();
    // A pop-up's title is not a button and keeps its "…" (06, rule 20; review finding 4 of PR 1261).
    for (const [name, title] of [
      ['Ask for', 'Ask for…'],
      ['Sell', 'Sell…'],
      ['Things to do', 'Things to do'],
    ] as const) {
      await user.click(tile(name));
      const pop = await screen.findByRole('dialog', { name: title });
      expect(within(pop).getByRole('button', { name: 'Send to the GM' })).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull());
    }
  });

  // Purpose (#2324): Sell says aloud that the pack could not be loaded.
  it('Sell speaks a pack that could not be loaded', async () => {
    town();
    world.failTable('inventory_lines', 'no connection');
    await userEvent.setup().click(tile('Sell'));
    const pop = within(await screen.findByRole('dialog', { name: 'Sell…' }));
    expect((await pop.findByRole('alert')).textContent).toBe("Couldn't load your pack. Check your connection and try again.");
  });
});

describe("the tiles in the GM's view as the player (K2)", () => {
  // Purpose (seam 1; pg32-6): in the GM's view as Sam, the tiles' pop-ups stay the player's and write nothing.
  it('Ask for, Sell and Things to do open their pop-ups and write nothing', async () => {
    const { written } = town({ view: true });
    const before = written();
    const user = userEvent.setup();
    const readAndClose = async (title: string) => {
      const pop = await screen.findByRole('dialog', { name: title });
      await user.click(within(pop).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull());
    };
    await user.click(tile('Ask for'));
    await readAndClose('Only Sam can send this request');
    await user.click(tile('Sell'));
    await readAndClose('Only Sam can send this request');
    await user.click(tile('Things to do'));
    const todo = await screen.findByRole('dialog', { name: 'Things to do' });
    await user.click(within(todo).getByRole('radio', { name: /Hear the gossip/ }));
    await user.click(within(todo).getByRole('button', { name: 'Send to the GM' }));
    await readAndClose('Only Sam can send this request');
    expect(written()).toEqual(before);
  });

  // Purpose (l5b-4: the lodging pop-up is kept, not deleted): opened as the GM's-view specimen opens it, its Stay here
  // still says only Sam can choose, and writes nothing.
  it('the kept lodging pop-up writes nothing in the view', async () => {
    const { written } = town({ view: true, stayOpen: true });
    const before = written();
    const user = userEvent.setup();
    const stay = await screen.findByRole('dialog', { name: 'Where you stay' });
    await user.click(within(stay).getByRole('radio', { name: /The Lantern Rest/ }));
    await user.click(within(stay).getByRole('button', { name: 'Stay here' }));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can choose where Wren stays' })).toBeTruthy();
    expect(written()).toEqual(before);
  });

  // Purpose (#1430): the kept lodging pop-up names no later work: the line about purses coming later is gone, and its
  // rows and Stay here still show.
  it('the lodging pop-up has no line about purses coming later', async () => {
    town({ view: true, stayOpen: true });
    const stay = await screen.findByRole('dialog', { name: 'Where you stay' });
    expect(within(stay).getByRole('radio', { name: /The Lantern Rest/ })).toBeTruthy();
    expect(within(stay).getByRole('button', { name: 'Stay here' })).toBeTruthy();
    expect(within(stay).queryByText(/purses come later|noted in words for now/)).toBeNull();
  });
});
