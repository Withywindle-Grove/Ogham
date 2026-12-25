import { useState } from 'react';
import './MagicTab.css';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { castClosesFirstSpells, castSpell, chooseSpells, firstSpellsOpen, uncastSpell } from '../modules/characters/magicState.ts';
import { castingKindOf, magicTabView } from '../modules/characters/magicTabView.ts';
import { magicChapter, chapterSection } from '../modules/characters/magicChapter.ts';
import { castKey } from '../modules/characters/magicState.ts';
import { savesOf } from '../modules/characters/play.ts';
import { leftWords, lightState, secondsLeft } from '../modules/expedition/lightPlay.ts';
import { saveShortLine } from '../modules/library/rolls.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import { magicTabLevels, prepareView, type MagicTabRow } from '../modules/characters/magicView.ts';
import { noPlayRow, slotsOf, type CharacterPlay } from '../modules/characters/playState.ts';
import { turnsAt } from '../modules/characters/turning.ts';
import { BookType } from '../ui/creation.tsx';
import { MAGIC_FOLD } from '../ui/MagicBlock.tsx';
import { ListRow, RowList, SpellLevel, type ReadySpellRow } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { CastLight } from '../modules/expedition/spellLight.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { characterFigures } from './fromSetting.ts';
import type { CharacterLightView } from './LightSection.tsx';
import { SaveSheet, saveSheetInput, savedFigure } from './FigureSheets.tsx';
import { PatronEntrySheet } from './PatronEntrySheet.tsx';
import { PatronPopUp } from './GmPatronParts.tsx';
import { useServesStanding } from './patronStandingRead.ts';
import { MagicHead, MagicTiles, type Running } from './MagicTiles.tsx';
import { saveChoice, usePlayNow } from './choiceSaves.ts';
import { NextRestSheet } from './NextRestSheet.tsx';
import { prepareSource, slotsToFill } from './PrepareScreen.tsx';
import { SpellBookSheet } from './SpellBookSheet.tsx';
import { SpellcastingBook } from './SpellcastingBook.tsx';
import { chooseAtOnce, nothingChosen } from './chooseWords.ts';
import { SpellSheet } from './SpellSheet.tsx';
import { turningFor, TurnSheet } from './turnUndead.tsx';

/** The spell's sheet, in its own file since RC-6; read here by the pinned spell's block At hand. */
export { SpellSheet };
import { registry } from './services.ts';
import { EntryPinStar } from './player/PlayerTraits.tsx';
import { spellFacts } from './spellFacts.ts';

type Figures = ReturnType<typeof characterFigures>;

// "Nothing ready"'s words and where a caster chooses: their own file (cs-10), kept exported from here for their readers.
export { CHOOSE_AT_ONCE, chooseAtOnce, chooseIn, NOTHING_CHOSEN, nothingChosen } from './chooseWords.ts';

/**
 * Next rest's line while the first spells are open (fsr-9; 46A, 46C): "Ready at once", with the slots a choice
 * could still fill: "Ready at once. 1 slot empty", "Ready at once. 2 slots empty".
 */
export const readyAtOnceLine = (empty: number) => (empty === 0 ? 'Ready at once' : `Ready at once. ${empty === 1 ? '1 slot' : `${empty} slots`} empty`);

/** Why Cast can't cast a spell with no casting left (specs/magic-tab.md, MGT6). */
const NONE_LEFT = 'None left today. It comes back after a night’s rest.';

/** The sentence the toast gains on the cast that closes the first spells (fsr-8; 46C): "Mire lamp cast. From now, …". */
export const castToastText = (name: string, closesFirstSpells: boolean) =>
  closesFirstSpells ? `${name} cast. From now, what you choose is ready after you rest.` : `${name} cast`;

/**
 * Cast, as the Magic tab casts (mp-6, fsr-8): spends one casting of `spell` at `level` at once. The spell's embers show
 * it, so no toast (page 92 part 2, 92-7) and Undo is the log's; the cast that closes the first spells changes what is
 * ready after a rest, a change elsewhere, so its warning toast with Undo stays (`castToastText`). Shared by the tab's
 * rows and sheet and the pinned spell's block At hand (Player sitting piece 2), so the two places agree. `explain`: the
 * caller's pop-up (`useBlockedSheet`), so an error back while the tapped Cast is on screen is its pop-up (92-8); left
 * out, the error toast.
 */
