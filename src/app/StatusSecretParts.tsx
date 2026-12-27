// The GM's group "What players see" on a status's sheet (KG-5, #971; rulings P-5, P-6; frames 83-3, 83-4, 83-P2): one
// row per part the pack keeps secret ("Name", "What it does", "How long it lasts", a level's name), its words, and the
// eye toggle at the right (06, Eye toggle), as a location's pieces. One tap shows the part to the whole table at once
// (status.show), a second hides it again (status.hide); no toast, the eye changes (page 92 part 2, 92-6), and the log
// keeps the Undo. A tap while the last one is still saving says "Still saving…" from the tapped eye (92-8). A part the pack does not keep secret has no row.
import { useState } from 'react';
import type { StatusPart, StatusTruth } from '../modules/expedition/statusPlay.ts';
import { secretPartRows } from '../modules/expedition/statusTruth.ts';
import { EyeToggle, ListRow, RowList } from '../ui/parts.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';

export function SecretPartsGroup({
  truth,
  lengthWords,
  onEye,
}: {
  truth: StatusTruth;
  /** How long it lasts as the GM reads it ("3 days left"). */
  lengthWords: string;
  /** Shows (`showing`) or hides one part; true when it went through (the caller shows the failure). */
  onEye: (part: StatusPart, showing: boolean) => Promise<boolean>;
}) {
  const blocked = useBlockedSheet();
  // The tap saving, and the truth it was made on: it ends when the truth is read again (the eye then shows the new
  // state), or when the tap failed.
  const [tapped, setTapped] = useState<StatusTruth | null>(null);
  const saving = tapped === truth;
  const rows = secretPartRows(truth, lengthWords);
  if (rows.length === 0) return null;
  const tap = (part: StatusPart, showing: boolean) => {
    if (saving) return blocked.explain('Still saving…', '', tappedButton());
    setTapped(truth);
    void onEye(part, showing).then((done) => {
      if (!done) setTapped(null);
    });
  };
  return (
    <>
      {blocked.sheet}
      <h3 className="status-sheet__group">What players see</h3>
      <RowList label="What players see">
        {rows.map((row) => (
          <ListRow
            key={row.part}
            label
            title={row.title}
            sub={plainLinks(row.words)}
            control={<EyeToggle label={`Shown to players: ${row.title}`} shown={row.shown} onChange={(next) => tap(row.part, next)} />}
          />
        ))}
      </RowList>
    </>
  );
}
