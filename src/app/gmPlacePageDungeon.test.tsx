// @vitest-environment jsdom
// The GM's place page in a dungeon (DT6 of docs/specs/dungeon-turn.md; #952; frame 82-1, approved 2026-12-10), on the
// stand-in database. Invented places, creatures and words only (hard rule 2). In plain words:
//   * the card holds, in 82-1's order, the turn tile (no encounter check tile beside it since pp93-1, gpp-2), then
//     Hidden here, then "From the book" with "Read aloud." and the room's words, its source line behind the ⓘ
//     (#1133 B, G9); the room's words come before any other of the card's words; Knowledge, Rules and Start encounter
//     in one row after the pieces (GP3, #1387; 93-22);
//   * the book's text for the GM is the book button's (pp93-1; 93-16), beside Move on, as outside a dungeon;
//   * "From the book" shows only where the place has read-aloud words;
//   * a room's one creature is named on its button, "Start encounter: Bog lurker ×3";
//   * the right column holds Player Actions across, with no Waiting for you beside it (notices-for-the-gm, #1334); its
//     sheet's Next turn runs the band's own Next turn,
//     and says why where no band is there to run it;
//   * outside a dungeon none of these tiles is drawn.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Check } from '../modules/expedition/modes.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage, type DungeonTurnParts } from './GmPlacePage.tsx';
import { NEXT_TURN_HELD, SceneMoveProvider, useSceneMoverListener, type SceneMover } from './sceneMove.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const ROOM_WORDS = 'The corridor runs east from the gate hall. Water drips from the vault.';

/** The setting's encounter check: every 2 turns, 1 on d6. */
const CHECK: Check = {
  id: 'wandering',
  name: 'Wandering things',
  every: { value: 2, unit: 'turn' },
  when: null,
  chance: { die: 'd6', on: [1] },
  byTerrain: false,
  terrainChance: null,
  onlyAt: null,
  onHit: { tableId: 'fen-wander', tableChoices: [], columns: [], regionTables: false, note: null },
  modifiers: [],
  secret: true,
  alsoWhen: [],
  note: null,
};

/** An invented setting and adventure; the party at a numbered room made of `room`. */
async function table(room: Record<string, unknown>) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: { modes: [{ id: 'delve', name: 'Dungeon', forArea: 'dungeon', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: { kind: 'perStep', formula: 'speed', unit: 'ft' } }] },
  });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape under the duckweed.' });
  entry('statBlock', 'mud-crab', 'Mud crab', { description: 'Claws like shears.' });
  const hall = { id: 'gate-hall', name: 'Gate hall', key: '1', type: 'location', source: 'p. 14', ...room };
  entry('location', hall.id, hall.name, hall);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
  const trip = (started.data as { id: string }).id;
  const moved = await runCommand(registry, world.db, user, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-fen', packEntryId: hall.id, name: hall.name, data: hall } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  return { campaign, user, trip, row };
}

const DUNGEON: DungeonTurnParts = {
  modeName: 'Dungeon',
  step: 'turn 14',
  turnAt: 600 * 13,
  perStep: { formula: 'speed', familiarFormula: null, unit: 'ft' },
  members: [{ id: 'wenna', name: 'Wenna', speed: 120 }],
  party: [],
  actions: [],
  stepAt: () => 'turn 12',
  nameOf: () => null,
  placeName: () => null,
};

