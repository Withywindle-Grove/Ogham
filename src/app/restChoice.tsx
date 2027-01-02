// What Memorise and Pray both keep and do (specs/magic-tab.md, MGT8; page 104, 104-C1 to C5; first built in loop 9b): the
// levels (`spellSheetView`, after the patron's penalty and without the spells of lost books), + and − with their pop-ups, a reversible row's way, and
// the spell's own panel. Each tap saves the whole choice through `choiceSaves.ts` (#1991), which keeps it on a slow line
// and after ✕. No tap, no save: the next rest then brings the same spells. No toast but a failed save's (Undo is in the Log).
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { chooseSpells, nextReady } from '../modules/characters/magicState.ts';
import { chooseOneFewer, chooseOneMore } from '../modules/characters/magicView.ts';
import { lostBooksOf, spellSheetView, type SpellSheetLevel, type SpellSheetStep } from '../modules/characters/memorisePray.ts';
import type { PatronStanding } from '../modules/characters/patronStanding.ts';
import { preparedProblem, slotsOf, type CharacterPlay, type PreparedSpell } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { EntryPanel } from '../ui/creation.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { saveChoice, usePlayNow } from './choiceSaves.ts';
import type { characterFigures } from './fromSetting.ts';
import { fullGroup } from './listLevelGroup.ts';
import { fullLevelWhy, prepareSource } from './PrepareScreen.tsx';
import { registry } from './services.ts';
import { spellFacts } from './spellFacts.ts';
import { withheldWhy, type RowWay } from './SpellLevelsSheet.tsx';

type Figures = ReturnType<typeof characterFigures>;

/** + on a spell already chosen, where the class takes each spell once (`duplicates: false`; story 7): the pop-up's words. */
export const duplicateTitle = (spell: string) => `${spell} is chosen`;
/** `verb`: the sheet's own word, "memorise" or "pray for". */
export const duplicateWhy = (who: string, spell: string, verb = 'memorise') => `${who} can ${verb} ${spell} only once.`;

const preparedGroup = ({ cantrips }: ReturnType<typeof prepareSource>) => (cantrips?.group.ready === 'prepared' ? cantrips.group : null);
function roomOf(source: ReturnType<typeof prepareSource>) {
  const group = preparedGroup(source);
  return group && { level: group.level, size: group.size, title: source.facts.levelTitle(group.level) };
}
/** The room of the group of small spells that is prepared as the levels are, as `character.chooseSpells` takes it; null: none. */
export const glimmersOf = (setting: CampaignSetting, figures: Figures, character: MyCharacter) => roomOf(prepareSource(setting, figures, character));

