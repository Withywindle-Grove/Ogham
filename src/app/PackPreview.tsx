import { useEffect, useRef, useState } from 'react';
import { possessive } from '../core/nameWords.ts';
import type { LibraryPack } from '../modules/library/library.ts';
import type { comparePacks, EntryKind, ReadPack } from '../modules/library/packFile.ts';
import { KIND_WORDS } from '../modules/library/kindWords.ts';
import { clashLines } from '../modules/library/clashes.ts';
import { stillNamedNotes, stillNamedWords, type NamingPack, type StillNamed } from '../modules/library/renamedStillNamed.ts';
import { missingMemberLines } from '../modules/library/patches.ts';
import { updateButtonWords, type ChangedCharacter } from '../modules/library/updateNames.ts';
import type { ChangelogEntry } from '../modules/library/keptParts.ts';
import type { UpdatePlaces } from '../modules/expedition/updatePlaces.ts';
import { UpdateChanges } from './UpdateChanges.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { TextLink } from '../ui/LinkInText.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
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
      /** Who uses each renamed entry, by its new key (58-4's renames, #384); absent: none named. */
      renamedUsers?: ReadonlyMap<string, readonly string[]>;
      /** What it does to the places the campaigns made from the pack (58-5, #384); absent: no Places section. */
      places?: UpdatePlaces;
      /** The pack's changelog lines between the library's version and the file's, newest first (58-5, #384). */
      changelog?: readonly ChangelogEntry[];
    };

/** An entry's old and new id, one a line, muted (61-1, critique 3). */
function OldAndNewId({ note }: { note: StillNamed }) {
  return (
    <>
      <span className="library__ids">Old id: {note.oldId}</span>
      <span className="library__ids">New id: {note.newId}</span>
    </>
  );
}

/** A renamed id another pack still uses (#463; page 61, 61-1), and the whole list of what uses it (61-6). */
function StillNamedNote({ note }: { note: StillNamed }) {
  const [open, setOpen] = useState(false);
  const { before, more, after } = stillNamedWords(note);
  return (
    <li>
      {before}
      {more && (
        <TextLink popup onOpen={() => setOpen(true)}>
          {more}
        </TextLink>
      )}
      {after}
      <OldAndNewId note={note} />
      {open && (
        // The preview is in the book's faces on an older page too (the campaign's Setting rules); so is its pop-up.
        <BookFaces>
          <Dialog label={`${possessive(note.name)} old id`} onClose={() => setOpen(false)}>
            <div className="library__pop-words library__pop-list">
              <p>
                In {note.namedIn}: these {note.places.length} still use it.
              </p>
              <RowList dotted>
                {note.places.map((place, i) => (
                  <ListRow key={`${i}-${place}`} title={place.charAt(0).toUpperCase() + place.slice(1)} />
                ))}
              </RowList>
              <div>
                <OldAndNewId note={note} />
              </div>
            </div>
          </Dialog>
        </BookFaces>
      )}
    </li>
  );
}

// What the file holds (or what updating will change), before anything is saved.
export function PackPreview({
  preview,
  busy,
  onSave,
  onCancel,
  attached = [],
  run,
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
  /** One file of several (58-3, #507): "1 of 3" by the title, and the next file's name on the button. */
  run?: { at: number; of: number; next: string | null };
}) {
  // The next file of a run stands where the last one stood: its title takes focus, so a screen reader hears it.
  const title = useRef<HTMLHeadingElement>(null);
  const at = run?.at;
  useEffect(() => {
    if (at !== undefined) title.current?.focus({ preventScroll: true });
  }, [at]);
  const { pack } = preview;
  const places = placesAsText(pack);
  // When updating, the pack's own old copy isn't a clash with itself.
  const others = attached.filter((p) => preview.mode !== 'update' || p.name !== preview.target.name);
  const clashes = clashLines({ name: pack.meta.name, entries: pack.entries }, others);
  // A patch's change into a list member an entry lacks isn't made (cl-3, ZS-T1): named with the pack's other notes.
  const goodToKnow = [...pack.warnings, ...missingMemberLines({ name: pack.meta.name, entries: pack.entries }, others)];
  const stillNamed = stillNamedNotes({ name: pack.meta.name, entries: pack.entries }, others);
  return (
    <div className="library__preview tile-surface" role="region" aria-label="Preview">
      <div className="library__preview-head">
        <h2 ref={title} tabIndex={run ? -1 : undefined} className="library__preview-title">
          {preview.mode === 'import' ? `Import ${pack.meta.name}?` : `Update ${preview.target.name}`}
        </h2>
        {run && run.of > 1 && (
          <span className="library__preview-count">
            {run.at} of {run.of}
          </span>
        )}
      </div>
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
        <UpdateChanges preview={preview} />
      )}
      {places.length > 0 && (
        <div className="library__notes">
          <SectionHeading level={3}>Places, kept as text for now</SectionHeading>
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
          {/* #1133 C, R4-11 (Francis, 2026-12-19: "take your advice"): which copy counts, behind the ⓘ beside the heading. */}
          <div className="library__label-info">
            <SectionHeading level={3}>Same item id as an attached pack</SectionHeading>
            <InfoWords title="Same item id as an attached pack" words="The pack on top wins; the other copy stays one tap away in Rules." />
          </div>
          <ul>
            {clashes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {goodToKnow.length + stillNamed.length > 0 && (
        <div className="library__notes">
          <SectionHeading level={3}>Good to know</SectionHeading>
          <ul>
            {goodToKnow.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
            {stillNamed.map((note) => (
              <StillNamedNote key={`${note.renamedIn}|${note.oldId}|${note.namedIn}`} note={note} />
            ))}
          </ul>
        </div>
      )}
      {pack.problems.length > 0 && (
        <div className="library__notes">
          <SectionHeading level={3}>Skipped</SectionHeading>
          <ul>
            {pack.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <ButtonGroup className="library__foot">
        {/* #1133 C, R3-37: Cancel with its icon. */}
        <button type="button" className="button-secondary" aria-busy={busy} onClick={onCancel}>
          <Icon name="cancel" size={20} />
          Cancel
        </button>
        <button type="button" className="button-primary" aria-busy={busy} onClick={onSave}>
          {busy ? 'Saving…' : run?.next ? `${preview.mode === 'import' ? 'Save' : 'Update'}, then ${run.next}` : preview.mode === 'import' ? 'Save to your library' : updateButtonWords(preview.campaigns)}
        </button>
      </ButtonGroup>
    </div>
  );
}
