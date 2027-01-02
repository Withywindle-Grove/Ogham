import { useState } from 'react';
import './MagicTab.css';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { chooseSpells, firstSpellsOpen } from '../modules/characters/magicState.ts';
import { castingWordOf, magicTabView, type MagicTabViewRow } from '../modules/characters/magicTabView.ts';
import { magicChapter } from '../modules/characters/magicChapter.ts';
import { castKey } from '../modules/characters/magicState.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import { prepareView } from '../modules/characters/magicView.ts';
import { noPlayRow, slotsOf, type CharacterPlay } from '../modules/characters/playState.ts';
import { divinePowersOf, listedActivities, usesWords } from '../modules/characters/magicLists.ts';
import { powersGroupOf } from '../modules/characters/powers.ts';
import { toFinishOf } from '../modules/characters/creationGuide.ts';
import { NO_PICKS } from '../modules/characters/firstSpells.ts';
import { madeFreeform } from '../modules/characters/freeform.ts';
import { startCapital } from '../modules/characters/levelNames.ts';
import { picksAsPlayer } from '../modules/characters/pickOwed.ts';
import { ownerMayWriteSpellBook, spellsKnown } from '../modules/characters/spellBook.ts';
import { addToBook } from './addToBook.ts';
import { powerIconOf } from '../modules/library/magicTabFields.ts';
import { turnsAt } from '../modules/characters/turning.ts';
import { BookType } from '../ui/creation.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { PreparedSpells, type OwedRow, type PreparedSpell } from '../ui/PreparedSpells.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { characterFigures } from './fromSetting.ts';
import { ArcanaDivinitySheet } from './ArcanaDivinity.tsx';
import { PatronEntrySheet } from './PatronEntrySheet.tsx';
import type { ServedPatron } from './patronStandingRead.ts';
import { MagicKeptTiles, MagicTiles, type PatronToPick } from './MagicTiles.tsx';
import { saveChoice, usePlayNow } from './choiceSaves.ts';
import { SpellPicker } from './levelUpPickers.tsx';
import { spellListOwed } from './spellListOwed.ts';
import { useSpellListPick } from './SpellListPick.tsx';
import { spellsDone } from './spellsLeft.ts';
import { loadRolledSpells } from '../modules/characters/rolledSpells.ts';
import { saveToFinish } from './toFinish.ts';
import { NextRestSheet } from './NextRestSheet.tsx';
import { unreadCastWords, withheldBy, withheldCastWords } from './withheldWords.ts';
import { prepareSource, slotsToFill } from './PrepareScreen.tsx';
import { SpellBookSheet } from './SpellBookSheet.tsx';
import { SpellcastingBook } from './SpellcastingBook.tsx';
import { chooseAtOnce, nothingChosen } from './chooseWords.ts';
import { PowerSheet, SpellSheet } from './SpellSheet.tsx';
import { turningFor } from './turnUndead.tsx';
import { useCast } from './useCast.tsx';

/** The spell's sheet, in its own file since RC-6; read here by the pinned spell's block At hand. */
export { SpellSheet };
/** Cast and its one toast, in their own file since #1005; read here by the pinned spells and the light ring. */
export { castToastText, useCast } from './useCast.tsx';
import { registry } from './services.ts';
import { EntryPinStar } from './player/PlayerTraits.tsx';
import { useCastRisk } from './SpellRisk.tsx';
import { spellFacts } from './spellFacts.ts';

const lowerStart = (words: string) => words.charAt(0).toLowerCase() + words.slice(1);

type Figures = ReturnType<typeof characterFigures>;

// "Nothing ready"'s words and where a caster chooses: their own file (cs-10), kept exported from here for their readers.
export { CHOOSE_AT_ONCE, chooseAtOnce, chooseIn, NOTHING_CHOSEN, nothingChosen } from './chooseWords.ts';

