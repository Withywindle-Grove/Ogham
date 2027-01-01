import { useState, type ReactNode } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { changeRule, type Choices, type OptionalRule } from '../modules/library/options.ts';
import { ownChoice } from '../modules/library/renamedChoices.ts';
import './OptionalRules.css';
import { switchChoices } from '../modules/library/ruleChoices.ts';
import { ButtonRow, Switch } from '../ui/parts.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';

// Optional rules, as in the design: each rule's choices as a row of choices, or a toggle for a yes and a no, under its name and its default, and "Use all defaults".
// While attaching (a new campaign, or newly attached rules) every rule is open; afterwards locked rules can't
// change (marked "Locked") and changing a "warn" rule asks first, once per rule. Each rule's name is a quiet ⓘ
// button that opens, underneath, whether it can change later and the pack's notes: no room taken until asked.
const ALL = '*all';
const LATER = {
  allow: 'Can change at any time.',
  warn: 'Can change during the campaign, but asks first.',
  lock: "Can't change once the campaign starts.",
} as const;

export function OptionalRules({
  options,
  choices,
  attaching,
  onChange,
}: {
  options: OptionalRule[];
  choices: Choices;
  attaching: boolean;
  onChange: (choices: Choices) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const blocked = useBlockedSheet();
  // A "warn" rule's new choice waiting for "Change it"; rules already confirmed don't ask again.
  const [asking, setAsking] = useState<{ optionId: string; choiceId: string } | null>(null);
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const currentOf = (o: OptionalRule) => ownChoice(choices, o.id) ?? o.defaultChoice;
  // A rule its book leaves open (`noDefault`) has no default to go back to: it is not counted, and stays as it is.
  const moved = options.filter((o) => !o.noDefault && currentOf(o) !== o.defaultChoice);
  const defaults = Object.fromEntries(
    options.map((o) => [o.id, o.noDefault || (!attaching && o.changeLater === 'lock') ? currentOf(o) : o.defaultChoice]),
  );
  const warnedByDefaults = attaching
    ? []
    : moved.filter((o) => o.changeLater === 'warn' && !confirmed.includes(o.id));

  return (
    <div className="optional-rules tile-surface">
      {blocked.sheet}
      <div className="optional-rules__head">
        <button
          type="button"
          className="button-secondary button-secondary--small"
          onClick={() => (warnedByDefaults.length > 0 ? setAsking({ optionId: ALL, choiceId: '' }) : onChange(defaults))}
        >
          Use all defaults
        </button>
        <span className="auth__meta">{moved.length === 0 ? 'All defaults' : `${moved.length} ${moved.length === 1 ? 'choice' : 'choices'} changed from the defaults`}</span>
      </div>
      {asking?.optionId === ALL && (
        <Ask
          label="Use all defaults?"
          onChange={() => {
            setConfirmed([...confirmed, ...warnedByDefaults.map((o) => o.id)]);
            setAsking(null);
            onChange(defaults);
          }}
          onKeep={() => setAsking(null)}
        >
          This changes {warnedByDefaults.map((o) => o.name).join(', ')}. Changing {warnedByDefaults.length === 1 ? 'it' : 'them'} mid-campaign can
          affect characters and records made under the old rule.
        </Ask>
      )}
      {options.map((option) => {
        const current = currentOf(option);
        const locked = !attaching && option.changeLater === 'lock';
        const choose = (choiceId: string) => {
          const result = changeRule(options, { ...defaults, ...choices }, option.id, choiceId, { attaching });
          if (result.ok) onChange(result.choices);
        };
        const nameOf = (id: string) => option.choices.find((c) => c.id === id)?.name;
        const pair = switchChoices(option.choices);
        const pick = (choiceId: string) => {
          if (choiceId === current) return;
          if (locked) return blocked.explain(`${option.name} is locked`, `${LATER.lock} It stays ${nameOf(current) ?? 'as it is'}.`);
          if (!attaching && option.changeLater === 'warn' && !confirmed.includes(option.id)) {
            setAsking({ optionId: option.id, choiceId });
          } else choose(choiceId);
        };
        return (
          <div key={option.id} className="optional-rules__rule" role="group" aria-label={option.name}>
            <div className="optional-rules__name">
              <div className="optional-rules__words">
                <button
                  type="button"
                  className="optional-rules__about"
                  aria-expanded={open === option.id}
                  onClick={() => setOpen(open === option.id ? null : option.id)}
                >
                  {option.name}
                  <span className="optional-rules__about-mark" aria-hidden="true">
                    {open === option.id ? ' ▴' : ' ⓘ'}
                  </span>
                </button>
                {!option.noDefault && nameOf(option.defaultChoice) && <span className="optional-rules__default">Default: {nameOf(option.defaultChoice)}</span>}
                {locked && <span className="optional-rules__later">Locked</span>}
              </div>
              {pair && <Switch bare label={option.name} on={current === pair.on} onChange={(on) => pick(on ? pair.on : pair.off)} />}
            </div>
            {open === option.id && (
              // The rule's notes, then each choice's (its name in bold), then whether it can change later, last.
              <div className="optional-rules__notes">
                {option.notes && <p>{option.notes}</p>}
                {option.choices
                  .filter((c) => c.notes)
                  .map((c) => (
                    <p key={c.id}>
                      <strong>{c.name}:</strong> {c.notes}
                    </p>
                  ))}
                {LATER[option.changeLater] && <p className="optional-rules__later-note">{LATER[option.changeLater]}</p>}
              </div>
            )}
            {!pair && (
              <ButtonRow label={`Choose ${option.name}`} options={option.choices.map((c) => ({ value: c.id, label: c.name }))} value={current} onChange={pick} />
            )}
            {asking?.optionId === option.id && (
              <Ask
                label={`Change ${option.name}?`}
                onChange={() => {
                  setConfirmed([...confirmed, option.id]);
                  setAsking(null);
                  choose(asking.choiceId);
                }}
                onKeep={() => setAsking(null)}
              >
                Changing this mid-campaign can affect characters and records made under the old rule.
              </Ask>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Asks before a change that can affect what was made under the old rule. */
function Ask({ label, children, onChange, onKeep }: { label: string; children: ReactNode; onChange: () => void; onKeep: () => void }) {
  return (
    <div className="optional-rules__ask" role="alertdialog" aria-label={label}>
      <p>{children}</p>
      <div className="optional-rules__ask-actions">
        <ButtonGroup>
          {/* Icons left of the words (#1133 c, R3-22); one size of words in the group (review 10 of PR 1446, nit 6). */}
          <button type="button" className="button-secondary button-secondary--small" autoFocus onClick={onChange}>
            <Icon name="edit" size={20} />
            Change it
          </button>
          <button type="button" className="button-secondary button-secondary--small" onClick={onKeep}>
            <Icon name="check-mark" size={20} />
            Keep
          </button>
        </ButtonGroup>
      </div>
    </div>
  );
}
