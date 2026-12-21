// SC-1, a file's visibility (spec docs/specs/shared-scenarios.md; hard rule 5): who gets a campaign file, read through
// the app's own read of the maps and handouts a person may see (`loadRevealedImages`: the asset rows, then a signed link
// to each). Each rule in both directions: who reads the file (its name and a link), and who reads nothing of it.
import { expect } from 'vitest';
import { loadRevealedImages } from '../../modules/expedition/placePlay.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';
import type { CampaignHandle, FileHandle, FileValues } from './sceneBuilder.ts';

const mirrors = {
  rule: 'private.can_read_file and the policy "assets: read by visibility" (newest in supabase/migrations/20261218110000_ho2_dm_copy_per_group.sql)',
  test: 'supabase/tests/access-rules.test.ts, "assets and files"',
};

const EVERYONE: Who[] = ['gm', 'playerA', 'playerB', 'outsider'];

async function aFile(ctx: ScenarioContext, values: FileValues): Promise<{ campaign: CampaignHandle; file: FileHandle }> {
  const campaign = await ctx.build.campaign();
  return { campaign, file: await ctx.build.file(campaign, values) };
}

/** Each named person reads the file (its name, with a link) or nothing of it, as `readers` says. */
async function readBy(ctx: ScenarioContext, campaign: CampaignHandle, file: FileHandle, readers: Who[]): Promise<void> {
  for (const who of EVERYONE) {
    const images = await ctx.read(who, (db) => loadRevealedImages(db, campaign.id));
    if (readers.includes(who)) {
      expect(
        images.map((image) => ({ name: image.name, link: image.url !== null })),
        `${who} reads "${file.name}" with a link (${ctx.side})`,
      ).toEqual([{ name: file.name, link: true }]);
    } else {
      expect(JSON.stringify(images).includes(file.name), `${who} reads nothing of "${file.name}" (${ctx.side})`).toBe(false);
      expect(images, `${who} gets no file (${ctx.side})`).toEqual([]);
    }
  }
}

export const scenarios: Scenario[] = [
  {
    says: "a file for the GM's eyes is the GM's alone: the GM reads it, and no player nor an outsider reads its name or gets a link",
    mirrors,
    async run(ctx) {
      const { campaign, file } = await aFile(ctx, { visibility: 'gm', kind: 'map', name: 'The sunken chapel' });
      await readBy(ctx, campaign, file, ['gm']);
    },
  },
  {
    says: 'a file shown to all is every member\'s: the GM and both players read it, and an outsider reads nothing of it',
    mirrors,
    async run(ctx) {
      const { campaign, file } = await aFile(ctx, { visibility: 'all', name: 'Ferry timetable' });
      await readBy(ctx, campaign, file, ['gm', 'playerA', 'playerB']);
    },
  },
  {
    says: "a file shown to Player A is Player A's and the GM's: Player B and an outsider read nothing of it",
    mirrors,
    async run(ctx) {
      const { campaign, file } = await aFile(ctx, { visibility: 'users', shownTo: ['playerA'], name: 'The drowned priest’s letter' });
      await readBy(ctx, campaign, file, ['gm', 'playerA']);
    },
  },
  {
    says: "a file shown to Player B is Player B's and the GM's: Player A and an outsider read nothing of it",
    mirrors,
    async run(ctx) {
      const { campaign, file } = await aFile(ctx, { visibility: 'users', shownTo: ['playerB'], name: 'A note from the weir-keeper' });
      await readBy(ctx, campaign, file, ['gm', 'playerB']);
    },
  },
];
