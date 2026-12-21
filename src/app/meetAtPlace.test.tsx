// @vitest-environment jsdom
// Start encounter on the GM's place card (EN5: docs/specs/encounter-loop.md, "EN5. The place", Seam 3; page 65, frames
// 65-2 and 65-7 C), against the stand-in database: the GM's place page with the Scene's waiting cards behind Notices
// and the "!", as on the Scene (notices-for-the-gm, #1334). An invented setting and adventure. In plain words:
//   * a place with only a treasure, a hazard and a description has no Start encounter;
//   * one person there: the tap opens the run's first sheet over the page, her short name on the answers, and makes the
//     "An encounter" card behind the "!" ("At 3. The Customs Shed.", her Detail row, no Change… and no Reveal…);
//   * two creatures there: the tap asks "Who do they meet?" first (each by its name and count, then "All of them"),
//     the pick writing nothing; "All of them" names the other side "The others"; Done closes the card, and nothing
//     stays on the place.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openWaiting } from '../testing/openWaiting.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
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
    return <GmPlacePage db={world.db} user={t.user} campaign={open} expeditionId={t.trip} group={1} groupLabel={null} row={now} checks={[]} recent={[]} onChanged={changed} />;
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
const card = () => document.querySelector<HTMLElement>('.waiting-pop .waiting-encounter')!;

