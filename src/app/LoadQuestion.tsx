// "Change how load counts?" (#2100; Francis, 2026-12-24: the app asks first and changes nothing until the GM says yes):
// adding setting rules to a campaign that already plays, when they count what characters carry in another way than the
// campaign does. Asked before anything is saved; closing it adds nothing. Either answer adds the setting rules:
//   Change: the campaign's load method and the added rules are one logged change (`rules.attach`, `load`).
//   Keep: the campaign counts as before, and the pack's own rule takes the choice that says so, where it has one.
import { ENCUMBRANCE_WORDS, type EncumbranceMode } from '../core/campaignSettings.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import type { Choices } from '../modules/library/options.ts';
import type { PackEntry, PackKind } from '../modules/library/packFile.ts';
import { ruleSourcesOf } from '../modules/library/settingInPlay.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import './LoadQuestion.css';
import { broughtLoadMethod, choicesKeepingLoad, loadStackOf, loadSwitchesOf } from './loadMethod.ts';

/** Setting rules being added to the campaign. imported: just put in the library. */
export interface Adding {
  packId: string;
  name: string;
  kind: PackKind;
  imported: boolean;
  entries: PackEntry[];
  /** Absent for a pack without optional rules. */
  choices?: Choices;
}

export interface LoadQuestion {
  adding: Adding;
  now: EncumbranceMode;
  next: EncumbranceMode;
  /** The topics (`ruleKey`) of the pack's rules that decide the load method: this question answers them. */
  ruleKeys: string[];
  /** The pack's choices when the GM keeps the campaign's way. */
  keepChoices: Choices;
}

export type LoadAnswer = { change: true; mode: EncumbranceMode; ruleKeys: string[] } | { change: false; ruleKeys: string[] };

/** What to ask before these setting rules are added; null when they count load as the campaign does, or say nothing of it. */
export function loadQuestion(attached: readonly CampaignPack[], entries: readonly CampaignEntry[], adding: Adding, now: EncumbranceMode): LoadQuestion | null {
  const entriesOf = (packId: string) => (packId === adding.packId ? adding.entries : entries.filter((e) => e.packId === packId));
  // On top of its layer, as the attach places it (`placeNewPack`).
  const priority = Math.max(0, ...attached.map((p) => p.priority)) + 1;
  const joining = { packId: adding.packId, name: adding.name, shortName: adding.name, kind: adding.kind, optionChoices: adding.choices ?? {}, priority };
  const stack = loadStackOf(ruleSourcesOf([...attached, joining], entriesOf), entriesOf, {});
  const next = broughtLoadMethod(stack, adding.packId, now);
  if (!next) return null;
  const switches = loadSwitchesOf(stack);
  const own = stack.find((p) => p.packId === adding.packId)?.rules ?? [];
  return {
    adding,
    now,
    next,
    ruleKeys: own.flatMap((rule) => (rule.ruleKey && switches.includes(rule.id) ? [rule.ruleKey] : [])),
    keepChoices: choicesKeepingLoad(stack, adding.packId, now),
  };
}

export function LoadQuestionDialog({
  question: { adding, now, next },
  busy,
  onChange,
  onKeep,
  onClose,
}: {
  question: LoadQuestion;
  busy: boolean;
  onChange: () => void;
  onKeep: () => void;
  onClose: () => void;
}) {
  const [from, to] = [ENCUMBRANCE_WORDS[now], ENCUMBRANCE_WORDS[next]];
  return (
    <Dialog label="Change how load counts?" onClose={onClose}>
      <p className="reading">
        <b>This campaign: {from.name}.</b> {from.about}
      </p>
      <p className="reading">
        <b>
          {adding.name}: {to.name}.
        </b>{' '}
        {to.about}
      </p>
      <p className="reading">If you change it, every character's load is read again. {adding.name} is added either way.</p>
      <div className="dialog__actions">
        {/* Side by side, the red button stands at the right (Francis, 2026-12-24); one under another, it is on top. */}
        <ButtonGroup className="load-question__answers">
          <button type="button" className="button-secondary button-secondary--small" aria-busy={busy} onClick={onKeep}>
            <Icon name="cancel" size={20} />
            Keep {from.name}
          </button>
          <button type="button" className="button-primary" aria-busy={busy} onClick={onChange}>
            <Icon name="check-mark" size={20} />
            Change to {to.name}
          </button>
        </ButtonGroup>
      </div>
    </Dialog>
  );
}
