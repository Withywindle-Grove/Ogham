// @vitest-environment jsdom
// The GM's "An encounter" card with the encounter loop (EN4: docs/specs/encounter-loop.md, "EN4. The card", Seam 3;
// page 65, frames 65-1, 65-7 A and B, 65-8; SB-1), against the stand-in database: the GM's time strip with "Waiting for
// you" hosted, as on the place page, and the GM's and a player's log. An invented setting, creature and table. In plain
// words:
//   * a card whose row names a creature has Start encounter with the accent and Done plain; a row of weather has none;
//   * a full run by taps leaves the results one a line, each beside its step's plain name ("Distance: 65 feet"; es-2,
//     78-4), Again beside Done on the buttons' row and Done with the accent, no Message; the closing toast and the four
//     lines in the GM's log keep their one-line words, the reaction's marked "Only you";
//   * every step skipped leaves the card as before;
//   * Again is a complete do-over: every sheet from Surprise, the old list kept until the new run's first answer, then
//     the new run's alone; the earlier lines stay in the log;
//   * a player's log has the three lines with the name in brackets, and no reaction.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openWaiting, waitingTitles } from '../testing/openWaiting.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog, useLogChanged } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LogView } from './LogView.tsx';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider, useWaitingPanel } from './sceneWaiting.tsx';
import { WaitingPanel } from './WaitingForYou.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const LURKERS_ROW = 'Encounters in the harbour: Bog lurkers rise from the weed';
const MIST_ROW = 'Encounters in the harbour: A cold mist';

