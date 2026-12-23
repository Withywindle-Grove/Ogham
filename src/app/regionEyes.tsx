// The eyes of the GM's Region sheet (rgs-2, Francis, 2026-12-22; #1742): what the players may read of the book's
// Knowledge and rules, one eye for each heading.
//   - A Knowledge section is shut until the GM opens it: shared with the group whose page it is (`placeKnowledge.eye`).
//   - A rule is open unless the GM shuts it, for the whole campaign (`placeRule.eye`, mc-51); one the book keeps for the
//     GM can't be opened, and its tap says so.
// And the Region's two switches, Encounters and Resting (SB8; 97-G24, approved 2026-12-21; #1680): the narrowest one set
// counts (`regionAllows`), and a tap is kept for the Area or Region the place is in (`regionSwitchPlace`).
// A tap writes at once with no toast: the eye glows once, a second tap takes it back, and the log keeps the Undo (92-6).
// A piece is stored under its own place's entry, so a share made here holds at every place the players' reads take it to.
import { useEffect, useState, type ReactNode } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlaceSection } from '../modules/expedition/placeFacts.ts';
import { loadKnowledgeShares, setKnowledgeShare, shareOf, type KnowledgeShare } from '../modules/expedition/placeKnowledge.ts';
import { GM_ONLY_RULE_WHY, loadRuleSwitches, oldIdsOf, regionAllows, regionSwitchPlace, setRegionSwitch, setRuleEye, switchOf, type ChainEntry, type PlaceRule, type RegionSwitch, type RuleSwitch } from '../modules/expedition/placeRules.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';

/** One piece's eye. */
export interface PieceEye {
  /** What a screen reader says: "Shown to the party: What is here?"; the eye itself says on or off. */
  label: string;
  shown: boolean;
  /** The book keeps it for the GM (pf-12d): the crossed eye, whose tap says why. */
  gmOnly: boolean;
  glowClass: (className: string) => string;
  onTap: (button: Element | null) => void;
}

/** One of the Region's two switches (SB8). */
export interface RegionToggle {
  /** The Area or Region a tap is kept for. */
  placeName: string;
  on: boolean;
  glowClass: (className: string) => string;
  onTap: () => void;
}

export interface RegionEyes {
  /** A section's eye; null while the shares are not read, and for a section the pack does not list. */
  section: (owner: ChainEntry, section: PlaceSection) => PieceEye | null;
  /** A rule's eye; null while the switches are not read. */
  rule: (owner: ChainEntry, rule: PlaceRule) => PieceEye | null;
  /** Encounters or Resting where the party is; null while the switches are not read. */
  region: (which: RegionSwitch) => RegionToggle | null;
  /** The switches are being read: the sheet keeps their place. */
  switchesComing: boolean;
  /** The last read failed: the sheet says so in place of the eyes. */
  sectionsUnread: boolean;
  rulesUnread: boolean;
  /** The pop-up a refused tap opens. */
  sheet: ReactNode;
}

export function useRegionEyes({
  db,
  user,
  campaignId,
  group,
  groupLabel,
  chain,
  open,
  refused,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  /** "Group 2" when the party is split, else null ("the party"). */
  groupLabel: string | null;
  /** The levels' places, for the ids a place had before an Update renamed it (#465). */
  chain: readonly ChainEntry[];
  /** The sheet is open: nothing is read before. */
  open: boolean;
  /** Why a tap writes nothing now (reading ahead, in town between expeditions), or null. */
  refused: (owner: ChainEntry, what: 'section' | 'rule' | 'switch') => { title: string; why: string } | null;
}): RegionEyes {
  const show = useToast();
  const blocked = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const logVersion = useLogVersion();
  // undefined: not read yet; null: the read failed.
  const [shares, setShares] = useState<KnowledgeShare[] | null>();
  const [switches, setSwitches] = useState<RuleSwitch[] | null>();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void loadKnowledgeShares(db, campaignId).then((found) => live && setShares(found));
    void loadRuleSwitches(db, campaignId).then((found) => live && setSwitches(found));
    return () => {
      live = false;
    };
  }, [db, campaignId, open, version, logVersion]);

  /** A tap: refused in a pop-up, or written at once. */
  const tap = (id: string, no: { title: string; why: string } | null, write: () => Promise<CommandResult<unknown>>) => (button: Element | null) => {
    if (no) return blocked.explain(no.title, no.why, button);
    if (busy) return blocked.explain('Still saving…', '', button);
    setBusy(true);
    void write().then((result) => {
      setBusy(false);
      setVersion((v) => v + 1);
      if (!result.ok) return show({ text: result.message, error: true });
      glow(id);
    });
  };

  return {
    section: (owner, section) => {
      if (!shares || section.at === undefined) return null;
      const at = { group, packId: owner.packId, entryId: owner.entryId, sectionAt: section.at };
      const shown = shareOf(shares, { ...at, oldIds: oldIdsOf(chain, owner) }) !== null;
      const id = `section/${owner.entryId}/${section.at}`;
      return {
        label: `Shown to ${groupLabel ?? 'the party'}: ${section.heading || 'this section'}`,
        shown,
        gmOnly: false,
        glowClass: (className) => glowClass(className, id),
        onTap: tap(id, refused(owner, 'section'), () => runCommand(registry, db, user, setKnowledgeShare, { campaignId, ...at, share: !shown })),
      };
    },
    rule: (owner, rule) => {
      if (!switches) return null;
      const shown = !rule.gmOnly && switchOf(switches, owner.packId, owner.entryId, rule.id, 'eye', oldIdsOf(chain, owner)) !== false;
      const id = `rule/${owner.entryId}/${rule.id}`;
      return {
        label: rule.gmOnly ? `The GM's alone: ${rule.name}` : `Shown to the players: ${rule.name}`,
        shown,
        gmOnly: rule.gmOnly,
        glowClass: (className) => glowClass(className, id),
        onTap: tap(id, rule.gmOnly ? { title: rule.name, why: GM_ONLY_RULE_WHY } : refused(owner, 'rule'), () =>
          runCommand(registry, db, user, setRuleEye, { campaignId, packId: owner.packId, entryId: owner.entryId, ruleId: rule.id, open: !shown }),
        ),
      };
    },
    region: (which) => {
      const place = switches ? regionSwitchPlace(chain, switches, which) : null;
      if (!switches || !place) return null;
      const { on } = regionAllows(chain, switches, which);
      const id = `region/${which}`;
      return {
        placeName: place.name,
        on,
        glowClass: (className) => glowClass(className, id),
        onTap: () => tap(id, refused(place, 'switch'), () => runCommand(registry, db, user, setRegionSwitch, { campaignId, packId: place.packId, entryId: place.entryId, which, on: !on }))(null),
      };
    },
    switchesComing: switches === undefined && chain.length > 0,
    sectionsUnread: shares === null,
    rulesUnread: switches === null,
    sheet: blocked.sheet,
  };
}
