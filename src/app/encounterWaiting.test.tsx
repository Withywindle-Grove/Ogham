// @vitest-environment jsdom
// Encounter waiting on the GM console (M5b step 2; docs/05 "Encounter waiting", ruled 2026-10-30, D11 and S2-4), now
// one encounter, one card (sf-4; page 44, EN1 B to D), clicked through against the stand-in database. Invented rules.
//   A hit of the wandering check queues exactly one card, with no extra tap; it reads the row once the GM taps it:
//   the encounter panel (97-G13, #1679): its name with the reveal's eye beside it, the row's words, its creature's box, the
//   picked line, then Start encounter and Done (no Message, es-2; the page's own Messages stays; no Reveal button, F-059).
//   After a run, the results one a line over Reroll and Resolve encounter, on a hit's panel and on one made at a place
//   (97-G81).
//   No Start, no View, no link: Done closes the panel and Undo brings it back (⚑ 2).
//   A creature's detail row opens its one pop-up; closing gives the focus back to the row.
//   A miss queues nothing; undoing the hit takes its card away.
//   A player never receives a waiting encounter.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import type { EncounterPanelLoop } from './EncounterPanel.tsx';
import { EncounterWaitingSource, watchChipWords } from './EncounterWaiting.tsx';
import { BookDetailPopUp } from './BookDetail.tsx';
import type { EncounterCard, MetCard } from '../modules/expedition/encounterPlay.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { nextStep } from '../testing/nextStep.ts';
import { closePopUp, notWaiting, openDue, openWaiting } from '../testing/openWaiting.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import { readTable } from '../modules/expedition/tables.ts';
import { openDepart, startExpedition } from '../testing/depart.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  return { gm, sam, campaign };
}

/** Invented setting rules: a creeping mode whose wandering check (every turn) rolls one table naming a stat block. */
function withSetting(campaign: string, gm: string) {
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
          checks: [{ id: 'wander', name: 'Wandering things', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'shallows' } }],
        },
      ],
    },
  });
  entry('table', 'shallows', 'Shallow things', {
    die: 'd6',
    rows: [
      { min: 1, max: 3, result: 'Bog lurkers', count: '1d4', statBlockId: 'bog-lurker', note: 'They wait under the reeds.' },
      { min: 4, max: 6, result: 'Reed wraith' },
    ],
  });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A slow grey thing that smells of peat.', hitDice: '3', fields: { Armour: '7', Attacks: 'Bite (1d6)' }, source: 'p. 12' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

/**
 * Next turn and the turn count show only while a session runs (st-1, st-2): the GM starts one, unless one runs already
 * (Depart shows only while a session runs, p2p-4, so opening the Depart sheet first started it).
 */
async function startSession(user: ReturnType<typeof userEvent.setup>) {
  const start = screen.queryByRole('button', { name: 'Start session' });
  if (start) await user.click(start);
  await screen.findByText('Session 1');
}

async function openScene(who: string, _gm: boolean, heading: string | RegExp = /^(No session yet|Downtime)$/) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  await screen.findByRole('heading', { name: heading });
  return user;
}

const toastUndo = async (text: string | RegExp) => within((await screen.findByText(text)).closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' });
/** Holds the answer of one of the database's functions until `land()`; `sent()` waits for the call. */
function holdRpc(held: string) {
  const real = world.db.rpc.bind(world.db);
  let land = () => undefined as void;
  const landed = new Promise<void>((done) => (land = done));
  const rpc = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
    const call = real(name as never, args);
    const send = call.then.bind(call);
    if (name === held) call.then = ((onDone: never, onFail: never) => landed.then(() => send(onDone, onFail))) as never;
    return call;
  }) as never);
  return { land: () => land(), sent: () => waitFor(() => expect(rpc.mock.calls.map(([name]) => name as string)).toContain(held)) };
}
/** Holds each answer of one of the database's functions, `count` calls of it so far, until `land()` lets those go. */
function holdEach(held: string) {
  const real = world.db.rpc.bind(world.db);
  const waiting: (() => void)[] = [];
  let count = 0;
  let open = false;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
    const call = real(name as never, args);
    if (name !== held || open) return call;
    count += 1;
    const landed = new Promise<void>((done) => waiting.push(done));
    // Its answer is what stood when it was sent.
    const answer = Promise.resolve(call);
    call.then = ((onDone: never, onFail: never) => landed.then(() => answer).then(onDone, onFail)) as never;
    return call;
  }) as never);
  const land = () => waiting.splice(0).forEach((go) => go());
  return { sent: (calls: number) => waitFor(() => expect(count).toBeGreaterThanOrEqual(calls)), land, count: () => count, landAll: () => ((open = true), land()) };
}
const waitingCards = () => screen.queryAllByRole('region', { name: /^Encounter waiting, / });

/**
 * Starts the expedition, moves one turn and taps Hit on the wandering check; then taps the first row of the table.
 * `afterStep` runs once the turn has moved and its check waits: a town's page has no Next turn to tap.
 */
