// #1591 (hard rule 5; whole-app audit, row 50): the GM's note on a sent-back character is for its player and the GM, before
// and after approval, in the character's row and in the log. Both directions: another player's reads hold none of its
// words, its player and the GM read them while it waits, and everyone reads the "Allowed: ..." words of an approval, but
// never the number of a starting coin the GM allowed (Francis, 2026-12-31). The parts the GM ticked at the send-back
// follow the note.
import { expect } from 'vitest';
import { resubmitCharacter, reviewCharacter, toCharacterRef, type CharacterRef } from '../../modules/characters/commands.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.clear_send_back_note, in supabase/migrations/20270102001640_fix_allowed_coin_without_number.sql, and private.log_change, in supabase/migrations/20261225040000_fix_1591_send_back_note.sql',
  test: 'supabase/tests/fix-1591-send-back-note.test.ts',
};

const NOTE = 'Your brother betrays you later, so give him a name.';
/** The exception as the GM's card names it, with what the player typed; and the approval's words, without it. */
const TYPED = 'Starting coin 190';
const ALLOWED = 'Allowed: Croak and Starting coin';
/** A part the GM ticks at the send-back: it follows the note. */
const TICK = 'tick-of-the-reeve';

interface Wren {
  id: string;
  campaignId: string;
}

/** The character as its row stands now, for a command. */
async function refOf(ctx: ScenarioContext, wren: Wren): Promise<CharacterRef> {
  const [row] = await ctx.stored('actors', { id: wren.id });
  if (!row) throw new Error(`No character ${wren.id} (${ctx.side})`);
  return toCharacterRef(row as unknown as Parameters<typeof toCharacterRef>[0]);
}

/** Player A's character, sent back by the GM with the note. */
async function sentBack(ctx: ScenarioContext): Promise<Wren> {
  const campaign = await ctx.build.campaign();
  const made = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens', approval: 'pending' });
  const wren = { id: made.id, campaignId: campaign.id };
  await ctx.as('gm', reviewCharacter, { character: await refOf(ctx, wren), decision: 'rejected', note: NOTE, sections: [TICK] });
  return wren;
}

/** Which of the note's and the approval's words a person reads, in the character's row and in their log. */
async function wordsRead(ctx: ScenarioContext, who: Who, wren: Wren) {
  const row = await ctx.read(who, async (db) => (await db.from('actors').select('*').eq('id', wren.id)).data);
  const { events } = await logRead(ctx, who, wren.campaignId);
  const words = [NOTE, TICK, ALLOWED, TYPED];
  return { inRow: leaksIn(readText(row), words), inLog: leaksIn(readText(events), words) };
}

const undoReview = async (ctx: ScenarioContext, wren: Wren) =>
  ctx.undo('gm', { campaignId: wren.campaignId, eventId: await newestLine(ctx, { campaignId: wren.campaignId, table: 'actors', id: wren.id }, 'character.review') });

export const scenarios: Scenario[] = [
  {
    says: "the note on a sent-back character is its player's and the GM's: another player reads it in no row and no log line, before the approval, after it, or after its Undo, and the Undo does not bring it back",
    mirrors,
    async run(ctx) {
      const wren = await sentBack(ctx);
      await ctx.as('playerA', resubmitCharacter, { character: await refOf(ctx, wren) });
      for (const who of ['playerA', 'gm'] as Who[]) expect(await wordsRead(ctx, who, wren), `${who}, while it waits (${ctx.side})`).toEqual({ inRow: [NOTE, TICK], inLog: [NOTE, TICK] });
      expect(await wordsRead(ctx, 'playerB', wren), `playerB, while it waits (${ctx.side})`).toEqual({ inRow: [], inLog: [] });

      await ctx.as('gm', reviewCharacter, { character: await refOf(ctx, wren), decision: 'approved' });
      expect(await wordsRead(ctx, 'playerB', wren), `playerB, once approved (${ctx.side})`).toEqual({ inRow: [], inLog: [] });

      await undoReview(ctx, wren);
      expect((await ctx.stored('actors', { id: wren.id }))[0], `after the Undo (${ctx.side})`).toMatchObject({ approval: 'pending', review_note: '' });
      expect(await wordsRead(ctx, 'playerB', wren), `playerB, after the Undo (${ctx.side})`).toEqual({ inRow: [], inLog: [] });
    },
  },
  {
    says: 'an approval that allows an exception gives everyone its "Allowed: ..." words without the number of an allowed starting coin, and another player no note, also when the character is sent back again and that is undone',
    mirrors,
    async run(ctx) {
      const wren = await sentBack(ctx);
      await ctx.as('gm', reviewCharacter, { character: await refOf(ctx, wren), decision: 'approved', allowed: ['Croak', TYPED] });
      expect(await wordsRead(ctx, 'playerB', wren), `playerB, once approved (${ctx.side})`).toEqual({ inRow: [ALLOWED], inLog: [ALLOWED] });

      await ctx.as('gm', reviewCharacter, { character: await refOf(ctx, wren), decision: 'rejected', note: NOTE, sections: [TICK] });
      expect((await wordsRead(ctx, 'playerA', wren)).inRow, `its player, sent back again (${ctx.side})`).toEqual([NOTE, TICK]);
      expect((await wordsRead(ctx, 'playerB', wren)).inLog, `playerB, sent back again (${ctx.side})`).toEqual([ALLOWED]);

      await undoReview(ctx, wren);
      expect(await wordsRead(ctx, 'playerB', wren), `playerB, after that Undo (${ctx.side})`).toEqual({ inRow: [ALLOWED], inLog: [ALLOWED] });
    },
  },
  {
    says: "an approval from a GM's page opened before the app left the number out keeps it from everyone too, wherever the coin stands among the words, and leaves every other name whole",
    mirrors,
    async run(ctx) {
      for (const [sent, kept] of [
        [`Allowed: ${TYPED}`, 'Allowed: Starting coin'],
        [`Allowed: ${TYPED}, Croak 7 and Old lantern`, 'Allowed: Starting coin, Croak 7 and Old lantern'],
        [`Allowed: Croak 7, ${TYPED} and Starting coin cant`, 'Allowed: Croak 7, Starting coin and Starting coin cant'],
        [`Allowed: Croak 7 and ${TYPED}`, 'Allowed: Croak 7 and Starting coin'],
      ] as const) {
        const wren = await sentBack(ctx);
        await ctx.read('gm', async (db) => (await db.from('actors').update({ approval: 'approved', review_note: sent }).eq('id', wren.id).select('id')).data);
        expect((await ctx.stored('actors', { id: wren.id }))[0], `${sent} (${ctx.side})`).toMatchObject({ approval: 'approved', review_note: kept });
        const { events } = await logRead(ctx, 'playerB', wren.campaignId);
        expect(leaksIn(readText(events), [kept, TYPED]), `the log of ${sent} (${ctx.side})`).toEqual([kept]);
      }
    },
  },
];
