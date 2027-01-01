// @vitest-environment jsdom
// M5 step 12, Requests (ruled 2026-10-31, Q3 and Q6; docs/05 "Requests"), clicked through like a person would against
// the stand-in database. Invented rules only.
//   No Something else… and no Describe (removed at the M5 gate, A5): players' Scene has neither. A line a player
//   sent before the removal still shows with Cancel, and the GM answers it from Waiting for you with Yes or No and a
//   note, never a cost in turns; the player reads the answer until "Got it".
//   Escape rolls: one per character; the player enters the roll with the pack's modifiers and depth; the GM sends the
//   outcome, and a failure opens the pack's table. The Scene itself has no "Leave the dungeon" (pts-21, #1669).
//   Resumed: after End session and Start session mid-dungeon the strip says where and when it resumed.
//   The GM's Yes and No on a secret activity are one button group of one class (la-4; #1121).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import { nextStep } from '../testing/nextStep.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { openWaiting } from '../testing/openWaiting.ts';
import { endAtSettlement, openEndCard } from '../testing/endExpedition.ts';
import { askEscapeRolls } from '../testing/askEscapeRolls.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeEventTag } from '../core/eventTags.ts';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { openDepart, startExpedition as departStart } from '../testing/depart.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Request } from '../modules/requests/requests.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { GmRequestCard } from './RequestCard.tsx';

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
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player', ash);
  const clock = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
  const requests = () => world.tables.requests;
  return { gm, sam, jo, campaign, wren, ash, clock, requests };
}

/** An invented creeping turn mode, and (when asked) the pack's dungeon-exit rule with a doom table. */
/** `exit`: the pack's dungeon-exit rule (true: the escape roll below), or none, or a rule of the test's own. */
function withSetting(campaign: string, gm: string, exit: boolean | Record<string, unknown> = true) {
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [] }],
    },
    ...(typeof exit === 'object'
      ? { dungeonExit: exit }
      : exit
      ? {
          dungeonExit: {
            roll: { save: 'nerve' },
            modifiers: [{ id: 'map', name: 'Has a map', value: 2 }],
            depth: { per: 1, value: -1 },
            onFail: { table: 'lost-below' },
            safePaths: 'Follow the chalk marks back.',
          },
        }
      : {}),
  });
  entry('table', 'lost-below', 'Lost below table', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Bog lurkers find you' }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

async function open(who: string, _gm: boolean, section: 'Scene' | 'Players' = 'Scene') {
  world.signInAs(who);
  forgetCampaignSetting();
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, new RegExp(`^${section}`));
  return user;
}

/** Switches device: the same table, another person. */
async function switchTo(who: string, gm: boolean, section: 'Scene' | 'Players' = 'Scene') {
  cleanup();
  return open(who, gm, section);
}

async function startExpedition(gm: string, campaign: string) {
  world.signInAs(gm);
  // The GM's Next turn and the turn count show only while a session runs (st-1, st-2).
  await world.db.rpc('start_session', { campaign });
  await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
}

const toastUndo = async (text: string) => within((await screen.findByText(text)).closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' });
const strip = () => within(screen.getByRole('region', { name: 'Time' }));
const menuItem = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name }));
};

/** A line Wren's player sent to the GM before Describe… was removed (A5): the record stays as it was. */
async function sentEarlier(t: ReturnType<typeof table>, text: string) {
  world.signInAs(t.sam);
  const tag = encodeEventTag({ type: 'request.send', level: 'simple', requestId: crypto.randomUUID() });
  await world.db.rpc('send_request', { campaign: t.campaign, actor: t.wren, kind: 'describe', body: text, cost_text: '', prompt: {} }).setHeader('x-grimoire-command', tag);
}

