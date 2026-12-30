// The name a send, a gift outside the party and Destroy store (#2073): the database takes 1 to 200 characters
// (public.give_find, public.give_treasure_outside, public.destroy_treasure) and refuses the whole change for a longer one.
import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { giveFind } from './findSend.ts';
import { destroyTreasure, giveOutside, storedName } from './hoardUnits.ts';

const LONG = 'a lock of hair '.repeat(20);

describe('a thing’s words as a stored name', () => {
  // Purpose: 200 characters at most, counted as the database counts them, with no blank at either end once cut.
  it('cuts at 200 characters and leaves no blank at the end', () => {
    expect(storedName('  Moon stone ')).toBe('Moon stone');
    expect(storedName(`${'x'.repeat(199)} and more`)).toBe('x'.repeat(199));
    expect([...storedName('🜁'.repeat(300))]).toHaveLength(200);
  });

  // Purpose: each of the three changes sends the cut name, so a long line never stops it; a thing the setting has goes by
  // its entry, as before.
  it('is what a send, a gift outside the party and Destroy give the database', async () => {
    const asked: Record<string, unknown>[] = [];
    const db = { rpc: (_name: string, args: Record<string, unknown>) => (asked.push(args), Promise.resolve({ data: { id: 'gone' }, error: null })) } as unknown as Db;
    const gm = {} as CurrentUser;
    const at = { campaignId: 'c', placeId: 'shed' };
    const units = { key: 'held:mother-sedge:holds-1', qty: 1, of: 1 };
    await giveFind.run(db, gm, { ...at, to: null, things: [{ name: LONG, qty: 1 }, { libraryEntryId: 'opal', qty: 2 }], coins: {}, rows: [units] });
    await giveOutside.run(db, gm, { ...at, to: 'Old Marrow', units: [units], name: LONG });
    await destroyTreasure.run(db, gm, { ...at, units, name: LONG });
    expect(asked.map((a) => a.things ?? a.thing_name)).toEqual([[{ name: storedName(LONG), qty: 1 }, { libraryEntryId: 'opal', qty: 2 }], storedName(LONG), storedName(LONG)]);
  });
});
