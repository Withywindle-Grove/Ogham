// Spell lists (loop 9a, RC-4 #982; specs/magic-tab-read-and-cast.md, Solution: Spell lists, The screens: new sheets;
// mt-9; page 84, frame 84-H1, approved 2026-12-10, mt-27, mt-37). A sheet from the Magic tab with one book table of
// every spell on every spell list of the attached packs, titled in ink at 24 px as Magic rules is (Dialog's Large title): the find field, then the
// list and the level as button groups, and the pack as a pick drawn as the small secondary button with ▾ ("All packs
// ▾"), as 84-H1 draws them; a table a level, its caption centred in sentence case as 84-H1 and the rules' tables draw
// it, with the list and the level;
// each row the spell, its range and duration, what is yours ("In memory ×2", "In memory", "In your book") and its pack.
// A row opens the spell's sheet (`SpellSheet`), with Cast only where the caller says it is ready. The rows come from
// the pure reader (`spellTable`, src/modules/characters/spellTable.ts). Closed by a plain ✕ (mt-37). The Magic tab's
// button that opens it is RC-6's.
import { useId, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { spellChoice } from '../modules/characters/firstSpells.ts';
import { levelNameOf, levelWord } from '../modules/characters/levelNames.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import { spellsKnown } from '../modules/characters/spellBook.ts';
import { characterListId } from '../modules/characters/spellListPick.ts';
import { filterSpellTable, ownSpellLists, spellTable, spellTableChoices, type SpellTable, type SpellTableFilter, type SpellTableRow } from '../modules/characters/spellTable.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { ofKindByRef } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { BookTable } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import type { characterFigures } from './fromSetting.ts';
import { SpellSheet } from './SpellSheet.tsx';
import { spellFacts } from './spellFacts.ts';
import { searchDone } from '../ui/searchDone.ts';
import './SpellLists.css';

type Figures = ReturnType<typeof characterFigures>;

const HEAD = ['Spell', 'Range', 'Duration', 'Yours', 'Pack'];
/** Each column's place in the stacked form at a phone's width: the name on its own line, then two by two. */
const STACK = ['spell-lists__name-cell', 'spell-lists__range', 'spell-lists__duration', 'spell-lists__yours', 'spell-lists__pack'];
const ALL = 'all';

/** What is the caster's in the Yours column (84-H1): in memory first, with how many times, else in the book. */
function yoursWords(row: Pick<SpellTableRow, 'inBook' | 'inMemory'>): string {
  if (row.inMemory > 1) return `In memory ×${row.inMemory}`;
  if (row.inMemory === 1) return 'In memory';
  return row.inBook ? 'In your book' : '';
}

/** A level's words on its list: the list's name for it ("Glimmers"), else the number on a button and "level 1" in a caption. */
const levelButton = (list: SpellTable['lists'][number] | undefined, level: number) => {
  const name = levelNameOf(list?.entry ?? null, level);
  return name ? levelWord(name, level, 'title') : String(level);
};
const levelCaption = (list: SpellTable['lists'][number] | undefined, level: number) => {
  const name = levelNameOf(list?.entry ?? null, level);
  return name ? levelWord(name, level, 'title') : `level ${level}`;
};

/**
 * The sheet itself (84-H1), from the table's rows: the filters, then a book table a level. `firstList` is the list
 * shown first (the caster's own, where it has rows). `preview` draws it in place, for the gallery. The list row shows
 * the character's own lists (`ownSpellLists`; F-045, 84-R4), then More lists ▾, which shows every other list after them
 * and reads Fewer lists ▴ (84-R4b); a list picked from More stays shown until the sheet closes. With no other list, no
 * More; with no own list, every list, as built. Find a spell searches as built, whatever More shows.
 */
export function SpellListsSheet({
  table,
  firstList,
  onOpen,
  onClose,
  preview = false,
}: {
  table: SpellTable;
  firstList: string | null;
  onOpen: (row: SpellTableRow) => void;
  onClose: () => void;
  preview?: boolean;
}) {
  const findId = useId();
  const packId = useId();
  const startList = table.lists.some((l) => l.id === firstList) ? firstList! : (table.lists[0]?.id ?? '');
  const [filter, setFilter] = useState<SpellTableFilter>({ list: startList, level: null, pack: null, find: '' });
  const own = ownSpellLists(table, firstList);
  const [more, setMore] = useState(false);
  // Lists picked from More: each keeps its place in the row after More closes (84-R4b).
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set([startList]));
  const others = own.length === 0 ? [] : table.lists.filter((l) => !own.includes(l.id));
  const listsShown = own.length === 0 ? table.lists : [...own.flatMap((id) => table.lists.filter((l) => l.id === id)), ...others.filter((l) => more || kept.has(l.id))];
  const choices = spellTableChoices(table.rows, filter);
  // A level the chosen pack doesn't have on the list reads as every level, so a pick never empties the table by itself.
  const shown: SpellTableFilter = { ...filter, level: filter.level !== null && choices.levels.includes(filter.level) ? filter.level : null };
  const rows = filterSpellTable(table.rows, shown);
  const list = table.lists.find((l) => l.id === shown.list);
  const levels = [...new Set(rows.map((r) => r.level))];
  const set = (change: Partial<SpellTableFilter>) => setFilter((f) => ({ ...f, ...change }));

  const cells = (row: SpellTableRow) => [
    <button type="button" className="spell-lists__name" aria-haspopup="dialog" onClick={() => onOpen(row)}>
      {row.name}
    </button>,
    row.range,
    row.duration,
    yoursWords(row),
    row.pack.name,
  ];

  return (
    <Dialog label="Spell lists" largeTitle onClose={onClose} wide preview={preview}>
      {table.rows.length === 0 ? (
        <p className="spell-lists__empty">Your packs have no spell lists.</p>
      ) : (
        <>
          <div className="spell-lists__filters">
            <div className="field spell-lists__find">
              <label className="visually-hidden" htmlFor={findId}>
                Find a spell
              </label>
              <input id={findId} className="field__input" type="search" {...searchDone} autoComplete="off" placeholder="Find a spell" value={filter.find} onChange={(e) => set({ find: e.target.value })} />
            </div>
            {(table.lists.length > 1 || others.length > 0) && (
              <div className="spell-lists__lists">
                <ButtonRow
                  label="Spell list"
                  options={listsShown.map((l) => ({ value: l.id, label: l.name }))}
                  value={shown.list}
                  onChange={(id) => {
                    setKept((k) => new Set(k).add(id));
                    set({ list: id, level: null, pack: null });
                  }}
                  sides
                  small
                />
                {others.length > 0 && (
                  <button type="button" className="button-secondary button-secondary--small spell-lists__more" aria-expanded={more} onClick={() => setMore((m) => !m)}>
                    {more ? 'Fewer lists ▴' : 'More lists ▾'}
                  </button>
                )}
              </div>
            )}
            {choices.levels.length > 1 && (
              <ButtonRow
                label="Spell level"
                options={[{ value: ALL, label: 'All' }, ...choices.levels.map((n) => ({ value: String(n), label: levelButton(list, n) }))]}
                value={shown.level === null ? ALL : String(shown.level)}
                onChange={(v) => set({ level: v === ALL ? null : Number(v) })}
                sides
                small
              />
            )}
            {choices.packs.length > 1 && (
              <div className="field spell-lists__pack-pick">
                <label className="visually-hidden" htmlFor={packId}>
                  Pack
                </label>
                <select id={packId} className="button-secondary button-secondary--small spell-lists__pack-button spell-lists__pack-select" value={shown.pack ?? ALL} onChange={(e) => set({ pack: e.target.value === ALL ? null : e.target.value })}>
                  <option value={ALL}>All packs</option>
                  {choices.packs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {/* The chosen words again, unseen, under the select: the pick is as wide as they are, so the ▾ follows them. */}
                <span className="button-secondary button-secondary--small spell-lists__pack-button spell-lists__pack-sizer" aria-hidden="true">
                  {choices.packs.find((p) => p.id === shown.pack)?.name ?? 'All packs'}
                </span>
                <span className="spell-lists__pack-open" aria-hidden="true">
                  ▾
                </span>
              </div>
            )}
          </div>
          {rows.length === 0 ? (
            <p className="spell-lists__empty">No spell on this list by that name.</p>
          ) : (
            levels.map((level) => (
              <BookTable
                key={level}
                title={`${list?.name ?? ''}, ${levelCaption(list, level)}`}
                head={HEAD}
                rows={rows.filter((r) => r.level === level).map(cells)}
                wordsColumn={0}
                stack={STACK}
                className="spell-lists__table"
              />
            ))
          )}
        </>
      )}
    </Dialog>
  );
}

/**
 * Spell lists as the Magic tab opens it: the table read from the campaign's setting, the caster's own list first, and a
 * row opening the spell's sheet. `inMemory` counts the spells ready today by id (`inMemoryOf` over the tab's rows);
 * `castOf` gives a spell's Cast where a casting of it is left, else null (the sheet then has no Cast).
 */
export function SpellLists({
  db,
  user,
  character,
  setting,
  figures,
  play,
  inMemory,
  castOf = () => null,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Pick<Figures, 'klass'>;
  play: CharacterPlay;
  inMemory: ReadonlyMap<string, number>;
  castOf?: (spell: string) => (() => void) | null;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<SpellTableRow | null>(null);
  const all = entriesInPlay(setting.all);
  const spells = all.filter((e) => e.kind === 'spell');
  const lists = all.filter((e) => e.kind === 'spellList');
  const table = spellTable({
    lists,
    spells,
    packs: setting.packs.map((p) => ({ packId: p.packId, name: p.shortName || p.name })),
    book: spellsKnown(character.spellBook),
    inMemory,
    atLevel: character.level,
  });
  const ownList = characterListId(figures.klass, character.creation) || null;
  // The caster's kind belongs to the caster's own list only (review of PR 1009, Important 1): a spell opened from
  // another list says no kind after its level, as a list in the pack carries none of its own. Its words are that
  // list's, not the caster's class's (#1503, MGT5).
  const facts = open && open.listId !== ownList ? { ...spellFacts(setting, figures, character, open.listId), kind: null } : spellFacts(setting, figures, character);
  // The spell as its row's list reads it: that list's range and duration, its word for the level (lv-1).
  const choice = open ? spellChoice(open.spell, open.level, spells, [open.listId], character.level, ofKindByRef(lists, 'spellList', open.listId) ?? null) : null;
  const cast = open ? castOf(open.spell) : null;
  return (
    <>
      <SpellListsSheet table={table} firstList={ownList} onOpen={setOpen} onClose={onClose} />
      {open && choice && (
        <SpellSheet
          db={db}
          user={user}
          character={character}
          play={play}
          facts={facts}
          choice={choice}
          spell={open.spell}
          onCast={
            cast
              ? () => {
                  setOpen(null);
                  cast();
                }
              : null
          }
          onClose={() => setOpen(null)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}
