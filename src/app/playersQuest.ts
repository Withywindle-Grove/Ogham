// The player's Quest (scene-build SB17, "Quest"; #1691; page 97, 97-P10, 97-P11, 97-Q7, approved 2026-12-21): every hook
// and rumour they were given, sorted for the sheet. The reads and the archive's tap are usePlayersNotices.tsx's, which the
// Scene's notices share; QuestSheet.tsx draws it.
//   - A hook is open until its player archives it (for themselves alone) or the GM ends it: then it is in the fold.
//   - Rumours stand under the area directly above the place where they were heard (#2055), the area of the newest first,
//     the newest first in each. Where the player may know no area, the place itself is the heading.
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { PlayerMarks, SendPlace } from '../modules/expedition/playerMarks.ts';
import type { CallSend } from '../modules/library/callCards.ts';
import type { SentHooks } from '../modules/library/sentHooks.ts';
import { isArchived, newestFirst, originOf, paysOf, theirs, type PlayersCalls, type ToldWords } from './playersNotices.ts';

/** A hook or a rumour on the sheet. */
export interface QuestCard {
  send: CallSend;
  /** "For the party", "Heard by Wren". */
  who: string;
  told: ToldWords;
  /** The GM ended it. */
  ended: boolean;
}

/** The rumours heard in one area, or at one place with no area; `name` null where the player may know neither. */
export interface RumourPlace {
  name: string | null;
  cards: QuestCard[];
}

export interface Quest {
  /** The open hooks, newest first. */
  hooks: QuestCard[];
  /** Archived or ended, newest first. */
  shut: QuestCard[];
  places: RumourPlace[];
}

export interface QuestView extends Quest {
  /** The first read is on its way. */
  loading: boolean;
  /** The newest read of a part of it got no answer: what stands may be old. */
  unread: boolean;
  /** The sheet opens: read again behind it, for a place named since. */
  open: () => void;
  archive: (card: QuestCard) => void;
}

export function questOf({
  calls,
  playerId,
  marks,
  places,
  sent,
  units,
  tapped,
}: {
  calls: PlayersCalls | null;
  playerId: string;
  marks: PlayerMarks | null;
  places: ReadonlyMap<string, SendPlace> | null;
  sent: SentHooks | null;
  units: TimeUnits;
  tapped: ReadonlyMap<string, boolean>;
}): Quest {
  const quest: Quest = { hooks: [], shut: [], places: [] };
  for (const send of theirs(calls, playerId).sort(newestFirst)) {
    const whom = send.actorId === null ? 'the party' : send.actorName?.trim() || 'your character';
    const place = places?.get(send.id);
    if (send.kind === 'hook') {
      const ended = sent?.ended.has(send.id) ?? false;
      const card: QuestCard = { send, who: `For ${whom}`, told: { words: send.body, pays: paysOf(send), origin: originOf(sent?.givers.get(send.id), place, units) }, ended };
      (ended || isArchived(send.id, marks, tapped) ? quest.shut : quest.hooks).push(card);
      continue;
    }
    // Under its area a card names its own place; under the place itself it says the day alone. A name is all a player is
    // sent, so an area and a place of one name are one heading.
    const area = place?.areaName ?? null;
    const name = area ?? place?.placeName ?? null;
    const card: QuestCard = { send, who: `Heard by ${whom}`, told: { words: send.body, pays: '', origin: originOf(undefined, place && (area === null ? { ...place, placeName: null } : place), units) }, ended: false };
    const group = quest.places.find((p) => p.name === name);
    if (group) group.cards.push(card);
    else quest.places.push({ name, cards: [card] });
  }
  return quest;
}
