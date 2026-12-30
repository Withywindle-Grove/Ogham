// The log lines of what was sent and taken back (audit row 87; hard rule 5): once a message's Undo stands, its lines are
// the GM's and its sender's; once a call to adventure's does, the GM's alone. A note on such a line goes with it. The
// lines of a message or a call that stands are read as before.
import { expect } from 'vitest';
import { addNote, loadNotes } from '../../core/notes.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { sendHook } from '../../modules/library/callsToAdventure.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { sendMessages } from '../../modules/messages/messages.ts';
import { INVENTED_PACK } from './inventedPack.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.taken_back_line_hidden, read by the policy "events: read what you may see" (supabase/migrations/…_audit_87_taken_back_lines.sql)',
  test: 'supabase/tests/m5b-g4-messages.test.ts, "Undo of a send"',
};

const TAKEN_BACK = 'The reeve is the one who opened the sluice.';
const KEPT = 'The heron stones are wet to the knee.';
const NOTE = 'Meant for Ash.';

/** Player A's Wren and Player B's Ash, in a campaign of their own. */
async function table(ctx: ScenarioContext) {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  return { campaignId: campaign.id, wren: { id: wren.id, ownerUserId: ctx.who('playerA').userId }, ash: { id: ash.id, ownerUserId: ctx.who('playerB').userId } };
}

const send = async (ctx: ScenarioContext, who: Who, campaignId: string, to: { id: string; ownerUserId: string }, body: string) => {
  const [message] = await ctx.as(who, sendMessages, { campaignId, to: [to], draft: { body, disappears: false, attachment: null } });
  return { id: message!.id, line: await newestLine(ctx, { campaignId, table: 'messages', id: message!.id }, 'message.send') };
};

/** Which of the words above the person's log holds. */
const wordsRead = async (ctx: ScenarioContext, who: Who, campaignId: string) => leaksIn((await logRead(ctx, who, campaignId)).all, [TAKEN_BACK, KEPT, NOTE]);

/** How many lines on that row the person's log has. */
const linesOn = async (ctx: ScenarioContext, who: Who, campaignId: string, id: string) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.targetId === id).length;

export const scenarios: Scenario[] = [
  {
    says: "a message the GM takes back is in the GM's log and no longer in its recipient's, nor is a note on its line; one that stands is in both",
    mirrors,
    async run(ctx) {
      const { campaignId, wren } = await table(ctx);
      const kept = await send(ctx, 'gm', campaignId, wren, KEPT);
      const gone = await send(ctx, 'gm', campaignId, wren, TAKEN_BACK);
      await ctx.as('gm', addNote, { campaignId, text: NOTE, annotatesEventId: gone.line });
      expect(await wordsRead(ctx, 'playerA', campaignId), `the recipient, before the Undo (${ctx.side})`).toEqual([TAKEN_BACK, KEPT, NOTE]);

      await ctx.undo('gm', { campaignId, eventId: gone.line });
      expect(await wordsRead(ctx, 'playerA', campaignId), `the recipient, after the Undo (${ctx.side})`).toEqual([KEPT]);
      expect(await linesOn(ctx, 'playerA', campaignId, gone.id), `the recipient's lines on it (${ctx.side})`).toBe(0);
      expect(await linesOn(ctx, 'playerA', campaignId, kept.id), `the recipient's lines on the other (${ctx.side})`).toBe(1);
      expect(await ctx.read('playerA', (db) => loadNotes(db, campaignId)), `the recipient's notes (${ctx.side})`).toEqual([]);
      expect(await wordsRead(ctx, 'playerB', campaignId), `the other player (${ctx.side})`).toEqual([]);
      expect(await wordsRead(ctx, 'gm', campaignId), `the GM (${ctx.side})`).toEqual([TAKEN_BACK, KEPT, NOTE]);
      expect(await linesOn(ctx, 'gm', campaignId, gone.id), `the GM's lines on it: the send and its Undo (${ctx.side})`).toBe(2);
    },
  },
  {
    says: "a message a player takes back stays in that player's own log and the GM's",
    mirrors,
    async run(ctx) {
      const { campaignId, wren } = await table(ctx);
      const gone = await send(ctx, 'playerA', campaignId, wren, TAKEN_BACK);
      await ctx.undo('playerA', { campaignId, eventId: gone.line });
      for (const who of ['playerA', 'gm'] as Who[]) {
        expect(await wordsRead(ctx, who, campaignId), `${who} (${ctx.side})`).toEqual([TAKEN_BACK]);
        expect(await linesOn(ctx, who, campaignId, gone.id), `${who}'s lines on it (${ctx.side})`).toBe(2);
      }
      expect(await wordsRead(ctx, 'playerB', campaignId), `the other player (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a call to adventure the GM takes back, sent to the party or to one character, is in the GM's log alone; one that stands is in its hearers'",
    mirrors,
    async run(ctx) {
      const { campaignId, wren } = await table(ctx);
      const read = readPackJson(
        JSON.stringify({
          ...INVENTED_PACK,
          meta: { name: 'The Eel Weirs', version: '1.0.0', kind: 'adventure' },
          adventureHooks: ['party', 'wren', 'stands'].map((id) => ({ id: `weirs-${id}`, name: `Word from the weirs: ${id}`, text: TAKEN_BACK })),
        }),
      );
      if (!read.ok) throw new Error(read.message);
      const packId = await ctx.as('gm', importPack, { pack: read.pack });
      await ctx.as('gm', attachPack, { campaignId, packId });
      const call = async (hook: string, actorId: string | null, body: string) => {
        const sent = await ctx.as('gm', sendHook, { campaignId, packId, hookId: `weirs-${hook}`, actorId, body, pays: '' });
        return newestLine(ctx, { campaignId, table: 'hook_sends', id: sent.id }, 'hook.send');
      };
      const taken = [await call('party', null, TAKEN_BACK), await call('wren', wren.id, TAKEN_BACK)];
      await call('stands', null, KEPT);
      for (const eventId of taken) await ctx.undo('gm', { campaignId, eventId });
      for (const who of ['playerA', 'playerB'] as Who[]) expect(await wordsRead(ctx, who, campaignId), `${who} (${ctx.side})`).toEqual([KEPT]);
      const { events } = await logRead(ctx, 'playerA', campaignId);
      expect(events.filter((e) => e.targetTable === 'hook_sends').length, `Player A's lines on the calls (${ctx.side})`).toBe(1);
      expect(await wordsRead(ctx, 'gm', campaignId), `the GM (${ctx.side})`).toEqual([TAKEN_BACK, KEPT]);
    },
  },
];
