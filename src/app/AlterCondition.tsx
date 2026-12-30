// The conditions of a thing on the Pack tab (docs/specs/pack-tab.md, PKT6; #1877; page 100, 100-P9 to P11, Q9 to Q11,
// approved 2026-12-22). `ThingConditions` is the rows in the thing's pop-up, each with its way back. `AlterCondition`
// takes the pop-up's place: the setting's conditions with a plus or "Added", then "+ Custom condition" and its form; a
// stack asks how many first, from one. A tap on a condition of the setting opens its whole rule. `ItemSheet` has the
// commands and their toasts; what the setting offers is thingRules.ts's.
import { useRef, useState } from 'react';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { CONDITION_NAME_MAX, CONDITION_WORDS_MAX, CONDITIONS_MAX, type ConditionToMark } from '../modules/inventory/markCondition.ts';
import { countWords, stackable } from '../modules/inventory/packView.ts';
import type { ThingMark } from '../modules/inventory/thingConditions.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ConditionPlus, ConditionRow, ConditionRows } from '../ui/ConditionRows.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { HowMany } from '../ui/LimitStepper.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { StackedButton } from '../ui/parts.tsx';
import { useErrorToast } from '../ui/ToastHost.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { BookEntry } from './playerPage/BookEntry.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';
import type { ThingRule, ThingRules } from './thingRules.ts';
import './AlterCondition.css';

interface Shared {
  rules: ThingRules;
  setting: Pick<CampaignSetting, 'all'>;
  links: LinkDetails | null;
  busy: boolean;
}

/** The whole rule of a condition, over what it was opened from. */
function useRule({ setting, links }: Pick<Shared, 'setting' | 'links'>) {
  const [rule, setRule] = useState<ThingRule | null>(null);
  const [linked, setLinked] = useState<BookDetail | null>(null);
  const popUp = (
    // Cards of their own over a phone's sheet.
    <SheetScope.Provider value={false}>
      {rule && (
        <Dialog label={rule.name} onClose={() => setRule(null)}>
          <BookEntry blocks={rule.blocks} source={rule.source} packId={rule.packId} setting={setting} links={links} onOpenLink={setLinked} />
        </Dialog>
      )}
      {linked && <BookDetailPopUp detail={linked} onClose={() => setLinked(null)} />}
    </SheetScope.Provider>
  );
  return { popUp, open: setRule };
}

/** The rows in the thing's pop-up. `onEnd` null: the reader may not change the thing. */
export function ThingConditions({ marks, rules, setting, links, busy, onEnd }: Shared & { marks: readonly ThingMark[]; onEnd: ((mark: ThingMark) => void) | null }) {
  const { popUp, open } = useRule({ setting, links });
  return (
    <>
      <ConditionRows label="Conditions">
        {marks.map((mark) => {
          const custom = mark.kind === 'custom';
          const rule = custom ? undefined : rules.all.get(mark.id);
          const back = custom ? 'Remove' : (rule?.endsWith ?? 'Repaired');
          return (
            <ConditionRow
              key={mark.id}
              name={mark.name}
              words={custom ? mark.words : (rule?.words ?? '')}
              stopsWorking={rule?.stopsWorking ?? false}
              onOpen={rule && (() => open(rule))}
              end={onEnd && <StackedButton icon={custom ? 'cross' : 'tick'} label={back} aria-label={`${back}: ${mark.name}`} busy={busy} onClick={() => (busy ? undefined : onEnd(mark))} />}
            />
          );
        })}
      </ConditionRows>
      {popUp}
    </>
  );
}

type Step = 'list' | 'custom' | { ask: ConditionToMark; name: string; from: 'list' | 'custom' };

