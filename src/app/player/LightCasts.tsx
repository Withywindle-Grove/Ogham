// The light ring's casts (#1326, lsc-3; page 91, frame 91-R4): the spells the character can cast now that make light
// (MG6's cast light), as one more way to light in the ring's pop-up, "Cast ‹spell›", from the tile or the toast (lsc-b1). The cast is the Magic tab's own
// (`useCast`): the same command, toast and Undo.
import { useMemo } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { magicTabLevels } from '../../modules/characters/magicView.ts';
import { LightRingHost, type CharacterLightView, type LightCast } from '../LightSection.tsx';
import { useCast } from '../MagicTab.tsx';
import { prepareSource } from '../PrepareScreen.tsx';
import { spellFacts } from '../spellFacts.ts';
import type { PinnedSpellsInput } from './PinnedSpells.tsx';

/** A light spell the character can cast now: the spell, the level its cast spends, its name and a glimmer's uses a day. */
export interface LightSpell {
  spell: string;
  level: number;
  name: string;
  usesPerDay: number | null;
}

/**
 * The spells the character can cast now that make light, as the Magic tab lists them (`magicTabLevels`): a ready row
 * with a casting left (`offersCast`), its spell still in the pack, whose cast starts a light (`spellFacts`' `lightOf`).
 * A spell ready at two levels is listed once, at its lowest level with a casting left (the Magic tab's first row for
 * it). None without the campaign's time units: a cast then lights nothing. `facts`: the spells' facts already worked
 * out for this character (`spellFacts`), else worked out here.
 */
export function lightSpellsOf(
  { setting, figures, character, play, lightUnits = null }: Omit<PinnedSpellsInput, 'onChanged'>,
  facts: ReturnType<typeof spellFacts> = spellFacts(setting, figures, character),
): LightSpell[] {
  if (!lightUnits) return [];
  const source = prepareSource(setting, figures, character);
  const rows = magicTabLevels(play, [], facts.packSpells, source.cantrips).flatMap((l) => l.rows);
  const seen = new Set<string>();
  const found: LightSpell[] = [];
  for (const row of rows) {
    if (!row.offersCast || !row.inPack || seen.has(row.spell) || !facts.lightOf(row.spell, lightUnits)) continue;
    seen.add(row.spell);
    found.push({ spell: row.spell, level: row.level, name: facts.choiceOf(row.spell, row.level, true).name, usesPerDay: row.usesPerDay ?? null });
  }
  return found.sort((a, b) => a.level - b.level);
}

/**
 * The ring's pop-up with its casts (#1326, lsc-b1): `LightRingHost`, drawn where the Player screen reads its light, given
 * each light spell ready now as a way to light, so the tile's ring and the burnout toast's "Light another" offer the
 * same ways on every tab. A reversible spell is cast its own way: only that way makes light (07, a spell that brings
 * light).
 */
export function LightRingWithCasts({ db, user, spells, view }: { db: Db; user: CurrentUser; spells: PinnedSpellsInput; view: CharacterLightView }) {
  const { setting, figures, character, play, onChanged, lightUnits = null } = spells;
  // The spells' facts and the light spells, worked out once for the fields they read: `spells` itself is new on each
  // draw of the screen.
  const facts = useMemo(() => spellFacts(setting, figures, character), [setting, figures, character]);
  const found = useMemo(() => lightSpellsOf({ setting, figures, character, play, lightUnits }, facts), [setting, figures, character, play, lightUnits, facts]);
  const castNow = useCast({ db, user, character, play, onChanged, lightOf: lightUnits ? (spell) => facts.lightOf(spell, lightUnits) : undefined });
  const casts: LightCast[] = found.map((s) => ({ key: s.spell, name: s.name, run: () => castNow(s.spell, s.level, s.name, s.usesPerDay) }));
  return <LightRingHost view={view} casts={casts} />;
}
