// The rules behind Load (#1885; page 100, 100-P24, P25): the book at its head, the setting's own section on the load with
// its source, and the tile of the score that moves the limit. No rule in the packs, no book.
import { useState } from 'react';
import { num } from '../LoadSummary.tsx';
import type { EncumbranceRules, LoadUnit, ScoreLimit, ScoreMove } from '../../modules/inventory/encumbrance.ts';
import { adventuringChapter, equipmentChapter } from '../../modules/library/gearRules.ts';
import { BookTable } from '../../ui/BookTable.tsx';
import { Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { RuleBookButton } from '../../ui/RuleBookButton.tsx';
import { figureRule, sectionTitled } from '../playerPage/FigureRule.tsx';
import { RuleEntries, sourceWords, type ChapterSetting } from '../RuleChapter.tsx';
import { LoadMover, signed } from './LoadMover.tsx';

const READS = [equipmentChapter, adventuringChapter];

/** The section on the load: one titled as the pack calls the load, or by a usual word for it; else the first that says "encumbrance". */
export function loadRule(rules: Pick<EncumbranceRules, 'heading'>, setting: ChapterSetting, gm: boolean) {
  const own = rules.heading?.trim().toLowerCase();
  return (
    sectionTitled((title) => title.toLowerCase() === own || /^(the )?(encumbrance|load|burden)$/i.test(title), READS, setting, gm) ??
    sectionTitled((title) => /\bencumbrance\b/i.test(title), READS, setting, gm)
  );
}

/** `overMax`: the pack's own words for past the limit, which stand nowhere else. */
export function LoadRule({ rules, overMax, setting, gm }: { rules: Pick<EncumbranceRules, 'heading'>; overMax: string; setting: ChapterSetting; gm: boolean }) {
  const [open, setOpen] = useState(false);
  const found = loadRule(rules, setting, gm);
  if (!found) return null;
  const { pack, section } = found;
  return (
    <>
      <RuleBookButton label="Encumbrance rule" onOpen={() => setOpen(true)} />
      {open && (
        // A pop-up opened from inside a sheet keeps its own form.
        <SheetScope.Provider value={false}>
          <Dialog label={section.title} onClose={() => setOpen(false)} reading>
            <RuleEntries setting={setting} packId={pack.packId} section={section} />
            {overMax && <p className="reading">{`Over the limit: ${overMax}`}</p>}
            <p className="auth__meta">{sourceWords(section, pack.name, section.chapter)}</p>
          </Dialog>
        </SheetScope.Provider>
      )}
    </>
  );
}

/** "Muscle 16, +50": its tap says how the score moves the limit, row by row, then the pack's rule on scores where it has one. */
export function ScoreMoveTile({ name, move, rule, unit, setting }: { name: string; move: ScoreMove; rule: ScoreLimit; unit: LoadUnit; setting: ChapterSetting }) {
  const [open, setOpen] = useState(false);
  const said = figureRule('scores', setting);
  const mine = rule.table.findLastIndex((row) => row.min <= move.score);
  return (
    <>
      <LoadMover icon="heraldic-sun" name={`${name} ${move.score}`} amount={move.amount} onOpen={() => setOpen(true)} />
      {open && (
        <SheetScope.Provider value={false}>
          <Dialog label={name} onClose={() => setOpen(false)} reading>
            <BookTable
              title={`${name} and the limit`}
              head={[name, 'Each limit']}
              rows={rule.table.map((row) => [`${num(row.min)} or more`, row.add === 0 ? 'No change' : `${signed(row.add)} ${Math.abs(row.add) === 1 ? unit.one : unit.many}`])}
              marked={mine}
              markedSpoken=", yours"
              titleStart
            />
            {said && (
              <>
                <RuleEntries setting={setting} packId={said.pack.packId} section={said.section} />
                <p className="auth__meta">{sourceWords(said.section, said.pack.name, said.section.chapter)}</p>
              </>
            )}
          </Dialog>
        </SheetScope.Provider>
      )}
    </>
  );
}
