// Players' links to spells and rules (specs/magic-tab.md, MM3, #2143; hard rule 5; after #2103 and #2157): which marks
// `[[spell:id|label]]` and `[[rule:id|label]]` a player's reads keep (private.links_open_to_players), and which ones an
// item line keeps (private.line_links_open). Invented names only.
//
// Purposes, each a test below:
//   K1 A player's reads of the setting keep a mark to a spell they read; a mark to a spell in no pack in use, or to an
//      entry that is no spell, is its label and its id is nowhere in what they are sent; the GM reads every mark.
//   K2 A spell with a part that is the GM's alone keeps its link, and that part is in no read of a player.
//   K3 A mark to a rule stays only when it names a reference panel the players are sent, in a rules set or at the top
//      level; one to a closed panel, to a panel the rules set's own list hides, or to no panel is its label with no id.
//   K4 A rule with the same id in two packs in use stays only when both are open; a spell in both packs stays.
//   K5 What is open in one campaign opens nothing in another that lacks the pack.
//   K6 An item line that names only a spell keeps its mark, and so does one that names only a rule; a line that names a
//      spell or a rule the players may not read holds its label and no id.
//   K7 An unidentified item names no spell and no rule: not on its face in the setting, nor on its line, nor in its
//      line's log; once the line is identified its words, written again, keep the mark.
//   K8 A device that holds the packs is sent every text again when a pack with the spell is attached, so
//      public.campaign_rules needs no list of new spells.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';
let morePackId = '';
let farPackId = '';

type Data = Record<string, unknown>;
interface Sent {
  pack_entry_id: string;
  name: string;
  kind: string;
  data: Data;
}
interface Entry {
  kind: string;
  id: string;
  data: Data;
}

/** Ids that no player may read. */
const SECRET = ['far-word', 'false-abbot', 'drowned-truth', 'bell-secret', 'listed-rule', 'twin-rule', 'no-such-rule'];
const HIDDEN_WORDS = 'Only the abbot knows that it wakes the drowned.';
const panel = (id: string, more: Data = {}) => ({ id, title: `Title of a rule`, entries: [{ heading: '', text: 'The lamp goes out.' }], ...more });
const item = (id: string, more: Data = {}): Entry => ({ kind: 'item', id, data: { category: 'gear', forSale: true, ...more } });

const TEXT = 'Says [[spell:lull|the lull]], [[spell:far-word|a far word]], [[spell:false-abbot|a monk]] and [[spell:tide-word|the tide]].';
const RULES = 'By [[rule:silence|the silence]], [[rule:bells|the bells]], [[rule:drowned-truth|a truth]], [[rule:bell-secret|a bell]], [[rule:listed-rule|a list]], [[rule:twin-rule|twins]], [[rule:no-such-rule|nothing]].';

const ENTRIES: Entry[] = [
  { kind: 'spell', id: 'lull', data: { notes: 'All is still.' } },
  { kind: 'spell', id: 'tide-word', data: { range: '30 paces', notes: 'The water turns.', secret: HIDDEN_WORDS, gmOnly: ['secret'] } },
  { kind: 'spell', id: 'both-word', data: { notes: 'In two books.' } },
  { kind: 'npc', id: 'false-abbot', data: { notes: 'Not a monk.' } },
  { kind: 'patron', id: 'old-heron', data: { spread: { blocks: [{ p: TEXT }, { p: RULES }, { p: 'Also [[spell:both-word|both]].' }] } } },
  { kind: 'rulesSet', id: 'fen-rules', data: { gmReference: [panel('silence'), panel('drowned-truth', { gmOnly: true }), panel('twin-rule')] } },
  { kind: 'gmReferencePanel', id: 'bells', data: panel('bells') },
  { kind: 'gmReferencePanel', id: 'bell-secret', data: panel('bell-secret', { gmOnly: true }) },
  item('spell-card', { notes: TEXT }),
  item('rule-card', { notes: RULES }),
  item('sealed-scroll', { startsUnidentified: true, appearsAs: 'Old roll by [[spell:lull|someone]]', looks: 'Marked [[spell:lull|with a word]] and [[rule:silence|a sign]].', notes: TEXT }),
];
const MORE: Entry[] = [
  { kind: 'spell', id: 'both-word', data: { notes: 'In two books.' } },
  { kind: 'rulesSet', id: 'more-rules', data: { gmReference: [panel('listed-rule')], gmOnly: ['gmReference'] } },
  { kind: 'gmReferencePanel', id: 'twin-rule', data: panel('twin-rule', { gmOnly: true }) },
];
const FAR: Entry[] = [{ kind: 'spell', id: 'far-word', data: { notes: 'Said far away.' } }];

