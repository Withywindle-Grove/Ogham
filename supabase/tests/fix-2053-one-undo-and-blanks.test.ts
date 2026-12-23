// Three small points of the review of #2018 (#2053; migration …_fix_2053_one_undo_and_blanks.sql). A local stack; invented
// names.
//   Purpose:
//   1. The log's line of an Undo that leaves a suggestion ended is its writer's and the GM's: whoever is the caller by then
//      never could read that suggestion. A line of one that stood is still the caller's too.
//   2. A shared section of a place in the same Area comes through a `parentId` with blanks around it, as the GM's device
//      follows it, and still none through one the pack keeps for the GM.
//   3. The GM can close a rule whose id has blanks around it, and players then do not read it; a rule with no id but blanks
//      is not a rule for anyone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { loadPlayersKnowledge } from '../../src/modules/expedition/placeKnowledge.ts';
import { loadPlayersRules } from '../../src/modules/expedition/placeRules.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let c = '';
let pack = '';
const asDb = (person: Person) => person.db as unknown as Db;

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Eel Weirs', kind: 'adventure', format_version: 4 }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: c, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const entry = (id: string, name: string, data: Row) => ({ pack_id: pack, kind: 'location', pack_entry_id: id, name, data: { id, name, type: 'location', ...data } });
  const told = (heading: string) => ({ gm: { sections: [{ heading, text: 'An eel as long as a boat.' }] } });
  must(await world.admin.from('library_entries').insert([
    entry('drowned-mill', 'The Drowned Mill', { type: 'area' }),
    entry('sluice', 'The Old Sluice', {
      parentId: 'drowned-mill',
      rules: [
        { id: ' slick-ledge ', name: 'The slick ledge', text: 'Save or slip.' },
        { id: 'cold-water', name: 'The cold water', text: 'It numbs.' },
        { id: '  ', name: 'The nameless rule', text: 'Nobody can close it.' },
      ],
    }),
    entry('culvert', 'The Culvert', { parentId: ' drowned-mill ', ...told('What sleeps here') }),
    entry('cistern', 'The Cistern', { parentId: ' drowned-mill ', gmOnly: ['parentId'], ...told('What drowned here') }),
  ] as never).select('id'));
  // The party is at the sluice, with a piece of it shown.
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: c, mode: 'dungeon' }).select('id').single()).id as string;
  const place = must(await world.admin.from('places').insert({ campaign_id: c, name: 'The Old Sluice', pack_id: pack, pack_entry_id: 'sluice', pack_parent_id: 'drowned-mill' }).select('id').single()).id as string;
  const visit = must(await world.admin.from('group_places').insert({ campaign_id: c, expedition_id: trip, group_number: 1, place_id: place }).select('id').single()).id as string;
  const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: c, place_id: place, kind: 'description', body: 'Black water.' }).select('id').single()).id as string;
  must(await world.admin.from('piece_shows').insert({ campaign_id: c, group_place_id: visit, piece_id: piece, group_number: 1 }).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the log of a suggestion', () => {
  const callerIs = async (actor: string | null) => must(await world.admin.from('campaigns').update({ settings: actor ? { caller: actor } : {} }).eq('id', c).select('id'));
  const send = async (wait: string) => (must(await world.playerB.db.rpc('send_scene_suggestion', { actor: world.ashId, what: { kind: 'wait', wait } })) as { id: string }).id;
  const takeBack = async (id: string) => must(await world.playerB.db.rpc('put_away_scene_suggestion', { suggestion: id }));
  const linesOf = async (person: Person, id: string) => must(await person.db.from('events').select('id').eq('target_table', 'scene_suggestions').eq('target_id', id).order('seq', { ascending: false })) as { id: string }[];

  // Purpose: one taken back, then replaced, stays ended when the taking back is undone, so a caller chosen since is told nothing of it.
  it.fails('tells a new caller nothing of an Undo that leaves it ended', async () => {
    await callerIs(null);
    const first = await send('dusk');
    await takeBack(first);
    await send('dawn');
    const [taking] = await linesOf(world.playerB, first);
    await callerIs(world.wrenId);
    expect((await world.playerB.db.rpc('undo_request', { event_id: taking!.id })).error).toBeNull();
    expect({ writer: (await linesOf(world.playerB, first)).length, gm: (await linesOf(world.gm, first)).length, newCaller: (await linesOf(world.playerA, first)).length }).toEqual({ writer: 3, gm: 3, newCaller: 0 });
  });

  // Purpose: the caller still reads the lines of a suggestion that stood before or after the change, the taking back and its Undo too.
  it('still tells the caller of one that stood', async () => {
    await callerIs(world.wrenId);
    const id = await send('dusk');
    await takeBack(id);
    const [taking] = await linesOf(world.playerB, id);
    expect((await world.playerB.db.rpc('undo_request', { event_id: taking!.id })).error).toBeNull();
    expect((await linesOf(world.playerA, id)).length).toBe(3);
  });
});

describe('ids with blanks around them', () => {
  // Purpose: a section shared of a place in the same Area reaches the party through the link the GM's device follows, and none through a link the pack keeps for the GM.
  it.fails('send the shared section of a neighbour', async () => {
    for (const id of ['culvert', 'cistern']) must(await world.gm.db.rpc('set_knowledge_share', { campaign: c, group_no: 1, pack, entry_id: id, section_at: 0, share: true }));
    expect((await loadPlayersKnowledge(asDb(world.playerA), c))?.map((k) => k.section.heading)).toEqual(['What sleeps here']);
  });

  const eye = async (rule: string, open: boolean) => (await world.gm.db.rpc('set_place_rule_switch', { campaign: c, pack, entry_id: 'sluice', rule_id: rule, which: 'eye', value: open })).error?.message ?? 'set';
  const named = async (name: string) => ((await loadPlayersRules(asDb(world.playerA), c)) ?? []).filter((r) => r.name === name).length;

  // Purpose: the GM's eye closes such a rule, and players do not read it from then on; opened, they do.
  it.fails("let the GM close the rule, and players' reads follow", async () => {
    const reads = () => named('The slick ledge');
    expect([await reads(), await eye('slick-ledge', false), await reads(), await eye('slick-ledge', true), await reads()]).toEqual([1, 'set', 0, 'set', 1]);
    expect(await named('The cold water'), 'the rule beside it').toBe(1);
  });

  // Purpose: a rule whose id is blanks alone, which the GM's device does not list, is sent to nobody; and blanks name no rule to switch.
  it.fails('are no id when there is nothing else in them', async () => {
    expect([await named('The nameless rule'), await eye('  ', false)]).toEqual([0, "That isn't a switch on a rule."]);
  });
});
