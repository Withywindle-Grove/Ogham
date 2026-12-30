// A rest's two lengths as the Rest sheet shows them, for the players and the GM (scene-build SB26; #1805; page 97,
// 97-P45, 97-P46, 97-G98): what the campaign's setting and the group give `nightRules.ts`. No database and no drawing.
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import { readExploration, type Mode } from '../modules/expedition/modes.ts';
import { nightRuleOf, restOffers, wakingHour, type NightRule, type RestOffer, type WakingHour } from '../modules/expedition/nightRules.ts';
import { offeredConditions, restRuleWords } from '../modules/expedition/statusPlay.ts';
import { recoverMinutesOf } from '../modules/characters/magicTabView.ts';
import { slotsOf } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { Choices } from '../modules/library/options.ts';
import { characterFigures } from './fromSetting.ts';
import type { LinkDetails } from './placeLinesAtHand.ts';
import type { RestRuleText } from './restWords.ts';

/** The pack a way of exploring comes from, for the marks in its words. */
const homeOf = (setting: CampaignSetting | null, modeId: string): string | null =>
  setting?.rulesSetsByPack?.findLast((set) => readExploration([set.rules]).modes.some((m) => m.id === modeId))?.packId ?? null;

/**
 * The rest rule as the pack writes it, its marks and its page; without a note, the app's plain line. Null: none. That line
 * names the condition of pushing on only where this person's read of the setting has it: a player's lacks a secret one,
 * and its id must not be the hint (hard rule 5).
 */
export function restRuleText(setting: CampaignSetting | null, mode: Mode | null, links: LinkDetails | null, conditionName?: string | null): RestRuleText | null {
  if (!mode?.rest) return null;
  const named = conditionName ?? offeredConditions(setting?.all ?? []).find((c) => c.id === mode.rest?.condition)?.name ?? null;
  const [text] = restRuleWords(mode, named);
  return text ? { text, home: homeOf(setting, mode.id), links, source: mode.rest.source ?? null, plain: !mode.rest.note } : null;
}

/** The setting's words on a night's rest; null where it wrote none. */
export const nightRuleText = (setting: CampaignSetting | null, rule: NightRule | null, links: LinkDetails | null): RestRuleText | null =>
  rule?.text ? { name: 'A night’s rest', text: rule.text, home: homeOf(setting, rule.modeId), links, source: rule.source } : null;

/** The longest time a class in the group needs to make its spells ready, for the characters who have spells. */
export function studyMinutes(setting: CampaignSetting | null, group: readonly Pick<Marcher, 'classRef' | 'level'>[]): number {
  return Math.max(
    0,
    ...group.map(({ classRef = null, level }) => {
      if (!classRef) return 0;
      const { klass, filled } = characterFigures(setting, { level, fields: null, creation: null, classRef, raceRef: null }, []);
      return slotsOf(filled).some((n) => n > 0) ? (recoverMinutesOf(klass) ?? 0) : 0;
    }),
  );
}

/** One choice of the Rest sheet, with its rule in the book's words. */
export interface RestSheetChoice extends RestOffer {
  rule: RestRuleText | null;
}

export interface RestSheetFacts {
  setting: CampaignSetting | null;
  /** The expedition's way of exploring, and all the setting's. */
  mode: Mode | null;
  modes: readonly Mode[];
  choices: Choices;
  units: TimeUnits;
  now: number;
  /** Who rests. */
  group: readonly Pick<Marcher, 'classRef' | 'level'>[];
  links: LinkDetails | null;
}

/** The setting's rule on a night, for this way of exploring. */
export const nightRuleFor = ({ setting, mode, modes, choices }: Pick<RestSheetFacts, 'setting' | 'mode' | 'modes' | 'choices'>): NightRule | null => {
  const entries = setting?.all ?? [];
  const conditions = offeredConditions(entries);
  // The offered conditions come from the same entries, so an id here is its own entry's.
  const offered = new Set(conditions.map((c) => c.id));
  const withheld = new Set(entries.flatMap((e) => (e.kind === 'condition' && !offered.has(e.packEntryId) ? [e.packEntryId] : [])));
  return nightRuleOf({ mode, modes, choices, conditions, withheld });
};

/** The hour the GM wakes this group, `more` hours from the one filled in (#2424); null on a clock without hours. */
export const wakingHourOf = ({ setting, units, now, group }: Pick<RestSheetFacts, 'setting' | 'units' | 'now' | 'group'>, more: number): WakingHour | null =>
  wakingHour({ now, units, studyMinutes: studyMinutes(setting, group), more });

/** The sheet's choices for a group: this way of exploring's own rest, and the night. */
export function restSheetChoices(facts: RestSheetFacts): RestSheetChoice[] {
  const { setting, mode, units, now, group, links } = facts;
  return restOffers({ mode, units, now, studyMinutes: studyMinutes(setting, group) }).map((offer) => ({
    ...offer,
    rule: offer.length === 'due' ? restRuleText(setting, mode, links) : nightRuleText(setting, nightRuleFor(facts), links),
  }));
}
