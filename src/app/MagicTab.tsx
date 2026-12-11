import { Fragment, useState } from 'react';
import './MagicTab.css';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { castClosesFirstSpells, castSpell, firstSpellsOpen, uncastSpell } from '../modules/characters/magicState.ts';
import { castingKindOf } from '../modules/characters/magicTabView.ts';
import { magicTabLevels, prepareView, type MagicTabRow } from '../modules/characters/magicView.ts';
import { slotsOf, type CharacterPlay } from '../modules/characters/playState.ts';
import { turnsAt } from '../modules/characters/turning.ts';
import { BookType, EntryPanel } from '../ui/creation.tsx';
import { Icon } from '../ui/icons.tsx';
import { MAGIC_FOLD } from '../ui/MagicBlock.tsx';
import { ButtonRow, ListRow, RowList, SpellLevel, type ReadySpellRow } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { CastLight } from '../modules/expedition/spellLight.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { characterFigures } from './fromSetting.ts';
import { prepareSource, PrepareScreen, slotsToFill } from './PrepareScreen.tsx';
import { registry } from './services.ts';
import { EntryPinStar } from './player/PlayerTraits.tsx';
import { spellFacts } from './spellFacts.ts';

type Figures = ReturnType<typeof characterFigures>;

/** "Nothing ready"'s line for a caster who hasn't chosen (mockup magic/04; B's Departure 2, back with C and D). */
export const NOTHING_CHOSEN = "You haven't chosen since your last rest. Choose in Prepare; they're ready after you rest.";

/** "Nothing ready"'s line while the first spells are open (fsr-10; page 46, 46A). */
export const CHOOSE_AT_ONCE = 'Choose in Prepare. What you choose is ready at once.';

/** Prepare's second line on the tab (frame 04): "For your next rest", the closed state's. */
export const FOR_NEXT_REST = 'For your next rest';

/**
 * Prepare's second line while the first spells are open (fsr-9; 46A, 46C): "Ready at once", with the slots a choice
 * could still fill: "Ready at once. 1 slot empty", "Ready at once. 2 slots empty".
 */
export const readyAtOnceLine = (empty: number) => (empty === 0 ? 'Ready at once' : `Ready at once. ${empty === 1 ? '1 slot' : `${empty} slots`} empty`);

/** The sentence the toast gains on the cast that closes the first spells (fsr-8; 46C): "Mire lamp cast. From now, …". */
export const castToastText = (name: string, closesFirstSpells: boolean) =>
  closesFirstSpells ? `${name} cast. From now, what you choose is ready after you rest.` : `${name} cast`;

/**
 * Cast, as the Magic tab casts (mp-6, fsr-8): spends one casting of `spell` at `level` at once, then the toast
 * (`castToastText`) with Undo, which gives it back. Shared by the tab's rows and sheet and the pinned spell's block At
 * hand (Player sitting piece 2), so the two places agree.
 */
export function useCast({
  db,
  user,
  character,
  play,
  onChanged,
  lightOf,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  onChanged: () => void;
  /** The light a cast of the spell starts (MG6, SB-8: `spellFacts`' `lightOf`), or null; left out, a cast lights nothing. */
  lightOf?: ((spell: string) => CastLight | null) | undefined;
}) {
  const toast = useToast();
  async function uncast(spell: string, level: number, name: string, usesPerDay: number | null) {
    const result = await runCommand(registry, db, user, uncastSpell, { character, spell, level, name, usesPerDay });
    if (!result.ok) return toast({ text: result.message, error: true });
    onChanged();
  }
  /**
   * `usesPerDay`: an always-ready glimmer's uses a day (MG3, SB-5), passed to the database with the cast; else null.
   * `reversed`: the spell is cast its reversed way (RC-7): `name` is then the reversed name, and it lights nothing (07,
   * a spell that brings light: the reversed form lights nothing).
   */
  return async function cast(spell: string, level: number, name: string, usesPerDay: number | null = null, reversed = false) {
    // The cast that closes the first spells says so, once (fsr-8): read before it, as the screen last read the play row.
    // An always-ready glimmer's cast closes nothing, so says nothing (sitting C, M3).
    const closes = castClosesFirstSpells(play, spell, level);
    // A spell that brings light lights the caster's light with the cast (MG6); its Undo gives the light before back.
    const light = reversed ? null : (lightOf?.(spell) ?? null);
    const result = await runCommand(registry, db, user, castSpell, { character, spell, level, name, usesPerDay, light });
    if (!result.ok) return toast({ text: result.message, error: true });
    onChanged();
    toast({ text: castToastText(name, closes), onUndo: () => void uncast(spell, level, name, usesPerDay) });
  };
}

