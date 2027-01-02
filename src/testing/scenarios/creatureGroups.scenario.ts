// Two groups of one creature met at one place, one of them only by chance (#2096, #2010, #2446; docs/07 §2, `contents`): what an encounter keeps of them, and
// that no player reads their marks, their numbers or their hit points (hard rule 5). Invented names.
import { expect } from 'vitest';
import { metCardParts } from '../../app/placeMeet.ts';
import { foesXpRows } from '../../modules/characters/foesXp.ts';
import { answerSurprise } from '../../modules/expedition/encounterSteps.ts';
import { otherSideName } from '../../modules/expedition/encounterSequence.ts';
import { meetEncounter, type MeetPiece } from '../../modules/expedition/encounterPlay.ts';
import { readSceneForPlayers } from '../../modules/expedition/sceneForPlayers.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { leaksIn, logRead, readText, type Scenario } from './scenario.ts';

const LURKER = { id: 'bog-lurker', name: 'Bog lurker', shortName: 'Lurkers', hp: '2d8' };
/** The ids are the groups' marks, and the hit points numbers long enough to find in a read. */
const DAY_HP = 48213077;
const NIGHT_HP = 59317066;
const REEDS = {
  id: 'the-reeds',
  name: 'The Reeds',
  type: 'location',
  contents: [
    { id: 'lurkers-by-day-7q', statBlockId: LURKER.id, count: 1, hp: DAY_HP },
    { id: 'lurkers-by-night-7q', statBlockId: LURKER.id, count: 2, hp: NIGHT_HP, ifMet: true },
  ],
  gm: { text: { blocks: [{ title: 'By night', box: [{ p: 'Lurkers rise.' }], tap: { fight: ['lurkers-by-night-7q'] } }] } },
};

export const scenarios: Scenario[] = [
  {
    says: 'an encounter with two groups of one creature keeps both, each with its number and its hit points; the other side goes by the creature’s name, its XP is one row with the sum, and no player reads a group’s mark, its hit points or that it is met only by chance',
    mirrors: { rule: 'public.meet_encounter in supabase/migrations/20261226021622_fight_2074_multiplied_count.sql, and the policies of public.waiting_encounters', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const campaign = await ctx.build.campaign({ mode: 'adventure' });
      await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
      const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'reed-road', name: 'The Reed Road', version: '1.0.0', kind: 'adventure' }, statBlocks: [LURKER], locations: [REEDS] }));
      if (!read.ok) throw new Error(read.message);
      // The importer keeps the groups' marks on the GM's place entry.
      expect(read.pack.entries.find((e) => e.kind === 'location')!.data.contents).toEqual(REEDS.contents);
      const packId = await ctx.as('gm', importPack, { pack: read.pack });
      await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
      const reeds = await ctx.build.place(campaign, { name: REEDS.name, pack_id: packId, pack_entry_id: REEDS.id });
      await ctx.build.visit(reeds);

      const pieces: MeetPiece[] = [
        { statBlockId: LURKER.id, count: 1, hp: [DAY_HP] },
        { statBlockId: LURKER.id, count: 2, hp: [NIGHT_HP, null] },
      ];
      const met = await ctx.as('gm', meetEncounter, { campaignId: campaign.id, placeId: reeds.id, pieces });
      expect(met.pieces, ctx.side).toEqual(pieces);
      expect((await ctx.stored('waiting_encounters', { id: met.id })).map((w) => w.pieces), ctx.side).toEqual([pieces]);

      const { details, others } = metCardParts(met.pieces!, { packs: [{ packId }], entries: [{ packId, kind: 'statBlock', packEntryId: LURKER.id, name: LURKER.name, data: LURKER }] });
      expect(details.map((d) => [d.count, d.shown.line.map((f) => f.value)])).toEqual([[null, [String(DAY_HP)]], ['2', [`${NIGHT_HP}, 2d8`]]]);
      const answer = await ctx.as('gm', answerSurprise, { campaignId: campaign.id, encounterId: met.id, run: 1, otherName: otherSideName(others), answer: 'neither' });
      expect(answer.otherName, ctx.side).toBe('Lurkers');
      expect(foesXpRows(met.pieces!.map((p) => ({ id: p.statBlockId!, name: LURKER.name, count: p.count, data: LURKER }))).map((r) => [r.id, r.count])).toEqual([[LURKER.id, 3]]);

      const secrets = ['lurkers-by-day-7q', 'lurkers-by-night-7q', String(DAY_HP), String(NIGHT_HP), 'ifMet'];
      const everything = async (who: 'gm' | 'playerA' | 'outsider') =>
        readText(
          await ctx.read(who, async (db) => {
            const encounters = await db.from('waiting_encounters').select('*').eq('campaign_id', campaign.id);
            const entries = await readEntries(db, { packIds: [packId], hidden: true });
            const events = await db.from('events').select('*').eq('campaign_id', campaign.id);
            // A read that failed would pass as one that tells nothing.
            expect([encounters.error, events.error, entries.kind === 'couldNotRead'], `${who} (${ctx.side})`).toEqual([null, null, false]);
            return { encounters: encounters.data, entries, events: events.data, scene: await readSceneForPlayers(db, campaign.id) };
          }),
        ) + (await logRead(ctx, who, campaign.id)).all;
      expect(leaksIn(await everything('gm'), secrets), `the GM reads them all (${ctx.side})`).toEqual(secrets);
      for (const who of ['playerA', 'outsider'] as const) expect(leaksIn(await everything(who), secrets), `${who} (${ctx.side})`).toEqual([]);
    },
  },
];