export function useRestChoice({
  db,
  user,
  character,
  setting,
  figures,
  play: row,
  onChanged,
  standing = null,
  withheldBy = '',
  verb = 'memorise',
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  onChanged: () => void;
  /** The patron's standing (Pray): its penalty lowers or withholds levels. */
  standing?: PatronStanding | null;
  /** The patron as said in a sentence ("the Lantern Saint"), for a withheld level's why. */
  withheldBy?: string;
  /** The sheet's word in the duplicates pop-up: "memorise" or "pray for". */
  verb?: string;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [open, setOpen] = useState<{ spell: string; level: number } | null>(null);
  // The choice as it stands, though its save is on its way or the row on screen is from before it (#1991): quick taps
  // build on each other.
  const owner = { db, userId: user.id, campaignId: character.campaignId, characterId: character.id };
  const play = usePlayNow(owner, row);
  // The way picked on a reversible row with nothing chosen yet, by "level:spell", for its next +.
  const [ways, setWays] = useState<ReadonlyMap<string, boolean>>(new Map());
  const slots = slotsOf(figures.filled);
  const facts = spellFacts(setting, figures, character);
  const source = prepareSource(setting, figures, character);
  const group = preparedGroup(source);
  const glimmers = roomOf(source);
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const casting = figures.klass?.spellcasting && typeof figures.klass.spellcasting === 'object' ? (figures.klass.spellcasting as Record<string, unknown>) : {};
  const listId = typeof casting.listId === 'string' ? casting.listId : '';
  const books = casting.type === 'book' ? lostBooksOf(character.spellBooks ?? character.spellBook, spells) : null;
  // Out of the next rest's reach: a spell of a lost book, and one the patron replaced (pcp-6).
  const gone = (spell: string) => !!books?.lost(spell) || source.replaced.has(spell);
  const nameOf = (spell: string, level: number) => facts.choiceOf(spell, level, facts.packSpells.has(spell)).name;
  const view = spellSheetView({
    klass: figures.klass,
    play,
    slots,
    candidates: source.candidates,
    packSpells: facts.packSpells,
    cantrips: group,
    lost: gone,
    nameOf,
    spellData: (spell) => entryByRef(spells, 'spell', spell)?.data ?? null,
    classKeys: [character.classRef ?? '', listId].filter(Boolean),
    standing,
  });
  const withheldLevels = new Set(view.levels.filter((l) => l.withheld).map((l) => l.level));
  // What a tap builds on and saves: what the next rest would bring, without what is out of the caster's reach (a spell
  // of a lost book, one the patron replaced, and any at a level the patron withholds, which the rest would cut).
  const choice = nextReady(play).filter((p) => !gone(p.spell) && !withheldLevels.has(p.level));
  const who = character.name.trim() || 'This character';
  const key = (spell: string, level: number) => `${level}:${spell}`;

  const wayOf = (step: SpellSheetStep, level: number): RowWay => {
    const reversed = step.reversedCount ?? 0;
    if (step.count === 0) return ways.get(key(step.spell, level)) ? 'reversed' : 'normal';
    return reversed === step.count ? 'reversed' : reversed === 0 ? 'normal' : null;
  };

  /** Sends a tap's save in its turn. Refused or unanswered: said at once, and the row is read again. */
  async function save(next: PreparedSpell[]) {
    const { result, quiet } = await saveChoice(owner, row, next, (signal) => runCommand(registry, db, user, chooseSpells, { character, chosen: next, slots, glimmers }, { signal }));
    if (quiet) return;
    if (!result.ok) toast({ text: result.message, error: true });
    onChanged();
  }

  function more(step: SpellSheetStep, l: SpellSheetLevel) {
    const name = nameOf(step.spell, l.level);
    if (step.refusal === 'withheld') return blocked.explain(`${name} is withheld`, withheldWhy(withheldBy));
    if (step.refusal === 'duplicate') return blocked.explain(duplicateTitle(name), duplicateWhy(who, name, verb));
    const full = l.group ? fullGroup(who, l, facts.levelTitle(l.level), (n) => facts.countOf(l.level, n)) : { title: `${facts.levelTitle(l.level)} is full`, why: fullLevelWhy(who, l) };
    if (step.refusal) return blocked.explain(full.title, full.why);
    const reversed = step.way !== null && wayOf(step, l.level) === 'reversed';
    const next = chooseOneMore(choice, step.spell, l.level, slots, glimmers, reversed);
    if (!next) return blocked.explain(full.title, preparedProblem([...choice, { spell: step.spell, level: l.level }], slots, glimmers) ?? full.why);
    void save(next);
  }

  // A reversible spell's way: every copy chosen at the level takes it, and the next + adds that way.
  function way(step: SpellSheetStep, l: SpellSheetLevel, reversed: boolean) {
    setWays((was) => new Map(was).set(key(step.spell, l.level), reversed));
    if (step.count === 0 || wayOf(step, l.level) === (reversed ? 'reversed' : 'normal')) return;
    void save(choice.map((p) => (p.spell === step.spell && p.level === l.level ? { spell: p.spell, level: p.level, ...(reversed ? { reversed: true as const } : {}) } : p)));
  }

  const shown = open ? facts.choiceOf(open.spell, open.level, facts.packSpells.has(open.spell)) : null;
  const described = shown ? facts.describe(shown) : null;
  const panel =
    shown && open ? (
      // The spell in the book's format (mm-12), as Prepare opens it; nothing to cast here, so no foot.
      <EntryPanel
        name={shown.name}
        headings={facts.headingsOf(shown).filter((h) => h.label !== 'Rules')}
        extra={described && described.blocks.length > 0 ? <RuleText blocks={described.blocks} /> : undefined}
        source={described?.source ?? ''}
        onClose={() => setOpen(null)}
        asSheet
      />
    ) : null;

  return {
    view,
    /** The props that `SpellLevelsSheet` takes for its tiles and rows, and its pop-ups (the spell's panel, a refusal's why). */
    sheet: {
      levels: view.levels,
      emptyBook: source.emptyBook && !books?.every,
      everyBookLost: books?.every ?? false,
      levelTitle: facts.levelTitle,
      manyOf: facts.manyOf,
      nameOf,
      lineOf: (spell: string, level: number) => facts.lineOf(facts.choiceOf(spell, level, facts.packSpells.has(spell))),
      wayOf: (step: SpellSheetStep, l: SpellSheetLevel) => wayOf(step, l.level),
      onWay: way,
      onMore: more,
      onFewer: (step: SpellSheetStep, l: SpellSheetLevel) => void save(chooseOneFewer(choice, step.spell, l.level)),
      onOpen: (spell: string, level: number) => setOpen({ spell, level }),
      children: (
        <>
          {panel}
          {blocked.sheet}
        </>
      ),
    },
  };
}
