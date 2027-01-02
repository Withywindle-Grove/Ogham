// What a camp's night gives at Next day (the camp's half of SB26's morning): who slept well gets spells and the uses "a
// rest" back, everyone the uses "a day". The rule on a night is nightRules.ts's, as for "Sleep" on the Rest sheet; how each
// one slept is the camp's own record, else what its Sleep step says with no roll. A good night ends what an earlier bad
// night put on, as after "Sleep". Healing and this night's own condition are the Sleep step's own taps, and effects "until rest" are the rest prompt's, so none of them is sent from here.
import type { Db } from '../core/supabase.ts';
import { campFire, campFlags, sleepRecords, watchesOf } from '../modules/expedition/camp.ts';
import { nightResults, type NightRule } from '../modules/expedition/nightRules.ts';
import type { NightResult } from '../modules/expedition/groupNights.ts';
import { sleptIn } from '../modules/expedition/sleep.ts';
import type { CampClosing } from '../modules/expedition/stepPlan.ts';
import { loadInventory, type InventoryLine } from '../modules/inventory/inventory.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { CampInfo } from './campView.ts';
import { loadRestCharacters } from './restCharacters.ts';

/** What a character carries that counts in camp. */
export const carriedBy = (lines: readonly InventoryLine[], actorId: string): InventoryLine[] => lines.filter((l) => l.actorId === actorId && l.approval === 'approved' && l.qty > 0);

/** The bedding's pack ids among these lines, one for each item (two tents: the id twice). */
export const beddingIds = (lines: readonly InventoryLine[]): string[] => lines.flatMap((l) => (l.sourceEntryId ? Array<string>(l.qty).fill(l.sourceEntryId) : []));

interface CampMorningFacts {
  setting: CampaignSetting;
  /** Null: this way of exploring has no camp of its own, so nothing says how anyone slept. */
  info: CampInfo | null;
  rule: NightRule | null;
  now: number;
}

/** Each one's part of the morning; null when something it is worked out from can't be read. */
export async function campMorning(db: Db, campaignId: string, facts: CampMorningFacts, camps: readonly CampClosing[]): Promise<NightResult[] | null> {
  const { setting, info, rule, now } = facts;
  const rules = info?.steps.some((s) => s.part === 'sleep') ? (info.camp.sleep ?? null) : null;
  const [party, carried] = await Promise.all([loadRestCharacters(db, setting, camps.flatMap((c) => c.members)), rules ? loadInventory(db, campaignId) : null]);
  if (!party || (rules && !carried)) return null;
  return camps.flatMap(({ entries, members, broken, quick }) => {
    const group = party.filter((p) => members.includes(p.rest.id));
    const records = sleepRecords(entries);
    const { outcomeOf } = sleptIn(quick ? null : rules, group.map((p) => ({ id: p.rest.id, name: p.name, itemIds: beddingIds(carriedBy(carried?.lines ?? [], p.rest.id)) })), records, { season: info?.season ?? null, fire: campFire(entries, now).burning, flags: campFlags(entries) });
    // An encounter broke the night (nrs-2): only whom the table marked slept well.
    const well = group.map((p) => p.rest.id).filter((id) => (broken ? records.get(id)?.outcome === 'good' : outcomeOf(id) !== 'bad'));
    // `well` is the camp's own word for everyone: nightResults takes one whom the setting does nothing to for a good sleeper,
    // and a good night would end what an earlier bad one put on.
    return nightResults(group.map((p) => p.rest), new Set(well), rule, [], new Set(), new Set(watchesOf(entries).flat())).map((r) => ({ ...r, well: well.includes(r.characterId), heal: undefined, conditions: undefined }));
  });
}
