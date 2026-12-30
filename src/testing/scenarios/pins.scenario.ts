// What a character's list of pins holds (#1824; spec player-tab, PLT1): a spell, an ability, a skill, a detail and a
// section of Reference, at most 24, in the player's own order. An item's pin is on the item, not here.
import { expect } from 'vitest';
import { movePin, pinToAtHand } from '../../modules/characters/pins.ts';
import { placePins, type PinnableAbility } from '../../modules/characters/pinPlaces.ts';
import { loadCharacterPlay, PIN_LIMIT, PIN_LIMIT_WORDS, type Pin } from '../../modules/characters/playState.ts';
import { LONGEST_SECTION_KEY, ONE_OF_EACH, PIN_LIST_CASES } from '../pinCases.ts';
import { newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.valid_pins (supabase/migrations/20261229000010_plt_1824_more_pins.sql); the access rules of character_play (20261026180000)',
  test: 'supabase/tests/dec13-c8-pins.test.ts',
};

/** Player A's approved character, as the commands name it, with its play row holding `pins`. */
async function withPins(ctx: ScenarioContext, pins: readonly Pin[] = []) {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const character = { id: wren.id, campaignId: campaign.id, ownerUserId: wren.ownerId };
  for (const pin of pins) await ctx.as('playerA', pinToAtHand, { character, ...pin, pinned: true });
  return character;
}

const pinsRead = async (ctx: ScenarioContext, who: Who, id: string) => (await ctx.read(who, (db) => loadCharacterPlay(db, id)))?.pins;

/** Everything there: each spell, skill, detail and section, and `abilities`. */
const all = (abilities: readonly PinnableAbility[]) => ({ spell: () => true, skill: () => true, detail: () => true, reference: () => true, abilities });

export const scenarios: Scenario[] = [
  {
    says: "a player pins one thing of each kind; the GM and another player read them in the player's order, and another player and an outsider change none",
    mirrors,
    async run(ctx) {
      const character = await withPins(ctx, ONE_OF_EACH);
      for (const who of ['playerA', 'playerB', 'gm'] as const) expect(await pinsRead(ctx, who, character.id), `${who} reads them (${ctx.side})`).toEqual(ONE_OF_EACH);
      await ctx.refused('playerB', pinToAtHand, { character, kind: 'skill', key: 'listening', pinned: true });
      await ctx.refused('playerB', movePin, { character, kind: 'skill', key: 'reed-climbing', at: 0 });
      await ctx.refused('outsider', pinToAtHand, { character, kind: 'detail', key: 'languages', pinned: false });
      expect(await pinsRead(ctx, 'gm', character.id), `nothing changed (${ctx.side})`).toEqual(ONE_OF_EACH);
    },
  },
  {
    says: 'a pin of each kind moves in the list, and comes off it; Undo from the log puts each back',
    mirrors,
    async run(ctx) {
      const character = await withPins(ctx, ONE_OF_EACH);
      const line = { campaignId: character.campaignId, table: 'character_play', id: character.id };
      for (const pin of ONE_OF_EACH) {
        const others = ONE_OF_EACH.filter((p) => p !== pin);
        const at = pin === ONE_OF_EACH[0] ? others.length : 0;
        const moved = at === 0 ? [pin, ...others] : [...others, pin];
        expect(await ctx.as('playerA', movePin, { character, ...pin, at }), `${pin.kind} moves (${ctx.side})`).toEqual(moved);
        await ctx.undo('playerA', { campaignId: character.campaignId, eventId: await newestLine(ctx, line, 'character.movePin') });
        expect(await pinsRead(ctx, 'playerA', character.id), `${pin.kind} is back at its place (${ctx.side})`).toEqual(ONE_OF_EACH);
        expect(await ctx.as('playerA', pinToAtHand, { character, ...pin, pinned: false }), `${pin.kind} comes off (${ctx.side})`).toEqual(others);
        await ctx.undo('playerA', { campaignId: character.campaignId, eventId: await newestLine(ctx, line, 'character.pin') });
        expect(await pinsRead(ctx, 'playerA', character.id), `${pin.kind} is pinned again (${ctx.side})`).toEqual(ONE_OF_EACH);
      }
    },
  },
  {
    says: 'a character holds 24 pins of any kinds together; the 25th is refused in words, and one taken off makes room',
    mirrors,
    async run(ctx) {
      const kinds = ONE_OF_EACH.map((p) => p.kind);
      const full = Array.from({ length: PIN_LIMIT }, (_, n): Pin => ({ kind: kinds[n % kinds.length]!, key: `thing-${n}` }));
      const character = await withPins(ctx, full);
      expect(await pinsRead(ctx, 'playerA', character.id), `the 24th is in (${ctx.side})`).toEqual(full);
      const last = { character, kind: 'reference', key: LONGEST_SECTION_KEY, pinned: true } as const;
      await expect(ctx.as('playerA', pinToAtHand, last), `the 25th (${ctx.side})`).rejects.toThrow(PIN_LIMIT_WORDS);
      await ctx.as('playerA', pinToAtHand, { character, ...full[0]!, pinned: false });
      await ctx.as('playerA', pinToAtHand, last);
      expect(await pinsRead(ctx, 'playerA', character.id), `the longest section's key is kept whole (${ctx.side})`).toEqual([...full.slice(1), { kind: 'reference', key: LONGEST_SECTION_KEY }]);
    },
  },
  {
    says: "a pin whose thing is gone is not shown, and shows again when the thing is back; an ability that gains uses moves from the right to the left, where a detail always stands, and the list is not written",
    mirrors,
    async run(ctx) {
      const character = await withPins(ctx, ONE_OF_EACH);
      const [spell, trait, skill, detail, section] = ONE_OF_EACH as [Pin, Pin, Pin, Pin, Pin];
      const places = async (abilities: readonly PinnableAbility[]) => placePins((await pinsRead(ctx, 'playerA', character.id)) ?? [], all(abilities));
      expect(await places([{ name: 'Night eyes' }]), `no uses (${ctx.side})`).toEqual({ left: { spells: [spell], abilities: [], items: [], details: [detail] }, right: [trait, skill, section] });
      expect(await places([]), `gone (${ctx.side})`).toEqual({ left: { spells: [spell], abilities: [], items: [], details: [detail] }, right: [skill, section] });
      expect(await places([{ name: 'Night eyes', uses: 2 }]), `back, with uses (${ctx.side})`).toEqual({ left: { spells: [spell], abilities: [trait], items: [], details: [detail] }, right: [skill, section] });
      const [row] = await ctx.stored('character_play', { actor_id: character.id });
      expect(row!.pins, `the stored list (${ctx.side})`).toEqual(ONE_OF_EACH);
    },
  },
  {
    says: 'the list takes the five kinds, each key up to 320 bytes, and every list it took before; it refuses any other shape, also past the app',
    mirrors,
    async run(ctx) {
      const character = await withPins(ctx, ONE_OF_EACH);
      for (const { what, stored, taken } of PIN_LIST_CASES) {
        const code = await ctx.read('playerA', async (db) => (await db.from('character_play').update({ pins: stored as never }).eq('actor_id', character.id).select('actor_id')).error?.code ?? null);
        expect(code, `${what} (${ctx.side})`).toBe(taken ? null : '23514');
      }
    },
  },
];
