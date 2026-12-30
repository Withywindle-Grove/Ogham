// The stand-in database's XP gift and cast (#2030), like public.give_xp and public.cast_spell in
// …_db_2030_xp_and_spells_once.sql: the same request sent again changes nothing and answers as before. The
// real database's test: supabase/tests/db-2030-xp-and-spells-once.test.ts. Invented content.
import { describe, expect, it } from 'vitest';
import { taggedDb } from '../core/eventTags.ts';
import { createFakeDb } from './fakeDb.ts';

const world = () => {
  const stand = createFakeDb();
  const gm = stand.addPerson('gm@echo.example', 'Priya');
  const campaign = stand.addCampaign('The Late Echo', gm);
  const wren = stand.addCharacter(campaign, 'Wren', { ownerId: gm });
  const odo = stand.addCharacter(campaign, 'Odo', { ownerId: gm });
  const xp = (id: string) => (stand.tables.actors.find((a) => a.id === id)!.classes as { xp: number }[])[0]!.xp;
  for (const id of [wren, odo]) Object.assign(stand.tables.actors.find((a) => a.id === id)!, { classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  stand.signInAs(gm);
  const send = async (requestId: string, type: string, name: string, args: Record<string, unknown>) => {
    const { data, error } = await taggedDb(stand.db, { type, level: 'simple', requestId }).rpc(name as never, args as never);
    if (error) throw new Error((error as { message: string }).message);
    return data as unknown;
  };
  return { stand, campaign, wren, odo, xp, send };
};

describe("the stand-in's repeats", () => {
  // Purpose: a gift of XP sent again raises nobody again and names every character, one who gained nothing included.
  it('a gift of XP under one request id is given once; under two, twice', async () => {
    const { campaign, wren, odo, xp, send } = world();
    const give = (requestId: string) => send(requestId, 'xp.give', 'give_xp', { campaign, gives: [{ actor: odo, gains: [0] }, { actor: wren, gains: [25] }] });
    expect(await give('request-1')).toEqual([odo, wren]);
    expect(await give('request-1')).toEqual([odo, wren]);
    expect([xp(wren), xp(odo)]).toEqual([25, 0]);
    await give('request-2');
    expect(xp(wren)).toBe(50);
  });

  // Purpose: a cast sent again counts no second casting, though more are left.
  it('a cast under one request id counts once; under two, twice', async () => {
    const { stand, campaign, wren, send } = world();
    stand.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [1, 2, 3].map(() => ({ spell: 'mire-lamp', level: 1 })), chosen: null, spells_cast: {} });
    const cast = (requestId: string) => send(requestId, 'character.castSpell', 'cast_spell', { actor: wren, spell: 'mire-lamp', spell_level: 1, change: 1 });
    expect(await cast('request-1')).toEqual({ '1:mire-lamp': 1 });
    expect(await cast('request-1')).toEqual({ '1:mire-lamp': 1 });
    expect(await cast('request-2')).toEqual({ '1:mire-lamp': 2 });
  });
});
