// @vitest-environment jsdom
// The players' Activities (plan dec-9-the-players-scene, row P6; ruling mc-45a; frames 01-08, 01-08e, 01-08j,
// approved 2026-11-12). Invented actions only. What it checks, in plain words:
//   * the Activities card (SC5 of docs/specs/scene-loop.md, #915): the place's own activities then its Area's as
//     buttons, the players' read of them, none before the place is shown, no card for a place with none;
//   * a tap opens the rule in the rule's sheet, "Activities" over its name, the pack's words and the source;
//   * the sheet is a reading aid: nothing on it rolls, proposes or sends (it has no button but the ✕).
//   * the Adventure tile (scene-build SB17, #1691) opens the setting's rules for adventuring, before anything of the place
//     is shown too (d5-18), and says so where the setting has none.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { addPiece, forgetPackPlaces, loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { readPlaceCards } from '../modules/expedition/placeKnowledge.ts';
import { readPlayerActions, type PlayerAction } from '../modules/expedition/playerActions.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { activityBlocks, PlayersActivities } from './PlayersScenePage.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  // Each table's setting is its own: the session's kept copy is forgotten.
  forgetCampaignSetting();
});
afterEach(() => cleanup());

const rules = (actions: unknown[]) => ({ exploration: { playerActions: actions } });

const FORCE: PlayerAction = {
  id: 'force',
  name: 'Force a door',
  group: 'Doors',
  text: 'A stuck door may be forced by one character at a time.\n\nEach try takes a turn and is loud.',
  blocks: null,
  source: 'Fen Rules, p. 88',
  chance: null,
};
const LISTEN: PlayerAction = { id: 'listen', name: 'Listen', group: 'Doors', text: 'Hold still and listen at the door.', blocks: null, source: null, chance: null };

const SLUICE: PlayerAction = { id: 'sluice', name: 'Raise the sluice gate', group: 'Other', text: 'Two hands on the wheel; it groans.', blocks: null, source: null, chance: null };
const WHEEL: PlayerAction = { id: 'wheel', name: 'Climb the wheel', group: 'Other', text: 'The paddles are slick with weed.', blocks: null, source: null, chance: null };

