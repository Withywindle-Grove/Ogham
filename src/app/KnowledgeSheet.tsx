// A place's Knowledge, the GM's alone (December dec-7 piece 6a; docs/plans/dec-7-5-place-page-and-map.md, Departures
// 6a; rulings mc-33, mc-34, mc-40; mockup design-december-mockups 01-place-of-linked-spots.html, frames 7 and 7b,
// approved 2026-11-12). Read-only: the book's words as its pack gives them, nothing written by the app.
//   The place's facts open at the top (bold lead-ins, as the place card has them); then each headed section folded
//   under its heading with the book's own first line (mc-40); a tap opens it in place, full length; several may be
//   open at once, and a lone section starts open (counted per part since sitting C of loop 4, ⚑ 8). A section the pack sets out in blocks (pf-18) is drawn by the shared
//   rule-text part; plain text stays paragraphs. The source line last.
//   Not here, by the lead's ruling: the place's tables (the Tables card, frame 1a) and the town watch (today's town
//   screen until 5t).
// The eye on each section (plan dec-9-the-players-scene P4; p4s-2, mc-35; frame 7b): a tap shares the section with the
// group whose page it is, or takes it back, at once, with Undo (the caller's `sharing`); the foot counts the shared
// sections, "1 of 3 sections shared." Without `sharing` (the gallery's first frames) the sheet stays read-only.
// sf-13, sf-21 (spec scene-pack, piece C; page 44, frame KN1, approved 2026-11-26), widened by fxl-3 (spec fixes-loop,
// FX4; page 67, frames 67-5 A and 67-12 A): at every place inside an Area, of any type and at any depth, its own
// knowledge under its name, then its nearest Area's under the Area's name and one quiet line ("Nothing written for this
// place alone." when it has none). A folded section has no eye; unfolded, its own heading carries it (KnowledgeFold). A
// share of an Area's section reaches the party at every place in the Area, and its lines say so: "Not shared. A share
// reaches the party at every place in <Area>." before, "Shared with the party: all of <Area>, turn 9." after. A share
// of the place's own section names its parent, as built (SB-8; G-294): the Area itself for a place directly in it.
// The sheet is `Dialog wide`, as the Rules sheet is (frame 7's right-hand panel is a later change to the shared part
// for every sheet). Wired to no screen yet: 5b adds the Knowledge button. The GM's device reads the pack's entry; a
// player's device never receives any of it.
import { useEffect, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlaceFacts, PlaceSection } from '../modules/expedition/placeFacts.ts';
import { knowledgeSections, loadKnowledgeShares, notSharedLine, setKnowledgeShare, shareOf, sharedCount, sharedWithLine, type KnowledgePart, type KnowledgeShare, type TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { EyeToggle, SourceLine } from '../ui/parts.tsx';
import { KnowledgeFold, PlaceFactLines, type FactLinks } from './PlaceFacts.tsx';
import '../ui/bookFaces.css';
import './KnowledgeSheet.css';

/** Whether a place has any knowledge to show (its facts or its sections); the Knowledge button's caller asks this. */
export const hasKnowledge = (facts: PlaceFacts): boolean => facts.facts.length > 0 || facts.sections.length > 0;

/** Which part of the sheet a section is in (sf-13): the place's own, or its Area's; a share names that part's entry. */
export type KnowledgeFrom = 'own' | 'area';

/** The eye's side of the sheet: whether a section is shared now (its line, or null), the line before a share, the tap. */
export interface KnowledgeSharing {
  /** "Shared with the party: all of The Drowned Harbour, turn 9." for a shared section; null for one not shared. */
  sharedLine: (section: PlaceSection, from: KnowledgeFrom) => string | null;
  /** Under an open section not shared (KN1): "Not shared. A share reaches the party at every place in …"; null for none. */
  notShared?: string | null;
  /** The same under an open section of the Area's, naming the Area (fxl-3); `notShared` where it is not given. */
  notSharedArea?: string | null;
  onEye: (section: PlaceSection, share: boolean, from: KnowledgeFrom) => void;
  /** The eye's wrapper class: the reveal glow after its tap (page 92 part 2, 92-6); none given, no glow. */
  eyeClass?: (section: PlaceSection, from: KnowledgeFrom) => string;
  /** The pop-up "Still saving…" opens in (92-8), drawn with the sheet. */
  tip?: ReactNode;
}

const NONE = 'The pack gives no knowledge for this place.';
// KN1 C: a Location whose Area has nothing either.
const NEITHER = 'The pack gives no knowledge for this place, or for a place it is in.';
// KN1 A.
const NOTHING_ALONE = 'Nothing written for this place alone.';
const AREA_LINE = 'The Area’s knowledge, at each of its places.';

export function KnowledgeSheet({
  placeName,
  facts,
  area = null,
  source,
  onClose,
  preview = false,
  sharing = null,
  links,
}: {
  placeName: string;
  facts: PlaceFacts;
  /** The place's nearest Area (sf-13, fxl-3; `knowledgeParts`): its knowledge under the place's own; null for none. */
  area?: KnowledgePart | null;
  /** "From your adventure: …" (knowledgeSourceLine), or null when the pack's name isn't known. */
  source: string | null;
  onClose: () => void;
  /** Drawn in place, for the gallery. */
  preview?: boolean;
  /** The eyes (p4s-2); null for a read-only sheet. */
  sharing?: KnowledgeSharing | null;
  /** The GM's place page's links in the facts (pw-5): a name a fact marks opens its book entry. */
  links?: FactLinks | undefined;
}) {
  const sections = knowledgeSections({ own: facts, area, reach: null });
  // Only a section the pack lists (its place known) can carry an eye.
  const eyed = sharing ? sections.filter((s) => s.section.at !== undefined) : [];
  const shared = sharing ? eyed.filter((s) => sharing.sharedLine(s.section, s.from) !== null).length : 0;
  const ownHas = hasKnowledge(facts);
  const areaHas = !!area && hasKnowledge(area.facts);
  // A lone section starts open, counted per part (sitting C of loop 4, ⚑ 8; KN1 B): the place's own lone section opens
  // even when its Area has sections of its own.
  const lone = (from: KnowledgeFrom) => sections.filter((s) => s.from === from).length === 1;
  const fold = ({ from, section }: (typeof sections)[number], i: number) => {
    const key = `${from}:${i}:${section.heading}`;
    if (!sharing || section.at === undefined) return <KnowledgeFold key={key} section={section} startOpen={lone(from)} />;
    const line = sharing.sharedLine(section, from);
    const what = section.heading || 'this section';
    // "the party", as the lines and the toast say it (sf-21; sitting C of loop 4, ⚑ 5).
    const eye = (
      <span className={sharing.eyeClass?.(section, from) ?? 'knowledge__eye'}>
        <EyeToggle label={line ? `Shared with the party: ${what}` : `Share with the party: ${what}`} shown={line !== null} onChange={(on) => sharing.onEye(section, on, from)} />
      </span>
    );
    return <KnowledgeFold key={key} section={section} startOpen={lone(from)} eye={eye} note={line} openNote={line ?? (from === 'area' ? sharing.notSharedArea : undefined) ?? sharing.notShared ?? null} />;
  };
  const list = (from: KnowledgeFrom) => {
    const mine = sections.filter((s) => s.from === from);
    return mine.length > 0 && <div className="knowledge__sections">{mine.map(fold)}</div>;
  };
  return (
    <Dialog wide label="Knowledge" over={placeName || undefined} onClose={onClose} preview={preview}>
      <div className="knowledge">
        {!ownHas && !areaHas && <p className="auth__meta">{area ? NEITHER : NONE}</p>}
        {areaHas ? (
          <>
            {ownHas ? (
              <section className="knowledge__part" aria-label={placeName}>
                <h3 className="book-subhead knowledge__name">{placeName}</h3>
                <PlaceFactLines facts={facts} links={links} />
                {list('own')}
              </section>
            ) : (
              <p className="auth__meta knowledge__alone">{NOTHING_ALONE}</p>
            )}
            <section className="knowledge__part" aria-label={area.name}>
              <h3 className="book-subhead knowledge__name">{area.name}</h3>
              <p className="auth__meta knowledge__area-line">{AREA_LINE}</p>
              <PlaceFactLines facts={area.facts} links={links} />
              {list('area')}
            </section>
          </>
        ) : (
          <>
            <PlaceFactLines facts={facts} links={links} />
            {list('own')}
          </>
        )}
        {sharing && eyed.length > 0 && <p className="auth__meta knowledge__count">{sharedCount(shared, eyed.length)}</p>}
        {source && <SourceLine>{source}</SourceLine>}
      </div>
      {sharing?.tip}
    </Dialog>
  );
}

/**
 * The GM's eyes on a place's Knowledge (p4s-2): the campaign's shares, read while the sheet is open and again after each
 * change or log line; a tap shares the section with the group whose page it is (or takes it back) at once, with Undo.
 * A section of the Area (sf-13) is shared under the Area's own entry, one share wherever the GM stands; its reach, the
 * whole Area, is said before and after by the Area's name (sf-21; fxl-3: at a room on a floor too, where the place's
 * own sections name the floor). Where `blocked` says so for a part (reading ahead, B2), `explain` is
 * called instead and nothing is written. Null with no pack place to share from.
 */
export function useKnowledgeSharing({
  db,
  user,
  campaignId,
  group,
  groupLabel,
  place,
  area = null,
  reach = null,
  turns,
  open,
  blocked,
  explain,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  /** "Group 2" when the party is split, else null ("the party"). */
  groupLabel: string | null;
  /** The pack's location the sheet reads, with the ids it had before an Update renamed it (#465). */
  place: { packId: string; entryId: string; oldIds?: readonly string[] } | null;
  /** The place's nearest Area (sf-13, fxl-3), whose sections the sheet shows under the place's own; null for none. Its
   * name is the reach its sections' lines say (required, so a caller can't leave the Area's lines naming `reach`). */
  area?: { entryId: string; name: string; oldIds?: readonly string[] } | null;
  /** The name of the place whose every place a share of the place's own reaches (`knowledgeParts`' reach); null while unread. */
  reach?: string | null;
  turns: TurnClock | null;
  open: boolean;
  /** Whether a tap on a part's eye writes nothing while reading ahead (B2; ppf-2 lets the party's own Area's through). */
  blocked?: (from: KnowledgeFrom) => boolean;
  /** Called instead of a share where `blocked` says so: the page's pop-up. */
  explain?: () => void;
}): KnowledgeSharing | null {
  const show = useToast();
  const tip = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const logVersion = useLogVersion();
  const [shares, setShares] = useState<KnowledgeShare[] | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void loadKnowledgeShares(db, campaignId).then((found) => live && setShares(found));
    return () => {
      live = false;
    };
  }, [db, campaignId, open, version, logVersion]);
  if (!place) return null;
  const holderOf = (from: KnowledgeFrom) => (from === 'area' && area ? area : place);
  // An Area's section names the Area as its reach (sf-21), however deep the place sits in it (fxl-3).
  const reachOf = (from: KnowledgeFrom) => (from === 'area' && area ? area.name : reach);
  const at = (section: PlaceSection, from: KnowledgeFrom) => ({ group, packId: place.packId, entryId: holderOf(from).entryId, sectionAt: section.at ?? -1 });
  return {
    sharedLine: (section, from) => {
      const found = shares ? shareOf(shares, { ...at(section, from), oldIds: holderOf(from).oldIds ?? [] }) : null;
      return found ? sharedWithLine(found.sharedClock, turns, groupLabel, reachOf(from)) : null;
    },
    notShared: notSharedLine(reach, groupLabel),
    notSharedArea: notSharedLine(reachOf('area'), groupLabel),
    onEye: (section, share, from) => {
      if (blocked?.(from)) return explain?.();
      // A tap while the last change is still being saved, or before the shares are read, says so (never does nothing).
      // A refusal known at once (page 92 part 2, 92-8): the pop-up; the switch gives no element, so centred.
      if (busy || shares === null) return tip.explain(shares === null ? 'Still reading what is shared…' : 'Still saving…', '');
      setBusy(true);
      void runCommand(registry, db, user, setKnowledgeShare, { campaignId, ...at(section, from), share }).then((result) => {
        setBusy(false);
        setVersion((v) => v + 1);
        if (!result.ok) return show({ text: result.message, error: true });
        // On/off (92-6): no toast; the eye glows once and its section's line says the share; the log keeps the Undo.
        glow(`${from}:${section.at ?? -1}`);
      });
    },
    eyeClass: (section, from) => glowClass('knowledge__eye', `${from}:${section.at ?? -1}`),
    tip: tip.sheet,
  };
}