/**
 * A spell opened (loop 9a, RC-7; frame 84-F1 without "What it does in play", approved 2026-12-10, mt-7, mt-19): in the
 * book format, one line of labelled facts (Level with the caster's kind, Range, Duration, Save), its whole description
 * as the pack gives it (`RuleText`), a reversible spell's reversed form under its own sub-heading with its own figures,
 * the "To cast" Notice where the pack says what casting needs (`spellcasting.castingNeeds`, sitting B, B3; left out
 * where it does not), its page; the Pin star and a plain ✕ at the head (pss-6, psb-4, mt-37). At its foot, while a
 * casting is left (`onCast`), Cast; for a reversible spell whose way is chosen at the cast (`reverseAt: "cast"`,
 * G-250), one button a way, the spell's name and its reversed name; else "Got it". Opened by the Magic tab's rows, the
 * pinned spell's block At hand and the light's name At hand.
 */
export function SpellSheet({
  db,
  user,
  character,
  play,
  facts,
  choice,
  spell,
  onCast,
  onClose,
  onChanged,
  staysReady = false,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  facts: ReturnType<typeof spellFacts>;
  choice: ReturnType<ReturnType<typeof spellFacts>['choiceOf']>;
  /** The spell's id: its pin's key. */
  spell: string;
  /** Cast, while a casting is left: `reversed` is true for the reversed way (the two-way Cast); else null. */
  onCast: ((reversed?: boolean) => void) | null;
  onClose: () => void;
  onChanged: () => void;
  /** An always-ready spell (a cantrip group at will or with uses a day): it never leaves the memory, so the Notice
   *  does not say it does. */
  staysReady?: boolean;
}) {
  // Its whole description (mm-12): its notes, else its blurb, as the book sets them out.
  const described = facts.describe(choice);
  const headings = facts.headingsOf(choice);
  const fact = (label: string) => headings.find((h) => h.label === label)?.text ?? '';
  const level = fact('Level');
  const line = [
    { label: 'Level', text: level && facts.kind ? `${level}, ${facts.kind}` : level },
    { label: 'Range', text: fact('Range') },
    { label: 'Duration', text: fact('Duration') },
    { label: 'Save', text: fact('Saves') },
  ].filter((f) => f.text);
  const reversed = facts.reversedOf(choice);
  const reversedName = reversed ? reversed.name || `${choice.name}, reversed` : '';
  const twoWay = !!onCast && !!reversed && facts.reverseOf(spell)?.at === 'cast';
  const extra = (
    <>
      {line.length > 0 && <FactsLine className="book-line spell-sheet__facts" facts={line} />}
      {described.blocks.length > 0 && <RuleText blocks={described.blocks} />}
      {reversed && (
        <>
          <h3 className="book-subhead">Reversed: {reversedName}</h3>
          {reversed.facts.length > 0 && <FactsLine className="book-line spell-sheet__reversed-facts" facts={reversed.facts} />}
        </>
      )}
      {facts.castingNeeds && (
        // The Notice look (mt-38 finding 1): a full box, no side bar.
        <p className="spell-sheet__need" role="note">
          <b>To cast:</b> {facts.castingNeeds}
          {staysReady ? '' : ' Once cast, it leaves your memory.'}
        </p>
      )}
    </>
  );
  const ways = twoWay && onCast && (
    <ButtonRow
      label="Cast which way"
      answers
      options={[
        { value: 'normal', label: `Cast ${choice.name}` },
        { value: 'reversed', label: `Cast ${reversedName}` },
      ]}
      value={null}
      onChange={(way) => onCast(way === 'reversed')}
    />
  );
  return (
    <EntryPanel
      name={choice.name}
      headAction={<EntryPinStar db={db} user={user} character={character} name={choice.name} kind="spell" pinKey={spell} pins={play.pins} onChanged={onChanged} />}
      headings={[]}
      extra={extra}
      source={described.source}
      onClose={onClose}
      {...(ways
        ? { foot: ways }
        : onCast
          ? { action: { label: 'Cast', spoken: `Cast ${choice.name}`, icon: 'magic-palm' as const, onAction: () => onCast(false) } }
          : { backLabel: 'Got it', backIcon: 'check-mark' as const })}
      asSheet
    />
  );
}

