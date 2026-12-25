// The patron's page (specs/magic-tab.md, MGT12, #2136; page 104, frames 104-F1, F2, F5, F6, F8 and Q21, approved
// 2026-12-23): an open book with what the pack prints of the patron, word for word (`patronPage`), and its standing in
// the first row. A tap on the standing opens why (`PatronStandingSheet`), for the GM with its tools. A link in the
// words opens its entry; the rule on disfavour opens the standing. A patron with no words is a small card.
import { useState } from 'react';
import { isGm, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { ChapterPack } from '../modules/characters/magicChapter.ts';
import { disfavourRule, patronPage, type PagePart } from '../modules/characters/patronPage.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import type { PatronStanding } from '../modules/characters/patronStanding.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { patronWordsOf } from '../modules/library/magicTabFields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { BookBlocks, type BookLinks } from '../ui/BookBlocks.tsx';
import { BookType } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { BookBand, OpenPages } from '../ui/OpenBook.tsx';
import { PatronStandingChip } from '../ui/PatronStandingChip.tsx';
import { settingSourceLine } from '../ui/SpreadReader.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import type { characterFigures } from './fromSetting.ts';
import { useLinkDetails } from './LinkedNote.tsx';
import { PatronStandingSheet } from './PatronSheet.tsx';
import { usePatronStanding } from './patronStandingRead.ts';
import { spellFacts } from './spellFacts.ts';
import { SpellSheet } from './SpellSheet.tsx';
import { useCreationSplit } from './useWide.ts';

export function PatronEntrySheet({
  db,
  user,
  character,
  setting,
  figures,
  play,
  chapter,
  slots,
  patron,
  standing: known,
  onRead,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Pick<ReturnType<typeof characterFigures>, 'klass'>;
  play: CharacterPlay;
  chapter: readonly ChapterPack[];
  /** The class's spells a day by level, for the GM's Reduced spellcasting. */
  slots: readonly number[];
  patron: Patron;
  /** The standing as the tile has it: undefined while it reads, null when it could not be read (no chip). */
  standing: PatronStanding | null | undefined;
  /** Takes the page's fresher read, and each standing the GM saves, so the tile's icon follows. */
  onRead: (standing: PatronStanding | null) => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const twoPages = useCreationSplit();
  const details = useLinkDetails(db, character.campaignId);
  const [asked, setAsked] = useState(false);
  const [reading, setReading] = useState<BookDetail | null>(null);
  const [spell, setSpell] = useState<{ id: string; level: number } | null>(null);
  usePatronStanding(db, character.id, onRead);
  const standing = known ?? null;

  const words = patronWordsOf(setting, patron);
  const page = patronPage(patron, setting, {
    spell: (id) => entryByRef(setting.all, 'spell', id)?.name,
    klass: (id) => entryByRef(setting.all, 'class', id)?.name,
    words,
  });
  const rule = disfavourRule(setting, chapter, words.disfavourRuleId);
  const gm = isGm(user, character.campaignId);
  const facts = spellFacts(setting, figures, character);

  // A spell's text can hold what only the GM may read until the server sends a player no such link (#2143): until then
  // a spell link opens for the GM alone, and is plain words for a player.
  const spellOf = (link: LinkMark) => (gm && link.kind === 'spell' ? entryByRef(setting.all, 'spell', link.id) : undefined);
  const isRule = (link: LinkMark) => link.kind === 'rule' && link.id === words.disfavourRuleId && standing !== null;
  const linksFrom = (home: string): BookLinks => ({
    canOpen: (link) => isRule(link) || !!spellOf(link) || (link.kind !== 'spell' && !!details?.(link, home)),
    onOpen: (link) => {
      const entry = spellOf(link);
      if (isRule(link)) setAsked(true);
      else if (entry) setSpell({ id: entry.packEntryId, level: patron.swaps.find((s) => s.with === entry.packEntryId || s.replaces === entry.packEntryId)?.level ?? 1 });
      else setReading(details?.(link, home) ?? null);
    },
  });

  const tableOf = tablesOf(setting.all, patron.packId);
  const links = linksFrom(patron.packId);
  // The source stands under the leaf's last words, on their page.
  const part = ({ heading, blocks }: PagePart, source: string) => (
    <>
      {heading !== null && <BookBand>{heading}</BookBand>}
      <BookBlocks text={{ blocks }} tableOf={tableOf} links={links} />
      {source && <p className="book-source">{settingSourceLine(source)}</p>}
    </>
  );
  const byname = page.byname ? <p className="open-book__byname">{page.byname}</p> : null;
  const leaves = page.leaves.map((leaf, n) => ({
    id: String(n),
    name: leaf.name,
    parts: [...(n === 0 && byname ? [byname] : []), ...leaf.parts.map((one, i) => part(one, i === leaf.parts.length - 1 ? leaf.source : ''))],
  }));
  const chip = standing ? <PatronStandingChip favoured={standing.favoured} words={words} onOpen={() => setAsked(true)} /> : null;

  return (
    <BookType>
      {leaves.length > 0 ? (
        <OpenPages label={patron.name} mark={chip} leaves={leaves} twoPages={twoPages} onClose={onClose} />
      ) : (
        <Dialog label={patron.name} bookHeading headAction={twoPages ? chip : undefined} onClose={onClose}>
          {!twoPages && chip}
          {byname}
        </Dialog>
      )}
      {asked && standing && (
        <PatronStandingSheet
          standing={standing}
          words={words}
          rule={rule}
          tableOf={tablesOf(setting.all, rule?.packId ?? patron.packId)}
          links={linksFrom(rule?.packId ?? patron.packId)}
          gm={gm ? { db, user, character, slots, saved: onRead } : null}
          onClose={() => setAsked(false)}
        />
      )}
      {spell && (
        <SpellSheet {...{ db, user, character, play, onChanged, facts }} choice={facts.choiceOf(spell.id, spell.level)} spell={spell.id} onClose={() => setSpell(null)} />
      )}
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </BookType>
  );
}
