// The players' place card and the Knowledge the GM shares (plan dec-9-the-players-scene, row P4; rulings p4s-1, p4s-2,
// p4s-4 in docs/design/rulings/p4-sitting-2026-11-20.md; p2p-24; mc-35; rp-7). Data and words only; the screens are in
// src/app/PlayersPlaceCard.tsx and src/app/KnowledgeSheet.tsx. The database decides what a player may read
// (supabase/migrations/20261121230000_p4_players_place_card.sql): this file only shapes what it sends.
//   * The GM's eye on a section of a place's Knowledge (placeKnowledge.share): shared with everyone in the campaign, at
//     once, logged, with Undo. The section's words are copied from the pack by the database, never sent by the app.
//   * A player's card (public.place_card_for_players): for each of their groups whose place is shown to them, the
//     place's number and name, the places it sits in whose names count as shown (the trail, top first; ppf-1), and the
//     other places of its Area the group was shown, each with its number and its first shown piece (ppf-4).
//   * A player's "What everyone knows" (public.knowledge_for_players): the sections the GM shared, of the place a group is
//     at, the places it sits in and the other places of its Area.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { clockShown, type Amount, type TimeUnits } from './clock.ts';
import { readPlaceFacts, type PlaceFacts, type PlaceSection } from './placeFacts.ts';
import type { ChainEntry, PlayersRule } from './placeRules.ts';
import { isArea, keyedName } from './placeTree.ts';
import { readsAs } from './placePlay.ts';
import { placeOwnActions, type PlayerAction } from './playerActions.ts';
import { knowledgeSentence } from './placeLog.ts';

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

// The GM's eye -------------------------------------------------------------------------------------------------------

/** One section's share, as the GM reads it (public.knowledge_shares); `group`: whose page it was shared on. */
export interface KnowledgeShare {
  group: number;
  packId: string;
  entryId: string;
  /** The section's place in the pack's `gm.sections` (PlaceSection.at). */
  sectionAt: number;
  shared: boolean;
  /** The campaign clock when it was last shared. */
  sharedClock: number;
}

/** The campaign's shares, newest first (the GM's alone); null when they can't be read. */
export async function loadKnowledgeShares(db: Db, campaignId: string): Promise<KnowledgeShare[] | null> {
  const { data, error } = await db.from('knowledge_shares').select('group_number, pack_id, entry_id, section_at, shared, shared_clock').eq('campaign_id', campaignId).eq('undone', false).order('updated_at', { ascending: false }).order('id');
  if (error) return null;
  return (data ?? []).map((r) => ({
    group: Number(r.group_number),
    packId: String(r.pack_id),
    entryId: String(r.entry_id),
    sectionAt: Number(r.section_at),
    shared: r.shared === true,
    sharedClock: Number(r.shared_clock ?? 0),
  }));
}

/**
 * The share of one section, if it is shared now; null when it isn't (never shared, or taken back). Shared on any group's
 * page, it is everyone's in the campaign (Francis, 2026-12-23). A share made before an Update renamed the place is stored
 * under an id it had (`oldIds`); where a group has one under each, the newest decides, as the players' read does
 * (20261223235000_reads_1924_new_eyes.sql; hard rule 5). `shares` newest first.
 */
export function shareOf(shares: readonly KnowledgeShare[], at: { packId: string; entryId: string; oldIds?: readonly string[]; sectionAt: number }): KnowledgeShare | null {
  const rows = shares.filter((s) => s.packId === at.packId && (s.entryId === at.entryId || !!at.oldIds?.includes(s.entryId)) && s.sectionAt === at.sectionAt);
  return rows.find((s, i) => s.shared && rows.findIndex((r) => r.group === s.group) === i) ?? null;
}

/**
 * The GM's eye on a section of a place's Knowledge (p4s-2, mc-35): shared with everyone in the campaign, or taken back
 * from everyone; `group` is the group whose page the GM is on. Logged, with Undo. Its answer is the section's share row
 * (its id), what the toast's Undo is on (#711); null when there is none.
 */