describe('the place’s own activities (SC5; #1683)', () => {
  // Purpose: with none of the place's own the card is absent, with nothing in its place.
  it('draws nothing when the place has none', () => {
    const { container } = render(<PlayersActivities own={[]} />);
    expect(container.innerHTML).toBe('');
  });

  // Purpose: the place's own activities stand under the heading in the order given, with no way to the common ones
  // (those are behind the Adventure tile).
  it('shows the place’s own activities under the heading, in order', () => {
    render(<PlayersActivities own={[SLUICE, WHEEL]} />);
    const tile = within(screen.getByRole('region', { name: 'Activities' }));
    expect(tile.getByRole('heading', { name: 'Activities' })).toBeTruthy();
    expect(tile.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Raise the sluice gate', 'Climb the wheel']);
  });

  // Purpose: a long name is shown whole, never cut (messy data; the button wraps between words in the layout check).
  it('shows a long name whole', () => {
    const long = { ...SLUICE, id: 'long', name: 'Listen at the iron-bound door of the Drowned Customs House for a while' };
    render(<PlayersActivities own={[long]} />);
    expect(screen.getByRole('button', { name: long.name })).toBeTruthy();
  });
});

describe('the players’ read of a place’s own activities (#915)', () => {
  const here = { group_number: 1, kind: 'here', at: 0, place_id: 'q1', key: '3', name: 'The Sunken Mill' };
  const actions = (line: unknown) => readPlaceCards([here, { group_number: 1, kind: 'activities', at: 0, place_id: 'q1', key: null, name: null, line }]).get(1)!.activities;

  // Purpose: the row's place list comes first, then its Area's, each in the pack's order and shape.
  it('reads the place’s own list, then its Area’s', () => {
    const line = JSON.stringify({ place: [{ id: 'sluice', name: 'Raise the sluice gate', text: 'It groans.' }], area: [{ id: 'bell', name: 'Ring the drowned bell', group: 'Fen', text: 'Far off.' }] });
    expect(actions(line).map((a) => [a.id, a.name, a.group])).toEqual([
      ['sluice', 'Raise the sluice gate', 'Other'],
      ['bell', 'Ring the drowned bell', 'Fen'],
    ]);
  });

  // Purpose: one side missing reads as the other alone; no row, or words that are not the JSON, read as none.
  it('reads none from a missing row or a line it cannot read', () => {
    expect(actions(JSON.stringify({ place: null, area: [{ name: 'Wade in' }] })).map((a) => a.name)).toEqual(['Wade in']);
    expect(readPlaceCards([here]).get(1)!.activities).toEqual([]);
    expect(actions('not json')).toEqual([]);
    expect(actions('[1, 2]')).toEqual([]);
    expect(actions(null)).toEqual([]);
  });
});

describe('an activity’s rule (P6; 01-08j)', () => {
  // Purpose: a tap opens the rule in the rule's sheet: "Activities" over the name, the pack's words as paragraphs, and
  // the source as the setting's.
  it('opens the rule with its words and its source', () => {
    render(<PlayersActivities own={[LISTEN, FORCE]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Force a door' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Force a door' }));
    expect(sheet.getByText('Activities')).toBeTruthy();
    expect(sheet.getByText('A stuck door may be forced by one character at a time.')).toBeTruthy();
    expect(sheet.getByText('Each try takes a turn and is loud.')).toBeTruthy();
    expect(sheet.getByText('From your setting: Fen Rules, p. 88')).toBeTruthy();
  });

  // Purpose: the sheet is a reading aid: no button to roll, propose or send, only the ✕, which closes it.
  it('has no button but the ✕, which closes it', () => {
    render(<PlayersActivities own={[FORCE]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Force a door' }));
    const dialog = screen.getByRole('dialog', { name: 'Force a door' });
    const buttons = within(dialog).getAllByRole('button');
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: an activity with no source has no source line, and nothing is written in its place.
  it('has no source line when the pack gives none', () => {
    expect(activityBlocks(LISTEN)).toEqual([{ kind: 'p', lead: '', text: 'Hold still and listen at the door.' }]);
    expect(activityBlocks(FORCE).at(-1)).toEqual({ kind: 'source', text: 'From your setting: Fen Rules, p. 88' });
  });
});

describe('an activity’s rule set out in blocks (d5-16; 01-08j)', () => {
  const FORCE_BLOCKS = readPlayerActions([
    rules([
      {
        id: 'force',
        name: 'Force a door',
        text: {
          blocks: [
            { p: 'A stuck door may be forced by one character at a time.' },
            { p: 'Roll a d6: the door opens on a 1 or a 2.' },
            { table: { title: 'Modifiers', columns: ['When', 'The door opens on'], rows: [['With a crowbar', '1 to 3'], ['An iron-bound door', '1 only']] } },
            { lead: 'Time and noise', text: 'Each try takes a turn and is loud.' },
          ],
        },
        source: 'Fen Rules, p. 88',
      },
    ]),
  ])[0]!;

  // Purpose: a rule in blocks is set out block by block on its sheet: the paragraphs, the titled table under its
  // column headings, the bold lead-in, then the source as the setting's (01-08j).
  it('sets the rule out block by block', () => {
    render(<PlayersActivities own={[FORCE_BLOCKS]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Force a door' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Force a door' }));
    expect(sheet.getByText('A stuck door may be forced by one character at a time.')).toBeTruthy();
    expect(sheet.getByText('Roll a d6: the door opens on a 1 or a 2.')).toBeTruthy();
    const table = within(sheet.getByRole('table'));
    expect(table.getByText('Modifiers')).toBeTruthy();
    expect(table.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['When', 'The door opens on']);
    expect(table.getByRole('cell', { name: 'An iron-bound door' })).toBeTruthy();
    expect(sheet.getByText('Time and noise.').tagName).toBe('STRONG');
    expect(sheet.getByText('From your setting: Fen Rules, p. 88')).toBeTruthy();
    expect(sheet.getAllByRole('button')).toHaveLength(1);
  });

  // Purpose: the sheet's blocks are the reader's, in the pack's order, with the source last.
  it('draws the blocks in the pack’s order, the source last', () => {
    expect(activityBlocks(FORCE_BLOCKS).map((b) => b.kind)).toEqual(['p', 'p', 'table', 'p', 'source']);
  });
});

const PLACE = 'The Moth Gallery';

/**
 * A table of two on an expedition at a place nobody has been shown yet, the setting's rules with `gmReference` (invented)
 * as their panels.
 */
async function table(gmReference: unknown[]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({ id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules', gmReference } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const registry = createAppRegistry();
  await runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: PLACE, placeId: null, packEntry: null });
  const rowNow = async () => (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!;
  const placeId = (await rowNow()).place!.id;
  await runCommand(registry, world.db, users.gm, addPiece, { campaignId: campaign, placeId, kind: 'description', text: 'Dusty frames and a draught.' });
  /** The GM taps the first piece's eye. */
  const showFirst = async () => {
    world.signInAs(gm);
    const row = await rowNow();
    expect((await runCommand(registry, world.db, users.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! })).ok).toBe(true);
  };
  /** Sam opens the Scene. */
  const open = () => {
    world.signInAs(sam);
    return render(
      <ToastHost>
        <PartyGroups db={world.db} user={users.sam} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'player', line: null }} />
      </ToastHost>,
    );
  };
  return { showFirst, open };
}

const PANELS = [
  { id: 'hatches', title: 'Hatches', rulesFor: 'adventuring', entries: [{ text: 'Hold still and listen at the hatch.', source: 'p. 87' }] },
  { id: 'blows', title: 'Blows', entries: [{ text: 'Roll to hit.' }] },
  { id: 'marching', title: 'Marching order', rulesFor: 'adventuring', entries: [{ text: 'Those in front see danger first.', source: 'p. 14' }] },
];

describe('Adventure on the players’ page (SB17, #1691; 97-P12)', () => {
  // Purpose: the tile opens the rules the pack marks for adventuring, in its order, and nothing it doesn't mark. A place
  // made in play has no pack entry, so there is no card of its own activities.
  it('opens the setting’s rules for adventuring', async () => {
    const t = await table(PANELS);
    await t.showFirst();
    t.open();
    await screen.findByRole('heading', { name: PLACE });
    expect(screen.queryByRole('region', { name: 'Activities' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Adventure' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Adventure' }));
    const contents = within(await sheet.findByRole('navigation', { name: 'Contents' }));
    expect(contents.getAllByRole('button').map((b) => b.textContent)).toEqual(['Hatches', 'Marching order']);
    fireEvent.click(contents.getByRole('button', { name: 'Marching order' }));
    expect(sheet.getByText('Those in front see danger first.')).toBeTruthy();
    expect(sheet.getByText('Fen Rules, p. 14')).toBeTruthy();
  });

  // Purpose (d5-18): before anything of the place is shown the tile is there too: the rules belong to the setting,
  // not the place, so it never blinks away at a new Location.
  it('is there before anything of the place is shown', async () => {
    const t = await table(PANELS);
    const { container } = t.open();
    expect(await screen.findByRole('button', { name: 'Adventure' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Somewhere new' })).toBeTruthy();
    expect(container.textContent).not.toContain(PLACE);
  });

  // Purpose: a pack that marks nothing for adventuring keeps the tile, as the GM's page does, and its sheet says so.
  it('says so where the pack marks nothing', async () => {
    const t = await table([{ id: 'blows', title: 'Blows', entries: [{ text: 'Roll to hit.' }] }]);
    await t.showFirst();
    t.open();
    fireEvent.click(await screen.findByRole('button', { name: 'Adventure' }));
    expect(await screen.findByText('These setting rules have no adventuring rules yet.')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Contents' })).toBeNull();
  });
});

/**
 * A table of two at a pack place (invented): the mill wheel, a Location in the Sunken Mill (an Area) in Saltmere Fen (a
 * Region), each with activities of its own; the description hidden until `showFirst`.
 */
async function atTheMill() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  forgetPackPlaces();
  const FEN = { id: 'saltmere-fen', name: 'Saltmere Fen', type: 'region', playerActions: [{ id: 'fen-wade', name: 'Wade the fen', text: 'Slow going.' }] };
  const MILL = { id: 'sunken-mill', name: 'The Sunken Mill', type: 'area', parentId: 'saltmere-fen', playerActions: [{ id: 'bell', name: 'Ring the drowned bell', text: 'Far off, something answers.' }] };
  const WHEEL_PLACE = {
    id: 'mill-wheel',
    name: '3 The mill wheel',
    type: 'location',
    parentId: 'sunken-mill',
    playerView: { text: 'A wheel half under black water.' },
    playerActions: [
      { id: 'sluice', name: 'Raise the sluice gate', text: 'Two hands on the wheel; it groans.' },
      { id: 'wheel', name: 'Climb the wheel', text: 'The paddles are slick with weed.' },
    ],
  };
  world.tables.packs.push({ id: 'pack-mill', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-mill', campaign_id: campaign, pack_id: 'pack-mill', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  for (const data of [FEN, MILL, WHEEL_PLACE]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-mill', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  // The setting: one mode and one common activity.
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
        modes: [{ id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, forArea: 'dungeon', procedure: [], checks: [], movement: {} }],
        playerActions: [{ id: 'listen', name: 'Listen', group: 'Doors', text: 'Hold still and listen at the door.' }],
      },
    },
  });
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'delve' } as never)) as unknown as { data: { id: string } | null };
  const registry = createAppRegistry();
  const moved = await runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-mill', packEntryId: WHEEL_PLACE.id, name: WHEEL_PLACE.name, data: WHEEL_PLACE } });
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
        <PartyGroups db={world.db} user={users.sam} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'player', line: null }} />
      </ToastHost>,
    );
  };
  return { showFirst, open };
}

