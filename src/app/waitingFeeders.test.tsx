// @vitest-environment jsdom
// The feeders of "Waiting for you" (S8b of docs/plans/dec-9-the-whole-scene.md; st-1, wy-1; page 16, T2, T6b, T8b),
// against the stand-in database: the GM's time strip under the Scene's provider with the panel hosted, as on the GM's
// place page. Invented mode, check, light and characters. In plain words:
//   * a line of the reminder card that comes due is an item of the panel ("Due" inside it), and no card stands
//     outside it;
//   * a light that burns out with the move is an item with Got it: no toast says it, and the log keeps its line;
//   * the rest due is an item "Rest is due" whose Answer carries the scroll and quill (ic-4) and opens the rest panel
//     as a sheet; no rest panel stands in the page;
//   * an encounter check's hit is one item, the encounter's one card (sf-4), its Done the page's one accent;
//   * the open item's first answer is the one accent (a check's Hit);
//   * a check with a table and no chance is a roll on its table: one Roll, the table opened in its pop-up, a tapped
//     row its answer that closes the pop-up, a toast with the row's range that never says "a hit", Undo of both, and the
//     X that records nothing (B9; sf-5, page 44 EN2);
//   * where no panel shows (a town), the strip draws today's card and rest panel, as before.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { notWaiting, openWaiting, waitingTitles } from '../testing/openWaiting.ts';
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

const TURN = 600;