function page(t: Awaited<ReturnType<typeof table>>, opts: { dungeon?: DungeonTurnParts | null; around?: (children: ReactNode) => ReactNode } = {}) {
  const open = { id: t.campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
  const drawn = (
    <GmPlacePage db={world.db} user={t.user} campaign={open} expeditionId={t.trip} group={1} groupLabel={null} row={t.row} checks={[CHECK]} recent={[]} dungeon={opts.dungeon === undefined ? DUNGEON : opts.dungeon} onChanged={() => undefined} />
  );
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.user} campaignId={t.campaign}>
        <SceneWaitingProvider>{opts.around ? opts.around(drawn) : drawn}</SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

/** A band that offers its mover, with a Next turn of its own to count. */
function Band({ next }: { next: () => boolean }) {
  const mover: SceneMover = { move: async () => false, leave: async () => false, next };
  useSceneMoverListener(mover, null);
  return null;
}

const card = () => document.querySelector<HTMLElement>('.place-page__card')!;
const side = () => document.querySelector<HTMLElement>('.place-page__side')!;

describe('the GM’s place page in a dungeon', () => {
  // Purpose (82-1; DT6, stories 48, 49, 52; pp93-1, gpp-2, stories 18, 26): the card's tiles in the frame's order with
  // no encounter check tile (the check is in Rules), the turn tile with its distance kept, the room's read-aloud words
  // before any other of its words, and Knowledge and Rules in the foot row after the pieces (93-22).
  it('draws the turn with no encounter check tile, Hidden here, From the book, the pieces, then the buttons', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS } });
    page(t);
    const turn = await within(card()).findByText('Dungeon, turn 14');
    expect(within(card()).queryByText('Encounter check')).toBeNull();
    expect(within(card()).queryByText('Every 2 turns')).toBeNull();
    // The turn's feet left (#957): nothing moved yet this turn, so all 120 of them.
    expect(await within(card()).findByText('120 of 120 ft left')).toBeTruthy();
    const knowledge = within(card()).getByRole('button', { name: 'Knowledge' });
    const hidden = within(card()).getByRole('button', { name: 'Hidden here' });
    const book = within(card()).getByText('From the book').closest<HTMLElement>('.tile')!;
    expect(within(book).getByText('Read aloud.')).toBeTruthy();
    expect(book.textContent).toContain(ROOM_WORDS);
    // #1133 B, G9: the source line opens from the ⓘ beside "From the book", not on the tile.
    expect(book.textContent).not.toContain('p. 14');
    await userEvent.click(within(book).getByRole('button', { name: 'About From the book' }));
    expect((await screen.findByRole('dialog', { name: 'From the book' })).textContent).toContain('p. 14');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'From the book' })).getByRole('button', { name: /close/i }));
    // In order down the card; the room's words first among its words, before the pieces' list (which holds them again
    // as its description); Knowledge in the foot row after the pieces (GP3, #1387; 93-22).
    const pieces = card().querySelector<HTMLElement>('.place-page__pieces');
    expect(pieces).not.toBeNull();
    const order = [turn, hidden, book, pieces!, knowledge];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose (DT6): "From the book" only where the place has read-aloud words.
  it('leaves From the book out where the place has no read-aloud words', async () => {
    const t = await table({ playerView: {} });
    page(t);
    await within(card()).findByText('Dungeon, turn 14');
    expect(within(card()).queryByText('From the book')).toBeNull();
    expect(within(card()).queryByText('Read aloud.')).toBeNull();
  });

  // Purpose (DT6, story 50): a room's one creature is named on Start encounter; two keep the plain words (the picker
  // asks who).
  it('names a room’s one creature on Start encounter, and keeps the plain words for two', async () => {
    const one = await table({ playerView: { text: ROOM_WORDS }, contents: [{ statBlockId: 'bog-lurker', count: 3, appearance: 'Grey shapes in the water.' }] });
    page(one);
    const start = await within(card()).findByRole('button', { name: 'Start encounter: Bog lurker ×3' });
    // 82-1, 93-22: the third of one group with Knowledge and Rules, not a row of its own.
    expect(within(start.parentElement!).getByRole('button', { name: 'Knowledge' })).toBeTruthy();
    expect(start.parentElement!.children).toHaveLength(3);
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    forgetPackPlaces();
    const two = await table({
      playerView: { text: ROOM_WORDS },
      contents: [
        { statBlockId: 'bog-lurker', count: 3, appearance: 'Grey shapes in the water.' },
        { statBlockId: 'mud-crab', count: 2, appearance: 'Crabs in the mud.' },
      ],
    });
    page(two);
    expect(await within(card()).findByRole('button', { name: 'Start encounter' })).toBeTruthy();
  });

  // Purpose (DT6, DT2; 82-1; notices-for-the-gm 92-1): Player Actions stands in the right column with no Waiting for
  // you beside it, and its sheet's Next turn runs the band's own Next turn.
  it('puts Player Actions in the right column with no Waiting for you, its Next turn running the band’s', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS } });
    const next = vi.fn(() => true);
    const user = page(t, {
      around: (children) => (
        <SceneMoveProvider>
          <Band next={next} />
          {children}
        </SceneMoveProvider>
      ),
    });
    const row = await within(side()).findByRole('group', { name: 'This turn' });
    expect(within(row).getByText('Player Actions')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    expect(document.querySelector('.place-page__waiting-cell')).toBeNull();
    await user.click(within(row).getByRole('button', { name: /ready|No one/ }));
    await user.click(await screen.findByRole('button', { name: 'Next turn' }));
    expect(next).toHaveBeenCalledTimes(1);
  });

  // Purpose: with no band to run it (no strip on this screen), Next turn says why instead of doing nothing.
  it('says why where no band runs Next turn', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS } });
    const user = page(t);
    const row = await within(side()).findByRole('group', { name: 'This turn' });
    await user.click(within(row).getByRole('button', { name: /ready|No one/ }));
    await user.click(await screen.findByRole('button', { name: 'Next turn' }));
    expect(await screen.findByText(NEXT_TURN_HELD)).toBeTruthy();
  });

  // Purpose (pp93-1, gpp-2; story 17): the turn tile stays in a dungeon with its distance and the Familiar ground switch,
  // while a place's own "none" draws no check tile ("None here" was the check tile's, which went).
  it('keeps the turn tile with Familiar ground; a place’s own none draws no check tile', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS }, encounterCheck: { none: true } });
    page(t, { dungeon: { ...DUNGEON, perStep: { formula: 'speed', familiarFormula: 'speed', unit: 'ft' } } });
    await within(card()).findByText('Dungeon, turn 14');
    // The distance as the feet left this turn (#957).
    expect(await within(card()).findByText('120 of 120 ft left')).toBeTruthy();
    expect(within(card()).getByRole('switch', { name: /Familiar ground/ })).toBeTruthy();
    expect(within(card()).queryByText('None here')).toBeNull();
  });

  // Purpose (pp93-1; 93-16; stories 19 to 21): in a dungeon the book's text for the GM is the book button's too: beside
  // Move on, a tap shows the text in place of the room's rows, and the old fold row is gone.
  it('the book button in a dungeon: the book’s text in place of the rows', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS }, gm: { text: { blocks: [{ p: 'The gate hall floods at the spring tide.' }] } } });
    const user = page(t);
    const book = await within(card()).findByRole('button', { name: 'From the book' });
    expect(book.closest('.place-page__head-actions')).toBe(within(card()).getByRole('button', { name: 'Move on' }).closest('.place-page__head-actions'));
    expect(screen.queryByRole('button', { name: /From the book, for the GM/ })).toBeNull();
    expect(card().querySelector('.place-page__pieces')).not.toBeNull();
    await user.click(book);
    expect(within(screen.getByRole('region', { name: 'From the book' })).getByText('The gate hall floods at the spring tide.')).toBeTruthy();
    expect(card().querySelector('.place-page__pieces')).toBeNull();
  });

  // Purpose (82-1; Francis, sitting C of PR 973, 12 Dec): in a dungeon the rules button reads "Area Rules", as the frame
  // writes it; elsewhere it keeps "Rules".
  it('names the rules button Area Rules in a dungeon, and Rules elsewhere', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS } });
    page(t);
    expect(await within(card()).findByRole('button', { name: 'Area Rules' })).toBeTruthy(); // words: names
    expect(within(card()).queryByRole('button', { name: 'Rules' })).toBeNull();
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    forgetPackPlaces();
    const plain = await table({ playerView: { text: ROOM_WORDS } });
    page(plain, { dungeon: null });
    expect(await within(card()).findByRole('button', { name: 'Rules' })).toBeTruthy();
  });

  // Purpose: outside a dungeon the page has no turn tiles, no Player Actions, no From the book, and (notices-for-the-gm)
  // no Waiting for you.
  it('draws none of the dungeon’s tiles outside a dungeon', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS }, contents: [{ statBlockId: 'bog-lurker', count: 3, appearance: 'Grey shapes in the water.' }] });
    page(t, { dungeon: null });
    expect(await within(card()).findByRole('button', { name: 'Start encounter' })).toBeTruthy();
    expect(within(card()).queryByText('Dungeon, turn 14')).toBeNull();
    expect(within(card()).queryByText('From the book')).toBeNull();
    expect(within(card()).queryByRole('button', { name: 'Hidden here' })).toBeNull();
    expect(side().textContent).not.toContain('Waiting for you');
    expect(within(side()).queryByText('Player Actions')).toBeNull();
  });
});