async function makePack(name: string, entries: Entry[]): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert(entries.map((e) => ({ pack_id: id, kind: e.kind, pack_entry_id: e.id, name: `Name of one`, data: { id: e.id, name: 'Name of one', ...e.data } }))).select('id'));
  return id;
}
const attach = async (campaign: string, pack: string, priority = 1) =>
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: pack, option_choices: {}, priority }).select('id').single()).id as string;
const library = async (person: Person, campaign = world.campaignId) => must(await person.db.rpc('campaign_library', { campaign })) as Sent[];
interface Rules {
  entries: Sent[];
  sent: string[];
  seen_rev: number;
  known_rev: number;
  links: { pack_id: string; packs: { content_rev: number } }[];
}
const rules = async (person: Person, args: Data = {}, campaign = world.campaignId) => must(await person.db.rpc('campaign_rules', { campaign, ...args })) as unknown as Rules;
const one = (rows: Sent[], id: string) => rows.find((r) => r.pack_entry_id === id)!;
const blocksOf = (rows: Sent[]) => (one(rows, 'old-heron').data.spread as { blocks: { p: string }[] }).blocks.map((b) => b.p);
const secretsIn = (value: unknown) => SECRET.filter((id) => JSON.stringify(value).includes(id));
/** Rows that name a secret id which is not the row's own (an open copy of a rule names itself). */
const leaks = (rows: Sent[]) => rows.filter((r) => r.kind !== 'rulesSet' && secretsIn(r).length > 0).map((r) => r.pack_entry_id);

const PLAYERS_TEXT = 'Says [[spell:lull|the lull]], a far word, a monk and [[spell:tide-word|the tide]].';
const PLAYERS_RULES = 'By [[rule:silence|the silence]], [[rule:bells|the bells]], a truth, a bell, a list, twins, nothing.';

async function line(entry: string, identified = true): Promise<string> {
  const data = ENTRIES.find((e) => e.id === entry)!.data;
  return must(
    await world.admin
      .from('inventory_lines')
      .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Card', category: 'gear', qty: 1, how_got: 'found', identified, item_data: identified ? { notes: data.notes } : { looks: data.looks } })
      .select('id')
      .single(),
  ).id as string;
}
const words = async (person: Person, id: string) => (must(await person.db.from('inventory_lines').select('item_data').eq('id', id)) as { item_data: Data }[])[0]!.item_data;
const logOf = async (person: Person, id: string) => must(await person.db.from('events').select('type, before, after').eq('target_id', id));

beforeAll(async () => {
  world = await buildWorld();
  packId = await makePack('Fen words', ENTRIES);
  morePackId = await makePack('Fen words, more', MORE);
  farPackId = await makePack('Far words', FAR);
  await attach(world.campaignId, packId, 1);
  await attach(world.campaignId, morePackId, 2);
  await attach(world.otherCampaignId, farPackId);
}, 120_000);
afterAll(async () => {
  if (!world) return;
  const packs = [packId, morePackId, farPackId].filter(Boolean);
  await world.admin.from('campaign_packs').delete().in('pack_id', packs);
  await world.admin.from('packs').delete().in('id', packs);
  await tearDownWorld(world);
}, 60_000);

