// The GM's flag on a character using a switched-off piece (docs/specs/supplement-switches.md, "The GM's flag", C4,
// ticket #329; mockup december/56, frame 56-4, approved 2026-11-30; sp-5, sp-15). A piece is a supplement's pick-many
// member (a new class or kindred) or its GM toolkit or adventure article, off in this campaign as the gates read it
// (`pickOff`, `partOff` through `gateOf`); who uses it comes from #314's `entryUses` over the campaign's characters as
// the GM reads them (`loadUsesWorld`, pieceUsers.ts), as the Rules tab's "Used by 2 characters" does (#328). The words
// are page 56's: the card's and the sheet's line "Uses Ash-kin, off in this campaign"; the pop-up "Ash-kin is off in
// this campaign", "Switched off on 2 December, in New kindreds. Wren keeps it on their sheet.", "Pell uses it too.",
// and its one button "Turn Ash-kin back on". The GM's screens only: a player sees nothing new (pt-13 stands). Pure.
import { gateOf, listOf, partKey, pickKey, switchedOffAt } from './campaignAllowed.ts';
import { entryUses } from './entryUses.ts';
import type { Choices } from './optionGate.ts';
import { partKeys, pieceKey, whoUsesWords, type UsesWorld } from './pieceUsers.ts';
import { pickOff, type SupplementGroup } from './supplementGroups.ts';
import type { SupplementPart } from './supplementParts.ts';

/** An entry as the flag reads it: the campaign's stacked entries of one pack (`CampaignSetting.all`). */
interface FlagEntry {
  kind: string;
  packEntryId: string;
  data: Record<string, unknown>;
}

/** One attached pack as the flag reads it (`CampaignPack`): its link, its stored choices, its parts and groups. */
export interface FlagLink {
  id: string;
  packId: string;
  optionChoices: Choices;
  parts?: readonly SupplementPart[];
  groups?: readonly SupplementGroup[];
}

/** A switched-off piece some character uses. */
export interface OffPiece {
  /** The piece's name: "Ash-kin", "Fen herbs and remedies". */
  name: string;
  /** The pack link it is switched on (the one `rules.setOptions` turns it back on). */
  linkId: string;
  packId: string;
  /** Its reserved key in the link's choices: "$pick:ash-kin", "$part:herbs" (campaignAllowed.ts). */
  key: string;
  /** A member's id, to allow it back (`withPicks`); absent on a part. */
  memberId?: string;
  /** A part, to allow it back (`withPartAllowed`: an adventure turns its own rules on with it, sp-4); absent on a member. */
  part?: SupplementPart;
  /** The characters using it, oldest first. */
  users: readonly { id: string; name: string }[];
}

const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * Every switched-off piece the campaign's characters use, pack by pack in the order given, each pack's members first
 * (in the pack's order), then its articles. A pack with neither parts nor groups has no switch, so no piece. `entries`
 * are the campaign's entries (each with its pack); a rules part is never switched (it is the supplement's own rules).
 */
export function offPiecesInUse(links: readonly FlagLink[], entries: readonly (FlagEntry & { packId: string })[], world: UsesWorld): OffPiece[] {
  const pieces: OffPiece[] = [];
  for (const link of links) {
    const gate = gateOf({ optionChoices: link.optionChoices, ...(link.parts ? { parts: link.parts } : {}), ...(link.groups ? { groups: link.groups } : {}) });
    if (!gate) continue;
    const own = entries.filter((e) => e.packId === link.packId);
    const usersOf = (keys: readonly string[]) => {
      const ids = new Set<string>();
      for (const uses of entryUses(keys, world, link.packId).values()) for (const use of uses) if (use.characterId) ids.add(use.characterId);
      return world.characters.filter((c) => ids.has(c.id)).map((c) => ({ id: c.id, name: c.name }));
    };
    for (const entry of own) {
      if ((entry.kind !== 'class' && entry.kind !== 'race') || !pickOff(entry, gate)) continue;
      const users = usersOf([pieceKey(entry)]);
      if (users.length > 0) pieces.push({ name: words(entry.data.name) || entry.packEntryId, linkId: link.id, packId: link.packId, key: pickKey(entry.packEntryId), memberId: entry.packEntryId, users });
    }
    for (const part of link.parts ?? []) {
      if (part.kind === 'rules' || gate.allowed?.includes(part.id)) continue;
      const users = usersOf(partKeys(own, part.id));
      if (users.length > 0) pieces.push({ name: part.name, linkId: link.id, packId: link.packId, key: partKey(part.id), part, users });
    }
  }
  return pieces;
}

