// What a character wears that counts for its armour class: for the Player tab, the sheet and the printed sheet.
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { wornForAc, type WornGear } from '../modules/characters/play.ts';
import { effectsOnThing, thingConditionsOf } from '../modules/inventory/thingConditions.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { lineInPlay } from './lineInPlay.ts';

/**
 * The armour, shields and other AC items among a character's equipped lines, each with its pack `armour` block as
 * the campaign makes it (lineInPlay: the patches in play, of-13, with each figure changed named for the AC
 * breakdown, and what a pack update added to the block, F27). Whether a line counts for AC is read from that block
 * too, so a ring's or cloak's bonus the pack added counts (review of #596).
 */
export function wornGearOf(lines: readonly InventoryLine[], setting: Pick<CampaignSetting, 'patches' | 'all'> | null): WornGear[] {
  const conditions = thingConditionsOf(setting?.all ?? []);
  return lines.flatMap((l) => {
    const now = lineInPlay(setting, l);
    const marked = effectsOnThing(l.conditions, conditions);
    if (!wornForAc(now.details) && !marked.some((c) => c.ac !== 0)) return [];
    return [
      {
        name: l.name,
        slot: l.details.slot,
        armour: now.details.armour,
        category: l.category,
        cursed: l.details.cursed === true,
        // K22a: a bonus the GM told on this line counts for the player's AC (bonusHidden).
        told: l.revealedFields ?? [],
        baseArmourId: l.baseArmourId,
        line: { id: l.id, version: l.version },
        conditions: marked,
        details: l.details,
        entryId: l.sourceEntryId,
        ...(now.lines.length > 0 ? { patched: { before: now.armourBefore, lines: now.lines } } : {}),
      },
    ];
  });
}