async function hitAndRoll(user: ReturnType<typeof userEvent.setup>, afterStep?: () => void) {
  await startSession(user);
  await startExpedition(user);
  // B7: the heading names where the expedition started (the test's own place, or the helper's).
  await screen.findByRole('heading', { name: /, turn 1$/ });
  await user.click(await nextStep());
  // The due check is in Notices (notices-for-the-gm: the place page has no Waiting for you).
  const due = await openDue(user, 'Wandering things');
  afterStep?.();
  await user.click(due.getByRole('button', { name: 'Hit, Wandering things' }));
  // The hit queues its card by itself; Which table? opens on top (the GM's 4 taps on a hit stay 4).
  await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
  const which = within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' }));
  await user.click(which.getByRole('button', { name: /^Shallow things/ }));
  await user.click(within(await screen.findByRole('dialog', { name: 'Shallow things' })).getByRole('radio', { name: /Bog lurkers/ }));
  await waitFor(() => expect(world.tables.check_results[0]).toMatchObject({ row_text: 'Shallow things: Bog lurkers, 1d4' }));
  await user.click(within(screen.getByRole('dialog', { name: 'Shallow things' })).getByRole('button', { name: 'Back' }));
  await user.click(within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' })).getByRole('button', { name: 'Close' }));
  // The card the hit queued is urgent: behind the "!" (92-3b).
  await openWaiting(user, /^Bog lurkers/);
}

describe('Encounter waiting (M5b step 2)', () => {
  // Purpose (sf-4; 97-G13, ⚑ 2): a hit queues exactly one panel, the only item for it: named by the row's words (not the
  // table's name), with its count on its creature's box, the picked line with the table and the row's range and "Change",
  // then Start encounter and Done (no Message, es-2; no Reveal button, F-059), the panel's own tiers inside the Urgent
  // pop-up; no View, no link. Done closes it (logged as played) and Undo brings it back behind the "!".
  it('a hit queues exactly one card that reads the rolled row; Done closes it and Undo brings it back', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm, true);
    await hitAndRoll(user);
    const card = within(await screen.findByRole('region', { name: 'Encounter waiting, Wandering things, Shallow things: Bog lurkers, 1d4' }));
    expect(waitingCards()).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Wandering things: hit' })).toBeNull();
    expect(world.tables.waiting_encounters).toHaveLength(1);
    expect(card.getByRole('heading', { name: 'Bog lurkers' })).toBeTruthy();
    // The dice in the row's words have their glyph (Francis, 2026-12-29).
    const words = document.querySelector('.encounter-panel__words')!;
    expect(words.textContent).toBe('Bog lurkers, 1d4');
    expect(words.querySelector('[data-die="4"]')).not.toBeNull();
    expect(card.queryByText(/How many/)).toBeNull();
    expect(card.getByText('They wait under the reeds.')).toBeTruthy();
    expect(card.getByRole('button', { name: 'Bog lurker, 1d4: read it' })).toBeTruthy();
    expect(card.getByText('Shallow things, 1–3.')).toBeTruthy();
    expect(card.getByRole('button', { name: 'Change, Shallow things' })).toBeTruthy();
    for (const gone of ['Start', 'View', 'Dismiss']) expect(card.queryByRole('button', { name: gone })).toBeNull();
    // The answers on one row, with their icons. The row names a creature, so Start encounter is there before a run, and
    // in the Urgent pop-up it is the last one (std-6, #2321): Start encounter the accent, Done plain.
    const answers = [...document.querySelectorAll('.encounter-panel__foot button')];
    expect(answers.map((b) => b.textContent)).toEqual(['Done', 'Start encounter']);
    expect(card.getByRole('button', { name: 'Done' }).querySelector('path')!.getAttribute('d')).toBe(ICON_SET['check-mark'].d);
    expect(card.getByRole('button', { name: 'Done' }).className).toBe('button-secondary');
    expect(card.getByRole('button', { name: 'Start encounter' }).className).toContain('button-primary');
    expect(within(screen.getByRole('dialog', { name: 'Urgent' })).queryAllByRole('button').filter((b) => b.className.includes('button-primary'))).toHaveLength(1);

    await user.click(card.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(waitingCards()).toHaveLength(0));
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
    await user.click(await toastUndo('Encounter closed.'));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting', undone: false }));
    // The Urgent pop-up closed with its last card; the card is back behind the "!".
    await openWaiting(user, /^Bog lurkers/);
    await waitFor(() => expect(waitingCards()).toHaveLength(1));
  });

  describe('Reveal to players (sf-4; page 44, EN6, EN1 C, EN7 C)', () => {
    const card = () => within(screen.getByRole('region', { name: /^Encounter waiting, Wandering things/ }));
    const answers = () => [...document.querySelectorAll('.encounter-panel__foot button')].map((b) => b.textContent);
    /** The reveal's eye beside the name (F-059, 92-12): closed until revealed. */
    const eye = () => card().getByRole('switch', { name: 'An encounter shown to the players' });
    const revealed = () => eye().getAttribute('aria-checked') === 'true';
    async function openReveal(user: ReturnType<typeof userEvent.setup>) {
      await user.click(eye());
      return within(await screen.findByRole('dialog', { name: 'An encounter: Reveal to players' }));
    }

    // Purpose (EN6 A; finding 1, "Preview, then send"): "Reveal" opens the words as the row has them, in a box the GM
    // may change, under "An encounter", with an ⓘ saying what goes; nothing reaches the players on "Reveal", and
    // while the pop-up is open its "Show players" is its one accent. The card keeps its own tiers (F-059, 92-12b): before
    // a run, Start encounter the accent and Done secondary; the eye stays closed.
    it('the closed eye opens the row’s words and sends nothing; Show players is the pop-up’s one accent', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      const pop = await openReveal(user);
      expect(pop.getByText('An encounter')).toBeTruthy();
      expect(pop.getByRole('textbox', { name: 'What players will see' })).toHaveProperty('value', 'Bog lurkers, 1d4');
      // What goes is behind the ⓘ under the box (#1133 C-51), not on the face.
      expect(pop.queryByText('Players get these words and nothing else.')).toBeNull();
      expect(pop.getByRole('button', { name: 'Players get these words and nothing else.' })).toBeTruthy();
      expect(world.tables.check_reveals).toHaveLength(0);
      expect(pop.getAllByRole('button').filter((b) => b.className.includes('button-primary'))).toHaveLength(1);
      expect(pop.getByRole('button', { name: 'Show players' }).className).toContain('button-primary');
      // The X sends nothing.
      await user.click(pop.getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'An encounter: Reveal to players' })).toBeNull());
      expect(world.tables.check_reveals).toHaveLength(0);
      expect(revealed()).toBe(false);
      expect(card().getByRole('button', { name: 'Start encounter' }).className).toContain('button-primary');
      expect(card().getByRole('button', { name: 'Done' }).className).not.toContain('button-primary');
    });

    // Purpose (EN6 B, C; EN1 C; sf-7a's hidden data): "Show players" sends only the words in the box, cut by the GM,
    // and nothing of the check (the result stays unrevealed); after it no button has moved: the eye beside the title is
    // open (F-059) and a line quotes what the players see. The toast's Undo takes the reveal back.
    it('Show players sends only the words in the box; the eye opens; Undo takes it back', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      const pop = await openReveal(user);
      const box = pop.getByRole('textbox', { name: 'What players will see' });
      await user.clear(box);
      await user.type(box, 'Grey shapes in the reeds');
      await user.click(pop.getByRole('button', { name: 'Show players' }));
      await screen.findByText('Shown to the players.');
      expect(world.tables.check_reveals).toHaveLength(1);
      expect(world.tables.check_reveals[0]).toMatchObject({ words: 'Grey shapes in the reeds', taken_back: false });
      expect(world.tables.check_results[0]).toMatchObject({ revealed: false });
      await waitFor(() => expect(revealed()).toBe(true));
      expect(eye().getAttribute('data-eye')).toBe('open');
      expect(answers()).toEqual(['Done', 'Start encounter']);
      expect(card().getByText('Players see: “Grey shapes in the reeds”')).toBeTruthy();

      await user.click(await toastUndo('Shown to the players.'));
      await waitFor(() => expect(world.tables.check_reveals[0]).toMatchObject({ taken_back: true }));
      await waitFor(() => expect(revealed()).toBe(false));
      expect(card().queryByText(/^Players see:/)).toBeNull();
    });

    // Purpose (EN1 C; F-059): a tap on the open eye takes the reveal back at once (players stop reading the words),
    // and the toast's Undo shows the same words again.
    it('a tap on the open eye takes the reveal back; Undo shows the same words again', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      await user.click((await openReveal(user)).getByRole('button', { name: 'Show players' }));
      await waitFor(() => expect(revealed()).toBe(true));
      await user.click(eye());
      await screen.findByText('Taken back from the players.');
      expect(world.tables.check_reveals[0]).toMatchObject({ taken_back: true });
      await waitFor(() => expect(revealed()).toBe(false));
      expect(answers()).toEqual(['Done', 'Start encounter']);

      await user.click(await toastUndo('Taken back from the players.'));
      await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(1));
      expect(world.tables.check_reveals.find((r) => !r.taken_back)).toMatchObject({ words: 'Bog lurkers, 1d4' });
      await waitFor(() => expect(revealed()).toBe(true));
    });

    // Purpose (final review of the Scene, the look at group 19): a Hit tapped while the Undo of Done is on its way costs
    // neither: the Hit is two saves, the check's result and its encounter card, and both land; the players read the words
    // again.
    it('a Hit tapped while an encounter comes back queues its card, and the words are shown again', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      await user.click((await openReveal(user)).getByRole('button', { name: 'Show players' }));
      await waitFor(() => expect(revealed()).toBe(true));
      await closePopUp(user);
      await user.click(await nextStep());
      await screen.findByRole('heading', { name: /, turn 3$/ });
      await openWaiting(user, /^Bog lurkers/);
      await user.click(card().getByRole('button', { name: 'Done' }));
      const undo = holdRpc('undo_request_said');
      await user.click(await toastUndo('Encounter closed. Taken back from the players.'));
      await undo.sent();
      await user.click((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' }));
      undo.land();
      await waitFor(() => expect(world.tables.waiting_encounters.find((w) => w.check_result_id === world.tables.check_results[0]!.id)).toMatchObject({ state: 'waiting' }));
      await waitFor(() => expect(world.tables.check_results).toHaveLength(2));
      await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(1));
      await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(2));
    });

    // Purpose (the same look): Done, the open eye or End expedition, tapped while the words are on their way to the players
    // again, says so and changes nothing; the next Done takes the words back.
    it('Done, the eye and End expedition wait while the words are being shown again', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      await user.click((await openReveal(user)).getByRole('button', { name: 'Show players' }));
      await waitFor(() => expect(revealed()).toBe(true));
      await user.click(card().getByRole('button', { name: 'Done' }));
      const again = holdRpc('show_check_words');
      await user.click(await toastUndo('Encounter closed. Taken back from the players.'));
      await again.sent();
      await openWaiting(user, /^Bog lurkers/);
      await waitFor(() => expect(revealed()).toBe(true));
      for (const tapped of [eye(), card().getByRole('button', { name: 'Done' })]) {
        await user.click(tapped);
        await screen.findByText('Still saving…');
        await user.click(tapped); // A tap on the same button closes the pop-up; the same words do not open again in it (#2755).
        await waitFor(() => expect(screen.queryByText('Still saving…')).toBeNull());
      }
      expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
      await closePopUp(user);
      await user.click(screen.getByRole('button', { name: 'Time options' }));
      await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
      await screen.findByText('Still saving…');
      expect(world.tables.expeditions[0]).toMatchObject({ ended_at: null });
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByText('Still saving…')).toBeNull());
      again.land();
      await openWaiting(user, /^Bog lurkers/);
      const standing = () => world.tables.check_reveals.filter((r) => !r.taken_back);
      await waitFor(() => expect(standing()).toHaveLength(1));
      await screen.findByText(/^Players see:/);
      await user.click(card().getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
      await waitFor(() => expect(standing()).toHaveLength(0));
    });

    // Purpose (the look at group 20): a read of the Scene sent before the words were shown again can answer after it, and
    // brings the device's stand-in back. Done waits then too, until a newer read has the words' own id.
    it('Done waits while an older read holds the words without their id, and then takes them back', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      await user.click((await openReveal(user)).getByRole('button', { name: 'Show players' }));
      await waitFor(() => expect(revealed()).toBe(true));
      await user.click(card().getByRole('button', { name: 'Done' }));
      const undo = await toastUndo('Encounter closed. Taken back from the players.');
      const standing = () => world.tables.check_reveals.filter((r) => !r.taken_back);
      await waitFor(() => expect(standing()).toHaveLength(0));
      const reads = holdEach('scene_for_gm');
      await user.click(undo);
      await waitFor(() => expect(standing()).toHaveLength(1));
      await reads.sent(1);
      await openWaiting(user, /^Bog lurkers/);
      const before = reads.count();
      reads.land();
      await reads.sent(before + 1);
      const done = card().getByRole('button', { name: 'Done' });
      await user.click(done);
      await screen.findByText('Still saving…');
      expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
      await user.click(done); // A tap on the same button closes the pop-up; the same words do not open again in it (#2755).
      await waitFor(() => expect(screen.queryByText('Still saving…')).toBeNull());
      reads.landAll();
      await waitFor(async () => {
        const again = screen.queryByRole('button', { name: 'Done' });
        if (again) await user.click(again);
        expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
      });
      await waitFor(() => expect(standing()).toHaveLength(0));
    });

    // Purpose (the look at group 21): Done and End expedition wait from the tap on Undo, not only from its answer: words
    // shown after one of them would stay with the players.
    it('Done and End expedition wait while the Undo that shows the words again is on its way', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      await user.click((await openReveal(user)).getByRole('button', { name: 'Show players' }));
      await waitFor(() => expect(revealed()).toBe(true));
      await user.click(card().getByRole('button', { name: 'Done' }));
      const undo = holdRpc('undo_request_said');
      await user.click(await toastUndo('Encounter closed. Taken back from the players.'));
      await undo.sent();
      await openWaiting(user, /^Bog lurkers/);
      const done = card().getByRole('button', { name: 'Done' });
      await user.click(done);
      await screen.findByText('Still saving…');
      await user.click(done); // A tap on the same button closes the pop-up; the same words do not open again in it (#2755).
      await waitFor(() => expect(screen.queryByText('Still saving…')).toBeNull());
      await closePopUp(user);
      await user.click(screen.getByRole('button', { name: 'Time options' }));
      await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
      await screen.findByText('Still saving…');
      expect(world.tables.expeditions[0]).toMatchObject({ ended_at: null });
      undo.land();
      await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(1));
      expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    });

    // Purpose (EN6 E; hard rule 10, never a disabled button): with nothing written "Show players" stays a button; a tap
    // sends nothing and the line says why; the pop-up stays open.
    it('Show players with nothing written sends nothing and says why', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      const pop = await openReveal(user);
      const box = pop.getByRole('textbox', { name: 'What players will see' });
      await user.clear(box);
      await user.type(box, '   ');
      const go = pop.getByRole('button', { name: 'Show players' });
      expect(go.hasAttribute('disabled')).toBe(false);
      await user.click(go);
      expect(pop.getByRole('alert').textContent).toContain('Write what the players will see.');
      expect(world.tables.check_reveals).toHaveLength(0);
      expect(screen.getByRole('dialog', { name: 'An encounter: Reveal to players' })).toBeTruthy();
    });

    // Purpose (N5; EN7 C): a send the server refuses, or that drops mid-way, has sent nothing: N5's words in a toast
    // with no Undo, the card as before (the eye closed, no line); the eye opens the GM's words again. The toast names
    // the eye, as the button it points to now reads (words rule 20; F-059 took the Reveal button away).
    it('a send that fails says so with no Undo, leaves the eye closed, and keeps the words for the next try', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      const pop = await openReveal(user);
      const box = pop.getByRole('textbox', { name: 'What players will see' });
      await user.clear(box);
      await user.type(box, 'Grey shapes');
      const real = world.db.rpc.bind(world.db);
      const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
        name === 'show_check_words' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
      await user.click(pop.getByRole('button', { name: 'Show players' }));
      const toast = (await screen.findByText("Couldn't show the players. Nothing was sent. Tap the eye to try again.")).closest('.toast') as HTMLElement;
      expect(within(toast).queryByRole('button', { name: 'Undo' })).toBeNull();
      expect(world.tables.check_reveals).toHaveLength(0);
      expect(revealed()).toBe(false);
      expect(card().queryByText(/^Players see:/)).toBeNull();
      spy.mockRestore();
      expect((await openReveal(user)).getByRole('textbox', { name: 'What players will see' })).toHaveProperty('value', 'Grey shapes');
    });

    // Purpose (finding 9 of #126's review): "Change" on a revealed card leaves the players' words as they are (only the
    // GM's tap changes their screen), and the change's toast says the players still see the earlier words.
    it('Change on a revealed card keeps the reveal and says the players still see the earlier words', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      await user.click((await openReveal(user)).getByRole('button', { name: 'Show players' }));
      await waitFor(() => expect(revealed()).toBe(true));
      await user.click(card().getByRole('button', { name: 'Change, Shallow things' }));
      await user.click(within(await screen.findByRole('dialog', { name: 'Shallow things' })).getByRole('radio', { name: /Reed wraith/ }));
      expect(await screen.findByText(/^4–6: .*Reed wraith.*\. Players still see the earlier words\.$/)).toBeTruthy();
      expect(world.tables.check_reveals).toHaveLength(1);
      expect(world.tables.check_reveals[0]).toMatchObject({ words: 'Bog lurkers, 1d4', taken_back: false });
    });

    // Purpose (finding 4 of #126's review): "Show players" tapped while another change is still saving sends nothing and
    // says so in a toast (the pop-up has closed, so the tap is never dropped silently); the GM's words wait for the next try.
    it('Show players while another change is saving says so, and keeps the words', async () => {
      const { gm, campaign } = table();
      withSetting(campaign, gm);
      const user = await openScene(gm, true);
      await hitAndRoll(user);
      const real = world.db.rpc.bind(world.db);
      let release: () => void = () => undefined;
      const held = new Promise<void>((done) => (release = done));
      // The other change: "Change" to another row, held. (A first "Show players" opens the eye at once since ST4,
      // #1204, so it can no longer be the change still saving under a second reveal.)
      const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
        name === 'set_check_roll' ? held.then(() => real(name as never, args as never)) : real(name as never, args as never)) as never);
      await user.click(card().getByRole('button', { name: 'Change, Shallow things' }));
      await user.click(within(await screen.findByRole('dialog', { name: 'Shallow things' })).getByRole('radio', { name: /Reed wraith/ }));
      const again = await openReveal(user);
      await user.clear(again.getByRole('textbox', { name: 'What players will see' }));
      await user.type(again.getByRole('textbox', { name: 'What players will see' }), 'Grey shapes');
      await user.click(again.getByRole('button', { name: 'Show players' }));
      expect(await screen.findByText('Another change was still saving. Tap the eye to try again.')).toBeTruthy();
      expect(world.tables.check_reveals).toHaveLength(0);
      expect((await openReveal(user)).getByRole('textbox', { name: 'What players will see' })).toHaveProperty('value', 'Grey shapes');
      release();
      expect(await screen.findByText(/^4–6: .*Reed wraith/)).toBeTruthy();
      spy.mockRestore();
    });
  });

  // Purpose (es-2, user stories 31 and 35): the encounter card has no Message.
  it('has no Message on the card', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm, true);
    await hitAndRoll(user);
    const card = within(await screen.findByRole('region', { name: /^Encounter waiting, Wandering things/ }));
    expect(card.queryByRole('button', { name: /Message/ })).toBeNull();
  });

  // Purpose (F-059, 92-12b; the town's own page, #2246): a card that waits still shows and works once the party stands in
  // a town, with its own tiers: Start encounter the card's accent, Done plain. The town's page has no Move on and no
  // Next turn beside it; its Shops and Services are its action tiles.
  it('in a town, on the town’s page, the card that waits keeps its own accent, with no Move on or Next turn', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm, true);
    await typePlace(user, 'Quay Gate', /^Where: /, await openDepart(user));
    // Marked Safe once the check waits (a town before the ruling), so the hit's own reload shows the town.
    await hitAndRoll(user, () => {
      for (const p of world.tables.places) p.safety = 'safe';
    });
    await waitFor(() => expect(document.querySelector('.town-page')).not.toBeNull());
    // The stand-in looks at the first start only now, when the place is a town, so the arrival (#2844) lies over the page.
    await user.click(within(await screen.findByRole('dialog', { name: 'Quay Gate' })).getByRole('button', { name: 'Not now' }));
    await screen.findByRole('region', { name: 'Quay Gate' });
    const card = within(await screen.findByRole('region', { name: /^Encounter waiting, Wandering things/ }));
    for (const name of ['Move on', 'Next turn']) expect(screen.queryByRole('button', { name })).toBeNull();
    // The card's row names a creature: Start encounter leads its row, the card's accent (EN4; F-059's tiers).
    expect(card.getByRole('button', { name: 'Start encounter' }).className).toContain('button-primary');
    expect(card.getByRole('button', { name: 'Done' }).className).toBe('button-secondary');
    // This typed town has no shops and no services, so its two tiles are quiet.
    expect([...document.querySelectorAll('.button-primary, .raised-tile--accent')].map((b) => b.textContent)).toEqual(['Start encounter']);
  });

  // Purpose (sf-6a; EN3, F5 c; sf-4: on the card itself): the creature's detail row on the card is one button, "<name>: read it"; its
  // tap opens one pop-up headed by the creature's name with the X on that line and no title line over it, showing the
  // stat block in full as the Rules browser lays it out, with its source; closing it gives the focus back to the row,
  // and nothing changes.
  it('opens a creature’s pop-up from its detail row, and closing returns focus to the row', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm, true);
    await hitAndRoll(user);
    const view = within(await screen.findByRole('region', { name: /^Encounter waiting, Wandering things/ }));
    const row = view.getByRole('button', { name: 'Bog lurker, 1d4: read it' });
    // The whole box is the one button: its name, what it is and its stat line are inside it.
    expect(row.textContent).toBe('Bog lurker, 1d4 – A slow grey thing that smells of peat.Armour 7 Attacks Bite (1d6)');
    await user.click(row);
    const popUp = await screen.findByRole('dialog', { name: 'Bog lurker (1d4)' });
    const head = popUp.querySelector('.dialog__head')!;
    expect([...popUp.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Bog lurker (1d4)']);
    expect(within(head as HTMLElement).getByRole('heading', { name: 'Bog lurker (1d4)' })).toBeTruthy();
    expect(within(head as HTMLElement).getByRole('button', { name: 'Close' })).toBeTruthy();
    const block = within(popUp);
    expect(block.getByText('A slow grey thing that smells of peat.')).toBeTruthy();
    expect(block.getByText('From your setting: Fen Rules, p. 12')).toBeTruthy();
    expect([...popUp.querySelectorAll('.stat-block__label')].map((l) => l.textContent)).toEqual(['Armour', 'Attacks']);
    expect(block.queryByRole('button', { name: /Back to the encounter/ })).toBeNull();
    await user.click(within(head as HTMLElement).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Bog lurker (1d4)' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(view.getByRole('button', { name: 'Bog lurker, 1d4: read it' })));
    // Escape closes the detail pop-up, and focus is back on the row.
    await user.click(view.getByRole('button', { name: 'Bog lurker, 1d4: read it' }));
    await screen.findByRole('dialog', { name: 'Bog lurker (1d4)' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Bog lurker (1d4)' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(view.getByRole('button', { name: 'Bog lurker, 1d4: read it' })));
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
  });

  // Purpose (KG-8, #967): a stat block whose source is keyed by a class's old id names the class it was renamed to in
  // its pop-up's source line, not the old id.
  it('names a renamed class in a creature’s source line', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const lurker = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-lurker')!;
    lurker.data = { ...(lurker.data as Record<string, unknown>), source: { 'old-warden': 'p. 12' } };
    world.tables.library_entries.push({ id: 'entry-lantern-warden', pack_id: 'pack-fen', kind: 'class', pack_entry_id: 'lantern-warden', name: 'Lantern Warden', data: { id: 'lantern-warden', name: 'Lantern Warden', replaces: ['old-warden'] } });
    const user = await openScene(gm, true);
    await hitAndRoll(user);
    const view = within(await screen.findByRole('region', { name: /^Encounter waiting, Wandering things/ }));
    await user.click(view.getByRole('button', { name: 'Bog lurker, 1d4: read it' }));
    const popUp = await screen.findByRole('dialog', { name: 'Bog lurker (1d4)' });
    expect(popUp.querySelector('.source-line')?.textContent).toMatch(/Lantern Warden p\.\s12/);
    expect(popUp.textContent).not.toContain('old-warden');
  });

  // Purpose (#642 review; ff-1): a stat block with no notes, no lines and no source still shows its name and how many in
  // its pop-up's title ("Reed wisp (2)"), with nothing drawn empty.
  it('a bare stat block shows its name and how many in its title, and nothing empty', () => {
    render(<BookDetailPopUp detail={{ name: 'Reed wisp', count: '2', shown: layOutStatBlock({ name: 'Reed wisp' }, null), source: null }} onClose={() => undefined} />);
    const popUp = within(screen.getByRole('dialog', { name: 'Reed wisp (2)' }));
    expect(popUp.getByRole('heading', { name: 'Reed wisp (2)' })).toBeTruthy();
    expect(popUp.queryByText(/How many/)).toBeNull();
    expect(popUp.queryByRole('list')).toBeNull();
    expect(document.querySelector('.stat-block__descriptor, .stat-block__rule, .stat-block__ability, .stat-block__line')).toBeNull();
  });

  // Purpose (December 5c, frame 1): the block reads in the pack's order: description, the descriptor line, the figures
  // in the pack's groups with a rule between, then each ability with its name as a lead-in; a die it names carries its
  // glyph, and a die the app has no glyph for (d3) none.
  it('lays the block out by its pack: descriptor, groups with a rule between, abilities, dice glyphs', () => {
    const shown = layOutStatBlock(
      {
        name: 'Reed hag',
        description: 'Old, patient, and hungry.',
        hp: '5d8',
        hpAverage: 22,
        fields: { Size: 'Medium fey', Wits: 'cunning', Armour: '5', Attacks: '2 claws (1d4) or a hex (1d3)', Met: '1' },
        abilities: [{ name: 'Reed walk', note: 'Steps from one reed bed to another, once a day.' }],
      },
      { descriptor: ['Size', 'Wits'], groups: [[['Armour', 'hp'], ['Attacks']], [['Met']]], hide: [] },
    );
    render(<BookDetailPopUp detail={{ name: 'Reed hag', shown, source: 'From your setting: Fen Rules, p. 31' }} onClose={() => undefined} />);
    const block = screen.getByRole('dialog', { name: 'Reed hag' });
    expect(within(block).getByText('Medium fey, cunning')).toBeTruthy();
    expect([...block.querySelectorAll('.stat-block__line')].map((l) => l.textContent)).toEqual(['Armour 5 Hit points 5d8 (22)', 'Attacks 2 claws (1d4) or a hex (1d3)', 'Met 1']);
    expect(block.querySelectorAll('.stat-block__rule')).toHaveLength(1);
    expect([...block.querySelectorAll('.stat-block__ability')].map((p) => p.textContent)).toEqual(['Reed walk: Steps from one reed bed to another, once a day.']);
    expect([...block.querySelectorAll('[data-die]')].map((d) => d.getAttribute('data-die'))).toEqual(['8', '4']);
    expect(within(block).getByText('From your setting: Fen Rules, p. 31')).toBeTruthy();
  });

  it('a miss queues nothing; undoing the hit takes its card away', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm, true);
    await startSession(user);
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    await user.click(await nextStep());
    await user.click((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Miss, Wandering things' }));
    await screen.findByText(/Wandering things: a miss/);
    expect(world.tables.waiting_encounters).toHaveLength(0);

    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Creeping, turn 3' });
    await user.click((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    // The hit's toast stands over its pop-up; its Undo is tapped while it stands (any tap elsewhere closes it, page 92
    // part 2, ⚑ 9), and the encounter it queued is no longer in "Waiting for you". The pointer rests on the Undo, which
    // holds the toast while its card reaches the "!", the only urgent item, however busy the machine is.
    const undo = await toastUndo(/^Wandering things: a hit/);
    await user.hover(undo);
    await screen.findByRole('button', { name: 'Urgent, 1 waiting' });
    await user.click(undo);
    const hit = screen.queryByRole('dialog', { name: 'Wandering things, Hit' });
    if (hit) await user.click(within(hit).getByRole('button', { name: 'Close' }));
    // Once the undo lands, the "!" goes quiet. Waited for, so a busy machine's slow undo can't take the card away
    // between the "!"'s tap and its pop-up opening (#1487).
    await screen.findByRole('button', { name: 'Urgent, nothing waiting' });
    expect(await notWaiting(user, 'An encounter: Wandering things')).toBe(true);
    expect(waitingCards()).toHaveLength(0);
  });

  it('a player never receives a waiting encounter', async () => {
    const { gm, sam, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm, true);
    await hitAndRoll(user);
    await screen.findByRole('region', { name: /^Encounter waiting, / });
    cleanup();
    world.signInAs(sam);
    expect((await world.db.from('waiting_encounters').select('*').eq('campaign_id', campaign)).data).toEqual([]);
    await openScene(sam, false, /^Creeping/);
    expect(waitingCards()).toHaveLength(0);
    expect(screen.queryByText('Encounter waiting')).toBeNull();
    // Stat blocks are the GM's (December 5c): a player's screen never shows a stat line or a stat block.
    expect(document.querySelector('.stat-line, .stat-block')).toBeNull();
    expect(screen.queryByText(/Bite \(1d6\)/)).toBeNull();
    expect((await world.db.from('library_entries').select('*').eq('kind', 'statBlock')).data ?? []).toEqual([]);
  });
});

// The card on its own (fl-2): Start the accent only when the console has none; Which watch? as chips.
describe('the Encounter waiting card (fl-2)', () => {
  const hit = (id: string): EncounterCard['hit'] => ({
    id, campaignId: 'c', expeditionId: 'e', checkKey: `mode:${id}`, name: 'Night prowlers', source: 'mode', outcome: 'hit', atSeconds: 0, modifiers: [], note: null, tableId: null, roll: null, rowText: 'Bog lurkers', revealed: false, secret: true, version: 1,
  });
  const card = (id: string, watch: string | null = null): EncounterCard => ({
    encounter: { id, campaignId: 'c', expeditionId: 'e', checkResultId: id, watch, state: 'waiting', createdAt: '2026-11-03T20:00:00Z', version: 1 },
    hit: hit(id),
  });
  const cards = (list: EncounterCard[], extra: Partial<Parameters<typeof EncounterWaitingSource>[0]> = {}) =>
    render(<EncounterWaitingSource cards={list} tables={new Map()} statBlock={() => null} onDone={() => undefined} {...extra} />);

  /** A run on every card: what it said, with its buttons quiet unless given. */
  const run = (results: EncounterPanelLoop['results'], on: Partial<EncounterPanelLoop> = {}) => ({
    loopFor: (): EncounterPanelLoop => ({ results, onStart: () => undefined, onAgain: () => undefined, onResolve: () => undefined, ended: 0, ...on }),
  });

  // Purpose (F-059's tiers, 92-12; supersedes fl-2 on this panel): with no run to start, Done is alone at the foot and
  // the accent on every panel, whatever the page's accent.
  it('makes Done the accent on every panel with no run to start, whether or not the page asks', () => {
    cards([card('a'), card('b')], { accent: true });
    expect(screen.getAllByRole('button', { name: 'Done' }).map((b) => b.className)).toEqual(['button-primary', 'button-primary']);
    cleanup();
    cards([card('a')]);
    expect(screen.getByRole('button', { name: 'Done' }).className).toBe('button-primary');
  });

  /** A table of one row, "15–16", that names a bog lurker (invented), so the card has its picked line and Change. */
  const harbour = readTable('t-harbour', 'Encounters in the harbour', { die: 'd20', rows: [{ min: 15, max: 16, result: 'Bog lurkers', count: '2', statBlockId: 'lurker' }] })!;
  const picked = (id: string): EncounterCard => ({ ...card(id), hit: { ...hit(id), tableId: 't-harbour', roll: '15–16', rowText: 'Encounters in the harbour: Bog lurkers' } });
  const tableCards = (list: EncounterCard[], extra: Partial<Parameters<typeof EncounterWaitingSource>[0]> = {}) =>
    render(
      <EncounterWaitingSource
        cards={list}
        tables={new Map([[harbour.id, harbour]])}
        statBlock={(id) => (id === 'lurker' ? { name: 'Bog lurker', description: null } : null)}
        onDone={() => undefined}
        onChange={() => undefined}
        {...extra}
      />,
    );
  /** Whether `a` stands before `b` in the page. */
  const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  // Purpose (F-059, 92-12; 97-G13): the reveal is an eye beside the encounter's name, closed until revealed, and there is
  // no Reveal button; a tap on the closed eye opens "Reveal to players"; while a reveal stands the eye is open and a
  // tap on it takes the reveal back.
  it('puts the reveal in an eye beside the name, closed until revealed, with no Reveal button', async () => {
    const user = userEvent.setup();
    const takeBack = vi.fn();
    tableCards([picked('a')], { onShow: () => Promise.resolve(true), onTakeBack: takeBack });
    const head = document.querySelector('.encounter-panel__head')!;
    const eye = within(head as HTMLElement).getByRole('switch', { name: 'An encounter shown to the players' });
    expect(within(head as HTMLElement).getByRole('heading', { name: 'Bog lurkers' })).toBeTruthy();
    expect(eye.getAttribute('aria-checked')).toBe('false');
    expect(eye.getAttribute('data-eye')).toBe('shut');
    expect(screen.queryByRole('button', { name: /^Reveal/ })).toBeNull();
    await user.click(eye);
    expect(await screen.findByRole('dialog', { name: 'An encounter: Reveal to players' })).toBeTruthy();
    cleanup();
    tableCards([picked('a')], { onShow: () => Promise.resolve(true), onTakeBack: takeBack, shownFor: () => 'Grey shapes' });
    const open = screen.getByRole('switch', { name: 'An encounter shown to the players' });
    expect(open.getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('button', { name: /Revealed/ })).toBeNull();
    await user.click(open);
    expect(takeBack).toHaveBeenCalledTimes(1);
  });

  // Purpose (97-G81; #1679, a kept part): after a run the table line with "Change ›" (a quiet link) stands below the
  // answers, just above one row of Reroll (secondary) and Resolve encounter (the accent).
  it('after a run puts the table line and the quiet Change below the answers, above Reroll and Resolve encounter', () => {
    tableCards([picked('a')], run([{ step: 'Surprise', words: 'Lurkers surprised' }]));
    const line = screen.getByText('Encounters in the harbour, 15–16.');
    const change = screen.getByRole('button', { name: 'Change, Encounters in the harbour' });
    expect(change.className).toContain('button-quiet');
    expect(change.textContent).toBe('Change ›');
    expect(before(document.querySelector('.encounter-panel__results')!, line)).toBe(true);
    expect(before(line, screen.getByRole('button', { name: 'Reroll' }))).toBe(true);
    expect(rowOf()).toEqual(['Reroll', 'Resolve encounter']);
    expect(screen.getByRole('button', { name: 'Reroll' }).className).toContain('button-secondary');
    expect(screen.getByRole('button', { name: 'Resolve encounter' }).className).toContain('button-primary');
  });

  // Purpose (97-G13; #2452): before a run the table line and Change stand above one row of Done (secondary) and Start
  // encounter (the accent, its horn beside the word), the main button at the right.
  it('before a run puts Done and Start encounter on one row under the table line, Start encounter the accent at the right', () => {
    tableCards([picked('a')], run(null));
    const start = screen.getByRole('button', { name: 'Start encounter' });
    expect(rowOf()).toEqual(['Done', 'Start encounter']);
    expect(start.className).toContain('button-primary');
    expect(screen.getByRole('button', { name: 'Done' }).className).toContain('button-secondary');
    expect(before(screen.getByText('Encounters in the harbour, 15–16.'), start)).toBe(true);
  });

  /** A panel's results as "<step>: <result>", and its foot's buttons, in order. */
  const resultsOf = () => [...document.querySelectorAll('.encounter-panel__results dt')].map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);
  const rowOf = () => [...document.querySelectorAll('.encounter-panel__foot button')].map((b) => b.textContent);

  // Purpose (es-2; 97-G81): once an answer stands, a hit's panel lists the results, one a line beside each step's plain
  // name, and its foot reads Reroll, Resolve encounter; each does its own thing, and Done is gone.
  it('lists the results and puts Reroll before Resolve encounter on a hit’s panel', async () => {
    const user = userEvent.setup();
    const again = vi.fn();
    const resolve = vi.fn();
    const results = [
      { step: 'Surprise', words: 'Party surprised' },
      { step: 'Distance', words: '30 yards' },
    ];
    cards([card('a')], { accent: true, onShow: () => Promise.resolve(true), ...run(results, { onAgain: again, onResolve: resolve }) });
    expect(resultsOf()).toEqual(['Surprise: Party surprised', 'Distance: 30 yards']);
    expect(rowOf()).toEqual(['Reroll', 'Resolve encounter']);
    expect(screen.queryByRole('button', { name: /Message/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reroll' }));
    expect(again).toHaveBeenCalledTimes(1);
    expect(resolve).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Resolve encounter' }));
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  // Purpose (SB7): the open book is in the head only where the setting has encounter rules, and a tap opens them.
  it('has the open book only with a rule to open', async () => {
    const rules = vi.fn();
    cards([card('a')], { onRules: rules });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Encounter rules' }));
    expect(rules).toHaveBeenCalledTimes(1);
    cleanup();
    cards([card('a')], { onRules: null });
    expect(screen.queryByRole('button', { name: 'Encounter rules' })).toBeNull();
  });

  // Purpose (97-H3): the row's words up to the first comma name the panel, the whole row stands under it, and the row's
  // count is on its own creature's box, not said twice.
  it('names the panel by the row’s first words and puts the count on the creature’s box', () => {
    tableCards([{ ...picked('a'), hit: { ...picked('a').hit, rowText: 'Encounters in the harbour: Two bog lurkers, hungry and slow' } }]);
    expect(screen.getByRole('heading', { name: 'Two bog lurkers' })).toBeTruthy();
    expect(screen.getByText('Two bog lurkers, hungry and slow')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bog lurker ×2: read it' })).toBeTruthy();
    expect(screen.queryByText(/How many/)).toBeNull();
  });

  // Purpose (es-2; 78-5 C and D): on a panel made at a place the foot reads Reroll, Resolve encounter; a skipped step is
  // not listed (the reader leaves it out) and a 45-letter name stays whole in its result; with no answer standing there is
  // no Reroll, and Start encounter (the accent) and Done (secondary) share one row.
  it('reads Reroll, Resolve encounter on a panel made at a place, with a partial run and a long name', () => {
    const long = 'Bartholomew Reedwater-Finch of the Lower Fens';
    const met: MetCard = { encounter: { ...card('m').encounter, checkResultId: null }, hit: null, placeName: '2. The Sunken Mill' };
    const results = [
      { step: 'Initiative', words: `${long} first` },
      { step: 'Reaction', words: 'Friendly, helpful' },
    ];
    cards([], { accent: true, met: [met], ...run(results) });
    expect(resultsOf()).toEqual([`Initiative: ${long} first`, 'Reaction: Friendly, helpful']);
    expect(rowOf()).toEqual(['Reroll', 'Resolve encounter']);
    expect(screen.queryByRole('button', { name: /Message|Reveal/ })).toBeNull();
    cleanup();
    cards([], { accent: true, met: [met], ...run(null) });
    expect(rowOf()).toEqual(['Done', 'Start encounter']);
    expect(screen.getByRole('button', { name: 'Start encounter' }).className).toContain('button-primary');
    expect(screen.getByRole('button', { name: 'Done' }).className).toContain('button-secondary');
  });

  // Purpose (sf-4): with no row picked yet the panel is named by its check and says so in plain words; given the check's
  // own words for its hit, those stand in their place; nothing on the panel is a link.
  it('says "No row picked yet." in plain words, or the check’s own words', () => {
    const unrolled: EncounterCard = { ...card('a'), hit: { ...hit('a'), rowText: null } };
    cards([unrolled]);
    expect(screen.getByRole('heading', { name: 'Night prowlers' })).toBeTruthy();
    expect(screen.getByText('No row picked yet.').className).toBe('encounter-panel__words');
    expect(screen.queryByRole('button', { name: /No row picked yet/ })).toBeNull();
    cleanup();
    cards([unrolled], { noteFor: () => 'Something stirs in the reeds.' });
    expect(screen.getByText('Something stirs in the reeds.').className).toBe('encounter-panel__words');
    expect(screen.queryByText('No row picked yet.')).toBeNull();
    cleanup();
    cards([card('b')]);
    expect(screen.getByRole('heading', { name: 'Bog lurkers' })).toBeTruthy();
  });

  // Purpose: Which watch? offers each watch as a chip ("1st · Reed, Moss") and answers with the watch's full words.
  it('asks Which watch? with chips that read "1st: Reed, Moss"', async () => {
    const onWatch = vi.fn();
    cards([card('a')], { watchChoices: () => ['1st watch: Reed, Moss', '2nd watch: Fern'], onWatch });
    // S8b (T2): "Who is awake", a stacked button, opens the watches' chips.
    await userEvent.click(screen.getByRole('button', { name: 'Who is awake' }));
    const which = within(screen.getByRole('group', { name: 'Which watch?' }));
    expect(which.getAllByRole('button').map((b) => [b.textContent, b.className])).toEqual([
      ['1st: Reed, Moss', 'chip'],
      ['2nd: Fern', 'chip'],
    ]);
    await userEvent.click(which.getByRole('button', { name: '2nd: Fern' }));
    expect(onWatch).toHaveBeenCalledWith(expect.objectContaining({ encounter: expect.objectContaining({ id: 'a' }) }), '2nd watch: Fern');
    expect(watchChipWords('12th watch')).toBe('12th');
  });

  // Purpose (bug: the details read "2nd watch · Moss watch"): the card says who was awake in its own words.
  it('says who was awake without a doubled "watch"', () => {
    cards([card('a', '2nd watch · Moss')]);
    expect(screen.getByText('Awake: 2nd watch: Moss')).toBeTruthy();
  });
});