/** A creeping mode on the water (distances in feet, rolled 1d8 × 10), a reaction table, the bog lurker ("Lurkers"), and two cards waiting: the lurkers (newest) and a mist. */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceRoll: '1d8 * 10', procedure: [], checks: [], movement: {} }],
    },
  });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape under the duckweed.', shortName: 'Lurkers' });
  entry('table', 'harbour', 'Encounters in the harbour', {
    die: 'd20',
    rows: [
      { min: 1, max: 10, result: 'A cold mist' },
      { min: 11, max: 20, result: 'Bog lurkers rise from the weed', statBlockId: 'bog-lurker' },
    ],
  });
  entry('table', 'fen-reaction', 'Reaction', {
    die: '2d8',
    uses: ['encounters.reaction'],
    rows: [
      { min: 2, max: 7, result: 'Wary', meaning: 'Keeps its distance' },
      { min: 8, max: 16, result: 'Neutral', meaning: 'Waits to see what the party does' },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  const session = await world.db.rpc('start_session', { campaign });
  if (session.error) throw new Error(session.error.message);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = (started.data as { id: string }).id;
  const card = (id: string, roll: string, rowText: string, at: string) => {
    world.tables.check_results.push({
      id: `check-${id}`, campaign_id: campaign, expedition_id: expedition, check_key: `place:harbour:${id}`, name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
      table_id: 'harbour', roll, row_text: rowText, secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: at,
    });
    world.tables.waiting_encounters.push({ id: `waiting-${id}`, campaign_id: campaign, expedition_id: expedition, check_result_id: `check-${id}`, watch: null, state: 'waiting', started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: at });
  };
  card('mist', '1–10', MIST_ROW, '2026-12-05T10:00:00Z');
  card('lurkers', '11–20', LURKERS_ROW, '2026-12-05T10:01:00Z');
  return { gm, sam, campaign, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
}

function Page() {
  const hosting = useWaitingPanel()?.hosting;
  return <section aria-label="The page">{hosting && <WaitingPanel />}</section>;
}

function GmLog({ t }: { t: Awaited<ReturnType<typeof table>> }) {
  const changed = useLogChanged();
  return (
    <section aria-label="The log">
      <LogView db={world.db} user={t.user} campaignId={t.campaign} onChanged={changed} />
    </section>
  );
}

function scene(t: Awaited<ReturnType<typeof table>>) {
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.user} campaignId={t.campaign}>
        <SceneWaitingProvider>
          <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
          <Page />
          <GmLog t={t} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

const card = () => screen.getByRole('region', { name: 'Waiting for you' }).querySelector<HTMLElement>('.waiting-encounter')!;
const sheet = () => screen.getByRole('dialog');
const log = () => within(screen.getByRole('region', { name: 'The log' }));
/** The card's results as "<step>: <result>", one a line (78-4). */
const results = () => [...card().querySelectorAll('.waiting-encounter__results dt')].map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);
/** The card's buttons' row, in order. */
const buttonsRow = () => [...card().querySelectorAll('.waiting-encounter__answers > button')].map((b) => b.textContent);

async function openLurkers(tap: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('region', { name: 'Waiting for you' });
  await waitFor(() => expect(waitingTitles()).toContain('Bog lurkers rise from the weed'), { timeout: 3000 });
  await openWaiting(tap, 'Bog lurkers rise from the weed');
  return within(card());
}

/** A whole run by taps: the other side surprised, the distance two steps up from 45, the party first, Neutral. */
async function fullRun(tap: ReturnType<typeof userEvent.setup>) {
  await tap.click(within(sheet()).getByRole('button', { name: 'Lurkers' }));
  await screen.findByRole('dialog', { name: /2 of 4/ });
  expect((within(sheet()).getByRole('textbox') as HTMLInputElement).value).toBe('45');
  await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in feet' }));
  await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in feet' }));
  await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
  await screen.findByRole('dialog', { name: /3 of 4/ });
  await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
  await screen.findByRole('dialog', { name: /4 of 4/ });
  await tap.click(within(sheet()).getByRole('button', { name: /Neutral/ }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('The "An encounter" card with Start encounter', () => {
  // Purpose: a card whose row names a creature has Start encounter, the hunting horn, with the accent, and Done is
  // plain; a card whose row is weather has no Start encounter (65-1; enc-18).
  it('shows Start encounter with the accent and Done plain, and none on a row of weather', async () => {
    const t = await table();
    const tap = scene(t);
    const lurkers = await openLurkers(tap);
    const start = await lurkers.findByRole('button', { name: 'Start encounter' });
    expect(start.classList.contains('button-primary')).toBe(true);
    expect(start.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['hunting-horn'].d);
    expect(lurkers.getByRole('button', { name: 'Done' }).classList.contains('button-primary')).toBe(false);
    await openWaiting(tap, 'A cold mist');
    const mist = within(card());
    expect(mist.queryByRole('button', { name: 'Start encounter' })).toBeNull();
  });

  // Purpose: Start encounter writes nothing by itself; a full run by taps leaves the results one a line in the steps'
  // order, each beside its step's plain name, the distance's unit in full (es-2, 78-4); Again joins Done on the
  // buttons' row, after Reveal (the check's card, sitting B), with no mark, and Done has the accent; no Message. The
  // closing toast and the GM's log keep their one-line words (ES3: not changed), the reaction's marked "Only you".
  it('lists the results after a full run, with Again beside Done and Done the accent; the toast and the log unchanged', async () => {
    const t = await table();
    const tap = scene(t);
    const lurkers = await openLurkers(tap);
    const events = world.tables.events.length;
    await tap.click(await lurkers.findByRole('button', { name: 'Start encounter' }));
    expect(await screen.findByRole('dialog', { name: /1 of 4/ })).toBeTruthy();
    expect(world.tables.events.length).toBe(events);
    await fullRun(tap);
    // The closing toast: the last answer's line, its brackets left out, one line, with Undo (SB-3, as built).
    const toast = (await screen.findByText('The reaction was Neutral.')).closest('.toast') as HTMLElement;
    expect(within(toast).getByRole('button', { name: 'Undo' })).toBeTruthy();
    await waitFor(() => expect(results()).toEqual(['Surprise: Lurkers surprised', 'Distance: 65 feet', 'Initiative: Party first', 'Reaction: Neutral']));
    const after = within(card());
    expect(after.queryByText(/Lurkers surprised, 65/)).toBeNull();
    expect(after.queryByRole('button', { name: 'Start encounter' })).toBeNull();
    expect(after.queryByRole('button', { name: /Message/ })).toBeNull();
    expect(buttonsRow()).toEqual(['Reveal', 'Again', 'Done']);
    // Its spoken name carries the results it runs again (review fix 14), as before ES3.
    const again = after.getByRole('button', { name: 'Again: Lurkers surprised, 65 feet, Party first, Neutral' });
    expect(again.querySelector('svg')).toBeNull();
    expect(again.getAttribute('aria-haspopup')).toBe('dialog');
    expect(after.getByRole('button', { name: 'Done' }).classList.contains('button-primary')).toBe(true);
    // Done is a plain accent button, its tick beside the word, not the stacked button (78-4, sitting C fix 2).
    const done = after.getByRole('button', { name: 'Done' });
    expect(done.classList.contains('stacked-button')).toBe(false);
    expect(done.querySelector('svg')).not.toBeNull();
    await waitFor(() => expect(log().getByText(/The reaction was Neutral \(Lurkers\)\./)).toBeTruthy());
    expect(log().getByText(/The other side was surprised \(Lurkers\)\./)).toBeTruthy();
    expect(log().getByText(/They met at 65 feet\./)).toBeTruthy();
    expect(log().getByText(/The party won initiative\./)).toBeTruthy();
    const reaction = log().getByText(/The reaction was Neutral/).closest('.log__line')!;
    expect(reaction.textContent).toMatch(/Only you/);
    expect(log().getByText(/The party won initiative\./).closest('.log__line')!.textContent).not.toMatch(/Only you/);
  });

  // Purpose: every step closed by its ✕ logs nothing and leaves the card as before (65-7: no line, Start encounter
  // with the accent).
  it('leaves the card as before when every step is skipped', async () => {
    const t = await table();
    const tap = scene(t);
    const lurkers = await openLurkers(tap);
    await tap.click(await lurkers.findByRole('button', { name: 'Start encounter' }));
    for (const n of [1, 2, 3, 4]) {
      await screen.findByRole('dialog', { name: new RegExp(`${n} of 4`) });
      await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(world.tables.encounter_answers).toHaveLength(0);
    const start = within(card()).getByRole('button', { name: 'Start encounter' });
    expect(start.classList.contains('button-primary')).toBe(true);
    expect(within(card()).queryByRole('button', { name: /^Again/ })).toBeNull();
    expect(card().querySelector('.waiting-encounter__results')).toBeNull();
  });

  // Purpose: Again is a complete do-over (SB-1): every sheet shows again from Surprise, Distance at the average again;
  // the old list stays until the new run's first answer, then the new run's replaces it whole (the skipped steps left
  // out); the first run's lines stay in the log.
  it('runs Again from Surprise, keeping the old list until the new run’s first answer', async () => {
    const t = await table();
    const tap = scene(t);
    const lurkers = await openLurkers(tap);
    await tap.click(await lurkers.findByRole('button', { name: 'Start encounter' }));
    await screen.findByRole('dialog', { name: /1 of 4/ });
    await fullRun(tap);
    await tap.click(await within(card()).findByRole('button', { name: /^Again/ }));
    await screen.findByRole('dialog', { name: /1 of 4/ });
    expect(results()).toEqual(['Surprise: Lurkers surprised', 'Distance: 65 feet', 'Initiative: Party first', 'Reaction: Neutral']);
    await tap.click(within(sheet()).getByRole('button', { name: 'Both' }));
    await screen.findByRole('dialog', { name: /2 of 4/ });
    expect((within(sheet()).getByRole('textbox') as HTMLInputElement).value).toBe('45');
    await waitFor(() => expect(results()).toEqual(['Surprise: Both surprised']));
    for (const n of [2, 3, 4]) {
      await screen.findByRole('dialog', { name: new RegExp(`${n} of 4`) });
      await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(results()).toEqual(['Surprise: Both surprised']);
    expect(world.tables.encounter_answers.map((a) => [a.run, a.kind])).toEqual([
      [1, 'surprise'],
      [1, 'distance'],
      [1, 'initiative'],
      [1, 'reaction'],
      [2, 'surprise'],
    ]);
    await waitFor(() => expect(log().getByText(/Both sides were surprised\./)).toBeTruthy());
    expect(log().getByText(/The other side was surprised \(Lurkers\)\./)).toBeTruthy();
  });

  // Purpose: a player's log has the three open lines with the other side's name in brackets, and no reaction (65-8 B,
  // enc-21; hard rule 5 is the database's, this is what the screen shows of it).
  it('shows a player the three lines and no reaction', async () => {
    const t = await table();
    const tap = scene(t);
    const lurkers = await openLurkers(tap);
    await tap.click(await lurkers.findByRole('button', { name: 'Start encounter' }));
    await screen.findByRole('dialog', { name: /1 of 4/ });
    await fullRun(tap);
    await waitFor(() => expect(world.tables.encounter_answers).toHaveLength(4));
    cleanup();
    world.signInAs(t.sam);
    const sam: CurrentUser = { id: t.sam, roles: { [t.campaign]: 'player' } };
    render(
      <ToastHost>
        <LogView db={world.db} user={sam} campaignId={t.campaign} onChanged={() => undefined} />
      </ToastHost>,
    );
    expect(await screen.findByText(/The other side was surprised \(Lurkers\)\./)).toBeTruthy();
    expect(screen.getByText(/They met at 65 feet\./)).toBeTruthy();
    expect(screen.getByText(/The party won initiative\./)).toBeTruthy();
    expect(screen.queryByText(/reaction/i)).toBeNull();
    expect(screen.queryByText(/Only you/)).toBeNull();
  });
});
