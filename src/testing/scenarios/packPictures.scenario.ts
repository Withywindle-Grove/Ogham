// Who reads the pictures kept with a pack (spec docs/specs/print-sheets.md, PRS3; prs-7; hard rule 5): a player reads the
// empty pages of the setting's printed sheet and no other picture. Read through the app's own reads of a pack's pictures
// (`loadKeptPictures`, the names; `loadPackPicture`, the bytes). The invented pack is
// scripts/fixtures/printed-sheet.fixture.json, with a map whose id is a page's. Every way round the rule on the real
// database: supabase/tests/print-1977-sheet-pages.test.ts.
import { expect } from 'vitest';
import FIXTURE from '../../../scripts/fixtures/printed-sheet.fixture.json?raw';
import { packPicturePath } from '../../core/files.ts';
import { loadPackPicture } from '../../modules/expedition/placeMap.ts';
import { attachPack, detachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { addPackPicture, loadKeptPictures, packPictureName, type PackPicture } from '../../modules/library/packPictures.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const mirrors = {
  rule: 'private.can_read_pack_file (newest in supabase/migrations/20270102001020_print_1977_players_read_sheet_pages.sql)',
  test: 'supabase/tests/print-1977-sheet-pages.test.ts',
};

const PAGES: PackPicture[] = [
  { kind: 'sheet', id: 'lm-sheet-back' },
  { kind: 'sheet', id: 'lm-sheet-front' },
];
/** A map with a page's id, a map, and a person's picture. */
const OTHERS: PackPicture[] = [
  { kind: 'map', id: 'lm-sheet-front' },
  { kind: 'map', id: 'lm-map-weir' },
  { kind: 'art', id: 'lm-art-osk' },
];

/** The invented pack in the GM's library, each picture kept with it by the app's own command. */
async function packWithPictures(ctx: ScenarioContext): Promise<string> {
  const read = readPackJson(FIXTURE);
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  for (const picture of [...PAGES, ...OTHERS]) {
    await ctx.as('gm', addPackPicture, { packId, ownerUserId: ctx.who('gm').userId, mapId: picture.id, type: picture.kind, image: new Blob([`${picture.kind} ${picture.id}`], { type: 'image/png' }) });
  }
  return packId;
}

/** This person reads these pictures of the pack, by name and by their bytes, and no other. */
async function readsOnly(ctx: ScenarioContext, who: Who, packId: string, pictures: PackPicture[]) {
  const names = await ctx.read(who, (db) => loadKeptPictures(db, packId));
  expect([...(names ?? [])].sort(), `${who} (${ctx.side})`).toEqual(pictures.map(packPictureName).sort());
  for (const picture of [...PAGES, ...OTHERS]) {
    const bytes = await ctx.read(who, (db) => loadPackPicture(db, packPicturePath(packId, packPictureName(picture))));
    expect(bytes ? await bytes.text() : null, `${who}: ${picture.kind} ${picture.id} (${ctx.side})`).toBe(pictures.includes(picture) ? `${picture.kind} ${picture.id}` : null);
  }
}

export const scenarios: Scenario[] = [
  {
    says: "the players of a campaign that uses a pack read the pages of its printed sheet, and no map or person's picture of it; the GM reads them all, and an outsider none",
    mirrors,
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      const packId = await packWithPictures(ctx);
      for (const who of ['playerA', 'outsider'] as const) await readsOnly(ctx, who, packId, []);
      await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
      await readsOnly(ctx, 'gm', packId, [...PAGES, ...OTHERS]);
      for (const who of ['playerA', 'playerB'] as const) await readsOnly(ctx, who, packId, PAGES);
      await readsOnly(ctx, 'outsider', packId, []);
    },
  },
  {
    says: 'a printed sheet closes to the players when their campaign no longer uses the pack',
    mirrors,
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      const packId = await packWithPictures(ctx);
      const link = await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
      await readsOnly(ctx, 'playerA', packId, PAGES);
      await ctx.as('gm', detachPack, { campaignId: campaign.id, campaignPackId: link.id });
      await readsOnly(ctx, 'playerA', packId, []);
    },
  },
  {
    says: "a player keeps no picture with the GM's pack, a printed sheet's page neither",
    mirrors,
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      const packId = await packWithPictures(ctx);
      await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
      await ctx.refused('playerA', addPackPicture, { packId, ownerUserId: ctx.who('gm').userId, mapId: PAGES[0]!.id, type: PAGES[0]!.kind, image: new Blob(['mine'], { type: 'image/png' }) });
      // Claiming to own the pack passes the app's check; the bucket's own rule refuses it.
      await ctx.refused('playerA', addPackPicture, { packId, ownerUserId: ctx.who('playerA').userId, mapId: PAGES[0]!.id, type: PAGES[0]!.kind, image: new Blob(['mine'], { type: 'image/png' }) });
      await readsOnly(ctx, 'gm', packId, [...PAGES, ...OTHERS]);
    },
  },
];
