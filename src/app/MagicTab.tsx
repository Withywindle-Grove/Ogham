import { useState } from 'react';
import './MagicTab.css';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { castClosesFirstSpells, castSpell, chooseSpells, firstSpellsOpen, uncastSpell } from '../modules/characters/magicState.ts';
import { castingKindOf, magicTabView, type MagicTabViewRow } from '../modules/characters/magicTabView.ts';
import { magicChapter } from '../modules/characters/magicChapter.ts';
import { castKey } from '../modules/characters/magicState.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';
import { patronOf, type Patron } from '../modules/characters/patrons.ts';
import { prepareView } from '../modules/characters/magicView.ts';
import { noPlayRow, slotsOf, type CharacterPlay } from '../modules/characters/playState.ts';
import { divinePowersOf, listedActivities } from '../modules/characters/magicLists.ts';
import { turnsAt } from '../modules/characters/turning.ts';
import { BookType } from '../ui/creation.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { PreparedSpells, type PreparedSpell } from '../ui/PreparedSpells.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { patronWordsOf } from '../modules/library/magicTabFields.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import type { CastLight } from '../modules/expedition/spellLight.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { characterFigures } from './fromSetting.ts';
import { ArcanaDivinitySheet } from './ArcanaDivinity.tsx';
import { PatronEntrySheet } from './PatronEntrySheet.tsx';
import { useServesStanding } from './patronStandingRead.ts';
import { MagicKeptTiles, MagicTiles } from './MagicTiles.tsx';
import { saveChoice, usePlayNow } from './choiceSaves.ts';
import { NextRestSheet } from './NextRestSheet.tsx';
import { patronInSentence } from './PrayScreen.tsx';
import { prepareSource, slotsToFill } from './PrepareScreen.tsx';
import { SpellBookSheet } from './SpellBookSheet.tsx';
import { SpellcastingBook } from './SpellcastingBook.tsx';
import { chooseAtOnce, nothingChosen } from './chooseWords.ts';
import { SpellSheet } from './SpellSheet.tsx';
import { turningFor } from './turnUndead.tsx';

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

/** Why Cast can't cast a spell with no casting left, the title and the line under it (MGT6; 104-B3). */
const NONE_LEFT = ['None left today.', 'It comes back after a night’s rest.'] as const;