describe('a place’s own activities on the players’ page (#915; SC5, sb-2)', () => {
  // Purpose: once the place is shown, its own activities stand under the heading, then its Area's, never its Region's;
  // a tap opens the activity's words.
  it('lists the place’s own activities, then its Area’s, once the place is shown', async () => {
    const t = await atTheMill();
    await t.showFirst();
    t.open();
    const tile = await screen.findByRole('region', { name: 'Activities' });
    await within(tile).findByRole('button', { name: 'Raise the sluice gate' });
    expect(within(tile).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Raise the sluice gate', 'Climb the wheel', 'Ring the drowned bell']);
    expect(within(tile).queryByRole('button', { name: 'Wade the fen' })).toBeNull();
    fireEvent.click(within(tile).getByRole('button', { name: 'Ring the drowned bell' }));
    expect(within(screen.getByRole('dialog', { name: 'Ring the drowned bell' })).getByText('Far off, something answers.')).toBeTruthy();
  });

  // Purpose (hard rule 5): before the place is shown none of its activities reach the player's screen.
  it('shows none of the place’s activities before it is shown', async () => {
    const t = await atTheMill();
    const { container } = t.open();
    await screen.findByRole('heading', { name: 'Somewhere new' });
    expect(container.textContent).not.toContain('Raise the sluice gate');
    expect(container.textContent).not.toContain('Ring the drowned bell');
  });
});
