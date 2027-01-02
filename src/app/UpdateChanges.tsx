// The Update's part of the preview (frame 56-5 of december/56, approved 2026-11-30, #318; frames 58-4 to 58-6 of
// december/58, approved 2026-12-02, #384): the characters it changes, What changed by kind, the places in the GM's
// campaigns with Compare, and why it changed. Its own file, beside `PackPreview` (cs-10).
import { useId, useMemo, useState } from 'react';
import type { KeptPlaceLine, NamedPlace, UpdatePlaces } from '../modules/expedition/updatePlaces.ts';
import { changesByKind, nameOrder, type KindChanges } from '../modules/library/changesByKind.ts';
import type { ChangelogEntry } from '../modules/library/keptParts.ts';
import {
  changelogDateWords,
  EMPTIED_TITLE,
  EMPTIED_WHY,
  emptiedCountWords,
  findKindWords,
  keptCountWords,
  keptLineWords,
  kindCountWords,
  kindTitleWords,
  moreNotesWords,
  noKindMatchWords,
  otherGmWords,
  refreshedCountWords,
  refreshedWhereWords,
  renamedLineWords,
} from '../modules/library/updateGroupWords.ts';
import { changedCountWords } from '../modules/library/updateNames.ts';
import { FoldedGroup } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import type { Preview } from './PackPreview.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { searchDone } from '../ui/searchDone.ts';

/** A kind of more than this many changes has a find field over its list (58-4, critique 3). */
const FIND_OVER = 50;
/** The changelog's lines shown before the fold (p58-12). */
const NOTES_SHOWN = 3;

/** A kind's list in its pop-up (58-4): its renames (with who uses each), then removed, new and reworded, A to Z. */
function KindList({ group, users }: { group: KindChanges; users: ReadonlyMap<string, readonly string[]> }) {
  const [find, setFind] = useState('');
  const findId = useId();
  const wanted = (name: string) => name.toLocaleLowerCase().includes(find.trim().toLocaleLowerCase());
  const { counts } = group;
  const total = counts.renamed + counts.removed + counts.new + counts.reworded;
  // Sorted once per kind (numbers as numbers, nameOrder); a letter typed in the find field only filters.
  const { lists, renamed } = useMemo(() => {
    const az = (names: string[]) => names.sort(nameOrder);
    return {
      renamed: [...group.renamed].sort((a, b) => nameOrder(a.to.name, b.to.name)),
      lists: [
        { label: 'Renamed', names: [] as string[], count: group.counts.renamed },
        { label: 'Removed', names: az(group.removed.map((e) => e.name)), count: group.counts.removed },
        { label: 'New', names: az(group.new.map((e) => e.name)), count: group.counts.new },
        { label: 'Reworded', names: az(group.reworded.map((e) => e.name)), count: group.counts.reworded },
      ].filter((list) => list.count > 0),
    };
  }, [group]);
  // One list alone needs no head of its own: the pop-up's title says it.
  const heads = lists.length > 1;
  // A list the find leaves empty is not drawn, its head included (sdq-3).
  const shown = lists
    .map((list) => ({
      list,
      rows:
        list.label === 'Renamed'
          ? renamed
              .filter((r) => wanted(r.to.name) || wanted(r.from.name))
              .map((r) => {
                const line = renamedLineWords(r.from.name, r.to.name, users.get(`${r.to.kind}/${r.to.packEntryId}`) ?? []);
                return (
                  <li key={`${r.to.kind}/${r.to.packEntryId}`}>
                    <strong>{r.to.name}</strong>
                    {line && <span className="library__kind-was">{line}</span>}
                  </li>
                );
              })
          : list.names.filter(wanted).map((name, i) => <li key={`${i}-${name}`}>{name}</li>),
    }))
    .filter(({ rows }) => rows.length > 0);
  return (
    <>
      {/* Critique 3: a kind of more than 50 has a find field at its head. */}
      {total > FIND_OVER && (
        <div className="field library__kind-find">
          <label className="visually-hidden" htmlFor={findId}>
            {findKindWords(group.words)}
          </label>
          <input id={findId} className="field__input" type="search" {...searchDone} autoComplete="off" placeholder={findKindWords(group.words)} value={find} onChange={(e) => setFind(e.target.value)} />
        </div>
      )}
      {/* sdq-3 (frames 74-B1, 74-B2): one quiet line, no list headings. The status is there, empty, while the find
          field is, so a screen reader hears the line when it fills. */}
      {total > FIND_OVER && (
        <p className="auth__meta library__kind-none" role="status">
          {shown.length === 0 ? noKindMatchWords(group.words, find) : ''}
        </p>
      )}
      {shown.map(({ list, rows }) => (
        <section key={list.label} aria-label={heads ? list.label : undefined}>
          {heads && <SectionHeading level={3}>{list.label}</SectionHeading>}
          {/* Keyed by its rows, so a find that changes them swaps the list whole. Taken out one by one, Safari counts
              the bullets left again after each: 16 s for 9,999 (#476). */}
          <ul key={rows.map((row) => row.key).join('\n')} className="library__count-list library__kind-list">
            {rows}
          </ul>
        </section>
      ))}
    </>
  );
}

