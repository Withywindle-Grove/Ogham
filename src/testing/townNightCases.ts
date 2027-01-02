// One table of cases for what a night's rest in a town heals (#2273; sf-2): the app's townNightHeal and the database's
// private.town_rest_heals are held to it. Every rules set is invented.
import { LIVING_OPTION } from './lifestyleCases.ts';

export interface TownNightCase {
  says: string;
  /** Each pack's rules sets, the lowest first. */
  sets: readonly Record<string, unknown>[];
  choices?: Record<string, string>;
  /** The character lives in the first way of the setting. */
  lives?: true;
  /** What the night heals. */
  heal: number | string | null;
}
/** The option of the cases that have one; off at the start. */
export { LIVING_OPTION as NIGHT_OPTION };

const ON = 'fen-living=on';
const good = (...heals: unknown[]) => heals.map((heal) => ({ heal }));
const rules = (more: Record<string, unknown>, id = 'fen-rules') => ({ id, name: id, currency: [{ key: 'heron', valueInBase: 1 }], ...more });
const way = (onGoodRest?: unknown) => ({ downtime: { lifestyles: [{ name: 'Common', ...(onGoodRest === undefined ? {} : { onGoodRest }) }] } });
const overnight = (onGoodRest: unknown, more: Record<string, unknown> = {}) => ({ settlement: { overnight: { onGoodRest, ...more } } });
const sleep = (onGoodRest: unknown, more: Record<string, unknown> = {}) => ({ id: 'sleep', name: 'Sleep', kind: 'roll', icon: 'rest', onGoodRest, ...more });
const mode = (id: string, unit: string, steps: unknown[] | null, more: Record<string, unknown> = {}) => ({ id, name: id, step: { value: 1, unit }, ...(steps ? { camp: { procedure: steps } } : {}), ...more });
const modes = (...list: unknown[]) => ({ exploration: { modes: list } });
const TOWN = (heal: unknown) => modes(mode('fen', 'day', [sleep(good(9))]), mode('streets', 'partOfDay', [sleep(good(heal))]));

