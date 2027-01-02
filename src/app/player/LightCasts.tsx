// The light ring's casts (#1326, lsc-3; page 91, frame 91-R4): the spells the character can cast now that make light
// (MG6's cast light), as one more way to light in the ring's pop-up, "Cast ‹spell›", from the tile or the toast (lsc-b1). The cast is the Magic tab's own
// (`useCast`): the same command and Undo, the same question of who it goes on (#1005), and a refusal said at the tapped row.
import { useRef } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { magicTabLevels } from '../../modules/characters/magicView.ts';
import { castingKindOf, heldBack } from '../../modules/characters/magicTabView.ts';
import type { CharacterLightView, LightCast } from '../LightSection.tsx';
import { useCast } from '../MagicTab.tsx';
import { prepareSource } from '../PrepareScreen.tsx';
import { spellFacts } from '../spellFacts.ts';
import { unreadCastWords } from '../withheldWords.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { tappedButton } from '../../ui/onScreen.ts';
import { LightPopUp } from './SceneLightSheet.tsx';
import type { PinnedSpellsInput } from './PinnedSpells.tsx';

/** A light spell the character can cast now: the spell, the level its cast spends, its name and a glimmer's uses a day. */
export interface LightSpell {
  spell: string;
  level: number;
  name: string;
  usesPerDay: number | null;
  /** Its castings today, left and spent; null for one cast at will, which is never counted. */
  castings: { left: number; spent: number } | null;
  /** The patron's standing is not known, so its cast says why and spends nothing. */
  unread?: true;
}

/**
 * The spells the character can cast now that make light, as the Magic tab lists them (`magicTabLevels`): a ready row
 * with a casting left (`offersCast`), its spell still in the pack, whose cast starts a light (`spellFacts`' `lightOf`).
 * A spell ready at two levels is listed once, at its lowest level with a casting left (the Magic tab's first row for
 * it). None without the campaign's time units: a cast then lights nothing. `facts`: the spells' facts already worked
 * out for this character (`spellFacts`), else worked out here. A level the patron withholds is never listed (`served`).
 */
export function lightSpellsOf(
  { setting, figures, character, play, lightUnits = null, served }: Omit<PinnedSpellsInput, 'onChanged'>,
  facts: ReturnType<typeof spellFacts> = spellFacts(setting, figures, character),
): LightSpell[] {
  if (!lightUnits) return [];
  const source = prepareSource(setting, figures, character);
  const rows = magicTabLevels(play, [], facts.packSpells, source.cantrips).flatMap((l) => l.rows.map((r) => ({ ...r, atWill: l.group === 'always' && l.slots === 0 })));
  const seen = new Set<string>();
  const found: LightSpell[] = [];
  for (const row of rows) {
    const held = heldBack(row, served.withheld);
    // A row memorised the reversed way lights nothing (07, a spell that brings light: the reversed form lights nothing).
    if (!row.offersCast || !row.inPack || row.reversed || seen.has(row.spell) || held === 'withheld' || !facts.lightOf(row.spell, lightUnits)) continue;
    seen.add(row.spell);
    found.push({ spell: row.spell, level: row.level, name: facts.choiceOf(row.spell, row.level, true).name, usesPerDay: row.usesPerDay ?? null, castings: row.atWill ? null : { left: row.left, spent: row.cast }, ...(held === 'unread' ? { unread: true as const } : {}) });
  }
  return found.sort((a, b) => a.level - b.level);
}

/**
 * The ring's pop-up with its casts (#1326, lsc-b1): `LightPopUp`, drawn where the Player screen reads its light, given
 * each light spell ready now as a way to light, so the tile's ring and the "!"'s "Light another" offer the
 * same ways on every tab. A reversible spell is cast its own way: only that way makes light (07, a spell that brings
 * light).
 */
export function LightRingWithCasts({ db, user, spells, view }: { db: Db; user: CurrentUser; spells: PinnedSpellsInput; view: CharacterLightView }) {
  const { setting, figures, character, play, onChanged, lightUnits = null, served } = spells;
  // Worked out on each draw, with no memo: `figures` is new on each draw of the screen, and the pop-up is drawn only
  // while open.
  const facts = spellFacts(setting, figures, character);
  const found = lightSpellsOf(spells, facts);
  const blocked = useBlockedSheet();
  // A cast's row keeps the pop-up open until the cast is answered, so a refusal is said at the row (#1398). `said`: one was.
  const said = useRef(false);
  const castNow = useCast({
    db,
    user,
    character,
    play,
    onChanged,
    facts,
    lightUnits,
    explain: (...words) => {
      said.current = true;
      blocked.explain(...words);
    },
  });
  // One cast at a time: its row can be tapped again while the first tap is being answered, and would spend another casting.
  const casting = useRef(false);
  const kind = castingKindOf(figures.klass);
  /** Casts `s`, or says why not at its row; true when the pop-up has no more to say. */
  async function cast(s: LightSpell): Promise<boolean> {
    if (casting.current) return false;
    if (s.unread) {
      if (served.standing === null) served.again();
      const [title, why] = unreadCastWords(setting, served.patron, served.standing);
      blocked.explain(title, why, tappedButton());
      return false;
    }
    casting.current = true;
    said.current = false;
    try {
      await castNow(s.spell, s.level, s.name, s.usesPerDay);
    } finally {
      casting.current = false;
    }
    return !said.current;
  }
  const casts: LightCast[] = found.map((s) => ({ key: s.spell, name: s.name, castings: s.castings && { ...s.castings, kind }, run: () => cast(s) }));
  return (
    <>
      <LightPopUp view={view} casts={casts} />
      {blocked.sheet}
    </>
  );
}
