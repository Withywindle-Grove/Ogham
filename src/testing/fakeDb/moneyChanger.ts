// The stand-in's copy of a town's money changer (#2266; …_town_2266_money_changer.sql): what there is to do, its fee, the
// two reads of it, and a change of coins. The sum is the app's own (`changeSum`), which src/testing/changeCoinsCases.ts
// holds the database to. Held to the database by townChange.scenario.ts and townChangeHidden.scenario.ts
// (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.money_changer from 20270102001810_town_2266_money_changer.sql
// mirrors: public.money_changer_for_players from 20270102001810_town_2266_money_changer.sql
// mirrors: public.money_changer_for_gm from 20270102001810_town_2266_money_changer.sql
// mirrors: public.change_coins_in_town from 20270102001810_town_2266_money_changer.sql
import { changeSum } from '../../modules/requests/moneyChanger.ts';
import type { TownService } from '../../modules/expedition/town.ts';
import { isObject } from './inventory.ts';

type Row = Record<string, unknown>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };
const no = (message: string, code = 'P0001', detail?: Row): Result => ({ data: null, error: { message, code, ...(detail ? { details: JSON.stringify(detail) } : {}) } });
const DENIED = no("You don't have permission to do that.", '42501');

export interface MoneyChangerParts<Tag> {
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  /** The same request changed this purse before (private.repeated_request). */
  repeated(tag: Tag, id: unknown): boolean;
  /** private.group_read_as, for one of this reader's own characters in play: undefined for any other. */
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  /** private.town_where, private.town_names_to, private.town_services and private.coin_changing. */
  whereOf(campaign: unknown, actor: unknown): { town: Row; spot: string | null } | null;
  namesTo(town: Row, reader: unknown): Row[];
  servicesOf(town: Row): (TownService & { shown: boolean })[];
  coinChanging(campaign: unknown): boolean;
  worthsOf(campaign: unknown): ReadonlyMap<string, number>;
  /** private.begin_coin_action's own refusal: a request with no id. */
  untagged(tag: Tag): Result | null;
  purseOf(campaign: unknown, actor: unknown): Row | undefined;
  writePurse(purse: Row, coins: Coins, tag: Tag, reason: string): void;
}

export function moneyChangers<Tag>(tables: Record<string, Row[]>, parts: MoneyChangerParts<Tag>) {
  /** private.money_changer. */
  const changerOf = (town: Row, key: unknown): { changing: boolean; fee: number; fee_from_pack: boolean } | null => {
    if (!town.settlement && !town.safety) return null;
    const service = parts.servicesOf(town).find((s) => `service:${s.id}` === key && s.kind === 'change');
    if (!service) return null;
    const set = tables.town_shop_marks!.find((m) => m.campaign_id === town.campaign_id && m.town_id === town.id && m.shop === key && m.what === 'fee' && !m.undone)?.value;
    return { changing: parts.coinChanging(town.campaign_id), fee: service.fee?.share ?? Number(set ?? 0), fee_from_pack: !!service.fee };
  };
  const openTo = (town: Row, reader: unknown, key: unknown) => parts.namesTo(town, reader).find((n) => n.entry_key === key && n.listed && n.service);
  const worths = (campaign: unknown) => Object.fromEntries(parts.worthsOf(campaign));

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    money_changer_for_players: ({ campaign, who, entry_key, as_player }) => {
      const reader = parts.readerOf(campaign, who, as_player);
      const town = reader === undefined ? undefined : parts.whereOf(campaign, who)?.town;
      const open = town && openTo(town, reader, entry_key);
      const here = open && changerOf(town, entry_key);
      if (!here) return { data: null, error: null };
      return { data: { name: open.name, changing: here.changing, fee: here.changing ? here.fee : 0, worths: here.changing ? worths(campaign) : {} }, error: null };
    },

    money_changer_for_gm: ({ campaign, town, entry_key }) => {
      const at = parts.isGm(campaign) ? tables.places!.find((p) => p.id === town && p.campaign_id === campaign && !p.undone) : undefined;
      const here = at && changerOf(at, entry_key);
      return { data: here ? { ...here, worths: worths(campaign) } : null, error: null };
    },

    change_coins_in_town: ({ campaign, actor, entry_key, coin, how_many, into_coin, seen }, tag) => {
      const gm = parts.isGm(campaign);
      const who = tables.actors!.find(
        (a) => a.id === actor && a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' &&
          (gm || ((a.owner_type ?? 'user') === 'user' && a.owner_user_id === parts.me())),
      );
      const purse = who && parts.isMember(campaign) ? parts.purseOf(campaign, actor) : undefined;
      if (!purse) return DENIED;
      if (parts.repeated(tag, purse.id)) return { data: purse.id, error: null };
      const count = Number(how_many);
      if (!Number.isInteger(how_many) || count < 1 || count > 999_999_999) return no('Say how many: a whole number, 1 or more.', '22023');

      const town = parts.whereOf(campaign, actor)?.town;
      const here = town && (gm || openTo(town, parts.me(), entry_key)) ? changerOf(town, entry_key) : null;
      if (!here?.changing) return no('Nobody changes coins there.');
      const from = String(coin);
      const sum = changeSum(worths(campaign), from, count, String(into_coin), here.fee);
      if ('no' in sum) return no({ coin: "Those coins can't be changed.", small: 'That is too little to change into that coin.', rest: 'No coins make the rest of that. Change another number.' }[sum.no]);
      const same = (a: Coins, b: unknown) => isObject(b) && Object.keys({ ...a, ...b }).every((key) => a[key] === b[key]);
      const read = isObject(seen) ? seen : {};
      if (!same(sum.fee, read.fee) || !same(sum.get, read.get)) return no('The fee is different now. No coins were changed.', 'GR426', { share: here.fee, fee: sum.fee, get: sum.get });

      const held = (purse.coins ?? {}) as Coins;
      const name = String(who!.name);
      const has = held[from] ?? 0;
      if (has < count) return no(`${name} has ${has} ${from}.`, 'GR422', { name, coin: from, has });
      const left = Object.fromEntries(
        [...new Set([...Object.keys(held), ...Object.keys(sum.get)])].map((key) => [key, (held[key] ?? 0) - (key === from ? count : 0) + (sum.get[key] ?? 0)] as const).filter(([, n]) => n > 0),
      );
      const full = Object.keys(left).filter((key) => left[key]! > 999_999_999).sort()[0];
      if (full) return no(`${name} can't hold more than 999,999,999 ${full}.`, 'GR423', { name, coin: full, most: 999_999_999 });
      const untagged = parts.untagged(tag);
      if (untagged) return untagged;
      parts.writePurse(purse, left, tag, JSON.stringify({ changed: { ...sum, who: actor } }));
      return { data: purse.id, error: null };
    },
  };
  return { rpcs, changerOf };
}