export function AlterCondition({ line, rules, setting, links, busy, onMark, onEnd, onClose }: Shared & {
  line: InventoryLine;
  /** Each answers the line the thing is on now, or null when it was not saved. */
  onMark: (qty: number, condition: ConditionToMark, name: string) => Promise<string | null>;
  onEnd: (mark: ThingMark) => Promise<string | null>;
  onClose: () => void;
}) {
  const first = rules.offered.length > 0 ? 'list' : 'custom';
  const [step, setStep] = useState<Step>(first);
  const [name, setName] = useState('');
  const [words, setWords] = useState('');
  const [qty, setQty] = useState(1);
  // Once a part is marked the pop-up is on its way to the part's own line: no second tap marks another.
  const gone = useRef(false);
  const sending = useRef(false);
  const { popUp, open } = useRule({ setting, links });
  const blocked = useBlockedSheet();
  const setProblem = useErrorToast();
  const marks = line.conditions ?? [];
  const on = new Map(marks.flatMap((m) => (m.kind === 'pack' ? [[m.id, m] as const] : [])));
  const many = stackable(line) && line.qty > 1;

  const send = async (write: () => Promise<string | null>) => {
    if (busy || sending.current || gone.current) return null;
    sending.current = true;
    const at = await write();
    sending.current = false;
    if (at !== null && at !== line.id) gone.current = true;
    return at;
  };
  async function mark(howMany: number, condition: ConditionToMark, called: string, from: 'list' | 'custom') {
    const at = await send(() => onMark(howMany, condition, called));
    if (at !== line.id) return;
    if (from === 'custom') return onClose();
    setStep('list');
  }
  /** One of a stack is asked for first; a thing alone is marked at once. */
  function add(condition: ConditionToMark, called: string, from: 'list' | 'custom', replaces = false) {
    if (busy) return;
    if (marks.length >= CONDITIONS_MAX && !replaces) return blocked.explain(`A thing has ${CONDITIONS_MAX} conditions at most.`, 'Take one off first.', tappedButton());
    if (!many) return void mark(line.qty, condition, called, from);
    setQty(1);
    setStep({ ask: condition, name: called, from });
  }
  function addCustom() {
    const own = { name: name.trim(), words: words.trim() };
    if (own.name === '') return setProblem('Give the condition a name.');
    if ([...own.name].length > CONDITION_NAME_MAX) return setProblem(`A condition’s name is ${CONDITION_NAME_MAX} characters at most.`);
    if ([...own.words].length > CONDITION_WORDS_MAX) return setProblem(`What changed is ${CONDITION_WORDS_MAX} characters at most.`);
    add(own, own.name, 'custom');
  }

  if (typeof step === 'object') {
    const { ask, name: called, from } = step;
    const howMany = Math.min(qty, line.qty);
    return (
      <Dialog label={called} onClose={() => setStep(from)}>
        <div role="group" aria-label="How many">
          <span className="label">How many</span>
          <HowMany of={line.qty} value={howMany} onChange={setQty} none="To mark none, close this." />
          <p className="auth__meta">{howMany === line.qty ? `all ${countWords(line, howMany)}` : countWords(line, howMany)}</p>
        </div>
        <div className="dialog__actions">
          <button type="button" className="button-secondary" onClick={() => setStep(from)}>
            Not now
          </button>
          <button type="button" className="button-primary" aria-busy={busy} onClick={() => void mark(howMany, ask, called, from)}>
            Mark {howMany}
          </button>
        </div>
      </Dialog>
    );
  }

  if (step === 'custom') {
    return (
      <Dialog
        label="Custom condition"
        wide
        onClose={first === 'list' ? () => setStep('list') : onClose}
        firstRow={<input className="field__input custom-condition__name" aria-label="Name" placeholder="Name" autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />}
      >
        <div className="custom-condition">
          <textarea className="field__input field__textarea custom-condition__words" aria-label="What changed" placeholder="What changed" rows={1} value={words} onChange={(event) => setWords(event.target.value)} />
        </div>
        {blocked.sheet}
        <div className="dialog__actions" data-toast-above="">
          <StackedButton variant="primary" icon="plus" label="Add" busy={busy} onClick={addCustom} />
        </div>
      </Dialog>
    );
  }

  const offeredIds = new Set(rules.offered.map((r) => r.id));
  return (
    <Dialog label="Alter condition" wide firstRow={null} onClose={onClose}>
      <div className="condition-list" data-toast-above="">
        <div className="condition-list__rows">
          <ConditionRows label="Conditions" list>
            {rules.offered.map((rule) => {
              const has = on.get(rule.id);
              // Marked again, it becomes the pack's next one.
              const again = has !== undefined && rule.next !== null && rule.next !== rule.id && offeredIds.has(rule.next);
              return (
                <ConditionRow
                  key={rule.id}
                  name={rule.name}
                  words={rule.words}
                  stopsWorking={has !== undefined && rule.stopsWorking}
                  onOpen={() => open(rule)}
                  end={
                    <>
                      {has && <StackedButton icon="tick" label="Added" aria-label={`Added: ${rule.name}. Take it off`} busy={busy} onClick={() => void send(() => onEnd(has))} />}
                      {(!has || again) && <ConditionPlus name={has ? `${rule.name} again` : rule.name} busy={busy} onAdd={() => add({ id: rule.id }, rule.name, 'list', again)} />}
                    </>
                  }
                />
              );
            })}
          </ConditionRows>
        </div>
        <div className="dialog__actions dialog__actions--near">
          <StackedButton icon="plus" label="Custom condition" aria-haspopup="dialog" onClick={() => setStep('custom')} />
        </div>
      </div>
      {blocked.sheet}
      {popUp}
    </Dialog>
  );
}
