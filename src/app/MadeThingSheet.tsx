// The GM's sheet for a made thing (spec pack-tab-make-give-reveal, Solution: the GM's sheet for a made thing; The
// screens; page 85, 85-D2, approved 2026-12-10 and redrawn 17 Dec 2026 (D11: opened from its card in Notices, page 92,
// 92-2); ticket MG-3 #1033). The name, "Made by Wenna Rook, today. Waiting in Notices.", the facts line, the words, and
// one group: Edit (the make sheet's own form, `MakeItemFields`, MG-2), Send back and Approve (the accent). Approve
// puts the thing where the player chose (it stays on its line); with Edit open it saves the form as Approve's edits.
// Send back is the built Decline (B1). The caller runs both and shows their toasts with Undo.
//   Also the card the thing stands as in Notices and Waiting for you (92-2): "Made: Bone whistle", its facts with
// commas (words rule 11), and the same three buttons; a tap on its title opens this sheet.
import { useEffect, useState } from 'react';
import { encumbranceModeOf } from '../core/campaignSettings.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Db } from '../core/supabase.ts';
import { acDirection } from '../modules/characters/play.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { loadLineDays, type ApproveEdits, type InventoryLine } from '../modules/inventory/inventory.ts';
import { checkMake, madeByWords, madeEdits, madeFacts, namedQualities, valuesOfLine, type MakeRules, type MakeValues } from '../modules/inventory/makeItem.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { ListRow, RowList, SkeletonRows, StackedButton, WarningLine, WarningSign } from '../ui/parts.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { acStyleOf } from './fromSetting.ts';
import { MakeItemFields } from './MakeItemSheet.tsx';
import { Lines } from './RulesBrowser.tsx';
import './MakeItemSheet.css';

/** What the sheet reads a made thing with: the campaign's weight mode and the setting's coins, armour class and categories. */
export async function loadMadeRules(db: Db, userId: string, campaignId: string): Promise<MakeRules | null> {
  const [setting, settings] = await Promise.all([loadCampaignSetting(db, userId, campaignId), loadCampaignSettings(db, campaignId)]);
  if (!setting || !settings) return null;
  return { mode: encumbranceModeOf(settings), denominations: denominationsOf(setting.rulesSets), ascending: acDirection(setting.rulesSets, acStyleOf(setting)) === 'ascending', categories: setting.itemCategories, named: namedQualities(setting.rulesSets) };
}

/** Offline, a made thing's Approve and Send back wait, as Send (Add item) and Divide do (MG-3; spec 10b, Offline). */
export const MADE_OFFLINE_TITLE = 'You’re offline';
export const APPROVE_OFFLINE_WHY = 'Approving it waits until you’re back.';
export const SEND_BACK_OFFLINE_WHY = 'Sending it back waits until you’re back.';

const qtyWords = (line: InventoryLine) => (line.qty > 1 ? ` ×${line.qty}` : '');

/** The card's facts (92-2), with commas for the drawn middle dots (words rule 11). */
export function madeFactsWords(line: InventoryLine, rules: MakeRules | null): string {
  if (!rules) return '';
  const facts = madeFacts(line, rules);
  return [facts.type, facts.weight, facts.value].filter(Boolean).join(', ');
}

/** The three buttons, one group (D2, D3): Edit, Send back, Approve; the accent on the sheet's Approve only. */
function MadeButtons({ busy, accent, onEdit, onSendBack, onApprove }: { busy: boolean; accent: boolean; onEdit?: () => void; onSendBack: () => void; onApprove: () => void }) {
  return (
    <ButtonGroup>
      {onEdit && <StackedButton icon="quill-ink" label="Edit" aria-haspopup={accent ? undefined : 'dialog'} onClick={onEdit} />}
      <StackedButton icon="anticlockwise-rotation" label="Send back" busy={busy} onClick={onSendBack} />
      <StackedButton icon="check-mark" label="Approve" variant={accent ? 'primary' : 'secondary'} busy={busy} onClick={onApprove} />
    </ButtonGroup>
  );
}

/** The made thing's card in Notices and Waiting for you (92-2). */
export function MadeThingCard({ line, carrier, rules, busy, onOpen, onSendBack, onApprove }: {
  line: InventoryLine;
  carrier: { name: string };
  rules: MakeRules | null;
  busy: boolean;
  /** Opens the sheet; `editing`: with Edit's form open. */
  onOpen: (editing: boolean) => void;
  onSendBack: () => void;
  onApprove: () => void;
}) {
  const facts = madeFactsWords(line, rules);
  return (
    <ul className="pack__rows">
      <li className="pack__item">
        <RowList>
          <ListRow title={`Made: ${line.name}${qtyWords(line)}`} sub={facts || undefined} onOpen={() => onOpen(false)} />
        </RowList>
        <div className="pack__actions" role="group" aria-label={`${line.name} for ${carrier.name}`}>
          <MadeButtons busy={busy} accent={false} onEdit={() => onOpen(true)} onSendBack={onSendBack} onApprove={onApprove} />
        </div>
      </li>
    </ul>
  );
}

