// What a player reads of a town's names before and after each eye (#2243; docs/specs/town.md, TWN4, L2, L4, L5): nothing of
// a place that is not named, by any read; the eye on a row names one place; the key's eye names the places of the key, but
// one the pack hides; the map's eye and the key's are apart; no shops and hidden shops read the same. The world:
// stiltMarket.ts. Every name is invented.
import { expect } from 'vitest';
import { showTownPlace } from '../../modules/expedition/townPlaces.ts';
import { showTownKey } from '../../modules/expedition/townNames.ts';
import { setPlaceMap, shareMap } from '../../modules/expedition/placeMap.ts';
import { CELLAR, CHAPEL, DEN, everyRead, eye, HEALER, inMarket, inTheMarket, keyEye, lists, LOFT, MAP, namesFor, NOTHING, NUMBERS, SMITHY, townNow, wordsOf } from './stiltMarket.ts';
import { leaksIn, logRead, newestLine, type Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2243 (…_town_2243_names.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** Every word of every place in the market that a player could be told. */
const EVERY = [
  ...wordsOf(SMITHY, NUMBERS.smithy), ...wordsOf(HEALER, NUMBERS.healer), ...wordsOf(CHAPEL, NUMBERS.chapel),
  ...wordsOf(CELLAR, NUMBERS.cellar), ...wordsOf(DEN, NUMBERS.den), ...wordsOf(LOFT), 'The Old Weir', NUMBERS.weir,
];
const allBut = (...told: string[][]) => EVERY.filter((word) => !told.flat().includes(word));

export const scenarios: Scenario[] = [
  {
    says: 'a hidden shop and a hidden service are in no read of a player, by name, id or number; the eye on a row names that place alone and puts it in its lists; shut again, it is gone (L2)',
    mirrors: mirrors('public.town_names_for_players, private.town_names'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      expect(leaksIn(await everyRead(ctx, 'playerA', m), EVERY), `before any eye (${ctx.side})`).toEqual([]);
      expect(await lists(ctx, 'playerA', m), `no list (${ctx.side})`).toEqual(NOTHING);

      await eye(ctx, m, SMITHY, true);
      expect(await lists(ctx, 'playerA', m), `the shop (${ctx.side})`).toEqual({ ...NOTHING, shops: [SMITHY.name], places: [SMITHY.name] });
      expect(leaksIn(await everyRead(ctx, 'playerA', m), allBut(wordsOf(SMITHY, NUMBERS.smithy))), `nothing but the shop (${ctx.side})`).toEqual([]);

      await eye(ctx, m, HEALER, true);
      expect(await lists(ctx, 'playerA', m), `the service too (${ctx.side})`).toEqual({ ...NOTHING, shops: [SMITHY.name], services: [HEALER.name], places: [HEALER.name, SMITHY.name] });

      await eye(ctx, m, SMITHY, false);
      expect(await lists(ctx, 'playerA', m), `the shop shut again (${ctx.side})`).toEqual({ ...NOTHING, services: [HEALER.name], places: [HEALER.name] });
      expect(leaksIn(await everyRead(ctx, 'playerA', m), allBut(wordsOf(HEALER, NUMBERS.healer))), `nothing but the service (${ctx.side})`).toEqual([]);
      // Player B is in the same party; a person outside the campaign reads nothing.
      expect(await lists(ctx, 'playerB', m), `the other player (${ctx.side})`).toEqual({ ...NOTHING, services: [HEALER.name], places: [HEALER.name] });
      expect((await namesFor(ctx, 'outsider', m)).size, `an outsider (${ctx.side})`).toBe(0);
    },
  },
  {
    says: "the key's eye names every place in the key and puts none in a list; a place the pack hides, and one whose name it keeps for the GM, wait for their own eye, on the printed key too (L2, L4)",
    mirrors: mirrors('private.town_names, places.key_shown'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      await keyEye(ctx, m, true);
      const key = [`${NUMBERS.smithy} ${SMITHY.name}`, `${NUMBERS.healer} ${HEALER.name}`, `${NUMBERS.chapel} ${CHAPEL.name}`, `${NUMBERS.weir} The Old Weir`];
      expect(await lists(ctx, 'playerA', m), `the key open (${ctx.side})`).toEqual({ ...NOTHING, key });
      const waiting = [...wordsOf(CELLAR, NUMBERS.cellar), ...wordsOf(DEN, NUMBERS.den), ...wordsOf(LOFT)];
      expect(leaksIn(await everyRead(ctx, 'playerA', m), waiting), `what waits for its own eye (${ctx.side})`).toEqual([]);

      await eye(ctx, m, CELLAR, true);
      const withCellar = [...key, `${NUMBERS.cellar} ${CELLAR.name}`].sort();
      expect(await lists(ctx, 'playerA', m), `the hidden shop's own eye (${ctx.side})`).toEqual({ ...NOTHING, shops: [CELLAR.name], places: [CELLAR.name], key: withCellar });
      // A plain place shut again leaves its list, and its name still stands in the open key; the hidden one leaves both.
      await eye(ctx, m, SMITHY, true);
      await eye(ctx, m, SMITHY, false);
      await eye(ctx, m, CELLAR, false);
      expect(await lists(ctx, 'playerA', m), `both shut (${ctx.side})`).toEqual({ ...NOTHING, key });
      expect(leaksIn(await everyRead(ctx, 'playerA', m), waiting), `the hidden shop shut (${ctx.side})`).toEqual([]);

      await keyEye(ctx, m, false);
      expect(leaksIn(await everyRead(ctx, 'playerA', m), EVERY), `the key shut (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the map's eye and the key's are apart: the map shown gives its picture and no name of the key; the key shown gives the names and neither the map's file nor its title (L4)",
    mirrors: mirrors('private.town_names'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      const file = await ctx.build.file(m.h.campaign, { visibility: 'gm', kind: 'map', name: 'A drawing on hide' });
      await ctx.as('gm', setPlaceMap, { campaignId: m.h.campaign.id, place: await townNow(ctx, m), assetId: file.id });
      const drawn = [file.id, file.name, String(MAP.title), String(MAP.file), String(MAP.id)];

      await keyEye(ctx, m, true);
      expect(leaksIn(await everyRead(ctx, 'playerA', m), drawn), `the key alone (${ctx.side})`).toEqual([]);
      await keyEye(ctx, m, false);
      await ctx.as('gm', shareMap, { campaignId: m.h.campaign.id, assetId: file.id, shown: true });
      const shown = await everyRead(ctx, 'playerA', m);
      expect(leaksIn(shown, [file.id]), `the map alone (${ctx.side})`).toEqual([file.id]);
      expect(leaksIn(shown, EVERY), `no name of the key (${ctx.side})`).toEqual([]);
      await ctx.as('gm', shareMap, { campaignId: m.h.campaign.id, assetId: file.id, shown: false });
      expect(leaksIn(await everyRead(ctx, 'playerA', m), [...drawn, file.path]), `the map shut again (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a town with no shop and a town with a hidden one give the same answer, byte for byte (L5)',
    mirrors: mirrors('public.town_names_for_players'),
    async run(ctx) {
      const plain = inMarket().filter((l) => l.id === 'lamp-chapel');
      const none = await inTheMarket(ctx, { locations: plain, maps: [] });
      const hidden = await inTheMarket(ctx, { locations: [...plain, ...inMarket().filter((l) => l.id === 'reed-smithy' || l.id === 'tar-cellar')], maps: [] });
      const answer = (m: typeof none) => ctx.read('playerA', async (db) => JSON.stringify((await db.rpc('town_names_for_players', { campaign: m.h.campaign.id })).data));
      expect(await answer(hidden), `nothing shown (${ctx.side})`).toBe(await answer(none));
      // And with something shown in both.
      for (const m of [none, hidden]) await eye(ctx, m, CHAPEL, true);
      expect(await answer(hidden), `the chapel shown (${ctx.side})`).toBe(await answer(none));
      expect(await answer(none), `the chapel is there (${ctx.side})`).toContain(CHAPEL.name);
      for (const m of [none, hidden]) await keyEye(ctx, m, true);
      expect((await lists(ctx, 'playerA', hidden)).shops, `the key names a shop, and puts it in no list (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "an eye writes a line that only the GM reads, with Undo; a player can tap neither, and nothing of theirs says that there is an eye",
    mirrors: mirrors('public.logged_commands: town.showKey'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      const on = { campaignId: m.h.campaign.id, table: 'places', id: m.market.id };
      await keyEye(ctx, m, true);
      await eye(ctx, m, CELLAR, true);
      for (const type of ['town.showKey', 'town.showPlace']) {
        const line = await newestLine(ctx, on, type);
        expect((await logRead(ctx, 'gm', on.campaignId)).all, `the GM's line (${ctx.side})`).toContain(line);
        expect(leaksIn((await logRead(ctx, 'playerA', on.campaignId)).all, [line, type, ...EVERY]), `a player's log (${ctx.side})`).toEqual([]);
      }
      await ctx.undo('gm', { campaignId: on.campaignId, eventId: await newestLine(ctx, on, 'town.showPlace') });
      expect((await lists(ctx, 'playerA', m)).places, `the row's Undo (${ctx.side})`).toEqual([]);
      await ctx.undo('gm', { campaignId: on.campaignId, eventId: await newestLine(ctx, on, 'town.showKey') });
      expect(await lists(ctx, 'playerA', m), `the key's Undo (${ctx.side})`).toEqual(NOTHING);

      const place = await townNow(ctx, m);
      await ctx.refused('playerA', showTownKey, { campaignId: on.campaignId, place, shown: true });
      await ctx.refused('playerA', showTownPlace, { campaignId: on.campaignId, place, entry: SMITHY, shown: true });
      expect(await lists(ctx, 'playerA', m), `still shut (${ctx.side})`).toEqual(NOTHING);
    },
  },
];
