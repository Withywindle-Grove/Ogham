// A command that reads its answered row just before it writes (FX3-15) never writes when that read fails (cs-22; FX3
// review, nit 2): a change that landed with no row would have no toast Undo. The three such commands, each from its
// case in the generic test (answeredRows.test.ts), with the read's table failing. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { rowWorld, type RowCase } from '../answeredRows.ts';
import { CAMP_TRAVEL_GROUP_ROW_CASES } from './campTravelGroups.ts';
import { INVENTORY_ROW_CASES } from './inventory.ts';
import { PLACE_ROW_CASES } from './places.ts';

const registry = createAppRegistry();
const caseOf = (cases: RowCase[], name: string) => cases.find((c) => c.command.name === name)!;

const READS = [
  { c: caseOf(INVENTORY_ROW_CASES, 'stock.reset'), table: 'shop_stock' },
  { c: caseOf(CAMP_TRAVEL_GROUP_ROW_CASES, 'party.joinUp'), table: 'party_group_members' },
  { c: caseOf(PLACE_ROW_CASES, 'place.hideAll'), table: 'piece_shows' },
] as const;

describe('a failed read before the write writes nothing (FX3 review, nit 2)', () => {
  // Purpose: when the row a command's Undo will need can't be read, the GM is told it didn't work and nothing changes,
  // rather than a change that lands with no Undo.
  it.each(READS.map((r) => [r.c.command.name, r] as const))('%s: refused, and no event written', async (_name, { c, table }) => {
    const w = rowWorld();
    const user = c.who === 'gm' ? w.gm : w.player;
    w.fake.signInAs(user.id);
    const input = c.input(w) as never;
    const before = w.fake.tables.events.length;
    w.fake.failTable(table, 'The connection dropped.');
    const result = await runCommand(registry, w.fake.db, user, c.command, input);
    expect(result.ok).toBe(false);
    w.fake.failTable(table, null);
    expect(w.fake.tables.events.slice(before).filter((e) => e.type === c.command.name)).toEqual([]);
  });
});
