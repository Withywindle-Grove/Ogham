// SB-3c (#1314, follow-up of SB-3 #881; spec docs/specs/speed-batch.md; migrations
// 20261217120000_sb3c_1314_rules_read_one_pass.sql and 20261217130000_sb3c_1314_secrets_by_pack.sql; hard rule 5): the
// rules read reads the campaign's library in one pass, not a page of 1,000 rows at a time. What it sends must
// not change. TEST project or CI's local database; invented entries. Purposes, each a test below:
//   * for a pack bigger than one page (1,000 rows), the rules read sends the GM and a player every entry the campaign's
//     library sends them page by page, and the GM every hidden part of those entries, beyond the first page too, and
//     none of an entry it does not send; a player gets no hidden part;
//   * the campaign's library, for its other callers, still sends at most 1,000 rows a call, and its pages chained hold
//     every entry once;
//   * a call that asks for a page of no size, or of 0 or fewer rows, gets at most 1,000 rows too, never all of them;
//   * with the pack held and items made known since the device's stamp, `known` holds exactly those items (with the
//     GM's hidden parts of them, and none for a player), and no entry is sent whole;
//   * when what the device says it holds can't be read, the pack is sent whole;
//   * nobody can call private.library_read, which has no limit on its rows, through the API: not a player, nor someone
//     not signed in;
//   * the outsider gets nothing.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { visitorClient } from './testProject.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';
let sparePackId = '';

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
  // The GM's own pack, not on the campaign: the GM may read its hidden part, and the rules read must not send it.
  const spare = await world.gm.db.rpc('import_pack', {
    meta: { name: 'Spare floats', version: '1', kind: 'setting', format_version: 2, source: '', notes: '' },
    entries: [{ kind: 'item', pack_entry_id: 'sb3c-spare', name: 'Spare float', data: { category: 'goods', maker: MAKER, gmOnly: ['maker'] } }],
    replace_pack_id: null,
  });
  if (spare.error) throw spare.error;
  sparePackId = spare.data as string;
  expect(must(await world.gm.db.from('library_entry_secrets').select('id').eq('pack_id', sparePackId))).toHaveLength(1);
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, option_choices: {}, priority: 10 }).select());
}, 300_000);

afterAll(async () => {
  for (const id of [packId, sparePackId]) if (id) await world.admin.from('packs').delete().eq('id', id);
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
    const sentIds = new Set(gm.entries.map((e) => e.id));
    expect(gm.secrets.filter((s) => !sentIds.has(s.id))).toEqual([]);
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

  it('gives at most 1,000 rows for a page of no size, of 0 or fewer rows, or of too many', () => {
    // Purpose: private.library_read reads every row when it is given no limit, so public.campaign_library must never hand
    // it an empty one: a page of no size, or of 5,000, is 1,000 rows, and one of 0 or fewer is one row, for the GM and for
    // a player. Counted in the database: the API itself cuts any answer at 1,000 rows, which would hide a missing limit.
    for (const person of [world.gm, world.playerA]) {
      // The library is read for the campaign that `me` names, so the person is set before it is read.
      const read = runSql(
        sqlTarget(),
        `with me as materialized (
           select '${world.campaignId}'::uuid as campaign, set_config('request.jwt.claims', '${JSON.stringify({ sub: person.id, role: 'authenticated' })}', true) as claims
         )
         select asked.size, (select count(*)::integer from public.campaign_library(me.campaign, array['${packId}'::uuid], null, asked.size)) as rows
         from me cross join (values (1, null::integer), (2, 0), (3, -1), (4, 5000)) asked(place, size)
         where me.claims is not null order by asked.place`,
      );
      expect(JSON.parse(read)).toEqual([{ size: null, rows: 1000 }, { size: 0, rows: 1 }, { size: -1, rows: 1 }, { size: 5000, rows: 1000 }]);
    }
  });

  it('sends in `known` only the items made known since the device\'s stamp, when the pack is held', async () => {
    // Purpose: with every pack held under the same stamps, nothing is sent whole, and `known` holds exactly the items made
    // known since the stamp the device sends (the GM with their hidden parts, a player with none), from anywhere in the
    // pack.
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
    const player = await rulesOf(world.playerA, { held, known: before.known_rev });
    expect(player.secrets).toEqual([]);
    expect(JSON.stringify(player)).not.toContain(MAKER);
  });

  it('sends the pack whole when what the device says it holds cannot be read', async () => {
    // Purpose: a `held` that is not a list, or whose line names no pack of the campaign or gives no stamps, matches
    // nothing, so the pack is sent whole; the read never fails and never leaves the device without it.
    for (const held of [{}, [{ pack: 'x' }], [{ pack: packId }]]) {
      const rules = await rulesOf(world.playerA, { held });
      expect(rules.sent, JSON.stringify(held)).toContain(packId);
      expect(rules.entries.filter((e) => e.pack_id === packId), JSON.stringify(held)).toHaveLength(COUNT);
    }
  });

  it('nobody calls private.library_read through the API', async () => {
    // Purpose: private.library_read gives every row at once when asked with no limit, and signed-in people may run it (the
    // rules read calls it as them), so the API must not offer it: a player's call and a visitor's are both refused.
    const args = { campaign: world.campaignId, packs: [packId], after_id: null, page_size: null };
    for (const db of [world.playerA.db, visitorClient(world.project)]) {
      const direct = await db.schema('private').rpc('library_read', args);
      expect([direct.data, direct.error?.code]).toEqual([null, 'PGRST106']); // the schema is not one the API offers
      const open = await db.rpc('library_read', args);
      expect([open.data, open.error?.code]).toEqual([null, 'PGRST202']); // and the public schema has no such function
    }
  });

  it('sends the outsider nothing', async () => {
    // Purpose: someone outside the campaign reads none of it, in one pass as in pages.
    const rules = await rulesOf(world.outsider);
    expect(rules.entries).toEqual([]);
    expect(rules.secrets).toEqual([]);
    expect((await pagesOf(world.outsider)).flat()).toEqual([]);
  });
});
