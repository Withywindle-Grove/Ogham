// The spell list that a character's class asks for and nobody picked yet (#2575, #2803). Pure: the pop-up that picks it is
// SpellListPick.tsx.
import { characterListId, listChoicesOf } from '../modules/characters/spellListPick.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';

/** The lists still to pick from: every one the class offers, and those of them that the packs hold, by name. */
export interface SpellListOwed {
  offered: string[];
  lists: { id: string; name: string }[];
}

/** What the character's class offers while none of it is picked; null with one picked, or with no choice to make. */
export function spellListOwed(setting: Pick<CampaignSetting, 'all'>, character: { classRef: string | null; creation: unknown }): SpellListOwed | null {
  const klass = entryByRef(setting.all, 'class', character.classRef)?.data ?? null;
  const offered = listChoicesOf(klass);
  if (offered.length === 0 || characterListId(klass, character.creation)) return null;
  // As at creation: not a list that the campaign's choices switch off.
  const inPlay = entriesInPlay(setting.all);
  const lists = offered.flatMap((id) => {
    const list = entryByRef(inPlay, 'spellList', id);
    return list ? [{ id, name: list.name }] : [];
  });
  return lists.length > 0 ? { offered, lists } : null;
}
