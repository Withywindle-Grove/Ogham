// @vitest-environment jsdom
// The GM's Player Actions (DT2 of docs/specs/dungeon-turn.md; #948; frames 82-1 and 82-11 of december/82, approved
// 2026-12-10; stories 20 to 29). Invented campaign, people, places and actions (hard rule 2), on the stand-in database.
// What it checks, in plain words:
//   * the tile reads "Player Actions" with "2 of 3 ready ›", and no line naming who is still choosing (#1133 B, G7);
//   * its sheet lists each character of the group: the action and the place, the chance as the GM rolls it ("1 on d6"
//     with its die glyph) or "no roll", and "Choosing…" with "Set for <name>" for one still choosing;
//   * the sheet opens by itself once per turn when the last player taps Ready, never on a first read;
//   * Set for runs turnAction.set for that character, with Undo;
//   * Next turn sits at the sheet's right and is tappable with lines missing; it closes the turn's lines, and the log's
//     one Next turn line names each character's action.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames, loadTurnLineNames, turnLineIds } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { advanceTime } from '../modules/expedition/play.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { GM_TURN_WORDS, GmPlayerActions } from './GmPlayerActions.tsx';
import { turnActorOf } from './PlayerTurnActions.tsx';
import { turnPartyOf } from './PlayerTurnActions.tsx';
import { registry } from './services.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const action = (id: string, name: string, chance: PlayerAction['chance'] = null): PlayerAction => ({ id, name, group: 'Other', text: '', blocks: null, source: null, chance });
const SETTING = [action('search', 'Search', { die: 'd6', on: [1] }), action('hark', 'Hark at a door', { die: 'd8', on: [1, 2] })];

let world: FakeWorld;
let campaign: string;
let gmId: string;
let samId: string;
let wenna: string;
let tamsin: string;
let orrin: string;
let pell: string;
const db = () => world.db as unknown as Db;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  samId = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Gull Tower', gmId);
  wenna = world.addCharacter(campaign, 'Wenna', { ownerId: samId });
  tamsin = world.addCharacter(campaign, 'Tamsin', { ownerId: samId });
  orrin = world.addCharacter(campaign, 'Orrin', { ownerId: samId });
  pell = world.addCharacter(campaign, 'Pell', { ownerId: samId });
  world.addMember(campaign, samId, 'player', wenna);
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.group_places.push({ id: 'visit-1', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'gate-hall', shown: true, moved_on: false, undone: false, created_at: '2026-12-11T12:00:00Z' });
  world.tables.party_group_members.push({ id: 'member-pell', actor_id: pell, campaign_id: campaign, group_number: 2, version: 1 });
  world.signInAs(gmId);
});
afterEach(cleanup);

const PLACES: Record<string, string> = { 'gate-hall': '1. Gate hall' };
const party = () =>
  [
    { id: wenna, name: 'Wenna', ownerUserId: samId },
    { id: tamsin, name: 'Tamsin', ownerUserId: samId },
    { id: orrin, name: 'Orrin', ownerUserId: samId },
    { id: pell, name: 'Pell', ownerUserId: samId },
  ].map((m) => turnActorOf(m, new Map([[pell, 2]]), campaign));

/** A live line, as the database keeps it once a player taps Ready. */
function lineOf(actor: string, actionId: string, actionName: string) {
  world.tables.turn_actions.push({ id: `line-${actor}`, campaign_id: campaign, actor_id: actor, group_number: 1, clock_seconds: 0, place_id: 'gate-hall', action_id: actionId, action_name: actionName, words: null, closed: null, undone: false, version: 1, created_by: samId, created_at: '2026-12-11T12:00:00Z' });
}
const live = () => world.tables.turn_actions.filter((t) => t.closed === null && !t.undone);

function draw(onNextTurn = vi.fn(), turnAt = 0) {
  const props = { db: db(), user: gm(), campaignId: campaign, storeUser: null, group: 1, step: 'turn 14', party: party(), setting: SETTING, placeActivities: [], placeName: (id: string) => PLACES[id] ?? null, onNextTurn };
  const at = (n: number) => (
    <CampaignLog db={db()} user={gm()} campaignId={campaign}>
      <ToastHost>
        <GmPlayerActions {...props} turnAt={n} />
      </ToastHost>
    </CampaignLog>
  );
  const view = render(at(turnAt));
  return { ...view, again: (n: number) => view.rerender(at(n)), onNextTurn };
}

