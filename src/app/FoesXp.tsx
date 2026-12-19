// Foes' XP when an encounter card closes (the level-up loop, LU13, #1090; rulings lu-33 to lu-36; page 86, frames
// 86-A2 to A4 and 86-P1, approved 2026-12-11, option A):
//   foesOnCard: the foes a card names (a hit's row, or the pieces met at a place), each with the card's count and its
//     stat block as the pack has it.
//   foesXpAskOf: what Done asks on a card, or null where it closes as built (no answer yet, or no foe with XP).
//   FoesXpPopUp: "Foes' XP": the foes' book table (Foe, How many, XP; How many an average stepper at the card's count,
//     a dice count at its average with its quiet line), the pack's words on which endings pay and its source line, No XP
//     and the accent Add N XP. ✕ keeps the card open. The GM decides from the pack's words; the app never decides how it
//     ended. − at 0 stays tappable and says why in a pop-up of its own (hard rule 10).
import { useState } from 'react';
import { foesXpAsks, foesXpNote, foesXpRows, foesXpTotal, foesXpWhat, type FoeOnCard, type FoeXpRow } from '../modules/characters/foesXp.ts';
import { partyXpWords } from '../modules/characters/partyXpRead.ts';
import { rowOfHit, type WaitingCard } from '../modules/expedition/encounterPlay.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { AverageStepper, BookTable } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../ui/InfoWords.tsx';
import { xpPackName } from './usePartyXp.ts';
import './FoesXp.css';

const figure = (n: number) => n.toLocaleString('en');

/**
 * The foes a card names (lu-33): on a hit's card, its row's own stat block at the row's count, then each creature it
 * lists at its own count (pf-2); on a card made at a place (EN5), each stat block met there at its count. A stat block
 * the packs don't have is left out (it has no name to give and no XP to read). People met at a place are not foes.
 */
export function foesOnCard(card: WaitingCard, tables: ReadonlyMap<string, ReadTable>, setting: CampaignSetting | null): FoeOnCard[] {
  const foe = (id: string, count: FoeOnCard['count']): FoeOnCard[] => {
    const entry = entryByRef(setting?.all, 'statBlock', id);
    return entry ? [{ id, name: entry.name, count, data: entry.data }] : [];
  };
  if (card.hit === null) return (card.encounter.pieces ?? []).flatMap((p) => (p.statBlockId ? foe(p.statBlockId, p.count) : []));
  const found = rowOfHit(card.hit, tables);
  if (!found) return [];
  const { row } = found;
  return [...(row.statBlockId ? foe(row.statBlockId, row.count) : []), ...(row.creatures ?? []).flatMap((c) => (c.statBlockId ? foe(c.statBlockId, c.count) : []))];
}

/** What Done asks on a card (86-A2): the foes' rows, the pack's words on which endings pay, and their page. */
export interface FoesXpAsk {
  rows: FoeXpRow[];
  /** The `note` of the `foes` source (lu-34); null: no words, and no source line either. */
  note: string | null;
  /** "Fen Almanac, p. 31", as the Party XP pop-up has it; null: no line. */
  source: string | null;
}

/** What Done asks on this card, or null where Done closes as built (lu-36): no answer yet, or no foe with XP. */
export function foesXpAskOf(card: WaitingCard, answered: boolean, tables: ReadonlyMap<string, ReadTable>, setting: CampaignSetting | null): FoesXpAsk | null {
  const rows = foesXpRows(foesOnCard(card, tables, setting));
  if (!foesXpAsks(answered, rows)) return null;
  const rulesSets = setting?.rulesSets ?? [];
  const note = foesXpNote(rulesSets);
  const page = partyXpWords(rulesSets).page;
  return { rows, note, source: note && page && setting ? packAndPage(xpPackName(setting), page) : null };
}

/** The XP a line of party XP keeps at most (public.add_party_xp). */
const LINE_MAX = 10_000_000;

/** The no-XP how-to, behind ⓘ (D6, Francis's #1133 B picks; spec, "App-wide rules"; #1330). */
/** The lead line, behind the first ⓘ (#1133 C-53; Francis's pick of 19 Dec 2026). */
export const FOES_XP_LEAD = 'Beaten or got past? Their XP goes to party XP, given out back in safety.';
export const FOE_NO_XP_HOW = 'A foe with no XP in the pack counts nothing here. Give its XP by hand from the console’s ⋯, Give XP or a level.';

/**
 * Foes' XP (86-A2, A4; 86-P1 on a phone, the sheet from the foot): the GM sets how many of each, then No XP (the card
 * closes, nothing added) or Add N XP (the card closes and one line goes into party XP). ✕ keeps the card open.
 */
