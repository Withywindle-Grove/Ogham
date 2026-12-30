// Character creation asks a pack's choice only when the campaign has the field that keeps it (`traitSteps`). So the
// campaign takes the fields of its packs' sheet layouts by itself, with no step for the GM (#2572; Francis, 30 Dec 2026:
// "character creation should update upon pack import/update"): after a pack is added or updated, and when the GM opens a
// campaign whose pack was updated before, from the Rules library or in an older version of the app.
//   Only the GM's device can add fields, so a pack updated in the Rules library reaches a campaign when its GM opens it.
import { useEffect, useRef } from 'react';
import { hpRequiredOf } from '../core/campaignSettings.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { applySheetLayout, missingLayoutFields, neverHad, type FieldDefinition } from '../modules/characters/fields.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { layoutFields } from '../modules/library/sheetLayout.ts';
import { stackOrder } from '../modules/library/stack.ts';
import { registry } from './services.ts';

/**
 * The fields of the layouts in play: none of a layout that an option or a part of the book switches off, or that its
 * pack no longer has. The lowest pack's come first, so a supplement's stand after the core book's.
 */
function fieldsInPlay(setting: CampaignSetting) {
  const rank = new Map(stackOrder(setting.packs).map((pack, at) => [pack.packId, -at]));
  return layoutFields(entriesInPlay(setting.all).sort((a, b) => (rank.get(a.packId) ?? 0) - (rank.get(b.packId) ?? 0)));
}

/**
 * Adds the setting's fields that the campaign never had. What the campaign has stays as it is, and a field that the GM
 * took away stays away. `fields` and `settings` are null until read; nothing is written before both are, offline, or in
 * a retired campaign. A failed try is silent and is made again at the next read.
 */
export function useFieldsFromPacks(db: Db, user: CurrentUser, campaign: { id: string; retiredAt?: string | null }, read: { setting: CampaignSetting | null; fields: readonly FieldDefinition[] | null; settings: unknown }, onAdded: () => void) {
  const { setting, fields, settings } = read;
  // What was last looked into, so fields the GM took away don't cost a read of the log each time the page reads again.
  const settled = useRef('');
  const running = useRef(false);
  const added = useRef(onAdded);
  useEffect(() => {
    added.current = onAdded;
  });
  useEffect(() => {
    if (campaign.retiredAt || !setting || setting.asOf || !fields || !settings || running.current) return;
    const missing = missingLayoutFields(fields, fieldsInPlay(setting), hpRequiredOf(settings));
    const looked = JSON.stringify([campaign.id, missing.map((f) => f.key ?? f.label)]);
    if (missing.length === 0 || settled.current === looked) return;
    running.current = true;
    void (async () => {
      const wanted = await neverHad(db, campaign.id, missing);
      if (!wanted) return;
      if (wanted.length > 0) {
        const result = await runCommand(registry, db, user, applySheetLayout, { campaignId: campaign.id, fields: wanted });
        if (!result.ok) return;
        added.current();
      }
      settled.current = looked;
    })()
      .catch(() => undefined)
      .finally(() => {
        running.current = false;
      });
  }, [db, user, campaign.id, campaign.retiredAt, setting, fields, settings]);
}
