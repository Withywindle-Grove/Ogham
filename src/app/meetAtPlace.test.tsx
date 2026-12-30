// @vitest-environment jsdom
// Start encounter from who is at the GM's place (EN5: docs/specs/encounter-loop.md, "EN5. The place", Seam 3; scene-build
// SB7, #1678: page 97, frame 97-G12, the Encounter tile's Location), against the stand-in database: the GM's place page
// with the Scene's waiting cards behind Notices and the "!", as on the Scene (notices-for-the-gm, #1334). An invented
// setting and adventure. In plain words:
//   * a place with only a treasure, a hazard and a description has nobody to meet;
//   * one person there: picked, Start encounter opens the run's first sheet over the page, and makes the "An encounter"
//     card behind the "!" ("At 3. The Customs Shed.", her Detail row, no Change… and no Reveal…);
//   * two creatures there: each is a box, picked one or more, the pick writing nothing; both picked name the other side
//     "The others"; Done closes the card, and nothing stays on the place;
//   * with none picked, Start encounter says why.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { openWaiting } from '../testing/openWaiting.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { NO_BOOK_TEXT } from './PlaceBook.tsx';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider, useExpectPanel } from './sceneWaiting.tsx';
import { GmNoticesDoor, GmUrgentDoor, WaitingPopUps } from './WaitingPopUps.tsx';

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

const SHED_WORDS = 'A low shed of tarred planks, a brazier, a ledger chained to the desk.';
/** The book's text for the GM. */
const LEDGER = 'The ledger is a season behind, and she knows it.';

/** A creeping mode, a reaction table, Mother Sedge (a person, "Sedge"), a bog lurker and a mud crab; the party at a place made of `place`. */
async function table(place: Record<string, unknown>) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceRoll: '1d8 * 10', procedure: [], checks: [], movement: {} }] },
  });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape under the duckweed.', shortName: 'Lurkers' });
  entry('statBlock', 'mud-crab', 'Mud crab', { description: 'Claws like shears.' });
  entry('npc', 'mother-sedge', 'Mother Sedge', { role: 'the customs warden', shortName: 'Sedge', locationId: 'the-jetty' });
  entry('table', 'fen-reaction', 'Reaction', { die: '2d8', uses: ['encounters.reaction'], rows: [{ min: 2, max: 16, result: 'Wary', meaning: 'Keeps its distance' }] });
  const shed = { id: 'customs-shed', name: 'The Customs Shed', key: '3', type: 'location', ...place };
  entry('location', shed.id, shed.name, shed);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const session = await world.db.rpc('start_session', { campaign });
  if (session.error) throw new Error(session.error.message);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const trip = (started.data as { id: string }).id;
  const moved = await runCommand(registry, world.db, user, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-fen', packEntryId: shed.id, name: shed.name, data: shed } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  return { campaign, user, trip, row };
}

