// @vitest-environment jsdom
// A place's own activities as players get them (#915; docs/specs/scene-loop.md SC4, SC5; the dungeon-turn spec, story
// 9a), from the fix round of PR 1056 (fix line 5; finding 1). Invented places and activities. The tests, purpose first:
//   - In a dungeon mode the turn tile's "What do you do?" sheet lists the setting's actions, then the place's own
//     activities, then its Area's, once the place is shown (story 9a); never its Region's.
//   - A method stepped by turns with no dungeon mark draws no "What do you do?" and reads no turn actions (#1669).
//   - The players' card read sends each activity with its link marks made plain and only the fields the reader reads
//     (id, name, group, text, source, chance): an id inside a mark, or any other key a writer added, is a GM-only fact
//     (hard rule 5; 20261113200000_players_never_get_link_ids.sql). The stand-in database mirrors the read.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { PlayersSceneFactsContext, type PlayersSceneFactsView } from './PlayersScenePage.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

/** The band's facts for the page: the mode and its count, nothing else. */
const FACTS: PlayersSceneFactsView = { time: { label: 'Delving', figure: 'Turn 1' }, facts: [], onOpen: () => undefined, claim: () => undefined };

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => cleanup());

/**
 * A table of two delving at the mill wheel, a Location in the Sunken Mill (an Area) in Saltmere Fen (a Region), each
 * with activities of its own (`wheel` replaces the wheel's); the wheel's description hidden until `showFirst`.
 */
async function atTheMill(wheel: unknown[] = [{ id: 'sluice', name: 'Raise the sluice gate', text: 'Two hands on the wheel; it groans.' }], mark: { forArea?: string } = { forArea: 'dungeon' }) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  forgetPackPlaces();
  const FEN = { id: 'saltmere-fen', name: 'Saltmere Fen', type: 'region', playerActions: [{ id: 'fen-wade', name: 'Wade the fen', text: 'Slow going.' }] };
  const MILL = { id: 'sunken-mill', name: 'The Sunken Mill', type: 'area', parentId: 'saltmere-fen', playerActions: [{ id: 'bell', name: 'Ring the drowned bell', text: 'Far off, something answers.' }] };
  const WHEEL = { id: 'mill-wheel', name: '3 The mill wheel', type: 'location', parentId: 'sunken-mill', playerView: { text: 'A wheel half under black water.' }, playerActions: wheel };
  world.tables.packs.push({ id: 'pack-mill', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-mill', campaign_id: campaign, pack_id: 'pack-mill', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  for (const data of [FEN, MILL, WHEEL]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-mill', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: {
      id: 'fen-rules',
      name: 'Fen rules',
      exploration: {
        modes: [{ id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, ...mark, procedure: [], checks: [], movement: {} }],
        playerActions: [{ id: 'listen', name: 'Listen', group: 'Doors', text: 'Hold still and listen at the door.' }],
      },
    },
  });
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'delve' } as never)) as unknown as { data: { id: string } | null };
  const registry = createAppRegistry();
  const moved = await runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-mill', packEntryId: WHEEL.id, name: WHEEL.name, data: WHEEL } });
  expect(moved.ok).toBe(true);
  const showFirst = async () => {
    world.signInAs(gm);
    const row = (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!;
    expect((await runCommand(registry, world.db, users.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! })).ok).toBe(true);
  };
  const open = () => {
    world.signInAs(sam);
    return render(
      <ToastHost>
        {/* The time strip's facts, as SceneTime provides them around the page: the turn tile stands in them. */}
        <PlayersSceneFactsContext.Provider value={FACTS}>
          <PartyGroups db={world.db} user={users.sam} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'player', line: null }} />
        </PlayersSceneFactsContext.Provider>
      </ToastHost>,
    );
  };
  /** The activities line of the players' card read, as Sam's device gets it. */
  const sent = async () => {
    world.signInAs(sam);
    const { data } = await world.db.rpc('place_card_for_players' as never, { campaign, as_player: null } as never);
    const row = ((data ?? []) as { kind: string; line: string | null }[]).find((r) => r.kind === 'activities');
    return row?.line ? (JSON.parse(row.line) as { place: unknown[] | null; area: unknown[] | null }) : null;
  };
  return { showFirst, open, sent };
}

