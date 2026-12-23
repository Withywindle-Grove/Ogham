// A carried item's spell-like powers with uses (loop 9a, RC-10 #988; sitting B, B2; 07 `items[].abilities`): read as a
// class's abilities are, and the words a screen reader hears of a pinned one's uses At hand (84-I1; lsc-6).
import { limited, type LimitedAbility } from './playState.ts';

/**
 * A carried item's powers with uses (loop 9a, RC-10 #988; sitting B, B2; 07 `items[].abilities {name, note, uses}`),
 * read as a class's abilities are (`uses` a count or `byLevel` at the holder's level, `per` when they come back), each
 * named "<item>: <power>" (84-I1's title), the name its pin and its spent uses are kept by, so it never meets a class
 * power of the same name. `items` are the lines the character carries, as their holder reads them: an item that starts
 * unidentified carries no `abilities` until the GM tells one (RC-10a), so it shows none. The same item carried twice
 * shows its power once. Pure.
 */
export function itemPowersOf(items: readonly { name: string; details: Record<string, unknown> }[], level: number): LimitedAbility[] {
  const seen = new Set<string>();
  return items.flatMap((item) =>
    limited(item.details.abilities, level, 'item').flatMap((power) => {
      const name = `${item.name.trim()}: ${power.name}`;
      if (seen.has(name)) return [];
      seen.add(name);
      return [{ ...power, name }];
    }),
  );
}

/**
 * What a pinned item power has left, in words (84-I1's "1 of 1 left today"): "today" for a day's uses, else when they
 * come back, as the trait row says it. Since lsc-6 the block shows embers and a screen reader hears these words after
 * the note ("Casts Unmake fear, 1 of 1 left today"; a comma for 84-I1's middle dot, words rule 11). Pure.
 */
export function itemPowerUsesWords(power: Pick<LimitedAbility, 'uses' | 'refill'>, spent: number): string {
  const left = power.uses - Math.min(power.uses, spent);
  const per = power.refill.trim();
  return `${left === 0 ? 'None' : left} of ${power.uses} left${per.toLowerCase() === 'day' ? ' today' : per ? `, back each ${per}` : ''}`;
}

/**
 * The Uses line of an ability's pop-up (72-B2; FX2-9): "1 of 3 left today", the item power's words; where the pack does
 * not say when they come back, who does. Pure.
 */
export function abilityUsesLine(ability: Pick<LimitedAbility, 'uses' | 'refill'>, spent: number): string {
  const words = itemPowerUsesWords(ability, spent);
  return ability.refill.trim() ? words : `${words}. Your GM says when they come back.`;
}

