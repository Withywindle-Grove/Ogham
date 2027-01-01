// @vitest-environment jsdom
// The time strip on Scene (M5 step 5), clicked through like a person would, against the stand-in database.
//   Start session is one tap; End session (⋯) ends it, with Undo.
//   Start expedition is one tap plus a mode; the strip then says "Dungeon · turn 1", and Next turn moves it on.
//   Undo puts the clock back; a long press takes several turns in one step.
//   Advance time is a normal advance; Downtime's +1 day, +1 week and To day move the clock.
//   End expedition has no confirm: its summary shows with Undo and Full rest; the full rest gives back the rest and
//   day uses of those who went and shows the setting's healing rule with Heal for each.
//   A player sees the strip read only, and it follows the GM's change without reloading.
//   What a step of the clock does, a refused one included, is tested without a screen in src/modules/expedition/
//   (stepAdvance.test.ts, stepBrings.test.ts); what the GM sees of it, in order, in sceneAdvance*.test.tsx.
//   The calendar start (ruled 2026-10-29): "Day N" with a quiet Set date › (GM only) until it's set; a pack's
//   defaultStart (months from 1) prefills it; the first step that needs the season asks "Which season?", and a chip
//   makes the day the advance lands on that season's first day, worked back from the clock (2026-10-30); Not now holds on every GM device
//   until the next session, and the weather then offers a table pick; players see the date; Calendar start sits in
//   the Time and calendar group of Rules for this campaign.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { nextStep } from '../testing/nextStep.ts';
import { addPastExpedition } from '../testing/pastExpedition.ts';
import { closePopUp, notWaiting, openDue, openWaiting, waitingTitles } from '../testing/openWaiting.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { forgetFileLinks } from '../core/files.ts';
import { SETTINGS_UNREAD_WORDS } from '../core/campaignSettingsChange.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { startExpedition, timeOption } from '../testing/depart.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { advanceTimeAt, undoClockInLog } from '../testing/stepScene.tsx';
import fenTrek from '../../scripts/fixtures/m5b-creation.fixture.json?raw';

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
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 2, hp_current: 5, hp_max: 11, classes: [{ classRef: 'lantern-warden', level: 2, xp: 0 }] });
  const clock = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
  return { gm, sam, campaign, wren, clock };
}

/** In town and never set out: the clock hasn't moved, and a new campaign's first card (#2381) is gone, so the header's date is the tap. */
function inTown(campaign: string) {
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode: 'adventure' });
}

/** Invented setting rules: a warden whose ward comes back on a rest, and a healing rule. */
function withSetting(campaign: string, gm: string) {
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { healing: 'A night in a safe place heals 1 hit point per level.' });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    abilities: [
      { name: 'Lantern ward', uses: { count: 2, per: 'rest' } },
      { name: 'Fen fury', uses: { count: 1, per: 'fight' } },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

const MARSH = { spell: 'marsh-light', level: 1 };
const REED = { spell: 'reed-whisper', level: 1 };
const playOf = (id: string) => world.tables.character_play.find((p) => p.actor_id === id)!;

/**
 * The rest prompt's table (dec-8 piece D): Wren and Ash, both wardens whose ward comes back on a rest and whose Tide
 * call comes back each day; Wren has chosen a new spell for the next rest and cast both of today's, Ash cast one.
 */
function restTable() {
  const { gm, sam, campaign, wren } = table();
  withSetting(campaign, gm);
  const warden = world.tables.library_entries.find((e) => e.pack_entry_id === 'lantern-warden')!.data as { abilities: unknown[] };
  warden.abilities.push({ name: 'Tide call', uses: { count: 1, per: 'day' } });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: sam });
  Object.assign(world.tables.actors.find((a) => a.id === ash)!, { level: 2, classes: [{ classRef: 'lantern-warden', level: 2, xp: 0 }] });
  world.tables.character_play.push(
    { actor_id: wren, campaign_id: campaign, prepared: [MARSH, MARSH], chosen: [REED], spells_cast: { '1:marsh-light': 2 }, uses_spent: { 'Lantern ward': 2, 'Tide call': 1 } },
    { actor_id: ash, campaign_id: campaign, prepared: [REED], chosen: null, spells_cast: { '1:reed-whisper': 1 }, uses_spent: { 'Lantern ward': 1, 'Tide call': 1 } },
  );
  return { gm, campaign, wren, ash };
}

/** Start an expedition, end it and tap Full rest, as the GM. */
async function openRestPrompt(gm: string) {
  const user = await openGmScene(gm);
  // The turn count needs a running session (st-1, st-2).
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  await user.click(await screen.findByRole('button', { name: 'Full rest' }));
  return user;
}

async function openGmScene(gm: string) {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  // A campaign with no session yet: the band says so (st-2, page 16 T3a).
  await screen.findByRole('heading', { name: 'No session yet' });
  return user;
}

const strip = () => within(screen.getByRole('region', { name: 'Time' }));
/**
 * The Menu bar's day and date as one run of words, "Day 2, 1 Highsun" (gpp-3): the deepest element whose words are
 * exactly these, however many elements carry them.
 */
