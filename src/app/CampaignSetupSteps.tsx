// A new campaign's step 2 on the creation step shell (docs/05 "Creating a campaign", 06 Components: Setting
// rules step; ruling lr-5, 2026-11-02; mockup library/03-campaign-rules). The shell and the pack rows are shared parts;
// this file only lays them out. Step 3 is SetupRulesStep.tsx.
//   SetupPacksStep (step 2): the library's Pack rows by kind with the same chips, the ✓ slot picks, the row opens the
//     pack's Browse with Pick at its foot; "needs <pack> ✓"; Next explains a missing base; Import a file… quiet in the foot.
import { useId, useState, type ChangeEvent } from 'react';
import type { LibraryPack } from '../modules/library/library.ts';
import { groupByKind, holdsLine, KIND_GROUPS, sortPacks, usedBy as usedByLine } from '../modules/library/libraryList.ts';
import type { PackEntry, PackKind } from '../modules/library/packFile.ts';
import { needsPicked } from '../modules/library/ruleGroups.ts';
import { CreationStep, PickTick } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { KindGroup, KindPill, PackRow } from '../ui/packList.tsx';
import { RulesBrowser } from './RulesBrowser.tsx';
import { PicturesNotInRow } from './ImportedPictures.tsx';
import { notInWords } from './importPictures.ts';
import { PicturesLeftBehindRow } from './PicturesLeftBehind.tsx';
import { InfoButton, RowList } from '../ui/parts.tsx';
import { writtenMetaId } from '../modules/library/packMeta.ts';
import { readStatBlockLayout } from '../modules/library/statBlockLayout.ts';

/** How each kind is picked, after its heading (lr-5; mockup library/03 §1). */
const KIND_NOTES: Record<PackKind, string> = {
  setting: 'pick one; a second one adds to it',
  adventure: 'any number',
  homebrew: 'sits above everything',
};

/** The setting rules step's words (#1133 R4-4, R4-5, Francis 2026-12-19): the fact on the face, the how-to behind an ⓘ. */
export const SETUP_WORDS = {
  emptyLibrary: 'Nothing in your library yet.',
  importHow: 'Import a file to add some, or go on and add setting rules later.',
  createNow: 'Create campaign now keeps the defaults for the steps left. When a rule has no default in its book, it opens Optional rules for you to pick it.',
} as const;

const PACKS_HELP =
  'Most campaigns play with one setting rules pack. Add an adventure to run it, and homebrew to change the rules your way. ' +
  'Where two packs have the same entry, the one on top wins; you can change the order later in Rules.';

/** A library pack's `meta.id`, the id other packs' `meta.requires` name. */
export const metaIdOf = (pack: LibraryPack): string | null => writtenMetaId(pack.extraMeta);

/** A library pack's short name (meta.shortName), or its name. */
export const shortNameOf = (pack: LibraryPack): string => {
  const short = pack.extraMeta.shortName;
  return typeof short === 'string' && short.trim() ? short.trim() : pack.name;
};

const dateOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function SetupPacksStep({
  library,
  picked,
  hint,
  onPick,
  loadEntries,
  onImport,
  leftBehind = {},
  onImportZip,
  notIn = {},
  onSeeNotIn,
  onBack,
  onNext,
  onCreateNow,
  busy,
  counter,
}: {
  library: LibraryPack[] | null | 'error';
  picked: string[];
  hint: string;
  onPick: (pack: LibraryPack) => void;
  /** The pack's entries for Browse (cached by the caller); null when they couldn't be loaded. */
  loadEntries: (pack: LibraryPack) => Promise<PackEntry[] | null>;
  onImport: (event: ChangeEvent<HTMLInputElement>) => void;
  /**
   * Packs imported here from a file that was not a .zip, by id, with how many of their maps' pictures did not come
   * (fxl-9; page 67, frame 67-9): the warning row under the pack's row, with "Import the .zip…" a small secondary.
   * `zip`: it was a .zip, and the count is of the pages of its printed sheet that it lacks (page 101, frame 101-11).
   */
  leftBehind?: Record<string, { count: number; zip: boolean }>;
  onImportZip?: (packId: string, event: ChangeEvent<HTMLInputElement>) => void;
  /** Packs imported here whose .zip did not bring every picture, by id, with how many (#2015; page 103, 103-2). */
  notIn?: Record<string, number>;
  onSeeNotIn?: (packId: string) => void;
  onBack: () => void;
  onNext: () => void;
  onCreateNow: () => void;
  busy: boolean;
  counter: { at: number; of: number };
}) {
  const importId = useId();
  const [about, setAbout] = useState<'import' | 'now' | null>(null);
  const [shown, setShown] = useState<PackKind | 'all'>('all');
  const [browsing, setBrowsing] = useState<{ pack: LibraryPack; entries: PackEntry[] | null | 'loading' } | null>(null);
  const packs = Array.isArray(library) ? library : [];
  const present = KIND_GROUPS.map((group) => ({ ...group, count: packs.filter((p) => p.kind === group.kind).length })).filter((group) => group.count > 0);
  const showing = shown !== 'all' && present.some((group) => group.kind === shown) ? shown : 'all';
  const groups = groupByKind(sortPacks(packs.filter((p) => showing === 'all' || p.kind === showing), 'name'));
  const names = new Map(packs.flatMap((p) => (metaIdOf(p) ? [[metaIdOf(p)!, p.name] as const] : [])));
  const pickedIds = new Set(packs.filter((p) => picked.includes(p.id)).flatMap((p) => (metaIdOf(p) ? [metaIdOf(p)!] : [])));

  async function browse(pack: LibraryPack) {
    setBrowsing({ pack, entries: 'loading' });
    const entries = await loadEntries(pack);
    setBrowsing((now) => (now?.pack.id === pack.id ? { pack, entries } : now));
  }

  const browsed = browsing && (
    <Dialog full label={browsing.pack.name} meta={[browsing.pack.version && `Version ${browsing.pack.version}`, holdsLine(browsing.pack.counts, browsing.pack.words)].filter(Boolean).join(', ')} onClose={() => setBrowsing(null)}>
      {browsing.pack.description && <p>{browsing.pack.description}</p>}
      {browsing.entries === 'loading' && <p role="status">Opening…</p>}
      {browsing.entries === null && (
        <p className="form-error" role="alert">
          Couldn't open {browsing.pack.name}. Check your connection and try again.
        </p>
      )}
      {Array.isArray(browsing.entries) && <RulesBrowser entries={browsing.entries} pack={browsing.pack} gm headingLevel={3} statBlockLayout={readStatBlockLayout(browsing.pack.extraMeta)} />}
      <div className="entry-panel__foot">
        <button
          type="button"
          className={picked.includes(browsing.pack.id) ? 'button-secondary' : 'button-primary'}
          onClick={() => {
            onPick(browsing.pack);
            setBrowsing(null);
          }}
        >
          {picked.includes(browsing.pack.id) ? `Unpick ${browsing.pack.name}` : `Pick ${browsing.pack.name}`}
        </button>
      </div>
    </Dialog>
  );

  return (
    <CreationStep
      title="Setting rules"
      counter={counter}
      why="Pick what this campaign plays with. You can add more later."
      help={PACKS_HELP}
      onBack={onBack}
      footExtra={
        <div className="new-campaign__foot-import">
          <span className="new-campaign__import">
            <label htmlFor={importId} className="button-secondary new-campaign__file-button">
              Import a file
            </label>
            <input
              id={importId}
              className="new-campaign__file"
              type="file"
              // No "accept" list: on an iPhone, files from Google Drive can show greyed out with one (M4b gate); the import reads and checks the file.
              onChange={onImport}
            />
          </span>
          {/* #1133 R4-4 (Francis, 2026-12-19): the empty library's how-to went behind an ⓘ beside Import a file. */}
          {Array.isArray(library) && library.length === 0 && <InfoButton label="Import a file" onOpen={() => setAbout('import')} />}
        </div>
      }
      hint={hint}
      onNext={onNext}
      busy={busy}
    >
      {library === null && <p role="status">Opening your library…</p>}
      {library === 'error' && <ErrorLine>Couldn't load your library. You can still go on, and add setting rules later.</ErrorLine>}
      {Array.isArray(library) && library.length === 0 && <p className="auth__meta">{SETUP_WORDS.emptyLibrary}</p>}
      {packs.length > 0 && <KindPill kinds={present} total={packs.length} selected={showing} onSelect={setShown} />}
      {groups.map((group) => (
        <KindGroup key={group.kind} title={group.title} count={group.items.length} note={KIND_NOTES[group.kind]}>
          {group.items.map((pack) => {
            const on = picked.includes(pack.id);
            const left = leftBehind[pack.id];
            return (
              <PackRow
                key={pack.id}
                name={pack.name}
                description={pack.description}
                needs={needsPicked(pack.requires, pickedIds, names)}
                holds={holdsLine(pack.counts, pack.words)}
                usedBy={usedByLine(pack.usedBy)}
                version={pack.version}
                updated={dateOf(pack.importedAt)}
                lead={<PickTick name={pack.name} picked={on} onPick={() => onPick(pack)} />}
                onOpen={() => void browse(pack)}
              >
                {left && <LeftBehind pack={pack} {...left} onImportZip={(event) => onImportZip?.(pack.id, event)} />}
                {(notIn[pack.id] ?? 0) > 0 && <NotIn pack={pack} count={notIn[pack.id]!} onSee={() => onSeeNotIn?.(pack.id)} />}
              </PackRow>
            );
          })}
        </KindGroup>
      ))}
      {/* #1133 R4-5 (Francis, 2026-12-19): what Create campaign now does went behind an ⓘ beside it. */}
      <div className="new-campaign__now">
        <button type="button" className="button-quiet" onClick={onCreateNow}>
          Create campaign now
        </button>
        <InfoButton label="Create campaign now" onOpen={() => setAbout('now')} />
      </div>
      {about && (
        <Dialog label={about === 'import' ? 'Import a file' : 'Create campaign now'} onClose={() => setAbout(null)}>
          <p className="reading">{about === 'import' ? SETUP_WORDS.importHow : SETUP_WORDS.createNow}</p>
        </Dialog>
      )}
      {browsed}
    </CreationStep>
  );
}

/**
 * Under a pack imported here from a file that was not a .zip (fxl-9; page 67, frame 67-9, the row and its button): the
 * Pictures left behind row, and "Import the .zip…" as a small secondary that picks the pack's .zip. Nothing is blocked:
 * the step's own buttons stay as they are.
 */
function LeftBehind({ pack, count, zip, onImportZip }: { pack: LibraryPack; count: number; zip: boolean; onImportZip: (event: ChangeEvent<HTMLInputElement>) => void }) {
  const id = useId();
  return (
    <div className="new-campaign__left-behind">
      <div role="status">
        <RowList>
          <PicturesLeftBehindRow count={count} zip={zip} />
        </RowList>
      </div>
      <span className="new-campaign__import">
        <label htmlFor={id} className="button-secondary button-secondary--small new-campaign__file-button">
          Import the .zip
        </label>
        <input
          id={id}
          className="new-campaign__file"
          type="file"
          // No "accept" list: on an iPhone, files from Google Drive can show greyed out with one (M4b gate); the read checks the file.
          aria-label={`Choose ${pack.name}'s .zip`}
          onChange={onImportZip}
        />
      </span>
    </div>
  );
}

/**
 * Under a pack whose .zip did not bring every picture (#2015; page 103, frame 103-2, approved 2026-12-23): the row with
 * how many did not go in, and "See them" as a small secondary that opens the Rules library's own sheet. Nothing is
 * blocked, as with the pictures left behind.
 */
function NotIn({ pack, count, onSee }: { pack: LibraryPack; count: number; onSee: () => void }) {
  return (
    <div className="new-campaign__left-behind">
      <div role="status">
        <RowList>
          <PicturesNotInRow count={count} />
        </RowList>
      </div>
      <span className="new-campaign__import">
        <button type="button" className="button-secondary button-secondary--small" aria-label={`${count === 1 ? 'See it' : 'See them'}: ${pack.name}, ${notInWords(count)}`} onClick={onSee}>
          {count === 1 ? 'See it' : 'See them'}
        </button>
      </span>
    </div>
  );
}
