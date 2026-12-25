// The stand-in's copy of the load word the database keeps (carrier_loads.tier), where coin takes slots or a score moves the
// limit (#1872; arch3-1's split of fakeDb.ts, one file per module). The word is worked out as it is read, by the app's own
// reading (`readCarried`), where the database keeps it at each change; so the stand-in writes no "is now" line. In a
// campaign whose setting has neither rule nothing is worked out: a test gives the rows it needs, as before. Held to the
// database by src/testing/scenarios/coinInSlots.scenario.ts. The copies, checked by the function-lineage check (#1546):
// mirrors: private.load_tier_words from 20261230000030_pack_1872_coin_in_slots.sql
// mirrors: private.score_limit_add from 20261230000030_pack_1872_coin_in_slots.sql
// mirrors: private.stored_score from 20261230000030_pack_1872_coin_in_slots.sql
import { tierWords } from '../../app/packHelpers.ts';
import { encumbranceModeOf } from '../../core/campaignSettings.ts';
import { campaignLoad, readCarried } from '../../modules/inventory/carriedReading.ts';
import { inventoryOf } from '../../modules/inventory/inventory.ts';
import { coinsOf } from '../../modules/inventory/purse.ts';
import type { TreasureSwitch } from '../../modules/inventory/treasureSwitch.ts';
import { packsOf, type CampaignEntry } from '../../modules/library/campaignPacks.ts';
import type { EntryKind } from '../../modules/library/packFile.ts';
import { settingInPlay } from '../../modules/library/settingInPlay.ts';

type Row = Record<string, unknown>;

const RULES = ['coinsPerSlot', 'scoreLimit'];

/** Brings each such campaign's kept words up to its rows as they are now. */
export function withLoadWords(tables: Record<string, Row[]>): void {
  for (const campaign of tables.campaigns!) {
    const mode = encumbranceModeOf(campaign.settings);
    if (mode === 'none') continue;
    const links = tables.campaign_packs!.filter((cp) => cp.campaign_id === campaign.id);
    const rows = tables.library_entries!.filter((e) => links.some((cp) => cp.pack_id === e.pack_id));
    if (!rows.some((e) => e.kind === 'rulesSet' && RULES.some((key) => JSON.stringify(e.data ?? {}).includes(`"${key}"`)))) continue;
    const packs = packsOf(
      links.map((cp) => ({ ...cp, option_choices: cp.option_choices ?? {}, packs: tables.packs!.find((p) => p.id === cp.pack_id) ?? null })) as unknown as Parameters<typeof packsOf>[0],
      new Map(links.map((cp) => [String(cp.id), (cp.overrides ?? {}) as Record<string, string>])),
    );
    const entries = rows.map((e): CampaignEntry => ({ kind: e.kind as EntryKind, packId: String(e.pack_id), packEntryId: String(e.pack_entry_id), name: String(e.name ?? ''), data: (e.data ?? {}) as Row }));
    const { encumbrance } = settingInPlay(packs, entries, (campaign.settings ?? null) as Row | null);
    for (const actor of tables.actors!.filter((a) => a.campaign_id === campaign.id)) {
      const lines = tables.inventory_lines!.filter((l) => l.actor_id === actor.id);
      const purse = coinsOf(tables.purses!.find((p) => p.actor_id === actor.id)?.coins);
      const kept = tables.carrier_loads!.find((l) => l.actor_id === actor.id);
      if (!kept && lines.length === 0 && Object.keys(purse).length === 0) continue;
      const { load } = readCarried({
        campaign: campaignLoad(encumbrance, mode, new Map([[String(actor.id), (actor.carrying_treasure ?? null) as TreasureSwitch]])),
        lines: inventoryOf(lines, [], [])!.lines,
        carrierId: String(actor.id),
        purse,
        scores: { fields: actor.fields, creation: actor.creation },
      });
      const tier = tierWords(load);
      if (kept) kept.tier = tier;
      else tables.carrier_loads!.push({ actor_id: actor.id, campaign_id: campaign.id, tier, updated_at: new Date().toISOString() });
    }
  }
}
