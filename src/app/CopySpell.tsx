// Copy a spell (specs/magic-tab.md, MGT10, #999; page 104, frames 104-D6, D7, D9, D10, Q10 and Q11, the tablet approved
// by Francis 2026-12-24): what the character can copy from, then the roll, the book, and Failed or Copied. Opened from
// the spell books' pop-up (SpellBookSheet.tsx). The app rolls nothing: the player rolls at the table and says how it
// went (mgt-17).
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import '../ui/ThingPopUp.css';
import './MagicTab.css';
import './CopySpell.css';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { copyBooks, copyThings, whyNotCopy, type CopyBlock, type CopyBook, type CopyThing } from '../modules/characters/copyView.ts';
import { abilityNames } from '../modules/characters/creation.ts';
import { levelWord } from '../modules/characters/levelNames.ts';
import { copySpell } from '../modules/characters/spellBook.ts';
import { copyChanceOf, SPELL_BOOKS_RULE_KEY } from '../modules/characters/spellBookRule.ts';
import { blocksOfRead, tablesOf } from '../modules/expedition/placeRules.ts';
import { loadInventory, type InventoryLine } from '../modules/inventory/inventory.ts';
import { groupChoice } from '../modules/library/settingChoices.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage, sourceWords } from '../modules/library/sourceTitles.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BOOK_COVERS } from '../ui/bookCovers.ts';
import { DieGlyph } from '../ui/dice.tsx';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows, StackedButton } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { characterFigures } from './fromSetting.ts';
import { registry } from './services.ts';
import { spellBookSource, spellLevels, type SpellBookSource } from './spellBookSource.ts';
import type { spellFacts } from './spellFacts.ts';

type Facts = ReturnType<typeof spellFacts>;
type Choice = ReturnType<Facts['choiceOf']>;

/** The spell picked with its plus: the roll opens for it. */
export interface CopyPick {
  thing: CopyThing;
  spell: string;
  /** The spell as this class reads it, at its level on the class's list. */
  choice: Choice;
}

/** The red words in a row's small line, where a copy failed (104-D6, 104-D9). */
const failedLine = (block: CopyBlock | null) => (block?.kind === 'never' ? 'Can never learn' : block?.kind === 'later' ? `Try again at level ${block.level}` : null);

/** What a grey plus says: why, then the way forward where there is one. */
function whyWords(block: CopyBlock, name: string, spellsOfLevel: string): [title: string, why: string] {
  switch (block.kind) {
    case 'known':
      return [`You know ${name}`, 'It is in one of your spell books.'];
    case 'never':
      return [`You can never learn ${name}`, 'You failed to copy it before.'];
    case 'later':
      return [`You can’t copy ${name} yet`, `You failed to copy it before. Try again at level ${block.level}.`];
    case 'offList':
      return [`You can’t copy ${name}`, 'It is not on your class’s spell list.'];
    case 'tooHigh':
      return [`You can’t copy ${name} yet`, `You can’t cast ${spellsOfLevel} yet.`];
  }
}

/**
 * The lines to copy from: the campaign store's (`stored`; null until its first read), or, off the store, read here:
 * null while on their way, 'failed' when they can't be read.
 */
