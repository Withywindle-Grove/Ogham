// @vitest-environment jsdom
// The screens of a rest in a town (#2273, #2274; docs/specs/town.md, TWN11; L9; mockups M124 to M129, M145 and M146), drawn
// over the scenarios' own town (src/testing/scenarios/rests.ts, wakings.ts) on the stand-in. Invented names only. In plain
// words:
//   * L9: another player's screens hold nothing of who rests, wakes or heals;
//   * Rest here names each end, sends one rest for a double tap, and Undo takes it back; no full day, no room and a rest
//     under way each have their own look;
//   * the GM changes the end of a full day, or ends a rest by its circle; an end that is past is refused in a line by Save;
//   * waking: the night, the roll of the day's die and one Heal; at full hit points neither a roll nor a Heal;
//   * Prepare spells opens Memorise, and its ✕ makes the choice ready, also one whose save is still on its way;
//   * offline and a failed read say so, and change nothing.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { buyerOf } from '../testing/scenarios/buying.ts';
import { clockTo, DAY, dawn, HOUR, NOON } from '../testing/scenarios/dawns.ts';
import type { Inns } from '../testing/scenarios/inns.ts';
import { atBed, DAY_WORDS, gmRests, restFor, rests } from '../testing/scenarios/rests.ts';
import type { Who } from '../testing/scenarios/scenario.ts';
import { hpOf, hurt, spellsOf, waits, woken } from '../testing/scenarios/wakings.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmTownRests } from './GmTownRests.tsx';
import { NotRead } from './NotRead.tsx';
import { RestHere } from './RestHere.tsx';
import { endWords, loadGmTownRests, REST_HERE_WORDS } from './townRestRead.ts';
import { loadTownRest, RestingTile, WakingTile } from './TownRestTiles.tsx';
import { useOpenRead } from './useOpenRead.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let s: StandInWorld;
let m: Inns;

