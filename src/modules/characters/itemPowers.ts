// A carried item's spell-like powers with uses (loop 9a, RC-10 #988; sitting B, B2; 07 `items[].abilities`): read as a
// class's abilities are, and the words a screen reader hears on a pinned one's line At hand (84-I1; lsc-6).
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
 * What is left of a pinned item power, in words, after its note on its line At hand (84-I1; a comma for its middle
 * dot, words rule 11): "1 of 1 left today" for a day's uses, else when they come back ("2 of 3 left, back each rest"),
 * as the trait row's name says it. Since lsc-6 the line shows embers and a screen reader alone hears these. Pure.
 */
export function itemPowerLeft(power: Pick<LimitedAbility, 'uses' | 'refill'>, spent: number): string {
  const left = power.uses - Math.min(power.uses, spent);
  const per = power.refill.trim();
  return `${left === 0 ? 'None' : left} of ${power.uses} left${per.toLowerCase() === 'day' ? ' today' : per ? `, back each ${per}` : ''}`;
}
