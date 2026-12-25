// Moving a character field (#1606): each field written is one of the GM's 120 writes a minute, so a move writes only the
// fields whose place changes. On the stand-in database. Invented content only.
import { beforeEach, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { createField, loadFieldDefinitions, reorderFields } from './fields.ts';

const registry = createAppRegistry();
let world: FakeWorld;
let campaign: string;
let user: CurrentUser;

const labels = async () => (await loadFieldDefinitions(world.db, campaign))!.map((field) => field.label);
/** Moves the field in one place to another, as the fields' screen sends it, and counts the rows written. */
async function move(from: number, to: number): Promise<number> {
  const ids = (await loadFieldDefinitions(world.db, campaign))!.map((field) => field.id);
  ids.splice(to, 0, ...ids.splice(from, 1));
  let writes = 0;
  const open = world.db.from.bind(world.db);
  const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: 'field_definitions') => {
    const query = open(table);
    const update = query.update.bind(query);
    query.update = ((...args: Parameters<typeof update>) => {
      writes += 1;
      return update(...args);
    }) as typeof query.update;
    return query;
  }) as typeof world.db.from);
  expect(await runCommand(registry, world.db, user, reorderFields, { campaignId: campaign, ids })).toMatchObject({ ok: true });
  spy.mockRestore();
  return writes;
}

beforeEach(async () => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaign]: 'gm' } };
  for (const label of ['Might', 'Path', 'Motto', 'Tale', 'Oath', 'Lantern']) {
    expect(await runCommand(registry, world.db, user, createField, { campaignId: campaign, label, type: 'text' })).toMatchObject({ ok: true });
  }
});

// Purpose: a move past one neighbour writes two rows however many fields there are, so a GM who sorts a long list of
// fields never reaches the write limit halfway and leaves the order half stored.
it('writes only the fields whose place changes', async () => {
  expect(await move(1, 2)).toBe(2);
  expect(await labels()).toEqual(['Might', 'Motto', 'Path', 'Tale', 'Oath', 'Lantern']);
  expect(await move(5, 3)).toBe(3);
  expect(await labels()).toEqual(['Might', 'Motto', 'Path', 'Lantern', 'Tale', 'Oath']);
  expect(await move(4, 4)).toBe(0);
});