export function useCast({
  db,
  user,
  character,
  play,
  onChanged,
  lightOf,
  explain,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  onChanged: () => void;
  explain?: (title: string, why: string, button?: Element | null) => void;
  /** The light a cast of the spell starts (MG6, SB-8: `spellFacts`' `lightOf`), or null; left out, a cast lights nothing. */
  lightOf?: ((spell: string) => CastLight | null) | undefined;
}) {
  const toast = useToast();
  async function uncast(spell: string, level: number, name: string, usesPerDay: number | null, memorised: boolean) {
    const result = await runCommand(registry, db, user, uncastSpell, { character, spell, level, name, usesPerDay, ...(memorised ? { reversed: true } : {}) });
    if (!result.ok) return toast({ text: result.message, error: true });
    onChanged();
  }
  /**
   * `usesPerDay`: an always-ready glimmer's uses a day (MG3, SB-5), passed to the database with the cast; else null.
   * `reversed`: the spell is cast its reversed way (RC-7): `name` is then the reversed name, and it lights nothing (07,
   * a spell that brings light: the reversed form lights nothing). `memorised`: that way was memorised (MP-3,
   * `reverseAt: "memorise"`), so the casting spent is the reversed entry's own (`castKey`'s "~").
   */
  return async function cast(spell: string, level: number, name: string, usesPerDay: number | null = null, reversed = false, memorised = false) {
    // The cast that closes the first spells says so, once (fsr-8): read before it, as the screen last read the play row.
    // An always-ready glimmer's cast closes nothing, so says nothing (sitting C, M3).
    const closes = castClosesFirstSpells(play, spell, level, memorised);
    // A spell that brings light lights the caster's light with the cast (MG6); its Undo gives the light before back.
    const light = reversed ? null : (lightOf?.(spell) ?? null);
    const button = tappedButton();
    const result = await runCommand(registry, db, user, castSpell, { character, spell, level, name, usesPerDay, light, ...(memorised ? { reversed: true } : {}) });
    if (!result.ok) return explain ? sayFailed(explain, toast, result.message, button) : toast({ text: result.message, error: true });
    onChanged();
    if (closes) toast({ text: castToastText(name, closes), onUndo: () => void uncast(spell, level, name, usesPerDay, memorised) });
  };
}

/**
 * Whether a character gets the Magic tab (dec-8 B; mp-20): a caster with spell slots, anything ready, or (loop 9a,
 * spec magic-tab-read-and-cast, stories 35 and 36) a class that turns at the character's `level` (`turnsAt`). Other
 * kinds of magic (a kindred's glamours, a shrine's blessing) are left out (docs/plans/dec-8-magic-first-cut.md).
 */
export function hasSpells(figures: Pick<Figures, 'klass' | 'filled'>, play: Pick<CharacterPlay, 'prepared'> | null, level: number): boolean {
  const caster = !!figures.klass?.spellcasting && slotsOf(figures.filled).some((n) => n > 0);
  return caster || (play?.prepared.length ?? 0) > 0 || turnsAt(figures.klass, level);
}

