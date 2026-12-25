// The patron's pop-up, the player's (loop 9b, MP-5 #993; spec magic-tab-memorise-and-pray, Solution: The patron's
// standing; page 84, frames 84-N1 and 84-N1b, approved 2026-12-10, mt-27, mt-37). The Serves tile opens it: the
// patron's name with its icon, in the book format; "Patron deity", "Served by" the character, "Standing" favoured or
// disfavoured since the campaign date; while disfavoured the penalty in words (`standingView`) and the sub-headings Why
// and To atone, each only where the GM wrote it, and "Set by your GM."; at its foot "Full entry ›" (the patron's whole
// entry, `PatronEntrySheet`, RC-8) and "Rules: Deity disfavour ›" (Magic rules at its section). The words and the icon
// are the patron's kind's (MGT12 #2134, `patronWordsOf`): a circle reads "Circle" and "Rules: Disfavour ›". The GM's parts (the
// Favoured switch, Penalty, Reduced spellcasting; 84-N2, MP-6, `GmPatronParts`) go in `gm`, in place of the player's
// standing lines: the facts lose "Standing" (the switch says it), and the foot is "Rules: Deity disfavour ›" and Done.
import { useEffect, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { standingView } from '../modules/characters/memorisePray.ts';
import type { PatronStanding } from '../modules/characters/patronStanding.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import { patronWordsOf, type PatronWords } from '../modules/library/magicTabFields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { PatronIcon } from '../ui/PatronIcon.tsx';
import { StackedButton } from '../ui/parts.tsx';
import { readStandingDated, type StandingRead } from './patronStandingRead.ts';
import './PatronSheet.css';

/** The pop-up's words (84-N1, 84-N1b): its labelled facts, the penalty, the GM's why and how to atone. */
export interface PatronSheetWords {
  favoured: boolean;
  /** "Patron deity", "Served by Brother Aldo", "Standing disfavoured since 4 Thawmonth": label and words each. */
  facts: { label: string; words: string }[];
  /** "−1 to rolls, level 2 spells withheld"; null in favour or with no penalty set. */
  penalty: string | null;
  why: string | null;
  atone: string | null;
}

/**
 * The pop-up's words from the standing: in favour the facts alone ("Standing favoured"); disfavoured, since the date
 * where known, the penalty (commas, words rule 11), Why and To atone where written. The first fact is the
 * patron's kind ("Patron deity", "Patron demon"), left out where it would say one word twice ("Circle circle").
 */
export function patronSheetWords(servedBy: string, standing: PatronStanding, since: string | null, words: PatronWords): PatronSheetWords {
  const view = standingView(standing);
  const facts = [
    ...(words.word.toLowerCase() === words.said ? [] : [{ label: words.tile, words: words.word }]),
    { label: 'Served by', words: servedBy },
    { label: 'Standing', words: view.favoured ? 'favoured' : `disfavoured${since ? ` since ${since}` : ''}` },
  ];
  return { favoured: view.favoured, facts, penalty: view.penalty.length > 0 ? view.penalty.join(', ') : null, why: view.why, atone: view.atone };
}

/**
 * The player's pop-up, read fresh as it opens (the standing and its date, as Pray reads them); it opens once read.
 * `onRead` hands the fresh standing back, so the Serves tile's icon follows it.
 */
export function PatronSheet(props: {
  db: Db;
  character: { id: string; campaignId: string; name: string };
  setting: CampaignSetting;
  patron: Patron;
  onRead: (standing: PatronStanding | null) => void;
  onFullEntry: () => void;
  /** Magic rules at the disfavour section; null with no magic chapter (no link). */
  onRules: (() => void) | null;
  onClose: () => void;
  /**
   * The GM's parts (MP-6, 84-N2), in place of the player's standing lines, given the standing as read and `saved`, which
   * takes each standing the GM saves, so the heading's icon and the tile's follow it.
   */
  gm?: (standing: PatronStanding, saved: (standing: PatronStanding) => void) => ReactNode;
}) {
  const { db, character, setting, onRead } = props;
  const [read, setRead] = useState<StandingRead | null>(null);
  useEffect(() => {
    let live = true;
    void readStandingDated(db, character, setting).then((dated) => {
      if (!live) return;
      setRead(dated);
      onRead(dated.standing);
    });
    return () => {
      live = false;
    };
    // Read once as it opens; the tab's setter needn't start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, character.id, character.campaignId, setting]);
  const saved = (standing: PatronStanding) => {
    setRead((had) => ({ standing, since: had?.since ?? null }));
    onRead(standing);
  };
  return read ? <PatronSheetCard {...props} read={read} saved={saved} /> : null;
}

function PatronSheetCard({ character, setting, patron, onFullEntry, onRules, onClose, gm: gmParts, read, saved }: Parameters<typeof PatronSheet>[0] & { read: StandingRead; saved: (standing: PatronStanding) => void }) {
  // Unreadable: the pop-up still names the patron and opens the entry, with no standing (no icon, no lines); the GM's
  // parts too wait for a standing read.
  const kind = patronWordsOf(setting, patron);
  const words = read.standing ? patronSheetWords(character.name, read.standing, read.since, kind) : null;
  const gm = gmParts && read.standing ? gmParts(read.standing, saved) : null;
  if (gm && words) return <GmCard patron={patron} kind={kind} words={words} onRules={onRules} onClose={onClose}>{gm}</GmCard>;
  return (
    <BookFacesScope.Provider value>
      <Dialog label={patron.name} onClose={onClose} bookHeading titleMark={words ? <PatronIcon favoured={words.favoured} words={kind} size="large" /> : undefined}>
        <div className="patron-sheet">
          {words && (
            <>
              <p className="book-line patron-sheet__facts">
                {words.facts.map((f) => (
                  <span key={f.label} className="patron-sheet__fact">
                    <span className="book-label">{f.label}</span> {f.words}
                  </span>
                ))}
              </p>
              {words.penalty && (
                <p className="book-line">
                  <span className="book-label">Penalty</span> {words.penalty}
                </p>
              )}
              {words.why && (
                <>
                  <h3 className="book-subhead">Why</h3>
                  <p className="book-line">{words.why}</p>
                </>
              )}
              {words.atone && (
                <>
                  <h3 className="book-subhead">To atone</h3>
                  <p className="book-line">{words.atone}</p>
                </>
              )}
            </>
          )}
          <div className="patron-sheet__foot">
            {words && !words.favoured && <span className="patron-sheet__set-by">Set by your GM.</span>}
            <button type="button" className="button-quiet patron-sheet__link" onClick={onFullEntry}>
              Full entry ›
            </button>
            {onRules && (
              <button type="button" className="button-quiet patron-sheet__link" onClick={onRules}>
                {`Rules: ${kind.disfavour} ›`}
              </button>
            )}
          </div>
        </div>
      </Dialog>
    </BookFacesScope.Provider>
  );
}

/**
 * The GM's pop-up (84-N2, 84-N2b): the name and icon; "Patron deity" and "Served by" (no "Standing": the switch says it);
 * the GM's parts; at the foot "Rules: Deity disfavour ›" at the left and Done, which closes (each change is saved as
 * it is made).
 */
function GmCard({ patron, kind, words, onRules, onClose, children }: { patron: Patron; kind: PatronWords; words: PatronSheetWords; onRules: (() => void) | null; onClose: () => void; children: ReactNode }) {
  return (
    <BookFacesScope.Provider value>
      <Dialog label={patron.name} onClose={onClose} bookHeading titleMark={<PatronIcon favoured={words.favoured} words={kind} size="large" />}>
        <div className="patron-sheet">
          <p className="book-line patron-sheet__facts">
            {words.facts
              .filter((f) => f.label !== 'Standing')
              .map((f) => (
                <span key={f.label} className="patron-sheet__fact">
                  <span className="book-label">{f.label}</span> {f.words}
                </span>
              ))}
          </p>
          {children}
          <div className="patron-sheet__foot patron-sheet__foot--gm">
            {onRules && (
              <button type="button" className="button-quiet patron-sheet__link" onClick={onRules}>
                {`Rules: ${kind.disfavour} ›`}
              </button>
            )}
            {/* The same Done as Reduced spellcasting's foot (84-N3): the tick at the left, 16 px words (review of PR
                1320, nit 1; 84-N2 draws no tick: a departure for sitting C). */}
            <div className="rest-sheet__buttons">
              <StackedButton icon="tick" label="Done" variant="primary" onClick={onClose} />
            </div>
          </div>
        </div>
      </Dialog>
    </BookFacesScope.Provider>
  );
}
