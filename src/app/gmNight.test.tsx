// @vitest-environment jsdom
// A night's rest on the GM's Scene (scene-build SB26, #1805; page 97, 97-G95 to 97-G99), clicked through against the
// stand-in database. Invented characters, way of exploring and condition. The tests, purpose first:
//   - "Sleep" opens the night: the clock stays, and every tap that would move the group says why it waits; ✕ puts the
//     night away.
//   - The GM sets the hour the night ends (#2424), from an hour of rest to a day.
//   - A quiet night is one tap: the clock goes to the night's end with the setting's healing, and the log's Undo gives
//     the night back whole.
//   - An encounter breaks the night: the page's Encounter opens; with it over the GM taps who slept well, and the
//     setting's harm goes to the others alone.
//   - The GM says which effects "until rest" of a bad sleeper end (#2425); a good night ends the setting's tiredness, only
//     where the setting says so.
//   - Where the setting's sleepers roll, a quiet night asks first, with every circle on.
//   - Where a spell may fail after a watch (#2426), each caster is asked if they stood one, and the rule stands under the
//     night's lines; nothing of it where the setting lacks the rule.
//   - Nobody to ask: one tap to the morning. The camp has its own night. A party that can't be read has no morning.
//   - What the night holds looks inactive (#2424, #2466): Next turn, the way on, four rows of the ⋯ menu, the group buttons.
//   - In a split party the other group plays on. With no rest rule the sheet has the night alone.
import { act, cleanup, render,screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { dismissEncounter, loadWaitingEncounters } from '../modules/expedition/encounterPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { endAtSettlement } from '../testing/endExpedition.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { checkDueFor, GmSceneNowOffer, GmScenePageProvider, useGmScenePage, useGmScenePageEncounter, useGmScenePageGroup, useOfferSplit, type EncounterNow } from './gmScenePageNow.tsx';
import { PartyGroups } from './PartyGroups.tsx';
import { RestLengthSheet } from './RestLengthSheet.tsx';
import { NIGHT_WORDS } from './restWords.ts';
import { SceneTime } from './SceneTime.tsx';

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
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const HOUR = 3600;
const HELD = 'End the night first.';
const SLEEP = { id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'note', note: 'Whoever sleeps the night through wakes stronger.', source: 'Fen Rules, page 12', onGoodRest: [{ heal: 1 }], onBadRest: [{ condition: 'weary' }] };

/** Wren and Ash on an expedition, both hurt, at midnight: a night is eight hours. `sleep`: the setting's sleep step. `singer`: Wren casts spells. */
async function table({ sleep = SLEEP as object | null, rest = true, check = false, quick = false, singer = false } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  for (const id of [wren, ash]) Object.assign(world.tables.actors.find((a) => a.id === id)!, { hp_current: 2, hp_max: 6 });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const creep = {
    id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: {},
    ...(rest ? { rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary', note: 'Sit a turn in every three.', source: 'Fen Rules, page 9' } } : {}),
    ...(sleep ? { camp: { procedure: [sleep], ...(quick ? { quick: { option: 'quick-camp' } } : {}) } } : {}),
    ...(check ? { procedure: [{ id: 'wander', name: 'Prowlers', icon: 'encounter', kind: 'check', checkId: 'prowl' }], checks: [{ id: 'prowl', name: 'Prowlers', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } }] } : {}),
  };
  entry('rulesSet', 'fen-rules', 'Fen rules', { exploration: { modes: [creep] } });
  entry('condition', 'weary', 'Weary', { stacks: true, notes: 'Slow and sore.' });
  if (quick) entry('option', 'quick-camp', 'Quick camp', {});
  if (singer) {
    entry('class', 'reed-singer', 'Reed singer', { spellcasting: { listId: 'reed-songs', type: 'book', fromLevel: 1 }, progression: [{ level: 1, spellSlots: [1] }] });
    entry('hook', 'reed-slots', 'reed-slots', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['spellSlots'] });
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, classes: [{ classRef: 'reed-singer', level: 1, xp: 0 }] });
  }
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: quick ? { 'quick-camp': 'on' } : {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  for (const [name, args] of [['start_session', { campaign }], ['start_expedition', { campaign, mode_id: 'creep' }]] as const) {
    const { error } = await world.db.rpc(name as never, args as never);
    if (error) throw new Error((error as { message: string }).message);
  }
  return { gm, campaign, wren, ash, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
}
type Table = Awaited<ReturnType<typeof table>>;

const nothing = () => undefined;
/** The page a group's Scene stands on, as far as the night goes: its notices, its Encounter and Split party taps, and whose check is due. */
function Page({ group, onEncounter, onSplit }: { group: number; onEncounter: () => void; onSplit: () => void }) {
  useGmScenePageGroup(group);
  useGmScenePageEncounter(onEncounter);
  useOfferSplit(onSplit);
  const checks = useGmScenePage()?.now?.checks ?? [];
  return (
    <>
      <GmNoticeTiles />
      <p>Check due: {[1, 2].filter((n) => checkDueFor(checks, n) !== null).join(', ') || 'none'}</p>
    </>
  );
}

function scene(t: Table, { group = 1, onEncounter = nothing as () => void, onSplit = nothing as () => void } = {}) {
  cleanup();
  world.signInAs(t.gm);
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.user} campaignId={t.campaign}>
        <GmNoticesProvider>
          <GmScenePageProvider>
            <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
            <Page group={group} onEncounter={onEncounter} onSplit={onSplit} />
          </GmScenePageProvider>
        </GmNoticesProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}
type User = ReturnType<typeof userEvent.setup>;

const menu = async (user: User, name: string | RegExp) => {
  await user.click(await screen.findByRole('button', { name: 'Time options' }));
  await user.click(within(document.querySelector<HTMLElement>('.more-menu__panel')!).getByRole('button', { name }));
};
const startSleep = async (user: User) => {
  await menu(user, 'Rest');
  const sheet = within(await screen.findByRole('dialog', { name: 'Rest' }));
  await user.click(sheet.getByRole('radio', { name: /^Sleep/ }));
  await user.click(sheet.getByRole('button', { name: 'Rest' }));
};
const tile = async (name: string) => within(await screen.findByRole('group', { name }));
const NIGHT = 'Party rests until 08:00';
const seconds = (t: Table) => world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!.seconds;
const hp = (t: Table) => [t.wren, t.ash].map((id) => world.tables.actors.find((a) => a.id === id)!.hp_current);
const weary = (t: Table) => [t.wren, t.ash].map((id) => world.tables.character_statuses.some((s) => s.actor_id === id && s.condition_id === 'weary' && s.ended_at === null && !s.undone));
const openNights = () => world.tables.group_nights.filter((n) => n.closed === null && !n.undone);
const moves = () => world.tables.events.filter((e) => e.type === 'clock.advance').length;