/**
 * The Magic tab (loop 9a, RC-6 #984; spec magic-tab-read-and-cast, The bento and The spells in memory; page 84, frames
 * 84-A1, 84-B1, 84-P1, approved 2026-12-10). Two columns from a tablet's width: at the left the bento (`MagicTiles`:
 * In memory today, Next rest with Memorise or Pray, Spell book or Serves, Casting, Running now, then Magic rules and
 * Spell lists), its top level with the first spell level at the right; at the right the spells ready today by level
 * (`magicTabLevels`), a row a spell with its pin star, its embers, its other way and Cast. On a phone the bento goes two
 * across, then the spells (84-P1). Cast spends one casting at once, with no toast (the embers show it; Undo in the log; page 92 part 2, 92-7); a reversible spell
 * chosen at the cast asks which way on its sheet (84-F1); one memorised its reversed way says so and casts that way
 * (MP-3). Next rest's button opens Memorise for an arcane caster (MP-3, 84-C1), Pray for a divine one (MP-4, 84-D1). A turner gets Turn the undead after Running now (RC-9, 84-B1), a turner with no
 * spells that tile alone beside the rule buttons. Above both columns the head (`MagicHead`, 84-Q1 to 84-Q4): the caster chip and the
 * class line; the Menu bar keeps its title (mpd-1).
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
  lightUnits = null,
  light = null,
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
  /** The campaign's time units, for the length of a light a cast starts (MG6); null: a cast lights nothing. */
  lightUnits?: TimeUnits | null;
  /** The character's light (Running now, sitting B, B1: a lit light a cast started); null: nothing runs. */
  light?: Pick<CharacterLightView, 'light' | 'now' | 'unitOf'> | null;
}) {
  // The choice as last saved, though the row read after that save isn't here yet (#1991); never one still on its way.
  const choiceOwner = { db, userId: user.id, campaignId: character.campaignId, characterId: character.id };
  const play = usePlayNow(choiceOwner, row, false);
  const [open, setOpen] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [sheet, setSheet] = useState<null | { kind: 'rules'; at: string | null } | { kind: 'lists' } | { kind: 'book' } | { kind: 'patron' | 'patronEntry'; patron: Patron } | { kind: 'save' } | { kind: 'turn' }>(null);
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
  // The cantrip group first (MG2; mg-2, mg-10): always ready lists the book's, at will; prepared, the chosen ones.
  const levels = magicTabLevels(play, slots, facts.packSpells, source.cantrips);
  const choiceOf = (row: MagicTabRow) => facts.choiceOf(row.spell, row.level, row.inPack);
  const headingsOf = (row: MagicTabRow) => facts.headingsOf(choiceOf(row));
  // A spell memorised its reversed way is a row of its own (MP-2), keyed apart from its normal way's (`castKey`).
  const keyOf = (row: MagicTabRow) => castKey(row.level, row.spell, !!row.reversed);
  const rows = levels.flatMap((l) => l.rows);
  const shown = open ? rows.find((r) => keyOf(r) === open) : undefined;

  // The bento's data (RC-1's view model): the tiles in page 84's order. The class's keys as `spellFacts` reads them.
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const casting: unknown = figures.klass?.spellcasting;
  const listId = typeof casting === 'object' && casting !== null && 'listId' in casting && typeof casting.listId === 'string' ? casting.listId : '';
  const classKeys = [character.classRef ?? '', listId].filter(Boolean);
  // Turn the undead (RC-9; 84-B1): the class's turning at the character's level (RC-2's reader), else no tile.
  const turning = turningFor(setting, figures, character.level);
  const view = magicTabView({
    klass: figures.klass,
    filled: figures.filled,
    play,
    packSpells: facts.packSpells,
    cantrips: source.cantrips,
    spellBook: character.spellBook,
    creation: character.creation,
    patrons: setting.all.filter((e) => e.kind === 'patron'),
    saves: savesOf(figures.filled, setting.rulesSets, figures.notes),
    spellData: (spell) => entryByRef(spells, 'spell', spell)?.data ?? null,
    classKeys,
    turning,
  });
  // A turner with no spells (RC-2): no spell tiles, only Turn the undead and the rule buttons.
  const tiles = caster || rows.length > 0 ? view.tiles : view.tiles.filter((t) => t.kind === 'turnUndead');
  const chapter = magicChapter(setting.packs, setting.all);
  // The Serves tile's mask (MP-5; 84-N1): the standing, read only where the tile shows.
  const [standing, setStanding] = useServesStanding(db, character.id, tiles.some((t) => t.kind === 'serves'));
  const toast = useToast();

  // Spell save (F-078; 84-R1, 84-R3): the save against spells as its Save tile counts it on the Player tab (its working,
  // pp-24), its roll in short on the tile, and its own sheet behind the ⓘ (`SaveSheet`, the same inputs).
  const saveTile = view.tiles.find((t) => t.kind === 'spellSave');
  const saveSheet = saveTile ? saveSheetInput(setting, character, figures) : null;
  const saveValue = saveTile && saveSheet ? savedFigure(saveTile.save, saveSheet.working) : '';
  const saveLine = saveTile ? saveShortLine(setting.rulesSets, saveValue) : null;

  // Same as today turned on again (84-R1): the choice is dropped, so the next rest brings back today's spells. Logged
  // with Undo in the log, and no toast (an on/off control, 06 Toasts).
  async function sameAsToday() {
    const { result, quiet } = await saveChoice(choiceOwner, row, null, (signal) => runCommand(registry, db, user, chooseSpells, { character, chosen: null, slots }, { signal }));
    if (quiet) return;
    if (!result.ok) toast({ text: result.message, error: true });
    onChanged();
  }

  const blocked = useBlockedSheet();
  const castSpellNow = useCast({ db, user, character, play, onChanged, lightOf: lightUnits ? (spell) => facts.lightOf(spell, lightUnits) : undefined, explain: blocked.explain });
  function cast(row: MagicTabRow, reversed = false) {
    // None left: Cast in the spell's pop-up stays a button and says why (hard rule 10; the words of MGT6).
    if (!row.offersCast) return blocked.explain(`Can't cast ${choiceOf(row).name}`, NONE_LEFT, tappedButton());
    setOpen(null);
    // The reversed way is cast under its own name (RC-7); the casting spent is the spell's own. A spell memorised its
    // reversed way (MP-3, story 11) is cast that way, never asked again.
    const way = reversed || row.reversed ? facts.reversedOf(choiceOf(row)) : null;
    const name = way ? way.name || `${choiceOf(row).name}, reversed` : choiceOf(row).name;
    // An always-ready glimmer's uses a day go with the cast (MG3, SB-5): the database can't read the pack.
    void castSpellNow(row.spell, row.level, name, row.usesPerDay ?? null, !!way, !!row.reversed);
  }
  // A reversible spell whose way is chosen at the cast (G-250, `reverseAt: "cast"`) asks which way first, on its sheet
  // (84-F1): its row's Cast opens the sheet rather than casting.
  const asksWay = (row: MagicTabRow) => row.inPack && facts.reverseOf(row.spell)?.at === 'cast';
  // An always-ready group's spells never leave the memory (mg-2, mg-10): the sheet's Notice doesn't say they do.
  const alwaysReady = new Set(levels.filter((l) => l.group === 'always').flatMap((l) => l.rows.map(keyOf)));

  // Running now (sitting B, B1): the lit light a cast started, its name and time left; a tap opens the spell's sheet.
  const lit = light?.light && light.light !== 'error' ? light.light : null;
  const runningRow = lit?.spellId ? rows.find((r) => r.spell === lit.spellId) : undefined;
  const litState = light && lit?.spellId ? lightState(lit, light.now) : 'unlit';
  const running: Running | null =
    light && lit && litState !== 'unlit' && litState !== 'out'
      ? { name: lit.name, left: leftWords(secondsLeft(lit, light.now), light.unitOf(lit.typeId)), onOpen: runningRow ? () => setOpen(keyOf(runningRow)) : null }
      : null;

  // The embers' colour, the caster chip's (mt-25; 84-M); the pin star at a row's start (mt-38 finding 5; 84-A1).
  const kind = castingKindOf(figures.klass);
  const byRowKey = new Map(rows.map((r) => [keyOf(r), r]));
  const starOf = (key: string) => {
    const row = byRowKey.get(key);
    return row ? <EntryPinStar db={db} user={user} character={character} name={choiceOf(row).name} kind="spell" pinKey={row.spell} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} named /> : null;
  };
  const readyRow = (row: MagicTabRow): ReadySpellRow => {
    const choice = choiceOf(row);
    const headings = headingsOf(row);
    const fact = (label: string) => headings.find((h) => h.label === label)?.text ?? '';
    const reverse = row.inPack ? facts.reverseOf(row.spell) : null;
    // The way memorised (MP-3, story 10): "⇄ memorised as Make fear" first on the row's line.
    const memorisedAs = row.reversed ? `⇄ memorised as ${facts.reversedOf(choice)?.name || `${choice.name}, reversed`}` : '';
    const line = [memorisedAs, fact('Duration'), fact('Range')].filter(Boolean).join(', ');
    return { key: keyOf(row), name: choice.name, ...(line ? { line } : {}), times: row.times, left: row.left, ...(row.usesPerDay ? { usesADay: true } : {}), ...(reverse ? { reverse } : {}) };
  };

  return (
    <>
      {/* The tab's own surface is in the book's faces (the lead's rule under pq-1; po-3's type-only scope replaces
          BookType when it lands). Prepare is a full screen with its own book scope. */}
      <BookType>
        <div className="magic-tab">
          <MagicHead kind={kind} className={entryByRef(setting.all, 'class', character.classRef)?.name ?? null} level={character.level} />
          <MagicTiles
            tiles={tiles}
            kind={kind}
            levelTitle={facts.levelTitle}
            restLine={restLine}
            running={running}
            onRest={caster ? () => setPreparing(true) : null}
            onSameAsToday={() => void sameAsToday()}
            onBook={() => setSheet({ kind: 'book' })}
            spellSave={{ line: saveLine ? { die: saveLine.sides, words: saveLine.words } : null, value: saveValue }}
            onSpellSave={() => setSheet({ kind: 'save' })}
            onServes={(patron) => setSheet({ kind: 'patron', patron })}
            serves={standing ? { favoured: standing.favoured, setting } : null}
            onRules={() => setSheet({ kind: 'rules', at: null })}
            onLists={() => setSheet({ kind: 'lists' })}
            onTurn={() => setSheet({ kind: 'turn' })}
          />
          <section className="magic-tab__spells" aria-labelledby="magic-spells">
            {/* No screen title (mt-2, 84-A1): the levels head the column; the heading stays for a screen reader. */}
            <h2 id="magic-spells" className="visually-hidden">
              Spells
            </h2>
            {levels.length === 0 ? (
              <RowList>
                {/* Frame 04's sentence, only while nothing is chosen, so its first half holds (a choice waiting for
                    the rest says "Nothing ready" alone). */}
                <ListRow title="Nothing ready" {...(caster && atOnce ? { sub: chooseAtOnce(kind) } : caster && !(play.chosen?.length) ? { sub: nothingChosen(kind) } : {})} />
              </RowList>
            ) : (
              levels.map((l) => {
                const byKey = new Map(l.rows.map((r) => [keyOf(r), r]));
                return (
                  <SpellLevel
                    key={l.level}
                    level={l.level}
                    title={facts.levelTitle(l.level)}
                    slots={l.slots}
                    atWill={l.group === 'always' && l.slots === 0}
                    fold={MAGIC_FOLD}
                    kind={kind}
                    star={starOf}
                    titleHidden
                    spells={l.rows.map(readyRow)}
                    onOpen={setOpen}
                    onCast={(key) => {
                      const row = byKey.get(key);
                      if (row && asksWay(row)) setOpen(key);
                      else if (row) cast(row);
                    }}
                  />
                );
              })
            )}
          </section>
        </div>
        {shown && (
          // The spell opened (104-B1): its embers beside the name (none at will), Cast at its foot.
          <SpellSheet
            db={db}
            user={user}
            character={character}
            play={play}
            facts={facts}
            choice={choiceOf(shown)}
            spell={shown.spell}
            cast={{ kind, castings: alwaysReady.has(keyOf(shown)) && !shown.usesPerDay ? null : { left: shown.left, times: shown.times }, onCast: (reversed) => cast(shown, reversed) }}
            memorisedReversed={!!shown.reversed}
            onClose={() => setOpen(null)}
            onChanged={onChanged}
            staysReady={alwaysReady.has(keyOf(shown))}
          />
        )}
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
      {(sheet?.kind === 'rules' || sheet?.kind === 'lists') && (
        <SpellcastingBook {...{ db, user, character, setting, figures, play, chapter, onChanged }} ready={rows.map((r) => r.spell)} at={sheet.kind === 'lists' ? 'lists' : { section: sheet.at }} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'book' && (
        <SpellBookSheet db={db} user={user} character={character} setting={setting} figures={figures} play={play} lines={lines} onChanged={onChanged} onCopied={onCopied} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'save' && saveTile && saveSheet && <SaveSheet save={saveTile.save} {...saveSheet} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'patron' && (
        <PatronPopUp db={db} user={user} slots={slots} character={character} setting={setting} patron={sheet.patron} onRead={setStanding} onFullEntry={() => setSheet({ kind: 'patronEntry', patron: sheet.patron })} onRules={chapter.length > 0 ? () => setSheet({ kind: 'rules', at: chapterSection(chapter, 'disfavour') }) : null} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'patronEntry' && <PatronEntrySheet patron={sheet.patron} setting={setting} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'turn' && turning && <TurnSheet {...{ db, user, setting, character, play, turning, onChanged }} onClose={() => setSheet(null)} />}
      {blocked.sheet}
    </>
  );
}