describe('the tile (82-1)', () => {
  // Purpose: the GM sees at a glance how many of the group are ready, on a button with no line under it (stories 20,
  // 21; #1133 B, G7: the "is choosing." line is gone, the sheet names who).
  it('reads "2 of 3 ready ›" and names no one under it', async () => {
    lineOf(wenna, 'search', 'Search');
    lineOf(tamsin, 'hark', 'Hark at a door');
    draw();
    expect(screen.getByText(GM_TURN_WORDS.tile)).toBeTruthy();
    expect(await screen.findByRole('button', { name: '2 of 3 ready' })).toBeTruthy();
    expect(screen.queryByText('Orrin is choosing.')).toBeNull();
  });
});

describe('the sheet (82-11)', () => {
  // Purpose: each row shows the action and place with the chance and its die glyph, or "no roll", and one still choosing
  // reads "Choosing…" with "Set for <name>" (stories 22, 24, 25, 26).
  it('lists each character with its chance and die, no roll, or Choosing… and Set for', async () => {
    lineOf(wenna, 'search', 'Search');
    lineOf(tamsin, 'talk', 'Talk and plan');
    draw();
    await userEvent.click(await screen.findByRole('button', { name: '2 of 3 ready' }));
    const sheet = await screen.findByRole('dialog', { name: /2 of 3 ready/ });
    expect(within(sheet).getByText('Player Actions, turn 14')).toBeTruthy();
    const rows = within(sheet).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual(['WennaSearch, 1. Gate hall1 on d6', 'TamsinTalk and plan, 1. Gate hallno roll', `OrrinChoosing…${GM_TURN_WORDS.setFor('Orrin')}`]);
    expect(rows[0]!.querySelector('.die-glyph--d6')).not.toBeNull();
    expect(within(rows[2]!).getByRole('button', { name: 'Set for Orrin' })).toBeTruthy();
  });

  // Purpose: Next turn sits at the sheet's right as its one accent and works with lines missing (stories 27, 29).
  it('Next turn is the accent and is tappable with a line missing', async () => {
    lineOf(wenna, 'search', 'Search');
    const { onNextTurn } = draw();
    await userEvent.click(await screen.findByRole('button', { name: '1 of 3 ready' }));
    const next = within(await screen.findByRole('dialog', { name: /1 of 3 ready/ })).getByRole('button', { name: 'Next turn' });
    expect(next.className).toContain('button-primary');
    expect(next.getAttribute('aria-disabled')).toBeNull();
    await userEvent.click(next);
    expect(onNextTurn).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  // Purpose: the GM sets a line for a player who is away or slow, through turnAction.set for that character (story 26);
  // the row shows it, so no toast (table 92-T), and the log's Undo takes it back.
  it("Set for runs turnAction.set for that character, with no toast; the log's Undo takes it back", async () => {
    lineOf(wenna, 'search', 'Search');
    lineOf(tamsin, 'search', 'Search');
    draw();
    await userEvent.click(await screen.findByRole('button', { name: '2 of 3 ready' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Set for Orrin' }));
    const pick = await screen.findByRole('dialog', { name: 'Orrin, turn 14: Set for Orrin' });
    await userEvent.click(within(pick).getByRole('button', { name: 'Hark at a door' }));
    await userEvent.click(within(pick).getByRole('button', { name: 'Set' }));
    await waitFor(() => expect(live().find((l) => l.actor_id === orrin)).toMatchObject({ action_id: 'hark', action_name: 'Hark at a door', group_number: 1, created_by: gmId }));
    expect(screen.queryByText('Set for Orrin: Hark at a door')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    const line = world.tables.events.find((e) => e.type === 'turnAction.set')!;
    expect((await runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId })).ok).toBe(true);
    await waitFor(() => expect(live().find((l) => l.actor_id === orrin)).toBeUndefined());
  });
});

describe('opening by itself (story 23)', () => {
  // Purpose: the sheet opens for the GM when the last player taps Ready, once per turn; a first read with everyone ready
  // already, or a line cleared and set again, opens nothing.
  it('opens on the last Ready, once per turn', async () => {
    lineOf(wenna, 'search', 'Search');
    lineOf(tamsin, 'search', 'Search');
    const view = draw();
    await screen.findByRole('button', { name: '2 of 3 ready' });
    expect(screen.queryByRole('dialog')).toBeNull();
    // The last line arrives; the GM's device reads again (here, coming back to the screen).
    lineOf(orrin, 'hark', 'Hark at a door');
    await act(async () => window.dispatchEvent(new Event('focus')));
    const sheet = await screen.findByRole('dialog', { name: /Everyone is ready/ });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    // Orrin changes his mind: cleared, then set again, in the same turn. No second pop-up.
    world.tables.turn_actions.find((t) => t.id === `line-${orrin}`)!.closed = 'cleared';
    await act(async () => window.dispatchEvent(new Event('focus')));
    await screen.findByRole('button', { name: '2 of 3 ready' });
    world.tables.turn_actions.push({ ...world.tables.turn_actions.find((t) => t.id === `line-${orrin}`)!, id: 'line-orrin-again', closed: null });
    await act(async () => window.dispatchEvent(new Event('focus')));
    await screen.findByRole('button', { name: 'Everyone is ready' });
    expect(screen.queryByRole('dialog')).toBeNull();
    // A new turn: its last Ready opens the sheet again.
    for (const t of world.tables.turn_actions) t.closed ??= 'turn';
    view.again(600);
    await act(async () => window.dispatchEvent(new Event('focus')));
    await screen.findByRole('button', { name: '0 of 3 ready' });
    for (const who of [wenna, tamsin, orrin]) world.tables.turn_actions.push({ id: `next-${who}`, campaign_id: campaign, actor_id: who, group_number: 1, clock_seconds: 600, place_id: 'gate-hall', action_id: 'search', action_name: 'Search', words: null, closed: null, undone: false, version: 1, created_by: samId, created_at: '2026-12-11T12:10:00Z' });
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(await screen.findByRole('dialog', { name: /Everyone is ready/ })).toBeTruthy();
  });
});

describe('opening by itself: a first read (story 23)', () => {
  // Purpose: a GM who opens the page with everyone ready already gets no pop-up; the sheet opens only when the last
  // Ready arrives while she watches (review of #973, nit 4).
  it('opens nothing on a first read with everyone ready', async () => {
    lineOf(wenna, 'search', 'Search');
    lineOf(tamsin, 'search', 'Search');
    lineOf(orrin, 'hark', 'Hark at a door');
    draw();
    await screen.findByRole('button', { name: 'Everyone is ready' });
    // Read again (coming back to the screen): still nothing new, so still no pop-up.
    await act(async () => window.dispatchEvent(new Event('focus')));
    await screen.findByRole('button', { name: 'Everyone is ready' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('a hireling in the marching order (review of #973, Important 1)', () => {
  // Purpose: a hireling never chooses an action (the database keeps a line for a character only), so the GM's count
  // leaves it out, no "Set for" is offered for it, and the sheet opens by itself once the last character is ready.
  it('counts only the characters, and the last Ready opens the sheet', async () => {
    const order = [
      { id: wenna, name: 'Wenna', kind: 'pc', ownerUserId: samId },
      { id: 'brannoc', name: 'Brannoc the porter', kind: 'hireling', ownerUserId: samId },
      { id: tamsin, name: 'Tamsin', kind: 'pc', ownerUserId: samId },
    ];
    const { party: withHireling } = turnPartyOf(order, new Map(), samId, campaign);
    lineOf(wenna, 'search', 'Search');
    render(
      <CampaignLog db={db()} user={gm()} campaignId={campaign}>
        <ToastHost>
          <GmPlayerActions db={db()} user={gm()} campaignId={campaign} storeUser={null} group={1} step="turn 14" turnAt={0} party={withHireling} setting={SETTING} placeActivities={[]} placeName={(id: string) => PLACES[id] ?? null} onNextTurn={vi.fn()} />
        </ToastHost>
      </CampaignLog>,
    );
    await screen.findByRole('button', { name: '1 of 2 ready' });
    expect(screen.queryByText(/Brannoc/)).toBeNull();
    lineOf(tamsin, 'hark', 'Hark at a door');
    await act(async () => window.dispatchEvent(new Event('focus')));
    const sheet = await screen.findByRole('dialog', { name: /Everyone is ready/ });
    expect(within(sheet).queryByRole('button', { name: /Set for/ })).toBeNull();
  });
});

describe('Next turn logs the turn (story 28)', () => {
  // Purpose: Next turn closes the turn's lines, and its one log line names each character's action and place.
  it("closes the lines and writes one log line naming each character's action", async () => {
    lineOf(wenna, 'search', 'Search');
    lineOf(tamsin, 'hark', 'Hark at a door');
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const moved = await runCommand(registry, db(), gm(), advanceTime, { campaignId: campaign, clock: { id: String(clock.id), campaignId: campaign, seconds: 0, version: Number(clock.version) }, seconds: 600 });
    expect(moved.ok).toBe(true);
    expect(live()).toEqual([]);
    const page = await loadLog(db(), campaign, { verbose: true });
    const entries = groupEntries(page!.events).filter((e) => e.main.type === 'time.advance');
    expect(entries).toHaveLength(1);
    const names = { ...(await loadLogNames(db(), campaign, gmId)), placeNames: new Map([['gate-hall', '1. Gate hall']]), turnLines: await loadTurnLineNames(db(), turnLineIds(page!.events)) };
    expect(describeEntry(entries[0]!, names, registry)).toBe('You moved the clock on 10 minutes. This turn: Wenna (Search, 1. Gate hall); Tamsin (Hark at a door, 1. Gate hall).');
  });
});
