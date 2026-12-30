// "Players pay by lifestyle" (#2275; docs/specs/town.md, TWN12; pictures M100 and M101): the GM's switch and the option of
// the setting rules are one setting, so the switch reads and moves that option, with what hangs on it. Pure.
import { readLifestyles, type WayOfLiving } from '../modules/expedition/lifestyles.ts';
import { specParts } from '../modules/library/optionGate.ts';
import { changesWith, type ChoicesChange } from '../modules/library/ruleGroups.ts';
import type { OptionalRule } from '../modules/library/options.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';

export interface LivingSwitch {
  /** Each way of the setting once, those in play first. */
  ways: WayOfLiving[];
  /** Some way is in play. */
  on: boolean;
  /** The option of the ways; null: the setting puts them behind none, so there is no switch. */
  rule: OptionalRule | null;
  /** The packs' choices once the switch is moved. */
  moved: (on: boolean) => ChoicesChange[];
}

export function livingSwitch(setting: CampaignSetting): LivingSwitch {
  const all = readLifestyles(setting.rulesSets, settledChoices(setting));
  const inPlay = all.filter((way) => way.on);
  const ways = inPlay.length > 0 ? inPlay : all;
  const part = ways.flatMap((way) => specParts(way.option))[0];
  const source = part && setting.ruleSources.find((one) => (!part.pack || part.pack === one.packId) && one.rules.some((rule) => rule.id === part.option));
  const rule = source?.rules.find((one) => one.id === part!.option) ?? null;
  const turnsOn = new Set(all.flatMap((way) => specParts(way.option)).flatMap((one) => (one.option === part?.option ? [one.choice || 'on'] : [])));
  return {
    ways,
    on: inPlay.length > 0,
    rule,
    moved: (on) => {
      if (!source || !rule) return [];
      const off = [rule.defaultChoice, ...rule.choices.map((choice) => choice.id)].find((choice) => !turnsOn.has(choice));
      const choice = on ? part!.choice || 'on' : off;
      return choice === undefined ? [] : changesWith(setting.ruleSources, { [source.packId]: { ...source.choices, [rule.id]: choice } });
    },
  };
}
