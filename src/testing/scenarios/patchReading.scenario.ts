// Which entries a rule change (a patch) is on, for a cast and for a copied spell (#2668): the database matches a patch by
// its ids and its category as the app does (src/modules/library/patches.ts, readPatches and patchMatches). An id that is no
// words names nothing; with no id of words left, the patch is on every entry of its kind; blanks around a category, the
// patch's or the entry's, don't count, and a category of blanks is none. An old id (`replaces`) that no entry has now names
// the one entry that claims it (#2877).
import { expect } from 'vitest';
import { charm } from './castPack.ts';
import { cast, names, on, party, ready, REFUSED, whyNot } from './castStatuses.scenario.ts';
import { scribe } from './copyPack.ts';
import { answersOf, FULL, inkDesk, NOTHING } from './copySpell.scenario.ts';
import type { Scenario } from './scenario.ts';

const mirrors = {
  rule: 'private.entry_forms and private.entry_now (supabase/migrations/20270102002350_fix_2877_patch_by_old_id.sql), and private.cast_statuses (20270102002340_fix_2668_cast_reads_patches_as_app.sql)',
  test: 'supabase/tests/mgt3-1002-cast-statuses.test.ts',
};

export const scenarios: Scenario[] = [
  {
    says: "a cast: a patch is on the spells that the app says: an id that is no words names none, and blanks around a category don't count",
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx, {
        spells: [charm('tide-song', 'Tide song', { category: '\ttide charm ' }), charm('mud-song', 'Mud song', { category: 'mud charm' }), charm('tide-call', 'Tide call', {}), charm('7', 'Seventh song', {})],
        patches: [
          { id: 'tide-patch', name: 'Bold tide', byOption: 'bold-rule=on', match: { kind: 'spell', ids: [7], category: ' tide charm\n' }, change: { conditionId: 'fen-bold' } },
          { id: 'call-patch', name: 'Cold call', byOption: 'bold-rule=on', match: { kind: 'spell', ids: [7, ' tide-call '], category: ' ' }, change: { conditionId: 'frighted' } },
        ],
      });
      await ready(ctx, wren, ['tide-song', 'mud-song', 'tide-call', '7']);
      await cast(ctx, wren, 'tide-song', on([ash.id], 'fen-bold'));
      await cast(ctx, wren, 'tide-call', on([ash.id], 'frighted'));
      expect(await names(ctx, ash), ctx.side).toEqual(['Fen-bold', 'Frighted']);
      expect(await whyNot(ctx, wren, 'mud-song', on([ash.id], 'fen-bold')), ctx.side).toBe(REFUSED);
      expect(await whyNot(ctx, wren, '7', on([ash.id], 'frighted')), ctx.side).toBe(REFUSED);
    },
  },
  {
    says: 'a cast: a patch that keeps a part of a status from players is on every status when its ids hold no words, and a number beside words names none',
    mirrors,
    async run(ctx) {
      const quiet = (ids: unknown[]) => [{ id: 'quiet-patch', name: 'Quiet', byOption: 'bold-rule=on', match: { kind: 'condition', ids }, change: { gmOnly: ['notes'] } }];
      const beside = await party(ctx, { conditions: [{ id: '7', name: 'Seventh' }], spells: [charm('seventh-song', 'Seventh song', { conditionId: '7' })], patches: quiet([7, ' reed-warded ']) });
      await ready(ctx, beside.wren, ['seventh-song', 'fen-ward']);
      await cast(ctx, beside.wren, 'seventh-song', on([beside.ash.id], '7'));
      expect(await names(ctx, beside.ash), ctx.side).toEqual(['Seventh']);
      expect(await whyNot(ctx, beside.wren, 'fen-ward', on([beside.ash.id], 'reed-warded')), ctx.side).toBe(REFUSED);
      const every = await party(ctx, { patches: quiet([7]) });
      expect(await whyNot(ctx, every.wren, 'fen-ward', on([every.ash.id], 'reed-warded')), ctx.side).toBe(REFUSED);
    },
  },
  {
    says: "a copy: a patch is on the things that the app says: an id that is no words names none, and blanks around a category don't count",
    mirrors,
    async run(ctx) {
      const d = await inkDesk(ctx, 'again', 'off', 10, {
        items: [
          { id: 'tide-book', name: 'Tide book', category: ' tide book ', spells: ['reed-hum'] },
          { id: 'call-book', name: 'Call book', category: 'book', spells: ['reed-hum'] },
          { id: '7', name: 'Seventh book', category: 'book', spells: ['reed-hum'] },
        ],
        patches: [
          { id: 'tide-patch', name: 'Tide ink', byOption: 'kind-ink=on', match: { kind: 'item', ids: [7], category: 'tide book\t' }, change: { spells: ['moth-word'] } },
          { id: 'call-patch', name: 'Call ink', byOption: 'kind-ink=on', match: { kind: 'item', ids: [7, ' call-book '], category: '\t' }, change: { spells: ['mud-wink'] } },
        ],
      });
      const [tide, call, seventh, marsh] = [await d.give('tide-book'), await d.give('call-book'), await d.give('7'), await d.give('marsh-book')];
      const got = await answersOf([() => d.copy(tide, 'moth-word'), () => d.copy(call, 'mud-wink'), () => d.copy(seventh, 'mud-wink'), () => d.copy(marsh, 'moth-word')]);
      expect(got, ctx.side).toEqual([{ usedUp: false }, { usedUp: false }, NOTHING, NOTHING]);
    },
  },
  {
    says: "a copy: a change that the database can't read leaves only the entries of its own category unsure, and every entry when its category is blanks",
    mirrors,
    async run(ctx) {
      // Two spells a day of level 1: with Glimmer in the book one more fits, unless the class's spells a day are unsure.
      const unread = (category: string) => ({ id: 'unread', name: 'Unread ink', byOption: 'kind-ink=on', match: { kind: 'class', category }, change: { progression: { append: [{ level: 9, spellSlots: [9] }] } } });
      for (const [category, full] of [['tide', true], ['\t', false]] as const) {
        const d = await inkDesk(ctx, 'keeps', 'standard', 10, { classes: [{ id: 'tide-warden', name: 'Tide warden', category: 'tide' }], patches: [unread(category)] });
        const long = await d.give('long-scroll');
        const got = await answersOf([() => d.copy(long, 'mud-wink'), () => d.copy(long, 'moth-word')]);
        expect(got, `category "${category}" (${ctx.side})`).toEqual([{ usedUp: false }, full ? FULL : { usedUp: false }]);
      }
    },
  },
  {
    says: 'a cast: a patch that names an old id is on the one spell that claims it now, never on one whose old id another spell has, two claim or the GM alone reads',
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx, {
        spells: [
          charm('new-song', 'New song', { replaces: [' old-song '] }),
          charm('kept-song', 'Kept song', {}),
          charm('later-song', 'Later song', { replaces: ['kept-song'] }),
          charm('reed-half', 'Reed half', { replaces: ['whole-song'] }),
          charm('mud-half', 'Mud half', { replaces: ['whole-song'] }),
          charm('veiled-song', 'Veiled song', { replaces: ['rook-song'], gmOnly: ['replaces'] }),
        ],
        patches: ['old-song', 'kept-song', 'whole-song', 'rook-song'].map((id) => ({ id: `${id}-patch`, name: `Bold ${id}`, byOption: 'bold-rule=on', match: { kind: 'spell', ids: [id] }, change: { conditionId: 'fen-bold' } })),
      });
      const others = ['later-song', 'reed-half', 'mud-half', 'veiled-song'];
      await ready(ctx, wren, ['new-song', 'kept-song', ...others]);
      await cast(ctx, wren, 'new-song', on([ash.id], 'fen-bold'));
      await cast(ctx, wren, 'kept-song', on([wren.id], 'fen-bold'));
      expect([await names(ctx, ash), await names(ctx, wren)], ctx.side).toEqual([['Fen-bold'], ['Fen-bold']]);
      for (const spell of others) expect(await whyNot(ctx, wren, spell, on([ash.id], 'fen-bold')), `${spell} (${ctx.side})`).toBe(REFUSED);
    },
  },
  {
    says: 'a copy: a patch that names an old id is on the one class that claims it now, never on one whose old id another class has or two claim',
    mirrors,
    async run(ctx) {
      const classes = [
        scribe('new-scribe', {}, { replaces: ['old-scribe'] }),
        scribe('kept-scribe', {}),
        scribe('later-scribe', {}, { replaces: ['kept-scribe'] }),
        scribe('reed-scribe', {}, { replaces: ['whole-scribe'] }),
        scribe('mud-scribe', {}, { replaces: ['whole-scribe'] }),
      ];
      const patches = ['old-scribe', 'kept-scribe', 'whole-scribe'].map((id) => ({ id: `${id}-patch`, name: `Kind ${id}`, byOption: 'kind-ink=on', match: { kind: 'class', ids: [id] }, change: { 'spellcasting.scrollCopy.consumesScroll': false } }));
      for (const [classRef, usedUp] of [['new-scribe', false], ['kept-scribe', false], ['later-scribe', true], ['reed-scribe', true]] as const) {
        const d = await inkDesk(ctx, classRef, 'standard', 10, { classes, patches });
        expect(await d.copy(await d.give('reed-scroll'), 'reed-hum'), `${classRef} (${ctx.side})`).toEqual({ usedUp });
      }
    },
  },
];
