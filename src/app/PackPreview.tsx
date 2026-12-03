import { useState } from 'react';
import type { LibraryPack } from '../modules/library/library.ts';
import type { comparePacks, EntryKind, ReadPack } from '../modules/library/packFile.ts';
import { KIND_WORDS } from '../modules/library/kindWords.ts';
import { clashLines } from '../modules/library/clashes.ts';
import { stillNamedLines, type NamingPack } from '../modules/library/renamedStillNamed.ts';
import { changedCountWords, updateButtonWords, updateCounts, type ChangedCharacter } from '../modules/library/updateNames.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import './LibraryScreen.css';

export { KIND_WORDS };
const ORDER = Object.keys(KIND_WORDS) as EntryKind[];

/** "22 classes, 10 races, 109 items" in a fixed, readable order. */
export function countsLine(counts: Partial<Record<EntryKind, number>>): string {
  return ORDER.filter((kind) => counts[kind])
    .map((kind) => `${counts[kind]} ${KIND_WORDS[kind][counts[kind] === 1 ? 0 : 1]}`)
    .join(', ');
}

/** The preview's word for the pack: "Overlay" for any pack that needs another (`meta.requires`, ruled 2026-11-03), else its kind. */
export function packKindLabel(meta: ReadPack['meta']): string {
  const requires = meta.extra.requires;
  if (requires !== undefined && requires !== null && requires !== '' && !(Array.isArray(requires) && requires.length === 0)) return 'Overlay';
  return meta.kind === 'adventure' ? 'Adventure' : meta.kind === 'homebrew' ? 'Homebrew' : 'Setting';
}

const said = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** A pack's drop-in places (07 `locations`, G-58) as the preview shows them: kept as text until the app reads them. */
export function placesAsText(pack: ReadPack): { key: string; name: string; text: string | null }[] {
  return pack.entries
    .filter((entry) => entry.kind === 'location')
    .map((entry) => {
      const view = entry.data.playerView && typeof entry.data.playerView === 'object' ? (entry.data.playerView as Record<string, unknown>) : {};
      return { key: entry.packEntryId, name: entry.name, text: said(view.text) ?? said(view.description) ?? said(entry.data.description) };
    });
}

export type Preview =
  | { mode: 'import'; pack: ReadPack }
  | {
      mode: 'update';
      target: LibraryPack;
      pack: ReadPack;
      diff: ReturnType<typeof comparePacks>;
      /** The characters it changes (frame 56-5, #318), by campaign. */
      changes: readonly ChangedCharacter[];
      /** How many campaigns use the pack: the button's words. */
      campaigns: number;
    };

/**
 * The Update's part of the preview (frame 56-5 of december/56, approved 2026-11-30; #318): the characters it changes,
 * each by name and campaign with a sentence per change, then the counts (Renamed, Removed, New, Changed; a 0 left
 * out), each row opening its list.
 */
function UpdateChanges({ changes, diff }: { changes: readonly ChangedCharacter[]; diff: ReturnType<typeof comparePacks> }) {
  const counts = updateCounts(diff);
  const [open, setOpen] = useState<string | null>(null);
  const shown = counts.find((row) => row.label === open);
  return (
    <>
      {changes.length > 0 && (
        <div className="library__changed">
          <p className="library__changed-head">{changedCountWords(changes.length)}</p>
          <ul className="library__changed-list">
            {changes.map((who) => (
              <li key={who.characterId}>
                <strong className="library__changed-name">{who.name}</strong>
                {who.changes.map((line) => (
                  <span key={line} className="library__changed-line">
                    {line}
                  </span>
                ))}
                <span className="library__changed-where">{who.campaignName}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {counts.length > 0 && (
        <RowList dotted label="What it changes">
          {counts.map((row) => (
            <ListRow key={row.label} title={`${row.label}: ${row.count}`} onOpen={() => setOpen(row.label)} />
          ))}
        </RowList>
      )}
      {shown && (
        <Dialog label={`${shown.label}: ${shown.count}`} onClose={() => setOpen(null)}>
          <ul className="library__count-list">
            {shown.names.map((name, i) => (
              <li key={`${i}-${name}`}>{name}</li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}

// What the file holds (or what updating will change), before anything is saved.
export function PackPreview({
  preview,
  busy,
  onSave,
  onCancel,
  attached = [],
}: {
  preview: Preview;
  busy: boolean;
  onSave: () => void;
  onCancel: () => void;
  /**
   * The packs this one would sit with (the campaign's attached packs): the same item id in two of them is listed (eq-4),
   * and an id one of them renames that another still names is a note (#343).
   */
  attached?: readonly NamingPack[];
}) {
  const { pack } = preview;
  const places = placesAsText(pack);
  // When updating, the pack's own old copy isn't a clash with itself.
  const others = attached.filter((p) => preview.mode !== 'update' || p.name !== preview.target.name);
  const clashes = clashLines({ name: pack.meta.name, entries: pack.entries }, others);
  const goodToKnow = [...pack.warnings, ...stillNamedLines({ name: pack.meta.name, entries: pack.entries }, others)];
  return (
    <div className="library__preview" role="region" aria-label="Preview">
      <h2 className="library__preview-title">{preview.mode === 'import' ? `Import ${pack.meta.name}?` : `Update ${preview.target.name}`}</h2>
      {preview.mode === 'import' ? (
        <>
          <p className="auth__meta">
            {[pack.meta.version && `Version ${pack.meta.version}`, packKindLabel(pack.meta), pack.meta.source]
              .filter(Boolean)
              .join(', ')}
          </p>
          <p>{countsLine(pack.counts)}.</p>
        </>
      ) : (
        // No version numbers on an Update (56-5, C7): who it changes, then the counts.
        <UpdateChanges changes={preview.changes} diff={preview.diff} />
      )}
      {places.length > 0 && (
        <div className="library__notes">
          <p className="label">Places, kept as text for now</p>
          <ul>
            {places.map((place) => (
              <li key={place.key}>
                <strong>{place.name}</strong>
                {place.text && `: ${place.text}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      {clashes.length > 0 && (
        <div className="library__notes">
          <p className="label">Same item id as an attached pack</p>
          <ul>
            {clashes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="auth__meta">The pack on top wins; the other copy stays one tap away in Rules.</p>
        </div>
      )}
      {goodToKnow.length > 0 && (
        <div className="library__notes">
          <p className="label">Good to know</p>
          <ul>
            {goodToKnow.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
      {pack.problems.length > 0 && (
        <div className="library__notes library__notes--problems">
          <p className="label">Skipped</p>
          <ul>
            {pack.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="library__actions">
        <button type="button" className="button-primary" aria-busy={busy} onClick={onSave}>
          {busy ? 'Saving…' : preview.mode === 'import' ? 'Save to your library' : updateButtonWords(preview.campaigns)}
        </button>
        <button type="button" className="button-secondary button-secondary--small" aria-busy={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