export const setKnowledgeShare = defineCommand({
  name: 'placeKnowledge.share',
  describe: knowledgeSentence,
  // The GM's first share of a Knowledge section makes its row (P4, p4s-2); Undo marks it undone; sharing again or taking it back is an update and goes back the usual way; the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { campaignId: string; group: number; packId: string; entryId: string; sectionAt: number; share: boolean }) => ({ campaignId: input.campaignId }),
  allowed: (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId),
  wrote: (_input, shareId: string | null) => (shareId ? { table: 'knowledge_shares', id: shareId } : null),
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    const { data, error } = await db.rpc('set_knowledge_share', { campaign: input.campaignId, group_no: input.group, pack: input.packId, entry_id: input.entryId, section_at: input.sectionAt, share: input.share });
    const row = data as { id?: unknown } | null;
    return error ? fromError(error) : ok(typeof row?.id === 'string' ? row.id : null);
  },
});

export const PLACE_KNOWLEDGE_COMMANDS = [setKnowledgeShare] as const;

/** What the "turn N" words need: where the step count starts and the step on the clock, and the campaign's units. */
export interface TurnClock {
  /** Where the count starts: the last change of method, else the expedition's start (`turnClockOf`, EB7). */
  startedAt: number;
  step: Amount;
  units: TimeUnits;
}

/**
 * When a section was shared, in the strip's own step words ("turn 9"), counted in the expedition under way; null when it
 * was shared before it began, or no expedition's step is known (the line then says "Shared." alone). Pure.
 */
export function sharedStep(clock: number, turns: TurnClock | null): string | null {
  if (!turns || clock < turns.startedAt) return null;
  const step = clockShown(clock, turns.units, { expedition: { startedAt: turns.startedAt, step: turns.step } }).step;
  return step ? `${step.unit} ${step.number}` : null;
}

/** The players' line under a shared section's row (PL1, PR4): "Shared, turn 9.", or "Shared." with no step to name. */
export const sharedLine = (clock: number, turns: TurnClock | null): string => {
  const step = sharedStep(clock, turns);
  return step ? `Shared, ${step}.` : 'Shared.';
};

/**
 * The GM's line under a shared section (KN1; sf-13, sf-21): "Shared with the party: all of The Drowned Harbour, turn 9."
 * With no reach to name, "Shared with the party, turn 9.". A split party is still "the party": a section is everyone's. Pure.
 */
export const sharedWithLine = (clock: number, turns: TurnClock | null, reach: string | null = null): string => {
  const step = sharedStep(clock, turns);
  const head = reach ? `Shared with the party: all of ${reach}` : 'Shared with the party';
  return step ? `${head}, ${step}.` : `${head}.`;
};

/** The GM's line under an open section not shared (KN1): how far a share would reach; null with no reach to name. Pure. */
export const notSharedLine = (reach: string | null): string | null => (reach ? `Not shared. A share reaches the party at every place in ${reach}.` : null);

/** One part of a place's Knowledge: the pack entry a share of its sections names, its name, its facts. */
export interface KnowledgePart {
  entryId: string;
  name: string;
  facts: PlaceFacts;
}

/** A place's Knowledge (sf-13; fxl-3): its own; its Area's, kept apart; and how far a share of its own reaches. */
export interface PlaceKnowledgeParts {
  own: PlaceFacts;
  /**
   * The nearest Area above the place in its chain, at any depth, with or without knowledge, whatever the place's type
   * (fxl-3); null for an Area, a Region and a place with no Area above it. A share of its sections reaches every place
   * in it, and their lines name it.
   */
  area: KnowledgePart | null;
  /**
   * The place whose every place a share of the place's own sections reaches (sf-21, as built; SB-8, G-294): its parent,
   * else (an Area, a Region, a place with no parent) the place itself; null unread.
   */
  reach: string | null;
}

