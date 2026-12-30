// The setting's conditions for things as the Pack tab reads them (docs/specs/pack-tab.md, PKT6; #1877): what Alter
// condition offers, and the whole rule of each with its source. Plain readers, no database.
import { offeredThingConditions, thingConditionsOf, type ThingCondition } from '../modules/inventory/thingConditions.ts';
import { sourceLine } from '../modules/library/describe.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { readWordsOrBlocks, type RuleBlock } from '../modules/library/ruleText.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';

export interface ThingRule extends ThingCondition {
  /** The rule on one line, for a row. */
  words: string;
  /** The rule whole, as the book sets it out. */
  blocks: readonly RuleBlock[];
  source: string;
  packId: string;
}

export interface ThingRules {
  /** Every condition for things, one that is off too: a thing that has it keeps it. */
  all: ReadonlyMap<string, ThingRule>;
  offered: readonly ThingRule[];
}

export function thingRulesOf(setting: Pick<CampaignSetting, 'all' | 'packs'>): ThingRules {
  const all = new Map(
    thingConditionsOf(setting.all).flatMap((condition): [string, ThingRule][] => {
      const entry = entryByRef(setting.all, 'condition', condition.id);
      if (!entry) return [];
      const { data, packId } = entry;
      const pack = setting.packs.find((p) => p.packId === packId);
      const { words, blocks } = readWordsOrBlocks(data.notes ?? data.note);
      return [
        [
          condition.id,
          {
            ...condition,
            name: plainLinks(condition.name),
            words: plainLinks(words),
            blocks: blocks?.blocks ?? words.split(/\n{2,}/).filter(Boolean).map((text) => ({ kind: 'p' as const, text })),
            source: pack ? (sourceLine(data.source, pack.shortName, () => undefined, undefined, pack.sourceTitles) ?? '') : '',
            packId,
          },
        ],
      ];
    }),
  );
  return { all, offered: offeredThingConditions(setting.all).flatMap(({ id }) => all.get(id) ?? []) };
}