/** The sheet (85-D2). `editing`: opened from the card's Edit, the form open at once. */
export function MadeThingSheet({ line, carrier, rules, madeAt, editing: startEditing = false, busy, also, onAlso, onSendBack, onApprove, onProblem, onClose, problem = null }: {
  line: InventoryLine;
  /** A refusal's words from the last tap, where the caller keeps them in the sheet (the pack's door, #1456). */
  problem?: string | null;
  carrier: { name: string };
  rules: MakeRules;
  /** When the player made it (the line's `created_at`); null: not known. */
  madeAt: string | null;
  editing?: boolean;
  busy: boolean;
  /** "Also add to the campaign homebrew", kept from the built Waiting for you (ruled 2026-10-23). */
  also: boolean;
  onAlso: (also: boolean) => void;
  onSendBack: () => void;
  /** Approve, with the form's changes when Edit is open. */
  onApprove: (edits?: ApproveEdits) => void;
  /** The form can't be saved: what is wrong (the caller's pop-up from the tapped button). */
  onProblem: (problem: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<MakeValues | null>(startEditing ? valuesOfLine(line, rules) : null);
  const facts = madeFacts(line, rules);
  const words = valuesOfLine(line, rules).words;
  const approve = () => {
    if (!draft) return onApprove();
    const made = checkMake(draft, rules);
    if (!made.ok) return onProblem(made.problem);
    onApprove(madeEdits(line, made, rules));
  };
  return (
    <Dialog label={`${line.name}${qtyWords(line)}`} bookHeading wide={draft !== null} onClose={onClose} onBack={draft && !startEditing ? () => setDraft(null) : undefined} backTo={draft && !startEditing ? line.name : undefined} onEscape={draft && !startEditing ? () => setDraft(null) : undefined}>
      {problem && (
        <p className="pack__problem" role="note">
          <WarningSign /> {problem}
        </p>
      )}
      <p className="auth__meta made-thing">{`${madeByWords(carrier.name, madeAt)} Waiting in Notices.`}</p>
      {draft ? (
        <MakeItemFields values={draft} onChange={setDraft} mode={rules.mode} coins={rules.denominations.length > 0} />
      ) : (
        <>
          <Lines
            kv
            lines={[
              { label: 'Type', value: facts.type },
              ...(facts.weight ? [{ label: 'Weight', value: facts.weight }] : []),
              ...(facts.value ? [{ label: 'Value', value: facts.value }] : []),
            ]}
          />
          {words && <p>{words}</p>}
        </>
      )}
      <label className="pack__check">
        <input type="checkbox" checked={also} onChange={(event) => onAlso(event.target.checked)} />
        Also add to the campaign homebrew
      </label>
      <div className="dialog__actions">
        <MadeButtons busy={busy} accent onEdit={draft ? undefined : () => setDraft(valuesOfLine(line, rules))} onSendBack={onSendBack} onApprove={approve} />
      </div>
    </Dialog>
  );
}

/** What the door's sheet reads before it opens: the setting's rules and the day it was made; 'failed' when unread. */
type DoorRead = { rules: MakeRules; madeAt: string | null } | 'failed' | null;

const NOT_READ = 'This couldn’t be read. Close this and try again.';

/**
 * The made-thing sheet opened from the GM's view of a player's pack (#1456; 85-D2, approved 2026-12-10): the same sheet
 * as from Notices, so the GM judges a made thing one way. It reads the rules and the day itself; the caller runs Approve
 * and Send back (with the homebrew box's choice) as the pack runs its other changes.
 */
export function MadeThingDoor({ db, userId, campaignId, line, ...sheet }: Omit<Parameters<typeof MadeThingSheet>[0], 'rules' | 'madeAt' | 'editing'> & { db: Db; userId: string; campaignId: string }) {
  const [read, setRead] = useState<DoorRead>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([loadMadeRules(db, userId, campaignId), loadLineDays(db, [line.id])]).then(
      ([rules, days]) => live && setRead(rules ? { rules, madeAt: days.get(line.id) ?? null } : 'failed'),
      () => live && setRead('failed'),
    );
    return () => {
      live = false;
    };
  }, [db, userId, campaignId, line.id]);
  if (read === null || read === 'failed') {
    return (
      <Dialog label={`${line.name}${qtyWords(line)}`} bookHeading onClose={sheet.onClose}>
        <div className="made-thing">
          {read === null ? (
            <SkeletonRows rows={3} label="Loading the made thing" />
          ) : (
            <p role="alert">
              <WarningLine>{NOT_READ}</WarningLine>
            </p>
          )}
        </div>
      </Dialog>
    );
  }
  return <MadeThingSheet line={line} rules={read.rules} madeAt={read.madeAt} {...sheet} />;
}
