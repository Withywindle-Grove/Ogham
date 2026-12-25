// The encounter panel as its two sources fill it (scene-build SB7; page 97, 97-G13, 97-G19, 97-G81; #1679):
//   HitEncounterPanel: from a check's hit. The row's words, its creatures, the eye that shows the words to the players
//     (EN6), and over the foot the quiet lines: the table's row with "Change ›" (sf-5), Roll while no row is picked, and
//     "Who is awake" for a camp's night hit (D18).
//   MetEncounterPanel: made at a place (EN5). Who they meet; no table and no check behind it, so no quiet line and no eye.
// EncounterWaiting.tsx draws them, on the place page and in the Urgent pop-up alike.
import { useState, type ReactNode } from 'react';
import { cardWords, rowOfHit, type EncounterCard, type MetCard } from '../modules/expedition/encounterPlay.ts';
import { missingWords } from '../modules/expedition/rowLinks.ts';
import { rowCountShown, type ReadTable } from '../modules/expedition/tables.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { Chip, EyeToggle } from '../ui/parts.tsx';
import { countedName, type BookDetail } from './BookDetail.tsx';
import { creatureDetail, creatureLines } from './EncounterCreatures.tsx';
import { EncounterPanel, type EncounterPanelLoop, type TreasureToGive } from './EncounterPanel.tsx';
import type { StatBlockRef } from './EncounterWaiting.tsx';
import { shownWatch, watchChipWords } from './encounterWatch.ts';
import { panelWords, pickedWords } from './encounterWords.ts';
import { useInPopUp } from './inPopUp.ts';

/** What both panels take: the run with its buttons, the treasure, the open book, and Done. */
interface PanelParts {
  loop: EncounterPanelLoop | null;
  treasure: TreasureToGive | null;
  rules: ReactNode;
  onDone: () => void;
}

export interface HitEncounterPanelProps extends PanelParts {
  card: EncounterCard;
  tables: ReadonlyMap<string, ReadTable>;
  statBlock: (id: string) => StatBlockRef | null;
  /** The watches to pick from, for a night hit in camp. */
  watches: readonly string[];
  onWatch?: (watch: string) => void;
  /** "Change ›" tapped: the table's pop-up opens with this row ticked. */
  onChange: (() => void) | null;
  /** The closed eye tapped: "Reveal to players" opens. */
  onReveal?: () => void;
  /** The words the players see while a reveal stands: the eye is open, a line quotes them. */
  shown: string | null;
  onTakeBack?: () => void;
  onRoll: (() => void) | null;
  /** The check's own words for its hit, which stand in for a row not picked. */
  note: string | null;
}

export function HitEncounterPanel({ card, tables, statBlock, watches, onWatch, onChange, onReveal, shown, onTakeBack, onRoll, note, ...parts }: HitEncounterPanelProps) {
  const [asking, setAsking] = useState(false);
  const { hit } = card;
  const found = rowOfHit(hit, tables);
  const lines = found ? creatureLines(found.row, statBlock) : [];
  // The row's count stands on its own creature's box; with no box for it, on a line of its own.
  const howMany = found && rowCountShown(found.row) ? found.row.count : null;
  const own = found?.row.statBlockId;
  const onBox = lines.some((l) => l.missing === undefined && l.id === own && l.count === null);
  const creatures = lines.map((l) =>
    l.missing !== undefined ? { missing: countedName(missingWords([l.missing]), l.count) } : creatureDetail(l.id === own && l.count === null ? { ...l, count: howMany } : l),
  );
  // What the list names in its place isn't said again in the row's own "Not in your packs" line.
  const inList = new Set(lines.flatMap((l) => (l.missing !== undefined ? [l.missing] : [])));
  const missingElse = (found?.row.missing ?? []).filter((ref) => !inList.has(ref));
  const notes = [
    ...(howMany && !onBox ? [`How many: ${howMany}`] : []),
    ...(found?.row.note ? [plainLinks(found.row.note)] : []),
    ...(missingElse.length > 0 ? [missingWords(missingElse)] : []),
    ...(card.encounter.watch ? [`Awake: ${shownWatch(card.encounter.watch)}`] : []),
  ];
  const eye = shown !== null && onTakeBack ? true : onReveal ? false : null;
  const asks = !card.encounter.watch && watches.length > 0;
  const { name, more } = panelWords(card, tables, note);
  return (
    <>
      <EncounterPanel
        {...parts}
        name={name}
        spoken={cardWords(card)}
        more={more}
        notes={notes}
        eye={eye !== null && <EyeToggle label="An encounter shown to the players" shown={eye} onChange={(show) => (show ? onReveal?.() : onTakeBack?.())} />}
        creatures={creatures}
        quiet={
          <>
            {found && hit.roll ? (
              <div className="encounter-panel__quiet">
                <p className="encounter-panel__note">{pickedWords(found.table, hit.roll)}</p>
                {onChange && (
                  <button type="button" className="button-quiet" aria-haspopup="dialog" aria-label={`Change, ${found.table.name}`} onClick={onChange}>
                    Change ›
                  </button>
                )}
              </div>
            ) : (
              !hit.rowText &&
              onRoll && (
                <div className="encounter-panel__quiet">
                  <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={onRoll}>
                    Roll
                  </button>
                </div>
              )
            )}
            {asks && (
              <div className="encounter-panel__quiet">
                <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={() => setAsking(true)}>
                  Who is awake
                </button>
              </div>
            )}
            {shown !== null && (
              <p className="encounter-panel__shown">
                <Icon name="eye" size={20} />
                <span>{`Players see: “${shown}”`}</span>
              </p>
            )}
          </>
        }
      />
      {asking && asks && (
        <Dialog label="Who is awake?" onClose={() => setAsking(false)}>
          <div role="group" aria-label="Which watch?">
            <p className="scene-card__note">Which watch?</p>
            <div className="scene-card__foot">
              {watches.map((w) => (
                <Chip
                  key={w}
                  onClick={() => {
                    setAsking(false);
                    onWatch?.(w);
                  }}
                >
                  {watchChipWords(w)}
                </Chip>
              ))}
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Who they meet, by name and count: what an encounter made at a place is called. */
export const metWords = (details: readonly BookDetail[]): string => details.map((d) => countedName(d.name, d.count)).join(', ');

/** The name on the panel of an encounter made at a place, on its bar and in the notices. */
export const metName = (card: MetCard, details: readonly BookDetail[]): string => metWords(details) || card.placeName || 'An encounter';

export function MetEncounterPanel({ card, details, ...parts }: PanelParts & { card: MetCard; details: readonly BookDetail[] }) {
  // On the place page its place is the card under it; in the Urgent pop-up only this line says where.
  const inPopUp = useInPopUp();
  return (
    <EncounterPanel
      {...parts}
      name={metName(card, details)}
      spoken={`An encounter${card.placeName ? ` at ${card.placeName}` : ''}`}
      more={null}
      notes={inPopUp && card.placeName ? [`At ${card.placeName}.`] : []}
      creatures={details}
    />
  );
}
