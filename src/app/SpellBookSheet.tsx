// The mage's own spell books (specs/magic-tab.md, MGT9, #998; page 104, frames 104-D1 to D4 and Q9, the tablet approved
// by Francis 2026-12-24): a box for each book, its spells by level. From the Magic tab's Grimoire tile. The GM marks a
// book lost, destroyed or found at its foot (#1000; 104-D5, approved 2026-12-23).
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { magicOf, type MagicRow } from '../modules/characters/magic.ts';
import { magicChapter } from '../modules/characters/magicChapter.ts';
import { castingKindOf } from '../modules/characters/magicTabView.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import { markSpellBook, type SpellBookState } from '../modules/characters/spellBook.ts';
import { bookPages, type BookPage } from '../modules/characters/spellBookView.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { scrollCopyOf } from '../modules/library/magicTabFields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { StackedButton } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { CopyList, CopyRoll, type CopyPick } from './CopySpell.tsx';
import { useDowntimeNotYet } from './downtimeNotYet.tsx';
import type { characterFigures } from './fromSetting.ts';
import { MagicRulesSheet } from './MagicRulesSheet.tsx';
import { registry } from './services.ts';
import { spellBookSource, type SpellBookSource } from './spellBookSource.ts';
import { spellFacts } from './spellFacts.ts';
import { SpellSheet } from './SpellSheet.tsx';
import { useCreationSplit } from './useWide.ts';
import './SpellBookSheet.css';

type Figures = ReturnType<typeof characterFigures>;
type Facts = ReturnType<typeof spellFacts>;

/** A heading about spell books in the setting's magic chapter: where the book icon opens it. */
const ABOUT_BOOKS = /\bspell ?books?\b/i;

/**
 * The spell books (104-D1): no title; the rule's book icon and the ✕ stand in the first row, over the last column's
 * first box. One book is one column; two or more fill two columns, left, right, left, right; a phone has one. Copy
 * a spell stands under the shorter column (mgt-65), where the class's rules let it copy (MGT10): its list, then its roll,
 * take the books' place, and each ✕ goes one step back. A row opens the spell, to read (MGT5: from a book there is no Cast).
 * The GM alone has Lost, Destroyed and Found at a book's foot (mgt-12); they act at once, with no toast: the box shows it,
 * and Undo is the Log's.
 */
