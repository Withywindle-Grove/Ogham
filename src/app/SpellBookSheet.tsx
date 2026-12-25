// The mage's own spell books (specs/magic-tab.md, MGT9, #998; page 104, frames 104-D1 to D4 and Q9, the tablet approved
// by Francis 2026-12-24): a box for each book, its spells by level. From the Magic tab's Spellbook button, until the
// tab's page is rebuilt (#2141).
import { useId, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { magicOf, type MagicRow } from '../modules/characters/magic.ts';
import { magicChapter } from '../modules/characters/magicChapter.ts';
import { castingKindOf } from '../modules/characters/magicTabView.ts';
import { slotsOf, type CharacterPlay } from '../modules/characters/playState.ts';
import { booksOf } from '../modules/characters/spellBook.ts';
import { bookCapAt, spellBookRuleOf } from '../modules/characters/spellBookRule.ts';
import { bookPages, type BookPage } from '../modules/characters/spellBookView.ts';
import { classAsCast } from '../modules/characters/spellListPick.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { StackedButton } from '../ui/parts.tsx';
import { useDowntimeNotYet } from './downtimeNotYet.tsx';
import { scoresOf, type characterFigures } from './fromSetting.ts';
import { MagicRulesSheet } from './MagicRulesSheet.tsx';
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
 * first box. One book is one column; two or more fill two columns, left, right, left, right; a phone has one. The place
 * under the shorter column is Copy's (#999). A row opens the spell, to read (MGT5: from a book there is no Cast).
 */
export function SpellBookSheet({
  db,
  user,
  character,
  setting,
  figures,
  play,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<MagicRow['choice'] | null>(null);
  const [rules, setRules] = useState(false);
  const wide = useCreationSplit();
  const downtime = useDowntimeNotYet();
  const facts = spellFacts(setting, figures, character);
  const pages = pagesOf(character, setting, figures, play);
  const chapter = magicChapter(setting.packs, setting.all);
  const two = wide && pages.length > 1;
  const columns = two ? [pages.filter((_, n) => n % 2 === 0), pages.filter((_, n) => n % 2 === 1)] : [pages];
  return (
    <>
      <SheetScope.Provider value>
        <BookTypeScope.Provider value>
          <Dialog
            label={pages.length > 1 ? 'Spell books' : 'Spell book'}
            untitled
            onClose={onClose}
            headAction={
              chapter.length > 0 ? (
                <button type="button" className="spell-books__rules" aria-label="Spell book rules" aria-haspopup="dialog" onClick={() => setRules(true)}>
                  <Icon name="open-book" size={24} />
                </button>
              ) : undefined
            }
          >
            {pages.length === 0 ? (
              <div className="spell-books">
                <div className="spell-book spell-book--none">
                  <p>No spells in your book yet.</p>
                </div>
              </div>
            ) : (
              <div className={two ? 'spell-books spell-books--two' : 'spell-books'}>
                {columns.map((column, n) => (
                  <div key={n} className="spell-books__column">
                    {column.map((page) => (
                      <SpellBook key={page.id} page={page} facts={facts} onOpen={setOpen} onReplace={() => downtime.ask(tappedButton())} />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </Dialog>
        </BookTypeScope.Provider>
      </SheetScope.Provider>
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
    </>
  );
}

/** The character's books as the pop-up shows them: the spells of its class's list, as the full sheet's Spell book tab reads them. */
function pagesOf(character: MyCharacter, setting: CampaignSetting, figures: Figures, play: CharacterPlay): BookPage[] {
  const klass = entryByRef(setting.all, 'class', character.classRef) ?? null;
  const slots = slotsOf(figures.filled);
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const lists = entriesInPlay(setting.all).filter((e) => e.kind === 'spellList');
  const asCast = { klass: classAsCast(klass, character.creation), race: raceAsPlayed(entryByRef(setting.all, 'race', character.raceRef) ?? null, klass), level: character.level, prepared: play.prepared, slots, spells, lists };
  const rule = spellBookRuleOf(setting);
  const scores = scoresOf(setting, character.fields, character.creation);
  return bookPages(
    booksOf(character.spellBooks ?? character.spellBook),
    (book) => magicOf({ ...asCast, book: book.spells })?.tabs.find((t) => t.id === 'book')?.rows ?? [],
    (level) => bookCapAt(rule, level, { slots, scores }),
    slots,
  );
}

/** One book (104-D1): its name folds it; lost or destroyed, the red box and Replace come first (104-D4). */
function SpellBook({ page, facts, onOpen, onReplace }: { page: BookPage; facts: Facts; onOpen: (choice: MagicRow['choice']) => void; onReplace: () => void }) {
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
        </div>
      )}
    </section>
  );
}
