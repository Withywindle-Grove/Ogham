// The patron's whole entry (loop 9a, RC-8 #986; spec magic-tab-read-and-cast, Solution "The patron's entry"; mt-36,
// mt-37; page 84, frame 84-N4, approved 2026-12-10). The Serves tile opens it: the built `patronEntry` (pt-3, pt-4),
// word for word, in the book format (inside `BookType`: the title as the small-capitals line, the source as the last
// line), as the creation step's ⓘ draws it. Only to read: no Pick; its ✕ is plain.
import { patronEntry, type Patron } from '../modules/characters/patrons.ts';
import { patronWordsOf } from '../modules/library/magicTabFields.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { BookType, EntryPanel } from '../ui/creation.tsx';

export function PatronEntrySheet({ patron, setting, onClose }: { patron: Patron; setting: CampaignSetting; onClose: () => void }) {
  const names = {
    spell: (id: string) => entryByRef(setting.all, 'spell', id)?.name,
    klass: (id: string) => entryByRef(setting.all, 'class', id)?.name,
    words: patronWordsOf(setting, patron),
  };
  // The source line names the patron's pack when the entry gives no source of its own.
  const entry = patronEntry(patron, names, setting.packs.find((pk) => pk.packId === patron.packId)?.name ?? '');
  return (
    <BookType>
      <EntryPanel
        name={entry.name}
        meta={entry.meta || undefined}
        tagline={entry.tagline || undefined}
        source={entry.source}
        lead={entry.lead || undefined}
        description={entry.description}
        headings={entry.headings}
        onClose={onClose}
        asSheet
      />
    </BookType>
  );
}