/**
 * A place's Knowledge from its own facts and its chain (the place, then the places it sits in; [] while unread): at
 * every place inside an Area, of any type and at any depth, the nearest Area's part under its own (sf-13 widened by
 * fxl-3; the Region's is never added). A share of a place's own section reaches every place of its parent, and of an
 * Area's section every place in it, as `knowledge_for_players` reads (sf-21). Pure.
 */
export function knowledgeParts(own: PlaceFacts, chain: readonly Pick<ChainEntry, 'entryId' | 'name' | 'data'>[]): PlaceKnowledgeParts {
  const [here, parent] = chain;
  if (!here) return { own, area: null, reach: null };
  // The chain's types are in the new words (`loadPlaceChain` reads them by the pack's version, E-D2).
  const areaOf = (entry: Pick<ChainEntry, 'data'>) => isArea({ type: typeof entry.data.type === 'string' ? entry.data.type : '' });
  const holder = areaOf(here) || here.data.type === 'region';
  const above = holder ? undefined : chain.slice(1).find(areaOf);
  const area = above ? { entryId: above.entryId, name: above.name, facts: readPlaceFacts(above.data) } : null;
  return { own, area, reach: !holder && parent ? parent.name : here.name };
}

/** The sections a sheet shows, the place's own first, then its Area's, each with the part a share of it names. Pure. */
export const knowledgeSections = (parts: PlaceKnowledgeParts): { from: 'own' | 'area'; section: PlaceSection }[] => [
  ...parts.own.sections.map((section) => ({ from: 'own' as const, section })),
  ...(parts.area?.facts.sections ?? []).map((section) => ({ from: 'area' as const, section })),
];

/** The sheet's foot (frame 7b): "1 of 3 sections shared." */
export const sharedCount = (shared: number, of: number): string => `${shared} of ${of} ${of === 1 ? 'section' : 'sections'} shared.`;

// A player's card ------------------------------------------------------------------------------------------------------

/** A place on a player's card: its campaign id, its number ('' for none) and its name as players know it. */
export interface KnownPlace {
  placeId: string;
  key: string;
  name: string;
  /** A known Location's second line (ppf-4, PL1b): the first piece the group was shown there; '' for none. */
  line?: string;
}

/** What a player's device reads for one of their groups' place (public.place_card_for_players). */
export interface PlayersPlaceCard {
  group: number;
  here: KnownPlace;
  /** The places it sits in whose names count as shown (ppf-1: one shown, or a place inside it shown), top first. */
  trail: string[];
  /** The Area it sits in directly, when its name counts as shown: the right card's heading; null otherwise (no stand-in). */
  area: string | null;
  /** The other places of its Area the group was shown, by number, each with its first shown piece (ppf-4). */
  known: KnownPlace[];
  /**
   * The place's own activities, then its Area's (SC4, SC5; sl-8, sb-2), in the pack's order: the `activities` row the
   * database sends only for a place shown to the group (#915). Empty when it sends none.
   */
  activities: PlayerAction[];
}

/** A place's name with its number, "1. The Jetty" (p2p-3), by the place page's own rule. */
export const numbered = (place: Pick<KnownPlace, 'key' | 'name'>): string => keyedName(place.key || null, place.name);

/** The rows of public.place_card_for_players, by group. Pure. */
export function readPlaceCards(rows: readonly Record<string, unknown>[]): Map<number, PlayersPlaceCard> {
  const out = new Map<number, PlayersPlaceCard>();
  const sorted = [...rows].sort((a, b) => Number(a.at ?? 0) - Number(b.at ?? 0));
  for (const r of sorted) {
    if (r.kind !== 'here') continue;
    const group = Number(r.group_number);
    out.set(group, { group, here: { placeId: text(r.place_id), key: text(r.key), name: text(r.name) }, trail: [], area: null, known: [], activities: [] });
  }
  for (const r of sorted) {
    const card = out.get(Number(r.group_number));
    if (!card) continue;
    if (r.kind === 'trail' && text(r.name)) card.trail.push(text(r.name));
    if (r.kind === 'area' && text(r.name)) card.area = text(r.name);
    if (r.kind === 'known' && text(r.place_id)) card.known.push({ placeId: text(r.place_id), key: text(r.key), name: text(r.name), line: text(r.line) });
    if (r.kind === 'activities') card.activities = readActivitiesLine(r.line);
  }
  return out;
}

