import { changeRule, type Choices, type OptionalRule } from '../modules/library/options.ts';
import { bookDefault, ownChoice } from '../modules/library/renamedChoices.ts';
import { SheetScope } from '../ui/Dialog.tsx';
import { RuleGroupTile, RuleRow } from '../ui/ruleRows.tsx';
import type { RuleWords } from '../modules/library/ruleWords.ts';
import { ruleBook } from './ruleBook.tsx';
import './OptionalRules.css';

// The optional rules of setting rules being added to a running campaign (SettingRulesAdd; mockup december/60, frame
// 60-2, approved 2026-12-03; #444): "Use all defaults" and how many are changed, then the shared row per rule, on one
// raised tile as Rules for this campaign (#2509). Every rule is open here, so one that locks afterwards says so on its
// own line.
export function OptionalRules({
  options,
  choices,
  packName,
  words,
  onChange,
}: {
  options: OptionalRule[];
  choices: Choices;
  /** The setting rules they come from: a rule without a page says it instead (as `supplementSourceLine` does). */
  packName: string;
  /** The book's whole words of each rule that has them, for its ⓘ (#2493). */
  words?: Readonly<Record<string, RuleWords>> | undefined;
  onChange: (choices: Choices) => void;
}) {
  const currentOf = (o: OptionalRule) => ownChoice(choices, o.id) ?? o.defaultChoice;
  // A rule its book leaves open (`noDefault`) has no default to go back to: it is not counted, and stays as it is.
  const changed = options.filter((o) => !o.noDefault && currentOf(o) !== o.defaultChoice).length;
  const defaults = Object.fromEntries(options.map((o) => [o.id, o.noDefault ? currentOf(o) : o.defaultChoice]));
  return (
    <div className="optional-rules">
      <RuleGroupTile>
        <div className="optional-rules__head">
          <button type="button" className="button-secondary button-secondary--small" onClick={() => onChange(defaults)}>
            Use all defaults
          </button>
          <span className="auth__meta">{changed === 0 ? 'All defaults' : `${changed} ${changed === 1 ? 'choice' : 'choices'} changed from the defaults`}</span>
        </div>
        {/* A rule's ⓘ and its choices: the sheet from the foot on a phone, as in Rules for this campaign. */}
        <SheetScope.Provider value>
          {options.map((option) => (
            <RuleRow
              key={option.id}
              name={option.name}
              about={option.notes}
              book={ruleBook(words?.[option.id], option.name)}
              source={[option.source || packName, option.changeLater === 'lock' ? "Can't change once added" : ''].filter(Boolean).join('. ')}
              choices={option.choices}
              current={currentOf(option)}
              defaultChoice={bookDefault(option)}
              manual={option.manual}
              onChoose={(choiceId) => {
                const result = changeRule(options, { ...defaults, ...choices }, option.id, choiceId, { attaching: true });
                if (result.ok) onChange(result.choices);
              }}
            />
          ))}
        </SheetScope.Provider>
      </RuleGroupTile>
    </div>
  );
}