const barWords = (words: string | RegExp) => (_: string, el: Element | null) => {
  const fits = (node: Element) => (typeof words === 'string' ? node.textContent === words : words.test(node.textContent ?? ''));
  return !!el && fits(el) && ![...el.children].some(fits);
};
/** The Undo on the toast that says this. */
const toastUndo = async (text: string) => within((await screen.findByText(text)).closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' });
const loggedTypes = () => world.tables.events.filter((e) => e.target_table === 'campaign_clocks').map((e) => e.type);

describe('the time strip (M5 step 5)', () => {
  // Purpose (S4, page 16 T5; the lead 2026-11-14): in downtime there is no fact the app can state (it keeps no weather
  // outside an expedition), so no facts row is drawn at all, while "Next day" is the band's one button.
  it('draws no facts row in downtime', async () => {
    const { gm } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    expect(await screen.findByRole('button', { name: 'Next day' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Scene facts' })).toBeNull();
    expect(document.querySelector('.scene-facts')).toBeNull();
  });

  // Purpose (92-7; #1342): the header and the Move on tile show the session started and ended, so neither has a toast; the
  // log's Undo of End session starts it again.
  it('Start session is one tap; End session in ⋯ ends it, with no toast, and the log’s Undo starts it again', async () => {
    const { gm, campaign } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    // The session and the day in the header (SB2): no clock time.
    expect(await screen.findByText('Session 1')).toBeTruthy();
    expect(screen.getByText('Day 1', { selector: '.scene-bar__day' })).toBeTruthy();
    expect(screen.queryByText('Started session 1')).toBeNull();
    expect(world.tables.sessions).toHaveLength(1);
    // Sessions mark play, never the clock.
    expect(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Time options' }));
    // Its icon and its words alone, as every row (97-G2).
    const end = screen.getByRole('button', { name: 'End session' });
    expect(end.textContent).toBe('End session');
    await user.click(end);
    expect(await screen.findByRole('button', { name: 'Resume session' })).toBeTruthy();
    expect(screen.queryByText('Ended session 1')).toBeNull();
    expect((await undoNewestFromLog(world, { id: gm, roles: { [campaign]: 'gm' } }, campaign, 'session.end')).ok).toBe(true);
    expect(world.tables.sessions[0]!.ended_at).toBeNull();
  });

  // Purpose (st-2, SB2): a session ended leaves the page whole, with Resume the one accent in Move on's place; ⋯ offers
  // Resume session and no Start expedition while paused (p2p-4); nothing folds (no Show details for the GM), and Resume
  // starts the next session.
  it('after End session nothing folds: Resume session is the accent, ⋯ has no Start expedition, and Resume starts the next session', async () => {
    const { gm } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByText('Session 1');
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End session' }));
    const resume = await screen.findByRole('button', { name: 'Resume session' });
    expect(resume.className).toContain('raised-tile--accent');
    expect(screen.queryByRole('button', { name: 'Show details' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hide details' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    const rows = within(document.querySelector('.more-menu__panel') as HTMLElement);
    expect(rows.getByRole('button', { name: 'Resume session' })).toBeTruthy();
    expect(rows.queryByRole('button', { name: 'Start expedition' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start session' })).toBeNull();
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Resume session' }));
    expect(await screen.findByText('Session 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resume session' })).toBeNull();
  });

  // Purpose: Start expedition is a place plus a way of exploring, with who went kept; the header then follows Next turn,
  // which has no toast (pts-14), and its Undo in the Log; no "nothing due" line stands on the Scene. (The clock and the
  // log: src/modules/expedition/stepAdvance.test.ts.)
  it('Start expedition is a place plus a way of exploring; the header follows Next turn, with no toast, and its Undo in the Log', async () => {
    const { gm, wren } = table();
    const user = await openGmScene(gm);
    // Next turn and its count need a running session (st-1, st-2), and so does Depart (p2p-4).
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
    const inHeader = () => document.querySelector('.scene-bar__session')?.textContent;
    expect(inHeader()).toBe('Session 1, turn 1');
    expect(world.tables.expeditions[0]!.mode).toBe('dungeon');
    // Who went: the approved, active characters, a snapshot (E36).
    expect(world.tables.expeditions[0]!.who_went).toEqual([wren]);
    expect(world.tables.campaigns[0]!.mode).toBe('adventure');

    await user.click(await nextStep());
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    expect(inHeader()).toBe('Session 1, turn 2');
    // Nothing falls due in a fallback mode: no toast says so, and no line stands on the Scene (sf-3, ⚑ 4).
    expect(screen.queryByText(/nothing due/)).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();

    await undoClockInLog(user);
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
  });

  // A6 (M5 gate): tapping Next turn again is how several turns pass; there's no long press and no +N.
  it('holding the main advance does nothing more than a tap: one turn, and no "How many?"', async () => {
    const { gm, clock } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    const next = await nextStep();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.pointerDown(next);
    act(() => vi.advanceTimersByTime(600));
    fireEvent.pointerUp(next);
    fireEvent.click(next);
    vi.useRealTimers();
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /How many/ })).toBeNull();
    expect(clock().seconds).toBe(600);
  });

  // Purpose (SB10; #1682): Advance time offers an amount alone; "Set the time" is gone. Roll back: sceneRollBack.test.tsx.
  it('Advance time is a normal advance, and no control sets the clock to a time', async () => {
    const { gm, clock } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    const go = await advanceTimeAt(user, 4);
    const sheet = within(screen.getByRole('dialog', { name: 'Advance time' }));
    expect(sheet.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Less turns', 'More turns', 'Turns', 'Hours', 'Days', 'Close', 'Advance 4 turns']);
    expect(sheet.queryByRole('textbox')).toBeNull();
    await user.click(go);
    // The date line shows no clock time now (st-1): the clock itself says it moved.
    await waitFor(() => expect(clock().seconds).toBe(2400));
    expect(loggedTypes()).toEqual(['time.advanceBy']);
  });

  // Purpose (st-1): Downtime's Next day (the band's one button, once "+1 day"), and +1 week and To day (now items in
  // the ⋯ menu) move the clock; To day only goes forward.
  it("Downtime's Next day, and +1 week and To day in ⋯, move the clock; To day only goes forward", async () => {
    const { gm, campaign, clock } = table();
    addPastExpedition(world, campaign);
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    expect(screen.queryByRole('button', { name: '+1 day' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Next day' }));
    expect(await screen.findByText('Day 2')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: '+1 week' }));
    expect(await screen.findByText('Day 9')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'To day' }));
    const to = within(screen.getByRole('dialog', { name: 'To day…' }));
    await user.clear(to.getByLabelText('Day'));
    await user.type(to.getByLabelText('Day'), '3');
    await user.click(to.getByRole('button', { name: 'Go to day 3' }));
    expect(to.getByRole('alert').textContent).toBe("It's day 9 now: pick a later day.");
    await user.clear(to.getByLabelText('Day'));
    await user.type(to.getByLabelText('Day'), '14');
    await user.click(to.getByRole('button', { name: 'Go to day 14' }));
    expect(await screen.findByText('Day 14')).toBeTruthy();
    expect(clock().seconds).toBe(13 * 86400);
    expect(loggedTypes()).toEqual(['time.downtime', 'time.downtime', 'time.downtime']);
  });

  // Purpose (92-7; #1342): Heal on the full rest's row has no toast: the row shows the new hit points.
  it('End expedition has no confirm: the summary with Undo, then Full rest gives back rest uses and offers Heal, with no toast', async () => {
    const { gm, campaign, wren } = table();
    withSetting(campaign, gm);
    world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [], uses_spent: { 'Lantern ward': 2, 'Fen fury': 1 } });
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Dungeon, turn 2' });

    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End expedition' }));
    expect(await screen.findByText('Took 10 minutes.')).toBeTruthy();
    // M5b step 6a (dt-2): the party stays in Adventure, in the expedition's mode, with no expedition running.
    expect(screen.getByRole('heading', { name: 'Dungeon' })).toBeTruthy();
    expect(world.tables.campaigns[0]!.mode).toBe('adventure');

    await user.click(screen.getByRole('button', { name: 'Full rest' }));
    // Wren's ward comes back on a rest, so the rest prompt asks first (dec-8 piece D); her mark starts on ✓.
    const prompt = within(await screen.findByRole('dialog', { name: "A night's rest" }));
    expect(prompt.getByRole('switch', { name: 'Wren' }).getAttribute('aria-checked')).toBe('true');
    await user.click(prompt.getByRole('button', { name: 'Apply rest' }));
    expect(await screen.findByText('Rest and day abilities are back.')).toBeTruthy();
    expect(screen.getByText('A night in a safe place heals 1 hit point per level.')).toBeTruthy();
    // The rest use came back; the fight one didn't.
    expect(world.tables.character_play[0]!.uses_spent).toEqual({ 'Fen fury': 1 });

    await user.click(await screen.findByRole('button', { name: 'Heal Wren' }));
    const pad = within(screen.getByRole('dialog', { name: 'Damage or heal' }));
    await user.click(pad.getByRole('button', { name: '+1' }));
    await user.click(pad.getByRole('button', { name: 'Heal 2' }));
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === wren)!.hp_current).toBe(7));
    expect(screen.queryByText('Healed 2, HP 7')).toBeNull();
  });

  // Purpose (P7b ⚑4, Francis: A): a heal from the Damage or heal pad that the database refuses (no row matched: the
  // access rules) says ruling 1's sentence in the error toast once the answer is in, and the hit points stay.
  it("says a refused heal in ruling 1's sentence", async () => {
    const { gm, wren } = restTable();
    const user = await openRestPrompt(gm);
    await user.click(within(await screen.findByRole('dialog', { name: "A night's rest" })).getByRole('button', { name: 'Apply rest' }));
    const before = world.tables.actors.find((a) => a.id === wren)!.hp_current;
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((name: string) => {
      const query = from(name as never) as unknown as { update: (patch: unknown) => unknown; then: unknown };
      if (name !== 'actors') return query;
      query.update = () => {
        query.then = (done?: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(done);
        return query;
      };
      return query;
    }) as never);
    await user.click(await screen.findByRole('button', { name: 'Heal Wren' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Damage or heal' })).getByRole('button', { name: 'Heal 1' }));
    expect((await screen.findByText("You can't change this now.")).closest('.toast')).toBeTruthy();
    expect(world.tables.actors.find((a) => a.id === wren)!.hp_current).toBe(before);
    vi.restoreAllMocks();
  });

  // Purpose (dec-8 piece D, mp-5): Full rest asks who gets their magic back; a caster left on ✓ gets the spells chosen
  // for the next rest ready with no casts and their once-a-rest uses back, in one log line for the spells; a caster the
  // GM switches off keeps today's spells, casts and once-a-rest uses as they were, but still gets once-a-day uses back
  // (#790 review: a UI test for the day uses of someone switched off).
  it("Full rest asks who gets their magic back: on makes the chosen spells ready; off leaves a caster's spells but gives day uses", async () => {
    const { gm, wren, ash } = restTable();
    const user = await openRestPrompt(gm);

    const prompt = within(await screen.findByRole('dialog', { name: "A night's rest" }));
    expect(prompt.getByText('Who gets their magic back?')).toBeTruthy();
    expect(prompt.getByText('Once-a-day uses come back to everyone with the new day.')).toBeTruthy();
    expect(prompt.getAllByText('Lantern ward, 2 a rest')).toHaveLength(2);
    await user.click(prompt.getByRole('switch', { name: 'Ash' }));
    expect(prompt.getByRole('switch', { name: 'Ash' }).getAttribute('aria-checked')).toBe('false');
    expect(prompt.getByRole('switch', { name: 'Wren' }).getAttribute('aria-checked')).toBe('true');
    await user.click(prompt.getByRole('button', { name: 'Apply rest' }));
    // mm-8: the line names who was left out.
    await screen.findByText('Rest and day abilities are back, except for Ash.');

    await waitFor(() => expect(playOf(wren).prepared).toEqual([REED]));
    expect(playOf(wren)).toMatchObject({ chosen: null, spells_cast: {}, uses_spent: {} });
    expect(playOf(ash)).toMatchObject({ prepared: [REED], chosen: null, spells_cast: { '1:reed-whisper': 1 }, uses_spent: { 'Lantern ward': 1 } });
    expect(world.tables.events.filter((e) => e.type === 'character.setSpells')).toHaveLength(1);
  });

  // Purpose (#790 review, item 1): a change to a caster's spells made while the sheet is open (here a new choice for
  // the next rest, as a player's Prepare would make it) is what Apply rest makes ready, not the copy read at Full rest.
  it('Apply rest reads the characters again: a choice made while the sheet was open is the one made ready', async () => {
    const { gm, wren } = restTable();
    const user = await openRestPrompt(gm);
    const prompt = within(await screen.findByRole('dialog', { name: "A night's rest" }));
    playOf(wren).chosen = [MARSH];
    await user.click(prompt.getByRole('button', { name: 'Apply rest' }));
    await screen.findByText('Rest and day abilities are back.');
    await waitFor(() => expect(playOf(wren).prepared).toEqual([MARSH]));
    expect(playOf(wren)).toMatchObject({ chosen: null, spells_cast: {} });
  });

  // Purpose (#790 review, item 6): when the full rest is refused, no caster's spells are written and the summary
  // doesn't claim a rest.
  it('a refused full rest writes no spells', async () => {
    const { gm, wren } = restTable();
    const user = await openRestPrompt(gm);
    const prompt = within(await screen.findByRole('dialog', { name: "A night's rest" }));
    // Another device gave the full rest meanwhile: this one is refused.
    world.tables.expeditions[0]!.summary = { ...((world.tables.expeditions[0]!.summary as Record<string, unknown> | null) ?? {}), fullRest: true };
    await user.click(prompt.getByRole('button', { name: 'Apply rest' }));
    expect(await screen.findByText('The party has had its full rest.')).toBeTruthy();
    expect(world.tables.events.filter((e) => e.type === 'character.setSpells')).toHaveLength(0);
    expect(playOf(wren)).toMatchObject({ prepared: [MARSH, MARSH], chosen: [REED] });
    expect(screen.queryByText(/Rest and day abilities are back/)).toBeNull();
  });

  // Purpose (#790 review, item 4): when the characters can't be read, Full rest says so and applies nothing, rather
  // than giving the old rest without its prompt.
  it("Full rest says so when it can't read who went, and applies nothing", async () => {
    const { gm, wren } = restTable();
    const user = await openGmScene(gm);
    // The turn count needs a running session (st-1, st-2).
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End expedition' }));
    const full = await screen.findByRole('button', { name: 'Full rest' });
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never) as unknown as { select: (c: string) => unknown };
      if (table !== 'character_play') return query;
      const select = query.select.bind(query);
      query.select = (c: string) => (c.startsWith('actor_id, prepared, uses_spent') ? { in: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) } : select(c));
      return query;
    }) as typeof world.db.from);
    await user.click(full);
    expect(await screen.findByText("Couldn't read who went. Check your connection and try again.")).toBeTruthy();
    vi.restoreAllMocks();
    expect(screen.queryByRole('dialog', { name: "A night's rest" })).toBeNull();
    expect(world.tables.expeditions[0]!.summary).not.toMatchObject({ fullRest: true });
    expect(playOf(wren).uses_spent).toEqual({ 'Lantern ward': 2, 'Tide call': 1 });
  });

  // Purpose: with nobody who went having magic or a once-a-rest power, Full rest applies at once, as before (D23).
  it('Full rest with no caster and no once-a-rest power asks nothing', async () => {
    const { gm } = table();
    const user = await openGmScene(gm);
    // The turn count needs a running session (st-1, st-2).
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End expedition' }));
    await user.click(await screen.findByRole('button', { name: 'Full rest' }));
    expect(await screen.findByText('Rest and day abilities are back.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: "A night's rest" })).toBeNull();
  });

  it('End expedition undoes from its summary: the expedition is under way again', async () => {
    const { gm } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End expedition' }));
    const summary = await screen.findByText('Expedition ended');
    await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Undo ending the expedition' }));
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
    expect(world.tables.expeditions[0]!.ended_at).toBeNull();
    expect(world.tables.campaigns[0]!.mode).toBe('adventure');
  });

  it('starting an expedition undoes from its toast: the record stays, marked undone', async () => {
    const { gm } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    await user.click(await toastUndo('Started an expedition: Dungeon, The Mustering Field'));
    expect(await screen.findByRole('heading', { name: 'Downtime' })).toBeTruthy();
    expect(world.tables.expeditions).toHaveLength(1);
    expect(world.tables.expeditions[0]!.undone).toBe(true);
  });

  it("a player sees the strip read only, and it follows the GM's turn without reloading", async () => {
    const { gm, sam, campaign, clock } = table();
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    // Before the first session the Scene's heading says so (T3a).
    expect(await screen.findByRole('heading', { name: 'No session yet' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start session' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start expedition' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Time options' })).toBeNull();

    // The GM, on another device: an expedition, then a turn.
    world.signInAs(gm);
    const tag = (type: string) => encodeEventTag({ type, level: 'simple', requestId: crypto.randomUUID() });
    // The band counts turns while a session runs (st-2, S15): the GM starts one first.
    await world.db.rpc('start_session', { campaign });
    await world.db.rpc('start_expedition', { campaign, mode_id: 'dungeon' }).setHeader('x-grimoire-command', tag('expedition.start'));
    await world.db.rpc('advance_clock', { campaign, by_seconds: 600, seen_version: clock().version as number }).setHeader('x-grimoire-command', tag('time.advance'));
    world.signInAs(sam);
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' }, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next turn' })).toBeNull();
  });

  /** Holds the stand-in database's answer to `rpc` until the returned function is called (a slow server). */
  function holdRpc(rpc: string): () => void {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      const call = real(name, args);
      if (name !== rpc) return call;
      const then = call.then.bind(call);
      return Object.assign(call, { then: (done?: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => held.then(() => then(done, fail)) });
    }) as never);
    return release;
  }

  // Purpose (dc-3, DC4 #887; 80-C1, C2): the GM's Next turn shows the new turn in the heading at the tap,
  // before the database answers, with no toast (pts-14); the move is saved when it answers, and the heading stays.
  it("shows Next turn's new time at the tap, before the database answers", async () => {
    const { gm, clock } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    const release = holdRpc('advance_clock');
    await user.click(await nextStep());
    expect(screen.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(clock().seconds).toBe(0);
    release();
    await waitFor(() => expect(clock().seconds).toBe(600));
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    vi.restoreAllMocks();
  });

  // Purpose (dc-3, DC4 #887; review S4; 80-C1, C2): in a mode that steps by the day, with a camp up and its night
  // check answered, Next day shows the new day at the tap (the heading and the date line, with no toast)
  // after one read of the night checks and before the database answers, and the new day stays once it has. (The camp closed and the travel day started with the clock: src/modules/expedition/stepBrings.test.ts.)
  it("shows Next day's new day at the tap, before the database answers, and keeps it", async () => {
    const { gm, campaign, clock } = table();
    const pack = JSON.parse(fenTrek) as Record<string, Record<string, unknown>[]>;
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-11-03T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
    for (const [list, kind] of [['rulesSets', 'rulesSet'], ['items', 'item'], ['lightTypes', 'lightType'], ['tables', 'table']] as const) {
      for (const data of pack[list] ?? []) world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
    }
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
    const live = <T extends { undone?: unknown }>(rows: T[]) => rows.filter((r) => r.undone !== true);
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: /^Fen trek, day 1/ });
    await waitFor(() => expect(live(world.tables.travel_groups).map((r) => r.day)).toEqual([0]));
    await timeOption(user, 'Camp');
    await waitFor(() => expect(live(world.tables.camps)).toHaveLength(1));
    // The first tap brings the night's check, which goes first (nc-3); the GM answers it.
    await user.click(await nextStep('Next day'));
    await user.click((await openDue(user, /^Prowlers/)).getByRole('button', { name: /^Miss, Prowlers/ }));
    await waitFor(() => expect(live(world.tables.check_results)).toHaveLength(1));
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    const reads: string[] = [];
    vi.spyOn(world.db, 'from').mockImplementation(((name: string) => {
      reads.push(name);
      return from(name);
    }) as never);
    const release = holdRpc('advance_clock');
    await user.click(await nextStep('Next day'));
    expect(await screen.findByRole('heading', { name: /^Fen trek, day 2/ })).toBeTruthy();
    expect(screen.getByText('Day 2')).toBeTruthy();
    expect(screen.queryByText('The Mustering Field, day 2.')).toBeNull();
    expect(screen.queryByText('The night check first, then Next day again')).toBeNull();
    expect(reads.filter((t) => t === 'check_results')).toHaveLength(1);
    expect(clock().seconds).toBe(0);
    release();
    await waitFor(() => expect(clock().seconds).toBe(24 * 3600));
    expect(screen.getByRole('heading', { name: /^Fen trek, day 2/ })).toBeTruthy();
    vi.restoreAllMocks();
  });

  /** The Fen trek with a camp made on its first day, its Sleep step a roll read from these rows; spring, by the calendar. */
  async function campedInTheFen(rows: unknown[]) {
    const { gm, campaign, wren } = table();
    const pack = JSON.parse(fenTrek) as Record<string, Record<string, unknown>[]>;
    for (const rules of pack.rulesSets ?? []) {
      rules.seasons = [{ id: 'spring', name: 'Spring' }];
      for (const mode of (rules.exploration as { modes?: { camp?: { procedure: { id: string; kind: string }[]; sleep?: { rows: unknown[]; difficulties: unknown[] } } }[] } | undefined)?.modes ?? []) {
        for (const step of mode.camp?.procedure ?? []) if (step.id === 'sleep') step.kind = 'roll';
        if (mode.camp?.sleep) Object.assign(mode.camp.sleep, { rows, difficulties: [...mode.camp.sleep.difficulties, { id: 'awful', name: 'Awful', result: 'bad' }] });
      }
    }
    world.tables.library_entries.push({ id: 'entry-calendar', pack_id: 'pack-fen', kind: 'calendar', pack_entry_id: 'reckoning', name: 'Reckoning', data: { id: 'reckoning', name: 'Reckoning', months: [{ name: 'Thawmonth', days: 28, season: 'spring' }] } });
    Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { calendarStart: { month: 1, day: 10 } } });
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-11-03T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
    for (const [list, kind] of [['rulesSets', 'rulesSet'], ['items', 'item'], ['lightTypes', 'lightType'], ['tables', 'table']] as const) {
      for (const data of pack[list] ?? []) world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
    }
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await waitFor(() => expect(world.tables.travel_groups.length).toBeGreaterThan(0));
    await timeOption(user, 'Camp');
    return { user, wren };
  }

  // Purpose (#2793): Next day reads the season as the camp card does: a row of this season that gives a bad rest gives a
  // bad night, not the night's gains.
  it('Next day counts a bad rest of this season, as the camp card says it', async () => {
    const { user, wren } = await campedInTheFen([{ season: ['spring'], difficulty: 'awful' }, { difficulty: 'easy' }]);
    expect((await screen.findAllByText('A bad rest, no roll')).length).toBeGreaterThan(0);
    await user.click(await nextStep('Next day'));
    await user.click((await openDue(user, /^Prowlers/)).getByRole('button', { name: /^Miss, Prowlers/ }));
    const sent = vi.spyOn(world.db, 'rpc');
    await user.click(await nextStep('Next day'));
    await waitFor(() => expect(JSON.stringify(sent.mock.calls)).toContain(`"actor":"${wren}","well":`));
    expect(JSON.stringify(sent.mock.calls)).toContain(`"actor":"${wren}","well":false`);
    vi.restoreAllMocks();
  });

  // Purpose (#2793; csw-1): in the whole app, the GM's Hit on the night's check brings Slept well and Slept badly to the
  // camp card at once for one whose sleep needs no roll, with no reload.
  it('a Hit in the night brings Slept well to the camp card of one who needs no roll', async () => {
    const { user } = await campedInTheFen([{ difficulty: 'easy' }]);
    expect((await screen.findAllByText('A good rest, no roll')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Slept well' })).toBeNull();
    await user.click(await nextStep('Next day'));
    await user.click((await openDue(user, /^Prowlers/)).getByRole('button', { name: /^Hit, Prowlers/ }));
    await waitFor(() => expect(document.querySelectorAll('.camp__slept').length).toBeGreaterThan(0));
    expect(screen.queryByText('A good rest, no roll')).toBeNull();
  });
});