/** The one toast of a cast: the cast that closes the first spells (fsr-8; 46C): "Mire lamp cast. From now, …". */
export const castToastText = (name: string) => `${name} cast. From now, what you choose is ready after you rest.`;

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
    if (closes) toast({ text: castToastText(name), onUndo: () => void uncast(spell, level, name, usesPerDay, memorised) });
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
 * The Magic tab (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7, B3 and Q1 to Q5, approved 2026-12-24):
 * the portrait and one row of tiles (`MagicTiles`), then every prepared spell in one list (`PreparedSpells`), by level
 * and then in the order prepared. Cast acts at once, with no toast (mgt-21; Undo is the Log's); a spell with two ways
 * opens its pop-up to ask which. A grey row's Cast says why. The GM's view of a player's tab is this same page.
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
}) {
  // The choice as last saved, though the row read after that save isn't here yet (#1991); never one still on its way.
  const choiceOwner = { db, userId: user.id, campaignId: character.campaignId, characterId: character.id };
  const play = usePlayNow(choiceOwner, row, false);
  const [open, setOpen] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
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
  // The patron's standing: read only for a character with one.
  const patrons = setting.all.filter((e) => e.kind === 'patron');
  const [standing, setStanding] = useServesStanding(db, character.id, castingKindOf(figures.klass) === 'divine' && patronOf(character.creation, patrons) !== null);
  const { kind, tiles, rows } = magicTabView({
    klass: figures.klass,
    filled: figures.filled,
    play,
    packSpells: facts.packSpells,
    cantrips: source.cantrips,
    spellBook: character.spellBooks ?? character.spellBook,
    creation: character.creation,
    patrons,
    standing,
    spellData: (spell) => entryByRef(spells, 'spell', spell)?.data ?? null,
    classKeys,
    turns: turning !== null,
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

  const blocked = useBlockedSheet();
  const castSpellNow = useCast({ db, user, character, play, onChanged, lightOf: lightUnits ? (spell) => facts.lightOf(spell, lightUnits) : undefined, explain: blocked.explain });
  // By the patron, as Pray says it (84-D2): "withheld by the Lantern Saint".
  const patron = tiles.find((t) => t.kind === 'patron')?.patron ?? null;
  const withheldBy = `withheld by ${patronInSentence(patron?.name ?? null, patronWordsOf(setting, patron).said)}`;
  /** A blocked Cast answers from the tapped button (hard rule 10); in the spell's pop-up it names the spell first. */
  function sayWhy(row: MagicTabViewRow, named: boolean) {
    const [title, why] = row.blocked === 'withheld' ? [`Level ${row.level} spells are withheld.`, `They are ${withheldBy} until you atone.`] : NONE_LEFT;
    if (named) blocked.explain(`Can't cast ${choiceOf(row).name}`, `${title} ${why}`, tappedButton());
    else blocked.explain(title, why, tappedButton());
  }
  function cast(row: MagicTabViewRow, reversed = false) {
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
  const asksWay = (row: MagicTabViewRow) => row.inPack && facts.reverseOf(row.spell)?.at === 'cast';
  const starOf = (key: string) => {
    const row = rowOf.get(key);
    return row ? <EntryPinStar db={db} user={user} character={character} name={choiceOf(row).name} kind="spell" pinKey={row.spell} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} named /> : null;
  };
  const listed = (row: MagicTabViewRow): PreparedSpell => {
    const choice = choiceOf(row);
    // The way memorised (MP-3, story 10), or the other way of a spell whose way is chosen at the cast (104-A2).
    const way = row.reversed ? `⇄ memorised as ${facts.reversedOf(choice)?.name || `${choice.name}, reversed`}` : row.reverse?.at === 'cast' && row.reverse.name ? `⇄ or ${row.reverse.name}` : '';
    // Commas for the drawn middle dots (06, words rule 11).
    const line = [facts.levelLine(row.level), row.always && !row.usesPerDay ? 'at will' : '', row.blocked === 'withheld' ? withheldBy : '', way, facts.lineOf(choice)].filter(Boolean).join(', ');
    return { key: keyOf(row), name: choice.name, line, embers: row.embers, blocked: row.blocked !== null };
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
            {rows.length === 0 ? (
              <RowList>
                {/* Frame 04's sentence, only while nothing is chosen, so its first half holds (a choice waiting for
                    the rest says "Nothing ready" alone). */}
                <ListRow title="Nothing ready" {...(caster && atOnce ? { sub: chooseAtOnce(kind) } : caster && !(play.chosen?.length) ? { sub: nothingChosen(kind) } : {})} />
              </RowList>
            ) : (
              <PreparedSpells
                spells={rows.map(listed)}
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
            cast={{ kind, castings: shown.embers ? { left: shown.left, times: shown.times } : null, onCast: (reversed) => (shown.blocked ? sayWhy(shown, true) : cast(shown, reversed)) }}
            memorisedReversed={!!shown.reversed}
            onClose={() => setOpen(null)}
            onChanged={onChanged}
            staysReady={shown.always}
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
          activities={
            // An arcane caster's are in Arcana, though they turn too and so have Divinity.
            sheet.kind === 'divinity' && kind === 'arcane'
              ? []
              : listedActivities(setting, { classIds: idsOfRef(setting.all, 'class', character.classRef), castingType: kind ?? '' }, denominationsOf(setting.rulesSets))
          }
          onClose={() => setSheet(null)}
        />
      )}
      {blocked.sheet}
    </>
  );
}