export const TOWN_NIGHT_CASES: readonly TownNightCase[] = [
  { says: 'none of the three: nothing', sets: [rules({})], heal: null },
  { says: 'the way of living alone', sets: [rules(way(good(2)))], lives: true, heal: 2 },
  { says: "the settlement's night alone", sets: [rules(overnight(good(3)))], heal: 3 },
  { says: "the sleep step of the settlement's way of exploring alone", sets: [rules(TOWN(4))], heal: 4 },
  { says: "the way of living before the settlement's night", sets: [rules({ ...way(good(2)), ...overnight(good(3)) })], lives: true, heal: 2 },
  { says: "the settlement's night before the sleep step", sets: [rules({ ...overnight(good(3)), ...TOWN(4) })], heal: 3 },
  { says: 'the way of living before the sleep step', sets: [rules({ ...way(good(2)), ...TOWN(4) })], lives: true, heal: 2 },
  { says: "an empty list on a way of living heals nothing, over a number in the settlement's night", sets: [rules({ ...way([]), ...overnight(good(3)) })], lives: true, heal: null },
  { says: "an empty list in the settlement's night heals nothing, over a number in the sleep step", sets: [rules({ ...overnight([]), ...TOWN(4) })], heal: null },
  { says: 'an empty list in the sleep step heals nothing', sets: [rules(modes(mode('streets', 'partOfDay', [sleep([])])))], heal: null },
  { says: "a way of living that says nothing leaves it to the settlement's night", sets: [rules({ ...way(), ...overnight(good(3)) })], lives: true, heal: 3 },
  { says: 'one who picked no way does not have what a way gives', sets: [rules({ ...way(good(2)), ...overnight(good(3)) })], heal: 3 },
  { says: 'what is no list is not given', sets: [rules({ ...way('rest'), ...overnight(3), ...TOWN(4) })], lives: true, heal: 4 },
  { says: 'a list with no healing in it is given, and heals nothing', sets: [rules({ ...overnight([{ text: 'You feel well.' }]), ...TOWN(4) })], heal: null },
  { says: 'dice as they are written; words with no digit, half a point and less than one are passed over', sets: [rules(overnight([{ heal: 'some' }, { heal: 1.5 }, { heal: 0 }, 'none', { heal: ' 1d4 ' }, { heal: 7 }]))], heal: '1d4' },
  { says: 'a number in quotes is that number', sets: [rules(overnight(good(' 5 ')))], heal: 5 },
  { says: 'no more than the app holds', sets: [rules(overnight(good(123456)))], heal: 9999 },
  { says: 'the top rules set that gives the night of a settlement', sets: [rules(overnight(good(3))), rules(overnight(good(6)), 'marsh-rules')], heal: 6 },
  { says: 'a top rules set that says nothing of it leaves it to the one below', sets: [rules(overnight(good(3))), rules({ settlement: { services: [] } }, 'marsh-rules')], heal: 3 },
  { says: "a settlement's night behind an option, off at the start: the sleep step", sets: [rules({ ...overnight(good(3), { option: ON }), ...TOWN(4) })], heal: 4 },
  { says: "a settlement's night behind an option, on", sets: [rules({ ...overnight(good(3), { option: ON }), ...TOWN(4) })], choices: { 'fen-living': 'on' }, heal: 3 },
  { says: "a settlement's night that an option changes", sets: [rules(overnight(good(3), { byOption: { [ON]: { onGoodRest: good(8) } } }))], choices: { 'fen-living': 'on' }, heal: 8 },
  { says: 'with no way by the part of the day, the first by the day, not one from point to point', sets: [rules(modes(mode('halls', 'turn', [sleep(good(1))]), mode('points', 'day', [sleep(good(2))], { forArea: 'pointToPoint' }), mode('fen', 'day', [sleep(good(5))])))], heal: 5 },
  { says: 'with ways by the turn alone, the first', sets: [rules(modes(mode('halls', 'turn', [sleep(good(1))]), mode('caves', 'turn', [sleep(good(2))])))], heal: 1 },
  { says: 'the top rules set that has ways gives them all', sets: [rules(TOWN(4)), rules(modes(mode('moor', 'day', null)), 'marsh-rules')], heal: null },
  { says: "the camp of the settlement's way can be another's", sets: [rules(modes(mode('fen', 'day', [sleep(good(5))]), mode('streets', 'partOfDay', null, { camp: { sameAs: 'fen' } })))], heal: 5 },
  { says: "a camp that is another's, which is a third's, or nobody's, has no steps", sets: [rules(modes(mode('fen', 'day', null, { camp: { sameAs: 'moor' } }), mode('moor', 'day', [sleep(good(5))]), mode('streets', 'partOfDay', null, { camp: { sameAs: 'fen' } })))], heal: null },
  { says: "a way with no sleep step of its own does not take another way's", sets: [rules(modes(mode('fen', 'day', [sleep(good(5))]), mode('streets', 'partOfDay', [{ id: 'eat', name: 'Eat', kind: 'note' }])))], heal: null },
  {
    says: 'the sleep step is known by its id, or as a roll with the icon of rest; a watch and a check never are; the first that is in play counts',
    sets: [rules(modes(mode('streets', 'partOfDay', [
      { id: 'sleep', name: 'Watches', kind: 'watches', onGoodRest: good(1) }, { id: 'sleep', name: 'Night check', kind: 'check', onGoodRest: good(2) }, { id: 'eat', name: 'Eat', kind: 'roll', icon: 'rest', onGoodRest: good(3) },
      sleep(good(4), { onlyWithOption: 'fen-living:on' }), { id: 'doze', name: 'Doze', kind: 'roll', icon: 'rest', onGoodRest: good(6) }, sleep(good(7)),
    ])))],
    heal: 6,
  },
  { says: 'a sleep step behind an option, on', sets: [rules(modes(mode('streets', 'partOfDay', [{ id: 'Sleep', name: 'Rest', kind: 'note', option: ON, onGoodRest: good(4) }, sleep(good(7))])))], choices: { 'fen-living': 'on' }, heal: 4 },
];
