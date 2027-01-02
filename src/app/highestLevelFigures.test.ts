// The highest level in the figures that the sheets, Experience and the share-out read (#2635; clw-3, clw-5), over an
// invented setting. Purposes, in plain words:
//   1. At a kindred's limit the sheets' table holds no row above it, the whole table stays beside it, and the line says it.
//   2. A kindred's table that names the class by its id from before a rename still sets the limit, for a character that
//      holds the new id or the old one.
//   3. The share-out keeps the whole table: its one-level cap counts the level after next, also near a kindred's limit.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { characterFigures } from './fromSetting.ts';
import { loadSharePeople } from './shareXp.ts';

const LEVELS = [7, 8, 9, 10].map((level) => ({ level, xp: level * 1000 }));
const setting = settingOfEntries([
  entryOf('class', { id: 'lamp-warden', name: 'Lamp Warden', replaces: ['lantern-warden'], maxLevel: 10, xpTableId: 'warden-xp' }),
  entryOf('xpTable', { id: 'warden-xp', name: 'Warden XP', levels: LEVELS }),
  entryOf('race', { id: 'bog-folk', name: 'Bog folk', classMaxLevels: { 'lantern-warden': 8 } }),
]);
const figuresOf = (classRef: string) => characterFigures(setting, { level: 8, fields: {}, creation: null, classRef, raceRef: 'bog-folk' }, []).explaining;
const levelsOf = (table: unknown) => (table as { levels: { level: number }[] }).levels.map((r) => r.level);

describe('the highest level in a character’s figures', () => {
  // Purposes 1 and 2.
  it.each(['lamp-warden', 'lantern-warden'])('cuts the sheets’ table at the kindred’s limit (class id %s)', (classRef) => {
    const explaining = figuresOf(classRef);
    expect(explaining.highest?.words).toBe('Level 8 is the highest for a Bog folk Lamp Warden.');
    expect(levelsOf(explaining.xpTable)).toEqual([7, 8]);
    expect(levelsOf(explaining.wholeXpTable)).toEqual([7, 8, 9, 10]);
  });

  // Purpose 3.
  it('leaves the share-out its whole table', async () => {
    const fake = createFakeDb();
    const gm = fake.addPerson('gm@example.test');
    const camp = fake.addCampaign('The Reed Marches', gm);
    const wren = fake.addCharacter(camp, 'Wren', { ownerId: gm });
    Object.assign(fake.tables.actors.find((a) => a.id === wren)!, { level: 7, race_ref: 'bog-folk', classes: [{ classRef: 'lamp-warden', level: 7, xp: 7000 }] });
    fake.signInAs(gm);
    const folk = await loadSharePeople(fake.db as unknown as Db, camp, setting, [wren]);
    expect(folk?.[0]).toMatchObject({ level: 7, highest: { level: 8 }, xpLevels: LEVELS });
  });
});
