// The GM's flag on a character using a switched-off piece (docs/specs/supplement-switches.md, "The GM's flag", C4,
// ticket #329; mockup december/56, frame 56-4, approved 2026-11-30; sp-5, sp-15). Under a dotted rule, its own 44 px
// row: the Warning line "Uses Ash-kin, off in this campaign" and ›, on the GM's character row (Players) and at the top
// of the GM's view of the sheet. A tap opens the pop-up (centred on a tablet, the sheet on a phone): "Ash-kin is off in
// this campaign", when and where it was switched off, who else uses it, and one plain button, "Turn Ash-kin back on",
// which saves at once through `rules.setOptions` (GM only, logged) and shows a toast with Undo. Only the GM's screens
// mount it: a player sees nothing new (pt-13 stands).
import { useEffect, useMemo, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCommandLog, type LogEvent } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { withMoved, withPartAllowed, withPicks, withRequiredGroups } from '../modules/library/campaignAllowed.ts';
import { setPackOptions } from '../modules/library/campaignPacks.ts';
import type { Choices } from '../modules/library/optionGate.ts';
import { partToastWords } from '../modules/library/partRows.ts';
import { loadUsesWorld, type UsesWorld } from '../modules/library/pieceUsers.ts';
import { flagLineWords, flagWords, flagsOf, offPiecesInUse, type FlagLink, type OffPiece } from '../modules/library/switchedOffFlags.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { WarningLine } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { READ_FAILED_WORDS, RETIRED_WORDS } from './RulesForCampaign.tsx';
import { registry } from './services.ts';
import './SwitchedOffFlag.css';
import { sayFailed } from '../ui/onScreen.ts';

/** A change to a pack link's choices, and the choices it moved from and to. */
type ChoicesUpdate = (choices: Choices) => Choices;
type Saved = { before: Choices; after: Choices };

/** What the flags read: the switched-off pieces in use, the packs and entries they come from, and the switch-off log. */
export interface SwitchedOffFlags {
  pieces: OffPiece[];
  links: readonly FlagLink[];
  entries: CampaignSetting['all'];
  /** The campaign's `rules.setOptions` lines; null when they couldn't be read (the pop-up then says no date). */
  events: LogEvent[] | null;
}

/** The last good reads the flags are worked out from, and the campaign they are of. */
interface LastRead {
  campaignId: string;
  setting: CampaignSetting | null;
  uses: { world: UsesWorld; events: LogEvent[] | null } | null;
}

/**
 * The campaign's switched-off pieces in use, as the GM reads them: read only when a supplement (a pack with parts or
 * groups) is attached, again whenever `setting` or `version` changes. Null until read (no line shows). A later read
 * that fails keeps the last good one: a line that went then would read as a piece turned back on, and would take the
 * pop-up and its reason for a failed save with it (#2740).
 */