/** The changelog's lines (58-5, H5: each date a muted line above its note). */
function NotesList({ notes }: { notes: readonly ChangelogEntry[] }) {
  return (
    <dl className="library__why">
      {notes.map((note, i) => (
        <div key={`${i}-${note.version}`}>
          <dt>{changelogDateWords(note)}</dt>
          <dd>{note.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Compare (58-6; D-2 A: it only shows): the GM's words beside the book's new words, the book's changed words underlined. */
function ComparePlace({ place }: { place: KeptPlaceLine }) {
  const underlined = <InfoWords title="The book’s new words" words="The book’s changed words are underlined." />;
  return (
    <>
      <p className="auth__meta">{place.campaignName}</p>
      {/* #1133 C, R4-14 (Francis, 2026-12-19: "take your advice"): the underline's meaning, behind the ⓘ beside the
          book's head (the top one on a wide screen, the first part's on a narrow one). */}
      <div className="library__compare">
        <p className="library__compare-head library__compare-head--top">Your words</p>
        <p className="library__compare-head library__compare-head--top">
          The book’s new words
          {underlined}
        </p>
        {place.compare().map((part, i) => (
          <section key={part.label} className="library__compare-part" aria-label={part.label}>
            <div className="library__compare-label">
              <SectionHeading level={3}>{part.label}</SectionHeading>
            </div>
            <div>
              <p className="library__compare-head library__compare-head--each">Your words</p>
              <p className="library__compare-text">{part.mine}</p>
            </div>
            <div>
              <p className="library__compare-head library__compare-head--each">
                The book’s new words
                {i === 0 && underlined}
              </p>
              <p className="library__compare-text">
                {part.book.map((run, i) =>
                  run.changed ? (
                    // Critique 4: underlined, and a screen reader hears where a change starts and ends.
                    <span key={i}>
                      <span className="visually-hidden">changed: </span>
                      <u>{run.text}</u>
                      <span className="visually-hidden">, end of change</span>
                    </span>
                  ) : (
                    <span key={i}>{run.text}</span>
                  ),
                )}
              </p>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

/** Places by name, each over its campaign: the pop-up of a counted row (58-5; 134-6). */
function PlaceNames({ places }: { places: readonly NamedPlace[] }) {
  return (
    <ul className="library__count-list library__kind-list">
      {places.map((place) => (
        <li key={place.placeId}>
          <strong>{place.name}</strong>
          <span className="library__kind-was">{place.campaignName}</span>
        </li>
      ))}
    </ul>
  );
}

/** The places in the campaigns (58-5): how many take the book's new words, in how many old notes are emptied (#2472; 134-5), each kept place with Compare, other GMs'. */
function UpdatePlacesPart({ places }: { places: UpdatePlaces }) {
  const [open, setOpen] = useState<'refreshed' | 'emptied' | KeptPlaceLine | null>(null);
  // Drawn only when the reader's own campaigns have places to refresh or keep; another GM's alone draws nothing
  // (sitting C of #476, ruled A; p58 Empty row).
  if (places.refreshed.length === 0 && places.emptied.length === 0 && places.kept.length === 0) return null;
  return (
    <section className="library__update-part" aria-label="Places in your campaigns">
      <SectionHeading level={3}>Places in your campaigns</SectionHeading>
      {(places.refreshed.length > 0 || places.emptied.length > 0) && (
        <RowList dotted>
          {places.refreshed.length > 0 && <ListRow title={refreshedCountWords(places.refreshed.length)} sub={refreshedWhereWords(places.refreshedIn)} onOpen={() => setOpen('refreshed')} />}
          {places.emptied.length > 0 && <ListRow title={emptiedCountWords(places.emptied.length)} sub={refreshedWhereWords(places.emptiedIn)} onOpen={() => setOpen('emptied')} />}
        </RowList>
      )}
      {places.kept.length > 0 && (
        <>
          <p className="library__sub-head">{keptCountWords(places.kept.length)}</p>
          <RowList dotted>
            {places.kept.map((place) => (
              <ListRow key={place.placeId} title={place.name} sub={keptLineWords(place.campaignName, place.shownKept, place.notesEmptied)} value="Compare" openLabel={`Compare ${place.name}, ${place.campaignName}`} onOpen={() => setOpen(place)} />
            ))}
          </RowList>
        </>
      )}
      {places.others.map((other) => (
        <p key={other.campaignId} className="auth__meta">
          {otherGmWords(other.campaignName, other.gmName)}
        </p>
      ))}
      {open === 'refreshed' && (
        <Dialog label={refreshedCountWords(places.refreshed.length)} onClose={() => setOpen(null)}>
          <PlaceNames places={places.refreshed} />
        </Dialog>
      )}
      {open === 'emptied' && (
        <Dialog label={EMPTIED_TITLE} titleInfo={<InfoWords title={EMPTIED_TITLE} words={EMPTIED_WHY} />} onClose={() => setOpen(null)}>
          <PlaceNames places={places.emptied} />
        </Dialog>
      )}
      {open && open !== 'refreshed' && open !== 'emptied' && (
        <Dialog wide label={open.name} onClose={() => setOpen(null)}>
          <ComparePlace place={open} />
        </Dialog>
      )}
    </section>
  );
}

/** Why it changed (58-5, A-F7): the file's own notes between the library's version and the file's, three then a fold. */
function WhyItChanged({ notes }: { notes: readonly ChangelogEntry[] }) {
  if (notes.length === 0) return null;
  const rest = notes.slice(NOTES_SHOWN);
  const more = moreNotesWords(rest);
  return (
    <section className="library__update-part" aria-label="Why it changed">
      <SectionHeading level={3}>Why it changed</SectionHeading>
      <NotesList notes={notes.slice(0, NOTES_SHOWN)} />
      {rest.length > 0 && (
        <FoldedGroup label={more.label} {...(more.note ? { note: more.note } : {})}>
          <NotesList notes={rest} />
        </FoldedGroup>
      )}
    </section>
  );
}

/**
 * The Update's part of the preview (frame 56-5 of december/56, approved 2026-11-30, #318; frames 58-4 and 58-5 of
 * december/58, approved 2026-12-02, #384): the characters it changes, each by name and campaign with a sentence per
 * change; then What changed, one row a kind (`changesByKind`) with its counts, a kind with nothing changed left out,
 * each row opening its list; then the places in the GM's campaigns and why it changed, each under its own head.
 */
export function UpdateChanges({ preview }: { preview: Extract<Preview, { mode: 'update' }> }) {
  const { changes, diff } = preview;
  const groups = changesByKind(diff);
  const [open, setOpen] = useState<KindChanges | null>(null);
  return (
    <>
      {changes.length > 0 && (
        <div className="library__changed">
          <SectionHeading level={3}>{changedCountWords(changes.length)}</SectionHeading>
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
      {groups.length > 0 && (
        <section className="library__update-part" aria-label="What changed">
          <SectionHeading level={3}>What changed</SectionHeading>
          <RowList dotted>
            {groups.map((group) => (
              <ListRow key={group.kind} title={kindTitleWords(group.words)} sub={kindCountWords(group.counts)} onOpen={() => setOpen(group)} />
            ))}
          </RowList>
        </section>
      )}
      {preview.places && <UpdatePlacesPart places={preview.places} />}
      {preview.changelog && <WhyItChanged notes={preview.changelog} />}
      {open && (
        <Dialog label={`${kindTitleWords(open.words)}, ${kindCountWords(open.counts)}`} onClose={() => setOpen(null)}>
          <KindList group={open} users={preview.renamedUsers ?? new Map()} />
        </Dialog>
      )}
    </>
  );
}
