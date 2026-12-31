// The stand-in's copy of the starting coin (#2628): paid into the purse when a character becomes approved, once, and taken
// back by the Undo of the approval. Held to the database by src/testing/scenarios/startingCoin.scenario.ts.
// mirrors: private.starting_coin_left from 20270102001530_fix_2628_starting_coin.sql
// mirrors: private.pay_starting_coin from 20270102001530_fix_2628_starting_coin.sql
import { coinsOf } from '../../modules/characters/startingGear.ts';

type Row = Record<string, unknown>;
type Coins = Record<string, number>;
type Changed = { coins: Row } | { refusal: unknown };

const PAID = 'character.startingCoin';
const MOST = 999_999_999;
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MOST ? value : 0);
const isName = (value: unknown): value is string => typeof value === 'string' && value.length >= 1 && value.length <= 40 && value.trim() === value;

/** private.starting_coin_left: what a creation record leaves, by coin name. */
export function startingCoinLeft(record: unknown, rulesSets: readonly Row[]): Coins {
  if (!isRow(record)) return {};
  const said = isRow(record.moneyCoin) ? record.moneyCoin : {};
  // A part that is there and that the app can't have written pays nothing.
  const odd = (value: unknown, least = 0) => typeof value === 'number' && (!Number.isInteger(value) || value < least);
  if ((typeof said.key === 'string' && !isName(said.key)) || odd(said.valueInBase, 1) || odd(record.startingMoney) || odd(record.spentBase)) return {};
  if (Number(said.valueInBase ?? 0) > MOST || Number(record.startingMoney ?? 0) > MOST) return {};
  const unit = { key: isName(said.key) ? said.key : 'gp', worth: whole(said.valueInBase) || 1 };
  const picks = isRow(record.traitMoney) ? Object.values(record.traitMoney).reduce<number>((sum, n) => sum + whole(n), 0) : 0;
  let left = (whole(record.startingMoney) + picks) * unit.worth - (typeof record.spentBase === 'number' ? record.spentBase : 0);
  if (left <= 0) return {};
  const coins = left % unit.worth === 0 ? [] : coinsOf(rulesSets).filter((c) => isName(c.key));
  if (coins.length === 0) {
    const n = Math.min(Math.floor(left / unit.worth), MOST);
    return n > 0 ? { [unit.key]: n } : {};
  }
  const paid: Coins = {};
  for (const coin of coins.filter((c) => c.valueInBase <= unit.worth)) {
    const n = Math.min(Math.floor(left / coin.valueInBase), MOST);
    if (n < 1 || coin.key in paid) continue;
    paid[coin.key] = n;
    left -= n * coin.valueInBase;
  }
  return paid;
}

export function startingCoin<Tag extends { requestId: string; type: string } | null>(parts: {
  events(): readonly Row[];
  purseOf(campaign: unknown, actor: unknown): Row | undefined;
  rulesSets(campaign: unknown): readonly Row[];
  /** private.change_purse, checked before anything is written. */
  changed(purse: Row, coins: Coins, sign: 1 | -1): Changed;
  write(purse: Row, coins: Row, tag: Tag, reverting?: Row): void;
}) {
  /** The payment that stands on this character's purse, and what it added. */
  const standing = (purse: Row) => {
    const events = parts.events();
    const line = events.filter((e) => e.type === PAID && e.target_id === purse.id && !e.reverts_event_id && !events.some((r) => r.reverts_event_id === e.id)).at(-1);
    if (!line) return null;
    const held = (side: unknown) => ((side as Row).coins ?? {}) as Coins;
    const added = Object.entries(held(line.after)).map(([key, n]) => [key, n - (held(line.before)[key] ?? 0)] as const);
    const coins = Object.fromEntries(added.filter(([, n]) => n > 0));
    // Coin of a kind it paid that left the purse since, by a line that stands.
    const left = events.some(
      (e) =>
        e.target_table === 'purses' && e.target_id === purse.id && Number(e.seq) > Number(line.seq) && !e.reverts_event_id &&
        !events.some((r) => r.reverts_event_id === e.id) &&
        Object.keys(coins).some((key) => (held(e.after)[key] ?? 0) < (held(e.before)[key] ?? 0)),
    );
    return { line, coins, left };
  };
  return {
    /** The trigger pay_starting_coin: after a character's own log line. */
    follows(before: Row, after: Row, tag: Tag, reverting?: Row): void {
      if (after.kind !== 'pc' || before.approval === after.approval || (before.approval !== 'approved' && after.approval !== 'approved')) return;
      if (after.approval !== 'approved' && !reverting) return;
      const purse = parts.purseOf(after.campaign_id, after.id);
      if (!purse) return;
      const paid = standing(purse);
      const own = (type: string) => (tag ? { ...tag, type, requestId: crypto.randomUUID() } : tag);
      if (after.approval !== 'approved') {
        const back = paid && parts.changed(purse, paid.coins, -1);
        if (back && 'coins' in back) parts.write(purse, back.coins, own('event.undo'), paid.line);
        return;
      }
      const coins = paid ? {} : startingCoinLeft(after.creation, parts.rulesSets(after.campaign_id));
      const into = Object.keys(coins).length > 0 ? parts.changed(purse, coins, 1) : null;
      if (into && 'coins' in into) parts.write(purse, into.coins, own(PAID));
    },
    /** Whether an Undo of these changes ends an approval whose coin has left the purse since, in part or whole. */
    gone(changes: readonly Row[]): boolean {
      return changes.some((e) => {
        if (e.target_table !== 'actors' || (e.after as Row | null)?.approval !== 'approved' || !e.before) return false;
        const purse = parts.purseOf(e.campaign_id, e.target_id);
        const paid = purse && standing(purse);
        return !!paid && (paid.left || 'refusal' in parts.changed(purse, paid.coins, -1));
      });
    },
  };
}
