// The words of the GM's note on what a player added (PLT10, #1843; page 99, 99-G3, 99-H1, approved 2026-12-22): the line
// itself, "Brannoch added 30 silver and a rope.", and what its Undo says, "20 of 30 silver came back. Brannoch spent 10."
import type { Player } from '../core/gmCampaign.ts';
import { listWords, STASH_NAME } from '../core/nameWords.ts';
import { aOrAn } from '../modules/characters/patrons.ts';
import type { AddedNote, AddedThing, TakenBack } from '../modules/inventory/addedNotes.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { coinAmountIn } from '../modules/inventory/purse.ts';
import { skillName } from '../modules/library/skillName.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { SetIconName } from '../ui/iconSet.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';

/** What the words are read from: the campaign's players with their characters, and its setting. */
export interface AddedNames {
  players: readonly Player[];
  setting: Pick<CampaignSetting, 'all' | 'rulesSets'> | null;
}

/** The most things a note names; of more, the rest are a count, and the log has them all. */
const NAMED = 5;

const count = (n: number) => n.toLocaleString('en');
const coinWords = ({ setting }: AddedNames) => coinAmountIn(denominationsOf(setting?.rulesSets ?? []));

/** An item's name inside a sentence: "rope". One that reads as a name ("Oath of the Reeds", "Wren’s map") stays as written. */
function inSentence(name: string): { words: string; named: boolean } {
  const named = /\p{Lu}/u.test(name.slice(1)) || /^\S*['’]s?\s/.test(name) || !/^\p{L}/u.test(name);
  return { words: named ? name : name.charAt(0).toLocaleLowerCase() + name.slice(1), named };
}

/** "a rope", "an eelskin bag", "iron spikes", "Oath of the Reeds", "reed arrow ×20". */
export function itemWords(name: string, qty: number): string {
  const { words, named } = inSentence(name.trim());
  if (qty > 1) return `${words} ×${count(qty)}`;
  // Of "a bag for all its wicks" the bag says whether it is one.
  const head = words.split(/,| (?:of|for|with|in|on|from|and) /)[0]!;
  return named || /[^s]s$/.test(head) ? words : aOrAn(words);
}

const amountWords = (thing: { kind: string; what: string }, n: number, names: AddedNames) => (thing.kind === 'coin' ? coinWords(names)(thing.what, n) : itemWords(thing.what, n));

const charactersOf = (playerUserId: string, { players }: AddedNames) => players.find((p) => p.userId === playerUserId)?.characters ?? [];

/** Whom the note names: the player's character the things are on, else the one they play, else the player. */
function adder(note: Pick<AddedNote, 'playerUserId' | 'things'>, names: AddedNames): { id: string | null; name: string } {
  const own = charactersOf(note.playerUserId, names);
  const on = own.find((c) => note.things.some((t) => t.actorId === c.id)) ?? own.find((c) => c.active);
  return on ?? { id: null, name: names.players.find((p) => p.userId === note.playerUserId)?.name ?? 'A player' };
}

function skillWords({ what, actorId }: AddedThing, note: AddedNote, names: AddedNames): string {
  const ref = charactersOf(note.playerUserId, names).find((c) => c.id === actorId)?.classRef;
  const skills = entryByRef(names.setting?.all, 'class', ref)?.data.skills as { names?: Record<string, unknown> } | undefined;
  const own = skills?.names?.[what];
  return typeof own === 'string' && own.trim() ? own.trim() : (skillName(what, names.setting?.rulesSets ?? []) ?? what);
}

/** Where a thing is, when it is not on the one the note names: " (Party Stash)", " (Pim)". */
function placeWords(thing: AddedThing, onto: string | null, note: AddedNote, names: AddedNames): string {
  if (thing.locationId !== null) return ` (${STASH_NAME})`;
  const other = thing.actorId === onto ? undefined : charactersOf(note.playerUserId, names).find((c) => c.id === thing.actorId);
  return other ? ` (${other.name})` : '';
}

/** The note's line: "Brannoch added 30 silver and a rope and moved skill points: Soft boots −1, Wick lore +1." */
export function addedWords(note: AddedNote, names: AddedNames): string {
  const { id, name } = adder(note, names);
  const where = (thing: AddedThing) => placeWords(thing, id, note, names);
  const added = note.things.filter((t) => t.kind !== 'points').map((t) => amountWords(t, t.qty, names) + where(t));
  // One more than are named is named too: "and 1 more thing" is no shorter.
  const shown = added.length > NAMED + 1 ? [...added.slice(0, NAMED), `${added.length - NAMED} more things`] : added;
  const points = note.things.filter((t) => t.kind === 'points').map((t) => `${skillWords(t, note, names)} ${t.qty < 0 ? '−' : '+'}${Math.abs(t.qty)}${where(t)}`);
  const did = [...(shown.length > 0 ? [`added ${listWords(shown)}`] : []), ...(points.length > 0 ? [`moved skill points: ${points.join(', ')}`] : [])];
  return `${name} ${did.join(' and ')}.`;
}

/** The note's mark: the frame's coins, and for a note with no coin the pack's or the scroll of a skill. */
export function addedIcon({ things }: Pick<AddedNote, 'things'>): SetIconName {
  if (things.some((t) => t.kind === 'coin')) return 'two-coins';
  return things.some((t) => t.kind === 'item') ? 'knapsack' : 'scroll-quill';
}

/** What the note's Undo did: "20 of 30 silver and a rope came back. Brannoch spent 10. Not there any more: a horn lantern." */
export function takenBackWords(taken: readonly TakenBack[], note: AddedNote, names: AddedNames): string {
  const things = taken.filter((t) => t.kind !== 'points');
  const points = taken.filter((t) => t.kind === 'points');
  const back = things.filter((t) => t.back > 0).map((t) => {
    if (t.back >= t.added) return amountWords(t, t.added, names);
    return `${count(t.back)} of ${t.kind === 'coin' ? amountWords(t, t.added, names) : itemWords(t.what, t.added)}`;
  });
  const missing = (kind: TakenBack['kind']) => things.filter((t) => t.kind === kind && t.back < t.added);
  const spent = missing('coin');
  const gone = missing('item');
  const said: string[] = [];
  if (back.length > 0) said.push(`${listWords(back)} came back.`);
  else if (things.length > 0) said.push('Nothing came back.');
  if (spent.length > 0) {
    // The one coin is named already, in the sentence before.
    const amounts = spent.map((t) => (spent.length === 1 && t.back > 0 ? count(t.added - t.back) : amountWords(t, t.added - t.back, names)));
    said.push(`${adder(note, names).name} spent ${listWords(amounts)}.`);
  }
  if (gone.length > 0) said.push(`Not there any more: ${listWords(gone.map((t) => itemWords(t.what, t.added - t.back)))}.`);
  if (points.length > 0) {
    const moved = points.filter((t) => t.back !== 0).length;
    said.push(moved === points.length ? 'The skill points are back where they were.' : moved > 0 ? 'Some skill points could not go back.' : 'The skill points could not go back.');
  }
  const text = said.join(' ');
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}