/**
 * Next rest's line while the first spells are open (fsr-9; 46A, 46C): "Ready at once", with the slots a choice
 * could still fill: "Ready at once. 1 slot empty", "Ready at once. 2 slots empty".
 */
export const readyAtOnceLine = (empty: number) => (empty === 0 ? 'Ready at once' : `Ready at once. ${empty === 1 ? '1 slot' : `${empty} slots`} empty`);

/** Why Cast can't cast a spell with no casting left, the title and the line under it (MGT6; 104-B3). */
const NONE_LEFT = ['None left today.', 'It comes back after a night’s rest.'] as const;

/** Why Use can't use a power with none left: a day's or a rest's use as a spell's, any other in the pack's word. */
const noUsesLeft = (per: string | null) => (!per || ['day', 'rest'].includes(per.toLowerCase()) ? NONE_LEFT : (['None left.', `It comes back each ${per}.`] as const));

/**
 * Whether a character gets the Magic tab (dec-8 B; mp-20): a caster with spell slots, anything ready, (loop 9a,
 * spec magic-tab-read-and-cast, stories 35 and 36) a class that turns at the character's `level` (`turnsAt`), or a class
 * with powers and no slots from its first power (#1998, mgt-66). A caster of minor spells only (pp-13) and other kinds
 * of magic (a shrine's blessing) are left out. `choices`: the campaign's options.
 * `holdsRune`: it holds a rune of its class's second list, so it has the tab before its first pick too (#2521).
 * `kindredGives`: its kindred gives it a power, held or still to pick, so it has the tab whatever its class.
 */
export function hasSpells(figures: Pick<Figures, 'klass' | 'filled'>, play: Pick<CharacterPlay, 'prepared'> | null, level: number, choices: Readonly<Record<string, string>> = {}, holdsRune = false, kindredGives = false): boolean {
  const caster = !!figures.klass?.spellcasting && slotsOf(figures.filled).some((n) => n > 0);
  return caster || (play?.prepared.length ?? 0) > 0 || turnsAt(figures.klass, level) || powersGroupOf(figures.klass, level, choices, holdsRune) !== null || kindredGives;
}

/**
 * The Magic tab (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7, B3 and Q1 to Q5, approved 2026-12-24):
 * the portrait and one row of tiles (`MagicTiles`), then every prepared spell in one list (`PreparedSpells`), by level
 * and then in the order prepared. Cast acts at once, with no toast (mgt-21; Undo is the Log's); a spell with two ways
 * opens its pop-up to ask which. A grey row's Cast says why. A class with powers and no slots (#1998; 104-A8, Q17) has
 * its powers there, with Use, then its runes, to read (#2521). The GM's view of a player's tab is this same page.
 */