export function FoesXpPopUp({ ask, onClose, onNoXp, onAdd, preview = false }: { ask: FoesXpAsk; onClose: () => void; onNoXp: () => void; onAdd: (amount: number, what: string) => void; preview?: boolean }) {
  const [texts, setTexts] = useState(() => ask.rows.map((r) => String(r.count)));
  const [touched, setTouched] = useState(() => ask.rows.map(() => false));
  const [why, setWhy] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const counts = texts.map((t) => (/^\s*\d{1,6}\s*$/.test(t) ? Number.parseInt(t, 10) : null));
  const total = foesXpTotal(ask.rows, counts.map((n) => n ?? 0));
  const set = (i: number, text: string) => {
    setTexts((was) => was.map((t, n) => (n === i ? text : t)));
    setTouched((was) => was.map((t, n) => n === i || t));
    setMissing(null);
  };
  const rows = ask.rows.map((r, i) => {
    const id = `foes-xp-${i}`;
    const average = r.dice ? `Average of ${r.dice}. Set it to how many.` : '';
    return [
      <span key="foe" className="foes-xp__foe">
        <span>{r.name}</span>
        <span className="foes-xp__each">{r.each === null ? 'No XP in the pack' : `${figure(r.each)} each`}</span>
      </span>,
      r.each === null ? (
        ''
      ) : (
        <AverageStepper
          key="count"
          id={id}
          label={`How many ${r.name}`}
          text={texts[i] ?? ''}
          touched={touched[i] === true || !r.dice}
          untouchedLine={average}
          caption=""
          onChange={(text) => set(i, text)}
          onStep={(by) => {
            const now = counts[i] ?? r.count;
            if (by < 0 && now <= 0) return setWhy(`How many can’t go below 0. At 0, no XP comes from ${r.name}.`);
            set(i, String(Math.max(0, now + by)));
          }}
        />
      ),
      figure((r.each ?? 0) * (counts[i] ?? 0)),
    ];
  });
  const noXpInPack = ask.rows.some((r) => r.each === null);
  return (
    <Dialog label="Foes’ XP" bookHeading onClose={onClose} preview={preview}>
      <div className="foes-xp">
        <BookTable title="Foes’ XP" head={['Foe', 'How many', 'XP']} rows={rows} wordsColumn={0} titleStart className="foes-xp__table" />
        {/* The pack's own words, in italic (page 75's standard). */}
        {ask.note && <p className="reading foes-xp__rule">{ask.note}</p>}
        {/* The no-XP how-to and the source line behind ⓘ, at the right (D6, Francis's #1133 B picks; #1330); the lead
            line joins them (#1133 C-53, Francis's pick of 19 Dec 2026). */}
        <p className="info-words--end">
          <InfoWords title="Foes’ XP" words={FOES_XP_LEAD} />
          {noXpInPack && <InfoWords title="A foe with no XP" words={FOE_NO_XP_HOW} />}
          {ask.source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${ask.source}`} />}
        </p>
        {missing && (
          <p className="reading foes-xp__missing" role="alert">
            {missing}
          </p>
        )}
      </div>
      {/* One button group, icon left of each word (la-4, 09 la-1121a-groups, la-1130-icon-left; #1330). */}
      <div className="dialog__actions foes-xp__foot">
      <ButtonGroup>
        <button type="button" className="button-secondary" onClick={onNoXp}>
          <Icon name="cancel" size={20} />
          No XP
        </button>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            if (counts.some((n, i) => n === null && ask.rows[i]!.each !== null)) return setMissing('Say how many of each, a whole number from 0.');
            if (total > LINE_MAX) return setMissing(`A line of party XP is at most ${figure(LINE_MAX)}. Set fewer, or give the rest by hand.`);
            // Nothing to add: the card closes as No XP does.
            if (total === 0) return onNoXp();
            onAdd(total, foesXpWhat(ask.rows, counts.map((n) => n ?? 0)));
          }}
        >
          <Icon name="check-mark" size={20} />
          {`Add ${figure(total)} XP`}
        </button>
      </ButtonGroup>
      </div>
      {why && (
        // A pop-up opened from inside another keeps its own form (CLAUDE.md, Things Claude gets wrong).
        <SheetScope.Provider value={false}>
          <Dialog label="How many" onClose={() => setWhy(null)}>
            <p className="reading">{why}</p>
          </Dialog>
        </SheetScope.Provider>
      )}
    </Dialog>
  );
}