export function SpellBookSheet({
  db,
  user,
  character,
  setting,
  figures,
  play,
  lines,
  onChanged,
  onCopied,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  /** The campaign's lines from the store (null until its first read); undefined off the store, where Copy reads its own. */
  lines: readonly InventoryLine[] | null | undefined;
  onChanged: () => void;
  /** After Copied or Failed, or a book marked: the books, the failures and the pack are read again. */
  onCopied: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<MagicRow['choice'] | null>(null);
  const [rules, setRules] = useState(false);
  const [copying, setCopying] = useState<'no' | 'list' | CopyPick>('no');
  const wide = useCreationSplit();
  const downtime = useDowntimeNotYet();
  const blocked = useBlockedSheet();
  const toast = useToast();
  // The book whose mark is on its way: a second tap meanwhile does nothing.
  const [marking, setMarking] = useState<string | null>(null);
  const facts = spellFacts(setting, figures, character);
  const source = spellBookSource(character, setting, figures);
  const pages = pagesOf(character, setting, play, source);
  const chapter = magicChapter(setting.packs, setting.all);
  const two = wide && pages.length > 1;
  const columns = two ? [pages.filter((_, n) => n % 2 === 0), pages.filter((_, n) => n % 2 === 1)] : [pages];
  const [columnsRef, shorter] = useShorterColumn(two, pages);
  // The class's rules say how a spell is copied (07, `scrollCopy`); with none, nobody copies and there is no tile.
  const copies = source.casting.type === 'book' && !!source.casting.scrollCopy;
  function copy() {
    if (scrollCopyOf(source.casting).when === 'downtime') downtime.ask(tappedButton());
    else setCopying('list');
  }
  async function mark(bookId: string, state: SpellBookState) {
    if (marking) return;
    const button = tappedButton();
    setMarking(bookId);
    const result = await runCommand(registry, db, user, markSpellBook, { character, bookId, state });
    setMarking(null);
    if (!result.ok) return sayFailed(blocked.explain, toast, result.message, button);
    // The tapped button leaves with the change: the focus goes to its book's name, not out of the pop-up.
    if (button && button === document.activeElement) button.closest('.spell-book')?.querySelector<HTMLElement>('.spell-book__fold')?.focus();
    onCopied();
  }
  // Only on books that were read as stored: the old list alone has no book to mark.
  const onMark = isGm(user, character.campaignId) && character.spellBooks ? (bookId: string, state: SpellBookState) => void mark(bookId, state) : null;
  const copyTile = copies && (
    <button type="button" className="copy-tile" aria-haspopup="dialog" onClick={copy}>
      <Icon name="quill-ink" size={40} />
      Copy a spell
    </button>
  );
  const rulesButton =
    chapter.length > 0 ? (
      <button type="button" className="spell-books__rules" aria-label="Spell book rules" aria-haspopup="dialog" onClick={() => setRules(true)}>
        <Icon name="open-book" size={24} />
      </button>
    ) : undefined;
  return (
    <>
      {copying === 'list' && (
        <CopyList {...{ db, character, setting, figures, facts, rulesButton }} stored={lines} onOpen={setOpen} onPick={setCopying} onClose={() => setCopying('no')} />
      )}
      {typeof copying === 'object' && (
        <CopyRoll
          {...{ db, user, character, setting, figures }}
          pick={copying}
          onDone={(copied) => {
            // Copied shows the spell in its book (104-D8); Failed, the list with what the failure did (104-D9).
            setCopying(copied ? 'no' : 'list');
            onCopied();
          }}
          onClose={() => setCopying('list')}
        />
      )}
      {copying === 'no' && (
        <SheetScope.Provider value>
          <BookTypeScope.Provider value>
            <Dialog
              label={pages.length > 1 ? 'Spell books' : 'Spell book'}
              firstRow={
                <div ref={columnsRef} className={two ? 'spell-books spell-books--two' : 'spell-books'}>
                  {columns.map((column, n) => (
                    <div key={n} className="spell-books__column">
                      {column.map((page) => (
                        <SpellBook key={page.id} page={page} facts={facts} onOpen={setOpen} onReplace={() => downtime.ask(tappedButton())} onMark={onMark} busy={marking === page.id} />
                      ))}
                      {pages.length === 0 && (
                        <div className="spell-book spell-book--none">
                          <p>No spells in your book yet.</p>
                        </div>
                      )}
                      {n === (two ? shorter : 0) && copyTile}
                    </div>
                  ))}
                </div>
              }
              onClose={onClose}
              headAction={rulesButton}
            />
          </BookTypeScope.Provider>
        </SheetScope.Provider>
      )}
      {open && <SpellSheet db={db} user={user} character={character} play={play} facts={facts} choice={open} spell={open.id} onClose={() => setOpen(null)} onChanged={onChanged} />}
      {rules && (
        <MagicRulesSheet
          chapter={chapter}
          castingType={castingKindOf(figures.klass)}
          at={chapter.flatMap((pack) => pack.sections).find((s) => s.title !== null && ABOUT_BOOKS.test(s.title))?.id ?? null}
          tableOf={tablesOf(setting.all, null)}
          onClose={() => setRules(false)}
        />
      )}
      {downtime.sheet}
      {blocked.sheet}
    </>
  );
}

/** Which of the two columns of books is shorter, as drawn: 0 or 1, the right one (1) when they are equal (mgt-65). */
function useShorterColumn(two: boolean, pages: readonly BookPage[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [shorter, setShorter] = useState(1);
  // Read again when the books change, never at a fold: the tile does not jump under the finger.
  const drawn = JSON.stringify(pages.map((p) => [p.id, p.state, p.levels.map((l) => l.rows.length)]));
  useLayoutEffect(() => {
    if (!two || !ref.current) return;
    const [left = 0, right = 0] = [...ref.current.children].map((column) => [...column.querySelectorAll('.spell-book')].reduce((sum, book) => sum + book.getBoundingClientRect().height, 0));
    setShorter(left < right ? 0 : 1);
  }, [two, drawn]);
  return [ref, shorter] as const;
}

/** The character's books as the pop-up shows them: the spells of its class's list, as the full sheet's Spell book tab reads them. */
function pagesOf(character: MyCharacter, setting: CampaignSetting, play: CharacterPlay, { klass, asCast, slots, spells, lists, books, capAt }: SpellBookSource): BookPage[] {
  const caster = { klass: asCast, race: raceAsPlayed(entryByRef(setting.all, 'race', character.raceRef) ?? null, klass), level: character.level, prepared: play.prepared, slots, spells, lists };
  return bookPages(books, (book) => magicOf({ ...caster, book: book.spells })?.tabs.find((t) => t.id === 'book')?.rows ?? [], capAt, slots);
}

/**
 * One book (104-D1): its name folds it; lost or destroyed, the red box and Replace come first (104-D4). At its foot the
 * GM's marks (104-D5): Lost and Destroyed; Found on a lost one; none on a destroyed one, which only the Log's Undo gives back.
 */
function SpellBook({
  page,
  facts,
  onOpen,
  onReplace,
  onMark,
  busy,
}: {
  page: BookPage;
  facts: Facts;
  onOpen: (choice: MagicRow['choice']) => void;
  onReplace: () => void;
  /** Null for a player: only the GM marks a book. */
  onMark: ((bookId: string, state: SpellBookState) => void) | null;
  /** This book's mark is on its way. */
  busy: boolean;
}) {
  const [folded, setFolded] = useState(false);
  const bodyId = useId();
  const state = page.state && `Spell book ${page.state}`;
  return (
    <section className={state ? 'spell-book spell-book--gone' : 'spell-book'} aria-label={page.name}>
      <h2 className="spell-book__head">
        <button type="button" className="spell-book__fold" aria-expanded={!folded} aria-controls={folded ? undefined : bodyId} onClick={() => setFolded(!folded)}>
          <Icon name="chevron" size={20} />
          <span className="spell-book__name">{page.name}</span>
          {state && <span className="visually-hidden">, {state.toLowerCase()}</span>}
        </button>
      </h2>
      {!folded && (
        <div id={bodyId}>
          {state && (
            <div className="spell-book__state">
              <p className="spell-book__gone">{state}</p>
              <StackedButton icon="search" label="Replace" aria-label={`Replace ${page.name}`} onClick={onReplace} />
            </div>
          )}
          {page.levels.length === 0 && <p className="spell-book__empty">No spells in this book yet.</p>}
          {page.levels.map(({ level, rows, cap }) => (
            <div key={level}>
              <h3 className="spell-book__level">
                <span>{facts.levelTitle(level)}</span>
                {cap !== null && (
                  <>
                    <span className="spell-book__count" aria-hidden="true">
                      {rows.length}/{cap}
                    </span>
                    <span className="visually-hidden">
                      , {rows.length} of {cap}
                    </span>
                  </>
                )}
              </h3>
              {rows.length > 0 && (
                <ul className="spell-book__spells">
                  {rows.map((row) => {
                    const line = facts.lineOf(row.choice);
                    return (
                      <li key={row.key}>
                        <button type="button" className="spell-book__spell" aria-haspopup="dialog" onClick={() => onOpen(row.choice)}>
                          <Icon name="crystal-shine" size={24} />
                          <span className="spell-book__words">
                            <span className="spell-book__spell-name">{row.name}</span>
                            {line && <span className="visually-hidden">, </span>}
                            {line && <span className="spell-book__line">{line}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
          {onMark && page.state !== 'destroyed' && (
            <div className="spell-book__marks">
              {page.state === 'lost' ? (
                <StackedButton icon="confirmed" label="Found" aria-label={`Found, ${page.name}`} busy={busy} onClick={() => onMark(page.id, null)} />
              ) : (
                <>
                  <StackedButton icon="exit-door" label="Lost" aria-label={`Lost, ${page.name}`} busy={busy} onClick={() => onMark(page.id, 'lost')} />
                  <StackedButton icon="campfire" label="Destroyed" aria-label={`Destroyed, ${page.name}`} busy={busy} onClick={() => onMark(page.id, 'destroyed')} />
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