export function MagicTab({
  db,
  user,
  character,
  setting,
  figures,
  play: row,
  onChanged,
  lines,
  onCopied = onChanged,
  onPlayer,
  lightUnits = null,
  served,
  patronToPick = null,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  onChanged: () => void;
  /** The campaign's lines, for Copy a spell (`SpellBookSheet`): undefined off the store. */
  lines?: readonly InventoryLine[] | null | undefined;
  /** After a copied spell, or a failed one: what reads the character again. */
  onCopied?: () => void;
  /** The portrait's tap: the Player tab. */
  onPlayer: () => void;
  /** The campaign's time units, for the length of a light a cast starts (MG6); null: a cast lights nothing. */
  lightUnits?: TimeUnits | null;
  /** The caster's patron, its standing and what it withholds, as the screen read them (`useServedPatron`). */
  served: ServedPatron;
  /** Its patron still to pick (#2681): the tile in the patron's place. */
  patronToPick?: PatronToPick | null;
}) {
  // The choice as last saved, though the row read after that save isn't here yet (#1991); never one still on its way.
  const choiceOwner = { db, userId: user.id, campaignId: character.campaignId, characterId: character.id };
  const play = usePlayNow(choiceOwner, row, false);
  const [open, setOpen] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [sheet, setSheet] = useState<null | { kind: 'rules'; at: string | null } | { kind: 'book' } | { kind: 'patron'; patron: Patron } | { kind: 'arcana' | 'divinity' }>(null);
  const slots = slotsOf(figures.filled);
  const caster = !!figures.klass?.spellcasting && slots.some((n) => n > 0);
  // A spell's facts as the class reads them, shared with Prepare (`spellFacts`: the list's own range or duration, its
  // level words, lv-1; a spell whose pack is gone named as the log names it).
  const facts = spellFacts(setting, figures, character);
  // The first spells open (fsr-1): Next rest's line counts the slots a choice could fill, as Prepare's foot does (fsr-9).
  const atOnce = firstSpellsOpen(play);
  const source = prepareSource(setting, figures, character);
  const restLine = atOnce
    ? readyAtOnceLine(slotsToFill(prepareView(play, slots, source.candidates, facts.packSpells, { wholeList: source.wholeList, cantrips: source.cantrips?.group ?? null })))
    : null;
  // The class's keys as `spellFacts` reads them, for a spell field that differs by class.
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const casting: unknown = figures.klass?.spellcasting;
  const listId = typeof casting === 'object' && casting !== null && 'listId' in casting && typeof casting.listId === 'string' ? casting.listId : '';
  const classKeys = [character.classRef ?? '', listId].filter(Boolean);
  // Turn the undead (RC-9): the class's turning at the character's level (RC-2's reader), a row of Divinity.
  const turning = turningFor(setting, figures, character.level);
  const patrons = setting.all.filter((e) => e.kind === 'patron');
  const { standing, setStanding } = served;
  // What Arcana or Divinity lists of the packs' downtime: by the class, or by its own word for its magic.
  const activities = listedActivities(setting, { classIds: idsOfRef(setting.all, 'class', character.classRef), castingType: castingWordOf(figures.klass) }, denominationsOf(setting.rulesSets));
  const { kind, tiles, rows } = magicTabView({
    klass: figures.klass,
    filled: figures.filled,
    play,
    packSpells: facts.packSpells,
    cantrips: source.cantrips,
    kindred: source.kindred.held,
    spellBook: character.spellBooks ?? character.spellBook,
    creation: character.creation,
    patrons,
    standing,
    spellData: (spell) => entryByRef(spells, 'spell', spell)?.data ?? null,
    classKeys,
    turns: turning !== null,
    activities: activities.length > 0,
    picksPatron: patronToPick !== null,
  });
  const choiceOf = (row: MagicTabViewRow) => facts.choiceOf(row.spell, row.level, row.inPack);
  // A spell memorised its reversed way is a row of its own (MP-2), keyed apart from its normal way's (`castKey`).
  const keyOf = (row: MagicTabViewRow) => castKey(row.level, row.spell, !!row.reversed);
  const rowOf = new Map(rows.map((r) => [keyOf(r), r]));
  const shown = open ? rowOf.get(open) : undefined;
  const chapter = magicChapter(setting.packs, setting.all);
  const toast = useToast();

  // Same as today turned on again (84-R1): the choice is dropped, so the next rest brings back today's spells. Logged
  // with Undo in the log, and no toast (an on/off control, 06 Toasts).
  async function sameAsToday() {
    const { result, quiet } = await saveChoice(choiceOwner, row, null, (signal) => runCommand(registry, db, user, chooseSpells, { character, chosen: null, slots }, { signal }));
    if (quiet) return;
    if (!result.ok) toast({ text: result.message, error: true });
    onChanged();
  }

  const risk = useCastRisk(db, setting, character.id);
  const blocked = useBlockedSheet();
  const castSpellNow = useCast({ db, user, character, play, onChanged, facts, lightUnits, explain: blocked.explain });
  const patron = tiles.find((t) => t.kind === 'patron')?.patron ?? null;
  /** A blocked Cast answers from the tapped button (hard rule 10); in the spell's pop-up it names the spell first. */
  function sayWhy(row: MagicTabViewRow, named: boolean) {
    if (row.blocked === 'unread' && standing === null) served.again();
    const [title, why] = row.blocked === 'withheld' ? withheldCastWords(setting, patron, row.level) : row.blocked === 'unread' ? unreadCastWords(setting, patron, standing) : row.power ? noUsesLeft(row.power.per) : NONE_LEFT;
    if (named) blocked.explain(`Can't ${row.power ? 'use' : 'cast'} ${choiceOf(row).name}`, `${title} ${why}`, tappedButton());
    else blocked.explain(title, why, tappedButton());
  }
  function cast(row: MagicTabViewRow, reversed = false) {
    setOpen(null);
    // The database reads a power's limit from the pack; it takes one from the device at level 0 alone (#1002).
    if (row.power) return void castSpellNow(row.spell, row.level, choiceOf(row).name, row.level === 0 ? (row.usesPerDay ?? null) : null);
    // The reversed way is cast under its own name (RC-7); the casting spent is the spell's own. A spell memorised its
    // reversed way (MP-3, story 11) is cast that way, never asked again.
    const way = reversed || row.reversed ? facts.reversedOf(choiceOf(row)) : null;
    const name = way ? way.name || `${choiceOf(row).name}, reversed` : choiceOf(row).name;
    // An always-ready glimmer's uses a day go with the cast (MG3, SB-5): the database can't read the pack.
    void castSpellNow(row.spell, row.level, name, row.usesPerDay ?? null, !!way, !!row.reversed);
  }
  // A reversible spell whose way is chosen at the cast (G-250, `reverseAt: "cast"`) asks which way first, on its sheet
  // (84-F1): its row's Cast opens the sheet rather than casting.
  const asksWay = (row: MagicTabViewRow) => row.inPack && facts.reverseOf(row.spell)?.at === 'cast';
  const starOf = (key: string) => {
    const row = rowOf.get(key);
    return row ? <EntryPinStar db={db} user={user} character={character} name={choiceOf(row).name} kind="spell" pinKey={row.spell} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} named plain /> : null;
  };
  // The power the kindred still owes: picked by who may write the book, as at creation (`setSpellBook`), and by the player
  // of a character in play (`pickOwed`, #2803), unless it was made by hand: the database owes that one nothing.
  const { owed } = source.kindred;
  const holder = { ...character, toFinish: toFinishOf(character.creation) };
  const mayPick = !character.archived && (isGm(user, character.campaignId) || ownerMayWriteSpellBook(holder) || (picksAsPlayer(user, character) && !madeFreeform(character.creation)));
  function pickKindred() {
    if (mayPick) setPicking(true);
    else if (character.archived) blocked.explain(`${character.name} is archived`, 'Restore the character to change it.', tappedButton());
    else blocked.explain('Ask your GM', `${character.name} is approved, so only your GM can pick the ${owed?.one ?? 'power'} now.`, tappedButton());
  }
  async function savePick(picked: readonly string[]) {
    setPicking(false);
    if (picked.length === 0) return;
    const book = [...spellsKnown(character.spellBook), ...picked];
    const result = await addToBook(db, user, holder, character.spellBook, picked);
    // The step put off at creation is done when this was the last pick it asked for.
    const rolled = result.ok && holder.toFinish.includes('spells') ? await loadRolledSpells(db, character.id) : null;
    const done = rolled && spellsDone(setting, { ...character, spellBook: book }, rolled) ? await saveToFinish(db, user, character, 'spells', false) : result;
    if (!done.ok) toast({ text: done.message, error: true });
    // The book is on the character, not on its play row.
    onCopied();
  }
  // The class's lists while none is picked (#2575). Before approval creation's First spells asks for it.
  const lists = character.approval === 'approved' ? spellListOwed(setting, character) : null;
  const listPick = useSpellListPick({ db, user, character, onSet: onCopied }, lists, blocked.explain);
  const toPick: OwedRow[] = [
    ...(owed ? [{ key: 'kindred', title: `No ${owed.one} yet`, line: 'From your kindred', label: `Pick ${owed.one}`, quiet: !mayPick, onPick: pickKindred }] : []),
    ...(lists ? [{ key: 'list', title: 'No spell list yet', line: lists.lists.map((l) => l.name).join(' or '), label: 'Pick a spell list', quiet: !listPick.may || character.archived, onPick: listPick.tap }] : []),
  ];
  const listed = (row: MagicTabViewRow): PreparedSpell => {
    const choice = choiceOf(row);
    if (row.power) {
      // A rune with no words says nothing of its limit: the app doesn't know it, so never "at will" (#2521).
      const uses = row.power.words ?? (row.power.rune ? '' : row.power.per === null ? 'at will' : lowerStart(usesWords({ count: row.times, per: row.power.per })));
      return { key: keyOf(row), name: choice.name, line: [facts.powerLine(row.level, row.power.rune, row.power.list), uses, facts.lineOf(choice)].filter(Boolean).join(', '), embers: row.embers, blocked: row.blocked !== null, power: powerIconOf(choice.entry?.data ?? {}) };
    }
    // The way memorised (MP-3, story 10), or the other way of a spell whose way is chosen at the cast (104-A2).
    const way = row.reversed ? `⇄ memorised as ${facts.reversedOf(choice)?.name || `${choice.name}, reversed`}` : row.reverse?.at === 'cast' && row.reverse.name ? `⇄ or ${row.reverse.name}` : '';
    // Commas for the drawn middle dots (06, words rule 11).
    const line = [facts.levelLine(row.level), row.always && !row.usesPerDay ? 'at will' : '', row.blocked === 'withheld' ? withheldBy(setting, patron) : '', way, facts.lineOf(choice), source.replaced.has(row.spell) ? 'until your next rest' : ''].filter(Boolean).join(', ');
    return { key: keyOf(row), name: choice.name, line, embers: row.embers, blocked: row.blocked !== null && row.blocked !== 'unread' };
  };

  return (
    <>
      {/* The tab's own surface is in the book's faces (the lead's rule under pq-1; po-3's type-only scope replaces
          BookType when it lands). Prepare is a full screen with its own book scope. */}
      <BookType>
        <div className="magic-tab">
          <MagicTiles
            db={db}
            character={character}
            kind={kind}
            tiles={tiles}
            words={setting}
            onPlayer={onPlayer}
            onRest={() => setPreparing(true)}
            onBooks={() => setSheet({ kind: 'book' })}
            onPatron={(served) => setSheet({ kind: 'patron', patron: served })}
            pick={patronToPick}
            onArcana={() => setSheet({ kind: 'arcana' })}
            onDivinity={() => setSheet({ kind: 'divinity' })}
            onSpellcasting={() => setSheet({ kind: 'rules', at: null })}
          />
          <MagicKeptTiles tiles={tiles} restLine={restLine} onRest={() => setPreparing(true)} onSameAsToday={() => void sameAsToday()} />
          <section aria-labelledby="magic-spells">
            {/* No title on screen (104-A1); the heading stays for a screen reader. */}
            <h2 id="magic-spells" className="visually-hidden">
              Spells
            </h2>
            {rows.length === 0 && !lists && (caster || !owed) && (
              <RowList>
                {/* Frame 04's sentence, only while nothing is chosen, so its first half holds (a choice waiting for
                    the rest says "Nothing ready" alone). */}
                <ListRow title="Nothing ready" {...(caster && atOnce ? { sub: chooseAtOnce(kind) } : caster && !(play.chosen?.length) ? { sub: nothingChosen(kind) } : {})} />
              </RowList>
            )}
            {(rows.length > 0 || toPick.length > 0) && (
              <PreparedSpells
                spells={rows.map(listed)}
                owed={toPick}
                kind={kind}
                star={starOf}
                onOpen={setOpen}
                onCast={(key) => {
                  const row = rowOf.get(key)!;
                  if (row.blocked) sayWhy(row, false);
                  else if (asksWay(row)) setOpen(key);
                  else cast(row);
                }}
              />
            )}
          </section>
        </div>
        {shown?.power && (
          // The power opened (104-A8, 2).
          <PowerSheet
            power={{
              name: choiceOf(shown).name,
              icon: powerIconOf(choiceOf(shown).entry?.data ?? {}),
              facts: facts.linesOf(choiceOf(shown)).map((f) => (f.label === 'Duration' ? { ...f, label: 'Lasts' } : f)),
              ...facts.describe(choiceOf(shown)),
            }}
            uses={shown.embers ? { left: shown.left, times: shown.times } : null}
            star={<EntryPinStar db={db} user={user} character={character} name={choiceOf(shown).name} kind="spell" pinKey={shown.spell} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} plain />}
            onUse={() => (shown.blocked ? sayWhy(shown, true) : cast(shown))}
            onClose={() => setOpen(null)}
          />
        )}
        {shown && !shown.power && (
          // The spell opened (104-B1): its embers beside the name (none at will), Cast at its foot.
          <SpellSheet
            db={db}
            user={user}
            character={character}
            play={play}
            facts={facts}
            choice={choiceOf(shown)}
            spell={shown.spell}
            cast={{ kind, castings: shown.embers ? { left: shown.left, times: shown.times } : null, onCast: (reversed) => (shown.blocked ? sayWhy(shown, true) : cast(shown, reversed)), risk }}
            memorisedReversed={!!shown.reversed}
            onClose={() => setOpen(null)}
            onChanged={onChanged}
            staysReady={shown.always}
          />
        )}
        {picking && owed && <SpellPicker title={startCapital(owed.one)} plan={owed.plan} start={NO_PICKS} level={character.level} tables={setting.all} onDone={(book) => void savePick(book)} onClose={() => setPicking(false)} />}
        {listPick.popUp}
      </BookType>
      {/* Memorise (MP-3, 84-C1) for an arcane caster (`castingType: "arcane"`, mt-2), Pray (MP-4, 84-D1) for a divine
          one; a caster whose class names no casting kind keeps Prepare. Before the sheets it opens (Magic rules, Spell
          book), so they stand over it. */}
      {preparing && (
        <NextRestSheet
          kind={kind}
          chapter={chapter}
          onRulesAt={(at) => setSheet({ kind: 'rules', at })}
          onSpellbook={() => setSheet({ kind: 'book' })}
          {...{ db, user, character, setting, figures, play, onChanged }}
          onClose={() => setPreparing(false)}
        />
      )}
      {sheet?.kind === 'rules' && (
        <SpellcastingBook {...{ db, user, character, setting, figures, play, chapter, onChanged }} ready={rows.map((r) => r.spell)} at={sheet.at} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'book' && (
        <SpellBookSheet db={db} user={user} character={character} setting={setting} figures={figures} play={play} lines={lines} onChanged={onChanged} onCopied={onCopied} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'patron' && (
        <PatronEntrySheet {...{ db, user, character, setting, figures, play, chapter, slots, standing, onChanged }} patron={sheet.patron} onRead={setStanding} onClose={() => setSheet(null)} />
      )}
      {(sheet?.kind === 'arcana' || sheet?.kind === 'divinity') && (
        <ArcanaDivinitySheet
          {...{ db, user, setting, character, play, onChanged }}
          kind={sheet.kind}
          turning={sheet.kind === 'divinity' ? turning : null}
          powers={sheet.kind === 'divinity' ? divinePowersOf(figures.klass, character.level, turning?.name ?? null) : []}
          // An arcane caster's are in Arcana, though they turn too and so have Divinity.
          activities={sheet.kind === 'divinity' && kind === 'arcane' ? [] : activities}
          onClose={() => setSheet(null)}
        />
      )}
      {blocked.sheet}
    </>
  );
}