// fix-toast-undo-stale-lines: a toast is made during its advance, before that advance's lines are kept as "the last
// advance's", so its Undo must take off the card what its own advance put there, not what the screen held when drawn.
// Purpose: on the compact strip, the toast's Undo after an advance takes that advance's line off the shared card
// and leaves the line an earlier advance put there.
it("the compact strip's toast Undo takes this advance's line off the card and keeps the earlier advance's", async () => {
  const { gm, campaign, clock } = table();
  // Invented setting rules: a creeping turn mode with two wandering checks, one every 2 turns and one every 3.
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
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
        modes: [
          {
            id: 'creep',
            name: 'Creeping',
            step: { value: 1, unit: 'turn' },
            procedure: [
              { id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' },
              { id: 'drip', name: 'Dripping things', icon: 'monster', kind: 'check', checkId: 'drip' },
            ],
            checks: [
              { id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } },
              { id: 'drip', name: 'Dripping things', every: { value: 3, unit: 'turn' }, chance: { die: 'd6', on: [1] } },
            ],
          },
        ],
      },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const user = await openGmScene(gm);
  // The turn count needs a running session (st-1, st-2).
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Creeping, turn 1' });
  await openTab(user, 'Players');
  const nextTurn = async () => user.click(await within(await screen.findByRole('region', { name: 'Time' })).findByRole('button', { name: 'Next turn' }));
  await nextTurn();
  await waitFor(() => expect(clock().seconds).toBe(600));
  // Turn 2 brings the every-2 check; turn 3 the every-3 check.
  await nextTurn();
  await waitFor(() => expect(clock().seconds).toBe(1200));
  await nextTurn();
  await waitFor(() => expect(clock().seconds).toBe(1800));
  await user.click(await toastUndo('Next turn, 1 thing on the card'));
  await waitFor(() => expect(clock().seconds).toBe(1200));
  await openTab(user, 'Scene');
  await screen.findByRole('heading', { name: 'Creeping, turn 3' });
  // Each line is its own item in Notices (notices-for-the-gm): the undone advance's line is not there.
  expect(await notWaiting(user, 'Dripping things')).toBe(true);
  const due = await openDue(user, 'Wandering things');
  expect(due.getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
});