describe('no Something else… and no Describe (A5)', () => {
  // Purpose: the players' Scene has no Something else… and no Describe, during an expedition and between them.
  it("the players' Scene has no Something else… and no Describe what you want to do", async () => {
    const t = table();
    withSetting(t.campaign, t.gm);
    await open(t.sam, false);
    // The players' top is the GM's band (S15): before the first session its heading says so (T3a).
    await screen.findByRole('heading', { name: 'No session yet' });
    expect(screen.queryByRole('button', { name: 'Something else' })).toBeNull();
    cleanup();
    await startExpedition(t.gm, t.campaign);
    await open(t.sam, false);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    expect(screen.queryByRole('button', { name: 'Something else' })).toBeNull();
    expect(screen.queryByText('Describe what you want to do')).toBeNull();
  });

  // Purpose: a line sent before the removal still shows to its player with Cancel, and Cancel withdraws it.
  it('a line sent earlier still shows on Scene with Cancel, and Cancel withdraws it', async () => {
    const t = table();
    await sentEarlier(t, 'Pry the loose stone');
    const user = await open(t.sam, false);
    const sent = within(await screen.findByRole('article', { name: 'Sent to the GM' }));
    expect(sent.getByText('“Pry the loose stone”')).toBeTruthy();
    await user.click(sent.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Sent to the GM' })).toBeNull());
    expect(t.requests()[0]!.status).toBe('withdrawn');
  });

  // Purpose: during an expedition the GM answers such a line Yes with no cost in turns: the clock doesn't move.
  it('the GM answers Yes with no cost in turns, so the clock stays put; Undo puts the request back', async () => {
    const t = table();
    withSetting(t.campaign, t.gm);
    await startExpedition(t.gm, t.campaign);
    await sentEarlier(t, 'Pry the loose stone');
    const user = await open(t.gm, true, 'Players');
    const waiting = within(await screen.findByRole('region', { name: 'Waiting for you' }));
    expect(waiting.getByText('Wren asks')).toBeTruthy();
    expect(waiting.queryByText('Cost in turns')).toBeNull();
    const before = Number(t.clock().seconds);
    // la-4 (79-4 G2; #1121): No and Yes are one button group, Yes at the right (std-6; #2461).
    const group = waiting.getByRole('button', { name: 'Yes' }).closest('.button-group');
    expect([...(group?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual(['No', 'Yes']);
    await user.click(waiting.getByRole('button', { name: 'Yes' }));
    await user.click(await toastUndo('Yes to Wren'));
    expect(t.clock().seconds).toBe(before);
    await waitFor(() => expect(t.requests()[0]!.status).toBe('waiting'));
  });

  // Purpose (seam 2, #711; review of #784, finding 4): Undo on the answer to Wren puts Wren's request back and leaves
  // the answer to Ash, given after it, as it is.
  it('Undo on one answer leaves a later answer to another request', async () => {
    const t = table();
    await sentEarlier(t, 'Pry the loose stone');
    world.signInAs(t.jo);
    const tag = encodeEventTag({ type: 'request.send', level: 'simple', requestId: crypto.randomUUID() });
    await world.db.rpc('send_request', { campaign: t.campaign, actor: t.ash, kind: 'describe', body: 'Climb the chimney', cost_text: '', prompt: {} }).setHeader('x-grimoire-command', tag);
    const user = await open(t.gm, true, 'Players');
    const waiting = within(await screen.findByRole('region', { name: 'Waiting for you' }));
    await openWaiting(user, 'Wren asks: Pry the loose stone');
    await user.click(within(waiting.getByText('Wren asks').closest('.waiting-open') as HTMLElement).getByRole('button', { name: 'Yes' }));
    await screen.findByText('Yes to Wren');
    // Meanwhile the GM answers Ash's request (another row, the same kind of change), after Wren's.
    const ashs = t.requests().find((r) => r.actor_id === t.ash)!;
    const answer = encodeEventTag({ type: 'request.answer', level: 'simple', requestId: crypto.randomUUID() });
    await world.db.rpc('answer_request', { request: String(ashs.id), answer: { kind: 'yesNo', yes: true, turns: 0, note: '' }, seen_version: Number(ashs.version) }).setHeader('x-grimoire-command', answer);
    expect(ashs.status).toBe('answered');
    await user.click(await toastUndo('Yes to Wren'));
    await waitFor(() => expect(t.requests().find((r) => r.actor_id === t.wren)!.status).toBe('waiting'));
    expect(t.requests().find((r) => r.actor_id === t.ash)!.status).toBe('answered');
  });

  // Purpose: No is a quiet answer; the player reads "The GM says / No" with the note until Got it.
  it('No answers quietly: the player reads it with the note, and Got it hides it', async () => {
    const t = table();
    await sentEarlier(t, 'Climb the chimney');
    const gmUser = await open(t.gm, true, 'Players');
    const waiting = within(await screen.findByRole('region', { name: 'Waiting for you' }));
    await gmUser.type(waiting.getByLabelText('A note for them'), 'It is sealed');
    await gmUser.click(waiting.getByRole('button', { name: 'No' }));
    await screen.findByText('No to Wren');
    const user = await switchTo(t.sam, false);
    const answer = within(await screen.findByRole('article', { name: "The GM's answer" }));
    expect(answer.getByText('The GM says')).toBeTruthy();
    expect(answer.getByText('No')).toBeTruthy();
    expect(answer.getByText('It is sealed')).toBeTruthy();
    await user.click(answer.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('article', { name: "The GM's answer" })).toBeNull());
  });
});

describe('Leaving a dungeon', () => {
  // Purpose (pts-21, #1669): the GM's Scene has no "Leave the dungeon", though the pack has the leaving rule.
  it('has no Leave the dungeon button, with the rule on', async () => {
    const t = table();
    withSetting(t.campaign, t.gm);
    await startExpedition(t.gm, t.campaign);
    await open(t.gm, true);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    // At no place, Move on's tile is Set place (#2357).
    expect(await screen.findByRole('button', { name: 'Set place' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Leave the dungeon' })).toBeNull();
  });

  // Purpose: escape rolls asked for are one request per character, with nothing of the pack's secrets.
  it('escape rolls asked for are one request for each player character', async () => {
    const t = table();
    withSetting(t.campaign, t.gm);
    await startExpedition(t.gm, t.campaign);
    await askEscapeRolls(world, t.campaign);
    expect(t.requests().map((r) => [r.kind, r.requester_id]).sort()).toEqual([['escapeRoll', t.jo], ['escapeRoll', t.sam]].sort());
    // Hidden means hidden: the players' rows carry the roll, switches and depth, never the pack's doom table or safe paths.
    for (const r of t.requests()) {
      expect(Object.keys(r.prompt as Record<string, unknown>).sort()).toEqual(['depth', 'levelsDown', 'modifiers', 'roll']);
      expect(JSON.stringify(r.prompt)).not.toContain('lost-below');
    }
  });

  /** Asks for the rolls, Sam enters 14 with the map, and the GM sends Wren's Lost below. */
  async function escapeLostBelow() {
    const t = table();
    withSetting(t.campaign, t.gm);
    await startExpedition(t.gm, t.campaign);
    await askEscapeRolls(world, t.campaign, 1);

    const user = await open(t.sam, false);
    const roll = within(await screen.findByRole('article', { name: 'Leave the dungeon: your escape roll' }));
    // On the page it glows until the roll is in (#2452; std-28).
    const glows = () => screen.getByRole('article', { name: 'Leave the dungeon: your escape roll' }).classList.contains('raised-tile--glowing');
    expect(glows()).toBe(true);
    expect(roll.getByText('1 level below the first: −1')).toBeTruthy();
    await user.click(roll.getByRole('switch', { name: 'Has a map (+2)' }));
    await user.type(roll.getByLabelText('What did you roll?'), '14');
    // Enter roll, and Change roll once sent, draw their icon at the left of the word (#1133 C-17).
    const iconFirst = (button: HTMLElement) => expect(button.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    iconFirst(roll.getByRole('button', { name: 'Enter roll' }));
    await user.click(roll.getByRole('button', { name: 'Enter roll' }));
    expect(await screen.findByText(/Sent to the GM, rolled 14/)).toBeTruthy();
    expect(glows()).toBe(false);
    iconFirst(roll.getByRole('button', { name: 'Change roll' }));

    const gm2 = await switchTo(t.gm, true, 'Players');
    const waiting = within(await screen.findByRole('region', { name: 'Waiting for you' }));
    // S8a: one item is drawn whole, the others are rows: Wren's is opened first.
    await openWaiting(gm2, 'Wren, escape roll');
    expect(waiting.getByText('Rolled 14 +2 (Has a map) −1 (1 level below the first) = 15')).toBeTruthy();
    const mine = waiting.getByText('Wren, escape roll').closest('li') as HTMLElement;
    await gm2.click(within(mine).getByRole('button', { name: 'Lost below' }));
    await gm2.click(within(mine).getByRole('button', { name: 'Send' }));
    await screen.findByText('Sent Wren: lost below');
    return t;
  }

  // Purpose: the player enters a roll with the map and depth, the GM sees the sum and sends Lost below, and the
  // player sees "Lost below".
  it('the player enters the roll with modifiers and depth; the GM sees the total and sends Lost below; the player sees it', async () => {
    const t = await escapeLostBelow();
    await switchTo(t.sam, false);
    const answer = within(await screen.findByRole('article', { name: "The GM's answer" }));
    expect(answer.getByText('Lost below')).toBeTruthy();
  });

  // Purpose (review Important 2, ⚑ 2; 92-11): a roll the GM asks for stands behind the player's "!" on every tab, under
  // "The GM asks", and its Enter roll there sends it; once sent it leaves the "!".
  it('puts the escape roll the GM asks for behind the player’s "!" on the Pack tab, with Enter roll', async () => {
    const t = table();
    withSetting(t.campaign, t.gm);
    await startExpedition(t.gm, t.campaign);
    await askEscapeRolls(world, t.campaign);

    const user = await open(t.sam, false);
    await openTab(user, /^Pack/);
    await user.click(await screen.findByRole('button', { name: /^Urgent, \d+ waiting$/ }));
    const pop = within(await screen.findByRole('dialog', { name: 'Urgent' }));
    const asks = pop.getAllByRole('region', { name: 'The GM asks' }).find((s) => within(s).queryByText('Leave the dungeon: your escape roll'))!;
    await user.type(within(asks).getByLabelText('What did you roll?'), '12');
    await user.click(within(asks).getByRole('button', { name: 'Enter roll' }));
    await waitFor(() => expect(t.requests().find((r) => r.requester_id === t.sam)?.entry).toMatchObject({ roll: 12 }));
    await waitFor(() => expect(screen.queryByText('Leave the dungeon: your escape roll', { selector: '.player-urgent__title' })).toBeNull());
  });

  // Purpose: sending Lost below opens the pack's "Lost below: <table>" dialog for the GM. The dialog is held by the
  // Waiting list, since the card leaves it as soon as the answer is saved (a bug the first run of this test caught).
  it('Send on Lost below opens the pack table dialog for the GM (the list holds the dialog, since the card leaves on Send)', async () => {
    await escapeLostBelow();
    expect(await screen.findByRole('dialog', { name: 'Lost below: Lost below table' })).toBeTruthy();
  });

  // C5, C6, C7 (M5 gate, ruled 2026-11-01).
  // Purpose: while a request waits, the GM finds it in Notices on Scene (once "N waiting · Players ›", then Waiting for
  // you); a hireling's line says it leaves with its employer; the GM enters a roll for a player without a device.
  it('Notices lists the two requests (no "2 waiting, Players ›" line any more); the card names the hireling who shares the result; Enter for Ash enters the roll as the GM', async () => {
    const t = table();
    withSetting(t.campaign, t.gm);
    const tobb = world.addCharacter(t.campaign, 'Tobb', { ownerId: t.sam });
    world.tables.actors.find((a) => a.id === tobb)!.kind = 'hireling';
    await startExpedition(t.gm, t.campaign);
    await askEscapeRolls(world, t.campaign, 1);
    // A hireling is never asked (C6): one roll each for Wren and Ash.
    expect(t.requests()).toHaveLength(2);
    const user = await open(t.gm, true);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    // Purpose (st-1, superseding the "N waiting, Players ›" line; notices-for-the-gm, #1334): the band has no such
    // line; on Scene the Notices pop-up holds both requests, each drawn whole under its source line.
    expect(strip().queryByRole('button', { name: /waiting, Players ›/ })).toBeNull();
    const item = (title: string) => document.querySelector<HTMLElement>(`.waiting-pop__item[data-title="${title}"]`)!;
    await waitFor(() => openWaiting(user, 'Wren, escape roll'));
    expect(screen.getByRole('dialog', { name: 'Notices' })).toBeTruthy();
    const wrens = item('Wren, escape roll');
    expect(within(wrens).getByText('Tobb leaves with Wren and shares this result.')).toBeTruthy();
    await openWaiting(user, 'Ash, escape roll');
    const ashs = item('Ash, escape roll');
    expect(within(ashs).queryByText(/shares this result/)).toBeNull();
    await user.click(within(ashs).getByRole('button', { name: 'Enter for Ash' }));
    const form = within(within(ashs).getByRole('article', { name: "Leave the dungeon: Ash’s escape roll" }));
    await user.type(form.getByLabelText('What did Ash roll?'), '12');
    await user.click(form.getByRole('button', { name: 'Enter roll' }));
    // No "Entered Ash's roll" toast (table 92-T): the card shows the roll.
    await waitFor(() => expect(t.requests().find((r) => r.requester_id === t.jo)!.entry).toEqual({ roll: 12, on: [] }));
    expect(screen.queryByText("Entered Ash’s roll")).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'request.enter').map((e) => e.actor_user_id)).toEqual([t.gm]);
    expect(await within(ashs).findByText('Rolled 12 −1 (1 level below the first) = 11')).toBeTruthy();
  });

  // Purpose (pts-21, #1669): End expedition with the leaving rule on asks for no escape rolls first, only where the party is (#2251).
  it('End expedition with the rule on asks for no escape rolls', async () => {
    const t = table();
    withSetting(t.campaign, t.gm);
    await startExpedition(t.gm, t.campaign);
    const user = await open(t.gm, true);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    await menuItem(user, 'End expedition');
    await endAtSettlement(user);
    expect(await openEndCard(user)).toBeTruthy();
    expect(world.tables.expeditions[0]!.ended_at).not.toBeNull();
    expect(screen.queryByRole('dialog', { name: /Leave the dungeon$/ })).toBeNull();
  });
});

describe("the GM's No and Yes on a secret activity (la-4; #1121)", () => {
  // Purpose: the secret ask's No and Yes are one button group, Yes at the right (#2461), whose two buttons share one
  // class, so one size of words, as on the plain ask (the layout page has no secret ask to draw).
  it('No and Yes are one group, Yes at the right, with one class', () => {
    const t = table();
    const request: Request = {
      id: 'request-sing', campaignId: t.campaign, expeditionId: null, group: 1, requesterId: t.sam, actorId: t.wren, kind: 'secretActivity', direction: 'playerAsks',
      text: 'Sing low', costText: '1 point', prompt: { activityId: 'sing-low' }, entry: null, status: 'waiting', answerKind: 'yesNo', answer: null, answeredAt: null,
      reply: null, createdAt: '2026-11-03T10:00:00Z', version: 1,
    };
    const campaign: OpenCampaign = { id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null };
    const user: CurrentUser = { id: t.gm, roles: { [t.campaign]: 'gm' } };
    render(<GmRequestCard db={world.db} user={user} campaign={campaign} request={request} who="Wren" doomTable={null} onChanged={() => undefined} onLost={() => undefined} secret={null} />);
    const group = screen.getByRole('button', { name: 'Yes' }).closest('.button-group');
    const buttons = [...(group?.querySelectorAll('button') ?? [])];
    expect(buttons.map((b) => b.textContent)).toEqual(['No', 'Yes']);
    expect(buttons.map((b) => b.className)).toEqual(['button-secondary', 'button-secondary']);
  });

  // Purpose (#1133 C-18, C-62, C-63; Francis's pick of 19 Dec 2026): Yes and No draw their icon at the left of the word;
  // an activity the pack no longer offers keeps the fact on its card, and how to answer opens from the ⓘ beside it; a
  // secret activity's "Gives" keeps its yield, and who adds it opens from the ⓘ beside it.
  it('Yes and No draw their icons; the gone activity’s how-to and who adds the yield open from their ⓘ', async () => {
    const t = table();
    const request: Request = {
      id: 'request-sing', campaignId: t.campaign, expeditionId: null, group: 1, requesterId: t.sam, actorId: t.wren, kind: 'secretActivity', direction: 'playerAsks',
      text: 'Sing low', costText: '1 point', prompt: { activityId: 'sing-low' }, entry: null, status: 'waiting', answerKind: 'yesNo', answer: null, answeredAt: null,
      reply: null, createdAt: '2026-11-03T10:00:00Z', version: 1,
    };
    const campaign: OpenCampaign = { id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null };
    const gmUser: CurrentUser = { id: t.gm, roles: { [t.campaign]: 'gm' } };
    const show = (secret: Parameters<typeof GmRequestCard>[0]['secret']) =>
      render(<GmRequestCard db={world.db} user={gmUser} campaign={campaign} request={request} who="Wren" doomTable={null} onChanged={() => undefined} onLost={() => undefined} secret={secret} />);
    show(null);
    for (const name of ['Yes', 'No']) expect(screen.getByRole('button', { name }).firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(screen.getByText('The pack no longer offers this activity here.')).toBeTruthy();
    const howTo = 'Answer from what you know; Yes takes no cost.';
    expect(screen.queryByText(howTo)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: howTo }));
    expect(within(await screen.findByRole('dialog', { name: 'The pack no longer offers this activity here.' })).getByText(howTo)).toBeTruthy();
    cleanup();
    const secret = { plan: { instructions: null, modifiers: [] }, usable: null, table: null, yields: '1d3 Reed bundle', activity: { chance: null } };
    show(secret as unknown as Parameters<typeof GmRequestCard>[0]['secret']);
    expect(screen.getByText('Gives: 1d3 Reed bundle')).toBeTruthy();
    expect(screen.queryByText(/you add it to their pack/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'You add it to their pack.' })).toBeTruthy();
  });
});

describe('Resumed mid-dungeon', () => {
  // Purpose: after End session and Resume session mid-dungeon the play goes on from the same turn, which the header
  // shows; no "Resumed: …" line stands (SB2, #1670).
  it('a new session during an expedition goes on from the same turn, with no "Resumed" line', async () => {
    const t = table();
    withSetting(t.campaign, t.gm, false);
    const user = await open(t.gm, true);
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await typePlace(user, 'The Drowned Stair', /^Where: /, await openDepart(user));
    await departStart(user);
    // The heading names the mode and the count, never the place (st-1, la-15).
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Creeping, turn 2' });
    await menuItem(user, 'End session');
    // Said a moment ago (the stand-in's clock can't tell two taps in the same millisecond apart).
    for (const s of world.tables.sessions) s.started_at = new Date(Date.now() - 60_000).toISOString();
    for (const s of world.tables.sessions) if (s.ended_at) s.ended_at = new Date(Date.now() - 30_000).toISOString();
    // Purpose (st-2, superseding B7's fold): mid-dungeon the paused page shows Resume session in Move on's place, with
    // no Next turn until it's tapped; the heading names the mode without the count (la-15: never the place).
    const resume = await screen.findByRole('button', { name: 'Resume session' });
    expect(screen.queryByRole('button', { name: 'Next turn' })).toBeNull();
    expect(screen.queryByRole('heading', { name: /turn \d/ })).toBeNull();
    expect(screen.getAllByRole('heading', { name: 'Creeping' }).length).toBeGreaterThan(0);
    await user.click(resume);
    expect(await screen.findByRole('heading', { name: 'Creeping, turn 2' })).toBeTruthy();
    expect(document.querySelector('.scene-bar__session')?.textContent).toBe('Session 2, turn 2');
    expect(screen.queryByText(/^Resumed:/)).toBeNull();
  });
});
