// The players' shown foes on the stand-in database (MT-2, #578; public.foes_for_players in
// supabase/migrations/20261216230000_mt2_578_foes_storage.sql). Ruled 17 Dec: a shown, not undone foe stays on the
// players' Scene after the GM's Done or Dismiss, until the GM shuts its eye. The real rules are proved on the database
// (supabase/tests/mt2-578-foes-storage.test.ts). Invented names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';

type Row = Record<string, unknown>;
type Answer = { data: Row | Row[] | null; error: { message: string; code?: string } | null };

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;

const send = async (name: string, args: Row, type: string) => {
  const tag = encodeEventTag({ type, level: 'verbose', requestId: crypto.randomUUID() });
  return (await world.db.rpc(name as never, args as never).setHeader('x-grimoire-command', tag)) as unknown as Answer;
};
/** A waiting card from a fresh hit, with one Fen goblin on it, its eye open; the card and the foe as stored. */
const shownOnCard = async () => {
  world.signInAs(gm);
  const hit = (await send('record_check', { campaign, check_key: 'gm:listen', name: 'Listen at the fen', source: 'gm', outcome: 'hit', modifiers: [], note: '', secret: true }, 'check.record')).data as Row;
  const card = (await send('queue_encounter', { result: hit.id }, 'encounter.queue')).data as Row;
  const [foe] = (await send('add_encounter_foes', { encounter: card.id, stat_block: 'fen-goblin', kind_name: 'Fen goblin', maxima: [6] }, 'encounter.addFoes')).data as Row[];
  expect((await send('show_foe', { foe: foe!.id, shown: true }, 'encounter.showFoe')).error).toBeNull();
  return { card, foe: foe! };
};
/** The Fen goblins a player reads. */
const playerReads = async () => {
  world.signInAs(sam);
  const { data } = (await world.db.rpc('foes_for_players' as never, { campaign } as never)) as unknown as Answer;
  world.signInAs(gm);
  return (data as Row[]).filter((f) => f.kind_name === 'Fen goblin').length;
};

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Reedmouth Delve', gm);
  world.addMember(campaign, sam, 'player');
  world.signInAs(gm);
  await send('start_expedition', { campaign, mode_id: 'trek' }, 'expedition.start');
});

describe("a shown foe after the GM's Done or Dismiss (ruled 17 Dec)", () => {
  // Purpose: Done and Dismiss take the card off the GM's Scene but leave its shown foe on the players'.
  it('stays with the players after Done and after Dismiss', async () => {
    const done = await shownOnCard();
    expect(await playerReads()).toBe(1);
    expect((await send('start_encounter', { encounter: done.card.id, seen_version: done.card.version }, 'encounter.start')).error).toBeNull();
    expect(await playerReads()).toBe(1);

    const dismissed = await shownOnCard();
    expect((await send('dismiss_encounter', { encounter: dismissed.card.id, seen_version: dismissed.card.version }, 'encounter.dismiss')).error).toBeNull();
    expect(await playerReads()).toBe(2);
  });

  // Purpose: the GM's eye still shuts on a foe whose card is Done, and the foe then leaves the players.
  it('leaves once the GM shuts its eye', async () => {
    const done = await shownOnCard();
    await send('start_encounter', { encounter: done.card.id, seen_version: done.card.version }, 'encounter.start');
    expect((await send('show_foe', { foe: done.foe.id, shown: false }, 'encounter.showFoe')).error).toBeNull();
    expect(await playerReads()).toBe(0);
  });
});