// Purpose: in town (no expedition), the step's toast Undo puts the clock back and takes nothing off the card,
// because the step put nothing there; the line an earlier advance left on the card stays.
it("the town step's toast Undo puts the clock back and leaves the card's earlier line alone", async () => {
  const { gm, campaign, clock } = table();
  // The GM's own wandering check, every 2 turns (a GM's reminder stays on the card when the expedition ends).
  world.signInAs(gm);
  await world.db
    .rpc('add_reminder', { campaign, label: 'Wandering things', kind: 'check', encounter_check: true, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] } })
    .setHeader('x-grimoire-command', encodeEventTag({ type: 'reminder.add', level: 'simple', requestId: crypto.randomUUID() }));
  const user = await openGmScene(gm);
  // The turn count needs a running session (st-1, st-2).
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(1200));
  // The line is an item in Notices (notices-for-the-gm), opened, then closed again for the band's buttons.
  const due = async () => {
    const card = await openDue(user, 'Wandering things');
    expect(card.getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
    await closePopUp(user);
  };
  await due();
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Done' }));
  // In town, the GM's check from the last advance is still on the card.
  await due();
  // The mode's step moves the clock, with a toast whose Undo puts it back.
  await user.click(await screen.findByRole('button', { name: 'Advance time' }));
  await waitFor(() => expect(clock().seconds).toBe(1800));
  // The toast says the time it moved to, as the strip's clock does.
  const toast = (await screen.findByText('Day 1, Month 1, 00:30', { selector: '.toast__text' })).closest('.toast') as HTMLElement;
  await user.click(within(toast).getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(clock().seconds).toBe(1200));
  await due();
});

// Purpose: End expedition takes no GM line off the card: the expedition's lines leave with it, and the GM's own
// reminder an earlier advance brought stays; End's own toast (S19) carries its Undo.
it("after End expedition the GM's reminder stays on the card, and End's toast Undo brings the expedition back", async () => {
  const { gm, campaign, clock } = table();
  // The GM's own wandering check, every 2 turns (a GM's reminder stays on the card when the expedition ends).
  world.signInAs(gm);
  await world.db
    .rpc('add_reminder', { campaign, label: 'Wandering things', kind: 'check', encounter_check: true, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] } })
    .setHeader('x-grimoire-command', encodeEventTag({ type: 'reminder.add', level: 'simple', requestId: crypto.randomUUID() }));
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(1200));
  // The line is an item in Notices (notices-for-the-gm), opened, then closed again for the band's buttons.
  const due = async () => {
    expect((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
    await closePopUp(user);
  };
  await due();
  const end = async () => {
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End expedition' }));
    return screen.findByText('Expedition ended');
  };
  await end();
  // S19 (T11): End expedition has its own toast now, which takes the second turn's ("Turn 3.") place, so that turn's
  // undo is no longer one tap away after the end (the town step's toast undo is the test above). End's toast Undo,
  // tapped while the toast stands (any tap elsewhere closes it, page 92 part 2, ⚑ 9), brings the expedition back with
  // the clock where it was.
  await user.click(await toastUndo('Expedition ended. Took 20 minutes.'));
  await waitFor(() => expect(world.tables.expeditions.at(-1)!.ended_at).toBeNull());
  expect(clock().seconds).toBe(1200);
  // Ended again: the reminder stays on the card once the summary closes.
  const summary = await end();
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Done' }));
  await due();
});

// Purpose: after End expedition the card says nothing about the expedition's last turn: no "<title>, nothing due"
// line once the summary closes, nor after a Next turn in town (T11, ap-11, the lead's rule, 2026-11-14).
it('after End expedition, and after a town Next turn, the card shows no "nothing due" line about the last turn', async () => {
  const { gm, campaign, clock } = table();
  // Invented setting rules: a creeping turn mode whose wandering check falls every 2 turns.
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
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
        modes: [
          {
            id: 'creep',
            name: 'Creeping',
            step: { value: 1, unit: 'turn' },
            procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
            checks: [{ id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } }],
          },
        ],
      },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Creeping, turn 1' });
  // The first turn brings nothing: it has no toast (pts-14), and no line stands on the Scene (sf-3, ⚑ 4).
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  expect(await screen.findByRole('heading', { name: /, turn 2$/ })).toBeTruthy();
  expect(screen.queryByText(/, nothing due$/)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(screen.queryByText(/, nothing due$/)).toBeNull());
  // In town, the mode's step moves the clock; the card still says nothing about the expedition's last turn.
  await user.click(await screen.findByRole('button', { name: 'Advance time' }));
  await waitFor(() => expect(clock().seconds).toBe(1200));
  await waitFor(() => expect(screen.queryByText(/, nothing due$/)).toBeNull());
});