describe('players’ links to spells and rules (#2143)', () => {
  // Purpose: K1.
  it('a mark to a spell the players read stays; to a spell in no pack in use, or to no spell, it is its label with no id', async () => {
    for (const rows of [await library(world.playerA), (await rules(world.playerB)).entries]) {
      expect(blocksOf(rows)[0]).toBe(PLAYERS_TEXT);
      expect(one(rows, 'spell-card').data.notes).toBe(PLAYERS_TEXT);
      expect(leaks(rows)).toEqual([]);
      expect(JSON.stringify(rows)).not.toContain('far-word');
      expect(JSON.stringify(rows)).not.toContain('false-abbot');
    }
    for (const rows of [await library(world.gm), (await rules(world.gm)).entries]) expect(blocksOf(rows).slice(0, 2)).toEqual([TEXT, RULES]);
  });

  // Purpose: K2.
  it('a spell with a part that is the GM’s keeps its link, and no player is sent that part', async () => {
    const answer = await rules(world.playerA);
    expect(blocksOf(answer.entries)[0]).toContain('[[spell:tide-word|the tide]]');
    expect(one(answer.entries, 'tide-word').data.notes).toBe('The water turns.');
    expect(JSON.stringify([answer, await library(world.playerB)])).not.toContain(HIDDEN_WORDS);
    expect(must(await world.playerA.db.from('library_entry_secrets').select('id').eq('pack_id', packId))).toEqual([]);
  });

  // Purpose: K3.
  it('a mark to a rule stays only when it names a panel the players are sent', async () => {
    for (const rows of [await library(world.playerA), (await rules(world.playerB)).entries]) {
      expect(blocksOf(rows)[1]).toBe(PLAYERS_RULES);
      expect(one(rows, 'rule-card').data.notes).toBe(PLAYERS_RULES);
      for (const id of ['drowned-truth', 'bell-secret', 'listed-rule', 'no-such-rule']) expect(JSON.stringify(rows), id).not.toContain(id);
    }
  });

  // Purpose: K4.
  it('one id in two packs in use: a rule closed in one of them is its label; a spell in both stays', async () => {
    const rows = await library(world.playerA);
    expect(blocksOf(rows)[1]).toContain(', twins,');
    expect(blocksOf(rows)[2]).toBe('Also [[spell:both-word|both]].');
  });

  // Purpose: K5.
  it('what one campaign’s packs open opens nothing in another campaign', async () => {
    must(await world.admin.from('members').insert({ campaign_id: world.otherCampaignId, user_id: world.playerA.id, base_role: 'player' }).select());
    const poem = await makePack('Far poem', [{ kind: 'spell', id: 'poem', data: { notes: 'Rhymes with [[spell:lull|a lull]], [[rule:silence|silence]] and [[spell:far-word|far]].' } }]);
    await attach(world.otherCampaignId, poem, 2);
    try {
      expect(one(await library(world.playerA, world.otherCampaignId), 'poem').data.notes).toBe('Rhymes with a lull, silence and [[spell:far-word|far]].');
    } finally {
      await world.admin.from('campaign_packs').delete().eq('pack_id', poem);
      await world.admin.from('packs').delete().eq('id', poem);
    }
  });

  // Purpose: K6.
  it('an item line that names only spells, or only rules, keeps the marks the players may open and no other id', async () => {
    const [spells, ruled] = [await line('spell-card'), await line('rule-card')];
    for (const person of [world.playerA, world.playerB]) {
      expect(await words(person, spells)).toEqual({ notes: PLAYERS_TEXT });
      expect(await words(person, ruled)).toEqual({ notes: PLAYERS_RULES });
      expect(secretsIn([await logOf(person, spells), await logOf(person, ruled)])).toEqual([]);
    }
  });

  // Purpose: K7.
  it('an unidentified item names no spell and no rule: on its face, its line or its log', async () => {
    const face = one(await library(world.playerA), 'sealed-scroll');
    const id = await line('sealed-scroll', false);
    expect(face.name).toBe('Old roll by someone');
    expect(face.data.looks).toBe('Marked with a word and a sign.');
    for (const person of [world.playerA, world.playerB]) {
      expect(await words(person, id)).toEqual({ looks: 'Marked with a word and a sign.' });
      expect(JSON.stringify([await words(person, id), await logOf(person, id), face])).not.toMatch(/lull|silence|far-word|tide-word/);
    }
    must(await world.admin.from('inventory_lines').update({ identified: true, item_data: { notes: TEXT } }).eq('id', id).select('id'));
    expect(await words(world.playerA, id)).toEqual({ notes: PLAYERS_TEXT });
  });

  // Purpose: K8.
  it('a pack attached later opens its spells in the packs the device already holds', async () => {
    const before = await rules(world.playerA);
    const held = before.links.map((l) => ({ pack: l.pack_id, content_rev: l.packs.content_rev, seen_rev: before.seen_rev }));
    expect((await rules(world.playerA, { held, known: before.known_rev })).sent).toEqual([]);
    const link = await attach(world.campaignId, farPackId, 3);
    try {
      const after = await rules(world.playerA, { held, known: before.known_rev });
      expect(after.sent).toContain(packId);
      expect(blocksOf(after.entries)[0]).toContain('[[spell:far-word|a far word]]');
    } finally {
      await world.admin.from('campaign_packs').delete().eq('id', link);
    }
    const gone = await rules(world.playerA, { held, known: before.known_rev });
    expect(gone.sent).toContain(packId);
    expect(JSON.stringify(gone.entries)).not.toContain('far-word');
  });
});
