// The book's rules on a creation step as rules tiles (std-40; #2492, #2500): one for each piece the pack marks for the step
// that belongs to no choice, its name on the tile and its whole text behind a tap. None: nothing.
import { tablesOf } from '../modules/expedition/placeRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { StepSection } from '../modules/library/stepWords.ts';
import { RulesTile, RulesTiles } from '../ui/RulesTile.tsx';
import { StepWords } from '../ui/StepWords.tsx';
import { sectionWords } from './sectionWords.ts';

export function StepRules({ setting, rules }: { setting: Pick<CampaignSetting, 'all'>; rules: readonly StepSection[] }) {
  if (rules.length === 0) return null;
  return (
    <RulesTiles label="Rules">
      {rules.map((rule) => (
        <RulesTile key={rule.key} name={rule.title}>
          <StepWords text={sectionWords(rule)} tableOf={tablesOf(setting.all, rule.packId)} />
        </RulesTile>
      ))}
    </RulesTiles>
  );
}