// Purpose: after End expedition and its Undo (the expedition back in play), the card shows no "<title>, nothing due"
// line: the last turn did bring something, which End expedition took off the card (#836 review).
it("after End expedition and its Undo, the card shows no 'nothing due' line", async () => {
  const { gm, campaign, clock } = table();
  // Invented setting rules: a creeping turn mode whose wandering check falls every 2 turns.
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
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
        modes: [
          {
            id: 'creep',
            name: 'Creeping',
            step: { value: 1, unit: 'turn' },
            procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
            checks: [{ id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } }],
          },
        ],
      },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Creeping, turn 1' });
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  // The second turn brings the wandering check onto the card.
  await user.click(await nextStep());
  // The line is an item in Notices (notices-for-the-gm).
  expect((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
  await closePopUp(user);
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Undo ending the expedition' }));
  expect(await screen.findByRole('heading', { name: 'Creeping, turn 3' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText(/, nothing due$/)).toBeNull());
});

// Purpose: once a new expedition starts after an end, before its first advance the Scene shows no "<title>, nothing
// due" line about the last expedition's turn (#836 second review; since sf-3, ⚑ 4, no such line stands during an
// expedition at all).
it("after End expedition after a turn that brought nothing, a new expedition before its first advance shows no '<title>, nothing due' line", async () => {
  const { gm, clock } = table();
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  // Nothing falls due in a fallback mode (sf-3, ⚑ 4: no line stands on the Scene; pts-14: no toast).
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  expect(await screen.findByRole('heading', { name: /, turn 2$/ })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Done' }));
  // A new expedition, before its first advance.
  await startExpedition(user);
  expect(await screen.findByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
  // During an expedition no "<title>, nothing due" line stands on the Scene (sf-3, ⚑ 4; it was on main before).
  expect(screen.queryByText(/, nothing due$/)).toBeNull();
});

// Purpose: after End expedition, a town Next turn, then a new expedition, before the new expedition's first advance
// the Scene shows no "<title>, nothing due" line (#836 third review; sf-3, ⚑ 4: none stands during an expedition).
it("after End expedition, a town Next turn, then a new expedition, the Scene shows no '<title>, nothing due' line", async () => {
  const { gm, campaign, clock } = table();
  // Invented setting rules: a creeping turn mode whose wandering check falls every 2 turns.
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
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
        modes: [
          {
            id: 'creep',
            name: 'Creeping',
            step: { value: 1, unit: 'turn' },
            procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
            checks: [{ id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } }],
          },
        ],
      },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Creeping, turn 1' });
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  // The second turn brings the wandering check onto the card.
  await user.click(await nextStep());
  // The line is an item in Notices (notices-for-the-gm).
  expect((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
  await closePopUp(user);
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Done' }));
  // In town, the mode's step moves the clock.
  await user.click(await screen.findByRole('button', { name: 'Advance time' }));
  await waitFor(() => expect(clock().seconds).toBe(1800));
  // A new expedition, before its first advance.
  await startExpedition(user);
  expect(await screen.findByRole('heading', { name: 'Creeping, turn 1' })).toBeTruthy();
  // During an expedition no "<title>, nothing due" line stands on the Scene (sf-3, ⚑ 4; it was on main before).
  expect(screen.queryByText(/, nothing due$/)).toBeNull();
});

// Still-works guards for #836 (they pass before and after it): End expedition changes nothing on the card but the
// stale "<title>, nothing due" line while an expedition stays ended (T11, ap-11).

// Purpose: after End expedition with a GM line still on the card, the card's heading reads "Due now", as before.
it('after End expedition with a GM line on the card, the card heading still reads "Due now"', async () => {
  const { gm, campaign, clock } = table();
  // The GM's own wandering check, every 2 turns (a GM's reminder stays on the card when the expedition ends).
  world.signInAs(gm);
  await world.db
    .rpc('add_reminder', { campaign, label: 'Wandering things', kind: 'check', encounter_check: true, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] } })
    .setHeader('x-grimoire-command', encodeEventTag({ type: 'reminder.add', level: 'simple', requestId: crypto.randomUUID() }));
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(1200));
  // The line is an item in Notices during the expedition (notices-for-the-gm); after it, where it stands.
  const due = async () => {
    const card = await openDue(user, 'Wandering things');
    expect(card.getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
    expect(card.getByRole('heading', { name: 'Due now' })).toBeTruthy();
    await closePopUp(user);
  };
  await due();
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Done' }));
  await due();
});

// Purpose: after Undo of End expedition, following a turn that brought nothing, the expedition is back in play and the
// Scene shows no "<title>, nothing due" line, as during any expedition (sf-3, ⚑ 4).
it("after Undo of End expedition after a turn that brought nothing, the Scene shows no '<title>, nothing due' line", async () => {
  const { gm, clock } = table();
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  // Nothing falls due in a fallback mode (sf-3, ⚑ 4: no line stands on the Scene; pts-14: no toast).
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  expect(await screen.findByRole('heading', { name: /, turn 2$/ })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Undo ending the expedition' }));
  expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
  // During an expedition no "<title>, nothing due" line stands on the Scene (sf-3, ⚑ 4; it was on main before).
  expect(screen.queryByText(/, nothing due$/)).toBeNull();
});

// Purpose: End expedition undone another way (the log's Undo) after a turn that brought nothing puts the expedition
// back in play, with no "<title>, nothing due" line on the Scene, as during any expedition (sf-3, ⚑ 4).
it('End expedition undone from the log after a turn that brought nothing: no nothing-due line, as before the end', async () => {
  const { gm, campaign, clock } = table();
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
  // A turn that brings nothing.
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  expect(await screen.findByRole('heading', { name: /, turn 2$/ })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  await screen.findByText('Expedition ended');
  // The log's Undo of the end: the same undo command, run outside the summary.
  const end = [...world.tables.events].reverse().find((e) => e.type === 'expedition.end')!;
  const done = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, undoChange, { campaignId: campaign, eventId: end.id as string, authorUserId: gm });
  expect(done.ok).toBe(true);
  expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' }, { timeout: 3000 })).toBeTruthy();
  // During an expedition no "<title>, nothing due" line stands on the Scene (sf-3, ⚑ 4; it was on main before).
  expect(screen.queryByText(/, nothing due$/)).toBeNull();
});

// Purpose: after a last turn that brought lines, a new expedition before its first advance shows no "nothing due"
// line, as before.
it("after End expedition after a turn that brought lines, a new expedition before its first advance shows no 'nothing due' line", async () => {
  const { gm, campaign, clock } = table();
  // Invented setting rules: a creeping turn mode whose wandering check falls every 2 turns.
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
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
        modes: [
          {
            id: 'creep',
            name: 'Creeping',
            step: { value: 1, unit: 'turn' },
            procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
            checks: [{ id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } }],
          },
        ],
      },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const user = await openGmScene(gm);
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Creeping, turn 1' });
  await user.click(await nextStep());
  await waitFor(() => expect(clock().seconds).toBe(600));
  // The second turn brings the wandering check onto the card.
  await user.click(await nextStep());
  // The line is an item in Notices (notices-for-the-gm).
  expect((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' })).toBeTruthy();
  await closePopUp(user);
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'End expedition' }));
  const summary = await screen.findByText('Expedition ended');
  await user.click(within(summary.closest<HTMLElement>('.end-card')!).getByRole('button', { name: 'Done' }));
  await startExpedition(user);
  expect(await screen.findByRole('heading', { name: 'Creeping, turn 1' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText(/, nothing due$/)).toBeNull());
});