/** The switched-off pieces one character uses, in the order `offPiecesInUse` gives them. */
export const flagsOf = (pieces: readonly OffPiece[], characterId: string): OffPiece[] => pieces.filter((p) => p.users.some((u) => u.id === characterId));

/** The card's and the sheet's line (56-4): "Uses Ash-kin, off in this campaign". */
export const flagLineWords = (name: string): string => `Uses ${name}, off in this campaign`;

/** The pop-up's title (56-4): "Ash-kin is off in this campaign". */
export const flagTitleWords = (name: string): string => `${name} is off in this campaign`;

/** The pop-up's one button (56-4): "Turn Ash-kin back on". */
export const turnBackOnWords = (name: string): string => `Turn ${name} back on`;

/** "2 December", in the device's own time zone. '' when the time can't be read. */
export function dayMonth(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '' : `${at.getDate()} ${at.toLocaleString('en-GB', { month: 'long' })}`;
}

/**
 * The pop-up's line (56-4): "Switched off on 2 December, in New kindreds. Wren keeps it on their sheet." The date comes
 * from the change's own logged event (`switchedOffAt`) and the list from the pack (`listOf`); without a list, "Switched
 * off on 2 December."; with no logged switch-off (never allowed, or the log can't be read), that sentence is left out.
 * The app keeps no pronoun for a character, so "their" stands for the drawn "her" (a departure, ⚑ in #329's text).
 */
export function offSinceWords(at: string | null, list: string | null, character: string): string {
  const day = at ? dayMonth(at) : '';
  const since = day ? `Switched off on ${day}${list ? `, in ${list}` : ''}.` : '';
  return [since, `${character} keeps it on their sheet.`].filter(Boolean).join(' ');
}

/** Who else uses it (56-4): "Pell uses it too.", "Pell and Ada use it too.", "Pell, Ada and 3 more use it too."; '' with no one. */
export function othersWords(others: readonly string[]): string {
  const who = whoUsesWords(others);
  return who ? `${who.slice(0, -1)} too.` : '';
}

/** A logged change as `switchedOffAt` reads it (core/events.ts LogEvent). */
type LoggedChange = Parameters<typeof switchedOffAt>[0][number];

/** What the pop-up says of a piece for one character: its title, its line, who else, its button. */
export interface FlagWords {
  line: string;
  title: string;
  since: string;
  others: string;
  button: string;
}

/**
 * The words of one flag for one character (56-4), reading when it was switched off from the campaign's
 * `rules.setOptions` lines (`events`, loadCommandLog; null when they can't be read) and where from its pack.
 */
export function flagWords(piece: OffPiece, characterId: string, link: Pick<FlagLink, 'parts' | 'groups'>, entries: readonly FlagEntry[], events: readonly LoggedChange[] | null): FlagWords {
  const me = piece.users.find((u) => u.id === characterId)?.name ?? '';
  const at = events ? (switchedOffAt(events, piece.linkId, piece.key)?.at ?? null) : null;
  return {
    line: flagLineWords(piece.name),
    title: flagTitleWords(piece.name),
    since: offSinceWords(at, listOf(piece.key, link, entries), me),
    others: othersWords(piece.users.filter((u) => u.id !== characterId).map((u) => u.name)),
    button: turnBackOnWords(piece.name),
  };
}