/**
 * The `activities` row's line (#915): a JSON text `{"place": [...] | null, "area": [...] | null}`, the place's entry's
 * `playerActions` and its Area's as the pack writes them, shaped by `placeOwnActions`. Words that are not that JSON read
 * as none.
 */
function readActivitiesLine(line: unknown): PlayerAction[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text(line));
  } catch {
    return [];
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return [];
  const { place, area } = parsed as Record<string, unknown>;
  return placeOwnActions({ playerActions: place }, { playerActions: area });
}

/** A player's cards; null when they can't be read (the screen keeps its last good read). */
export async function loadPlayersPlaceCards(db: Db, campaignId: string, asPlayer?: string): Promise<Map<number, PlayersPlaceCard> | null> {
  const { data, error } = await db.rpc('place_card_for_players', readsAs(campaignId, asPlayer));
  if (error) return null;
  return readPlaceCards((data ?? []) as Record<string, unknown>[]);
}

/** A section the GM shared, as a player's group reads it (public.knowledge_for_players). */
export interface SharedKnowledge {
  group: number;
  id: string;
  /** The place it is knowledge of, as players know it: the place they're at where that holds it, else '' for one not known. */
  placeName: string;
  section: PlaceSection;
  sharedClock: number;
}

/** The rows of public.knowledge_for_players, read by the Knowledge sheet's own reader (pf-18b). Pure. */
export function readSharedKnowledge(rows: readonly Record<string, unknown>[]): SharedKnowledge[] {
  return rows.flatMap((r): SharedKnowledge[] => {
    const section = readPlaceFacts({ gm: { sections: [{ heading: text(r.heading), text: r.body ?? null }] } }).sections[0];
    if (!section) return [];
    return [{ group: Number(r.group_number), id: text(r.share_id), placeName: text(r.place_name), section, sharedClock: Number(r.shared_clock ?? 0) }];
  });
}

/** What a player's groups have been shared; null when it can't be read. */
export async function loadPlayersKnowledge(db: Db, campaignId: string, asPlayer?: string): Promise<SharedKnowledge[] | null> {
  const { data, error } = await db.rpc('knowledge_for_players', readsAs(campaignId, asPlayer));
  if (error) return null;
  return readSharedKnowledge((data ?? []) as Record<string, unknown>[]);
}

// The Rules list (rp-7) ------------------------------------------------------------------------------------------------

/** The rules under each place's name, the place the party is at first, then in the read's order (PR5b). Pure. */
export function rulesByPlace<R extends Pick<PlayersRule, 'placeName'>>(rules: readonly R[], here: string): [string, R[]][] {
  const groups = new Map<string, R[]>();
  if (rules.some((r) => r.placeName === here)) groups.set(here, []);
  for (const rule of rules) groups.set(rule.placeName, [...(groups.get(rule.placeName) ?? []), rule]);
  return [...groups.entries()];
}

// A known Location's pieces (p4s-4) ------------------------------------------------------------------------------------

/** A piece a player was shown: its words and its lead-in ('' for none). */
export interface ShownPiece {
  id: string;
  kind: string;
  text: string;
  lead: string;
}

/**
 * The pieces of a place a player's group was shown, each once (a piece shown on two visits is one piece), the
 * description first, then the others in the order first shown (p2p-24's book format: the read sends no place in the
 * book's order, which would hint at the pieces still hidden). Pure.
 */
export function bookFormat<P extends { id: string; kind: string }>(pieces: readonly P[]): P[] {
  const once = [...new Map(pieces.map((p) => [p.id, p])).values()];
  return [...once.filter((p) => p.kind === 'description'), ...once.filter((p) => p.kind !== 'description')];
}
