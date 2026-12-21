// SC-4, a patch naming a secret condition (spec docs/specs/shared-scenarios.md; KG-2, review of #1062 Important 3 and
// local review 2 of #1062 Important 1; hard rule 5): a patch whose ids reach a secret condition carries that condition's
// id, so it is the GM's whatever it changes, by its current id or by an old id (`replaces`), an old id two secret
// conditions both claim included; an id a plain condition still has is that condition, so a patch on it stays the
// players'. Both directions: the GM reads every patch, the players read the plain one. The GM imports the invented pack
// with three more conditions, attaches it, then updates it with the patches (an update's line is worked out against the
// entries the pack already has, as in the database test), all through the app's commands.
import { expect } from 'vitest';
import { loadLog } from '../../core/events.ts';
import { attachPack, loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { readEntries, rowsOf } from '../../modules/library/entryRead.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { INVENTED_PACK } from './inventedPack.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const mirrors = {
  rule: 'private.patch_hides_target_field and the policy on library_entries (supabase/migrations/20261212130000_kpg_patch_old_id.sql, 20261212220000_kpg_patch_old_id_per_pack.sql, newest in 20261212234500_kpg_old_id_whole_entry.sql; ids trimmed in 20261213030000_kpg_old_id_blanks.sql)',
  test: 'supabase/tests/kg2-secret-statuses.test.ts: "an icon-only patch on a secret condition reaches no player …", "a symbol-only patch naming a secret condition by its old id …", "a patch naming an id a plain condition still has stays the players\' …", "a patch naming an old id two secret conditions both claim is the GM\'s …"',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];

/** A secret condition renamed in its pack: it was "marsh-cold", and it claims two more old ids. Players see "Shivering". */
const MARSH_CHILL = { id: 'marsh-chill', name: 'Marsh chill', appearsAs: 'Shivering', replaces: ['marsh-cold', 'reed-itch', 'fen-ague'], gmOnly: ['name'] };
/** A plain condition that still has an id Marsh chill's `replaces` lists. */
const REED_ITCH = { id: 'reed-itch', name: 'Reed itch' };
/** A second secret condition claiming "fen-ague" too. Players see "Pale". */
const FEN_SHADE = { id: 'fen-shade', name: 'Fen shade', appearsAs: 'Pale', replaces: ['fen-ague'], gmOnly: ['name'] };

/** Four patches, each changing only a symbol: no hidden part of any condition. */
const PATCHES = {
  // Heron fever (the invented pack's secret condition) by its own id.
  heron: { id: 'heron-mark', match: { kind: 'condition', ids: ['heron-fever'] }, change: { icon: '☽' } },
  // Marsh chill by the old id it alone claims.
  chill: { id: 'chill-mark', match: { kind: 'condition', ids: ['marsh-cold'] }, change: { icon: '❄' } },
  // The plain Reed itch by its own id: Marsh chill's claim on it finds nothing.
  itch: { id: 'itch-mark', match: { kind: 'condition', ids: ['reed-itch'] }, change: { icon: '✳' } },
  // An old id Marsh chill and Fen shade both claim.
  ague: { id: 'ague-mark', match: { kind: 'condition', ids: ['fen-ague'] }, change: { icon: '✦' } },
};

/** The invented pack with the three conditions above, at `version`, with `patches`. */
function packWith(version: string, patches: object[]): ReadPack {
  const read = readPackJson(JSON.stringify({ ...INVENTED_PACK, meta: { ...INVENTED_PACK.meta, version }, conditions: [...INVENTED_PACK.conditions, MARSH_CHILL, REED_ITCH, FEN_SHADE], ...(patches.length > 0 ? { patches } : {}) }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

interface Patched {
  campaignId: string;
  packId: string;
  /** The ids of each person's log lines before the update, so the update's own lines can be told apart. */
  before: Map<Who, Set<string>>;
}

/** What a person reads of the pack: its entries (the shared read of the table, by the access rule), the campaign's library, and their log. */
async function packRead(ctx: ScenarioContext, who: Who, put: { campaignId: string; packId: string }) {
  return ctx.read(who, async (db) => {
    const entries = rowsOf(await readEntries(db, { packIds: [put.packId] }));
    if (!entries) throw new Error(`${who} could not read the entries (${ctx.side})`);
    return {
      entries: entries.map((e) => ({ packEntryId: e.packEntryId, data: e.data })),
      library: await loadCampaignEntries(db, put.campaignId, undefined, async () => {}, who !== 'gm'),
      log: (await loadLog(db, put.campaignId, { verbose: true }))?.events ?? [],
    };
  });
}

/** A campaign using the pack with the three conditions, then the GM's update that adds the four patches. */
async function patched(ctx: ScenarioContext): Promise<Patched> {
  const campaign = await ctx.build.campaign();
  await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: packWith('1.0.0', []) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const put = { campaignId: campaign.id, packId };
  const before = new Map<Who, Set<string>>();
  for (const who of ['gm', ...PLAYERS] as Who[]) before.set(who, new Set((await packRead(ctx, who, put)).log.map((e) => e.id)));
  await ctx.as('gm', updatePack, { packId, ownerUserId: ctx.who('gm').userId, pack: packWith('1.0.1', Object.values(PATCHES)) });
  return { ...put, before };
}

/** Everything a person reads of the pack after the update, as one text: entries, library, and the update's lines. */
async function readAfter(ctx: ScenarioContext, who: Who, put: Patched): Promise<string> {
  const read = await packRead(ctx, who, put);
  const seen = put.before.get(who) ?? new Set<string>();
  return JSON.stringify({ entries: read.entries, library: read.library, lines: read.log.filter((e) => !seen.has(e.id)).map((e) => ({ before: e.before, after: e.after })) });
}

/** The patches a person reads, each as text, from the entries table. */
async function patchesRead(ctx: ScenarioContext, who: Who, put: Patched): Promise<string[]> {
  const read = await packRead(ctx, who, put);
  return read.entries.map((e) => JSON.stringify(e.data)).filter((data) => data.includes('"match"'));
}

const leaksIn = (read: string, words: readonly string[]) => words.filter((word) => read.includes(word));

export const scenarios: Scenario[] = [
  {
    says: "a patch on a secret condition that changes only its symbol reaches no player, by a read or the update's line; the GM reads it",
    mirrors,
    async run(ctx) {
      const put = await patched(ctx);
      for (const who of PLAYERS) {
        expect(leaksIn(await readAfter(ctx, who, put), ['heron-fever', 'heron-mark']), `${who} reads no patch naming Heron fever (${ctx.side})`).toEqual([]);
      }
      expect((await patchesRead(ctx, 'gm', put)).some((p) => p.includes('"heron-fever"')), `the GM reads the patch (${ctx.side})`).toBe(true);
    },
  },
  {
    says: "a patch that changes only a secret condition's symbol and names it by its old id reaches no player, by a read or the update's line; the GM reads it",
    mirrors,
    async run(ctx) {
      const put = await patched(ctx);
      for (const who of PLAYERS) {
        expect(leaksIn(await readAfter(ctx, who, put), ['marsh-cold', 'marsh-chill', 'chill-mark']), `${who} reads no patch naming Marsh chill's old id (${ctx.side})`).toEqual([]);
      }
      expect((await patchesRead(ctx, 'gm', put)).some((p) => p.includes('"marsh-cold"')), `the GM reads the patch (${ctx.side})`).toBe(true);
    },
  },
  {
    says: "a patch naming an id a plain condition still has stays the players', though a secret condition's replaces lists it",
    mirrors,
    async run(ctx) {
      const put = await patched(ctx);
      for (const who of ['gm', ...PLAYERS] as Who[]) {
        expect((await patchesRead(ctx, who, put)).some((p) => p.includes('"reed-itch"')), `${who} reads the patch on Reed itch (${ctx.side})`).toBe(true);
      }
    },
  },
  {
    says: "a patch naming an old id two secret conditions both claim is the GM's, and no player reads it",
    mirrors,
    async run(ctx) {
      const put = await patched(ctx);
      for (const who of PLAYERS) {
        expect(leaksIn(await readAfter(ctx, who, put), ['fen-ague', 'ague-mark']), `${who} reads no patch naming the old id both claim (${ctx.side})`).toEqual([]);
      }
      expect((await patchesRead(ctx, 'gm', put)).some((p) => p.includes('"fen-ague"')), `the GM reads the patch (${ctx.side})`).toBe(true);
    },
  },
];