beforeEach(() => {
  forgetCampaignSetting();
  localStorage.clear();
  s = standInWorld();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const campaign = () => m.h.campaign.id;
/** The page's part that reads the tiles and draws them. */
function Tiles({ db, user }: { db: Db; user: CurrentUser }) {
  const { value, failed, again } = useOpenRead('tiles', () => loadTownRest(db, { userId: user.id, campaignId: campaign(), who: m.h.wren.id }));
  return (
    <main>
      {failed && <NotRead what="your rest" onRetry={again} />}
      {value && <p>Read</p>}
      {value?.resting && <RestingTile rest={value.resting} time={value.time} />}
      {value?.waking && <WakingTile db={db} user={user} campaignId={campaign()} character={buyerOf(m.h.wren)} waking={value.waking} time={value.time} onRefused={again} />}
    </main>
  );
}
/** The GM's pop-up reads the rows and draws them. */
function Rows({ db, user }: { db: Db; user: CurrentUser }) {
  const { value, again } = useOpenRead('rows', () => loadGmTownRests(db, { userId: user.id, campaignId: campaign(), townId: m.market.id }));
  return (
    <main>
      {value && <p>Read</p>}
      {value && <GmTownRests db={db} user={user} campaignId={campaign()} {...value} onRefused={again} />}
    </main>
  );
}
async function draw(who: Who, what: 'pop-up' | 'tiles' | 'rows') {
  const { db, user } = await s.signIn(who);
  const onClose = vi.fn();
  const page = render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={campaign()}>
        {what === 'pop-up' && <RestHere db={db} user={user} campaignId={campaign()} character={buyerOf(m.h.wren)} onClose={onClose} />}
        {what === 'tiles' && <Tiles db={db} user={user} />}
        {what === 'rows' && <Rows db={db} user={user} />}
      </CampaignLog>
    </ToastHost>,
  );
  return { ...page, onClose, user: userEvent.setup() };
}
const button = (name: RegExp | string) => screen.findByRole('button', { name });
/**
 * Every call of one name to the database from now on, each a moment on its way. `tooLate`: as if another device did the
 * same just before: the act stands, and the tap hears these words.
 */
function watchCalls(name: string, tooLate?: string) {
  const rpc = s.world.db.rpc.bind(s.world.db) as (called: string, args?: unknown) => unknown;
  const seen: unknown[] = [];
  Object.assign(s.world.db, {
    rpc: (called: string, args?: unknown) => {
      if (called !== name) return rpc(called, args);
      seen.push(args);
      const call = rpc(called, args) as PromiseLike<unknown>;
      const answered = call.then.bind(call);
      const hears = (done: (answer: unknown) => unknown) => (answer: unknown) => done(tooLate ? { data: null, error: { code: 'GR427', message: tooLate } } : answer);
      return Object.assign(call, { then: (done: (answer: unknown) => unknown, failed: () => unknown) => new Promise((resolve) => setTimeout(resolve, 60)).then(() => answered(hears(done), failed)) });
    },
  });
  return seen;
}
const goOffline = () => void vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
/** Wren reads spells from a book, two of the first level a day. */
function wrenCasts(play: Record<string, unknown> = {}) {
  const entry = (kind: string, id: string, data: Record<string, unknown>) => s.world.tables.library_entries.push({ id: `entry-${id}`, pack_id: m.h.packId, kind, pack_entry_id: id, name: String(data.name), data: { id, ...data } });
  entry('class', 'reed-reader', { name: 'Reed-reader', spellcasting: { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy' }, progression: [{ level: 1, spellSlots: [2] }] });
  entry('hook', 'fill-level', { name: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['spellSlots'] });
  entry('spell', 'mire-lamp', { name: 'Mire lamp', notes: 'A small green light.' });
  entry('spell', 'reed-hush', { name: 'Reed hush', notes: 'The marsh falls still.' });
  entry('spellList', 'fen-list', { name: 'Fen spells', levels: [{ level: 1, spells: ['mire-lamp', 'reed-hush'] }] });
  Object.assign(s.world.tables.actors.find((a) => a.id === m.h.wren.id)!, { classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }], spell_book: ['mire-lamp', 'reed-hush'] });
  s.world.tables.character_play.push({ actor_id: m.h.wren.id, campaign_id: campaign(), prepared: [{ spell: 'mire-lamp', level: 1 }], chosen: null, spells_cast: { '1:mire-lamp': 1 }, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true, ...play });
  forgetCampaignSetting();
}

describe('what another player reads of a rest (L9)', () => {
  // Purpose: the tiles and the pop-up, drawn for another character's player, hold nothing of a rest, a waking or a healing.
  it('is nothing: no tile, no end, no words', async () => {
    m = await woken(s.ctx, 2);
    await rests(s.ctx, m, 'day');
    const tiles = await draw('playerB', 'tiles');
    await screen.findByText('Read');
    expect(tiles.container.textContent).toBe('Read');
    cleanup();
    await draw('playerB', 'pop-up');
    await screen.findByText(REST_HERE_WORDS.noRoom);
    expect(document.body.textContent).not.toMatch(/until|dawn|day|HP/i);
    cleanup();
    const rows = await draw('playerB', 'rows');
    await screen.findByText('Read');
    expect(rows.container.textContent).toBe('Read');
  });
});

describe('Rest here', () => {
  // Purpose: each choice says when it ends; the book's words come with the full day; one tap rests, and Undo takes it back.
  it('names both ends, rests once for a double tap, and has Undo', async () => {
    m = await atBed(s.ctx);
    const { user, onClose } = await draw('playerA', 'pop-up');
    expect((await screen.findAllByRole('radio')).map((r) => r.closest('label')!.textContent)).toEqual(['Sleep Dawn, day 4', 'A full day Dawn, day 5']);
    expect(screen.queryByText(DAY_WORDS)).toBeNull();
    await user.click(screen.getByRole('radio', { name: /A full day/ }));
    expect(screen.getByText(DAY_WORDS)).toBeTruthy();
    const sent = watchCalls('rest_in_town');
    await user.dblClick(await button('Rest here'));
    await screen.findByText('You rest until dawn, day 5');
    expect([sent.length, onClose.mock.calls.length]).toEqual([1, 1]);
    expect(await restFor(s.ctx, 'playerA', m)).toMatchObject({ mine: { kind: 'day' } });
    await user.click(await button('Undo'));
    await waitFor(async () => expect((await restFor(s.ctx, 'playerA', m))!.mine).toBeNull());
  });

  // Purpose: a setting with no full day offers Sleep alone.
  it('offers no full day where the setting has none', async () => {
    m = await atBed(s.ctx, { fullDay: null });
    await draw('playerA', 'pop-up');
    expect((await screen.findAllByRole('radio')).map((r) => r.closest('label')!.textContent)).toEqual(['Sleep Dawn, day 4']);
  });

  // Purpose: with no room, or with a rest under way, the pop-up says so and has no button that rests.
  it.each([
    ['no room', false, REST_HERE_WORDS.noRoom],
    ['a rest under way', true, 'You rest until dawn, day 4.'],
  ])('has no button with %s', async (_what, room, words) => {
    m = await atBed(s.ctx, { room });
    if (room) await rests(s.ctx, m, 'sleep');
    await draw('playerA', 'pop-up');
    await screen.findByText(words);
    expect(screen.queryByRole('button', { name: 'Rest here' })).toBeNull();
  });

  // Purpose: a refusal says why and the pop-up then shows what is true now.
  it('says why a rest was refused, and reads again', async () => {
    m = await atBed(s.ctx);
    const { user, onClose } = await draw('playerA', 'pop-up');
    const go = await button('Rest here');
    watchCalls('rest_in_town', 'Wren is resting already. Nothing changed.');
    await user.click(go);
    await screen.findByText('Wren is resting already. Nothing changed.');
    await screen.findByText('You rest until dawn, day 4.');
    expect(onClose).not.toHaveBeenCalled();
  });

  // Purpose: offline a tap sends nothing and says when to rest; a read that fails has Try again.
  it('sends nothing offline, and a failed read can be tried again', async () => {
    m = await atBed(s.ctx);
    let fails = true;
    const rpc = s.world.db.rpc.bind(s.world.db) as (name: string, args?: unknown) => unknown;
    Object.assign(s.world.db, { rpc: (name: string, args?: unknown) => (fails && name === 'town_rest_for_players' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args)) });
    const { user } = await draw('playerA', 'pop-up');
    await screen.findByText(/Couldn’t read the ways to rest\./);
    fails = false;
    await user.click(await button('Try again'));
    const go = await button('Rest here');
    const sent = watchCalls('rest_in_town');
    goOffline();
    await user.click(go);
    await screen.findByText(REST_HERE_WORDS.offline);
    expect(sent).toEqual([]);
  });
});

describe('the resting tile', () => {
  // Purpose: it says until when, has nothing to tap, and hides what the nights gave until the rest is over.
  it('says until when, and the waking waits for the end', async () => {
    m = await atBed(s.ctx);
    await hurt(s.ctx, m, 2);
    await rests(s.ctx, m, 'day');
    await clockTo(s.ctx, m, dawn(1));
    await draw('playerA', 'tiles');
    await screen.findByText('You rest until dawn, day 5');
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(screen.queryByText('You wake rested')).toBeNull();
  });
});

describe('the GM’s rows', () => {
  // Purpose: an end is "Dawn" at that day's hour of dawn alone, and the hour with its minutes at any other time.
  it('writes an end as dawn or as its hour', () => {
    const units = { day: DAY, hour: HOUR, turn: 600, round: 10 };
    const time = { units, hours: { dawn: 6 * HOUR, dusk: 18 * HOUR, first: { day: 2, dawn: 5 * HOUR, dusk: 18 * HOUR } } };
    expect([dawn(0), dawn(0) - HOUR, dawn(1), NOON + 300].map((at) => endWords(at, time))).toEqual(['06:00, day 3', 'dawn, day 3', 'dawn, day 4', '12:05, day 3']);
  });

  // Purpose: the GM sets another day and hour with − and +, Save sends it once, and Undo puts the end back.
  it('changes the end of a full day, with Undo', async () => {
    m = await atBed(s.ctx);
    await rests(s.ctx, m, 'day');
    const { user } = await draw('gm', 'rows');
    await screen.findByText('Resting for a full day');
    await user.click(await button(/rests until dawn, day 5\. Change it\.$/));
    const sheet = within(await screen.findByRole('dialog', { name: `${m.h.wren.name} rests until` }));
    await user.click(sheet.getByRole('button', { name: 'More day' }));
    for (let i = 0; i < 4; i++) await user.click(sheet.getByRole('button', { name: 'More hour' }));
    expect(sheet.getAllByRole('status').map((o) => o.textContent)).toEqual(['6', '10:00']);
    await user.dblClick(sheet.getByRole('button', { name: 'Save' }));
    await button(/rests until 10:00, day 6\./);
    expect((await gmRests(s.ctx, m))[0]!.ends).toBe(5 * DAY + 10 * HOUR);
    await user.click(await button('Undo'));
    await button(/rests until dawn, day 5\./);
  });

  // Purpose: an hour past midnight takes the day with it, and a past end is refused in a line, with the pop-up still open.
  it('goes over midnight, and refuses a past end in a line by Save', async () => {
    m = await atBed(s.ctx);
    await rests(s.ctx, m, 'day');
    const { user } = await draw('gm', 'rows');
    await user.click(await button(/Change it\.$/));
    const sheet = within(await screen.findByRole('dialog', { name: /rests until/ }));
    for (let i = 0; i < 7; i++) await user.click(sheet.getByRole('button', { name: 'Less hour' }));
    expect(sheet.getAllByRole('status').map((o) => o.textContent)).toEqual(['4', '23:00']);
    for (let i = 0; i < 2; i++) await user.click(sheet.getByRole('button', { name: 'Less day' }));
    await user.click(sheet.getByRole('button', { name: 'Save' }));
    expect((await sheet.findByRole('alert')).textContent).toBe('That time is past. Nothing changed.');
    await user.click(sheet.getByRole('button', { name: 'More day' }));
    expect(sheet.queryByRole('alert')).toBeNull();
    expect((await gmRests(s.ctx, m))[0]!.ends).toBe(dawn(2));
  });

  // Purpose: the circle ends the rest, with Undo; a sleep has its end in words and no button that changes it.
  it('ends a rest by its circle, with Undo; a sleep has no end to change', async () => {
    m = await atBed(s.ctx);
    await rests(s.ctx, m, 'sleep');
    const { user } = await draw('gm', 'rows');
    await screen.findByText('Until dawn, day 4');
    expect(screen.queryByRole('button', { name: /Change it/ })).toBeNull();
    const circle = await button(`End the rest of ${m.h.wren.name}`);
    const sent = watchCalls('end_town_rest');
    await user.dblClick(circle);
    await screen.findByText(`${m.h.wren.name} rests no longer`);
    await waitFor(() => expect(screen.queryByText('Until dawn, day 4')).toBeNull());
    expect(sent).toHaveLength(1);
    await user.click(await button('Undo'));
    await screen.findByText('Until dawn, day 4');
  });

  // Purpose: offline the GM's taps change nothing and say so.
  it('changes nothing offline', async () => {
    m = await atBed(s.ctx);
    await rests(s.ctx, m, 'sleep');
    const { user } = await draw('gm', 'rows');
    const circle = await button(/^End the rest/);
    goOffline();
    await user.click(circle);
    await screen.findByText(REST_HERE_WORDS.offlineEnd);
    expect(await gmRests(s.ctx, m)).toHaveLength(1);
  });
});

describe('waking', () => {
  /** Wren, with these hit points of 6, has rested the full day: two nights of 1 HP and a die of 4. */
  async function afterTheDay(hp: number) {
    m = await atBed(s.ctx);
    await hurt(s.ctx, m, hp);
    await rests(s.ctx, m, 'day');
    await clockTo(s.ctx, m, dawn(2));
  }

  // Purpose: the nights, the roll that the player types (none and a wrong one say why) and one Heal that adds them, never above the maximum; Undo; then no tile.
  it('adds the nights and the roll in one Heal, with Undo', async () => {
    await afterTheDay(1);
    const { user } = await draw('playerA', 'tiles');
    await screen.findByText('You wake rested');
    expect(['The night to day 4', 'The night to day 5', '1d4', '1 of 6 HP'].map((words) => screen.queryByText(words) !== null)).toEqual([true, true, true, true]);
    const sent = watchCalls('heal_in_town');
    // No roll yet, then one that the die has not: each says why, and nothing is sent.
    await user.click(await button('Heal'));
    await screen.findByText('Type the roll first.');
    await user.keyboard('{Escape}');
    const roll = screen.getByRole('textbox', { name: 'The roll of 1d4, The day of rest' });
    await user.type(roll, '5');
    await user.click(await button('Heal 5 HP'));
    await screen.findByText('1d4 gives 1 to 4.');
    await user.keyboard('{Escape}');
    expect(sent).toHaveLength(0);
    await user.clear(roll);
    await user.type(roll, '2');
    expect(await button('Heal 4 HP')).toBeTruthy();
    await user.clear(roll);
    await user.type(roll, '4');
    await user.dblClick(await button('Heal 5 HP'));
    await screen.findByText('Healed 5 HP');
    await waitFor(() => expect(screen.queryByText('You wake rested')).toBeNull());
    expect([sent.length, await hpOf(s.ctx, m)]).toEqual([1, 6]);
    await s.signIn('playerA');
    await user.click(await button('Undo'));
    await screen.findByText('You wake rested');
    expect(await hpOf(s.ctx, m)).toBe(1);
  });

  // Purpose: at full hit points one with no spells gets no tile at all.
  it('has no tile at full hit points for one who casts nothing', async () => {
    m = await woken(s.ctx, 6);
    const { container } = await draw('playerA', 'tiles');
    await screen.findByText('Read');
    expect(container.textContent).toBe('Read');
  });

  // Purpose: a Heal that another device made first is refused with its reason, and the tile goes.
  it('says why a second Heal is refused', async () => {
    m = await woken(s.ctx, 2);
    const { user } = await draw('playerA', 'tiles');
    const heal = await button('Heal 1 HP');
    watchCalls('heal_in_town', 'That rest can’t heal any more. Nothing changed.');
    await user.click(heal);
    await screen.findByText('That rest can’t heal any more. Nothing changed.');
    await waitFor(() => expect(screen.queryByText('You wake rested')).toBeNull());
  });

  // Purpose: offline Heal sends nothing.
  it('heals nothing offline', async () => {
    m = await woken(s.ctx, 2);
    const { user } = await draw('playerA', 'tiles');
    const heal = await button('Heal 1 HP');
    goOffline();
    await user.click(heal);
    await screen.findByText(REST_HERE_WORDS.offlineHeal);
    expect(await hpOf(s.ctx, m)).toBe(2);
  });

  // Purpose: at full hit points a caster's tile has Prepare spells alone; Memorise's ✕ makes the choice ready, with Undo.
  it('opens Memorise, and its ✕ makes the spells ready', async () => {
    m = await woken(s.ctx, 6);
    wrenCasts();
    const { user } = await draw('playerA', 'tiles');
    expect(screen.queryByRole('button', { name: /^Heal/ })).toBeNull();
    await user.click(await button('Prepare spells'));
    const sheet = within(await screen.findByRole('dialog', { name: 'Memorise' }));
    await user.click(await sheet.findByRole('button', { name: /^(More|Add).*Reed hush/ }));
    await waitFor(() => expect(s.world.tables.character_play[0]!.chosen).toHaveLength(2));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await screen.findByText(REST_HERE_WORDS.prepared);
    await waitFor(() => expect(screen.queryByText('You wake rested')).toBeNull());
    expect(await spellsOf(s.ctx, m)).toEqual([[{ spell: 'mire-lamp', level: 1 }, { spell: 'reed-hush', level: 1 }], null, {}, true]);
    await s.signIn('playerA');
    await user.click(await button('Undo'));
    await button('Prepare spells');
  });

  // Purpose: a choice whose save has not answered yet is in what the ✕ makes ready.
  it('takes a choice that is still being saved', async () => {
    m = await woken(s.ctx, 6);
    wrenCasts();
    const { user } = await draw('playerA', 'tiles');
    await user.click(await button('Prepare spells'));
    const sheet = within(await screen.findByRole('dialog', { name: 'Memorise' }));
    const more = await sheet.findByRole('button', { name: /^(More|Add).*Reed hush/ });
    const from = s.world.db.from.bind(s.world.db) as (table: string) => unknown;
    vi.spyOn(s.world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as Record<string, unknown>;
      if (table === 'character_play') for (const write of ['upsert', 'update', 'insert']) Object.assign(query, { [write]: () => { const never: unknown = new Proxy(() => undefined, { get: (_t, key) => (key === 'then' ? () => undefined : () => never) }); return never; } });
      return query;
    }) as never);
    await user.click(more);
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await screen.findByText(REST_HERE_WORDS.prepared);
    vi.restoreAllMocks();
    expect((await spellsOf(s.ctx, m))![0]).toEqual([{ spell: 'mire-lamp', level: 1 }, { spell: 'reed-hush', level: 1 }]);
  });

  // Purpose: healing and preparing do not use each other up, and offline the ✕ of Memorise prepares nothing.
  it('keeps Prepare spells after Heal, and prepares nothing offline', async () => {
    m = await woken(s.ctx, 5);
    wrenCasts();
    const { user } = await draw('playerA', 'tiles');
    await user.click(await button('Heal 1 HP'));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Heal/ })).toBeNull());
    await user.click(await button('Prepare spells'));
    const sheet = within(await screen.findByRole('dialog', { name: 'Memorise' }));
    goOffline();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await screen.findByText(REST_HERE_WORDS.offlinePrepare);
    expect(await waits(s.ctx, m)).toEqual([6, [], true]);
  });
});
