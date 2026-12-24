// Link marks in what players are sent (#2103, #2072; hard rule 5; docs/07-content-packs.md, Links;
// supabase/migrations/20261226020817_fix_2103_link_marks_for_players.sql). A pack's text may hold `[[kind:id|label]]`.
// A player's read keeps a mark only when it names an entry that same player reads, by its true name, in that campaign,
// and is of a kind a player's screen opens (an item today: private.links_open_to_players). Any other mark is its label.
// Invented names only.
//
// Purposes, each a test below:
//   L1 A player's reads of the setting (campaign_library, campaign_rules) hold no id of a mark they can't open; its label
//      is there, a mark to an item they know is whole, and the GM reads every mark whole.
//   L2 A mark to an item the party doesn't know is its label; once the party knows the item, the device that holds the
//      pack is sent the entry again with the mark whole.
//   L3 A mark to an item that starts unidentified is its label, though the players know it, and also when only one of
//      two packs' items with that id does.
//   L4 An unidentified item's face (its look, what it appears as, what they notice) holds no mark at all.
//   L5 Every shape of mark: with a pack, without a label, with quotes, one inside another, never closed, in a list, a key,
//      a name.
//   L6 What one campaign's party knows opens nothing in another campaign on the same pack.
//   L7 Read straight from the table, an entry with a mark is not a member's; one without is (a list in a list is no
//      mark); the GM reads both.
//   L8 The calendars and the names in the GM's exceptions reach a player with labels.
//   L9 Weather (#2072): a row's words are stored as its labels, cut after that, and a row with nothing left is no row.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';
let otherPackId = '';

type Data = Record<string, unknown>;
interface Sent {
  pack_entry_id: string;
  name: string;
  kind: string;
  data: Data;
}

/** Ids that no player may read: none of these entries is a player's, by its true name. */
const SECRET = ['the-false-abbot', 'drowned-vault', 'grey-stalker', 'bone-flute', 'mourning-ring', 'twin-bell', 'closed-hook', 'salt-rite'];

const item = (id: string, more: Data = {}) => ({ kind: 'item', id, data: { category: 'gear', forSale: false, ...more } });
const ENTRIES: { kind: string; id: string; name?: string; data: Data }[] = [
  item('reed-lamp', { notes: 'Lost by [[npc:the-false-abbot|a monk]]; it hangs on [[item:silver-key|the key]].' }),
  item('silver-key', { notes: 'A plain key.' }),
  item('bone-flute', { notes: 'A flute nobody has found.' }),
  item('flute-case', { notes: 'Made for [[item:bone-flute|a flute]].' }),
  item('mourning-ring', {
    startsUnidentified: true,
    appearsAs: 'Dull ring of [[npc:the-false-abbot|a monk]]',
    noticed: 'Smells of [[place:drowned-vault|deep water]].',
    looks: 'Worn like [[item:silver-key|the key]].',
  }),
  item('ring-box', { notes: 'Holds [[item:mourning-ring|a ring]] or [[item:twin-bell|a bell]].' }),
  item('twin-bell', { notes: 'One of two.' }),
  item('shapes', {
    notes: 'With a pack [[npc:fen-pack:the-false-abbot|the monk]], a key [[item:fen-pack:silver-key|of silver]].',
    description: 'Quoted [[npc:the-false-abbot|"Old" \\ Tom]]; inside [[item:silver-key|see [[npc:the-false-abbot|him]]; broken [[npc:the-false-abbot and on.',
    fields: { 'Kept by [[npc:the-false-abbot|the monk]]': 'yes' },
    lines: ['one', { deep: '[[statBlock:grey-stalker|a stalker]]' }],
    // A mark nobody closed: before a known item's, with a blank beside a colon, and one bracket short. Then no label, and
    // a slip that puts a known item's id after another's.
    open: [
      'Not [[item:bone-flute or [[item:silver-key|the key]].',
      'By [[npc: the-false-abbot and on',
      'By [[npc:fen-pack: the-false-abbot and on',
      'By [[npc:fen-pack :the-false-abbot and on',
      'By [[npc: the-false-abbot|a monk]',
      'By [[npc:the-false-abbot]].',
      'On [[item:bone-flute or item:silver-key|the key]].',
    ],
  }),
  { kind: 'spell', id: 'lull', name: 'Lull of [[npc:the-false-abbot|the monk]]', data: { text: { blocks: [{ list: ['See [[spell:salt-rite|a rite]].', 'Needs [[item:silver-key|the key]].'] }] } } },
  { kind: 'spell', id: 'plain-light', data: { text: 'A light, no mark [here].', rows: [['1-2', 'Leeches']] } },
  { kind: 'table', id: 'open-finds', data: { gmOnly: false, rows: [{ roll: 1, result: '[[adventureHook:closed-hook|A letter]]' }] } },
  { kind: 'calendar', id: 'fen-year', name: 'Year of [[npc:the-false-abbot|the monk]]', data: { note: 'Counted by [[npc:the-false-abbot|the monk]].' } },
  { kind: 'npc', id: 'the-false-abbot', data: { notes: 'Not a monk.' } },
  { kind: 'rulesSet', id: 'fen-rules', data: { weather: { tables: { any: 'fen-sky' } } } },
  {
    kind: 'table',
    id: 'fen-sky',
    data: {
      die: '1d6',
      rows: [
        { roll: 1, result: 'Rain, says [[npc:the-false-abbot|the ferryman]]' },
        { roll: 2, results: [`${'x'.repeat(985)} [[npc:the-false-abbot|the ferryman]]`] },
        { roll: 3, result: '[[npc:---]]', value: 'Fog over [[place:drowned-vault|the pool]]' },
        { roll: 4, result: '[[npc:---]]' },
        { roll: 5, result: 'Mist, says [[npc: the-false-abbot and on' },
      ],
    },
  },
];