/** A creeping mode whose check comes due every turn and whose party rests a turn in every three; Wren's rushlight lit with one turn left. */
async function table({ rollOnTable = false, checkName = 'Encounters in the harbour' }: { rollOnTable?: boolean; checkName?: string } = {}) {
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
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
          // B9 (p2p-19): with `rollOnTable`, a check with a table and no chance, a roll on the table.
          checks: [
            rollOnTable
              ? { id: 'wander', name: checkName, every: { value: 1, unit: 'turn' }, note: 'Roll d20 for an encounter each turn on the water.', onHit: { tableId: 'harbour-encounters' } }
              : { id: 'wander', name: 'Wandering things', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { note: 'Something stirs in the reeds.' } },
          ],
          movement: {},
          rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary', note: 'Sit a turn in every three, or grow weary.' },
        },
      ],
    },
  });
  entry('condition', 'weary', 'Weary', { stacks: true, notes: 'Slow and sore.' });
  entry('table', 'harbour-encounters', 'Encounters in the harbour', { die: 'd20', rows: [{ min: 1, max: 10, result: 'Nothing stirs' }, { min: 11, max: 20, result: 'Gulls, mobbing the boat' }] });
  entry('lightType', 'rushlight', 'Rushlight', { duration: 6, unit: 'turn', consumed: true });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.inventory_lines.push({ id: 'line-rushlight', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Rushlight', category: 'light', qty: 1, approval: 'approved', container_line_id: null, item_data: { lightTypeId: 'rushlight' }, source_entry_id: null, version: 1 });
  world.tables.character_lights.push({
    id: 'light-wren', actor_id: wren, campaign_id: campaign, line_id: 'line-rushlight', type_id: 'rushlight', name: 'Rushlight', lit_at: 0, burn_seconds: TURN,
    full_seconds: 6 * TURN, warn_seconds: 0, left_seconds: null, consumed: true, fuel_item: null, keep_lit: false, out_at: null, version: 1,
  });
  world.signInAs(gm);
  const session = await world.db.rpc('start_session', { campaign });
  if (session.error) throw new Error(session.error.message);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  return { gm, sam, campaign, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
}

/** The panel, hosted as the GM's place page hosts it. */
function Page() {
  const hosting = useWaitingPanel()?.hosting;
  return <section aria-label="The page">{hosting && <WaitingPanel />}</section>;
}

/** The GM's strip, with the panel (as on the place page) or without it (a town). */
function scene(t: Awaited<ReturnType<typeof table>>, withPanel = true) {
  render(
    <ToastHost>
      <SceneWaitingProvider>
        <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
        {withPanel && <Page />}
      </SceneWaitingProvider>
    </ToastHost>,
  );
}

/** The GM's log beside the strip, as the top row's Log opens it (it tells the screens behind when an Undo changed something). */
function GmLog({ t }: { t: Awaited<ReturnType<typeof table>> }) {
  const changed = useLogChanged();
  return (
    <section aria-label="The log">
      <LogView db={world.db} user={t.user} campaignId={t.campaign} onChanged={changed} />
    </section>
  );
}

/** The GM's strip and panel with the GM's log open beside them, inside the campaign's log provider. */
function sceneWithLog(t: Awaited<ReturnType<typeof table>>) {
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
}

const panel = () => within(screen.getByRole('region', { name: 'Waiting for you' }));
async function nextTurn(user: ReturnType<typeof userEvent.setup>, to: number) {
  await user.click(await screen.findByRole('button', { name: 'Next turn' }));
  await screen.findByRole('heading', { name: new RegExp(`turn ${to}$`) });
}

describe('the feeders of Waiting for you (S8b)', () => {
  // Purpose: a check that comes due is an item of the panel, its card inside it, and no card stands outside it; its
  // Hit is plain: where the place page shows, no waiting item takes the accent (notices-for-the-gm, "Move on").
  it('puts a due check in the panel, with its Hit plain, and no card outside it', async () => {
    const t = await table();
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    // The burnt-out light's item comes first (urgent, notices-for-the-gm); the check is the row after it.
    await openWaiting(user, 'Wandering things');
    const due = within(await panel().findByRole('region', { name: 'Due' }));
    expect(due.getByRole('button', { name: 'Hit, Wandering things' }).className).not.toContain('button-primary');
    expect(document.querySelectorAll('.button-primary')).toHaveLength(0);
    for (const card of document.querySelectorAll('section[aria-label="Due"]')) expect(card.closest('.waiting-card')).toBeTruthy();
  });

  // Purpose (notices-for-the-gm, "The light's item"; 92-5): a light that burns out with the move is an urgent item,
  // "Rushlight: Wren’s burnt out", with one answer, Got it (the tick), which clears it as the reminder card's Done
  // does; no toast names the light, and the log keeps its one line.
  it('makes a burnt-out light an item with Got it, and shows no toast', async () => {
    const t = await table();
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await waitFor(() => expect(waitingTitles()).toContain('Rushlight: Wren’s burnt out'));
    expect(document.querySelector('.toast')).toBeNull();
    await openWaiting(user, 'Rushlight: Wren’s burnt out');
    const item = document.querySelector<HTMLElement>('.waiting-open')!;
    expect(item.dataset.kind).toBe('light');
    const card = within(screen.getByRole('region', { name: 'Rushlight: Wren’s burnt out' }));
    const gotIt = card.getByRole('button', { name: 'Got it, Rushlight: Wren’s burnt out' });
    expect(gotIt.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['check-mark'].d);
    await user.click(gotIt);
    await waitFor(() => expect(waitingTitles().some((title) => /burnt out/.test(title))).toBe(false));
    // One log line: the burnout is one logged change (its rows, the light and the rushlight spent, share one request).
    expect(new Set(world.tables.events.filter((e) => e.type === 'light.burnOut' && e.level === 'simple').map((e) => e.request_id))).toHaveProperty('size', 1);
  });

  // Purpose (notices-for-the-gm, "The light's item"; rules tried in order: a light's time left decides its words): a
  // light that starts to run low two turns before it goes out is the item "… goes out next turn"; after the next step
  // the same item reads "… goes out this turn"; a light with more left is no item yet.
  it('names a light that goes out next turn, then this turn', async () => {
    const t = await table();
    const light = world.tables.character_lights.find((l) => l.id === 'light-wren')!;
    light.burn_seconds = 4 * TURN;
    light.warn_seconds = 3 * TURN;
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    // Three turns left after the step: it warns (its pack's warning), but is not urgent yet.
    expect(await notWaiting(user, /^Rushlight: Wren’s goes out/)).toBe(true);
    await nextTurn(user, 3);
    await openWaiting(user, 'Rushlight: Wren’s goes out next turn');
    await nextTurn(user, 4);
    await openWaiting(user, 'Rushlight: Wren’s goes out this turn');
    expect(waitingTitles().filter((title) => title.startsWith('Rushlight:'))).toEqual(['Rushlight: Wren’s goes out this turn']);
  });

  // Purpose (review Important 1, ⚑ 1: from time left, as the player's): a light whose pack warns only one turn ahead,
  // or not at all, is still the item "… goes out next turn" at two turns left, and "… this turn" at one; Got it sets
  // the item aside until its next stage.
  it.each([
    ['a one-turn warning', TURN],
    ['no warning', null],
  ])('names a light that goes out next turn from its time left, under %s', async (_name, warn) => {
    const t = await table();
    const light = world.tables.character_lights.find((l) => l.id === 'light-wren')!;
    light.burn_seconds = 4 * TURN;
    light.warn_seconds = warn;
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    expect(await notWaiting(user, /^Rushlight: Wren’s goes out/)).toBe(true);
    await nextTurn(user, 3);
    await openWaiting(user, 'Rushlight: Wren’s goes out next turn');
    await user.click(within(screen.getByRole('region', { name: 'Rushlight: Wren’s goes out next turn' })).getByRole('button', { name: 'Got it, Rushlight: Wren’s goes out next turn' }));
    await waitFor(() => expect(waitingTitles().some((title) => title.startsWith('Rushlight:'))).toBe(false));
    await nextTurn(user, 4);
    await openWaiting(user, 'Rushlight: Wren’s goes out this turn');
  });

  // Purpose (T2, ic-4; SB11, #1684): the rest due is an item "Rest is due" whose Answer carries the scroll and quill and
  // opens the answer for the party as a sheet; none stands in the page.
  it('offers the rest as "Rest is due" with Answer (the scroll and quill), opening the answer as a sheet', async () => {
    const t = await table();
    scene(t);
    const user = userEvent.setup();
    for (const to of [2, 3, 4]) await nextTurn(user, to);
    // Wait: the rest's item reaches the panel a read after turn 4's heading, so on a busy machine the walk ran first.
    await within(await screen.findByRole('region', { name: 'Waiting for you' })).findAllByRole('button', { name: 'Answer, Rest is due' }, { timeout: 5000 });
    await openWaiting(user, 'Rest is due');
    const answer = await panel().findByRole('button', { name: 'Answer, Rest is due' });
    expect(answer.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['scroll-quill'].d);
    expect(screen.queryByRole('region', { name: 'Rest due' })).toBeNull();
    await user.click(answer);
    const rest = within(within(await screen.findByRole('dialog', { name: 'Rest is due' })).getByRole('region', { name: 'Rest due' }));
    await user.click(rest.getByRole('button', { name: 'Push on' }));
    expect(await rest.findByText('The party pushes on when you tap Next turn.')).toBeTruthy();
    expect(screen.getAllByRole('region', { name: 'Rest due' })).toHaveLength(1);
  });

  // Purpose (#1505, Francis's game feedback, 20 Dec): once the GM has answered in the sheet, the rest is no longer an
  // item waiting for the GM, though the sheet stays open until closed; Next turn still applies it.
  it('takes "Rest is due" out of what waits once it is answered, and Next turn still applies it', async () => {
    const t = await table();
    scene(t);
    const user = userEvent.setup();
    for (const to of [2, 3, 4]) await nextTurn(user, to);
    await within(await screen.findByRole('region', { name: 'Waiting for you' })).findAllByRole('button', { name: 'Answer, Rest is due' }, { timeout: 5000 });
    await openWaiting(user, 'Rest is due');
    await user.click(await panel().findByRole('button', { name: 'Answer, Rest is due' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rest is due' });
    await user.click(within(dialog).getByRole('button', { name: 'Rest' }));
    // The sheet stays open with the answer in it, so the GM can still change it.
    expect(await within(dialog).findByRole('button', { name: 'Rest', pressed: true })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: /^Close/ }));
    expect(await notWaiting(user, 'Rest is due')).toBe(true);
    await nextTurn(user, 5);
    // Next turn applied the answer: Wren's rest row says she rested.
    await waitFor(() => expect(world.tables.character_rests.some((r) => r.rested_at !== null)).toBe(true));
  });

  // Purpose (sf-4, F5 a): an encounter check's hit is one item, the encounter's one card, named by its check while no row
  // is picked (#1679), with the check's note for its words and its Done the card's own accent (F-059's tiers, 92-12: no run to start); the hit's own card is not a
  // second item. Done closes it.
  it('puts a hit in the panel as the encounter’s one card, its Done the card’s accent', async () => {
    const t = await table();
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await openWaiting(user, 'Wandering things');
    await user.click(within(await panel().findByRole('region', { name: 'Due' })).getByRole('button', { name: 'Hit, Wandering things' }));
    await openWaiting(user, 'Wandering things');
    const hit = within(await panel().findByRole('region', { name: /^Encounter waiting, Wandering things/ }));
    expect(hit.getByRole('heading', { name: 'Wandering things' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Wandering things: hit' })).toBeNull();
    expect(hit.getByText('Something stirs in the reeds.')).toBeTruthy();
    // With no run to start, Done is the card's own accent (F-059's tiers, 92-12), and the only one.
    expect(hit.getByRole('button', { name: 'Done' }).className).toContain('button-primary');
    expect([...document.querySelectorAll('.button-primary')].map((b) => b.textContent)).toEqual(['Done']);
    await user.click(hit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /^Encounter waiting, / })).toBeNull());
  });

  // Purpose (B9; p2p-19; sf-5, page 44 EN2): a check with a table and no chance is a roll on the table: its card has the
  // pack's sentence and one Roll, plain (notices-for-the-gm), with no Hit, no Miss, no ±1 and no Modifier. Roll opens the table in a
  // pop-up titled with the table's name ("Roll d20, then tap the row."); a tap on the rolled row records the check's
  // result and the row through today's two commands and closes the pop-up, and the toast names the row's range and
  // never says "a hit": "11–20: Gulls, …", the range, a colon and the row's words, no "Rolled:" (finding 7's form,
  // ruled 2026-11-26). Its Undo takes both back and the check waits again.
  it('a roll on its table: Roll opens the table in a pop-up; a tapped row is the answer', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    const due = within(await panel().findByRole('region', { name: 'Due' }));
    // The pack's sentence, its die drawn as the die (DiceWords).
    await waitFor(() => expect(document.querySelector('.waiting-card .scene-card__note')?.textContent).toContain('for an encounter each turn on the water.'));
    const enter = due.getByRole('button', { name: 'Roll, Encounters in the harbour' });
    expect(enter.className).not.toContain('button-primary');
    for (const name of [/^Hit/, /^Miss/, /face/, /Modifier/]) expect(due.queryByRole('button', { name })).toBeNull();
    expect(due.queryByText('Roll the table')).toBeNull();
    await user.click(enter);
    const pop = within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' }));
    expect(pop.getByText('Roll d20, then tap the row.')).toBeTruthy();
    await user.click(pop.getByRole('radio', { name: /Gulls, mobbing the boat/ }));
    await waitFor(() => expect(world.tables.events.some((e) => e.type === 'check.setRoll')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Encounters in the harbour' })).toBeNull());
    expect(world.tables.events.filter((e) => e.type === 'check.record')).toHaveLength(1);
    const toast = await screen.findByText(/^11–20: Gulls, mobbing the boat/);
    expect(toast.textContent).not.toMatch(/hit/i);
    // One encounter, one card (sf-4): the row's words, and the picked line with the table and the row's range.
    const result = within(await panel().findByRole('region', { name: /^Encounter waiting, Encounters in the harbour/ }));
    expect(result.getByText('Gulls, mobbing the boat')).toBeTruthy();
    expect(result.getByText('Encounters in the harbour, 11–20.')).toBeTruthy();
    expect(screen.queryByText(/: hit$/)).toBeNull();
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'event.undo').length).toBeGreaterThanOrEqual(2));
    expect(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeTruthy();
  });

  // Purpose (sf-4; page 44, EN1 A; #126's review, finding 3): a due check that rolls its table is one encounter's card:
  // the crossed swords, the table's name as its title and heading (not the check's name, no "Due now"), Roll and
  // Dismiss.
  it("a due roll on its table is titled by the table's name, under the crossed swords", async () => {
    const t = await table({ rollOnTable: true, checkName: 'Wandering things' });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    const due = within(await panel().findByRole('region', { name: 'Due' }));
    const open = document.querySelector('.waiting-open') as HTMLElement;
    expect(open.dataset.kind).toBe('encounter');
    expect(open.dataset.title).toBe('Encounters in the harbour');
    expect(open.querySelector('.waiting-open__mark svg.icon--filled path')?.getAttribute('d')).toBe(ICON_SET['crossed-swords'].d);
    expect(due.getByRole('heading', { name: 'Encounters in the harbour' })).toBeTruthy();
    expect(due.queryByText('Due now')).toBeNull();
    expect(due.queryByText('Wandering things')).toBeNull();
    expect(due.getByRole('button', { name: 'Roll, Wandering things' })).toBeTruthy();
    expect(due.getByRole('button', { name: 'Dismiss, Wandering things' })).toBeTruthy();
  });

  // Purpose (sf-5, page 44 EN2; of-19): the pop-up's X closes it with nothing recorded, and the check still waits on its
  // card with Roll.
  it('a roll on its table: the X records nothing and the check waits', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' }));
    const pop = await screen.findByRole('dialog', { name: 'Encounters in the harbour' });
    await user.click(within(pop).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Encounters in the harbour' })).toBeNull());
    expect(world.tables.events.some((e) => e.type === 'check.record' || e.type === 'check.setRoll')).toBe(false);
    expect(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeTruthy();
  });

  // Purpose (#111's review, finding 2): a tapped row closes the pop-up on the tap, before its commands are saved, and
  // it stays closed when check.record saves nothing.
  it('a roll on its table: the pop-up closes on the tap, before the commands finish, and when nothing is saved', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => { setHeader(name: string, value: string): unknown; then: PromiseLike<unknown>['then'] };
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    let fail = false;
    const held = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'record_check') return real(name, args);
      const call = real(name, args);
      const answer = fail ? Promise.resolve({ data: null, error: { message: 'The check could not be saved.' } }) : gate.then(() => call);
      const wrapped = {
        setHeader(header: string, value: string) {
          call.setHeader(header, value);
          return wrapped;
        },
        then: (onDone?: (value: unknown) => unknown, onFail?: (reason: unknown) => unknown) => answer.then(onDone, onFail),
      };
      return wrapped;
    }) as never);
    await user.click(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' }));
    let pop = within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' }));
    await user.click(pop.getByRole('radio', { name: /Gulls, mobbing the boat/ }));
    expect(screen.queryByRole('dialog', { name: 'Encounters in the harbour' })).toBeNull();
    expect(world.tables.events.some((e) => e.type === 'check.record' || e.type === 'check.setRoll')).toBe(false);
    release();
    await waitFor(() => expect(world.tables.events.some((e) => e.type === 'check.setRoll')).toBe(true));
    expect(await screen.findByText(/^11–20: Gulls, mobbing the boat/)).toBeTruthy();
    // Undone, the check waits again; this time check.record saves nothing, and the pop-up still closes on the tap.
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'event.undo').length).toBeGreaterThanOrEqual(2));
    fail = true;
    await user.click(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' }));
    pop = within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' }));
    await user.click(pop.getByRole('radio', { name: /Gulls, mobbing the boat/ }));
    expect(screen.queryByRole('dialog', { name: 'Encounters in the harbour' })).toBeNull();
    // The toast names the row that wasn't saved (the pop-up has closed, so the GM can't see it any more).
    expect(await screen.findByText("11–20: Gulls, mobbing the boat wasn't saved. The check could not be saved.")).toBeTruthy();
    expect(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeTruthy();
    held.mockRestore();
  });

  // Purpose (#1086's review, finding 1): a check's table opened in its pop-up closes when its line leaves the card
  // unanswered (here the move is undone), so the next time that check comes due its card opens on Roll again, not
  // straight onto the table (the line's key is the same each period).
  it('a roll on its table left unanswered: its next card opens on Roll again', async () => {
    const t = await table({ rollOnTable: true });
    sceneWithLog(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' }));
    expect(await screen.findByText('Roll d20, then tap the row.')).toBeTruthy();
    // The move is undone with the table open, from the Log on the GM's other device (Next turn has no toast: pts-14).
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'time.advance')).ok).toBe(true);
    await screen.findByRole('heading', { name: /turn 1$/ });
    await waitFor(() => expect(screen.queryByText('Roll d20, then tap the row.')).toBeNull());
    await nextTurn(user, 2);
    expect(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeTruthy();
    expect(screen.queryByText('Roll d20, then tap the row.')).toBeNull();
  });

  // Purpose (sf-4; page 44, EN1 A and F; EN6, 65-9 B): a due roll on its table has "Roll", plain (notices-for-the-gm), and "Dismiss"
  // beside it; "Dismiss" takes the card away at once, records no result (a dismissal is never a hit or a miss) but
  // runs check.dismiss under the check's shown name, and the toast's Undo reverses that dismissal and brings the line back.
  it('a due check: Dismiss takes it away, logs check.dismiss, and Undo reverses it and brings it back', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    const due = within(await panel().findByRole('region', { name: 'Due' }));
    expect(due.getByRole('button', { name: 'Roll, Encounters in the harbour' }).className).not.toContain('button-primary');
    const dismiss = due.getByRole('button', { name: 'Dismiss, Encounters in the harbour' });
    expect(dismiss.className).toContain('button-secondary');
    expect(dismiss.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.cancel.d);
    await user.click(dismiss);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeNull());
    expect(world.tables.events.some((e) => e.type === 'check.record' || e.type === 'check.setRoll')).toBe(false);
    await waitFor(() => expect(world.tables.check_dismissals).toHaveLength(1));
    expect(world.tables.check_dismissals[0]).toMatchObject({ name: 'Encounters in the harbour', undone: false });
    expect(world.tables.events.filter((e) => e.type === 'check.dismiss')).toHaveLength(1);
    const toast = (await screen.findByText('Encounter check dismissed.')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeTruthy();
    expect(world.tables.check_dismissals[0]!.undone).toBe(true);
    const made = world.tables.events.find((e) => e.type === 'check.dismiss')!;
    expect(world.tables.events.some((e) => e.reverts_event_id === made.id)).toBe(true);
    // One line back, not two (the toast's Undo and the reload after it are one return).
    expect(panel().getAllByRole('button', { name: 'Roll, Encounters in the harbour' })).toHaveLength(1);
  });

  // Purpose (EN6, 65-9 C): the GM's log has the dismissal's line, by the check's shown name and marked "Only you"
  // (the closed eye and its words); Undo from that line is the same Undo, and on this device it puts the line back.
  it("a dismissal's log line: marked Only you, and its Undo returns the card line on this device", async () => {
    const t = await table({ rollOnTable: true });
    sceneWithLog(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Dismiss, Encounters in the harbour' }));
    const log = within(screen.getByRole('region', { name: 'The log' }));
    const line = await log.findByText('You dismissed an encounter check (Encounters in the harbour).');
    const entry = line.closest('li') as HTMLElement;
    const mark = within(entry).getByText('Only you');
    // The closed eye before the words (the GM's line part's eye), never colour alone.
    expect(mark.closest('.gm-mark')!.querySelector('path')!.getAttribute('d')).toBe('M2.5 8c2.6 4.4 5.8 6.4 9.5 6.4s6.9-2 9.5-6.4');
    await user.click(line);
    await user.click(within(entry).getByRole('button', { name: 'Undo: You dismissed an encounter check (Encounters in the harbour).' }));
    expect(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeTruthy();
    expect(world.tables.check_dismissals[0]!.undone).toBe(true);
    expect(await within(entry).findByText(/, undone/)).toBeTruthy();
  });

  // Purpose (SB-2): on another device (one that did not dismiss it), Undo from the log reads undone and no card line
  // is rebuilt, since the card lives on the device that dismissed it.
  it('on another device the log reads undone and no card line is rebuilt', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Dismiss, Encounters in the harbour' }));
    await waitFor(() => expect(world.tables.check_dismissals).toHaveLength(1));
    cleanup();
    sceneWithLog(t);
    const log = within(screen.getByRole('region', { name: 'The log' }));
    const line = await log.findByText('You dismissed an encounter check (Encounters in the harbour).');
    const entry = line.closest('li') as HTMLElement;
    await user.click(line);
    await user.click(within(entry).getByRole('button', { name: /^Undo: You dismissed/ }));
    expect(await within(entry).findByText(/, undone/)).toBeTruthy();
    expect(world.tables.check_dismissals[0]!.undone).toBe(true);
    expect(screen.queryByRole('button', { name: 'Roll, Encounters in the harbour' })).toBeNull();
  });

  // Purpose (EN6; hidden means hidden): a player's log shows no dismissal.
  it("a player's log shows no dismissal", async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Dismiss, Encounters in the harbour' }));
    await waitFor(() => expect(world.tables.check_dismissals).toHaveLength(1));
    cleanup();
    const sam = t.sam;
    world.signInAs(sam);
    render(<LogView db={world.db} user={{ id: sam, roles: { [t.campaign]: 'player' } } as CurrentUser} campaignId={t.campaign} />);
    // The player's log has loaded (the GM's public lines read), and none is the dismissal.
    await screen.findAllByRole('listitem');
    expect(screen.queryByText(/dismissed an encounter check/)).toBeNull();
    expect(screen.queryByText('Only you')).toBeNull();
  });

  // Purpose (sf-4, sf-5; page 44, EN1 B, EN2 B; #111's finding 1 and review): on the one card, "Change" opens the
  // table's pop-up with the row picked before ticked and holding the focus; a tap on another row changes the result
  // through check.setRoll alone (no second check.record), the toast names the new row's range, and its Undo puts the
  // first row back. The X changes nothing.
  it('Change opens the table with the row ticked; another row changes the result, with Undo', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' })).getByRole('radio', { name: /Gulls, mobbing the boat/ }));
    const card = within(await panel().findByRole('region', { name: /^Encounter waiting, .*Gulls, mobbing the boat$/ }));
    expect(card.getByRole('heading', { name: 'Gulls' })).toBeTruthy();
    expect(card.queryByRole('button', { name: 'Start' })).toBeNull();
    // The X: nothing changes.
    await user.click(card.getByRole('button', { name: 'Change, Encounters in the harbour' }));
    let pop = within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' }));
    const ticked = pop.getByRole('radio', { name: /Gulls, mobbing the boat/ });
    expect(ticked.getAttribute('aria-checked')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(ticked));
    await user.click(pop.getByRole('button', { name: 'Close' }));
    expect(world.tables.events.filter((e) => e.type === 'check.setRoll')).toHaveLength(1);
    // Another row: check.setRoll alone.
    await user.click(card.getByRole('button', { name: 'Change, Encounters in the harbour' }));
    pop = within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' }));
    await user.click(pop.getByRole('radio', { name: /Nothing stirs/ }));
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'check.setRoll')).toHaveLength(2));
    expect(world.tables.events.filter((e) => e.type === 'check.record')).toHaveLength(1);
    expect(world.tables.check_results.find((r) => !r.undone)).toMatchObject({ roll: '1–10', row_text: 'Encounters in the harbour: Nothing stirs' });
    const toast = (await screen.findByText('1–10: Nothing stirs')).closest('.toast') as HTMLElement;
    expect(await panel().findByText('Encounters in the harbour, 1–10.')).toBeTruthy();
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(await panel().findByText('Encounters in the harbour, 11–20.')).toBeTruthy();
  });

  // Purpose (sf-4, ⚑ 2 ruled: "Done" closes the card): Done takes the one card away, logged, and its Undo brings it
  // back.
  it('Done closes the one card, and Undo brings it back', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' })).getByRole('radio', { name: /Gulls, mobbing the boat/ }));
    const card = within(await panel().findByRole('region', { name: /^Encounter waiting, / }));
    await user.click(card.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /^Encounter waiting, / })).toBeNull());
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
    const toast = (await screen.findByText('Encounter closed.')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(await panel().findByRole('region', { name: /^Encounter waiting, / })).toBeTruthy();
  });

  /** A rolled hit whose words the GM has shown the players: the card and its standing reveal. */
  async function revealedHit(user: ReturnType<typeof userEvent.setup>) {
    await nextTurn(user, 2);
    await user.click(await panel().findByRole('button', { name: 'Roll, Encounters in the harbour' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Encounters in the harbour' })).getByRole('radio', { name: /Gulls, mobbing the boat/ }));
    const card = within(await panel().findByRole('region', { name: /^Encounter waiting, / }));
    // The reveal is the eye beside the title (F-059).
    await user.click(card.getByRole('switch', { name: 'An encounter shown to the players' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'An encounter: Reveal to players' })).getByRole('button', { name: 'Show players' }));
    await waitFor(() => expect(card.getByRole('switch', { name: 'An encounter shown to the players' }).getAttribute('aria-checked')).toBe('true'));
    expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(1);
    return card;
  }

  // Purpose (Scene sitting, 27 Nov, "GM's Done ends it"): Done on a card whose words are revealed takes the reveal back
  // too, by the take-back command the open eye's tap uses, so no reveal is left standing that the GM can no longer reach;
  // Done's Undo brings back both the card and the reveal, with the same words.
  it('Done on a revealed card takes the reveal back too, and Undo brings back both', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    const card = await revealedHit(user);
    await user.click(card.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /^Encounter waiting, / })).toBeNull());
    await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(0));
    expect(world.tables.events.filter((e) => e.type === 'check.takeBackWords' && e.audience === 'gm')).toHaveLength(1);
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
    const toast = (await screen.findByText('Encounter closed. Taken back from the players.')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    const back = within(await panel().findByRole('region', { name: /^Encounter waiting, / }));
    await waitFor(() => expect(back.getByRole('switch', { name: 'An encounter shown to the players' }).getAttribute('aria-checked')).toBe('true'));
    expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toMatchObject([{ words: 'Gulls, mobbing the boat' }]);
  });

  // Purpose (Scene sitting, 27 Nov, "End expedition ends it"): ending the expedition takes back every reveal still
  // standing, each by the take-back command, so nothing carries into the next expedition; End's Undo shows them again.
  it('End expedition takes back every standing reveal, and Undo shows them again', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await revealedHit(user);
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
    await screen.findByRole('region', { name: 'Expedition ended' });
    await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(0));
    expect(world.tables.events.filter((e) => e.type === 'check.takeBackWords' && e.audience === 'gm')).toHaveLength(1);
    const toast = (await screen.findByText(/^Expedition ended\./)).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toMatchObject([{ words: 'Gulls, mobbing the boat' }]));
    expect(world.tables.expeditions.at(-1)).toMatchObject({ ended_at: null });
  });

  /** Taps End expedition in the band's menu. */
  const endExpedition = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
  };
  /** Holds each call of the stand-in database that `which` picks until `land`; `began`: one is on its way. */
  function hold(which: (name: string) => boolean) {
    const real = world.db.rpc.bind(world.db);
    let land = () => undefined as void;
    const held = new Promise<void>((done) => (land = done));
    const calls: string[] = [];
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
      const call = real(name as never, args);
      if (!which(name)) return call;
      calls.push(name);
      const send = call.then.bind(call);
      call.then = ((onDone: never, onFail: never) => held.then(() => send(onDone, onFail))) as never;
      return call;
    }) as never);
    return { land, calls };
  }

  // Purpose (#2191): the taps are held from End expedition until the last of the shown words is taken back. A tap that saved
  // between them made the take-back do nothing, and the words stayed with the players after the end.
  it('End expedition takes the words back whatever is tapped while it reads them', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await revealedHit(user);
    const from = world.db.from.bind(world.db);
    let read = () => undefined as void;
    const reading = new Promise<void>((done) => (read = done));
    let asked = false;
    vi.spyOn(world.db, 'from').mockImplementation(((name: string) => {
      const query = from(name as never) as unknown as { then: (...args: unknown[]) => unknown };
      if (name !== 'check_reveals' || world.tables.expeditions.at(-1)!.ended_at === null) return query;
      asked = true;
      const send = query.then.bind(query);
      query.then = (...args) => reading.then(() => send(...args));
      return query;
    }) as never);
    const tap = hold((name) => name === 'advance_clock');
    await endExpedition(user);
    await waitFor(() => expect(asked).toBe(true));
    await user.click(screen.getByRole('button', { name: 'Advance time' }));
    read();
    await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(0));
    tap.land();
    await screen.findByRole('region', { name: 'Expedition ended' });
  });

  // Purpose (#2191, its review): the other order. The Undo of a take-back, tapped while End expedition is on its way, says so
  // and shows nothing: words shown after the end's read of them would stay with the players.
  it('an Undo that would show words again does nothing while End expedition is on its way', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    const card = await revealedHit(user);
    await user.click(card.getByRole('switch', { name: 'An encounter shown to the players' }));
    const toast = (await screen.findByText('Taken back from the players.')).closest('.toast') as HTMLElement;
    const undo = within(toast).getByRole('button', { name: 'Undo' });
    const end = hold((name) => name === 'end_expedition');
    // Clicks alone: a whole tap elsewhere closes the toast.
    fireEvent.click(screen.getByRole('button', { name: 'Time options' }));
    fireEvent.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
    await waitFor(() => expect(end.calls).toHaveLength(1));
    fireEvent.click(undo);
    expect(await screen.findByText('Still saving…')).toBeTruthy();
    end.land();
    await waitFor(() => expect(world.tables.expeditions.at(-1)!.ended_at).not.toBeNull());
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(0);
  });

  // Purpose (#2191): End's own Undo shows the words again, so the next End expedition waits for it and says so; tapped again
  // once they are back, it takes them back.
  it('End expedition waits for its own Undo, which shows the words again', async () => {
    const t = await table({ rollOnTable: true });
    scene(t);
    const user = userEvent.setup();
    await revealedHit(user);
    await endExpedition(user);
    const toast = (await screen.findByText(/^Expedition ended\./)).closest('.toast') as HTMLElement;
    const words = hold((name) => name === 'show_check_words');
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(words.calls).toHaveLength(1));
    expect(world.tables.expeditions.at(-1)).toMatchObject({ ended_at: null });
    await endExpedition(user);
    expect(await screen.findByText('Still saving…')).toBeTruthy();
    expect(world.tables.expeditions.at(-1)).toMatchObject({ ended_at: null });
    await user.keyboard('{Escape}');
    words.land();
    await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(1));
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    await endExpedition(user);
    await waitFor(() => expect(world.tables.expeditions.at(-1)!.ended_at).not.toBeNull());
    await waitFor(() => expect(world.tables.check_reveals.filter((r) => !r.taken_back)).toHaveLength(0));
  });

  // Purpose: where no panel shows (a town keeps today's screen until 5t), the strip draws today's card, as before.
  it('draws today’s card in the strip where no panel shows', async () => {
    const t = await table();
    scene(t, false);
    const user = userEvent.setup();
    await nextTurn(user, 2);
    const due = within(await screen.findByRole('region', { name: 'Due' }));
    expect(due.getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    // Without the panel the burnt-out light stays a line on the card, as before.
    expect(due.getByText(/Rushlight burnt out/i)).toBeTruthy();
  });
});