function useLines(db: Db, campaignId: string, stored: readonly InventoryLine[] | null | undefined): { lines: readonly InventoryLine[] | null | 'failed'; retry: () => void } {
  const [own, setOwn] = useState<readonly InventoryLine[] | null | 'failed'>(null);
  const [again, setAgain] = useState(0);
  const offStore = stored === undefined;
  useEffect(() => {
    if (!offStore) return;
    let current = true;
    const settle = (lines: readonly InventoryLine[] | null) => {
      if (current) setOwn(lines ?? 'failed');
    };
    void loadInventory(db, campaignId).then(
      (read) => settle(read?.lines ?? null),
      () => settle(null),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, offStore, again]);
  const retry = useCallback(() => {
    setOwn(null);
    setAgain((n) => n + 1);
  }, []);
  return { lines: offStore ? own : stored, retry };
}

interface CopyRowView {
  choice: Choice;
  /** "Level 1, 3 turns, yourself". */
  line: string;
  block: CopyBlock | null;
}

/**
 * The list (104-D6): a box for each scroll and book that the character carries and that holds spells, its name folding
 * it, then each spell with its plus. A tap on the spell opens it to read; the plus opens the roll. A spell that can't be
 * copied now keeps its place, grey, and its plus says why (hard rule 10). It has the spell books' own first row
 * (mgt-57): `rulesButton` and the ✕, and no title.
 */
export function CopyList({
  db,
  character,
  setting,
  figures,
  facts,
  stored,
  rulesButton,
  onOpen,
  onPick,
  onClose,
}: {
  db: Db;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: ReturnType<typeof characterFigures>;
  facts: Facts;
  /** The campaign's lines from the store (null until its first read); undefined off the store. */
  stored: readonly InventoryLine[] | null | undefined;
  rulesButton: ReactNode;
  onOpen: (choice: Choice) => void;
  onPick: (pick: CopyPick) => void;
  onClose: () => void;
}) {
  const { lines, retry } = useLines(db, character.campaignId, stored);
  const blocked = useBlockedSheet();
  const source = spellBookSource(character, setting, figures);
  const levels = spellLevels(source);
  const caster = { level: character.level, slots: source.slots, books: source.books, failures: character.spellFailures ?? [], ...levels };
  const things = lines === null || lines === 'failed' ? [] : copyThings(lines, character.id);
  const rowOf = (spell: string): CopyRowView => {
    const level = levels.levelOf(spell);
    const choice = facts.choiceOf(spell, level ?? 1, true);
    return {
      // A spell that no pack here has is never named by its id.
      choice: choice.entry ? choice : { ...choice, name: 'A spell' },
      line: [level === null ? '' : levelWord(choice.levelName, level, 'spell'), facts.lineOf(choice)].filter(Boolean).join(', '),
      block: whyNotCopy(spell, caster),
    };
  };
  function pick(thing: CopyThing, spell: string, { choice, block }: CopyRowView) {
    if (block) blocked.explain(...whyWords(block, choice.name, facts.manyOf(choice.level)), tappedButton());
    else onPick({ thing, spell, choice });
  }
  return (
    <>
      <SheetScope.Provider value>
        <BookTypeScope.Provider value>
          <Dialog
            label="Copy a spell"
            firstRow={
              <div className="spell-books spell-books--copy">
                <div className="spell-books__column">
                  {things.map((thing) => (
                    <CopyBox key={thing.lineId} thing={thing} rowOf={rowOf} onOpen={onOpen} onPick={(spell, row) => pick(thing, spell, row)} />
                  ))}
                  {things.length === 0 && (
                    <div className="spell-book spell-book--none">
                      {lines === null ? (
                        <SkeletonRows label="Loading what you carry" />
                      ) : lines === 'failed' ? (
                        <>
                          <p>Couldn’t read what you carry.</p>
                          <button type="button" className="button-secondary copy-list__again" onClick={retry}>
                            Try again
                          </button>
                        </>
                      ) : (
                        <p>Nothing to copy from. A scroll or a spell book in your pack shows here.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            }
            onClose={onClose}
            headAction={rulesButton}
          />
        </BookTypeScope.Provider>
      </SheetScope.Provider>
      {blocked.sheet}
    </>
  );
}

function CopyBox({ thing, rowOf, onOpen, onPick }: { thing: CopyThing; rowOf: (spell: string) => CopyRowView; onOpen: (choice: Choice) => void; onPick: (spell: string, row: CopyRowView) => void }) {
  const [folded, setFolded] = useState(false);
  const bodyId = useId();
  return (
    <section className="spell-book" aria-label={thing.name}>
      <h2 className="spell-book__head">
        <button type="button" className="spell-book__fold" aria-expanded={!folded} aria-controls={folded ? undefined : bodyId} onClick={() => setFolded(!folded)}>
          <Icon name="chevron" size={20} />
          <span className="spell-book__name">{thing.name}</span>
        </button>
      </h2>
      {!folded && (
        <ul id={bodyId} className="spell-book__spells">
          {thing.spells.map((spell) => {
            const row = rowOf(spell);
            const failed = failedLine(row.block);
            const line = failed ?? row.line;
            return (
              <li key={spell} className={row.block ? 'copy-row copy-row--blocked' : 'copy-row'}>
                <button type="button" className="spell-book__spell" aria-haspopup="dialog" onClick={() => onOpen(row.choice)}>
                  <Icon name="crystal-shine" size={24} />
                  <span className="spell-book__words">
                    <span className="spell-book__spell-name">{row.choice.name}</span>
                    {line && <span className="visually-hidden">, </span>}
                    {line && <span className={failed ? 'spell-book__line copy-row__failed' : 'spell-book__line'}>{line}</span>}
                  </span>
                </button>
                <button type="button" className="copy-row__plus" aria-label={`Copy ${row.choice.name}`} aria-disabled={row.block ? true : undefined} onClick={() => onPick(spell, row)}>
                  <Icon name="plus" size={24} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The pack's words for a copy, each with its book and page: the campaign's rule for spell books, then the class's own. */
function ruleWords(setting: CampaignSetting, { rule, klass, casting }: SpellBookSource): { text: string; packId: string | null; source: string }[] {
  const chosen = groupChoice(setting, SPELL_BOOKS_RULE_KEY);
  const option = chosen ? setting.all.find((e) => e.kind === 'option' && e.packEntryId === chosen.optionId && e.packId === chosen.packId) : undefined;
  const note = isRecord(casting.scrollCopy) ? casting.scrollCopy.note : casting.scrollCopy;
  return [
    { text: rule.words, entry: option },
    { text: typeof note === 'string' ? note.trim() : null, entry: klass },
  ].flatMap(({ text, entry }) => {
    if (!text) return [];
    const pack = setting.packs.find((p) => p.packId === entry?.packId);
    return [{ text, packId: entry?.packId ?? null, source: packAndPage(pack?.shortName ?? '', sourceWords(entry?.data.source), pack?.sourceTitles) }];
  });
}

/**
 * The roll (104-D7, 104-D10): the die and the chance, the score that gives it, the rule's words and where they stand,
 * the books, then Failed and Copied, which touch (mgt-58). A rule with no roll has Copied alone;
 * one that rolls keeps both, also with no chance to show. The first book with
 * room is chosen; a lost or destroyed one is not offered; a full one is grey and says why. One tap makes one copy: a
 * second tap waits for the first one's answer, and a tap after an answer that never came sends the same request again.
 */
export function CopyRoll({
  db,
  user,
  character,
  setting,
  figures,
  pick,
  onDone,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: ReturnType<typeof characterFigures>;
  pick: CopyPick;
  onDone: (copied: boolean) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const source = spellBookSource(character, setting, figures);
  const { rule, scores } = source;
  const { name, level } = pick.choice;
  const books = copyBooks(source.books, level, source.capAt(level), spellLevels(source).levelOf);
  const [tapped, setTapped] = useState<string | null>(null);
  const chosen = books.find((b) => b.id === tapped && !b.full) ?? books.find((b) => !b.full) ?? null;
  const chance = copyChanceOf(rule, scores);
  // The advanced rule rolls, also where no chance can be shown: a table that this device lacks, or a score with no row.
  const rolls = rule.kind === 'advanced';
  const words = ruleWords(setting, source);
  const sources = [...new Set(words.map((w) => w.source).filter(Boolean))].join('; ');

  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  // The request of each answer, kept while the pop-up is open: one whose answer was lost is sent again, never made anew.
  const requests = useRef(new Map<string, string>());
  async function answer(copied: boolean) {
    if (busy.current) return;
    const button = tappedButton();
    if (!chosen) {
      if (books.length === 0) blocked.explain('No spell book to copy into', 'Tell your GM that you need one.', button);
      else blocked.explain('No room in your spell books', `Each one is full at level ${level}.`, button);
      return;
    }
    busy.current = true;
    setSending(true);
    const key = `${chosen.id} ${copied}`;
    const requestId = requests.current.get(key) ?? crypto.randomUUID();
    requests.current.set(key, requestId);
    const result = await runCommand(registry, db, user, copySpell, { character, lineId: pick.thing.lineId, spell: pick.spell, bookId: chosen.id, copied }, { requestId });
    busy.current = false;
    setSending(false);
    if (result.ok) onDone(copied);
    else sayFailed(blocked.explain, toast, result.message, button);
  }
  function choose(book: CopyBook) {
    if (book.full) blocked.explain(`${book.name} is full`, `It has no room for one more level ${level} spell.`, tappedButton());
    else setTapped(book.id);
  }

  const copiedButton = <StackedButton icon="confirmed" label="Copied" variant="primary" busy={sending} onClick={() => void answer(true)} />;
  return (
    <>
      <SheetScope.Provider value>
        <BookTypeScope.Provider value>
          <Dialog
            label={name}
            titleIcon={
              <span className="thing-popup__icon thing-popup__icon--spell">
                <Icon name="crystal-shine" size={32} />
              </span>
            }
            onClose={onClose}
          >
            {chance !== null && rule.ability !== null && (
              <div className="turn-roll">
                <p className="turn-roll__die">
                  <DieGlyph die={100} size={28} />
                  <strong>{chance}%</strong> <span>or lower</span>
                </p>
                <dl className="turn-roll__kinds">
                  <div>
                    <dt>
                      {abilityNames(setting.rulesSets)(rule.ability).long} {scores[rule.ability]}
                    </dt>
                    <dd>{chance}%</dd>
                  </div>
                </dl>
              </div>
            )}
            {words.map((w) => (
              <RuleText key={w.text} blocks={blocksOfRead(w.text, tablesOf(setting.all, w.packId))} />
            ))}
            {sources && <p className="book-source">{sources}</p>}
            {books.length > 0 ? (
              <div className="copy-books" role="group" aria-label="Copy into">
                {books.map((book) => (
                  <BookButton key={book.id} book={book} chosen={book.id === chosen?.id} onPick={() => choose(book)} />
                ))}
              </div>
            ) : (
              <p className="copy-books">You have no spell book to copy into.</p>
            )}
            {!rolls ? (
              <div className="dialog__actions thing-popup__foot">{copiedButton}</div>
            ) : (
              <div className="dialog__actions dialog__actions--touching">
                <StackedButton icon="cancel" label="Failed" busy={sending} onClick={() => void answer(false)} />
                {copiedButton}
              </div>
            )}
          </Dialog>
        </BookTypeScope.Provider>
      </SheetScope.Provider>
      {blocked.sheet}
    </>
  );
}

/** One book: its cover with its name under it (mgt-60 to mgt-63); a seventh book has the first cover again. */
function BookButton({ book, chosen, onPick }: { book: CopyBook; chosen: boolean; onPick: () => void }) {
  return (
    <button type="button" className={book.full ? 'copy-book copy-book--full' : 'copy-book'} aria-pressed={chosen} aria-disabled={book.full ? true : undefined} onClick={onPick}>
      <img src={BOOK_COVERS[book.place % BOOK_COVERS.length]!.src} alt="" />
      <span className="copy-book__name">{book.name}</span>
      {book.full && <span className="visually-hidden">, full</span>}
    </button>
  );
}