describe('a sleep (97-G98, 97-G95)', () => {
  // Purpose (SB26): the button opens the night and moves no time; while it stands, Next turn, Camp, Rest, End expedition,
  // Split party and Advance time change nothing and say the same words; ✕ puts it away with nothing given, and Next turn
  // and Split party work again.
  it('opens the night with the clock still, holds what would move the group, and ✕ puts it away', async () => {
    const t = await table();
    const onSplit = vi.fn();
    const user = scene(t, { onSplit });
    await startSleep(user);
    const night = await tile(NIGHT);
    expect(openNights()).toMatchObject([{ group_number: 1, ends_at: 8 * HOUR }]);
    expect(seconds(t)).toBe(0);
    expect(night.getByRole('button', { name: 'Night’s rest rule' })).toBeTruthy();

    const held = async (tap: () => Promise<unknown>) => {
      await tap();
      expect(await screen.findByText(HELD)).toBeTruthy();
      // A button still on screen has its reason beside it, which any tap closes; one from the ⋯ has a sheet.
      const sheet = screen.queryByRole('dialog', { name: HELD });
      await user.click(sheet ? within(sheet).getByRole('button', { name: /close/i }) : screen.getByRole('heading', { name: /turn 1/ }));
      await waitFor(() => expect(screen.queryByText(HELD)).toBeNull());
    };
    await held(() => user.click(screen.getByRole('button', { name: 'Next turn' })));
    await held(() => menu(user, 'Camp'));
    await held(() => menu(user, 'Rest'));
    await held(() => menu(user, 'Split party'));
    await held(() => menu(user, /^End expedition/));
    // Advance time's sheet stays, with the reason at its button, also when something else on the screen changes: a sheet
    // that closed took the reason with it, unread.
    await menu(user, /^Advance time/);
    const advance = within(await screen.findByRole('dialog', { name: 'Advance time' }));
    await user.click(advance.getByRole('button', { name: /^Advance/ }));
    expect(await screen.findByText(HELD)).toBeTruthy();
    await act(async () => document.body.appendChild(document.createElement('i')).remove());
    expect(screen.getByText(HELD)).toBeTruthy();
    // A tap on the same button puts the reason away; it still works: the next one says why again (hard rule 10).
    await user.click(advance.getByRole('button', { name: /^Advance/ }));
    await waitFor(() => expect(screen.queryByText(HELD)).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Advance time' })).toBeTruthy();
    await user.click(advance.getByRole('button', { name: /^Advance/ }));
    expect(await screen.findByText(HELD)).toBeTruthy();
    // One tap on the sheet's ✕ closes the reason and the sheet (#2755).
    await user.click(advance.getByRole('button', { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Advance time' })).toBeNull());
    expect(screen.queryByText(HELD)).toBeNull();
    expect(seconds(t)).toBe(0);
    expect(world.tables.expeditions.every((e) => e.ended_at === null)).toBe(true);
    expect(onSplit).not.toHaveBeenCalled();

    await user.click(night.getByRole('button', { name: `Close: ${NIGHT}` }));
    await waitFor(() => expect(screen.queryByRole('group', { name: NIGHT })).toBeNull());
    expect([hp(t), weary(t), seconds(t)]).toEqual([[2, 2], [false, false], 0]);
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(seconds(t)).toBe(600));
    await menu(user, 'Split party');
    expect(onSplit).toHaveBeenCalledOnce();
  });

  // Purpose (#2424): the GM sets the hour in the sheet, and the length beside it follows. The clock, a light and a
  // status with a time all go to that hour and no further, and one Undo from the log takes the night back.
  it('ends at the hour the GM sets, with what runs on the clock, and one Undo', async () => {
    const t = await table();
    const status = async (name: string, hours: number) => {
      const { error } = await world.db.rpc('add_status' as never, { campaign: t.campaign, actors: [t.wren], status_name: name, stacking: false, timer_seconds: hours * HOUR, source: 'typed' } as never);
      if (error) throw new Error((error as { message: string }).message);
    };
    await status('Heron sight', 4);
    await status('Marsh luck', 6);
    const light = (id: string, hours: number) => ({
      id, actor_id: t.wren, campaign_id: t.campaign, line_id: null, type_id: 'lamp', name: id, lit_at: 0, burn_seconds: hours * HOUR, full_seconds: hours * HOUR, warn_seconds: 600,
      left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: null, spell_id: null, before_cast: null, version: 1,
    });
    world.tables.character_lights.push(light('Short lamp', 4), light('Long lamp', 6));
    const running = () => [
      ...world.tables.character_statuses.filter((s) => s.ended_at === null && !s.undone).map((s) => String(s.name)),
      ...world.tables.character_lights.filter((l) => l.lit_at !== null).map((l) => String(l.name)),
    ];
    const all = ['Heron sight', 'Marsh luck', 'Short lamp', 'Long lamp'];
    expect(running()).toEqual(all);
    const user = scene(t);
    await menu(user, 'Rest');
    const sheet = within(await screen.findByRole('dialog', { name: 'Rest' }));
    expect(sheet.queryByText('Rest until')).toBeNull();
    await user.click(sheet.getByRole('radio', { name: /^Sleep 8 hours/ }));
    expect(sheet.getByText('08:00')).toBeTruthy();
    for (let tap = 0; tap < 3; tap += 1) await user.click(sheet.getByRole('button', { name: 'Less hours of rest' }));
    expect(sheet.getByText('05:00')).toBeTruthy();
    expect(sheet.getByRole('radio', { name: /^Sleep 5 hours/ })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Rest' }));
    await user.click((await tile('Party rests until 05:00')).getByRole('button', { name: 'Quiet night' }));
    await waitFor(() => expect(seconds(t)).toBe(5 * HOUR));
    await waitFor(() => expect(running()).toEqual(['Marsh luck', 'Long lamp']));
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'night.end')).ok).toBe(true);
    expect(await tile('Party rests until 05:00')).toBeTruthy();
    expect([seconds(t), running().sort()]).toEqual([0, all.sort()]);
  });

  // Purpose (#2424; hard rule 10): − stops at an hour of rest and + at a day, and each says why; the hour stays.
  it('stops at an hour of rest and at a day, and says why', async () => {
    const user = scene(await table());
    await menu(user, 'Rest');
    const sheet = within(await screen.findByRole('dialog', { name: 'Rest' }));
    await user.click(sheet.getByRole('radio', { name: /^Sleep/ }));
    const taps = async (name: string, times: number) => {
      for (let tap = 0; tap < times; tap += 1) await user.click(sheet.getByRole('button', { name }));
    };
    await taps('Less hours of rest', 7);
    expect(screen.queryByText('1 hour at least.')).toBeNull();
    await taps('Less hours of rest', 1);
    expect(await screen.findByText('1 hour at least.')).toBeTruthy();
    expect(sheet.getByText('01:00')).toBeTruthy();
    // The first tap closes the reason and adds its hour too (#2755).
    await taps('More hours of rest', 1);
    expect(screen.queryByText('1 hour at least.')).toBeNull();
    expect(sheet.getByText('02:00')).toBeTruthy();
    await taps('More hours of rest', 23);
    expect(await screen.findByText('24 hours at most.')).toBeTruthy();
    expect(sheet.getByRole('radio', { name: /^Sleep 1 day/ })).toBeTruthy();
  });

  // Purpose (#2424): a clock without hours has no hour to set: no line, and the button starts the night as it did.
  it('has no hour to set on a clock without hours', async () => {
    const onGo = vi.fn();
    render(<RestLengthSheet choices={[{ length: 'morning', name: 'Sleep', words: '', rule: null }]} button="Rest" waking={() => null} onGo={onGo} onClose={nothing} />);
    expect(screen.queryByText('Rest until')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Rest' }));
    expect(onGo.mock.calls).toEqual([['morning']]);
  });

  // Purpose (#2424): another device began this group's night a moment ago, which this one has not read. The database
  // refuses the second night, and the Scene says it in its own words, with no "until morning".
  it('says that the party rests already, in the Scene’s words', async () => {
    const t = await table();
    const user = scene(t);
    await screen.findByRole('button', { name: 'Next turn' });
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    const began = await world.db.rpc('start_night' as never, { campaign: t.campaign, party_group: 1, ends_at: 8 * HOUR } as never);
    if (began.error) throw new Error((began.error as { message: string }).message);
    await startSleep(user);
    expect(await screen.findByText('The party rests already.')).toBeTruthy();
    expect(openNights()).toHaveLength(1);
  });

  // Purpose: a way of exploring with no rest rule has the night alone in its sheet; the ⋯ still has Rest there.
  it('is the sheet’s one choice with no rest rule', async () => {
    const t = await table({ rest: false, sleep: null });
    const user = scene(t);
    await menu(user, 'Rest');
    const sheet = within(await screen.findByRole('dialog', { name: 'Rest' }));
    expect(sheet.getAllByRole('radio').map((r) => (r as HTMLInputElement).value)).toEqual(['morning']);
    expect(sheet.queryByText(/^Next\./)).toBeNull();
  });

  // Purpose (SB26): the camp gives its own morning, so with one open the night says so and does not start.
  it('is refused, with the reason, while the group has made camp', async () => {
    const t = await table();
    const { error } = await world.db.rpc('open_camp' as never, { campaign: t.campaign, group_number: 1, day: 0, quick: false, fire: null } as never);
    if (error) throw new Error((error as { message: string }).message);
    const user = scene(t);
    await startSleep(user);
    expect(await screen.findByText(/The party has made camp/)).toBeTruthy();
    expect(openNights()).toEqual([]);
  });
});

describe('a quiet night', () => {
  // Purpose (SB26): one tap ends it: the clock is at the night's end, everyone has the setting's healing, nobody its harm,
  // no toast stands, and the log's Undo gives back the clock, the hit points and the open night, whose tile shows again.
  it('is one tap to the morning, and the log’s Undo opens the night again', async () => {
    const t = await table();
    const user = scene(t);
    await startSleep(user);
    await user.click((await tile(NIGHT)).getByRole('button', { name: 'Quiet night' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect([hp(t), weary(t)]).toEqual([[3, 3], [false, false]]);
    await waitFor(() => expect(screen.queryByRole('group', { name: NIGHT })).toBeNull());
    expect(document.querySelector('.toast')).toBeNull();
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'night.end')).ok).toBe(true);
    expect(await tile(NIGHT)).toBeTruthy();
    expect([hp(t), seconds(t)]).toEqual([[2, 2], 0]);
  });

  // Purpose (nrs-12; 97-G99): where the setting's sleepers roll, the tap asks who failed, with every circle on; the one
  // tapped off gets the setting's harm and no healing.
  it('asks who failed where the setting’s sleepers roll', async () => {
    const t = await table({ sleep: { ...SLEEP, kind: 'roll' } });
    const user = scene(t);
    await startSleep(user);
    await user.click((await tile(NIGHT)).getByRole('button', { name: 'Quiet night' }));
    const quiet = await tile('A quiet night');
    expect(seconds(t)).toBe(0);
    const circles = within(await quiet.findByRole('group', { name: 'Who slept well?' })).getAllByRole('button');
    expect(circles.map((c) => c.getAttribute('aria-pressed'))).toEqual(['true', 'true']);
    expect(quiet.getByText('1 HP back.')).toBeTruthy();
    expect(quiet.getByText('Weary, slow and sore.')).toBeTruthy();
    await user.click(quiet.getByRole('button', { name: 'Ash' }));
    await user.click(quiet.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect([hp(t), weary(t)]).toEqual([[3, 2], [false, true]]);
  });

  // Purpose: a party that cannot be read as the night ends has no morning: nothing is given and no time passes.
  it('gives no morning when the party can’t be read', async () => {
    const t = await table();
    const user = scene(t);
    await startSleep(user);
    const night = await tile(NIGHT);
    const from = world.db.from.bind(world.db);
    const failed = { data: null, error: { message: 'Failed to fetch' } };
    const broken: object = new Proxy({}, { get: (_, key) => (key === 'then' ? (done: (v: unknown) => void) => done(failed) : () => broken) });
    vi.spyOn(world.db, 'from').mockImplementation(((name: string) => (name === 'actors' ? broken : from(name as never))) as never);
    await user.click(night.getByRole('button', { name: 'Quiet night' }));
    expect(await screen.findByText(/The party couldn’t be read/)).toBeTruthy();
    expect([seconds(t), moves(), openNights().length]).toEqual([0, 0, 1]);
  });
});

describe('a broken night (97-G96, 97-G97)', () => {
  // Purpose (SB26, nrs-2): Encounter breaks the night and opens the page's Encounter; no time passes. The tile then asks
  // who slept well with every circle off, and Morning gives each one their own.
  it('asks who slept well, nobody yet, and gives each their own', async () => {
    const t = await table();
    const onEncounter = vi.fn();
    const user = scene(t, { onEncounter });
    await startSleep(user);
    await user.click((await tile(NIGHT)).getByRole('button', { name: 'Encounter' }));
    await waitFor(() => expect(onEncounter).toHaveBeenCalledOnce());
    const broken = await tile('The night is broken');
    expect(seconds(t)).toBe(0);
    const circles = within(await broken.findByRole('group', { name: 'Who slept well?' }));
    expect(circles.getAllByRole('button').map((c) => c.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
    await user.click(circles.getByRole('button', { name: 'Wren' }));
    await user.click(broken.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect([hp(t), weary(t)]).toEqual([[3, 2], [false, true]]);
    await waitFor(() => expect(screen.queryByRole('group', { name: 'The night is broken' })).toBeNull());
  });

  // Purpose (#2425): under who slept well stands each bad sleeper's effect "until rest", with nothing picked. Morning with
  // one unanswered says why and changes nothing; then the one that stays is on and the one that ends is gone. A good
  // sleeper is not asked, and theirs ends. The line says how long the setting's tiredness lasts, and the next good night
  // ends it, though the setting's bad nights add up.
  it('asks which effects of a bad sleeper end, and a good night ends the tiredness', async () => {
    const t = await table();
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'weary')!.data as object, { untilGoodRest: true });
    const add = async (actor: string, name: string) => {
      const { error } = await world.db.rpc('add_status' as never, { campaign: t.campaign, actors: [actor], status_name: name, stacking: false, until_rest: true, source: 'typed' } as never);
      if (error) throw new Error((error as { message: string }).message);
    };
    await add(t.ash, 'Heron sight');
    await add(t.ash, 'Marsh luck');
    await add(t.wren, 'Reed song');
    const on = () => world.tables.character_statuses.filter((s) => s.ended_at === null && !s.undone).map((s) => s.name).sort();
    const user = scene(t);
    const breakIt = async (until: string) => {
      await startSleep(user);
      await user.click((await tile(until)).getByRole('button', { name: 'Encounter' }));
      return tile('The night is broken');
    };
    const broken = await breakIt(NIGHT);
    expect(await broken.findByText('Weary, slow and sore, until a good night’s rest.')).toBeTruthy();
    const rows = () => broken.queryAllByRole('group', { name: /^(Ash|Wren), / }).map((row) => row.getAttribute('aria-label'));
    expect(rows().sort()).toEqual(['Ash, Heron sight', 'Ash, Marsh luck', 'Wren, Reed song']);
    await user.click(broken.getByRole('button', { name: 'Wren' }));
    expect(rows()).toEqual(['Ash, Heron sight', 'Ash, Marsh luck']);
    const pick = (row: string, answer: string) => within(broken.getByRole('group', { name: row })).getByRole('button', { name: answer });
    expect(broken.queryAllByRole('button', { pressed: true }).map((b) => b.getAttribute('aria-label'))).toEqual(['Wren']);
    await user.click(pick('Ash, Heron sight', 'Stays'));
    await user.click(broken.getByRole('button', { name: 'Morning' }));
    expect(await screen.findByText('Say for each effect if it ends or stays.')).toBeTruthy();
    expect([seconds(t), on()]).toEqual([0, ['Heron sight', 'Marsh luck', 'Reed song']]);
    // The first tap closes the reason.
    await user.click(screen.getByRole('heading', { name: /turn 1/ }));
    await user.click(pick('Ash, Marsh luck', 'Ends'));
    await user.click(broken.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect(on()).toEqual(['Heron sight', 'Weary']);

    // The next night is broken too, and Ash sleeps well through it.
    const next = await breakIt('Party rests until 16:00');
    await user.click(await next.findByRole('button', { name: 'Ash' }));
    expect(next.queryByRole('group', { name: /^(Ash|Wren), / })).toBeNull();
    await user.click(next.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(16 * HOUR));
    // Wren slept badly this time.
    expect(world.tables.character_statuses.filter((s) => s.ended_at === null && !s.undone).map((s) => [s.actor_id, s.name])).toEqual([[t.wren, 'Weary']]);
  });

  // Purpose (#2462): an effect the book ends has no row, for a bad sleeper too, and the morning ends it; one the book leaves
  // open has a row with the book's words, unchanged, in the book's own bold; one typed by hand has the GM's own note.
  it('asks only what the book leaves open, with its words', async () => {
    const t = await table();
    const condition = (id: string, name: string, duration: object) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'condition', pack_entry_id: id, name, data: { id, name, duration } });
    condition('sight', 'Heron sight', { value: 1, unit: 'rest', text: 'The sight stays [[mark:b|until the traveler rests]].' });
    condition('luck', 'Marsh luck', { value: 1, unit: 'rest', night: 'ends', text: 'Gone by morning.' });
    const add = async (status_name: string, more: object) => {
      const { error } = await world.db.rpc('add_status' as never, { campaign: t.campaign, actors: [t.ash], status_name, stacking: false, until_rest: true, source: 'typed', ...more } as never);
      if (error) throw new Error((error as { message: string }).message);
    };
    await add('Heron sight', { condition_id: 'sight', source: 'condition' });
    await add('Marsh luck', { condition_id: 'luck', source: 'condition' });
    await add('Lamp blessing', { note: 'From the shrine keeper.' });
    const user = scene(t);
    await startSleep(user);
    await user.click((await tile(NIGHT)).getByRole('button', { name: 'Encounter' }));
    const broken = await tile('The night is broken');
    await broken.findByRole('group', { name: 'Ash, Heron sight' });
    const rows = [...document.querySelectorAll('.night__effect')].map((row) => [...row.querySelectorAll('p')].map((p) => p.textContent));
    expect(rows).toEqual([['Ash, Heron sight', 'The sight stays until the traveler rests.'], ['Ash, Lamp blessing', 'From the shrine keeper.']]);
    expect(screen.getByText('until the traveler rests').tagName).not.toBe('P');
    for (const name of ['Ash, Heron sight', 'Ash, Lamp blessing']) await user.click(within(broken.getByRole('group', { name })).getByRole('button', { name: 'Stays' }));
    await user.click(broken.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect(world.tables.character_statuses.filter((s) => s.actor_id === t.ash && s.ended_at === null && !s.undone).map((s) => s.name).sort()).toEqual(['Heron sight', 'Lamp blessing', 'Weary']);
  });

  // Purpose (tsr-29): a setting that does not say when its tiredness ends is not ended by a good night, and nothing is asked.
  it('leaves on the tiredness of a setting that does not say when it ends', async () => {
    const t = await table();
    const user = scene(t);
    await startSleep(user);
    await user.click((await tile(NIGHT)).getByRole('button', { name: 'Encounter' }));
    const broken = await tile('The night is broken');
    expect(await broken.findByText('Weary, slow and sore.')).toBeTruthy();
    await user.click(broken.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(weary(t)).toEqual([true, true]));
    await startSleep(user);
    await user.click((await tile('Party rests until 16:00')).getByRole('button', { name: 'Quiet night' }));
    await waitFor(() => expect(seconds(t)).toBe(16 * HOUR));
    expect(weary(t)).toEqual([true, true]);
    expect(screen.queryByText('Say for each effect if it ends or stays.')).toBeNull();
  });

  // Purpose (SB26, "one glow"): while the group has an encounter open the night's tile waits; once it is put away the
  // tile is there again.
  it('waits while the group has an encounter open', async () => {
    const t = await table();
    const expedition = world.tables.expeditions.at(-1)!.id;
    world.tables.check_results.push({
      id: 'check-1', campaign_id: t.campaign, expedition_id: expedition, check_key: 'check:mode:prowl', name: 'Prowlers', source: 'mode', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
      table_id: null, roll: null, row_text: null, secret: true, revealed: false, revealed_by_hand: false, created_by: t.gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z',
    });
    world.tables.waiting_encounters.push({
      id: 'waiting-1', campaign_id: t.campaign, expedition_id: expedition, check_result_id: 'check-1', watch: null, state: 'waiting', started_at: null,
      dismissed_at: null, created_by: t.gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z',
    });
    const began = await world.db.rpc('start_night' as never, { campaign: t.campaign, party_group: 1, ends_at: 8 * HOUR } as never);
    if (began.error) throw new Error((began.error as { message: string }).message);
    const user = scene(t);
    await user.click(await screen.findByRole('button', { name: 'Next turn' }));
    // The night is read: Next turn is held. Its tile is not there.
    expect(await screen.findByText(HELD)).toBeTruthy();
    expect(screen.queryByRole('group', { name: NIGHT })).toBeNull();
    const [card] = (await loadWaitingEncounters(world.db, t.campaign, String(expedition)))!;
    const { registry } = await import('./services.ts');
    expect((await runCommand(registry, world.db, t.user, dismissEncounter, { campaignId: t.campaign, encounter: card!.encounter })).ok).toBe(true);
    expect(await tile(NIGHT)).toBeTruthy();
  });

  // Purpose: with nobody the night does anything for, there is no question: Morning alone.
  it('has Morning alone where the night does nothing for anyone', async () => {
    const t = await table({ sleep: null });
    const user = scene(t);
    await startSleep(user);
    const night = await tile(NIGHT);
    // No rule on a night in this setting: no book icon either.
    expect(night.queryByRole('button', { name: /rule/ })).toBeNull();
    await user.click(night.getByRole('button', { name: 'Encounter' }));
    const broken = await tile('The night is broken');
    await user.click(await broken.findByRole('button', { name: 'Morning' }));
    expect(broken.queryByText('Who slept well?')).toBeNull();
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect(hp(t)).toEqual([2, 2]);
  });
});

describe('who stood watch (#2426)', () => {
  const WORDS = 'Roll 1d8 for each spell you cast. On a 1 it fizzles.';
  const RISKY = { ...SLEEP, spellRisk: { after: ['badRest', 'watch'], text: WORDS } };
  const STOOD = 'Who stood watch?';
  const risks = (t: Table) => [t.wren, t.ash].map((id) => world.tables.spell_risks.find((r) => r.actor_id === id)?.reason ?? null);
  const next = { quiet: 'Quiet night', broken: 'Encounter' } as const;
  const end = async (user: User, until: string, how: keyof typeof next) => {
    await startSleep(user);
    await user.click((await tile(until)).getByRole('button', { name: next[how] }));
    return tile(how === 'quiet' ? 'A quiet night' : 'The night is broken');
  };

  // Purpose: a quiet night asks each caster, and nobody else, if they stood watch, with nobody picked, and says the
  // setting's rule; the one picked slept well and has the risk; the next quiet night with no watch takes it away.
  it('asks the casters alone, and the next good night takes the risk away', async () => {
    const t = await table({ sleep: RISKY, singer: true });
    const user = scene(t);
    const quiet = await end(user, NIGHT, 'quiet');
    const watch = within(await quiet.findByRole('group', { name: STOOD }));
    expect(watch.getAllByRole('button').map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])).toEqual([['Wren', 'false']]);
    expect(within(quiet.getByRole('group', { name: 'Who slept well?' })).getAllByRole('button')).toHaveLength(2);
    expect(quiet.getByText('Slept badly or stood watch.').closest('p')!.textContent).toBe(`Slept badly or stood watch. ${WORDS}`);
    await user.click(watch.getByRole('button', { name: 'Wren' }));
    expect(watch.getByRole('button', { name: 'Wren' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(quiet.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect([risks(t), weary(t)]).toEqual([['watch', null], [false, false]]);

    const later = await end(user, 'Party rests until 16:00', 'quiet');
    // A new night begins with nobody on watch.
    expect(within(await later.findByRole('group', { name: STOOD })).getByRole('button', { name: 'Wren' }).getAttribute('aria-pressed')).toBe('false');
    await user.click(later.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(16 * HOUR));
    expect(risks(t)).toEqual([null, null]);
  });

  // Purpose: a caster who slept badly has the risk with no more taps, and one who casts nothing has none; the log's one
  // Undo of the night takes it away.
  it('a bad night gives the caster the risk, and one Undo takes it away', async () => {
    const t = await table({ sleep: RISKY, singer: true });
    const user = scene(t);
    const broken = await end(user, NIGHT, 'broken');
    await broken.findByRole('group', { name: STOOD });
    await user.click(broken.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    expect([risks(t), weary(t)]).toEqual([['badRest', null], [true, true]]);
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'night.end')).ok).toBe(true);
    expect([risks(t), weary(t)]).toEqual([[null, null], [false, false]]);
  });

  // Purpose: the setting without the rule, and the group with no caster, have a night as before: a quiet one is one tap,
  // a broken one has no row and no rule, and no risk is kept.
  it.each([
    ['a setting without the rule', { sleep: SLEEP, singer: true }],
    ['a group with no caster', { sleep: RISKY, singer: false }],
  ])('changes nothing for %s', async (_, given) => {
    const t = await table(given);
    const user = scene(t);
    await startSleep(user);
    await user.click((await tile(NIGHT)).getByRole('button', { name: 'Quiet night' }));
    await waitFor(() => expect(seconds(t)).toBe(8 * HOUR));
    const broken = await end(user, 'Party rests until 16:00', 'broken');
    await broken.findByRole('group', { name: 'Who slept well?' });
    expect(broken.queryByRole('group', { name: STOOD })).toBeNull();
    expect(broken.queryByText(/stood watch|fizzles/)).toBeNull();
    await user.click(broken.getByRole('button', { name: 'Morning' }));
    await waitFor(() => expect(seconds(t)).toBe(16 * HOUR));
    expect(world.tables.spell_risks).toEqual([]);
  });
});

describe("the sleeping group's page", () => {
  // Purpose (SB26): Move on, Change groups and Join up wait for the night on that group's page and say why; none of them
  // opens. The awake group's page has them as ever. (Split party is the ⋯ menu's row, held in the first test above.)
  it('holds Move on, Change groups and Join up', async () => {
    const t = await table();
    const page = async (asleep: number[]) => {
      cleanup();
      world.signInAs(t.gm);
      render(
        <ToastHost>
          <GmNoticesProvider>
            <GmScenePageProvider>
              <GmSceneNowOffer now={{ weather: null, dark: [], lightsWait: [], step: null, checks: [], session: null, encounter: { words: '', die: null, tables: [], columnFor: () => null } as unknown as EncounterNow, nights: asleep, depart: false, town: null }} />
              <PartyGroups db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
            </GmScenePageProvider>
          </GmNoticesProvider>
        </ToastHost>,
      );
      return userEvent.setup();
    };
    const held = async (user: User, name: string) => {
      await user.click(await screen.findByRole('button', { name }));
      // Move on's tile holds the reason for a screen reader too, so the words said on the tap are those outside a button.
      expect(await screen.findByText((words, element) => words === HELD && !element?.closest('button')), name).toBeTruthy();
      expect(screen.queryByRole('dialog', { name: /^(Move on|Split|Join|Where)/ }), name).toBeNull();
    };
    await held(await page([1]), 'Move on');
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    await held(await page([1]), 'Change groups');
    await held(await page([1]), 'Join up');
    expect(world.tables.party_group_members.find((m) => m.actor_id === t.ash)?.group_number).toBe(2);
    const awake = await page([2]);
    await awake.click(await screen.findByRole('button', { name: 'Join up' }));
    await waitFor(() => expect(world.tables.party_group_members.find((m) => m.actor_id === t.ash)?.group_number).toBe(1));
    expect(screen.queryByText(HELD)).toBeNull();
  });
});

describe('what cannot run while the group sleeps', () => {
  // Purpose (Francis, 29 Dec 2026, #2424): the step and the way on look inactive on the sleeping group's page. Each stays
  // a button that the keyboard reaches, a screen reader hears that it is unavailable and why, and a tap says why. With
  // nobody asleep they look and sound as ever.
  it('shows Next turn and the way on as inactive, with the reason', async () => {
    const t = await table();
    const page = async (nights: number[]) => {
      cleanup();
      world.signInAs(t.gm);
      render(
        <ToastHost>
          <GmNoticesProvider>
            <GmScenePageProvider>
              <GmSceneNowOffer now={{ weather: null, dark: [], lightsWait: [], step: 'Next turn', checks: [], session: null, encounter: { words: '', die: null, tables: [], columnFor: () => null } as unknown as EncounterNow, nights, depart: false, town: null }} />
              <PartyGroups db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
            </GmScenePageProvider>
          </GmNoticesProvider>
        </ToastHost>,
      );
      const row = within(await screen.findByRole('group', { name: 'Where to' }));
      return { user: userEvent.setup(), tiles: [await row.findByRole('button', { name: 'Next turn' }), await row.findByRole('button', { name: 'Set place' })] };
    };
    const asleep = await page([1]);
    for (const tile of asleep.tiles) {
      expect(tile.getAttribute('aria-disabled'), tile.textContent!).toBe('true');
      expect(document.getElementById(tile.getAttribute('aria-describedby')!)?.textContent).toBe(HELD);
      tile.focus();
      expect(document.activeElement).toBe(tile);
    }
    await asleep.user.click(asleep.tiles[1]!);
    expect(await screen.findByRole('dialog', { name: HELD })).toBeTruthy();
    const awake = await page([]);
    for (const tile of awake.tiles) expect([tile.getAttribute('aria-disabled'), tile.getAttribute('aria-describedby')], tile.textContent!).toEqual([null, null]);
  });

  /** The ⋯ menu's inactive rows, each with the reason a screen reader hears; the menu is closed again. */
  const inactiveRows = async (user: User): Promise<Record<string, string>> => {
    await user.click(await screen.findByRole('button', { name: 'Time options' }));
    const rows = within(document.querySelector<HTMLElement>('.more-menu__panel')!).getAllByRole('button');
    const found = rows.filter((row) => row.getAttribute('aria-disabled') === 'true').map((row) => [row.querySelector('[hidden]')!.previousSibling!.textContent!, document.getElementById(row.getAttribute('aria-describedby')!)!.textContent!]);
    await user.keyboard('{Escape}');
    return Object.fromEntries(found) as Record<string, string>;
  };

  // Purpose (#2466): in the ⋯ menu the four rows the night holds look inactive, with the reason; no other row does. The
  // look is gone before the night, after the morning and once the night is put away, and Undo of the night's end brings it back.
  it('shows the menu’s four held rows as inactive, from the night’s start to its end, and again with Undo', async () => {
    const t = await table();
    const user = scene(t);
    await screen.findByRole('button', { name: 'Next turn' });
    expect(await inactiveRows(user)).toEqual({});
    const four = { 'End expedition': HELD, Rest: HELD, Camp: HELD, 'Split party': HELD };
    await startSleep(user);
    await tile(NIGHT);
    expect(await inactiveRows(user)).toEqual(four);
    await user.click((await tile(NIGHT)).getByRole('button', { name: 'Quiet night' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: NIGHT })).toBeNull());
    expect(await inactiveRows(user)).toEqual({});
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'night.end')).ok).toBe(true);
    const night = await tile(NIGHT);
    expect(await inactiveRows(user)).toEqual(four);
    await user.click(night.getByRole('button', { name: `Close: ${NIGHT}` }));
    await waitFor(() => expect(screen.queryByRole('group', { name: NIGHT })).toBeNull());
    expect(await inactiveRows(user)).toEqual({});
  });

  // Purpose (#2466): on the awake group's page only End expedition looks inactive, and its reason names the sleepers and
  // their hour, as its tap does.
  it('shows only End expedition as inactive while another group sleeps', async () => {
    const t = await table();
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    await startSleep(scene(t));
    await tile('Group 1 rests until 08:00');
    const other = scene(t, { group: 2 });
    await screen.findByRole('button', { name: 'Next turn' });
    await waitFor(async () => expect(await inactiveRows(other)).toEqual({ 'End expedition': 'Group 1 rests until 08:00. End the night there first, or put it away.' }));
  });

  // Purpose (#2466): on a sleeping group's page Change groups and Join up look inactive together, and so does Change
  // groups alone, where no group is near enough to join; each says why to a screen reader and on a tap. On the awake
  // group's page none does.
  it.each([
    ['side by side', true, ['Change groups', 'Join up']],
    ['alone', false, ['Change groups']],
  ])('shows the group buttons as inactive: %s', async (_, near, names) => {
    const t = await table();
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    if (!near) {
      const loose = world.db as unknown as { rpc: (name: string, args: unknown) => unknown };
      const rpc = loose.rpc.bind(world.db);
      loose.rpc = (name, args) => (name === 'groups_meeting' ? Promise.resolve({ data: [{ group_number: 1, meets: 1 }, { group_number: 2, meets: 2 }], error: null }) : rpc(name, args));
    }
    const page = async (nights: number[]) => {
      cleanup();
      world.signInAs(t.gm);
      render(
        <ToastHost>
          <GmNoticesProvider>
            <GmScenePageProvider>
              <GmSceneNowOffer now={{ weather: null, dark: [], lightsWait: [], step: 'Next turn', checks: [], session: null, encounter: { words: '', die: null, tables: [], columnFor: () => null } as unknown as EncounterNow, nights, depart: false, town: null }} />
              <PartyGroups db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
            </GmScenePageProvider>
          </GmNoticesProvider>
        </ToastHost>,
      );
      await screen.findByRole('button', { name: 'Change groups' });
      return { user: userEvent.setup(), buttons: within(document.querySelector<HTMLElement>('.groups__actions')!).getAllByRole('button') };
    };
    const asleep = await page([1]);
    expect(asleep.buttons).toHaveLength(names.length);
    for (const [at, button] of asleep.buttons.entries()) {
      expect(screen.getByRole('button', { name: names[at]! })).toBe(button);
      expect([button.getAttribute('aria-disabled'), button.classList.contains('button--unavailable')], names[at]).toEqual(['true', true]);
      expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe(HELD);
    }
    await asleep.user.click(asleep.buttons.at(-1)!);
    expect(await screen.findByText((words, element) => words === HELD && !element?.closest('button'))).toBeTruthy();
    const awake = await page([2]);
    for (const button of awake.buttons) expect([button.getAttribute('aria-disabled'), button.getAttribute('aria-describedby'), button.classList.contains('button--unavailable')]).toEqual([null, null, false]);
  });
});

