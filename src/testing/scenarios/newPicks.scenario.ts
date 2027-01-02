// What a class or a kindred gives after a character was made, picked by its player (#2803; Francis, 1 Jan 2027: "The player
// picks"; design/rulings/new-choices-after-creation-2027-01-01.md). The database reads for itself what is owed: a pick
// only adds, never more than is owed, never from another list, and never for somebody else's character.
import { expect } from 'vitest';
import { pickOwed, type OwedPick } from '../../modules/characters/pickOwed.ts';
import { attachPack, setPackOptions } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { newPicksPack, type NewPicksParts } from './newPicksPack.ts';
import { newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { Row } from './sceneBuilder.ts';

const mirrors = {
  rule: 'public.pick_owed and private.owed_pick_problem (supabase/migrations/20270102002200_new_picks_2803_by_the_player.sql)',
  test: 'supabase/tests/new-picks-2803.test.ts',
};

const NOT_OWED = "That pick isn't owed to this character now.";
const ASK_GM = 'Only your GM can pick this one.';

interface Keeper {
  id: string;
  campaignId: string;
  /** What a pick answers: 'picked', or the last words of its refusal. */
  pick(pick: OwedPick, who?: Who): Promise<string>;
  spells(...ids: string[]): Promise<string>;
  book(): Promise<unknown>;
  creation(): Promise<unknown>;
  undo(who?: Who): Promise<void>;
  /** The GM switches an optional rule ("Deep lore" unless named). */
  rule(choice: string, option?: string): Promise<void>;
}

/** Player A's approved character of one class and kindred, with the pack attached after it was made. */
async function keeper(ctx: ScenarioContext, classRef: string, over: Row = {}, more: NewPicksParts = {}): Promise<Keeper> {
  const campaign = await ctx.build.campaign();
  const level = Number(over.level ?? 1);
  const made = await ctx.build.character(campaign, { owner: 'playerA', name: 'Sedge', level, classes: [{ classRef, level, xp: 0 }], fields: { INT: 10 }, race_ref: 'dry-folk', spell_book: [], creation: {}, ...over });
  const packId = await ctx.as('gm', importPack, { pack: newPicksPack(more) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const character = { id: made.id, campaignId: campaign.id, ownerType: 'user' as const, ownerUserId: ctx.who('playerA').userId, approval: 'approved' as const, archived: false };
  const row = async () => (await ctx.stored('actors', { id: made.id }))[0]!;
  const pick: Keeper['pick'] = (what, who = 'playerA') =>
    ctx.as(who, pickOwed, { character, pick: what }).then(
      () => 'picked',
      (error: Error) => error.message.replace(/^.*\([^)]*\): \S+, /, ''),
    );
  return {
    id: made.id,
    campaignId: campaign.id,
    pick,
    spells: (...spellIds) => pick({ spellIds }),
    book: async () => (await row()).spell_book,
    creation: async () => (await row()).creation,
    async undo(who = 'playerA') {
      await ctx.undo(who, { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'actors', id: made.id }, 'character.pickOwed') });
    },
    async rule(choice, option = 'deep-lore') {
      const [link] = await ctx.stored('campaign_packs', { campaign_id: campaign.id, pack_id: packId });
      await ctx.as('gm', setPackOptions, { campaignId: campaign.id, campaignPackId: String(link!.id), optionChoices: { [option]: choice } });
    },
  };
}

