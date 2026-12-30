// The eyes of the GM's Region sheet (rgs-2, Francis, 2026-12-22; #1742): what the players may read of the book's
// Knowledge and rules, one eye for each heading.
//   - A Knowledge section is shut until the GM opens it: shared with everyone in the campaign (`placeKnowledge.share`).
//   - A rule is open unless the GM shuts it, for the whole campaign (`placeRule.eye`, mc-51); one the book keeps for the
//     GM can't be opened, and its tap says so.
// And the Region's two switches, Encounters and Resting (SB8; 97-G24, approved 2026-12-21; #1680): the narrowest one set
// counts (`regionAllows`), and a tap is kept for the Area or Region the place is in (`regionSwitchPlace`).
// A tap turns the eye at once and writes with no toast (`useEyeTaps`; #2315): the eye glows once, a second tap takes it
// back, and the log keeps the Undo (92-6). A refusal turns it back and says why.
// A piece is stored under its own place's entry, so a share made here holds at every place the players' reads take it to.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlaceSection } from '../modules/expedition/placeFacts.ts';
import { loadKnowledgeShares, setKnowledgeShare, shareOf, type KnowledgeShare } from '../modules/expedition/placeKnowledge.ts';
import { GM_ONLY_RULE_WHY, loadRuleSwitches, oldIdsOf, regionAllows, regionSwitchPlace, setRegionSwitch, setRuleEye, switchOf, type ChainEntry, type PlaceRule, type RegionSwitch, type RuleSwitch } from '../modules/expedition/placeRules.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { useEyeTaps } from './eyeTaps.tsx';
import { registry } from './services.ts';

/** One piece's eye. */
export interface PieceEye {
  /** What a screen reader says: "Shown to the players: What is here?"; the eye itself says on or off. */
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
  chain,
  open,
  refused,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  /** The levels' places, for the ids a place had before an Update renamed it (#465). */
  chain: readonly ChainEntry[];
  /** The sheet is open: nothing is read before. */
  open: boolean;
  /** Why a tap writes nothing now (reading ahead, in town between expeditions), or null. */
  refused: (owner: ChainEntry, what: 'section' | 'rule' | 'switch') => { title: string; why: string } | null;
}): RegionEyes {
  const blocked = useBlockedSheet();
  const { asked, tap: tapEye, glowClass } = useEyeTaps(blocked.explain);
  const logVersion = useLogVersion();
  // undefined: not read yet; null: the read failed.
  const [shares, setShares] = useState<KnowledgeShare[] | null>();
  const [switches, setSwitches] = useState<RuleSwitch[] | null>();
  const [version, setVersion] = useState(0);
  // A read asked before a tap's own answer would show the eye as it was: only the newest read counts.
  const reads = useRef(0);
  useEffect(() => {
    if (!open) return;
    const newest = reads;
    const mine = ++newest.current;
    const live = () => newest.current === mine;
    void loadKnowledgeShares(db, campaignId).then((found) => live() && setShares(found));
    void loadRuleSwitches(db, campaignId).then((found) => live() && setSwitches(found));
    return () => {
      newest.current++;
    };
  }, [db, campaignId, open, version, logVersion]);

  /**
   * A tap on an eye that stands at `stored`: refused in a pop-up, or turned at once and written. `keep` puts an answer
   * into what was read, so the eye stays until the new read is here.
   */
  const tap = (id: string, stored: boolean, no: { title: string; why: string } | null, write: (on: boolean) => Promise<CommandResult<unknown>>, keep: (on: boolean) => void) => (button: Element | null) => {
    if (no) return blocked.explain(no.title, no.why, button);
    const readAgain = () => {
      reads.current++;
      setVersion((v) => v + 1);
    };
    const send = async (on: boolean) => {
      const result = await write(on);
      if (!result.ok) readAgain();
      return result;
    };
    void tapEye(id, stored, send, (on) => {
      keep(on);
      readAgain();
    });
  };
  const keepSwitch = (row: RuleSwitch) => setSwitches((had) => had && [row, ...had]);

  return {
    section: (owner, section) => {
      if (!shares || section.at === undefined) return null;
      const at = { packId: owner.packId, entryId: owner.entryId, sectionAt: section.at };
      const oldIds = oldIdsOf(chain, owner);
      const stored = shareOf(shares, { ...at, oldIds }) !== null;
      const id = `section/${owner.entryId}/${section.at}`;
      const shown = asked.get(id) ?? stored;
      // Shared with everyone, or taken back from everyone: one row for the section, or none.
      const keep = (share: boolean) =>
        setShares((had) => {
          const others = had?.filter((s) => shareOf([{ ...s, shared: true }], { ...at, oldIds }) === null);
          return others && (share ? [{ group, ...at, shared: true, sharedClock: 0 }, ...others] : others);
        });
      return {
        label: `Shown to the players: ${section.heading || 'this section'}`,
        shown,
        gmOnly: false,
        glowClass: (className) => glowClass(className, id),
        onTap: tap(id, stored, refused(owner, 'section'), (share) => runCommand(registry, db, user, setKnowledgeShare, { campaignId, group, ...at, share }), keep),
      };
    },
    rule: (owner, rule) => {
      if (!switches) return null;
      const at = { packId: owner.packId, entryId: owner.entryId, ruleId: rule.id };
      const stored = !rule.gmOnly && switchOf(switches, at.packId, at.entryId, at.ruleId, 'eye', oldIdsOf(chain, owner)) !== false;
      const id = `rule/${owner.entryId}/${rule.id}`;
      const shown = asked.get(id) ?? stored;
      return {
        label: rule.gmOnly ? `The GM's alone: ${rule.name}` : `Shown to the players: ${rule.name}`,
        shown,
        gmOnly: rule.gmOnly,
        glowClass: (className) => glowClass(className, id),
        onTap: tap(
          id,
          stored,
          rule.gmOnly ? { title: rule.name, why: GM_ONLY_RULE_WHY } : refused(owner, 'rule'),
          (eyeOpen) => runCommand(registry, db, user, setRuleEye, { campaignId, ...at, open: eyeOpen }),
          (value) => keepSwitch({ ...at, which: 'eye', value }),
        ),
      };
    },
    region: (which) => {
      const place = switches ? regionSwitchPlace(chain, switches, which) : null;
      if (!switches || !place) return null;
      const at = { packId: place.packId, entryId: place.entryId };
      const { on: stored } = regionAllows(chain, switches, which);
      const id = `region/${which}`;
      return {
        placeName: place.name,
        on: asked.get(id) ?? stored,
        glowClass: (className) => glowClass(className, id),
        onTap: () =>
          tap(
            id,
            stored,
            refused(place, 'switch'),
            (on) => runCommand(registry, db, user, setRegionSwitch, { campaignId, ...at, which, on }),
            (value) => keepSwitch({ ...at, ruleId: which, which, value }),
          )(null),
      };
    },
    switchesComing: switches === undefined && chain.length > 0,
    sectionsUnread: shares === null,
    rulesUnread: switches === null,
    sheet: blocked.sheet,
  };
}
