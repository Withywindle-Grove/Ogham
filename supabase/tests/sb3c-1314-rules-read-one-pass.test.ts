// SB-3c (#1314, follow-up of SB-3 #881; spec docs/specs/speed-batch.md; migration
// 20261217120000_sb3c_1314_rules_read_one_pass.sql; hard rule 5): the rules read reads the campaign's library in one
// pass, not a page of 1,000 rows at a time. What it sends must not change. TEST project or CI's local database;
// invented entries. Purposes, each a test below:
//   * for a pack bigger than one page (1,000 rows), the rules read sends the GM and a player every entry the campaign's
//     library sends them page by page, and the GM every hidden part of those entries, beyond the first page too; a
//     player gets no hidden part;
//   * the campaign's library, for its other callers, still sends at most 1,000 rows a call, and its pages chained hold
//     every entry once;
//   * with the pack held and items made known since the device's stamp, `known` holds exactly those items (with the
//     GM's hidden parts of them), and no entry is sent whole;
//   * the outsider gets nothing.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';

const COUNT = 1_150;
// Every 40th item holds a GM-only field: about 29 hidden parts, spread over the whole pack.
const hidden = (i: number) => i % 40 === 0;
const MAKER = 'The weir keeper';
const ENTRIES = Array.from({ length: COUNT }, (_, i) => ({
  kind: 'item',
  pack_entry_id: `sb3c-item-${String(i).padStart(4, '0')}`,
  name: `Reed float ${i}`,
  data: { category: 'goods', description: `An invented reed float, number ${i}.`, ...(hidden(i) ? { maker: MAKER, gmOnly: ['maker'] } : {}) },
}));
const HIDDEN_COUNT = ENTRIES.filter((_, i) => hidden(i)).length;

type Row = { id: string; pack_id: string; kind: string; pack_entry_id: string; name: string; data: Record<string, unknown>; removed: boolean };
type Rules = { sent: string[]; entries: Row[]; secrets: { id: string; data: Record<string, unknown> }[]; known: Row[]; known_rev: number; seen_rev: number; links: { pack_id: string; packs: { content_rev: number } | null }[] };

beforeAll(async () => {
  world = await buildWorld();
  const made = await world.gm.db.rpc('import_pack', {
    meta: { name: 'Weir floats', version: '1', kind: 'setting', format_version: 2, source: '', notes: '' },
    entries: ENTRIES,
    replace_pack_id: null,
  });
  if (made.error) throw made.error;
  packId = made.data as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, option_choices: {}, priority: 10 }).select());
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));

/** The campaign's library, a page at a time (as the device read it before SB-2), chained by the last row's id. */
async function pagesOf(person: Person) {
  const pages: Row[][] = [];
  let after: string | null = null;
  for (;;) {
    const { data, error } = await person.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId], after_id: after, page_size: 1000 });
    if (error) throw new Error(error.message);
    const page = (data ?? []) as Row[];
    pages.push(page);
    if (page.length < 1000) return pages;
    after = page[page.length - 1]!.id;
  }
}

async function rulesOf(person: Person, args: Record<string, unknown> = {}) {
  const { data, error } = await person.db.rpc('campaign_rules', { campaign: world.campaignId, ...args });
  if (error) throw new Error(error.message);
  return data as Rules;
}

describe('the rules read in one pass (SB-3c, #1314)', () => {
  it('sends the GM and a player every entry the library sends them page by page, past the first 1,000 rows', async () => {
    // Purpose: for a pack bigger than one page, the one-pass read sends each person exactly the library's rows, and the
    // GM every hidden part of them (beyond the first page too); a player gets no hidden part.
    for (const person of [world.gm, world.playerA]) {
      const chained = (await pagesOf(person)).flat();
      const rules = await rulesOf(person);
      expect(rules.sent).toContain(packId);
      expect(byId(rules.entries.filter((e) => e.pack_id === packId))).toEqual(byId(chained));
      expect(chained.length).toBe(COUNT);
    }
    const gm = await rulesOf(world.gm);
    const gmSecrets = gm.secrets.filter((s) => gm.entries.some((e) => e.id === s.id && e.pack_id === packId));
    expect(gmSecrets).toHaveLength(HIDDEN_COUNT);
    expect(gmSecrets.every((s) => s.data.maker === MAKER)).toBe(true);
    const player = await rulesOf(world.playerA);
    expect(player.secrets).toEqual([]);
    expect(JSON.stringify(player)).not.toContain(MAKER);
  });

  it('keeps the campaign\'s library a page of at most 1,000 rows a call for its other callers', async () => {
    // Purpose: public.campaign_library still pages (its callers rely on it): no call sends more than 1,000 rows, and the
    // pages chained hold every entry once.
    const pages = await pagesOf(world.gm);
    expect(pages.length).toBe(2);
    expect(pages.every((p) => p.length <= 1000)).toBe(true);
    const ids = pages.flat().map((r) => r.id);
    expect(new Set(ids).size).toBe(COUNT);
    const { data, error } = await world.gm.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId], page_size: 5000 });
    if (error) throw new Error(error.message);
    expect((data as Row[]).length).toBe(1000);
  });

  it('sends in `known` only the items made known since the device\'s stamp, when the pack is held', async () => {
    // Purpose: with every pack held under the same stamps, nothing is sent whole, and `known` holds exactly the items made
    // known since the stamp the device sends (the GM with their hidden parts), from anywhere in the pack.
    const before = await rulesOf(world.gm);
    const held = before.links.map((l) => ({ pack: l.pack_id, content_rev: l.packs?.content_rev ?? 0, seen_rev: before.seen_rev }));
    const made = [ENTRIES[0]!, ENTRIES[1]!, ENTRIES[COUNT - 30]!].map((e) => e.pack_entry_id);
    must(await world.admin.from('known_items').insert(made.map((item_id) => ({ campaign_id: world.campaignId, item_id }))).select('item_id'));
    for (const person of [world.gm, world.playerA]) {
      const rules = await rulesOf(person, { held, known: before.known_rev });
      expect(rules.sent).toEqual([]);
      expect(rules.entries).toEqual([]);
      expect(rules.known.map((e) => e.pack_entry_id).sort()).toEqual([...made].sort());
    }
    const gm = await rulesOf(world.gm, { held, known: before.known_rev });
    expect(gm.secrets.map((s) => s.id).sort()).toEqual(gm.known.filter((e) => hidden(Number(e.pack_entry_id.slice(-4)))).map((e) => e.id).sort());
    expect(gm.secrets).toHaveLength(2);
  });

  it('sends the outsider nothing', async () => {
    // Purpose: someone outside the campaign reads none of it, in one pass as in pages.
    const rules = await rulesOf(world.outsider);
    expect(rules.entries).toEqual([]);
    expect(rules.secrets).toEqual([]);
    expect((await pagesOf(world.outsider)).flat()).toEqual([]);
  });
});
