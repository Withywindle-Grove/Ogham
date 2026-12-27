// Pin a spell of the character's own to At hand, or any ability or trait of it to the Player tab's right column's list;
// from #1824 also a skill, a detail or a section of Reference (ptb-2; where each stands: pinPlaces.ts)
// (December step 13, row C8; Francis's yes pin-2, 2026-11-15: "A player may pin a spell or a trait of their own
// character to At hand; it adds a record and removes nothing."; widened by euf-2 to euf-4, 2026-11-19, row P2 of
// plans/test-feedback-2026-11-19: every ability and trait, with uses or without, kept in the player's own order).
// Pins live in `character_play.pins`, beside the rest of the character's play state: the owner of an approved
// character or the GM changes them, every member who can read the character reads them (as with prepared spells).
// Unpinning is an update of the list, never a delete of a row, so Undo is this command again the other way.
import { defineCommand, failed, fromError, fromWrite, isGm, isMember, notAllowed, ok, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { isPinKind, PIN_LIMIT, PIN_LIMIT_WORDS, pinKeyFits, readPins, type Pin, type PinKind } from './playState.ts';
import { movePinSentence, pinSentence } from './characterLog.ts';

type Target = { id: string; campaignId: string; ownerUserId: string | null };
const mayChange = (user: { id: string } & Parameters<typeof isGm>[0], character: Target) =>
  isGm(user, character.campaignId) || (isMember(user, character.campaignId) && character.ownerUserId === user.id);

/**
 * Pin a thing of any kind (`PinKind`), or unpin it (`pinned` false; the simple log). An ability and a trait are kind
 * `trait`, keyed by name, with uses or without (euf-2). Pinning the same thing twice, or unpinning what isn't pinned,
 * changes nothing and gives the list back as it was. An empty key and an unknown kind are refused, and
 * so is a 25th pin, with the ruled words (pg28-5). Gives back the pins after the change. `at` puts a pin back where it
 * was in the list (a toast's Undo of an unpin); without it a pin goes last. Moving one already pinned is `movePin`.
 */
export const pinToAtHand = defineCommand({
  name: 'character.pin',
  describe: pinSentence,
  log: 'simple',
  target: (input: { character: Target; kind: PinKind; key: string; pinned: boolean; at?: number }) => input.character,
  allowed: (user, character) => mayChange(user, character),
  run: async (db, _user, input): Promise<CommandResult<Pin[]>> => {
    const kind: unknown = input.kind;
    if (!isPinKind(kind)) return failed('Only a spell, an ability, a trait, a skill, a detail or a rule can be pinned.');
    const key = typeof input.key === 'string' ? input.key.trim() : '';
    if (!key) return failed('Say which one to pin.');
    if (!pinKeyFits(key)) return failed('That name is too long to pin.');
    const found = await db.from('character_play').select('pins').eq('actor_id', input.character.id).maybeSingle();
    if (found.error) return fromError(found.error);
    const was = readPins(found.data?.pins);
    const pinned = input.pinned === true;
    const here = was.some((p) => p.kind === kind && p.key === key);
    if (pinned === here) return ok(was);
    if (pinned && was.length >= PIN_LIMIT) return failed(PIN_LIMIT_WORDS);
    const at = Number.isInteger(input.at) && (input.at as number) >= 0 ? Math.min(input.at as number, was.length) : was.length;
    const next: Pin[] = pinned ? [...was.slice(0, at), { kind, key }, ...was.slice(at)] : was.filter((p) => !(p.kind === kind && p.key === key));
    const saved = fromWrite(
      await db.from('character_play').upsert({ actor_id: input.character.id, campaign_id: input.character.campaignId, pins: next as unknown as Json }).select('actor_id'),
    );
    return saved.ok ? ok(next) : saved;
  },
});

/**
 * Move a pin of any kind to another place in the player's own order (euf-4; pg28-7: hold to move, Move up,
 * Move down). The list's own order is the order shown. It writes only the order: the same pins, one of them at `at`
 * (a place in the stored list; past the end, last). A rearrangement, so the detailed log only (09, 2026-10-23; the
 * driver's ruling on #23). One not pinned is refused; a move to where it already is changes nothing and writes nothing.
 */
export const movePin = defineCommand({
  name: 'character.movePin',
  describe: movePinSentence,
  log: 'verbose',
  target: (input: { character: Target; kind: PinKind; key: string; at: number }) => input.character,
  allowed: (user, character) => mayChange(user, character),
  run: async (db, _user, input): Promise<CommandResult<Pin[]>> => {
    const key = typeof input.key === 'string' ? input.key.trim() : '';
    if (!Number.isInteger(input.at) || input.at < 0) return failed('Say where to move it.');
    const found = await db.from('character_play').select('pins').eq('actor_id', input.character.id).maybeSingle();
    if (found.error) return fromError(found.error);
    // No row it may read: someone outside the campaign (every member reads an approved character's row), or a character
    // with nothing pinned yet, where there is nothing to move.
    if (!found.data) return notAllowed();
    const was = readPins(found.data.pins);
    const index = was.findIndex((p) => p.kind === input.kind && p.key === key);
    // Only a trait's key is its name: another kind's is an id or a code, never shown.
    if (index < 0) return failed(`${(input.kind === 'trait' && key) || 'That'} isn't pinned.`);
    const others = was.filter((_, i) => i !== index);
    const at = Math.min(input.at, others.length);
    if (at === index) return ok(was);
    const next: Pin[] = [...others.slice(0, at), was[index]!, ...others.slice(at)];
    const saved = fromWrite(await db.from('character_play').update({ pins: next as unknown as Json }).eq('actor_id', input.character.id).select('actor_id'));
    return saved.ok ? ok(next) : saved;
  },
});
