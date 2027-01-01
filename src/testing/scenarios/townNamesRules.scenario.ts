// Whose names a town gives, and to whom (#2243; docs/specs/town.md, TWN4): the common shops and services of the setting,
// a town from before the eyes, the groups in the town now or later, a place the pack renamed, and a place the GM named for
// players. The world: stiltMarket.ts. Every name is invented.
import { expect } from 'vitest';
import { updatePack } from '../../modules/library/library.ts';
import { apart, heron, heronPack, moveOn } from './heron.ts';
import { CELLAR, CHAPEL, everyRead, eye, HEALER, inMarket, inTheMarket, keyEye, LENDER, lists, MAP, NOTHING, NUMBERS, SERVICES, SMITHY, TOWN, TRADER } from './stiltMarket.ts';
import { leaksIn, type Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2243 (…_town_2243_names.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

export const scenarios: Scenario[] = [
  {
    says: 'a common shop or service of the setting starts open, only where the size of the town has it, and its eye shuts it; a thing to do is in no list',
    mirrors: mirrors('private.town_common_rows'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { services: SERVICES });
      const start = { ...NOTHING, shops: [TRADER.name], services: [LENDER.name] };
      expect(await lists(ctx, 'playerA', m), `at the start (${ctx.side})`).toEqual(start);
      await eye(ctx, m, TRADER, false);
      expect(await lists(ctx, 'playerA', m), `the trader shut (${ctx.side})`).toEqual({ ...start, shops: [] });
      await eye(ctx, m, TRADER, true);
      expect(await lists(ctx, 'playerA', m), `and open (${ctx.side})`).toEqual(start);
    },
  },
  {
    says: 'in a town from before the eyes, a common shop nobody showed stays shut, and one the GM shows is open',
    mirrors: mirrors('places.common_shut'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { services: SERVICES, row: { common_shut: true } });
      expect(await lists(ctx, 'playerA', m), `as before (${ctx.side})`).toEqual(NOTHING);
      await eye(ctx, m, LENDER, true);
      expect(await lists(ctx, 'playerA', m), `one shown (${ctx.side})`).toEqual({ ...NOTHING, services: [LENDER.name] });
    },
  },
  {
    says: 'an eye has one state for the campaign: a group that comes later reads what is open, one that is elsewhere reads nothing of the town, one at a place inside the town reads it, and the GM reads it as a player does',
    mirrors: mirrors('private.town_of_group'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      const smithy = await m.h.place('hut', { name: SMITHY.name, pack_entry_id: 'reed-smithy', pack_parent_id: 'market', pack_key: NUMBERS.smithy });
      const two = await apart(ctx, m.h);
      await moveOn(ctx, m.h, m.hut, two);
      await eye(ctx, m, HEALER, true);
      const open = { ...NOTHING, services: [HEALER.name], places: [HEALER.name] };
      expect(await lists(ctx, 'playerA', m), `the group there (${ctx.side})`).toEqual(open);
      expect(await lists(ctx, 'playerB', m, two), `the group elsewhere (${ctx.side})`).toEqual(NOTHING);
      expect(leaksIn(await everyRead(ctx, 'playerB', m), [HEALER.name]), `by any read (${ctx.side})`).toEqual([]);
      await moveOn(ctx, m.h, m.market, two);
      expect(await lists(ctx, 'playerB', m, two), `come later (${ctx.side})`).toEqual(open);
      expect(await lists(ctx, 'gm', m, two, 'playerB'), `the GM, as that player (${ctx.side})`).toEqual(open);
      await moveOn(ctx, m.h, smithy, 1);
      expect(await lists(ctx, 'playerA', m), `inside the town (${ctx.side})`).toEqual(open);
    },
  },
  {
    says: 'a place is named as players know it: by the name the GM gave it, else the name the pack has for players, never the printed one, in the lists and in the key; an eye opened before the pack renamed the place still holds',
    mirrors: mirrors('private.town_place_name'),
    async run(ctx) {
      const PRINTED = 'The Drowned Lamp Shrine';
      const locations = inMarket().map((l) => (l.id === 'lamp-chapel' ? { ...l, name: PRINTED, playerView: { name: 'A chapel with a lamp' } } : l));
      const maps = [{ ...MAP, key: [{ mark: NUMBERS.chapel, name: PRINTED }, { mark: NUMBERS.healer, name: HEALER.name }] }];
      const m = await inTheMarket(ctx, { locations, maps });
      await m.h.place('hut', { name: HEALER.name, pack_entry_id: 'leech-house', pack_parent_id: 'market', pack_key: NUMBERS.healer, players_name: 'The house with jars' });
      await keyEye(ctx, m, true);
      await eye(ctx, m, { ...CHAPEL, name: PRINTED }, true);
      await eye(ctx, m, HEALER, true);
      const told = async (when: string) => {
        expect((await lists(ctx, 'playerA', m)).places, `${when} (${ctx.side})`).toEqual(['A chapel with a lamp', 'The house with jars']);
        expect((await lists(ctx, 'playerA', m)).key, `${when}, the key (${ctx.side})`).toEqual([`${NUMBERS.smithy} ${SMITHY.name}`, `${NUMBERS.healer} The house with jars`, `${NUMBERS.chapel} A chapel with a lamp`]);
        expect(leaksIn(await everyRead(ctx, 'playerA', m), [PRINTED, HEALER.name, CELLAR.name]), `${when}, the printed names (${ctx.side})`).toEqual([]);
      };
      await told('as first read');
      const renamed = locations.map((l) => (l.id === 'lamp-chapel' ? { ...l, id: 'lamp-shrine', replaces: ['lamp-chapel'] } : l));
      const pack = heronPack([...heron(), { id: 'market', name: TOWN, type: 'location', settlement: { size: 'Village' } }, ...renamed], { images: maps });
      await ctx.as('gm', updatePack, { packId: m.h.packId, ownerUserId: ctx.who('gm').userId, pack });
      await told('after the Update');
    },
  },
];
