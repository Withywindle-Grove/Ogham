// The spell picker's body (LU8, #825; spec docs/specs/level-up-loop.md, "Creation's pickers outside the step shell"):
// First spells' groups (the spell list's pick, Given, Pick N, the rolls, the cantrips, Learned at level N) and their
// pop-ups, with no step shell around them, so creation's step (`FirstSpellsStep`) and any sheet (the level-up
// preview, LU11; the Magic tab) draw the same body. A plan with only its `cantrips` group is the cantrip picker. The
// picks come in (`picks`, kept by the caller), the done callback goes out (`onDone`, with the book); the caller draws
// the foot from `hint` and calls `done` (and `later`). What it draws and says is the step's, unchanged.
import { useId, useState, type ReactNode } from 'react';
import {
  allGiven,
  chooseWanted,
  eachLevelTitle,
  leftWords,
  bookOf,
  emptyLevel,
  EMPTY_LEVEL_WORDS,
  firstSpellsHint,
  firstSpellsProblem,
  fromWords,
  givenWords,
  groupCount,
  knownAlreadyYours,
  knownGroupTitle,
  knownOnTable,
  knownShortWhat,
  learnedAllYours,
  learnedOptions,
  learnedWanted,
  learnedTitle,
  LEARNED_ALL_YOURS_WORDS,
  learnKey,
  rollRows,
  rowAlreadyYours,
  shortLevelWords,
  spellBookEntry,
  tapProblem,
  tapped,
  type FirstSpellsPicks,
  type FirstSpellsPlan,
  type LearnKey,
  type RollRow,
  type SpellChoice,
} from '../modules/characters/firstSpells.ts';
import { levelWord } from '../modules/characters/levelNames.ts';
import { EntryPanel, PickGroup, PickRow, type BookTapRow } from '../ui/creation.tsx';
import { SmallName } from '../ui/SmallName.tsx';
import { LaterTable, RollTables } from './SpellRollTables.tsx';
import { StepRules } from './StepRules.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useScreenToast } from '../ui/screenToast.tsx';
import { useRefusal } from '../ui/refusal.tsx';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { listChangeWords, listTapped } from '../modules/characters/spellListPick.ts';
import { searchDone } from '../ui/searchDone.ts';

type Group = 'given' | 'choose' | 'roll' | 'cantrips' | LearnKey;
/** A group the player picks from by ticking spells: Pick N, the cantrips, a Learned at level N. */
type PickKey = 'choose' | 'cantrips' | LearnKey;

/** Above this many rows a group gets a search field (mockup creation/05). */
const SEARCH_ABOVE = 12;

export type FirstSpellsPickerProps = {
  plan: FirstSpellsPlan;
  /** The picks, kept by the caller so Back keeps them. */
  picks: FirstSpellsPicks;
  onPicks: (picks: FirstSpellsPicks) => void;
  /** The step's title: the cantrip group's heading reads it when the list has no word of its own. */
  title: string;
  /** The character's level, for durations worked out from it. */
  level: number;
  /** Done: hands out the book (the ids in order); resolves false when it couldn't (the caller says why). */
  onDone: (book: string[]) => Promise<boolean>;
  /** Decide later: hands out what's picked so far; left out when required. */
  onLater?: (book: string[]) => Promise<void>;
  /**
   * The Undo of a Pick that moved on (ct-1, a rolled book): the caller shows the picker again. Left out, a Pick never
   * moves on (the caller waits for done).
   */
  onReturn?: () => void;
  /**
   * The setting's entries, so a table a spell's notes name by id (`tableRef`) draws in its entry, from the spell's own
   * pack first (ruling C on ⚑ #623, #706; pp-9). Left out, such a table draws nothing.
   */
  tables?: Parameters<typeof tablesOf>[0];
  /**
   * Creation's page (#2501; std-40): each spell a tile with its name and Pick, three across, and in its pop-up the facts
   * over the book's text. Left out (a level-up's picker, not drawn yet), the rows and the pop-up as they were.
   */
  tiles?: boolean;
};

/** The body, the foot's hint, and the foot's actions: done checks every count and says what's missing. */
export type FirstSpellsPicker = { body: ReactNode; hint: ReactNode; busy: boolean; done: () => void; later?: () => void };

