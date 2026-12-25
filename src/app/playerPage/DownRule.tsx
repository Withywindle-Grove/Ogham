// The Down rule (#1841; docs/specs/player-tab.md, PLT8; ptb-16; page 99, 99-P24, 99-G2, 99-Q13, approved 2026-12-22):
// what a tap on the Down ring opens. The setting's own words on it, whole, and where they stand; with no words in the
// pack, only that hit points are at or under the mark. The GM has Dies there, while the character is not dead already.
// Nothing dies by itself. The rounds of a dying rule, Helped and Not yet stay with fights.
import { useRef } from 'react';
import { runCommand, type ChangeTarget, type CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { cameBackText, undoLatest } from '../../core/undo.ts';
import { characterDies } from '../../modules/characters/dies.ts';
import { downAtOf } from '../../modules/characters/hp.ts';
import { denominationsOf } from '../../modules/inventory/coinWords.ts';
import { coinAmountIn } from '../../modules/inventory/purse.ts';
import type { ChapterEntry, ChapterSection } from '../../modules/library/gearRules.ts';
import { readRuleText } from '../../modules/library/ruleText.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { packAndPage, sourceWords } from '../../modules/library/sourceTitles.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { StatusIcon } from '../../ui/icons.tsx';
import { sayFailed } from '../../ui/onScreen.ts';
import { SourceLine } from '../../ui/parts.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { RuleEntries } from '../RuleChapter.tsx';
import { registry } from '../services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from '../undoWords.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One of the rule's texts as the pack gives it, words or blocks; none where it holds nothing to read. */
function entryOf(key: string, raw: unknown): ChapterEntry[] {
  const { value } = readRuleText(raw);
  if (value === null || (typeof value === 'string' && value.trim() === '')) return [];
  return [{ key, heading: null, text: value, source: '' }];
}

/**
 * The words of the rule that sets the mark: `death` (07) of the top rules set that gives one, as `downAtOf` picks it, so
 * the words are never another pack's than the mark. Its note, then the note of its dying rule where one is in force.
 * Null when that pack gives no words.
 */
export function downRuleOf(setting: CampaignSetting): { packId: string; section: ChapterSection; source: string } | null {
  const set = setting.rulesSetsByPack?.findLast((s) => !s.optionOff && downAtOf([s.rules]) !== null);
  if (!set || !isRecord(set.rules.death)) return null;
  const { note, dying, source } = set.rules.death;
  const entries = [...entryOf('note', note), ...entryOf('dying', isRecord(dying) ? dying.note : undefined)];
  if (entries.length === 0) return null;
  const pack = setting.packs.find((p) => p.packId === set.packId);
  return {
    packId: set.packId,
    section: { key: 'death', title: 'Down', chapter: null, gmOnly: false, entries },
    source: packAndPage(pack?.shortName ?? pack?.name ?? '', sourceWords(source), pack?.sourceTitles),
  };
}

export type DownRuleData = {
  setting: CampaignSetting | null;
  /** After Dies and after its Undo: the character is read again. */
  onCharacterChanged: () => void;
};

export function DownRule({ db, user, character, downAt, data, onClose }: { db: Db; user: CurrentUser; character: MyCharacter; downAt: number; data: DownRuleData; onClose: () => void }) {
  const show = useToast();
  const blocked = useBlockedSheet();
  // A second tap while the first is on its way is the same tap.
  const sending = useRef(false);
  const rule = data.setting && downRuleOf(data.setting);
  const mayDie = !character.dead && characterDies.allowed(user, character);

  async function dies(button: Element) {
    if (sending.current) return;
    sending.current = true;
    const result = await runCommand(registry, db, user, characterDies, { character });
    sending.current = false;
    if (!result.ok) return sayFailed(blocked.explain, show, result.message, button);
    data.onCharacterChanged();
    onClose();
    const row = answeredRow(result);
    show({
      text: `${character.name} has died.`,
      onUndo: () => void undoDies(row),
    });
  }

  async function undoDies(row: ChangeTarget | null) {
    const undone = await undoAnswered((on) => undoLatest(registry, db, user, character.campaignId, characterDies.name, on), row);
    data.onCharacterChanged();
    const notUndone = whyNotUndone(undone);
    if (notUndone) return show({ text: notUndone, error: true });
    // What the Party Stash no longer had stays where it is, and the GM reads which (#1870).
    const back = undone.kind === 'undone' && undone.result.ok ? (undone.result.value ?? null) : null;
    const notBack = cameBackText(back, undefined, coinAmountIn(denominationsOf(data.setting?.rulesSets ?? [])));
    if (notBack) show({ text: notBack });
  }

  return (
    <>
      <Dialog
        label="Down"
        onClose={onClose}
        reading
        readingAction={
          mayDie && (
            <button type="button" className="button-secondary" onClick={(e) => void dies(e.currentTarget)}>
              <StatusIcon name="skull" size={24} />
              Dies
            </button>
          )
        }
      >
        {rule && data.setting ? (
          <div>
            <RuleEntries setting={data.setting} packId={rule.packId} section={rule.section} />
            {rule.source && <SourceLine>{rule.source}</SourceLine>}
          </div>
        ) : (
          <p className="rule-text--book">{`Hit points are at or under ${downAt}.`}</p>
        )}
      </Dialog>
      {blocked.sheet}
    </>
  );
}