const lay = (pack: string, entries: typeof ENTRIES) =>
  entries.map((e) => ({ pack_id: pack, kind: e.kind, pack_entry_id: e.id, name: e.name ?? `Name ${e.id}`, data: { id: e.id, name: e.name ?? `Name ${e.id}`, ...e.data } }));
async function makePack(name: string, entries: typeof ENTRIES): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert(lay(id, entries)).select('id'));
  return id;
}
const attach = async (campaign: string, pack: string, priority = 1) =>
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: pack, option_choices: {}, priority }).select('id').single()).id as string;
const know = async (campaign: string, ...items: string[]) =>
  must(await world.admin.from('known_items').insert(items.map((item_id) => ({ campaign_id: campaign, item_id }))).select('item_id'));

const library = async (person: Person, campaign = world.campaignId) => must(await person.db.rpc('campaign_library', { campaign })) as Sent[];
interface Rules {
  entries: Sent[];
  known: Sent[];
  sent: string[];
  seen_rev: number;
  known_rev: number;
  links: { pack_id: string; packs: { content_rev: number } }[];
}
const rules = async (person: Person, args: Data = {}, campaign = world.campaignId) => must(await person.db.rpc('campaign_rules', { campaign, ...args })) as unknown as Rules;
const one = (rows: Sent[], id: string) => rows.find((r) => r.pack_entry_id === id);
/** Secret ids that stand in a mark (an entry's own row may name itself: an unidentified item's row holds its id). */
const marked = (value: unknown) => [...JSON.stringify(value).matchAll(/\[\[[A-Za-z]+:([^\]|]*)/g)].map((m) => m[1]);
const secretsIn = (value: unknown) => SECRET.filter((id) => JSON.stringify(value).includes(id));

beforeAll(async () => {
  world = await buildWorld();
  packId = await makePack('Fen marks', ENTRIES);
  // A second pack's bell with the same id: this one starts unidentified.
  otherPackId = await makePack('Fen marks, more', [item('twin-bell', { startsUnidentified: true, appearsAs: 'Cracked bell' })]);
  await attach(world.campaignId, packId, 1);
  await attach(world.campaignId, otherPackId, 2);
  await know(world.campaignId, 'reed-lamp', 'silver-key', 'flute-case', 'mourning-ring', 'ring-box', 'twin-bell', 'shapes');
}, 120_000);
afterAll(async () => {
  if (!world) return;
  await world.admin.from('campaign_packs').delete().in('pack_id', [packId, otherPackId]);
  await world.admin.from('packs').delete().in('id', [packId, otherPackId]);
  await tearDownWorld(world);
}, 60_000);

describe('link marks in what players are sent (#2103)', () => {
  // Purpose: L1.
  it("a player's read of the setting holds no id of a mark they can't open, keeps the label and a known item's mark, and the GM reads every mark", async () => {
    for (const rows of [await library(world.playerA), (await rules(world.playerB)).entries]) {
      expect(one(rows, 'reed-lamp')!.data.notes).toBe('Lost by a monk; it hangs on [[item:silver-key|the key]].');
      expect(JSON.stringify(one(rows, 'open-finds')!.data)).toContain('"A letter"');
      expect([...new Set(marked(rows))]).toEqual(['silver-key']);
      // Only an item's own row names a secret id: the item itself.
      expect(rows.filter((r) => secretsIn(r).some((id) => id !== r.pack_entry_id))).toEqual([]);
    }
    for (const rows of [await library(world.gm), (await rules(world.gm)).entries]) {
      expect(one(rows, 'reed-lamp')!.data.notes).toBe(ENTRIES[0]!.data.notes);
      expect(one(rows, 'lull')!.name).toBe('Lull of [[npc:the-false-abbot|the monk]]');
    }
  });

  // Purpose: L2.
  it('a mark to an item the party does not know is its label, and is sent whole once they know it, to a device that holds the pack', async () => {
    expect(one(await library(world.playerA), 'flute-case')!.data.notes).toBe('Made for a flute.');
    const before = await rules(world.playerA);
    const held = before.links.map((l) => ({ pack: l.pack_id, content_rev: l.packs.content_rev, seen_rev: before.seen_rev }));
    await know(world.campaignId, 'bone-flute');
    try {
      const after = await rules(world.playerA, { held, known: before.known_rev });
      expect(after.sent).toEqual([]);
      expect(after.known.map((e) => e.pack_entry_id).sort()).toEqual(['bone-flute', 'flute-case']);
      expect(one(after.known, 'flute-case')!.data.notes).toBe('Made for [[item:bone-flute|a flute]].');
    } finally {
      await world.admin.from('known_items').delete().eq('campaign_id', world.campaignId).eq('item_id', 'bone-flute');
    }
    expect(one(await library(world.playerA), 'flute-case')!.data.notes).toBe('Made for a flute.');
  });

  // Purpose: L3.
  it("a mark to an item that starts unidentified in any of the campaign's packs is its label, though the players know it", async () => {
    expect(one(await library(world.playerA), 'ring-box')!.data.notes).toBe('Holds a ring or a bell.');
  });

  // Purpose: L4.
  it("an unidentified item's face holds no mark at all", async () => {
    const ring = one(await library(world.playerA), 'mourning-ring')!;
    expect(ring.name).toBe('Dull ring of a monk');
    expect(ring.data).toMatchObject({ appearsAs: 'Dull ring of a monk', noticed: 'Smells of deep water.', looks: 'Worn like the key.' });
    expect(marked(ring)).toEqual([]);
  });

  // Purpose: L5.
  it('every shape of mark becomes its words, and only a known item stays a mark', async () => {
    const rows = await library(world.playerA);
    const { data } = one(rows, 'shapes')!;
    expect(data.notes).toBe('With a pack the monk, a key of silver.');
    expect(data.description).toBe('Quoted "Old" \\ Tom; inside see  broken  and on.');
    expect(data.fields).toEqual({ 'Kept by the monk': 'yes' });
    expect(data.lines).toEqual(['one', { deep: 'a stalker' }]);
    expect(data.open).toEqual(['Not  or [[item:silver-key|the key]].', 'By  and on', 'By  and on', 'By  and on', 'By  monk]', 'By the false abbot.', 'On the key.']);
    const lull = one(rows, 'lull')!;
    expect(lull.name).toBe('Lull of the monk');
    expect(lull.data.text).toEqual({ blocks: [{ list: ['See a rite.', 'Needs [[item:silver-key|the key]].'] }] });
    expect(one(rows, 'plain-light')!.data.text).toBe('A light, no mark [here].');
  });

  // Purpose: L6.
  it("what one campaign's party knows opens nothing in another campaign on the same pack", async () => {
    must(await world.admin.from('members').insert({ campaign_id: world.otherCampaignId, user_id: world.playerA.id, base_role: 'player' }).select());
    await attach(world.otherCampaignId, packId);
    await know(world.otherCampaignId, 'reed-lamp');
    expect(one(await library(world.playerA, world.otherCampaignId), 'reed-lamp')!.data.notes).toBe('Lost by a monk; it hangs on the key.');
    expect(await library(world.outsider)).toEqual([]);
  });

  // Purpose: L7.
  it('read straight from the table, an entry with a mark is not a member\'s, one without is, and the GM reads both', async () => {
    const straight = async (person: Person) => must(await person.db.from('library_entries').select('pack_entry_id, name, data').eq('pack_id', packId)) as Sent[];
    const rows = await straight(world.playerB);
    expect(rows.map((r) => r.pack_entry_id).sort()).toEqual(['fen-rules', 'plain-light', 'silver-key', 'twin-bell']);
    expect(await straight(world.gm)).toHaveLength(ENTRIES.length);
  });

  // Purpose: L8.
  it("the calendars and the names in the GM's exceptions reach a player with labels", async () => {
    const calendars = must(await world.playerA.db.rpc('campaign_calendars', { campaign: world.campaignId })) as Sent[];
    expect(calendars.map((c) => ({ name: c.name, note: c.data.note }))).toEqual([{ name: 'Year of the monk', note: 'Counted by the monk.' }]);
    const [link] = must(await world.admin.from('campaign_packs').select('id').eq('campaign_id', world.campaignId).eq('pack_id', packId));
    must(await world.admin.from('campaign_pack_secrets').upsert({ id: link!.id, campaign_id: world.campaignId, overrides: { 'spell:lull': 'Fen marks' } }).select('id'));
    const exceptions = must(await world.playerA.db.rpc('campaign_exceptions', { campaign: world.campaignId })) as { id: string; overrides: Data }[];
    expect(exceptions.find((x) => x.id === link!.id)!.overrides).toEqual({ 'spell:lull': 'Lull of the monk' });
  });

  // Purpose: L9.
  it("a weather row's words are stored as its labels, cut after that, and a row with no words left is no row", async () => {
    const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'wilderness' }).select('id').single()).id as string;
    const enter = (roll: string, period: number) =>
      world.admin.from('weather_rolls').insert({ campaign_id: world.campaignId, expedition_id: expedition, period, table_id: 'fen-sky', roll, result: 'whatever the device says' }).select('result').single();
    expect(must(await enter('1', 0)).result).toBe('Rain, says the ferryman');
    expect(must(await enter('2', 1)).result).toBe(`${'x'.repeat(985)} the ferryman`);
    expect(must(await enter('3', 2)).result).toBe('Fog over the pool');
    expect(must(await enter('5', 4)).result).toBe('Mist, says  and on');
    expect((await enter('4', 3)).error?.message).toBe('No row of the weather table has 4. Check the roll.');
    const seen = must(await world.playerA.db.from('weather_rolls').select('*').eq('expedition_id', expedition));
    expect(seen).toHaveLength(4);
    expect(secretsIn(seen)).toEqual([]);
  });
});
