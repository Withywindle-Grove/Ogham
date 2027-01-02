// A spell copied from a scroll or a book that the character carries (MGT2, #2140; hard rule 5): the spell joins the book,
// or the failure is kept, and the scroll is used up, as one change with one Undo by the player who made it. The database
// reads the pack's rule for itself, and refuses a thing that is not carried, one that is not known and one without the
// spell in the same words.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../core/events.ts';
import { addSpellBook, copySpell, markSpellBook, setSpellBook } from '../../modules/characters/spellBook.ts';
import { addItem, tellItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { attachPack, setPackOptions } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { COPY_SECRETS, copyAddOn, copyPack, copySupplement, inkPatch, LEARNING_TABLES, switchChoices, type BookRule, type CopyPackParts } from './copyPack.ts';
import { leaksIn, logRead, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { Row } from './sceneBuilder.ts';

const mirrors = {
  rule: 'public.copy_spell, private.copy_rules and private.entry_now (supabase/migrations/20261228000030_mgt2_2140_copy_spell.sql; entry_now is now in 20261230000110_mgt_2182_closed_patches_and_tables.sql, copy_rules in 20261230000140_mgt_copy_with_supplement.sql)',
  test: 'supabase/tests/mgt2-2140-copy-spell.test.ts',
};

const NOTHING = 'This character carries nothing that holds that spell.';
const FULL = "That spell book is full at this spell's level.";

interface Desk {
  ctx: ScenarioContext;
  campaignId: string;
  id: string;
  /** Its one book, holding Glimmer. */
  book: string;
  packId: string;
  give(item: string, qty?: number, to?: string): Promise<string>;
  copy(line: string, spell: string, more?: { copied?: boolean; book?: string; who?: Who }): Promise<{ usedUp: boolean }>;
  /** The words of a refused copy; fails when it goes through. */
  why(line: string, spell: string, more?: { copied?: boolean; book?: string }): Promise<string>;
  /** The known spells, the kept failures and the carried things, as stored. */
  now(): Promise<{ known: string[]; failed: [string, unknown][]; things: Record<string, number> }>;
  undo(who?: Who): Promise<void>;
}

/** Player A's level 3 scribe of one class (two spells a day of level 1, one of level 2), with the campaign's book rule. */
async function desk(ctx: ScenarioContext, classRef: string, rule: BookRule, int = 10, more: CopyPackParts = {}): Promise<Desk> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens', level: 3, classes: [{ classRef, level: 3, xp: 0 }], fields: { INT: int } });
  const packId = await ctx.as('gm', importPack, { pack: copyPack(rule, more) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const character = { id: wren.id, campaignId: campaign.id, ownerType: 'user' as const, ownerUserId: ctx.who('playerA').userId, approval: 'approved' as const, archived: false };
  await ctx.as('gm', setSpellBook, { character, spellIds: ['glimmer'] });
  const book = String((await ctx.stored('spell_books', { actor_id: wren.id }))[0]!.id);
  const give = async (item: string, qty = 1, to: string = wren.id) => {
    const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item });
    const data = entry!.data as Row;
    const carrier: CarrierRef = { campaignId: campaign.id, actorId: to, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
    const line = await ctx.as('gm', addItem, { carrier, item: { libraryEntryId: String(entry!.id), name: String(entry!.name), category: String(data.category), weightCoin: null, slots: null, stack: Number(data.stack ?? 1) }, qty, howGot: 'found' });
    return line.id;
  };
  const copy: Desk['copy'] = (lineId, spell, { copied = true, book: bookId = book, who = 'playerA' } = {}) => ctx.as(who, copySpell, { character, lineId, spell, bookId, copied });
  return {
    ctx, campaignId: campaign.id, id: wren.id, book, packId, give, copy,
    async why(line, spell, more) {
      const said = await copy(line, spell, more).then(() => null, (error: Error) => error.message);
      if (said === null) throw new Error(`The copy of ${spell} went through (${ctx.side})`);
      return said.replace(/^.*\([^)]*\): \S+, /, '');
    },
    async now() {
      const lines = await ctx.stored('inventory_lines', { actor_id: wren.id });
      return {
        known: (await ctx.stored('actors', { id: wren.id }))[0]!.spell_book as string[],
        failed: (await ctx.stored('spell_failures', { actor_id: wren.id, undone: false })).map((f) => [String(f.spell), f.again_at_level] as [string, unknown]).sort(),
        things: Object.fromEntries(lines.map((l) => [String(l.name), Number(l.qty)])),
      };
    },
    async undo(who = 'playerA') {
      const lines = await ctx.stored('events', { campaign_id: campaign.id, type: 'spellBook.copy' });
      const newest = lines.filter((e) => !e.reverts_event_id).sort((a, b) => Number(b.seq) - Number(a.seq))[0]!;
      await ctx.undo(who, { campaignId: campaign.id, eventId: String(newest.id) });
    },
  };
}

/** A desk with Kind ink on, whose pack says `more`. */
async function inkDesk(ctx: ScenarioContext, classRef: string, rule: BookRule, int: number, more: CopyPackParts): Promise<Desk> {
  const d = await desk(ctx, classRef, rule, int, more);
  const [link] = await ctx.stored('campaign_packs', { campaign_id: d.campaignId, pack_id: d.packId });
  await ctx.as('gm', setPackOptions, { campaignId: d.campaignId, campaignPackId: String(link!.id), optionChoices: { 'kind-ink': 'on' } });
  return d;
}

/** A desk whose rule is a switch, with the setting's supplement attached and its own rule, Small charms, at `charms`. */
async function supplementDesk(ctx: ScenarioContext, classRef: string, rule: BookRule, charms?: string): Promise<Desk> {
  const d = await desk(ctx, classRef, rule, 13, { choices: switchChoices() });
  const packId = await ctx.as('gm', importPack, { pack: copySupplement() });
  await ctx.as('gm', attachPack, { campaignId: d.campaignId, packId });
  if (charms) {
    const [link] = await ctx.stored('campaign_packs', { campaign_id: d.campaignId, pack_id: packId });
    await ctx.as('gm', setPackOptions, { campaignId: d.campaignId, campaignPackId: String(link!.id), optionChoices: { charms } });
  }
  return d;
}

/** What each copy answers, in turn: its answer, or the last words of its refusal. */
async function answersOf(copies: (() => Promise<{ usedUp: boolean }>)[]): Promise<unknown[]> {
  const said: unknown[] = [];
  for (const copy of copies) said.push(await copy().catch((error: Error) => [NOTHING, FULL].find((words) => error.message.includes(words)) ?? error.message));
  return said;
}

/** The log's newest sentence as a person reads it. */
const newestWords = ({ ctx, campaignId }: Desk, who: Who) =>
  ctx.read(who, async (db, user) => {
    const [log, names] = [await loadLog(db, campaignId), await loadLogNames(db, campaignId, user.id)];
    return describeEntry(groupEntries(log?.events ?? [])[0]!, names, createAppRegistry());
  });

export const scenarios: Scenario[] = [
  {
    says: "a copied spell joins the book in hand and uses one scroll up; one Undo by the player takes both back, the last scroll too",
    mirrors,
    async run(ctx) {
      const d = await desk(ctx, 'never', 'standard');
      const second = (await ctx.as('gm', addSpellBook, { character: { id: d.id, campaignId: d.campaignId }, name: 'Oilskin book' })).id;
      const scroll = await d.give('reed-scroll', 2);
      const before = { known: ['glimmer'], failed: [], things: { 'Reed scroll': 2 } };
      expect(await d.copy(scroll, 'reed-hum', { book: second }), ctx.side).toEqual({ usedUp: true });
      expect(await d.now(), ctx.side).toEqual({ known: ['glimmer', 'reed-hum'], failed: [], things: { 'Reed scroll': 1 } });
      expect((await ctx.stored('spell_books', { id: second }))[0]!.spells, ctx.side).toEqual(['reed-hum']);
      expect(await newestWords(d, 'playerA'), ctx.side).toBe('You copied a spell into Wren of the Lantern Wardens’ spell book, and used up Reed scroll.');
      await d.undo();
      expect(await d.now(), `after the Undo (${ctx.side})`).toEqual(before);
      expect((await ctx.stored('spell_books', { id: second }))[0]!.spells, ctx.side).toEqual([]);

      const last = await d.give('long-scroll');
      await d.copy(last, 'moth-word');
      expect((await d.now()).things, ctx.side).toEqual({ 'Reed scroll': 2 });
      await d.undo();
      expect(await d.now(), `the last scroll is back (${ctx.side})`).toEqual({ ...before, things: { 'Reed scroll': 2, 'Long scroll': 1 } });
    },
  },
  {
    says: "a failed copy is kept for good, until the next level, or not at all, as the class's pack says; one Undo takes the failure and the scroll back",
    mirrors,
    async run(ctx) {
      for (const [classRef, kept, again] of [
        ['never', [['reed-hum', null]], "That spell failed before, and can't be learned."],
        ['next-level', [['reed-hum', 4]], 'That spell failed before. Try again at level 4.'],
        ['again', [], null],
      ] as const) {
        const d = await desk(ctx, classRef, 'advanced-books');
        const scroll = await d.give('reed-scroll', 3);
        const at = `${classRef} (${ctx.side})`;
        expect(await d.copy(scroll, 'reed-hum', { copied: false }), at).toEqual({ usedUp: true });
        expect(await d.now(), at).toEqual({ known: ['glimmer'], failed: kept, things: { 'Reed scroll': 2 } });
        if (again === null) await d.copy(scroll, 'reed-hum', { copied: false });
        else expect(await d.why(scroll, 'reed-hum'), at).toBe(again);
        await d.undo();
        expect(await d.now(), `${at}, after the Undo`).toEqual({ known: ['glimmer'], failed: [], things: { 'Reed scroll': again === null ? 2 : 3 } });
        await d.copy(scroll, 'reed-hum');
        expect((await d.now()).known, at).toEqual(['glimmer', 'reed-hum']);
      }
    },
  },
  {
    says: 'a scroll stays where the pack says so, and a book is never used up; an option and a patch in play change what the pack says',
    mirrors,
    async run(ctx) {
      const keeps = await desk(ctx, 'keeps', 'off');
      const scroll = await keeps.give('reed-scroll');
      expect(await keeps.copy(scroll, 'reed-hum'), ctx.side).toEqual({ usedUp: false });
      expect((await keeps.now()).things, ctx.side).toEqual({ 'Reed scroll': 1 });

      const d = await desk(ctx, 'never', 'advanced-books');
      const book = await d.give('marsh-book');
      expect(await d.copy(book, 'mud-wink'), ctx.side).toEqual({ usedUp: false });
      await d.undo();
      const [link] = await ctx.stored('campaign_packs', { campaign_id: d.campaignId, pack_id: d.packId });
      await ctx.as('gm', setPackOptions, { campaignId: d.campaignId, campaignPackId: String(link!.id), optionChoices: { 'kind-ink': 'on' } });
      const kind = await d.give('reed-scroll');
      expect(await d.copy(kind, 'reed-hum', { copied: false }), `Kind ink (${ctx.side})`).toEqual({ usedUp: false });
      expect(await d.now(), `Kind ink (${ctx.side})`).toEqual({ known: ['glimmer'], failed: [['reed-hum', 4]], things: { 'Marsh book': 1, 'Reed scroll': 1 } });
    },
  },
  {
    says: "a book takes the spells of a level up to the campaign's rule: the spells a day, the table's figure for the score, or no limit; level 0 has none",
    mirrors,
    async run(ctx) {
      // Two spells a day of level 1 and one of level 2: Glimmer and one more fill level 1.
      const standard = await desk(ctx, 'keeps', 'standard');
      const scroll = await standard.give('long-scroll');
      const reed = await standard.give('reed-scroll');
      await standard.copy(scroll, 'moth-word');
      expect(await standard.why(reed, 'reed-hum'), `standard (${ctx.side})`).toBe(FULL);
      await standard.copy(scroll, 'heron-eye');
      await standard.copy(scroll, 'spark');
      expect((await standard.now()).known, `standard (${ctx.side})`).toEqual(['glimmer', 'moth-word', 'heron-eye', 'spark']);

      for (const [int, rule, room] of [[8, 'advanced-books', 1], [12, 'advanced-books', 2], [13, 'advanced-books', 9], [8, 'off', 9]] as const) {
        const d = await desk(ctx, 'keeps', rule, int);
        const long = await d.give('long-scroll');
        const more = await d.give('reed-scroll');
        const got: string[] = [];
        for (const [line, spell] of [[long, 'mud-wink'], [more, 'reed-hum'], [long, 'moth-word']] as const) {
          const said = await d.copy(line, spell).then(() => 'copied', (error: Error) => error.message);
          got.push(said.includes(FULL) ? 'full' : said);
        }
        expect(got, `${rule}, INT ${int} (${ctx.side})`).toEqual([1, 2, 3].map((n) => (n < room ? 'copied' : 'full')));
      }
    },
  },
  {
    says: "a rule whose choices are only on and off is a switch for the advanced rule: off has the standard limit and no roll, on has the table's limit and a roll, and an on that names no table refuses nothing; beside a choice that says advanced, off is no rule",
    mirrors,
    async run(ctx) {
      const NO_ROLL = "A copy has no roll in this campaign, so it can't fail.";
      // Two spells a day of level 1, and INT 8 holds one: Glimmer and one more fill the standard book, Glimmer alone the other.
      for (const [rule, choices, room, rolls] of [
        ['off', switchChoices(), 1, false],
        ['on', switchChoices(), 0, true],
        ['on', switchChoices(true), 2, true],
        ['off', [...switchChoices(), { id: 'advanced-books', name: 'Advanced books' }], 2, false],
      ] as const) {
        const d = await desk(ctx, 'keeps', rule, 8, { choices: [...choices] });
        const [long, reed] = [await d.give('long-scroll'), await d.give('reed-scroll')];
        const at = `${rule} of ${choices.map((c) => c.id).join(', ')} (${ctx.side})`;
        // Heron eye is of level 2, where every book here has room.
        if (rolls) expect(await d.copy(long, 'heron-eye', { copied: false }), at).toEqual({ usedUp: false });
        else expect(await d.why(long, 'heron-eye', { copied: false }), at).toBe(NO_ROLL);
        const got = await answersOf([() => d.copy(long, 'mud-wink'), () => d.copy(reed, 'reed-hum')]);
        expect(got, at).toEqual([0, 1].map((n) => (n < room ? { usedUp: false } : FULL)));
      }
    },
  },
  {
    says: "an open table that gives the caster's score no chance, by a missing row or a cell with no figure, has no roll: a failure is refused and a copy is taken; a table kept for the GM or missing takes a failure",
    mirrors,
    async run(ctx) {
      const open = (key: string, chance: string) => [{ ...LEARNING_TABLES.open[0]!, rows: [{ key, values: [chance, '2'] }] }];
      for (const [table, tables, rolls] of [['no row', open('9-12', '50%'), false], ['no figure', open('≤8', '—'), false], ['closed', LEARNING_TABLES.closed, true], ['missing', LEARNING_TABLES.missing, true]] as const) {
        const d = await desk(ctx, 'keeps', 'advanced-books', 8, { tables: [...tables] });
        const reed = await d.give('reed-scroll');
        const at = `${table} (${ctx.side})`;
        if (!rolls) expect(await d.why(reed, 'reed-hum', { copied: false }), at).toBe("A copy has no roll in this campaign, so it can't fail.");
        expect(await d.copy(reed, 'reed-hum', { copied: !rolls }), at).toEqual({ usedUp: false });
      }
    },
  },
  {
    says: "a supplement's class that follows the setting's rule by the setting's name keeps a failed copy for good while that rule is on",
    mirrors,
    async run(ctx) {
      const d = await supplementDesk(ctx, 'almanac', 'on');
      const reed = await d.give('reed-scroll', 2);
      await d.copy(reed, 'reed-hum', { copied: false });
      expect((await d.now()).failed, ctx.side).toEqual([['reed-hum', null]]);
      expect(await d.why(reed, 'reed-hum'), ctx.side).toBe("That spell failed before, and can't be learned.");
    },
  },
  {
    says: "with a supplement attached a full book still takes no more: its optional rule in a part counts when on, and not when off",
    mirrors,
    async run(ctx) {
      // Two spells a day of level 1, and three with Small charms: Glimmer is in the book.
      for (const [classRef, charms, room] of [['almanac', undefined, 1], ['keeps', undefined, 1], ['keeps', 'on', 2]] as const) {
        const d = await supplementDesk(ctx, classRef, 'off', charms);
        const [long, reed, book] = [await d.give('long-scroll', 3), await d.give('reed-scroll'), await d.give('marsh-book')];
        const got = await answersOf([() => d.copy(long, 'moth-word'), () => d.copy(reed, 'reed-hum'), () => d.copy(book, 'mud-wink')]);
        expect(got.map((said) => said === FULL), `${classRef}, Small charms ${charms ?? 'not chosen'} (${ctx.side})`).toEqual([0, 1, 2].map((n) => n >= room));
      }
    },
  },
  {
    says: "a choice stored under the rule's old id counts, and so does one that an add-on gives by that old id; an add-on's roll and limit are not read, so nothing is refused for them",
    mirrors,
    async run(ctx) {
      for (const [stored, full] of [['standard', true], ['standard-marsh', true], ['advanced-marsh', false]] as const) {
        const d = await desk(ctx, 'keeps', 'off', 8);
        const addOn = await ctx.as('gm', importPack, { pack: copyAddOn() });
        await ctx.as('gm', attachPack, { campaignId: d.campaignId, packId: addOn });
        const [link] = await ctx.stored('campaign_packs', { campaign_id: d.campaignId, pack_id: d.packId });
        await ctx.as('gm', setPackOptions, { campaignId: d.campaignId, campaignPackId: String(link!.id), optionChoices: { 'old-learning': stored } });
        const long = await d.give('long-scroll');
        const at = `${stored} (${ctx.side})`;
        await d.copy(long, 'mud-wink');
        const reed = await d.give('reed-scroll');
        if (full) expect(await d.why(reed, 'reed-hum'), at).toBe(FULL);
        else {
          expect(await d.copy(reed, 'reed-hum', { copied: false }), at).toEqual({ usedUp: false });
          expect(await d.copy(reed, 'reed-hum'), at).toEqual({ usedUp: false });
        }
      }
    },
  },
  {
    says: 'a thing not carried, not known or without the spell is refused in the same words, for the GM too; the true name lets the spell be copied',
    mirrors,
    async run(ctx) {
      const d = await desk(ctx, 'never', 'standard');
      const ash = await ctx.build.character({ id: d.campaignId, name: '' }, { owner: 'playerA', name: 'Ash Fenwick' });
      const damp = await d.give('item-01');
      const theirs = await d.give('reed-scroll', 1, ash.id);
      const plain = await d.give('plain-scroll');
      expect(await d.why(damp, 'fen-sleep'), `not known (${ctx.side})`).toBe(NOTHING);
      expect(await d.why(damp, 'reed-hum'), `not known, a wrong guess (${ctx.side})`).toBe(NOTHING);
      expect(await d.why(theirs, 'reed-hum'), `another's (${ctx.side})`).toBe(NOTHING);
      expect(await d.why(plain, 'reed-hum'), `no spells (${ctx.side})`).toBe(NOTHING);
      await expect(d.copy(damp, 'fen-sleep', { who: 'gm' }), `the GM (${ctx.side})`).rejects.toThrow(NOTHING);
      for (const who of ['playerA', 'playerB'] as Who[]) expect(leaksIn((await logRead(ctx, who, d.campaignId)).all, COPY_SECRETS), `${who} (${ctx.side})`).toEqual([]);

      const carrier: CarrierRef = { campaignId: d.campaignId, actorId: d.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
      await ctx.as('gm', tellItem, { line: { id: damp, carrier }, fact: 'name' });
      await d.copy(damp, 'fen-sleep');
      expect((await d.now()).known, ctx.side).toEqual(['glimmer', 'fen-sleep']);
    },
  },
  {
    says: 'a lost, destroyed or unknown book, a spell known already, a Failed where the rule has no roll and a copy that takes downtime are refused, and nothing changes; a spell only in a lost book can be copied',
    mirrors,
    async run(ctx) {
      const d = await desk(ctx, 'again', 'standard');
      const scroll = await d.give('reed-scroll');
      const wren = { id: d.id, campaignId: d.campaignId };
      const lost = (await ctx.as('gm', addSpellBook, { character: wren, name: 'Oilskin book' })).id;
      const before = await d.now();
      for (const state of ['lost', 'destroyed'] as const) {
        await ctx.as('gm', markSpellBook, { character: wren, bookId: lost, state });
        expect(await d.why(scroll, 'reed-hum', { book: lost }), `${state} (${ctx.side})`).toBe('That spell book is lost or destroyed.');
      }
      expect(await d.why(scroll, 'reed-hum', { copied: false }), ctx.side).toBe("A copy has no roll in this campaign, so it can't fail.");
      expect(await d.now(), ctx.side).toEqual(before);

      await d.copy(scroll, 'reed-hum');
      const next = await d.give('reed-scroll');
      expect(await d.why(next, 'reed-hum'), ctx.side).toBe('That spell is in a spell book already.');
      await ctx.as('gm', markSpellBook, { character: wren, bookId: d.book, state: 'lost' });
      await ctx.as('gm', markSpellBook, { character: wren, bookId: lost, state: null });
      await d.copy(next, 'reed-hum', { book: lost });
      expect((await ctx.stored('spell_books', { id: lost }))[0]!.spells, ctx.side).toEqual(['reed-hum']);
      await d.undo();
      expect((await ctx.stored('spell_books', { id: lost }))[0]!.spells, `after the Undo (${ctx.side})`).toEqual([]);
      expect(await d.now(), ctx.side).toMatchObject({ known: ['glimmer', 'reed-hum'], things: { 'Reed scroll': 1 } });

      const slow = await desk(ctx, 'slow', 'off');
      expect(await slow.why(await slow.give('reed-scroll'), 'reed-hum'), ctx.side).toBe('Copying a spell takes downtime in this campaign.');
    },
  },
  {
    says: 'a patch that players are not sent changes neither an accepted nor a refused copy, for the GM too; the same patch counts once players are sent it',
    mirrors,
    async run(ctx) {
      const said = async (patches: object[], who: Who) => {
        const d = await inkDesk(ctx, 'again', 'off', 10, { patches });
        const [long, reed] = [await d.give('long-scroll', 3), await d.give('reed-scroll', 3)];
        return answersOf([() => d.copy(long, 'fen-sleep', { who }), () => d.copy(long, 'mud-wink', { who }), () => d.copy(reed, 'reed-hum', { who })]);
      };
      const keepsScroll = { 'spellcasting.scrollCopy.consumesScroll': false };
      const plain = [NOTHING, { usedUp: true }, { usedUp: true }];
      const closed = [inkPatch(true, 'item', 'long-scroll', { spells: ['fen-sleep'] }), inkPatch(true, 'class', 'again', keepsScroll)];
      for (const who of ['playerA', 'gm'] as Who[]) {
        expect(await said([], who), `no patch, ${who} (${ctx.side})`).toEqual(plain);
        expect(await said(closed, who), `closed, ${who} (${ctx.side})`).toEqual(plain);
      }
      expect(await said([inkPatch(false, 'class', 'again', keepsScroll)], 'playerA'), `open (${ctx.side})`).toEqual([NOTHING, { usedUp: false }, { usedUp: false }]);
    },
  },
  {
    says: "the advanced rule's table counts only where players are sent it: a closed one, a missing one and one that its own option changes give one answer, and a patch on it changes nothing",
    mirrors,
    async run(ctx) {
      const said = async (more: CopyPackParts, who: Who) => {
        const d = await inkDesk(ctx, 'keeps', 'advanced-books', 8, more);
        const reed = await d.give('reed-scroll');
        return answersOf([() => d.copy(reed, 'reed-hum', { copied: false, who }), () => d.copy(reed, 'reed-hum', { who })]);
      };
      const patches = [inkPatch(false, 'table', 'book-learning', { rows: [{ key: '1+', values: ['5%', '9'] }] })];
      for (const who of ['playerA', 'gm'] as Who[]) {
        // INT 8 holds one spell a level, and Glimmer is there.
        expect(await said({ tables: LEARNING_TABLES.open }, who), `open, ${who} (${ctx.side})`).toEqual([FULL, FULL]);
        expect(await said({ tables: LEARNING_TABLES.open, patches }, who), `open, with a patch, ${who} (${ctx.side})`).toEqual([FULL, FULL]);
        for (const how of ['changed by its own option', 'closed', 'missing'] as const) {
          expect(await said({ tables: LEARNING_TABLES[how] }, who), `${how}, ${who} (${ctx.side})`).toEqual([{ usedUp: false }, { usedUp: false }]);
        }
      }
    },
  },
  {
    says: 'another player reads neither a kept failure nor its log line, only that the scroll was used up',
    mirrors,
    async run(ctx) {
      const d = await desk(ctx, 'never', 'advanced-books');
      await d.copy(await d.give('reed-scroll'), 'reed-hum', { copied: false });
      expect(await newestWords(d, 'playerA'), ctx.side).toBe('You failed to copy a spell, and used up Reed scroll.');
      expect(await newestWords(d, 'playerB'), ctx.side).toMatch(/^\S.* used up Reed scroll\.$/);
      const { events } = await logRead(ctx, 'playerB', d.campaignId);
      expect(events.filter((e) => e.targetTable === 'spell_failures'), ctx.side).toEqual([]);
      await d.undo();
      expect(await newestWords(d, 'playerA'), ctx.side).toBe('You undid a failed copy of a spell.');
    },
  },
];
