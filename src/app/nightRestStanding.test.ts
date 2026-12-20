// The rest's read of the patron's standing (MP-2 #990; restLoad.ts), on the stand-in database. Invented names only
// (hard rule 2): Brother Aldo's patron withholds his level 2 prayers; Wenna Rook has no standing. Purpose, a plain
// sentence: the rest's read gives each character their standing, a row as stored and none as favoured, whoever the
// GM reads it for. (The prompt's own use of it is in NightRest.test.tsx.)
import { describe, expect, it } from 'vitest';
import { standingCut } from '../modules/characters/memorisePray.ts';
import { loadRestActors } from '../modules/characters/restLoad.ts';
import { createFakeDb } from '../testing/fakeDb.ts';

describe("the rest's read gives each character's standing (MP-2)", () => {
  it('a row as stored, none as favoured', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const aldo = world.addCharacter(campaign, 'Brother Aldo', { approval: 'approved' });
    const wenna = world.addCharacter(campaign, 'Wenna Rook', { approval: 'approved' });
    world.tables.patron_standings.push({ actor_id: aldo, campaign_id: campaign, favoured: false, since: 60, rolls: 1, spells_a_day: [{ level: 2, count: 0 }], other: null, why: null, atone: null });
    world.signInAs(gm);
    const actors = await loadRestActors(world.db, [aldo, wenna]);
    expect(actors?.map((a) => [a.name, a.standing.favoured, a.standing.rolls, standingCut(a.standing)])).toEqual([
      ['Brother Aldo', false, 1, [{ level: 2, count: 0 }]],
      ['Wenna Rook', true, null, []],
    ]);
  });
});
