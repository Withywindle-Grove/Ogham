// Whose Gear it is (gearSaves.ts) with the campaign's setting, which knows each item the record names (#1986).
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { resolveReplaced } from '../modules/library/stack.ts';
import { copyOf, oneOffCopy } from './itemCopy.ts';
import type { GearOf } from './gearSaves.ts';

export const gearOf = (db: Db, user: CurrentUser, character: CharacterRef, setting: Pick<CampaignSetting, 'items'>, say?: GearOf['say']): GearOf => ({
  db,
  user,
  character,
  itemOf: (ref) => {
    if (ref.startsWith('=')) return { item: oneOffCopy(ref.slice(1)), data: {} };
    const entry = resolveReplaced(entriesInPlay(setting.items), 'item', ref);
    return entry ? { item: copyOf(entry), data: entry.data } : null;
  },
  say,
});