export function useSwitchedOffFlags(db: Db, campaignId: string, setting: CampaignSetting | null, version: number): SwitchedOffFlags | null {
  const [last, setLast] = useState<LastRead>({ campaignId, setting, uses: null });
  // Kept while drawing, so no draw misses a new setting or shows another campaign's flags.
  if (last.campaignId !== campaignId) setLast({ campaignId, setting, uses: null });
  else if (setting && last.setting !== setting) setLast({ ...last, setting });
  const any = setting?.packs.some((p) => p.parts || p.groups) ?? false;
  useEffect(() => {
    if (!setting || !any) return;
    let current = true;
    void Promise.all([loadUsesWorld(db, campaignId), loadCommandLog(db, campaignId, 'rules.setOptions')]).then(([world, events]) => {
      if (!current || !world) return;
      setLast((was) => (was.campaignId === campaignId ? { ...was, uses: { world, events } } : was));
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, setting, any, version]);
  return useMemo(() => {
    if (last.campaignId !== campaignId || !last.setting || !last.uses) return null;
    // A member in a required pack's group (cl-2) is flagged, and named in that list, as the setting's own are.
    const links = withRequiredGroups(last.setting.packs).filter((p) => p.parts || p.groups);
    return { pieces: offPiecesInUse(links, last.setting.all, last.uses.world), links, entries: last.setting.all, events: last.uses.events };
  }, [last, campaignId]);
}

/**
 * The flag's rows for one character, each opening its pop-up; nothing when the character uses no switched-off piece.
 * `onChanged` runs after a piece is turned back on, or that undone, so the screen reads the campaign again.
 */
export function SwitchedOffLines({
  db,
  user,
  campaign,
  characterId,
  flags,
  onChanged,
  top = false,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  characterId: string;
  flags: SwitchedOffFlags | null;
  onChanged: () => void;
  /** At the top of the sheet (56-4's third pair): the dotted rule under the row, not over it. */
  top?: boolean;
}) {
  const toast = useToast();
  // A refusal, or a save refused while "Turn … back on" is still on screen: the pop-up from that button (page 92
  // part 2, ⚑ 10; 92-8). Its pop-up gone, a late error is the error toast.
  const blocked = useBlockedSheet();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = flags ? flagsOf(flags.pieces, characterId) : [];
  if (!flags || mine.length === 0) return null;
  const idOf = (piece: OffPiece) => `${piece.linkId} ${piece.key}`;
  const shown = mine.find((p) => idOf(p) === open) ?? null;

  // One change of a link's choices, read fresh (a change made since this screen read it is kept), saved through
  // rules.setOptions; the choices before and after, or null when it didn't save. Why it didn't: from `button` while it
  // is still on the page (the pop-up still open), else the error toast (a late error, the toast's Undo's own).
  async function saveLink(linkId: string, update: ChoicesUpdate, button?: Element): Promise<Saved | null> {
    const failed = (words: string) => (sayFailed(blocked.explain, toast, words, button));
    setBusy(true);
    try {
      const found = await loadCampaignSetting(db, user.id, campaign.id);
      const link = found?.packs.find((p) => p.id === linkId);
      if (!link) {
        failed(READ_FAILED_WORDS);
        return null;
      }
      const after = update(link.optionChoices);
      const saved = await runCommand(registry, db, user, setPackOptions, { campaignId: campaign.id, campaignPackId: linkId, optionChoices: after });
      if (!saved.ok) {
        failed(saved.message);
        return null;
      }
      forgetCampaignSetting(campaign.id);
      onChanged();
      return { before: link.optionChoices, after };
    } catch {
      // A read or a save that threw: nothing saved, the button works again, and it says so (cs-22).
      failed(READ_FAILED_WORDS);
      return null;
    } finally {
      setBusy(false);
    }
  }

  // "Turn Ash-kin back on": allowed again at once (an adventure's own rules with it, sp-4), then "Allowed Ash-kin."
  // with Undo, which puts back only the keys this change moved: the flag leaves the view with the pop-up, so the toast
  // stays (page 92 part 2, 92-9). On a retired campaign it says why from the button, and changes nothing.
  async function turnBackOn(piece: OffPiece, button: Element) {
    if (campaign.retiredAt) return blocked.explain(RETIRED_WORDS, '', button);
    if (busy) return;
    const entries = flags?.entries.filter((e) => e.packId === piece.packId) ?? [];
    const saved = await saveLink(
      piece.linkId,
      (choices) => (piece.part ? withPartAllowed(choices, piece.part, true, entries) : withPicks(choices, piece.memberId ? [piece.memberId] : [], true)),
      button,
    );
    if (!saved) return;
    setOpen(null);
    toast({ text: partToastWords(piece.name, true), onUndo: () => void saveLink(piece.linkId, (choices) => withMoved(choices, saved.after, saved.before)) });
  }

  const words = shown ? flagWords(shown, characterId, flags.links.find((l) => l.id === shown.linkId) ?? {}, flags.entries.filter((e) => e.packId === shown.packId), flags.events) : null;
  return (
    <div className={top ? 'switched-off switched-off--top' : 'switched-off'}>
      {mine.map((piece) => (
        <button key={idOf(piece)} type="button" className="switched-off__row" onClick={() => setOpen(idOf(piece))}>
          <WarningLine>{flagLineWords(piece.name)}</WarningLine>
          <span className="switched-off__chevron" aria-hidden="true">
            ›
          </span>
        </button>
      ))}
      {shown && words && (
        // Its own form wherever it opens: centred on a tablet, the sheet from the foot on a phone (56-4).
        <SheetScope.Provider value>
          <Dialog label={words.title} onClose={() => setOpen(null)}>
            <p className="switched-off__words">{words.since}</p>
            {words.others && <p className="switched-off__words">{words.others}</p>}
            <div className="dialog__actions">
              <button type="button" className="button-secondary" onClick={(event) => void turnBackOn(shown, event.currentTarget)}>
                {words.button}
              </button>
            </div>
          </Dialog>
        </SheetScope.Provider>
      )}
      {blocked.sheet}
    </div>
  );
}