describe('the turn tile’s own activities (dungeon-turn story 9a; #915)', () => {
  // Purpose (story 9a; fix line 5): in a dungeon mode the "What do you do?" sheet lists the setting's actions, then the
  // shown place's own activities, then its Area's, and never its Region's.
  it('lists the setting’s actions, then the place’s own, then its Area’s', async () => {
    const t = await atTheMill();
    await t.showFirst();
    t.open();
    await userEvent.click(await screen.findByRole('button', { name: 'What do you do?' }));
    const sheet = await screen.findByRole('dialog', { name: /What do you do\?/ });
    await within(sheet).findByRole('button', { name: 'Raise the sluice gate' });
    const actions = within(within(sheet).getByRole('group', { name: 'Actions' })).getAllByRole('button').map((b) => b.textContent);
    expect(actions.indexOf('Listen')).toBeLessThan(actions.indexOf('Raise the sluice gate'));
    expect(actions.indexOf('Raise the sluice gate')).toBeLessThan(actions.indexOf('Ring the drowned bell'));
    expect(actions).not.toContain('Wade the fen');
  }, 30000);

  // Purpose (#1669; the request budget of a players' Scene): a method stepped by turns with no dungeon mark draws no
  // "What do you do?", so the player's device reads no turn actions.
  it('draws no "What do you do?" and reads no turn actions without the dungeon mark', async () => {
    const t = await atTheMill(undefined, {});
    await t.showFirst();
    const from = vi.spyOn(world.db, 'from');
    t.open();
    await screen.findByText('A wheel half under black water.');
    await new Promise((done) => setTimeout(done, 300));
    expect(screen.queryByRole('button', { name: 'What do you do?' })).toBeNull();
    expect(from.mock.calls.map(([table]) => String(table))).not.toContain('turn_actions');
  }, 30000);
});

describe('the players’ read of a place’s own activities (finding 1 of PR 1056’s review; hard rule 5)', () => {
  // Purpose (hard rule 5): a link mark in an activity's name, words or a block reaches the player as its label, with no
  // id; an extra key a writer put on an entry is not sent; the fields the reader reads stay as written.
  it('sends the marks as words and only the fields the reader reads', async () => {
    const t = await atTheMill([
      {
        id: 'sluice',
        name: 'Raise the [[place:sluice-room|sluice]] gate',
        group: 'Mill',
        text: { blocks: [{ p: 'Ask [[npc:miller-ghost|the miller]] first.' }] },
        source: 'Reed Marches, p. 4',
        chance: { die: 'd6', on: [1, 2] },
        gmNote: 'The ghost is the miller’s wife.',
      },
      { id: 'wheel', name: 'Climb the wheel', text: 'Mind [[npc:eel-king]] below.' },
    ]);
    await t.showFirst();
    const sent = await t.sent();
    const text = JSON.stringify(sent);
    expect(text).not.toMatch(/sluice-room|miller-ghost|eel-king|\[\[/);
    expect(text).not.toContain('gmNote');
    expect(text).not.toContain('wife');
    expect(sent?.place?.[0]).toEqual({
      id: 'sluice',
      name: 'Raise the sluice gate',
      group: 'Mill',
      text: { blocks: [{ p: 'Ask the miller first.' }] },
      source: 'Reed Marches, p. 4',
      chance: { die: 'd6', on: [1, 2] },
    });
    expect(sent?.area).toEqual([{ id: 'bell', name: 'Ring the drowned bell', text: 'Far off, something answers.' }]);
  });

  // Purpose (as the merged SQL, 20261213060000): an entry that is not an object, or keeps none of the reader's fields,
  // is not sent; a list with nothing left is sent as none.
  it('sends only entries that are objects with a field the reader reads', async () => {
    const t = await atTheMill(['Climb the wheel', 7, { gmNote: 'Only the GM knows.' }, { id: 'wheel', name: 'Climb the wheel' }]);
    await t.showFirst();
    const sent = await t.sent();
    expect(sent?.place).toEqual([{ id: 'wheel', name: 'Climb the wheel' }]);
  });

  // Purpose (as the merged SQL): a place whose list keeps nothing sends its list as none; its Area's still comes.
  it('sends a list with nothing left as none', async () => {
    const t = await atTheMill(['Climb the wheel', { gmNote: 'Only the GM knows.' }]);
    await t.showFirst();
    const sent = await t.sent();
    expect(sent?.place).toBeNull();
    expect(sent?.area).toEqual([{ id: 'bell', name: 'Ring the drowned bell', text: 'Far off, something answers.' }]);
  });
});
