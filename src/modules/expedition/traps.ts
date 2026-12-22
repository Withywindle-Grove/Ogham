// A trap on entering (DT5 of docs/specs/dungeon-turn.md; #951; frame 82-8 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10; stories 43 to 47). When a
// group's visit is at a place whose pack gives a hazard a `chance`, the GM is asked once on that visit: the trap's name
// and key, its chance with its die, on whom (`on: "first"`, the front of the marching order), Sprung / Not sprung. The
// answer is the built check result (`check.record`, source `location`, keyed by the visit and the hazard), so it is
// logged with Undo and the next reader knows it was answered. A trap found and shown (its look's piece shown, DT3)
// asks no more. No screen here: src/app/TrapCard.tsx.
import { arrange, type Rows } from '../../core/marchingRows.ts';
import { groupOf } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import { joinNames } from '../library/kindredLines.ts';
import { chanceText } from './checks.ts';
import { readHazards, type PackHazard } from './hazards.ts';
import { withPieces } from './hiddenHere.ts';
import { loadGroupMembers } from './groupPlay.ts';
import { loadMarchers, loadMarchingOrders } from './marchingPlay.ts';
import type { GroupPlace } from './placePlay.ts';
import { loadPlaceChain } from './placeRules.ts';

/** The front of a check result's key for a trap's answer: `trap:<visit>:<hazard>`. */
export const TRAP_KEY = 'trap:';

/** A trap's answer's key on a visit (a check result's `check_key`). */
export const trapKey = (visitId: string, hazardKey: string): string => `${TRAP_KEY}${visitId}:${hazardKey}`;

export const TRAP_WORDS = {
  /** The counter: "The party entered 3. Chapel"; "Group 2 entered 3. Chapel" while the party is split. */
  entered: (group: string | null, place: string) => `${group ?? 'The party'} entered ${place}`,
  /** "The pit in 3": the pack's name, then the place's key; the name alone where the place has none. */
  title: (name: string, key: string | null) => (key ? `${name} in ${key}` : name),
  springs: (chance: string) => `Springs on ${chance}`,
  on: (front: readonly string[]) => (front.length > 0 ? `On whoever walks first: ${joinNames(front)} (front).` : 'On whoever walks first.'),
  sprung: 'Sprung',
  notSprung: 'Not sprung',
  /** The fold that holds the trap's words (its trigger, its effect, its page). */
  words: (name: string) => `${name}’s words`,
  trigger: 'Trigger',
  effect: 'Effect',
  noWords: 'The pack gives no more words for it.',
  toast: (sprung: boolean, title: string) => `${sprung ? 'Sprung' : 'Not sprung'}: ${title}`,
} as const;

/** One trap that asks, as the card shows it. */
export interface TrapAsk {
  /** Its answer's key (`trapKey`). */
  checkKey: string;
  /** The hazard's key on the place ("hazard-0"), as Hidden here keys it. */
  hazardKey: string;
  name: string;
  /** "The pit in 3". */
  title: string;
  /** "1–3 on d8". */
  chance: string;
  /** The die it is rolled on ("d8"), null when the pack names none. */
  die: string | null;
  /** It falls on the front of the marching order (`on: "first"`). */
  onFirst: boolean;
  trigger: string | null;
  effect: string | null;
  source: string | null;
}

/**
 * The traps to ask about on a visit, in the pack's order: each hazard with a chance, unless it is found (its look shown
 * to the group, `found` by hazard key) or already answered on this visit (`answered`, by check key).
 */
export function trapsToAsk(input: { visitId: string; key: string | null; hazards: readonly PackHazard[]; found: ReadonlySet<string>; answered: ReadonlySet<string> }): TrapAsk[] {
  return input.hazards.flatMap((h, i): TrapAsk[] => {
    const hazardKey = `hazard-${i}`;
    const checkKey = trapKey(input.visitId, hazardKey);
    if (!h.chance || h.chance.on.length === 0 || input.found.has(hazardKey) || input.answered.has(checkKey)) return [];
    return [
      {
        checkKey,
        hazardKey,
        name: h.name,
        title: TRAP_WORDS.title(h.name, input.key),
        chance: chanceText(h.chance),
        die: h.chance.die ?? null,
        onFirst: h.on === 'first',
        trigger: h.trigger,
        effect: h.effect,
        source: h.source,
      },
    ];
  });
}

/** Who walks first in a group's marching order as it shows (who has left dropped, newcomers at the back), by id; empty with no one. */
export function frontOf(rows: Rows, party: readonly string[]): string[] {
  return arrange(rows, party)[0] ?? [];
}

/** What the card reads for a visit: the traps that ask, and the names at the front of the group's order. */
export interface TrapsHere {
  traps: TrapAsk[];
  front: string[];
}

/**
 * The GM's read for a group's visit at a place made from a pack: the place's hazards (its own entry), the trap answers
 * already recorded on this visit, and who walks first in the group, by name. Null when something can't be read.
 */
export async function loadTrapsHere(db: Db, campaignId: string, row: GroupPlace): Promise<TrapsHere | null> {
  const pack = row.place?.pack;
  if (!pack) return { traps: [], front: [] };
  const chain = await loadPlaceChain(db, pack.packId, pack.entryId);
  if (!chain) return null;
  const hazards = readHazards(chain[0]?.data ?? {});
  if (!hazards.some((h) => h.chance && h.chance.on.length > 0)) return { traps: [], front: [] };
  const [results, orders, marchers, members] = await Promise.all([
    db.from('check_results').select('check_key').eq('campaign_id', campaignId).eq('source', 'location').eq('undone', false),
    loadMarchingOrders(db, campaignId),
    loadMarchers(db, campaignId),
    loadGroupMembers(db, campaignId),
  ]);
  if (results.error || orders === 'error' || !marchers || !members) return null;
  const answered = new Set(((results.data ?? []) as { check_key?: unknown }[]).map((r) => String(r.check_key ?? '')).filter((k) => k.startsWith(TRAP_KEY)));
  const appearances = new Map(hazards.map((h, i) => [`hazard-${i}`, h.appearance]));
  const found = new Set(
    withPieces(
      hazards.map((h, i) => ({
        key: `hazard-${i}`,
        name: h.name,
        trigger: h.trigger,
        chance: null,
      })),
      appearances,
      row.pieces,
    )
      .filter((h) => h.piece?.shown)
      .map((h) => h.key),
  );
  const traps = trapsToAsk({
    visitId: row.id,
    key: pack.key || null,
    hazards,
    found,
    answered,
  });
  const party = marchers.filter((m) => groupOf(members, m.id) === row.group);
  const order = orders.find((o) => o.group === row.group);
  const nameOf = new Map(party.map((m) => [m.id, m.name]));
  const front = frontOf(
    order?.rows ?? [],
    party.map((m) => m.id),
  ).flatMap((id) => nameOf.get(id) ?? []);
  return { traps, front };
}