export const scenarios: Scenario[] = [
  {
    says: "a class's first spells are added to the book as it stands, no more than are owed and only from their list and level",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'lamps', { spell_book: ['lost-tune'] });
      expect(await k.spells('soft-step'), `another list (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('dim-lamp', 'heron-eye'), `a higher level (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('dim-lamp', 'fog-bell', 'tar-hand'), `three of two (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('dim-lamp', 'dim-lamp'), `one twice (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('lost-tune'), `in the book already (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('no-such-spell'), `in no pack (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.book(), ctx.side).toEqual(['lost-tune']);
      expect(await k.spells('dim-lamp', 'fog-bell'), ctx.side).toBe('picked');
      expect(await k.book(), ctx.side).toEqual(['lost-tune', 'dim-lamp', 'fog-bell']);
      expect(await k.spells('tar-hand'), `a third one after (${ctx.side})`).toBe(NOT_OWED);
    },
  },
  {
    says: "a class that gives no choice owes nothing, and the levels passed since are counted with the levels cast then",
    mirrors,
    async run(ctx) {
      const plain = await keeper(ctx, 'plain');
      expect(await plain.spells('dim-lamp'), ctx.side).toBe(NOT_OWED);
      const low = await keeper(ctx, 'learns');
      expect(await low.spells('dim-lamp', 'heron-eye'), `level 1 (${ctx.side})`).toBe(NOT_OWED);
      const high = await keeper(ctx, 'learns', { level: 3 });
      expect(await high.spells('heron-eye', 'long-dusk'), `two of list level 2 (${ctx.side})`).toBe(NOT_OWED);
      expect(await high.spells('dim-lamp', 'heron-eye'), ctx.side).toBe('picked');
      expect(await high.book(), ctx.side).toEqual(['dim-lamp', 'heron-eye']);
    },
  },
  // The screen and the stand-in hold each spell level to its own count; the database holds the total at each level or above
  // (docs/health/fakedb-drift.md, #2803). What both sides must say is here.
  {
    says: 'a class whose book counts new spells by spell level is owed those of each level, and no more',
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'climbs', { level: 3 });
      expect(await k.spells('dim-lamp', 'fog-bell', 'tar-hand', 'heron-eye'), `one too many (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('dim-lamp', 'fog-bell', 'heron-eye'), ctx.side).toBe('picked');
      expect(await k.book(), ctx.side).toEqual(['dim-lamp', 'fog-bell', 'heron-eye']);
      expect(await k.spells('long-dusk'), `nothing is owed after (${ctx.side})`).toBe(NOT_OWED);
    },
  },
  {
    says: "powers known by level are picked up to their number, also when one is known already, and a rule switched on later owes them",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'powers', { spell_book: ['soft-step'] });
      expect(await k.spells('green-sleep', 'slow-drip'), ctx.side).toBe(NOT_OWED);
      expect(await k.spells('green-sleep'), ctx.side).toBe('picked');
      expect(await k.spells('slow-drip'), ctx.side).toBe(NOT_OWED);

      const s = await keeper(ctx, 'switched', { level: 3 });
      expect(await s.spells('wick-spark'), `the rule is off (${ctx.side})`).toBe(NOT_OWED);
      await s.rule('on');
      expect(await s.spells('dim-lamp'), `not of list level 0 (${ctx.side})`).toBe(NOT_OWED);
      expect(await s.spells('wick-spark', 'wick-hush'), ctx.side).toBe('picked');
      expect(await s.book(), ctx.side).toEqual(['wick-spark', 'wick-hush']);
    },
  },
  {
    says: "a kindred's power is one result of its table, alone or with the class's spells, and only while the book holds none of it",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'plain', { race_ref: 'bog-folk' });
      expect(await k.spells('frog-friend', 'tar-hand'), `both results (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('frog-friend'), ctx.side).toBe('picked');
      expect(await k.spells('tar-hand'), `a second result (${ctx.side})`).toBe(NOT_OWED);
      const both = await keeper(ctx, 'lamps', { race_ref: 'bog-folk' });
      expect(await both.spells('frog-friend', 'dim-lamp', 'fog-bell'), ctx.side).toBe('picked');
      const dry = await keeper(ctx, 'plain');
      expect(await dry.spells('frog-friend'), `another kindred (${ctx.side})`).toBe(NOT_OWED);
    },
  },
  {
    says: 'a spell list is picked once among those the class offers, and the spells after it; the rest of what creation kept stays',
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'two-lists', { creation: { background: 'Eel smoker' } });
      expect(await k.pick({ list: 'bog-roll' }), ctx.side).toBe(NOT_OWED);
      expect(await k.pick({ list: 'moss-knacks' }), ctx.side).toBe('picked');
      expect(await k.creation(), ctx.side).toEqual({ background: 'Eel smoker', spellList: 'moss-knacks' });
      expect(await k.pick({ list: 'lamp-lore' }), ctx.side).toBe('This character has a spell list already.');
      expect(await k.spells('dim-lamp'), `the list not picked (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('soft-step'), ctx.side).toBe('picked');
      const one = await keeper(ctx, 'lamps');
      expect(await one.pick({ list: 'lamp-lore' }), `a class of one list (${ctx.side})`).toBe(NOT_OWED);
    },
  },
  {
    says: "nobody but the character's own player makes the pick, and one made by hand is owed none",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'lamps');
      const campaign = { id: k.campaignId };
      for (const who of ['playerB', 'gm', 'outsider'] as const) {
        await ctx.refused(who, pickOwed, { character: { id: k.id, campaignId: campaign.id, ownerType: 'user', ownerUserId: ctx.who('playerA').userId, approval: 'approved', archived: false }, pick: { spellIds: ['dim-lamp'] } });
      }
      expect(await k.book(), ctx.side).toEqual([]);
      const free = await keeper(ctx, 'lamps', { creation: { freeform: true } });
      expect(await free.spells('dim-lamp'), `made by hand (${ctx.side})`).toBe(NOT_OWED);
    },
  },
  {
    says: "one Undo by the player takes the pick out again, and the GM's Undo does too; then it is owed again",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'lamps', { spell_book: ['lost-tune'] });
      for (const who of ['playerA', 'gm'] as const) {
        expect(await k.spells('dim-lamp', 'fog-bell'), `${who} (${ctx.side})`).toBe('picked');
        // The book the character carries holds the same, before the Undo and after it.
        const carried = async () => (await ctx.stored('spell_books', { actor_id: k.id, undone: false })).flatMap((b) => b.spells as string[]).sort();
        expect(await carried(), `${who} (${ctx.side})`).toEqual(['dim-lamp', 'fog-bell', 'lost-tune']);
        await k.undo(who);
        expect(await k.book(), `${who} (${ctx.side})`).toEqual(['lost-tune']);
        expect(await carried(), `${who}, after the Undo (${ctx.side})`).toEqual(['lost-tune']);
      }
      const l = await keeper(ctx, 'two-lists');
      expect(await l.pick({ list: 'lamp-lore' }), ctx.side).toBe('picked');
      await l.undo();
      expect(await l.creation(), ctx.side).toEqual({});
      expect(await l.pick({ list: 'moss-knacks' }), ctx.side).toBe('picked');
    },
  },
  {
    says: 'a level that a patch appends to a list is read while its rule is on',
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'appended', {}, {
        patches: [{ id: 'more-moss', name: 'More moss', byOption: 'deep-lore=on', match: { kind: 'spellList', ids: ['moss-knacks'] }, change: { levels: { append: [{ level: 0, spells: ['lost-tune'] }] } } }],
      });
      expect(await k.spells('lost-tune'), `the rule is off (${ctx.side})`).toBe(NOT_OWED);
      await k.rule('on');
      expect(await k.spells('soft-step'), `another level (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('lost-tune'), ctx.side).toBe('picked');
    },
  },
  {
    says: "a level that stands twice on a list counts as its last row says",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'powers', {}, {
        patches: [{ id: 'new-moss', name: 'New moss', byOption: 'deep-lore=on', match: { kind: 'spellList', ids: ['moss-knacks'] }, change: { levels: { append: [{ level: 1, spells: ['lost-tune', 'fog-bell'] }] } } }],
      });
      await k.rule('on');
      expect(await k.spells('soft-step'), ctx.side).toBe(NOT_OWED);
      expect(await k.spells('lost-tune', 'fog-bell'), ctx.side).toBe('picked');
    },
  },
  {
    says: 'first spells given in a way the database does not know go to the GM, and the power of the kindred is still the player’s',
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'newer', { race_ref: 'bog-folk' });
      expect(await k.spells('dim-lamp'), ctx.side).toBe(ASK_GM);
      expect(await k.spells('dim-lamp', 'frog-friend'), ctx.side).toBe(ASK_GM);
      expect(await k.spells('frog-friend'), ctx.side).toBe('picked');
    },
  },
  {
    says: 'spells that name the class and no list are owed from the lowest level that holds one in play',
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'own-words');
      expect(await k.spells('mist-word'), `the rule is off (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells(' mud-word '), ctx.side).toBe('picked');
      expect(await k.book(), `no blank is kept (${ctx.side})`).toEqual(['mud-word']);
      await k.undo();
      await k.rule('on');
      expect(await k.spells('mud-word'), `a lower level is there now (${ctx.side})`).toBe(NOT_OWED);
      expect(await k.spells('mist-word'), ctx.side).toBe('picked');
    },
  },
  {
    says: 'a class with spells by level, and neither first spells nor powers, owes none of them',
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'by-level', { level: 3 });
      expect(await k.spells('dim-lamp'), ctx.side).toBe(NOT_OWED);
    },
  },
  {
    says: "a spell that the character's patron puts on the list or takes off it goes to the GM, and the others are the player's",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'lamps', { creation: { patron: { id: 'heron-of-the-weir', name: 'Heron of the Weir' } } });
      expect(await k.spells('soft-step'), `put on (${ctx.side})`).toBe(ASK_GM);
      expect(await k.spells('dim-lamp'), `taken off (${ctx.side})`).toBe(ASK_GM);
      expect(await k.spells('fog-bell', 'tar-hand'), ctx.side).toBe('picked');
    },
  },
  {
    says: "a book caster's first spells go to the GM while the setting's book table gives their number",
    mirrors,
    async run(ctx) {
      const k = await keeper(ctx, 'books');
      expect(await k.spells('dim-lamp'), `the table is off (${ctx.side})`).toBe('picked');
      await k.undo();
      await k.rule('on', 'reed-books');
      expect(await k.spells('dim-lamp'), ctx.side).toBe(ASK_GM);
      expect(await k.book(), ctx.side).toEqual([]);
    },
  },
];
