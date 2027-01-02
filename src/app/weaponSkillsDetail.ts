// What Details' page on weapon skills reads (#2212; ptb-30; 99-P37, P38): the character's picks, each with the modifiers
// the attack counts for it (`weaponPenalty`, with the equip check's verdict on the class, as At hand gives it), the
// choices left and the pack's rule. `detailPages` makes the page's words of it. Pure.
import type { WeaponSkillsInput } from '../modules/characters/detailPages.ts';
import { stepTitle } from '../modules/characters/creationGuide.ts';
import { unspentPicks, weaponPenalty, weaponSkillsOf } from '../modules/characters/weaponSkills.ts';
import { classAllowsWeapon } from '../modules/inventory/equipWarnings.ts';
import { disallowedGearOf } from '../modules/inventory/disallowedGear.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { weaponSetup } from './weaponSetup.ts';

type Rules = Parameters<typeof classAllowsWeapon>[2];
type Value = Parameters<typeof classAllowsWeapon>[0];

/** Null: the setting or the class has no such rule, or it is off (`weaponSetup` decides, as on the full sheet). */
export function weaponSkillsDetail(
  setting: CampaignSetting | null,
  character: { classRef: string | null; raceRef: string | null; level: number; weaponSkills?: unknown },
  /** The class form the character is in (eq-8) and the setting's weapon rules (eq-7): the class's verdict reads both. */
  { formId, weaponRules }: { formId: string | null; weaponRules: Rules },
): WeaponSkillsInput | null {
  const setup = weaponSetup(setting, character.classRef, character.raceRef, character.level);
  const klass = setting ? entryByRef(setting.all, 'class', character.classRef)?.data : undefined;
  if (!setting || !setup || !klass) return null;
  const { proficiency } = setup;
  const picks = weaponSkillsOf(character.weaponSkills);
  const disallowed = disallowedGearOf(setting.rulesSets, settledChoices(setting))?.attack || null;
  const set = setting.rulesSetsByPack?.findLast((s) => !s.optionOff && typeof s.rules.weaponProficiency === 'object' && s.rules.weaponProficiency !== null);
  return {
    label: stepTitle(setting.rulesSets, 'weaponSkills', 'Weapon skills'),
    picks: picks.map((pick) => {
      const item = pick.other ? undefined : entryByRef(setting.items, 'item', pick.itemId);
      if (!item) return { name: pick.itemId, modifiers: null };
      const classOk = classAllowsWeapon({ class: klass, formId } as Value, { ...item.data, id: item.packEntryId, name: item.name } as Value, weaponRules);
      // The race forbids it and the option for restricted weapons opens it (#2666), as openedForKindred says in play.
      const raceNot = setup.raceRefused?.weapons.includes(item) && setup.exceptions.includes(item) ? setup.raceRefused.name : null;
      return { name: item.name, modifiers: weaponPenalty(picks, item, klass, proficiency, classOk, raceNot, disallowed) };
    }),
    unpicked: weaponPenalty([], { packEntryId: '', name: '', data: {} }, klass, proficiency, true),
    toChoose: unspentPicks(picks, proficiency, character.level),
    notes: [proficiency.note, proficiency.specialisation?.note ?? ''].filter(Boolean),
    source: proficiency.source ?? '',
    packId: set?.packId ?? null,
  };
}
