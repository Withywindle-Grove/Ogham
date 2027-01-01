import type { ReactNode } from 'react';
import { Embers, type EmberKind } from './Embers.tsx';
import { Icon } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import './PreparedSpells.css';

/** One prepared spell: a row whatever the times it is ready. */
export interface PreparedSpell {
  key: string;
  name: string;
  /** "Level 1, 6 turns, touch"; the reason first where the row is grey for one other than its embers. */
  line: string;
  /** Its castings; null for a spell that never runs out. */
  embers: { left: number; spent: number } | null;
  /** The row and its Cast are grey; the tap on Cast says why (`onCast` is still called). */
  blocked: boolean;
  /** A power of a class with no spell slots (104-A8, Q17): its icon; its button is Use, and one with no embers has none. */
  power?: SetIconName;
}

/** Something still to pick: a kindred's power, a spell list. */
export interface OwedRow {
  key: string;
  title: string;
  line: string;
  /** Pick's spoken name. */
  label: string;
  /** For one who may not pick it: Pick is no main button. */
  quiet?: boolean;
  onPick: () => void;
}

/**
 * **Prepared spells** (specs/magic-tab.md, MGT6, #2141; mgt-22, mgt-44; page 104, 104-A1 to A7 and Q1 to Q5, approved
 * 2026-12-24): every prepared spell in one list, two cards side by side from a landscape tablet's width, the left one
 * filled first; one card under it. A row: the pin star, the spell's icon (not on a phone), its name and small line, its
 * embers at the right, **Cast**. A tap on the row opens the spell. A row with none left keeps its place, grey, with a
 * cold ring for each casting; its Cast looks unavailable and still answers (hr10-1). A **power** (#1998; 104-A8, Q17) has its own icon, plain embers and **Use**.
 */
export function PreparedSpells({
  spells,
  kind,
  star,
  onOpen,
  onCast,
  owed = [],
}: {
  spells: readonly PreparedSpell[];
  /** The caster's kind, the embers' colour (mt-25). */
  kind: EmberKind;
  star: (key: string) => ReactNode;
  onOpen: (key: string) => void;
  onCast: (key: string) => void;
  /** What is still to pick: the last rows, each with its words and Pick in Cast's place and size. */
  owed?: readonly OwedRow[];
}) {
  const half = Math.ceil(spells.length / 2);
  const columns = [spells.slice(0, half), spells.slice(half)].filter((column) => column.length > 0);
  if (owed.length > 0 && columns.length === 0) columns.push([]);
  // One main button on a screen: the first Pick that the reader may use.
  const main = owed.findIndex((row) => !row.quiet);
  return (
    <div className="tile-surface prepared-spells">
      {columns.map((column, at) => (
        <ul key={column[0]?.key ?? 'owed'} className="tile-surface prepared-spells__column">
          {column.map((spell) => (
            <Row key={spell.key} spell={spell} kind={kind} star={star(spell.key)} onOpen={() => onOpen(spell.key)} onCast={() => onCast(spell.key)} />
          ))}
          {at === columns.length - 1 &&
            owed.map((row, i) => (
              <li key={row.key} className="prepared-spell prepared-spell--owed">
                <span className="prepared-spell__words">
                  <span className="prepared-spell__name">{row.title}</span>
                  <span className="prepared-spell__line">{row.line}</span>
                </span>
                <button type="button" className={row.quiet || i !== main ? 'button-secondary' : 'button-primary'} aria-label={row.label} onClick={row.onPick}>
                  Pick
                </button>
              </li>
            ))}
        </ul>
      ))}
    </div>
  );
}

function Row({ spell, kind, star, onOpen, onCast }: { spell: PreparedSpell; kind: EmberKind; star: ReactNode; onOpen: () => void; onCast: () => void }) {
  const { name, line, embers, blocked, power } = spell;
  const act = power ? 'Use' : 'Cast';
  const count = embers && `${embers.left} of ${embers.left + embers.spent} left today`;
  return (
    <li className={blocked ? 'prepared-spell prepared-spell--blocked' : 'prepared-spell'}>
      {star}
      <button type="button" className="prepared-spell__open" aria-label={[name, count, line].filter(Boolean).join(', ')} onClick={onOpen}>
        <span className={power ? 'prepared-spell__icon prepared-spell__icon--power' : 'prepared-spell__icon'} aria-hidden="true">
          <Icon name={power ?? 'crystal-shine'} size={24} />
        </span>
        <span className="prepared-spell__words">
          <span className="prepared-spell__name">{name}</span>
          {line && <span className="prepared-spell__line">{line}</span>}
        </span>
        {embers && <Embers left={embers.left} spent={embers.spent} kind={power ? 'plain' : kind} />}
      </button>
      {/* The stacked button's own look; drawn here because only this row's Cast may look unavailable (hr10-1). */}
      {(!power || embers) && (
        <button type="button" className="button-secondary stacked-button prepared-spell__cast" aria-label={`${act} ${name}`} aria-disabled={blocked ? true : undefined} onClick={onCast}>
          <Icon name={power ? 'pointing' : 'magic-palm'} size={24} />
          <span>{act}</span>
        </button>
      )}
    </li>
  );
}