/** Invented setting rules with a calendar and a day-by-day mode whose sky roll reads a table by season. */
function withCalendar(campaign: string, gm: string, defaultStart?: { month: number; day: number }) {
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    seasons: [{ id: 'spring', name: 'Spring' }, { id: 'summer', name: 'Summer' }],
    exploration: {
      modes: [
        {
          id: 'wade',
          name: 'Wading',
          step: { value: 1, unit: 'day' },
          procedure: [{ id: 'sky', name: 'Sky', icon: 'weather', kind: 'roll', tableBySeason: { spring: 'spring-sky', summer: 'summer-sky' } }],
        },
      ],
    },
  });
  entry('table', 'spring-sky', 'Spring sky', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] });
  entry('table', 'summer-sky', 'Summer sky', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Haze' }] });
  entry('calendar', 'reckoning', 'Reckoning of the river towns', {
    months: [
      { name: 'Thawmonth', days: 28, season: 'spring' },
      { name: 'Reedmonth', days: 30, season: 'spring' },
      { name: 'Highsun', days: 31, season: 'summer' },
    ],
    ...(defaultStart ? { defaultStart } : {}),
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

describe('the calendar start (ruled 2026-10-29)', () => {
  const settingsOf = (campaign: string) => world.tables.campaigns.find((c) => c.id === campaign)!.settings as Record<string, unknown>;

  /** Sets the date to 10 Thawmonth in the Menu bar's own sheet. */
  async function setTheDate(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Day 1. Set the date' }));
    const form = within(await screen.findByRole('dialog', { name: /Set the date$/ }));
    await user.clear(form.getByLabelText('Day'));
    await user.type(form.getByLabelText('Day'), '10');
    await user.click(form.getByRole('button', { name: 'Set the date' }));
  }

  // Purpose (#1984): the settings are one record, saved whole. A setting changed on another device since this Scene
  // loaded is kept when the GM sets the date here.
  it('setting the date keeps a setting that another device changed since the Scene loaded', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    addPastExpedition(world, campaign);
    const user = await openGmScene(gm);
    await screen.findByRole('button', { name: 'Day 1. Set the date' });
    world.tables.campaigns.find((c) => c.id === campaign)!.settings = { ...settingsOf(campaign), startLevelFixed: 3 };
    await setTheDate(user);
    await waitFor(() => expect(settingsOf(campaign)).toMatchObject({ calendarStart: { month: 1, day: 10 }, startLevelFixed: 3 }));
  });

  // Purpose (#1984): when the settings can't be read first, nothing is saved, and the GM is told so.
  it("saves no date while the campaign's settings can't be read, and says so", async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    addPastExpedition(world, campaign);
    const user = await openGmScene(gm);
    await screen.findByRole('button', { name: 'Day 1. Set the date' });
    const before = settingsOf(campaign);
    world.failTable('campaigns', 'The connection dropped.');
    await setTheDate(user);
    expect((await screen.findAllByText(SETTINGS_UNREAD_WORDS)).length).toBeGreaterThan(0);
    expect(settingsOf(campaign)).toEqual(before);
  });

  // Purpose (st-2, gpp-3): until it is set the Menu bar's date reads "Day N" and is itself the tap ("Day 1. Set the
  // date", no "Set date ›" link, none left in the band); the first step needing the season asks "Which season?", and a
  // chip sets the start, after which the bar reads "Day 2, 1 Highsun".
  it('until it is set the Menu bar\'s date reads "Day N. Set the date"; the first step needing the season asks "Which season?", and a chip sets the start', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    addPastExpedition(world, campaign, 'wade');
    const user = await openGmScene(gm);
    expect(await screen.findByRole('button', { name: 'Day 1. Set the date' })).toBeTruthy();
    expect(strip().queryByRole('button', { name: /Set the date/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Set date ›' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    await user.click(await nextStep('Next day'));
    const ask = within(await screen.findByRole('dialog', { name: 'Which season?' }));
    // #1133 R4-6: what picking does sits behind the head's ⓘ, not on the face.
    expect(ask.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['About picking the season', 'Close', 'Spring', 'Summer', 'Not now']);
    expect(ask.queryByText(/This step reads the season/)).toBeNull();
    await user.click(ask.getByRole('button', { name: 'Summer' }));
    // The day the advance lands on (day 2 of the clock) is the season's first day, so the start is the day before.
    await waitFor(() => expect(settingsOf(campaign).calendarStart).toEqual({ month: 2, day: 30 }));
    expect(await screen.findByText(barWords('Day 2, 1 Highsun'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Set the date/ })).toBeNull();
    // The step ran with the season: the sky roll reads the summer table (its line in Notices, notices-for-the-gm).
    await openWaiting(user, 'Weather: to roll');
    await user.click(await screen.findByRole('button', { name: 'Enter roll, Weather' }));
    // The Weather sheet (S10) draws the table the roll reads, to tap its row.
    expect(within(await screen.findByRole('dialog', { name: /Weather$/ })).getByRole('group', { name: 'Summer sky' })).toBeTruthy();
  });

  // Purpose (st-2, gpp-3): Not now goes on without a season, and the Menu bar's date (still "Day N. Set the date") sets
  // the date by hand; then it reads "Day 3, 12 Reedmonth".
  it('Not now goes on without a season, and the Menu bar\'s date still offers "Set the date", which sets the date by hand', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    // Wait for the band to settle on the new expedition (its Next day button is replaced while it loads).
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    await user.click(await nextStep('Next day'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Which season?' })).getByRole('button', { name: 'Not now' }));
    expect(await screen.findByText('Day 2')).toBeTruthy();
    // Not asked again on this device.
    await user.click(await nextStep('Next day'));
    expect(await screen.findByText('Day 3')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Which season?' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Day 3. Set the date' }));
    // Set the date (S10, T6): the month is a field that opens the sheet of months.
    const form = within(await screen.findByRole('dialog', { name: /Set the date$/ }));
    await user.click(form.getByRole('button', { name: /^Month: / }));
    await user.click(within(await screen.findByRole('dialog', { name: /Month$/ })).getByRole('radio', { name: /^Reedmonth/ }));
    await user.clear(form.getByLabelText('Day'));
    await user.type(form.getByLabelText('Day'), '31');
    await user.click(form.getByRole('button', { name: 'Set the date' }));
    expect(form.getByRole('alert').textContent).toBe('Reedmonth has days 1 to 30.');
    await user.clear(form.getByLabelText('Day'));
    await user.type(form.getByLabelText('Day'), '10');
    await user.click(form.getByRole('button', { name: 'Set the date' }));
    expect(await screen.findByText(barWords('Day 3, 12 Reedmonth'))).toBeTruthy();
    expect(world.tables.events.some((e) => e.type === 'campaign.update' && e.level === 'simple')).toBe(true);
  });

  // Purpose: asked during an advance, "Which season?" makes the day the advance lands on (the day whose steps run)
  // the season's first day, not the day the clock showed before the advance (ruled 2026-10-30).
  it('"Which season?" during an advance makes the day it lands on the first day of the chosen season (ruled 2026-10-30)', async () => {
    const { gm, campaign, clock } = table();
    withCalendar(campaign, gm);
    // Ten days have passed on the clock before the question comes.
    Object.assign(clock(), { seconds: 10 * 86400 });
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    // Wait for the band to settle on the new expedition (its Next day button is replaced while it loads).
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    await user.click(await nextStep('Next day'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Which season?' })).getByRole('button', { name: 'Summer' }));
    // Next day lands on day 12 of the clock: that is 1 Highsun, so the start is eleven days earlier, 20 Reedmonth.
    await waitFor(() => expect(settingsOf(campaign).calendarStart).toEqual({ month: 2, day: 20 }));
    // After the advance the Menu bar's date reads the season's first day, not its second.
    expect(await screen.findByText(barWords('Day 12, 1 Highsun'))).toBeTruthy();
    // In the Log the step and the calendar start are a line each, with an Undo each (Next day has no toast: pts-14).
    const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
    expect((await undoNewestFromLog(world, asGm, campaign, 'time.advance')).ok).toBe(true);
    expect(clock().seconds).toBe(10 * 86400);
    expect((await undoNewestFromLog(world, asGm, campaign, 'campaign.update')).ok).toBe(true);
    expect(settingsOf(campaign)?.calendarStart).toBeUndefined();
  });

  it('"Not now" holds on every GM device until the next session, and is logged Verbose; the next session asks again (ruled 2026-10-30)', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    let user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    // Wait for the band to settle on the new expedition (its Next day button is replaced while it loads).
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    await user.click(await nextStep('Next day'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Which season?' })).getByRole('button', { name: 'Not now' }));
    expect(await screen.findByText('Day 2')).toBeTruthy();
    expect(screen.getByText('Session 1')).toBeTruthy();
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    await waitFor(() => expect(row.season_not_now_at).toBeTruthy());
    expect(world.tables.events.filter((e) => e.type === 'calendar.seasonNotNow').map((e) => e.level)).toEqual(['verbose']);
    // Said a moment ago (the stand-in's clock can't tell two taps in the same millisecond apart).
    world.tables.sessions[0]!.started_at = new Date(Date.now() - 60_000).toISOString();
    row.season_not_now_at = new Date(Date.now() - 30_000).toISOString();

    // Another GM device: it doesn't ask either.
    cleanup();
    forgetCampaignSetting();
    user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    await screen.findByRole('heading', { name: 'Wading, day 2' });
    await user.click(await nextStep('Next day'));
    expect(await screen.findByText('Day 3')).toBeTruthy();
    expect(screen.getByText('Session 1')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Which season?' })).toBeNull();

    // The next session asks again.
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End session' }));
    await user.click(await screen.findByRole('button', { name: 'Resume session' }));
    await screen.findByText('Session 2');
    await user.click(await nextStep('Next day'));
    expect(await screen.findByRole('dialog', { name: 'Which season?' })).toBeTruthy();
  });

  // Purpose (S8b, T2; S10; notices-for-the-gm): the weather's roll is an item of Notices, "Weather: to roll", in its
  // Scene group, and its line opens the Weather sheet.
  it('puts the weather to roll in Notices as "Weather: to roll", opening the Weather sheet', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    await user.click(await nextStep('Next day'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Which season?' })).getByRole('button', { name: 'Not now' }));
    await openWaiting(user, 'Weather: to roll');
    const notices = within(screen.getByRole('dialog', { name: 'Notices' }));
    expect(waitingTitles()).toContain('Weather: to roll');
    expect(notices.getByRole('region', { name: 'Scene' }).querySelector('[data-kind="weather"]')).toBeTruthy();
    await user.click(within(await screen.findByRole('region', { name: 'Due' })).getByRole('button', { name: 'Enter roll, Weather' }));
    expect(await screen.findByRole('dialog', { name: /Weather$/ })).toBeTruthy();
  });

  it('without a season, the weather step offers the setting\'s weather tables to pick from (ruled 2026-10-30)', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    // Wait for the band to settle on the new expedition (its Next day button is replaced while it loads).
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    await user.click(await nextStep('Next day'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Which season?' })).getByRole('button', { name: 'Not now' }));
    const due = await openDue(user, 'Weather: to roll');
    expect(due.getByText('No season yet: pick the weather table.')).toBeTruthy();
    // The weather line opens the Weather sheet (S10): the row the GM taps there is entered as today's weather.
    await user.click(due.getByRole('button', { name: 'Enter roll, Weather' }));
    // The weather card and its table dialog are one sheet now (S10): its ⓘ beside Which season? holds the words
    // (#1133 C-50).
    const pick = within(await screen.findByRole('dialog', { name: /Weather$/ }));
    expect(pick.getByRole('button', { name: 'No season yet: say which season it is, or pick the weather table for today.' })).toBeTruthy();
    const which = within(pick.getByRole('group', { name: 'Which table' }));
    expect(which.getAllByRole('button').map((b) => b.textContent)).toEqual(['Spring sky', 'Summer sky']);
    await user.click(which.getByRole('button', { name: 'Summer sky' }));
    expect(pick.getByRole('group', { name: 'Summer sky' })).toBeTruthy();
  });

  it('players see the date and season in their header once a start is known (05, S17-11; ruled 2026-10-30)', async () => {
    const { gm, sam, campaign } = table();
    withCalendar(campaign, gm, { month: 2, day: 14 });
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    // The header's date (97-P3): the day, the date, and its season said to a screen reader; never the tap that sets it.
    await waitFor(() => expect(document.querySelector('.scene-bar__date')?.textContent).toBe('Day 1, 14 Reedmonth, spring'));
    expect(screen.queryByRole('button', { name: 'Set date ›' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Set the date/ })).toBeNull();
    // The calendar came through the members' reading, not the setting rules a player can't read.
    expect((await world.db.from('library_entries').select('kind').eq('kind', 'calendar')).data).toEqual([]);
  });

  it('Calendar start sits in the Time and calendar group of Rules for this campaign (ruled 2026-10-30)', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const group = await screen.findByRole('button', { name: /^Time and calendar, Starts at 06:00 \(the default\), Calendar start not set/ });
    expect(screen.queryByRole('button', { name: /^Calendar start/ })).toBeNull();
    await user.click(group);
    await user.selectOptions(screen.getByLabelText('Month'), 'Highsun (summer)');
    await user.clear(screen.getByLabelText('Day'));
    await user.type(screen.getByLabelText('Day'), '3');
    await user.click(screen.getByRole('button', { name: 'Set the date' }));
    await waitFor(() => expect(settingsOf(campaign).calendarStart).toEqual({ month: 3, day: 3 }));
    expect(await screen.findByRole('button', { name: /^Time and calendar, Starts at 06:00 \(the default\), Calendar starts 3 Highsun/ })).toBeTruthy();
  });

  // Purpose (gpp-3): a pack's defaultStart prefills the start, so the Menu bar's date reads "Day 1, 14 Reedmonth" (its
  // season said to a screen reader), with no Set date ›; its tap offers only the first day's start time.
  it("a pack's defaultStart (months counted from 1) prefills the start: the Menu bar shows the date, with no Set date ›", async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm, { month: 2, day: 14 });
    inTown(campaign);
    const user = await openGmScene(gm);
    expect(await screen.findByText(barWords('Day 1, 14 Reedmonth'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Set date ›' })).toBeNull();
    // The date is known, so the date is not the calendar start's tap: the tap offers only the first day's start time.
    await user.click(screen.getByRole('button', { name: 'Day 1, 14 Reedmonth, spring. Set the date' }));
    // Set the date (S10) asks only what isn't known: the hour, not the day and month, so it is "Set the time" (#2381).
    const sheet = within(await screen.findByRole('dialog', { name: 'Set the time' }));
    expect(sheet.getByLabelText('Hour')).toBeTruthy();
    expect(sheet.queryByLabelText('Day')).toBeNull();
  });

  // Purpose (S10, st-3, T6): Set the date is one sheet for the day, the month and the hour play starts; the month is a
  // field that opens the calendar's months in order, a tap picks one and closes; the sheet's one accent is its "Set the
  // date"; saving the date and the hour together gives no toast (the Menu bar's date shows them, 92-7, gpp-3; #1342),
  // and the log's two Undos put back both.
  it('Set the date asks the day, the month from a sheet of months, and the hour; one accent; no toast, and the log’s Undos put back both', async () => {
    const { gm, campaign, clock } = table();
    withCalendar(campaign, gm);
    inTown(campaign);
    const user = await openGmScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Day 1. Set the date' }));
    const form = within(await screen.findByRole('dialog', { name: /Set the date$/ }));
    expect(form.getByLabelText('Day')).toBeTruthy();
    expect(form.getByLabelText('Hour')).toBeTruthy();
    expect(form.getAllByRole('button').filter((b) => b.classList.contains('button-primary')).map((b) => b.textContent)).toEqual(['Set the date']);
    await user.click(form.getByRole('button', { name: 'Month: Thawmonth. Change' }));
    const months = within(await screen.findByRole('dialog', { name: /Month$/ }));
    expect(months.getAllByRole('radio').map((r) => r.textContent)).toEqual([expect.stringMatching(/^Thawmonth/), expect.stringMatching(/^Reedmonth/), expect.stringMatching(/^Highsun/)]);
    await user.click(months.getByRole('radio', { name: /^Highsun/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Month$/ })).toBeNull());
    expect(form.getByRole('button', { name: 'Month: Highsun. Change' })).toBeTruthy();
    await user.clear(form.getByLabelText('Day'));
    await user.type(form.getByLabelText('Day'), '3');
    await user.clear(form.getByLabelText('Hour'));
    await user.type(form.getByLabelText('Hour'), '7');
    await user.click(form.getByRole('button', { name: 'Set the date' }));
    await waitFor(() => expect(settingsOf(campaign).calendarStart).toEqual({ month: 3, day: 3 }));
    expect(settingsOf(campaign).startTime).toEqual({ hour: 7, minute: 0 });
    expect(clock().seconds).toBe(7 * 3600);
    expect(document.querySelector('.toast')).toBeNull();
    const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
    expect((await undoNewestFromLog(world, asGm, campaign, 'time.start')).ok).toBe(true);
    expect((await undoNewestFromLog(world, asGm, campaign, 'campaign.update')).ok).toBe(true);
    await waitFor(() => expect(settingsOf(campaign)?.calendarStart).toBeUndefined());
    await waitFor(() => expect(clock().seconds).toBe(0));
  });
});

// The first day's start time (B13; g1's scope check, ruled 2026-11-01, option A): the GM sets it in Rules for this
// campaign; it moves a clock that hasn't moved yet (Day 1, no expedition, no advances), logged; once the clock has
// moved, it only shows, and the time changes with Advance time. No display offset.
describe('the start time (B13, ruled 2026-11-01)', () => {
  const settingsOf = (campaign: string) => world.tables.campaigns.find((c) => c.id === campaign)!.settings as Record<string, unknown>;

  async function openTimeGroup(gm: string) {
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    await user.click(await screen.findByRole('button', { name: /^Time and calendar, Starts at 06:00 \(the default\)$/ }));
    return user;
  }

  it('without a calendar the Time and calendar group still shows, offering the default 06:00; setting it moves the unmoved clock there, in one Simple log line', async () => {
    const { gm, campaign, clock } = table();
    const user = await openTimeGroup(gm);
    expect(screen.queryByRole('heading', { name: 'Calendar start' })).toBeNull();
    expect((screen.getByLabelText('Hour') as HTMLInputElement).value).toBe('6');
    await user.clear(screen.getByLabelText('Hour'));
    await user.type(screen.getByLabelText('Hour'), '7');
    await user.clear(screen.getByLabelText('Minute'));
    await user.type(screen.getByLabelText('Minute'), '30');
    await user.click(screen.getByRole('button', { name: 'Set start time' }));
    await waitFor(() => expect(clock().seconds).toBe(7 * 3600 + 30 * 60));
    expect(settingsOf(campaign).startTime).toEqual({ hour: 7, minute: 30 });
    expect(await screen.findByRole('button', { name: /^Time and calendar, Starts at 07:30$/ })).toBeTruthy();
    // One change: the setting and the clock under the one command, logged Simple.
    const logged = world.tables.events.filter((e) => e.type === 'time.start');
    expect(logged.map((e) => e.target_table).sort()).toEqual(['campaign_clocks', 'campaigns']);
    expect(logged.every((e) => e.level === 'simple')).toBe(true);
  });

  // The scope check (ruled 2026-11-01, A): the GM's strip offers a quiet Set start time › while the clock hasn't moved.
  // Purpose (st-2, superseding the quiet "Set start time ›" link): with no calendar, while the clock hasn't moved the
  // date in the Menu bar, "Day 1. Set the date" (gpp-3), is itself the tap that opens the same start-time form and
  // command, with no toast and the log's Undo (92-7; #1342); it goes once the clock moves.
  it("the GM's date in the Menu bar offers the start time while the clock hasn't moved: the same form and command, no toast, the log's Undo; it goes once the clock moves", async () => {
    const { gm, campaign, clock } = table();
    inTown(campaign);
    const user = await openGmScene(gm);
    expect(screen.queryByRole('button', { name: 'Set start time ›' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Day 1. Set the date' }));
    const form = within(await screen.findByRole('dialog', { name: 'Set the time' }));
    expect((form.getByLabelText('Hour') as HTMLInputElement).value).toBe('06');
    await user.clear(form.getByLabelText('Minute'));
    await user.type(form.getByLabelText('Minute'), '30');
    await user.click(form.getByRole('button', { name: 'Set the time' }));
    await waitFor(() => expect(clock().seconds).toBe(6 * 3600 + 30 * 60));
    expect(settingsOf(campaign).startTime).toEqual({ hour: 6, minute: 30 });
    expect(world.tables.events.filter((e) => e.type === 'time.start').map((e) => e.target_table).sort()).toEqual(['campaign_clocks', 'campaigns']);
    // No toast; the log's Undo puts the clock back.
    expect(document.querySelector('.toast')).toBeNull();
    expect((await undoNewestFromLog(world, { id: gm, roles: { [campaign]: 'gm' } }, campaign, 'time.start')).ok).toBe(true);
    await waitFor(() => expect(clock().seconds).toBe(0));
    // Once the clock moves (the town's step is ten minutes), the tap goes.
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await user.click(await screen.findByRole('button', { name: 'Advance time' }));
    await waitFor(() => expect(clock().seconds).toBe(600));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Set the date/ })).toBeNull());
  });

  // Purpose (#873's review): with no start time saved, the sheet shows the default 06:00 while the clock stands at
  // 00:00; saving the sheet untouched saves that hour and puts the clock there.
  it('Set the time saved untouched, with no start time saved, puts the clock at the default 06:00', async () => {
    const { gm, campaign, clock } = table();
    inTown(campaign);
    const user = await openGmScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Day 1. Set the date' }));
    const form = within(await screen.findByRole('dialog', { name: 'Set the time' }));
    expect((form.getByLabelText('Hour') as HTMLInputElement).value).toBe('06');
    await user.click(form.getByRole('button', { name: 'Set the time' }));
    await waitFor(() => expect(clock().seconds).toBe(6 * 3600));
    expect(settingsOf(campaign).startTime).toEqual({ hour: 6, minute: 0 });
  });

  // Purpose (#2381, the standard look): each number is stepped as well as typed. The hour and the minute go round, the
  // minute five at a time; a day at its month's first or last day stays, and says why.
  it('Set the date steps the day, the hour and the minute; the time goes round, and the day says its limits', async () => {
    const { gm, campaign, clock } = table();
    withCalendar(campaign, gm);
    inTown(campaign);
    const user = await openGmScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Day 1. Set the date' }));
    const form = within(await screen.findByRole('dialog', { name: /Set the date$/ }));
    const at = (name: string) => (form.getByLabelText(name) as HTMLInputElement).value;
    await user.click(form.getByRole('button', { name: 'Lower Day' }));
    expect(await screen.findByText(/^Thawmonth has days 1 to \d+$/)).toBeTruthy();
    expect(at('Day')).toBe('1');
    await user.keyboard('{Escape}');
    await user.click(form.getByRole('button', { name: 'Raise Day' }));
    expect(at('Day')).toBe('2');
    await user.click(form.getByRole('button', { name: 'Lower Minute' }));
    expect(at('Minute')).toBe('55');
    await user.click(form.getByRole('button', { name: 'Raise Minute' }));
    expect(at('Minute')).toBe('00');
    await user.clear(form.getByLabelText('Hour'));
    await user.type(form.getByLabelText('Hour'), '23');
    await user.click(form.getByRole('button', { name: 'Raise Hour' }));
    expect(at('Hour')).toBe('00');
    await user.click(form.getByRole('button', { name: 'Lower Hour' }));
    expect(at('Hour')).toBe('23');
    await user.click(form.getByRole('button', { name: 'Set the date' }));
    await waitFor(() => expect(settingsOf(campaign).calendarStart).toEqual({ month: 1, day: 2 }));
    expect(clock().seconds).toBe(23 * 3600);
  });

  it("players never see Set start time ›", async () => {
    const { sam } = table();
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    expect(await screen.findByRole('heading', { name: 'No session yet' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Set start time ›' })).toBeNull();
  });

  it('says what is wrong with a time that does not fit the day, and moves nothing', async () => {
    const { gm, clock } = table();
    const user = await openTimeGroup(gm);
    await user.clear(screen.getByLabelText('Hour'));
    await user.type(screen.getByLabelText('Hour'), '24');
    await user.click(screen.getByRole('button', { name: 'Set start time' }));
    expect(await screen.findByText('The hour is a whole number from 0 to 23.')).toBeTruthy();
    expect(clock().seconds).toBe(0);
  });

  it('once the clock has moved (an expedition started), the start time only shows and points to Advance time', async () => {
    const { gm, campaign } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    cleanup();
    await openTimeGroup(gm);
    expect(await screen.findByText(/^The first day started at 06:00\./)).toBeTruthy();
    // #1133 R4-7: the way to change the time sits behind the start time's ⓘ, not on the face.
    expect(screen.queryByText(/To change the time, use Advance time on Scene\./)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About Start time' }));
    expect(within(await screen.findByRole('dialog', { name: 'Start time' })).getByText(/To change the time, use Advance time on Scene\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Set start time' })).toBeNull();
    expect(screen.queryByLabelText('Hour')).toBeNull();
    expect(settingsOf(campaign)?.startTime).toBeUndefined();

  });

  it('an advance of the clock in Downtime counts as a move too, and its undo makes the clock unmoved again', async () => {
    const { gm, clock } = table();
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await user.click(await nextStep('Next day'));
    await waitFor(() => expect(clock().seconds).toBe(86400));
    // The strip has no Undo of its own (st-1): the toast of the day passed carries it.
    await user.click(await toastUndo('1 day passed'));
    await waitFor(() => expect(clock().seconds).toBe(0));
    cleanup();
    await openTimeGroup(gm);
    expect(await screen.findByRole('button', { name: 'Set start time' })).toBeTruthy();
  });
});

// A heal or damage by one rule (FX3-13, #835): the full rest's Damage or heal pad takes bonus hit points first, as the
// HP box does (pp-32).
// The Scene's header (scene-build SB2; #1670; 97-G2, 97-G40, 97-P3), the GM's and a player's.
// Seam 2: SceneTime inside GmCampaign, as the GM sees and taps it.
describe("the Scene's header: the session, the day and the ⋯ (#1670)", () => {
  /** The words of the header's two places, left and right. */
  const session = () => document.querySelector('.top-row .scene-bar__session')?.textContent ?? null;
  const day = () => document.querySelector('.top-row .scene-bar__date')?.textContent ?? null;

  // Purpose (SB2): during an expedition the ⋯ is the header's, and nothing of the band is left on the page: no facts row,
  // no sequence of play, no quick actions and no fold mark.
  it('holds the ⋯ in the header during an expedition; no facts, no strip and no quick actions on the page', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm, { month: 2, day: 14 });
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    // The step is behind the page's Move on tile (#1669).
    expect(await nextStep('Next day')).toBeTruthy();
    expect(strip().queryByRole('button', { name: 'Next day' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Time options' }).closest('.top-row')).not.toBeNull();
    expect(screen.queryByRole('group', { name: 'Quick actions' })).toBeNull();
    expect(strip().queryByRole('group', { name: 'Scene facts' })).toBeNull();
    expect(strip().queryByRole('group', { name: 'Sequence of play' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toBeNull();
  });

  // Purpose (SB2; FX2-14): the session stands in the header, and its "Session 1" still opens the session's number; on the
  // Players section the header has neither the session nor the day.
  it('puts the session in the header, "Session N" opening the number, on the Scene only', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm, { month: 2, day: 14 });
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    const number = await screen.findByRole('button', { name: 'Session 1. Change the number' });
    expect(session()).toBe('Session 1');
    await user.click(number);
    expect(await screen.findByRole('dialog', { name: 'Session number' })).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Session number' })).getByRole('button', { name: 'Close' }));
    await openTab(user, 'Players');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Session 1. Change the number' })).toBeNull());
    expect(day()).toBeNull();
  });

  // Purpose (SB2; 97-G2): the header's date is "Day 1, 14 Reedmonth", its season said to a screen reader and drawn
  // nowhere; a method that counts days adds no turn to the session; no light stands beside the date.
  it('puts "Day N, <date>" in the header, with no season icon, no light and no turn in a method that counts days', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm, { month: 2, day: 14 });
    const user = await openGmScene(gm);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Wading, day 1' });
    await waitFor(() => expect(day()).toBe('Day 1, 14 Reedmonth, spring'));
    expect(document.querySelector('.scene-bar__date svg')).toBeNull();
    expect(session()).toBe('Session 1');
    expect(strip().queryByText(/Reedmonth/)).toBeNull();
    expect(screen.queryByText(/No light/)).toBeNull();
  });

  // Purpose (st-2, gpp-3): while the date is unset the Menu bar's date is the one tap that opens Set the date.
  it('opens Set the date from the Menu bar while the date is unset', async () => {
    const { gm, campaign } = table();
    withCalendar(campaign, gm);
    addPastExpedition(world, campaign);
    const user = await openGmScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Day 1. Set the date' }));
    expect(await screen.findByRole('dialog', { name: /Set the date$/ })).toBeTruthy();
  });

  // Purpose (SB2; 97-P3): a player's header reads as the GM's, the session and the day, as plain words with no tap.
  it("a player's header holds the session and the day, with no tap on either", async () => {
    const { gm, sam, campaign } = table();
    withCalendar(campaign, gm, { month: 2, day: 14 });
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    await waitFor(() => expect(day()).toBe('Day 1, 14 Reedmonth, spring'));
    expect(session()).toBe('Session 1');
    expect(document.querySelector('.scene-bar__session button, .scene-bar__date button, button.scene-bar__date')).toBeNull();
  });
});

describe("the full rest's Damage or heal pad (FX3-13)", () => {
  // Purpose: damage from the pad takes the character's bonus hit points first and only the rest from hit points; the
  // row shows it, with no toast (92-7; #1342).
  it('damage takes bonus hit points first, with no toast', async () => {
    const { gm, wren } = restTable();
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { bonus_hp: 3, bonus_hp_source: { name: 'Bark hide' }, bonus_hp_until_rest: false, bonus_hp_ends_at: null });
    const user = await openRestPrompt(gm);
    await user.click(within(await screen.findByRole('dialog', { name: "A night's rest" })).getByRole('button', { name: 'Apply rest' }));
    await user.click(await screen.findByRole('button', { name: 'Heal Wren' }));
    const pad = within(screen.getByRole('dialog', { name: 'Damage or heal' }));
    await user.click(pad.getByRole('button', { name: 'Damage' }));
    await user.click(pad.getByRole('button', { name: '+1' }));
    await user.click(pad.getByRole('button', { name: 'Take 2 damage' }));
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === wren)!.hp_current).toBe(5));
    const row = world.tables.actors.find((a) => a.id === wren)!;
    expect([row.hp_current, row.bonus_hp]).toEqual([5, 1]);
    expect(screen.queryByText('Took 2 damage, HP 5')).toBeNull();
  });
});