function scene(t: Awaited<ReturnType<typeof table>>) {
  const open = { id: t.campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
  function Place() {
    const [now, setNow] = useState(t.row);
    const changed = () => void loadGroupPlaces(world.db, t.campaign, t.trip).then((rows) => setNow(rows!.get(1)!));
    return <GmPlacePage db={world.db} user={t.user} campaign={open} expeditionId={t.trip} group={1} groupLabel={null} row={now} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={changed} />;
  }
  /** The Menu bar's two doors and their pop-ups, the place page's way to what waits (notices-for-the-gm). */
  function Doors() {
    useExpectPanel(true);
    return (
      <>
        <GmNoticesDoor players={{ total: 0, read: true, asks: 0 }} onScene toScene={() => undefined} />
        <GmUrgentDoor onScene toScene={() => undefined} />
        <WaitingPopUps playersRead />
      </>
    );
  }
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.user} campaignId={t.campaign}>
        <SceneWaitingProvider>
          <SceneTime db={world.db} user={t.user} campaign={open} />
          <Place />
          <Doors />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

const placeCard = () => document.querySelector<HTMLElement>('.place-page__card')!;
/** The encounter card in the open Urgent pop-up. */
const card = () => document.querySelector<HTMLElement>('.waiting-pop .encounter-panel')!;

/** The Encounter tile's sheet on Location. */
async function location(tap: ReturnType<typeof userEvent.setup>) {
  await tap.click(await screen.findByRole('button', { name: 'Encounter' }));
  const sheet = within(await screen.findByRole('dialog', { name: 'Encounter' }));
  await tap.click(sheet.getByRole('button', { name: 'Location' }));
  return sheet;
}
/** Picks these in Location, by the start of their boxes' names, then Start encounter. */
async function meet(tap: ReturnType<typeof userEvent.setup>, ...who: RegExp[]) {
  const sheet = await location(tap);
  for (const name of who) await tap.click(await sheet.findByRole('checkbox', { name }));
  await tap.click(sheet.getByRole('button', { name: 'Start encounter' }));
}
/** The run's first sheet. */
const firstSheet = () => screen.findByRole('dialog', { name: 'Surprise' }, { timeout: 3000 });

describe('Start encounter from who is at the place', () => {
  // Purpose: the place's pieces say who is there: a treasure, a hazard and a description are no one to meet, so Location
  // says nobody is here.
  it('has nobody to meet at a place with only a treasure, a hazard and a description', async () => {
    const t = await table({ playerView: { text: SHED_WORDS }, treasure: [{ text: 'A purse of tin coins' }], hazards: [{ name: 'Rotten boards', appearance: 'The boards sag by the door.' }] });
    expect(t.row.pieces).toHaveLength(3);
    const tap = scene(t);
    await within(placeCard()).findByText(NO_BOOK_TEXT);
    const sheet = await location(tap);
    expect(await sheet.findByText('Nobody to meet here.')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Start encounter' })).toBeNull();
  });

  // Purpose (#1678): Start encounter is the Encounter tile's: the place's card has none, whoever is there.
  it('puts no Start encounter on the place’s card', async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] }, gm: { text: LEDGER } });
    const tap = scene(t);
    expect(await within(placeCard()).findByText(LEDGER)).toBeTruthy();
    expect(await (await location(tap)).findByRole('checkbox', { name: /^Mother Sedge/ })).toBeTruthy();
    expect(within(placeCard()).queryByRole('button', { name: /^Start encounter/ })).toBeNull();
  });

  // Purpose (97-G12): with none picked, Start encounter says why over the sheet, and makes no card.
  it('says why with none picked', async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] } });
    const tap = scene(t);
    const sheet = await location(tap);
    const person = await sheet.findByRole('checkbox', { name: /^Mother Sedge/ });
    expect(person.getAttribute('aria-checked')).toBe('false');
    await tap.click(sheet.getByRole('button', { name: 'Start encounter' }));
    expect(await screen.findByText('Tap who they meet first.')).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(0);
  });

  // Purpose: one person picked: Start encounter, the sheet's accent, closes it, opens the first sheet over the page and
  // makes the card behind the "!" with her Detail row and "At 3. The Customs Shed.", no Change…, no Roll… and no Reveal…
  // (notices-for-the-gm: the run opens over the page).
  it('makes the card and opens the first sheet for one person', async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] } });
    const tap = scene(t);
    await meet(tap, /^Mother Sedge/);
    const sheet = await firstSheet();
    expect(within(sheet).getByRole('button', { name: 'Foes' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Encounter' })).toBeNull();
    expect(world.tables.waiting_encounters).toHaveLength(1);
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([expect.objectContaining({ npcId: 'mother-sedge' })]);
    // The Urgent pop-up never opens by itself: the card waits behind the "!".
    expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull();
    await tap.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openWaiting(tap, /^Mother Sedge/);
    const made = within(card());
    expect(made.getByText('At 3. The Customs Shed.')).toBeTruthy();
    expect(made.getByRole('button', { name: /^Mother Sedge.*: read it$/ })).toBeTruthy();
    expect(made.queryByRole('button', { name: /^Change\b/ })).toBeNull();
    expect(made.queryByRole('button', { name: /^Roll\b/ })).toBeNull();
    expect(made.queryByRole('button', { name: 'Reveal' })).toBeNull();
  });

  // Purpose (#2672): a person of two hidden lines is met by the older one, which players were shown before.
  it('meets a person of two hidden lines by the one shown before', async () => {
    const person = (description: string) => ({ description, npcId: 'mother-sedge' });
    const t = await table({ playerView: { text: SHED_WORDS, people: [person('A warden with a new lantern.'), person('A tall woman in a salt-stiff coat.')] } });
    const older = t.row.pieces.find((p) => p.text === 'A tall woman in a salt-stiff coat.')!;
    world.tables.piece_shows.push({ id: 'show-older', campaign_id: t.campaign, group_place_id: t.row.id, piece_id: older.id, group_number: 1, shown: false, shown_at: '2026-12-01T10:00:00.000Z', undone: false });
    await meet(scene(t), /^Mother Sedge/);
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([{ piece: older.id, npcId: 'mother-sedge' }]);
  });

  // Purpose (#2672): the older line counts too when the GM has since made it another kind that is met: the person is met by it.
  it('meets a person by the older line, though the GM made it a clue', async () => {
    const person = (description: string) => ({ description, npcId: 'mother-sedge' });
    const t = await table({ playerView: { text: SHED_WORDS, people: [person('A warden with a new lantern.'), person('A tall woman in a salt-stiff coat.')] } });
    const older = t.row.pieces.find((p) => p.text === 'A tall woman in a salt-stiff coat.')!;
    world.tables.place_pieces.find((p) => p.id === older.id)!.kind = 'clue';
    world.tables.piece_shows.push({ id: 'show-older', campaign_id: t.campaign, group_place_id: t.row.id, piece_id: older.id, group_number: 1, shown: false, shown_at: '2026-12-01T10:00:00.000Z', undone: false });
    const row = (await loadGroupPlaces(world.db, t.campaign, t.trip))!.get(1)!;
    await meet(scene({ ...t, row }), /^Mother Sedge/);
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([{ piece: older.id, npcId: 'mother-sedge' }]);
  });

  // Purpose (#2672): Location waits while what was shown before is read; when that fails, the person is there all the same,
  // met by the first line.
  it('waits for the read of what was shown before, and after a failure takes the first line', async () => {
    const person = (description: string) => ({ description, npcId: 'mother-sedge' });
    const t = await table({ playerView: { text: SHED_WORDS, people: [person('A warden with a new lantern.'), person('A tall woman in a salt-stiff coat.')] } });
    const first = t.row.pieces.find((p) => p.text === 'A warden with a new lantern.')!;
    const from = world.db.from.bind(world.db);
    let answer: (value: unknown) => void = () => undefined;
    const query = { select: () => query, in: () => query, eq: () => new Promise((done) => (answer = done)) };
    vi.spyOn(world.db, 'from').mockImplementation(((name: string) => (name === 'town_piece_shows' ? query : from(name as never))) as never);
    const tap = scene(t);
    const sheet = await location(tap);
    expect(await sheet.findByText('Still reading who is here.')).toBeTruthy();
    answer({ data: null, error: { message: 'no' } });
    await tap.click(await sheet.findByRole('checkbox', { name: /^Mother Sedge/ }));
    await tap.click(sheet.getByRole('button', { name: 'Start encounter' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([{ piece: first.id, npcId: 'mother-sedge' }]);
  });

  // Purpose (97-G13; #1679): a Danger box's tap opens the panel with its creature and number, with Start encounter and
  // Done, and no sheet of the run; Start encounter in the panel then begins the run.
  it('opens the panel from a Danger box, and the run only from Start encounter', async () => {
    const danger = { id: 'mud', title: 'Danger', box: [{ p: 'Crabs scuttle in the mud.' }], tap: { fight: ['mud-crab'] } };
    const t = await table({ playerView: { text: SHED_WORDS }, contents: [{ statBlockId: 'mud-crab', count: 4, appearance: 'Crabs scuttle in the mud.' }], gm: { text: { blocks: [danger] } } });
    const tap = scene(t);
    await tap.click(await screen.findByRole('button', { name: /^Open the encounter: / }));
    const panel = within(await waitFor(() => document.querySelector<HTMLElement>('.encounter-stage__panel .encounter-panel')!.closest<HTMLElement>('.encounter-stage__panel')!));
    expect(await panel.findByRole('button', { name: /^Mud crab ×4: read it$/ })).toBeTruthy();
    expect(panel.getByRole('button', { name: 'Done' })).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    await tap.click(await panel.findByRole('button', { name: 'Start encounter' }));
    expect(await firstSheet()).toBeTruthy();
  });

  // Purpose (#2010; chp-1, chp-5, chp-7): two lines of one creature, each with its own hit points. The Danger box meets all
  // three; the panel and Location say "×3" and "9, 4, 4" in one box each; the panel reads them from the encounter as it is
  // stored, so a pack changed after it does not change them.
  it('shows each creature’s own hit points in the panel and in Location', async () => {
    const danger = { id: 'reeds', title: 'Danger', box: [{ p: 'Something moves in the reeds.' }], tap: { fight: ['bog-lurker'] } };
    const line = (count: number, hp: number, appearance: string) => ({ statBlockId: 'bog-lurker', count, hp, appearance });
    const t = await table({ playerView: { text: SHED_WORDS }, contents: [line(1, 9, 'One at the ford.'), line(2, 4, 'Two in the reeds.')], gm: { text: { blocks: [danger] } } });
    const tap = scene(t);
    const boxes = await (await location(tap)).findAllByRole('checkbox');
    expect(boxes.map((b) => b.textContent)).toEqual([expect.stringMatching(/^Bog lurker ×3.*Hit points 9, 4, 4/)]);
    await tap.click(screen.getByRole('button', { name: 'Close' }));
    await tap.click(await screen.findByRole('button', { name: 'Open the encounter: Bog lurker' }));
    await waitFor(() => expect(world.tables.waiting_encounters.map((w) => w.pieces)).toEqual([[{ statBlockId: 'bog-lurker', count: 3, hp: [9, 4, 4] }]]));
    // The pack is updated, and the page opened again: its lines have other numbers now.
    const shed = world.tables.library_entries.find((e) => e.pack_entry_id === 'customs-shed')!;
    shed.data = { ...(shed.data as Record<string, unknown>), contents: [line(7, 1, 'Seven.')] };
    cleanup();
    forgetCampaignSetting();
    forgetPackPlaces();
    scene(t);
    const box = await screen.findByRole('button', { name: 'Bog lurker ×3: read it' });
    expect(box.textContent).toContain('Hit points 9, 4, 4');
  });

  // Purpose (#2096; Francis, 24 Dec 2026, "A"): lurkers by day and by night, marked apart and with a look each. The night's
  // Danger box starts the night's group alone; Location has a box for each, and both picked are two in the panel.
  it('meets the marked group of a Danger box alone, and either or both from Location', async () => {
    const box = (title: string, fight: string[]) => ({ title, box: [{ p: 'Something moves in the reeds.' }], tap: { fight } });
    const t = await table({
      playerView: { text: SHED_WORDS },
      contents: [
        { id: 'lurkers-by-day', statBlockId: 'bog-lurker', count: '1d4', appearance: 'Shapes at the ford.' },
        { id: 'lurkers-by-night', statBlockId: 'bog-lurker', count: '2d6', appearance: 'Shapes in the reeds.' },
      ],
      gm: { text: { blocks: [box('By night', ['lurkers-by-night']), box('At any time', ['bog-lurker'])] } },
    });
    const tap = scene(t);
    // The box that meets both groups names the creature once.
    const [night, ...others] = await screen.findAllByRole('button', { name: 'Open the encounter: Bog lurker' });
    expect(others).toHaveLength(1);
    await tap.click(night!);
    await waitFor(() => expect(world.tables.waiting_encounters.map((w) => w.pieces)).toEqual([[{ statBlockId: 'bog-lurker', count: '2d6' }]]));
    const sheet = await location(tap);
    const boxes = await sheet.findAllByRole('checkbox');
    expect(boxes.map((b) => b.querySelector('strong')!.textContent)).toEqual(['Bog lurker, 1d4', 'Bog lurker, 2d6']);
    await tap.click(boxes[0]!);
    expect(boxes.map((b) => b.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    await tap.click(boxes[1]!);
    await tap.click(sheet.getByRole('button', { name: 'Start encounter' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(2));
    expect(world.tables.waiting_encounters[1]!.pieces).toEqual([expect.objectContaining({ statBlockId: 'bog-lurker', count: '1d4' }), expect.objectContaining({ statBlockId: 'bog-lurker', count: '2d6' })]);
  });

  // Purpose (#2126): the place's one creature is a required pack's, with a look of its own. Location has one box for it, with
  // its count; it is met from there, and the panel shows its stat block.
  it('meets a required pack’s creature from Location', async () => {
    const t = await table({ playerView: { text: SHED_WORDS }, contents: [{ statBlockRef: 'hill-rules:cairn-hound', count: '2', appearance: 'Shapes among the stones.' }] });
    world.tables.packs.push({ ...world.tables.packs.find((p) => p.id === 'pack-fen')!, id: 'pack-hill', name: 'Hill Rules', extra_meta: { id: 'hill-rules' } });
    world.tables.library_entries.push({ id: 'entry-cairn-hound', pack_id: 'pack-hill', kind: 'statBlock', pack_entry_id: 'cairn-hound', name: 'Cairn hound', data: { id: 'cairn-hound', name: 'Cairn hound', hp: '3d8' } });
    world.tables.campaign_packs.push({ ...world.tables.campaign_packs[0]!, id: 'link-hill', pack_id: 'pack-hill', pack_name: 'Hill Rules', priority: 2 });
    const tap = scene(t);
    const sheet = await location(tap);
    const boxes = await sheet.findAllByRole('checkbox');
    expect(boxes.map((b) => b.querySelector('strong')!.textContent)).toEqual(['Cairn hound ×2']);
    await tap.click(boxes[0]!);
    await tap.click(sheet.getByRole('button', { name: 'Start encounter' }));
    await waitFor(() => expect(world.tables.waiting_encounters.map((w) => w.pieces)).toEqual([[expect.objectContaining({ statBlockId: 'cairn-hound', count: 2 })]]));
    await firstSheet();
    await tap.keyboard('{Escape}');
    expect((await screen.findByRole('button', { name: 'Cairn hound ×2: read it' })).textContent).toContain('Hit points 3d8');
  });

  // Purpose (#2126): the place's own pack has a "bog-lurker" too. In either stack order the required pack's one is met from
  // Location, its own stat block stands in the panel, and Resolve encounter counts its own XP.
  it.each([['above', 2], ['below', 0]])('opens the required pack’s creature, and its XP, with its pack %s the place’s', async (_, priority) => {
    const t = await table({ playerView: { text: SHED_WORDS }, contents: [{ statBlockRef: 'hill-rules:bog-lurker', count: 2, appearance: 'Shapes among the stones.' }] });
    world.tables.packs.push({ ...world.tables.packs.find((p) => p.id === 'pack-fen')!, id: 'pack-hill', name: 'Hill Rules', extra_meta: { id: 'hill-rules' } });
    world.tables.library_entries.push({ id: 'entry-hill-lurker', pack_id: 'pack-hill', kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Hill lurker', data: { id: 'bog-lurker', name: 'Hill lurker', hp: '3d8', xp: 70 } });
    world.tables.campaign_packs.push({ ...world.tables.campaign_packs[0]!, id: 'link-hill', pack_id: 'pack-hill', pack_name: 'Hill Rules', priority });
    const tap = scene(t);
    await meet(tap, /Hill lurker ×2/);
    await waitFor(() => expect(world.tables.waiting_encounters.map((w) => w.pieces)).toEqual([[expect.objectContaining({ statBlockId: 'hill-rules:bog-lurker' })]]));
    await tap.click(within(await firstSheet()).getByRole('button', { name: 'Foes' }));
    await waitFor(() => expect(world.tables.encounter_answers.map((a) => a.other_name)).toEqual(['Hill lurker']));
    await tap.keyboard('{Escape}');
    await openWaiting(tap, 'Hill lurker ×2');
    expect(card().textContent).toContain('Hit points 3d8');
    await tap.click(await within(card()).findByRole('button', { name: 'Resolve encounter' }));
    expect(await within(await screen.findByRole('dialog', { name: 'Resolve encounter' })).findByRole('button', { name: 'Add 140 XP' })).toBeTruthy();
  });

  // Purpose (97-G12): two creatures there: a box each by name and count, and a pick writes nothing by itself, and a second
  // tap takes it off; both picked are met together and the answers name them "The others"; Resolve encounter ends it
  // and the place keeps its pieces as they were.
  it('picks one or more, and the end leaves nothing on the place', async () => {
    const t = await table({
      playerView: { text: SHED_WORDS },
      contents: [
        { statBlockId: 'bog-lurker', count: 2, appearance: 'Grey shapes under the duckweed.' },
        { statBlockId: 'mud-crab', count: 4, appearance: 'Crabs scuttle in the mud.' },
      ],
    });
    const tap = scene(t);
    const pieces = world.tables.place_pieces.length;
    const pick = await location(tap);
    const boxes = await pick.findAllByRole('checkbox');
    expect(boxes.map((b) => b.querySelector('strong')!.textContent)).toEqual(['Bog lurker ×2', 'Mud crab ×4']);
    const checked = () => boxes.map((b) => b.getAttribute('aria-checked'));
    await tap.click(boxes[0]!);
    await tap.click(boxes[1]!);
    expect(checked()).toEqual(['true', 'true']);
    await tap.click(boxes[1]!);
    expect(checked()).toEqual(['true', 'false']);
    await tap.click(boxes[1]!);
    expect(world.tables.waiting_encounters).toHaveLength(0);
    await tap.click(pick.getByRole('button', { name: 'Start encounter' }));
    await tap.click(within(await firstSheet()).getByRole('button', { name: 'Foes' }));
    await waitFor(() => expect(world.tables.encounter_answers.map((a) => a.other_name)).toEqual(['The others']));
    expect(world.tables.waiting_encounters[0]!.pieces).toHaveLength(2);
    // The run ends (Escape), then the encounter.
    await tap.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // The panel is named by who they meet (97-G13), and an answer stands, so it ends with Resolve encounter: with
    // no treasure to give, one Skip ends it (#1679).
    await openWaiting(tap, 'Bog lurker ×2, Mud crab ×4');
    await tap.click(await within(card()).findByRole('button', { name: 'Resolve encounter' }));
    await tap.click(await within(await screen.findByRole('dialog', { name: 'Resolve encounter' })).findByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]!.state).toBe('started'));
    await waitFor(() => expect(document.querySelector('.encounter-panel')).toBeNull());
    expect(world.tables.party_xp_lines).toHaveLength(0);
    expect(world.tables.place_pieces.length).toBe(pieces);
  });

  // Purpose (sitting C, C2 "A"): a dice count is kept as the book writes it: a place's "Bog lurker ×1d4" is met with
  // its count, and the card's Detail row reads "Bog lurker, 1d4" for the GM to roll.
  it('keeps a dice count on the card, as the book writes it', async () => {
    const t = await table({ playerView: { text: SHED_WORDS }, contents: [{ statBlockId: 'bog-lurker', count: '1d4', appearance: 'Grey shapes under the duckweed.' }] });
    const tap = scene(t);
    await meet(tap, /^Bog lurker, 1d4/);
    await firstSheet();
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([expect.objectContaining({ statBlockId: 'bog-lurker', count: '1d4' })]);
    await tap.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openWaiting(tap, 'Bog lurker, 1d4');
    expect(within(card()).getByRole('button', { name: 'Bog lurker, 1d4: read it' })).toBeTruthy();
  });

  // Purpose (#2074): a multiplied count from a pack reaches the card whole, for the GM to roll, and is never cut to "1d4".
  it('keeps a multiplied dice count on the card', async () => {
    const t = await table({ playerView: { text: SHED_WORDS }, contents: [{ statBlockId: 'bog-lurker', count: '1d4 × 10', appearance: 'Grey shapes under the duckweed.' }] });
    await meet(scene(t), /^Bog lurker, 1d4 × 10/);
    await firstSheet();
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([expect.objectContaining({ statBlockId: 'bog-lurker', count: '1d4 × 10' })]);
    // The database refuses one that can roll more than 999, whatever a device sends.
    const refused = await world.db.rpc('meet_encounter', { place: t.row.placeId!, pieces: [{ statBlockId: 'bog-lurker', count: '1d10 × 100' }] });
    expect(refused.error?.message).toBe("That isn't someone at this place.");
  });

  // Purpose (review of #647, finding 2): a card made at a place before the party split names no group; in the split
  // party it is group 1's, as the database sends its open lines, so the Reaction sheet's caller box names group 1's
  // caller, not "No caller".
  it('reads a card with no group as group 1 in a split party', async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] } });
    const rules = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-rules')!;
    rules.data = { ...(rules.data as Record<string, unknown>), encounterSequence: [{ id: 'act', kind: 'actions', modifier: { column: 'abilityModifiers.CHARM' } }] };
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const jo = world.addPerson('jo@lantern.example', 'Jo');
    const wren = world.addCharacter(t.campaign, 'Wren', { ownerId: sam });
    const ash = world.addCharacter(t.campaign, 'Ash', { ownerId: jo });
    world.addMember(t.campaign, sam, 'player', wren);
    world.addMember(t.campaign, jo, 'player', ash);
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: wren };
    // The card is made while the party is one group: it names none.
    const made = await world.db.rpc('meet_encounter', { place: t.row.placeId!, pieces: [{ npcId: 'mother-sedge' }] });
    if (made.error) throw new Error(made.error.message);
    expect(world.tables.waiting_encounters[0]!.group_number).toBeNull();
    // Then Ash goes off on his own: Wren and the caller stay in group 1.
    world.signInAs(jo);
    const split = await world.db.rpc('choose_party_group', { actor: ash });
    if (split.error) throw new Error(split.error.message);
    world.signInAs(t.user.id);
    const tap = scene(t);
    await waitFor(() => openWaiting(tap, /^Mother Sedge/), { timeout: 3000 });
    await tap.click(await within(card()).findByRole('button', { name: 'Start encounter' }));
    const sheet = await screen.findByRole('dialog', { name: 'Reaction' }, { timeout: 3000 });
    expect((await within(sheet).findByRole('button', { name: /^Modifier \(Caller\)/ })).textContent).toContain('Wren:');
    expect(within(sheet).queryByText('No caller')).toBeNull();
  });
});
