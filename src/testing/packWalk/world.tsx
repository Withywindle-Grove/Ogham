// The campaign a pack walk plays in (`npm run pack:walk`, #2867): the packs given, brought in and attached by the app's
// own commands on the stand-in database, their options chosen, and the sheet's fields added as the GM's device adds them.
import { cleanup, renderHook } from '@testing-library/react';
import { useState } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { forgetCampaignSetting, loadCampaignSetting } from '../../app/campaignSetting.ts';
import { useFieldsFromPacks } from '../../app/packFields.ts';
import { loadFieldDefinitions, type FieldDefinition } from '../../modules/characters/fields.ts';
import { attachPack, setPackOptions } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import type { ReadPack } from '../../modules/library/packFile.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { standInWorld, type StandInWorld } from '../standInWorld.ts';
import { Stuck, until } from './hand.ts';
import type { About } from './report.ts';

export interface WalkWorld {
  world: StandInWorld['world'];
  ctx: StandInWorld['ctx'];
  campaign: { id: string; name: string };
  gm: () => Promise<{ db: Db; user: CurrentUser }>;
  player: () => Promise<{ db: Db; user: CurrentUser }>;
  /** The setting and the fields as the player's device reads them. */
  setting: CampaignSetting;
  fieldDefs: FieldDefinition[];
}

/** A command's own refusal can hold a pack's words: only where it stopped is kept. */
const stuck = (at: About): never => {
  throw new Stuck(at);
};

/** What an option is set to, by its id; an option left out keeps the choice the campaign starts with. */
export type Chosen = ReadonlyMap<string, string>;

export async function makeWorld(packs: readonly ReadPack[], chosen: Chosen = new Map()): Promise<WalkWorld> {
  const stand = standInWorld();
  const { ctx, world } = stand;
  const campaign = await ctx.build.campaign({ settings: { characterApproval: true } } as never);
  for (const pack of packs) {
    const packId = await ctx.as('gm', importPack, { pack }).catch(() => stuck('import'));
    const link = await ctx.as('gm', attachPack, { campaignId: campaign.id, packId }).catch(() => stuck('attach'));
    const own = new Set(pack.entries.filter((e) => e.kind === 'option').map((e) => e.packEntryId));
    const mine = [...chosen].filter(([option]) => own.has(option));
    if (mine.length === 0) continue;
    const row = world.tables.campaign_packs.find((r) => r.id === link.id);
    await ctx.as('gm', setPackOptions, { campaignId: campaign.id, campaignPackId: link.id, optionChoices: { ...(row?.option_choices as Record<string, string>), ...Object.fromEntries(mine) } }).catch(() => stuck('options'));
  }
  await addFields(stand, campaign.id);
  const { db, user } = await stand.signIn('playerA');
  forgetCampaignSetting();
  const [setting, fieldDefs] = await Promise.all([loadCampaignSetting(db, user.id, campaign.id), loadFieldDefinitions(db, campaign.id)]);
  if (!setting || !fieldDefs) throw new Stuck('setting');
  return { world, ctx, campaign, gm: () => stand.signIn('gm'), player: () => stand.signIn('playerA'), setting, fieldDefs };
}

/** The sheet's fields come from the packs by themselves, once the GM's device opens the campaign (packFields.ts). */
async function addFields(stand: StandInWorld, campaignId: string): Promise<void> {
  const { db, user } = await stand.signIn('gm');
  forgetCampaignSetting();
  const setting = await loadCampaignSetting(db, user.id, campaignId);
  if (!setting?.all.some((e) => e.kind === 'fieldTemplate')) return;
  const before = stand.world.tables.field_definitions.length;
  const hook = renderHook(() => {
    const [fields, setFields] = useState<FieldDefinition[]>(() => []);
    useFieldsFromPacks(db, user, { id: campaignId }, { setting, fields, settings: {} }, () => void loadFieldDefinitions(db, campaignId).then((read) => read && setFields(read)));
    return fields.length;
  });
  await until(() => hook.result.current > 0 || stand.world.tables.field_definitions.length > before, 3000);
  cleanup();
}