/**
 * A book line of labelled facts, one after another, joined by commas (84-F1 draws middle dots; words rule 11: "Level 2,
 * Range 60 ft, Duration 1 turn").
 */
function FactsLine({ className, facts }: { className: string; facts: readonly { label: string; text: string }[] }) {
  return (
    <p className={className}>
      {facts.map((f, i) => (
        <Fragment key={f.label}>
          {i > 0 && ', '}
          <span className="book-label">{f.label}</span> {f.text}
        </Fragment>
      ))}
    </p>
  );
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
 * The Magic tab (dec-8 B; mp-20, mm-1; mockup magic/04, approved 2026-11-10): Prepare, a row first, since it opens a
 * screen; then the spells ready today by level (the view-model `magicTabLevels`), a row a spell with Cast. Cast spends
 * one casting at once, with Undo in the toast (mp-6: never asks who or where); a spell prepared more than once shows a
 * dot a casting; with none left it is crossed out and says "Cast". Anywhere on a row but Cast opens the spell's rules,
 * with Cast at their foot while a casting is left. Only the character's own magic: the screen is their Player screen.
 */
export function MagicTab({
  db,
  user,
  character,
  setting,
  figures,
  play,
  onChanged,
  lightUnits = null,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  onChanged: () => void;
  /** The campaign's time units, for the length of a light a cast starts (MG6); null: a cast lights nothing. */
  lightUnits?: TimeUnits | null;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const slots = slotsOf(figures.filled);
  const caster = !!figures.klass?.spellcasting && slots.some((n) => n > 0);
  // A spell's facts as the class reads them, shared with Prepare (`spellFacts`: the list's own range or duration, its
  // level words, lv-1; a spell whose pack is gone named as the log names it).
  const facts = spellFacts(setting, figures, character);
  // The first spells open (fsr-1): Prepare's row counts the slots a choice could fill, as Prepare's foot does (fsr-9).
  const atOnce = firstSpellsOpen(play);
  const source = prepareSource(setting, figures, character);
  const prepareLine = (() => {
    if (!atOnce) return FOR_NEXT_REST;
    return readyAtOnceLine(slotsToFill(prepareView(play, slots, source.candidates, facts.packSpells, { wholeList: source.wholeList, cantrips: source.cantrips?.group ?? null })));
  })();
  // The cantrip group first (MG2; mg-2, mg-10): always ready lists the book's, at will; prepared, the chosen ones.
  const levels = magicTabLevels(play, slots, facts.packSpells, source.cantrips);
  const choiceOf = (row: MagicTabRow) => facts.choiceOf(row.spell, row.level, row.inPack);
  const headingsOf = (row: MagicTabRow) => facts.headingsOf(choiceOf(row));
  const keyOf = (row: MagicTabRow) => `${row.level}:${row.spell}`;
  const rows = levels.flatMap((l) => l.rows);
  const shown = open ? rows.find((r) => keyOf(r) === open) : undefined;

  const castSpellNow = useCast({ db, user, character, play, onChanged, lightOf: lightUnits ? (spell) => facts.lightOf(spell, lightUnits) : undefined });
  function cast(row: MagicTabRow, reversed = false) {
    setOpen(null);
    // The reversed way is cast under its own name (RC-7): the toast says it; the casting spent is the spell's own.
    const way = reversed ? facts.reversedOf(choiceOf(row)) : null;
    const name = way ? way.name || `${choiceOf(row).name}, reversed` : choiceOf(row).name;
    // An always-ready glimmer's uses a day go with the cast (MG3, SB-5): the database can't read the pack.
    void castSpellNow(row.spell, row.level, name, row.usesPerDay ?? null, !!way);
  }
  // A reversible spell whose way is chosen at the cast (G-250, `reverseAt: "cast"`) asks which way first, on its sheet
  // (84-F1): its row's Cast opens the sheet rather than casting.
  const asksWay = (row: MagicTabRow) => row.inPack && facts.reverseOf(row.spell)?.at === 'cast';
  // An always-ready group's spells never leave the memory (mg-2, mg-10): the sheet's Notice doesn't say they do.
  const alwaysReady = new Set(levels.filter((l) => l.group === 'always').flatMap((l) => l.rows.map(keyOf)));

  // The embers' colour, the caster chip's (mt-25; 84-M); the pin star at a row's start (mt-38 finding 5; 84-A1).
  const kind = castingKindOf(figures.klass);
  const byRowKey = new Map(rows.map((r) => [keyOf(r), r]));
  const starOf = (key: string) => {
    const row = byRowKey.get(key);
    return row ? <EntryPinStar db={db} user={user} character={character} name={choiceOf(row).name} kind="spell" pinKey={row.spell} pins={play.pins} onChanged={onChanged} named /> : null;
  };
  const readyRow = (row: MagicTabRow): ReadySpellRow => {
    const choice = choiceOf(row);
    const headings = headingsOf(row);
    const fact = (label: string) => headings.find((h) => h.label === label)?.text ?? '';
    const line = [fact('Duration'), fact('Range')].filter(Boolean).join(', ');
    const reverse = row.inPack ? facts.reverseOf(row.spell) : null;
    return { key: keyOf(row), name: choice.name, ...(line ? { line } : {}), times: row.times, left: row.left, ...(row.usesPerDay ? { usesADay: true } : {}), ...(reverse ? { reverse } : {}) };
  };

  return (
    <>
      {/* The tab's own surface is in the book's faces (the lead's rule under pq-1; po-3's type-only scope replaces
          BookType when it lands); the Player screen's bars around it wait for that screen's redesign. Prepare (piece C)
          is a full screen with its own book scope. */}
      <BookType>
        {caster && (
          // Prepare is a row, first, since it opens a screen (mockup magic/04): the spell book before its word, the
          // chevron kept (ic-2). It opens Prepare, choosing for the next rest (piece C), and says so (frame 04).
          <RowList>
            <ListRow lead={<Icon name="spell-book" size={20} />} title="Prepare" sub={prepareLine} onOpen={() => setPreparing(true)} />
          </RowList>
        )}
        <section className="play-block" aria-labelledby="magic-spells">
          <h2 id="magic-spells" className="play-block__title">
            Spells
          </h2>
          {levels.length === 0 ? (
            <RowList>
              {/* Frame 04's sentence, back now Prepare (C) and the rest (D) make it true; only while nothing is chosen, so
                  its first half holds (a choice waiting for the rest says "Nothing ready" alone). */}
              <ListRow title="Nothing ready" {...(caster && atOnce ? { sub: CHOOSE_AT_ONCE } : caster && !(play.chosen?.length) ? { sub: NOTHING_CHOSEN } : {})} />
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
        {shown && (
          // The spell opened (mockup magic/04, the rules frame; mm-12): in the book's format, its head as the book
          // writes a spell's (Level, Range, Duration as labelled lines), then its whole description set out as the
          // pack gives it (`RuleText`), then its page; Cast at its foot while a casting is left. The sheet's ✕ closes it.
          // The Pin star beside ✕, as on every other sheet (pss-6; any spell in the book, psb-4): the trait sheet's own.
          <SpellSheet
            db={db}
            user={user}
            character={character}
            play={play}
            facts={facts}
            choice={choiceOf(shown)}
            spell={shown.spell}
            onCast={shown.offersCast ? (reversed) => cast(shown, reversed) : null}
            onClose={() => setOpen(null)}
            onChanged={onChanged}
            staysReady={alwaysReady.has(keyOf(shown))}
          />
        )}
      </BookType>
      {preparing && <PrepareScreen db={db} user={user} character={character} setting={setting} figures={figures} play={play} onClose={() => setPreparing(false)} onChanged={onChanged} />}
    </>
  );
}