describe('two groups asleep, in words', () => {
  // Purpose (#2424): two groups with one hour share it; with two hours, or one this device has not read, none is said.
  it('says an hour only where it is everyone’s', () => {
    const named = (one: string | null, other: string | null) => NIGHT_WORDS.noCamp([{ name: 'Group 1', until: one }, { name: 'Group 2', until: other }]);
    expect(named('21:00', '21:00')).toBe('Group 1 and Group 2 rest until 21:00, so they make no camp.');
    expect(named('21:00', '05:00')).toBe('Group 1 and Group 2 rest, so they make no camp.');
    expect(named('21:00', null)).toBe('Group 1 and Group 2 rest, so they make no camp.');
  });
});

describe('a split party', () => {
  // Purpose (SB26): each group has a night of its own. With Group 1 asleep, Group 2's page shows no tile and its Next
  // turn moves the clock; Group 1's tile names the group.
  it('lets the other group play on', async () => {
    const t = await table();
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    const user = scene(t);
    await startSleep(user);
    expect(await tile('Group 1 rests until 08:00')).toBeTruthy();
    const other = scene(t, { group: 2 });
    await other.click(await screen.findByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(seconds(t)).toBe(600));
    expect(screen.queryByRole('group', { name: 'Group 1 rests until 08:00' })).toBeNull();
    expect(openNights()).toMatchObject([{ group_number: 1 }]);
  });

  // Purpose (final review of the Scene, C6): the expedition is every group's, so End expedition on the awake group's page waits for
  // the sleepers' night and names them, or they would get no morning; once that night is put away it ends.
  it('holds End expedition on the awake group’s page while the other group sleeps', async () => {
    const t = await table();
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    await startSleep(scene(t));
    expect(await tile('Group 1 rests until 08:00')).toBeTruthy();
    const other = scene(t, { group: 2 });
    await screen.findByRole('button', { name: 'Next turn' });
    await menu(other, 'End expedition');
    expect(await screen.findByText('Group 1 rests until 08:00. End the night there first, or put it away.')).toBeTruthy();
    expect(world.tables.expeditions[0]!.ended_at).toBeNull();
    world.tables.group_nights.forEach((n) => Object.assign(n, { closed: 'away' }));
    const free = scene(t, { group: 2 });
    await screen.findByRole('button', { name: 'Next turn' });
    await menu(free, 'End expedition');
    await endAtSettlement(free);
    await waitFor(() => expect(world.tables.expeditions[0]!.ended_at).not.toBeNull());
  });

  // Purpose (final review of the Scene): a group has one night, its camp's or its own, or it would get two mornings. Camp
  // from the awake group's page camps that group alone, leaves the sleepers' night as it was, and says who makes no camp;
  // the words stay where the setting's two ways to camp ask in a sheet, which closes with the tap.
  it.each([
    ['at once', false],
    ['from Quick camp’s sheet', true],
  ])('camps the awake group alone, and says the sleepers make no camp: %s', async (_, quick) => {
    const t = await table({ quick });
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    const began = await world.db.rpc('start_night' as never, { campaign: t.campaign, party_group: 1, ends_at: 8 * HOUR } as never);
    if (began.error) throw new Error((began.error as { message: string }).message);
    const user = scene(t, { group: 2 });
    // The Scene's reads behind Camp land first: a tap before that says so, and makes no camp.
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    await menu(user, 'Camp');
    if (quick) await user.click(await screen.findByRole('button', { name: 'Quick camp' }));
    expect(await screen.findByText('Group 1 rests until 08:00, so it makes no camp.')).toBeTruthy();
    await act(async () => new Promise((done) => setTimeout(done, 100)));
    expect(screen.getByText('Group 1 rests until 08:00, so it makes no camp.')).toBeTruthy();
    expect(world.tables.camps.map((c) => c.group_number)).toEqual([2]);
    expect(openNights()).toMatchObject([{ group_number: 1 }]);
  });

  // Purpose (#2191): another device began Group 1's night a moment ago, which this one has not read yet. Camp from Group 2's
  // page is refused for Group 1 by the database, and the words name Group 1, as End expedition's do; from Group 1's own
  // page they are the page's own words. This device does not know the hour, so none is said, nor the database's "until
  // morning" (#2424).
  it.each([
    [2, 'Group 1 rests. End the night there first, or put it away.'],
    [1, HELD],
  ])('says which group’s night refused the camp, from Group %s’s page', async (group, words) => {
    const t = await table();
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    const user = scene(t, { group });
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    const began = await world.db.rpc('start_night' as never, { campaign: t.campaign, party_group: 1, ends_at: 8 * HOUR } as never);
    if (began.error) throw new Error((began.error as { message: string }).message);
    await menu(user, 'Camp');
    expect(await screen.findByText(words)).toBeTruthy();
    expect(world.tables.camps.map((c) => c.group_number)).toEqual([2]);
  });

  // Purpose (SB26): while the others play past the third turn, when a rest falls due, the sleepers are not asked, and the
  // turn after puts the setting's harm on the awake group alone, which gave no answer.
  it('brings the sleepers no rest and no harm while the others play on', async () => {
    const t = await table();
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    const began = await world.db.rpc('start_night' as never, { campaign: t.campaign, party_group: 1, ends_at: 8 * HOUR } as never);
    if (began.error) throw new Error((began.error as { message: string }).message);
    const user = scene(t, { group: 2 });
    for (const turn of [1, 2, 3, 4]) {
      await user.click(await screen.findByRole('button', { name: 'Next turn' }));
      await waitFor(() => expect(seconds(t)).toBe(turn * 600));
    }
    await waitFor(() => expect(weary(t)).toEqual([false, true]));
    expect(openNights()).toMatchObject([{ group_number: 1 }]);
  });

  // Purpose (SB26, "its own checks fall due"): the hours that one group's morning passes are the awake group's too. Its
  // check of them is due on its page; the sleepers have none.
  it('leaves the awake group its check of the hours that pass', async () => {
    const t = await table({ check: true });
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    const user = scene(t);
    await startSleep(user);
    const night = await tile('Group 1 rests until 08:00');
    expect(screen.getByText('Check due: none')).toBeTruthy();
    await user.click(night.getByRole('button', { name: 'Quiet night' }));
    expect(await screen.findByText('Check due: 2')).toBeTruthy();
    expect(seconds(t)).toBe(8 * HOUR);
  });

  // Purpose (SB26): two groups asleep at once each have their own morning: the first moves the clock to the night's end,
  // the second moves no time, and both groups are healed.
  it('gives two sleeping groups a morning each', async () => {
    const t = await table();
    const split = await world.db.rpc('choose_party_group' as never, { actor: t.ash } as never);
    if (split.error) throw new Error((split.error as { message: string }).message);
    for (const group of [1, 2]) {
      const user = scene(t, { group });
      await startSleep(user);
      expect(await tile(`Group ${group} rests until 08:00`)).toBeTruthy();
    }
    for (const group of [1, 2]) {
      const user = scene(t, { group });
      await user.click((await tile(`Group ${group} rests until 08:00`)).getByRole('button', { name: 'Quiet night' }));
      await waitFor(() => expect(openNights()).toHaveLength(2 - group));
      expect(seconds(t)).toBe(8 * HOUR);
    }
    expect(hp(t)).toEqual([3, 3]);
  });
});