describe('Start encounter on the place card', () => {
  // Purpose: the piece-kind rule on the page: a treasure, a hazard and a description are no one to meet, so the foot
  // row holds Knowledge and Rules and no Start encounter.
  it('has no Start encounter at a place with only a treasure, a hazard and a description', async () => {
    const t = await table({ playerView: { text: SHED_WORDS }, treasure: [{ text: 'A purse of tin coins' }], hazards: [{ name: 'Rotten boards', appearance: 'The boards sag by the door.' }] });
    scene(t);
    await waitFor(() => expect(within(placeCard()).getByRole('button', { name: 'Knowledge' })).toBeTruthy());
    await waitFor(() => expect(document.querySelectorAll('.place-page__piece').length).toBe(3));
    // The campaign's entries are read by now (the pieces' lines): still no button.
    await new Promise((r) => setTimeout(r, 50));
    expect(within(placeCard()).queryByRole('button', { name: 'Start encounter' })).toBeNull();
  });

  // Purpose (gm-place-page GP3, #1387; pp93-1; 93-22): Knowledge, Rules and Start encounter are one button group at the
  // card's foot, in that order, after the last piece and straight above Notes; Start encounter keeps its horn and word
  // on one line, plain, so Move on keeps the card's one accent.
  it('puts Knowledge, Rules and Start encounter in one group after the pieces, straight above Notes', async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] } });
    scene(t);
    const start = await within(placeCard()).findByRole('button', { name: 'Start encounter' });
    const group = start.parentElement!;
    expect(group.classList.contains('button-group')).toBe(true);
    expect([...group.children].map((b) => b.textContent)).toEqual(['Knowledge', 'Rules', 'Start encounter']);
    expect(start.classList.contains('button-secondary')).toBe(true);
    expect(start.classList.contains('button-primary')).toBe(false);
    expect(start.classList.contains('stacked-button')).toBe(false);
    expect(start.querySelector('svg')).not.toBeNull();
    const pieces = placeCard().querySelectorAll('.place-page__piece');
    expect(pieces[pieces.length - 1]!.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const notes = placeCard().querySelector('.place-page__notes')!;
    expect(group.compareDocumentPosition(notes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing stands between the group and Notes: the group is the last part before them.
    const parts = [...placeCard().querySelectorAll('.button-group, .place-page__notes')];
    expect(parts.indexOf(notes)).toBe(parts.indexOf(group) + 1);
  });

  // Purpose (gpp-1; story 25): the GM's place page has no "+ Piece", no "+ Picture" and no "Hide all", with a piece shown
  // or not.
  it('has no + Piece, + Picture or Hide all on the card', async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] } });
    const user = scene(t);
    await within(placeCard()).findByRole('button', { name: 'Start encounter' });
    for (const name of ['+ Piece', '+ Picture', 'Hide all']) expect(within(placeCard()).queryByRole('button', { name })).toBeNull();
    await user.click(within(placeCard()).getAllByRole('button', { name: 'Show players' })[0]!);
    await waitFor(() => expect(world.tables.piece_shows.filter((s) => s.shown === true)).toHaveLength(1));
    for (const name of ['+ Piece', '+ Picture', 'Hide all']) expect(within(placeCard()).queryByRole('button', { name })).toBeNull();
    expect(document.querySelector('.place-page__foot')).toBeNull();
  });

  // Purpose (FX3-7, "shown when it is shown today"; FX3 review, nit 3): in the foot row, as before, Start encounter steps
  // aside while a piece's edit is open, and comes back when it closes; Knowledge and Rules stay.
  it("hides Start encounter while a piece's edit is open", async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] } });
    scene(t);
    await within(placeCard()).findByRole('button', { name: 'Start encounter' });
    await userEvent.click(within(placeCard()).getAllByRole('button', { name: /^Edit piece/ })[0]!);
    await waitFor(() => expect(within(placeCard()).queryByRole('button', { name: 'Start encounter' })).toBeNull());
    expect(within(placeCard()).getByRole('button', { name: 'Knowledge' })).toBeTruthy();
    expect(within(placeCard()).getByRole('button', { name: 'Rules' })).toBeTruthy();
    // The edit is a sheet (sf-16); Escape closes it.
    await screen.findByRole('dialog', { name: 'Edit piece' });
    await userEvent.keyboard('{Escape}');
    await within(placeCard()).findByRole('button', { name: 'Start encounter' });
  });

  // Purpose: one person there: Start encounter (plain, in the foot row) opens the first sheet over the
  // page, her short name on the answer, and makes the card behind the "!" with her Detail row and "At 3. The Customs
  // Shed.", no Change…, no Roll… and no Reveal… (notices-for-the-gm: the run opens over the page).
  it('makes the card and opens the first sheet for one person', async () => {
    const t = await table({ playerView: { text: SHED_WORDS, people: [{ description: 'A tall woman in a salt-stiff coat.', npcId: 'mother-sedge' }] } });
    const tap = scene(t);
    const start = await within(placeCard()).findByRole('button', { name: 'Start encounter' });
    expect(start.classList.contains('button-primary')).toBe(false);
    await tap.click(start);
    const sheet = await screen.findByRole('dialog', { name: /1 of 4/ }, { timeout: 3000 });
    expect(within(sheet).getByRole('button', { name: 'Sedge' })).toBeTruthy();
    expect(world.tables.waiting_encounters).toHaveLength(1);
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([expect.objectContaining({ npcId: 'mother-sedge' })]);
    // The Urgent pop-up never opens by itself: the card waits behind the "!".
    expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull();
    await tap.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openWaiting(tap, /^An encounter/);
    const made = within(card());
    expect(made.getByText('At 3. The Customs Shed.')).toBeTruthy();
    expect(made.getByText(/Mother Sedge/)).toBeTruthy();
    expect(made.queryByRole('button', { name: /^Change\b/ })).toBeNull();
    expect(made.queryByRole('button', { name: /^Roll\b/ })).toBeNull();
    expect(made.queryByRole('button', { name: 'Reveal' })).toBeNull();
  });

  // Purpose: two creatures there: "Who do they meet?" lists each by name and count, then "All of them", and writes
  // nothing by itself; "All of them" meets both and names the other side "The others"; Done closes the card and the
  // place keeps its pieces as they were.
  it('asks who they meet with two, and Done leaves nothing on the place', async () => {
    const t = await table({
      playerView: { text: SHED_WORDS },
      contents: [
        { statBlockId: 'bog-lurker', count: 2, appearance: 'Grey shapes under the duckweed.' },
        { statBlockId: 'mud-crab', count: 4, appearance: 'Crabs scuttle in the mud.' },
      ],
    });
    const tap = scene(t);
    const pieces = world.tables.place_pieces.length;
    await tap.click(await within(placeCard()).findByRole('button', { name: 'Start encounter' }));
    const pick = await screen.findByRole('dialog', { name: /Who do they meet\?/ });
    const rows = within(pick)
      .getAllByRole('button')
      .map((b) => b.textContent)
      .filter((w) => w && w !== '✕');
    expect(rows).toEqual(['Bog lurker ×2', 'Mud crab ×4', 'All of them']);
    expect(world.tables.waiting_encounters).toHaveLength(0);
    await tap.click(within(pick).getByRole('button', { name: 'All of them' }));
    const sheet = await screen.findByRole('dialog', { name: /1 of 4/ }, { timeout: 3000 });
    expect(within(sheet).getByRole('button', { name: 'The others' })).toBeTruthy();
    expect(world.tables.waiting_encounters[0]!.pieces).toHaveLength(2);
    // The run ends (Escape), then Done closes the card.
    await tap.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openWaiting(tap, 'An encounter: Bog lurker ×2, Mud crab ×4');
    // Done is a plain button, its tick beside the word, not the stacked button (78-4, sitting C fix 2).
    expect(within(card()).getByRole('button', { name: 'Done' }).classList.contains('stacked-button')).toBe(false);
    expect(within(card()).getByRole('button', { name: 'Done' }).querySelector('svg')).not.toBeNull();
    await tap.click(within(card()).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]!.state).toBe('started'));
    await waitFor(() => expect(document.querySelector('.waiting-encounter')).toBeNull());
    expect(world.tables.place_pieces.length).toBe(pieces);
  });

  // Purpose (FX3-3, #813; fx3-7): on a tablet and the PC, "Who do they meet?" opens as the centred card, never the Side
  // panel at the right.
  it('opens Who do they meet? as the centred card on a tablet', async () => {
    const t = await table({
      playerView: { text: SHED_WORDS },
      contents: [
        { statBlockId: 'bog-lurker', count: 2, appearance: 'Grey shapes under the duckweed.' },
        { statBlockId: 'mud-crab', count: 4, appearance: 'Crabs scuttle in the mud.' },
      ],
    });
    const tap = scene(t);
    await tap.click(await within(placeCard()).findByRole('button', { name: 'Start encounter' }));
    const pick = await screen.findByRole('dialog', { name: /Who do they meet\?/ });
    expect(pick.className).toContain('dialog--centred');
    expect(pick.className).not.toContain('dialog--side');
  });

  // Purpose (sitting C, C2 "A"): a dice count is kept as the book writes it: a place's "Bog lurker ×1d4" is met with
  // its count, and the card's Detail row reads "Bog lurker, 1d4" for the GM to roll.
  it('keeps a dice count on the card, as the book writes it', async () => {
    const t = await table({ playerView: { text: SHED_WORDS }, contents: [{ statBlockId: 'bog-lurker', count: '1d4', appearance: 'Grey shapes under the duckweed.' }] });
    const tap = scene(t);
    await tap.click(await within(placeCard()).findByRole('button', { name: 'Start encounter' }));
    await screen.findByRole('dialog', { name: /1 of 4/ }, { timeout: 3000 });
    expect(world.tables.waiting_encounters[0]!.pieces).toEqual([expect.objectContaining({ statBlockId: 'bog-lurker', count: '1d4' })]);
    await tap.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openWaiting(tap, 'An encounter: Bog lurker, 1d4');
    expect(within(card()).getByText('Bog lurker, 1d4')).toBeTruthy();
  });

  // Purpose (review of #647, finding 2): a card made at a place before the party split names no group; in the split
  // party it is group 1's, as the database sends its open lines, so the Actions sheet's Modifier line names group 1's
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
    await waitFor(() => openWaiting(tap, /^An encounter/), { timeout: 3000 });
    await tap.click(await within(card()).findByRole('button', { name: 'Start encounter' }));
    const sheet = await screen.findByRole('dialog', { name: /1 of 1/ }, { timeout: 3000 });
    expect(await within(sheet).findByText(/Wren \(the caller/)).toBeTruthy();
    expect(within(sheet).queryByText('No caller')).toBeNull();
  });
});
