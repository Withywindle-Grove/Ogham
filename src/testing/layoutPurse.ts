// The Purse's world on the layout page and in its tests (#1880; page 100, 100-P14, P15, Q14, Q15), on the P1-like
// character's own campaign (`?new=player&p1=…&purse=…`): the setting's coins, what the character has of each, and who
// coin can go to (two characters, a hireling, an animal companion, a dead character, the Party Stash).
//   &purse=1       three coins, each with its metal, 12, 30 and none;
//   &purse=four    four coins, the fourth pale;
//   &purse=one     one coin, 999 of it;
//   &purse=copper  one coin, of copper;
//   &purse=plain   three coins of no metal, none held;
//   &purse=dull    the same coins, 12 of the largest held;
//   &purse=messy   four coins with long names, 0, 999, 12,480 and the most a purse holds, and a coin the setting dropped.
// Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const crown = { key: 'crown', label: 'crowns', unitName: 'crown', pluralName: 'crowns', valueInBase: 96, metal: 'gold' };
const heron = { key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons', valueInBase: 8, metal: 'silver' };
const bit = { key: 'bit', label: 'bits', unitName: 'bit', pluralName: 'bits', valueInBase: 1, metal: 'copper' };
const moon = { key: 'moon', label: 'moons', unitName: 'moon', pluralName: 'moons', valueInBase: 384, metal: 'pale' };
const plain = ({ key, label, unitName, pluralName, valueInBase }: typeof crown) => ({ key, label, unitName, pluralName, valueInBase });

const PURSES = {
  '1': { currency: [crown, heron, bit], coins: { crown: 12, heron: 30 } },
  four: { currency: [moon, crown, heron, bit], coins: { moon: 2, crown: 12, heron: 30 } },
  one: { currency: [heron], coins: { heron: 999 } },
  copper: { currency: [bit], coins: { bit: 40 } },
  plain: { currency: [crown, heron, bit].map(plain), coins: {} },
  dull: { currency: [crown, heron, bit].map(plain), coins: { crown: 12 } },
  messy: {
    currency: [
      { key: 'moon', label: 'moon-silver crowns of the Old Causeway', valueInBase: 1000, metal: 'pale' },
      { key: 'mark', label: 'heron marks', valueInBase: 100, metal: 'silver' },
      { key: 'reed', label: 'reed-bits', valueInBase: 10, metal: 'copper' },
      { key: 'token', label: 'lantern tokens', valueInBase: 1 },
    ],
    coins: { moon: 12_480, mark: 999_999_999, token: 999, chit: 7 },
  },
};
export type PurseFlag = keyof typeof PURSES;
export const isPurseFlag = (flag: string | null): flag is PurseFlag => flag !== null && Object.hasOwn(PURSES, flag);

export function addPurse(world: FakeWorld, { actor, flag }: { actor: string; flag: PurseFlag }): void {
  const { currency, coins } = PURSES[flag];
  for (const entry of world.tables.library_entries) {
    if (entry.kind === 'rulesSet' && String(entry.pack_id).startsWith('pack-p1-')) (entry.data as Record<string, unknown>).currency = currency;
  }
  const own = world.tables.actors.find((a) => a.id === actor)!;
  const beside = (id: string, name: string, more: Record<string, unknown> = {}) => {
    world.tables.actors.push({ ...own, id, name, status: 'active', ...more });
    world.tables.purses.push({ id: `purse-${id}`, campaign_id: own.campaign_id, actor_id: id, location_id: null, coins: {}, version: 1 });
  };
  beside('actor-wren', 'Wren');
  beside('actor-ash', flag === 'messy' ? 'Ashlinde of the Seven Drowned Cairns' : 'Ash');
  beside('actor-osk', 'Osk', { status: 'dead' });
  beside('actor-tam', 'Tam', { kind: 'hireling' });
  beside('actor-mutt', 'Mutt', { kind: 'animal' });
  const purse = world.tables.purses.find((p) => p.actor_id === actor);
  if (purse) purse.coins = { ...coins };
  else world.tables.purses.push({ id: 'purse-p1', campaign_id: own.campaign_id, actor_id: actor, location_id: null, coins: { ...coins }, version: 1 });
}