export function useFirstSpellsPicker({ plan, picks, onPicks, title, level, onDone, onLater, onReturn, tables, tiles: asTiles = false }: FirstSpellsPickerProps): FirstSpellsPicker {
  const id = useId();
  const toast = useToast();
  // A list's change puts back this picker's own picks.
  const pickToast = useScreenToast();
  // A refusal says why from the tapped button, until the next tap (page 92 part 2, 92-8), not in a toast.
  const { tip, refuse } = useRefusal();
  const [busy, setBusy] = useState(false);
  // The open entry; `spell`: one spell of a roll row's book, opened from the book's rows (ct-7).
  const [opened, setOpened] = useState<{ group: Group; key: string; spell?: string } | null>(null);
  // A spell list's entry, opened from its ⓘ (63-A1).
  const [listOpen, setListOpen] = useState<string | null>(null);
  const [query, setQuery] = useState<Record<string, string>>({});
  const keys = [plan.classId];
  const rows = rollRows(plan);
  // A pack that carries no spell's text keeps the rows, with what little it says of each (#2501).
  const offered = [...allGiven(plan), ...(plan.choose?.options ?? []), ...(plan.cantrips?.options ?? []), ...plan.learned.flatMap((g) => g.options)];
  const tiles = asTiles && offered.some((s) => s.entry?.data.notes !== undefined);
  // The known group's shortfall line (F45: powers and runes count by their list, sp-2: "Only 3 at this level in your
  // setting"; a level counts in the list's word for it, else "level 0 spell", lv-1).
  const knownWord = knownShortWhat(plan);

  /** What a pick group holds now: Pick N's, the cantrips', or a learned level's (dec-1b). */
  const pickedIn = (group: PickKey): string[] => (group === 'choose' ? picks.chosen : group === 'cantrips' ? picks.cantrips : (picks.learned?.[plan.learned.find((g) => learnKey(g.level) === group)?.level ?? -1] ?? []));
  const isPicked = (group: Group, key: string) => (group === 'given' ? true : group === 'roll' ? rows.some((r) => r.key === key && picks.rolled[r.tableId] === key) : pickedIn(group).includes(key));

  // One roll is the step's only choice (a rolled book, ct-1): a Pick there is one-of-many and moves on at once.
  const readable = plan.rolls.filter((g) => !g.unreadable && g.rows.length > 0);
  const oneOfMany = !!onReturn && readable.length === 1 && !plan.choose && !plan.cantrips && plan.learned.length === 0;

  // The known group on the class's own roll table (#2379); with one to roll, the latest tap wins, as on the first roll.
  const knownTable = knownOnTable(plan);

  function tap(group: Group, key: string) {
    const from = group === 'cantrips' && knownTable && plan.cantrips?.count === 1 && !isPicked(group, key) ? { ...picks, cantrips: [] } : picks;
    const problem = tapProblem(plan, from, group, key);
    if (problem) return refuse(problem);
    if (group === 'given') return;
    const next = tapped(from, group, key);
    onPicks(next);
    // Pick → Next (ct-1): the book is written and the walk goes on, with "<row> picked · Undo".
    if (oneOfMany && group === 'roll' && next.rolled[readable[0]!.tableId] === key && !firstSpellsProblem(plan, next) && !busy) {
      const row = rows.find((r) => r.key === key);
      const was = picks;
      setOpened(null);
      setBusy(true);
      void onDone(bookOf(plan, next)).then((saved) => {
        setBusy(false);
        if (saved)
          toast({
            text: `${row ? rowName(row) : 'Your roll'} picked`,
            onUndo: () => {
              onPicks(was);
              onReturn?.();
            },
          });
      });
    }
  }

  /** A list's Pick (cl-12): the spells picked from the list before go at once, said in the toast with Undo. */
  function tapList(listId: string) {
    const was = picks;
    const tap = listTapped(plan, picks, listId);
    onPicks(tap.picks);
    const words = listChangeWords(plan, tap);
    if (words) pickToast({ text: words, onUndo: () => onPicks(was) });
  }

  async function done() {
    if (busy) return;
    const problem = firstSpellsProblem(plan, picks);
    if (problem) return refuse(onLater ? `${problem}, or Decide later` : problem);
    setBusy(true);
    await onDone(bookOf(plan, picks));
    setBusy(false);
  }

  async function later() {
    if (busy || !onLater) return;
    setBusy(true);
    await onLater(bookOf(plan, picks));
    setBusy(false);
  }

  // The open entry: a spell's full rules, or a roll row's spells.
  const openSpell = (group: Group, key: string): SpellChoice | undefined =>
    group === 'given'
      ? allGiven(plan).find((s) => s.id === key)
      : group === 'choose'
        ? plan.choose?.options.find((s) => s.id === key)
        : group === 'cantrips'
          ? plan.cantrips?.options.find((s) => s.id === key)
          : group === 'roll'
            ? undefined
            : plan.learned.find((g) => learnKey(g.level) === group)?.options.find((s) => s.id === key);
  const openRow = opened?.group === 'roll' ? rows.find((r) => r.key === opened.key) : undefined;
  // A roll row's book (ct-7): one row per spell; a spell row opens that spell's full rules, ✕ back to the book.
  const bookSpell = openRow && opened?.spell ? openRow.spells.find((s) => s.id === opened.spell) : undefined;
  const shownSpell = opened && opened.group !== 'roll' ? openSpell(opened.group, opened.key) : (bookSpell ?? (openRow?.spells.length === 1 ? openRow.spells[0] : undefined));
  const asBook = !!openRow && !shownSpell;
  const spellBook = shownSpell ? spellBookEntry(shownSpell, keys, level) : null;
  const panel = opened ? (
    <EntryPanel
      name={bookSpell ? bookSpell.name : openRow ? rowName(openRow) : (shownSpell?.name ?? opened.key)}
      meta={shownSpell?.line}
      // The book format (dec-10 S3, E2): the facts as labelled lines, the spell's text its paragraph, the page last.
      headings={spellBook?.headings ?? []}
      factsFirst={asTiles}
      // The spell's text read as the Magic tab reads it (#675): notes in blocks drawn by RuleText, words as a paragraph.
      lead={spellBook?.rules ?? undefined}
      tableOf={tables && shownSpell ? tablesOf(tables, shownSpell.entry?.packId ?? null) : undefined}
      source={spellBook?.source ?? ''}
      list={asBook ? openRow.spells.map((s) => ({ key: s.id, name: s.name, line: s.blurb, facts: s.line, onOpen: () => setOpened({ group: 'roll', key: openRow.key, spell: s.id }) })) : undefined}
      // A spell opened from its book reads only: the pick is the book's. So does a power rolled at level up (#2404): the roll picks.
      picked={isPicked(opened.group, opened.key)}
      onPick={bookSpell || (plan.rollAgain && opened.group === 'cantrips') ? undefined : () => {
        tap(opened.group, opened.key);
        setOpened(null);
      }}
      onClose={() => setOpened(bookSpell ? { group: 'roll', key: opened.key } : null)}
      backTo={bookSpell && openRow ? rowName(openRow) : undefined}
      asSheet
    />
  ) : null;

  const shownList = plan.lists.find((l) => l.id === listOpen);
  // A list's entry: its line, then the book's words; the row reads the same to know whether there is more (cef-9).
  const listDescription = (l: (typeof plan.lists)[number]) => [l.blurb, ...['description', 'notes'].map((k) => l.entry.data[k]).filter((v): v is string => typeof v === 'string' && !!v.trim())].filter(Boolean);
  const listPanel = shownList ? (
    <EntryPanel
      name={shownList.name}
      meta={shownList.countWords}
      description={listDescription(shownList)}
      headings={[]}
      source=""
      picked={plan.listPicked === shownList.id}
      onPick={() => {
        tapList(shownList.id);
        setListOpen(null);
      }}
      onClose={() => setListOpen(null)}
      asSheet
    />
  ) : null;

  // Under the heading of its own spell level (clw-1) a spell's line says its level no more.
  const eachLevel = !!plan.choose?.at || plan.learned.some((g) => g.at);
  const lineOf = (s: SpellChoice) => (eachLevel ? s.line.slice(levelWord(s.levelName, s.level, 'spell').length).replace(/^, /, '') || undefined : s.line);

  const row = (group: Group, s: SpellChoice) => (
    <PickRow
      key={`${group}:${s.id}`}
      name={s.name}
      {...(tiles ? { tile: true } : { blurb: s.blurb, source: lineOf(s) })}
      picked={isPicked(group, s.id)}
      // What the class or kindred gives (final drafts D): marked Given, no button.
      given={group === 'given'}
      onPick={() => tap(group, s.id)}
      onOpen={() => setOpened(opened?.group === group && opened.key === s.id ? null : { group, key: s.id })}
      entry={((book) => ({ headings: book.headings, lead: book.rules ?? undefined }))(spellBookEntry(s, keys, level))}
    />
  );

  // A rolled table's row (dec-10 E; pictures 20-E1, 20-E2): the result, and the reason it can't be taken; every row stays
  // a tap (a closed one's tap says why, through tapProblem). Names only (Francis, 2026-12-29, #2402): the pack's short
  // line of a spell is not shown, its ⓘ opens the book's words; a row that gives several spells names them.
  const tableRow = (tableId: string, r: RollRow): BookTapRow => {
    const mine = picks.rolled[tableId] === r.key;
    return {
      key: r.key,
      range: r.range,
      name: r.result || r.spells.map((s) => s.name).join(', '),
      line: rowAlreadyYours(plan, picks, r) && !mine ? 'Already yours: roll again' : r.spells.length > 1 ? r.spells.map((s) => s.name).join(', ') : undefined,
      warn: r.spells.length === 0 ? "Not among your setting's spells" : undefined,
      picked: mine,
      onPick: () => tap('roll', r.key),
      // The build's ⓘ stays (cs-30): the row's spell, or its book of spells.
      onOpen: r.spells.length > 0 ? () => setOpened({ group: 'roll', key: r.key }) : undefined,
    };
  };

  // The known group's rows on the class's own roll table (#2379): a tap marks the power for the later level.
  const knownRow = (r: RollRow): BookTapRow => {
    const spell = r.spells[0]!;
    return {
      ...tableRow(r.tableId, r),
      line: knownAlreadyYours(plan, picks, spell.id) ? 'Already yours: roll again' : undefined,
      picked: isPicked('cantrips', spell.id),
      onPick: () => tap('cantrips', spell.id),
      onOpen: () => setOpened({ group: 'cantrips', key: spell.id }),
    };
  };

  // A group's rows, filtered by its search field when it has one.
  const searched = (group: PickKey, options: SpellChoice[]): ReactNode => {
    const q = (query[group] ?? '').trim().toLowerCase();
    const shown = q ? options.filter((o) => o.name.toLowerCase().includes(q) || isPicked(group, o.id)) : options;
    return (
      <>
        {options.length > SEARCH_ABOVE && (
          <div className="field pick-group__search">
            <label htmlFor={`${id}-${group}-search`}>
              <SmallName>Search spells</SmallName>
            </label>
            <input id={`${id}-${group}-search`} className="field__input" type="search" {...searchDone} autoComplete="off" value={query[group] ?? ''} onChange={(e) => setQuery({ ...query, [group]: e.target.value })} />
          </div>
        )}
        {shown.length === 0 && <p className="creation-group__line">No spell by that name.</p>}
        {shown.map((s) => row(group, s))}
      </>
    );
  };

  // Learned at level N (dec-1b): one group per level, the same rows as Pick N; or one a spell level, by its name (clw-1).
  const learnedGroups = plan.learned.map((g) => {
    // A spell already in the book from elsewhere isn't listed again; with none left, only the sentence (#633 picture review).
    const allYours = learnedAllYours(plan, picks, g);
    const wanted = learnedWanted(plan, picks, g);
    const meta = emptyLevel(g) || allYours ? undefined : groupCount(picks.learned?.[g.level]?.length ?? 0, wanted);
    const short = g.at ? leftWords(g, wanted, plan.word) : shortLevelWords(g);
    return (
      <PickGroup key={learnKey(g.level)} title={fromWords(plan, 'class', g.at ? eachLevelTitle(g.at, wanted) : learnedTitle(g, allYours))} meta={meta} three={tiles}>
        {emptyLevel(g) ? (
          <p className="creation-group__line">{g.held ? LEARNED_ALL_YOURS_WORDS : EMPTY_LEVEL_WORDS}</p>
        ) : allYours ? (
          <p className="creation-group__line">{LEARNED_ALL_YOURS_WORDS}</p>
        ) : (
          <>
            {short && <p className="creation-group__line">{short}</p>}
            {searched(learnKey(g.level), learnedOptions(plan, picks, g))}
          </>
        )}
      </PickGroup>
    );
  });
  // The first spells' group; for a class whose book counts each spell level, its level's spells so far (124-1c).
  const chooseCount = plan.choose?.at ? chooseWanted(plan, picks) : (plan.choose?.count ?? 0);
  const chooseShort = plan.choose && (plan.choose.at ? leftWords(plan.choose, chooseCount, plan.word) : shortLevelWords(plan.choose));

  // The kindred's rules stand under the first heading that is the kindred's.
  const kindredRules = plan.kindredRules.length > 0 && <StepRules setting={{ all: tables ?? [] }} rules={plan.kindredRules} />;

  return {
    body: (
      <>
        {plan.lists.length > 0 && (
          // No default list, so no row carries the accent (63-A1).
          <PickGroup title="Your spell list" meta={plan.listPicked ? groupCount(1, 1) : 'Pick 1'}>
            {plan.lists.map((l) => (
              <PickRow
                key={`list:${l.id}`}
                name={l.name}
                blurb={l.blurb || undefined}
                source={l.countWords}
                picked={plan.listPicked === l.id}
                onPick={() => tapList(l.id)}
                onOpen={() => setListOpen(listOpen === l.id ? null : l.id)}
                entry={{ headings: [], description: listDescription(l) }}
              />
            ))}
          </PickGroup>
        )}
        {/* #1133 R4-56 (Francis, 2026-12-19): "The spells follow once a list is picked." removed. */}
        {plan.note && <p className="creation-group__line">{plan.note}</p>}
        {plan.kindredNote && <p className="creation-group__line">{plan.kindredNote}</p>}
        <StepRules setting={{ all: tables ?? [] }} rules={plan.rules} />
        {plan.given.length > 0 && (
          <PickGroup title="From your class" meta={givenWords(plan)} three={tiles}>
            {plan.given.map((s) => row('given', s))}
          </PickGroup>
        )}
        {plan.kindredGiven.length > 0 && (
          <PickGroup title="From your kindred" meta={givenWords(plan)} three={tiles}>
            {kindredRules}
            {plan.kindredGiven.map((s) => row('given', s))}
          </PickGroup>
        )}
        {plan.choose && (
          // An empty list level asks for nothing (of-2): the group says so and Next goes on.
          <PickGroup title={fromWords(plan, 'class', plan.choose.at ? eachLevelTitle(plan.choose.at, chooseCount) : emptyLevel(plan.choose) ? 'Spells' : `Pick ${plan.choose.count}`)} meta={emptyLevel(plan.choose) ? undefined : groupCount(picks.chosen.length, chooseCount)} three={tiles}>
            {/* A level with fewer spells than the count asks for what's there (bq3-15) and says so. */}
            {emptyLevel(plan.choose) ? <p className="creation-group__line">{EMPTY_LEVEL_WORDS}</p> : <>{chooseShort && <p className="creation-group__line">{chooseShort}</p>}{searched('choose', plan.choose.options)}</>}
          </PickGroup>
        )}
        <RollTables plan={plan} rowOf={tableRow} kindredRules={plan.kindredGiven.length === 0 && kindredRules} />
        {/* Each spell level's group stands before level 0 (124-1c); levels learned at stand after the first spells' picks. */}
        {eachLevel && learnedGroups}
        {plan.cantrips && knownTable && <LaterTable heading={plan.rollAgain ? null : fromWords(plan, 'class', `${plan.knownTitle}: ${plan.cantrips.count} more by level ${level}`)} group={knownTable} rows={knownTable.rows.map(knownRow)} picked={picks.cantrips.length} count={plan.cantrips.count} />}
        {plan.cantrips && !knownTable && (
          <PickGroup title={fromWords(plan, 'class', knownGroupTitle(plan, title))} meta={emptyLevel(plan.cantrips) ? undefined : groupCount(picks.cantrips.length, plan.cantrips.count)} three={tiles}>
            {emptyLevel(plan.cantrips) ? <p className="creation-group__line">{EMPTY_LEVEL_WORDS}</p> : <>{shortLevelWords(plan.cantrips, knownWord) && <p className="creation-group__line">{shortLevelWords(plan.cantrips, knownWord)}</p>}{searched('cantrips', plan.cantrips.options)}</>}
          </PickGroup>
        )}
        {!eachLevel && learnedGroups}
        {panel}
        {listPanel}
        {tip}
      </>
    ),
    hint: firstSpellsHint(plan, picks),
    busy,
    done: () => void done(),
    ...(onLater ? { later: () => void later() } : {}),
  };
}

/** "1–2 · Glimmer": the range first (cr-13). */
const rowName = (r: RollRow) => [r.range, r.result || r.spells.map((s) => s.name).join(', ')].filter(Boolean).join(': ');
