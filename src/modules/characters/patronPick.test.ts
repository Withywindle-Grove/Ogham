// character.pickPatron and its Undo on the stand-in database, and what the app sends (#2681;
// design/rulings/pick-a-circle-in-play-2026-12-30.md). Every name is invented. Purposes stand over each test.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { ResolvedEntry } from '../library/stack.ts';
import type { CharacterRef } from './commands.ts';
import { garbEntries, openToCharacter, pickPatron, sendPick, undoPickPatron } from './patronPick.ts';
import { patronsFor } from './patrons.ts';

const registry = createAppRegistry();
const CLASS = { id: 'reed-singer', name: 'Reed singer', progression: [{ level: 1, spellSlots: [1, 0] }, { level: 3, spellSlots: [2, 1] }] };
const OMBREY = {
  id: 'circle-ombrey',
  name: 'Circle Ombrey',
  followers: { classes: ['reed-singer'], alignments: ['Neutral'] },
  holyGarb: [{ atSpellLevel: 0, text: 'A dusk hood', itemIds: ['dusk-hood'] }, { atSpellLevel: 3, text: 'A moth cloak', itemIds: ['moth-cloak'] }],
};
const FARROW = { id: 'circle-farrow', name: 'Circle Farrow', followers: { classes: ['reed-singer'], alignments: ['Lawful'] } };

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let player: CurrentUser;
let wren: CharacterRef;
const row = () => world.tables.actors.find((a) => a.id === wren.id)!;
const pack = () => world.tables.inventory_lines.filter((l) => l.actor_id === wren.id);
const pick = (user: CurrentUser, garb: string[] = ['entry-dusk-hood'], patronId = 'circle-ombrey') => runCommand(registry, world.db, user, pickPatron, { character: wren, patronId, garb });
const undo = (user: CurrentUser, author = user) => runCommand(registry, world.db, user, undoPickPatron, { campaignId: campaign, characterId: wren.id, authorUserId: author.id });

beforeEach(() => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.addMember(campaign, me, 'player');
  const id = world.addCharacter(campaign, 'Wren', { ownerId: me });
  wren = { id, campaignId: campaign, ownerType: 'user', ownerUserId: me, approval: 'approved', archived: false };
  Object.assign(row(), { level: 3, classes: [{ classRef: 'reed-singer', level: 3, xp: 0 }], creation: { scores: { STR: 9 } } });
  world.tables.packs.push({ id: 'pack-dusk', owner_user_id: gmId, campaign_id: null, name: 'Dusk', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-12-31T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-dusk', campaign_id: campaign, pack_id: 'pack-dusk', pack_name: 'Dusk', option_choices: {}, overrides: {}, priority: 1 });
  for (const [kind, data] of [['class', CLASS], ['patron', OMBREY], ['patron', FARROW], ['item', { id: 'dusk-hood', name: 'Dusk hood' }], ['item', { id: 'moth-cloak', name: 'Moth cloak' }]] as const)
    world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-dusk', pack_entry_id: data.id, kind, name: data.name, data });
  gm = { id: gmId, roles: { [campaign]: 'gm' } };
  player = { id: me, roles: { [campaign]: 'player' } };
  world.signInAs(me);
});

describe('character.pickPatron', () => {
  // Purpose (pcp-3, pcp-5, pcp-7): the player's own pick stands at once with its garb, and their Undo takes both back.
  it('puts the patron and its garb on the character, and the Undo takes both out', async () => {
    expect(await pick(player)).toMatchObject({ ok: true });
    expect(pack()).toMatchObject([{ name: 'Dusk hood', qty: 1, how_got: 'found' }]);
    expect(row().creation).toEqual({
      scores: { STR: 9 },
      patron: { id: 'circle-ombrey', name: 'Circle Ombrey' },
      patronGarb: { patron: 'circle-ombrey', items: ['dusk-hood'], lines: [{ id: pack()[0]!.id, qty: 1 }] },
    });
    expect(await pick(player)).toMatchObject({ ok: false, message: 'That was picked already.' });
    expect(await undo(player)).toMatchObject({ ok: true });
    expect(row().creation).toEqual({ scores: { STR: 9 } });
    expect(pack()).toEqual([]);
    expect(await undo(player)).toMatchObject({ ok: false, message: 'That was already undone.' });
  });

  // Purpose: garb of a tier not reached is not free, and garb in use holds the Undo.
  it('gives only the garb reached, and keeps it once used', async () => {
    expect(await pick(player, ['entry-moth-cloak'])).toMatchObject({ ok: false, message: "That garb isn't given with it." });
    expect(row().creation).toEqual({ scores: { STR: 9 } });
    await pick(player);
    Object.assign(pack()[0]!, { equipped: true, version: 2 });
    expect(await undo(player)).toMatchObject({ ok: false, message: "The garb has been used since, so this can't be undone." });
    expect(pack()).toHaveLength(1);
  });

  // Purpose (review of #2681, 1): a save in creation that a device named as a pick is no pick in play, so its Undo never
  // takes off the patron that the GM approved.
  it('never undoes a patron that creation gave', async () => {
    const line = (seq: number, before: unknown, after: unknown) =>
      world.tables.events.push({ id: `forged-${seq}`, seq, campaign_id: campaign, type: 'character.pickPatron', target_table: 'actors', target_id: wren.id, actor_user_id: player.id, before, after, reverts_event_id: null, request_id: null });
    const made = { scores: { STR: 9 }, patron: { id: 'circle-ombrey', name: 'Circle Ombrey' } };
    line(-3, { creation: { scores: { STR: 9 } } }, { creation: made });
    line(-2, { approval: 'pending' }, { approval: 'approved' });
    line(-1, { creation: made }, { creation: { ...made, traitSpells: {} } });
    row().creation = made;
    expect(await undo(player)).toMatchObject({ ok: false, message: 'That was already undone.' });
    expect(row().creation).toEqual(made);
  });

  // Purpose (pcp-3): the GM picks for the player too, and only the GM undoes that; before approval it is creation's pick.
  it("is the player's or the GM's, for a character in play", async () => {
    world.signInAs(gm.id);
    expect(await pick(gm)).toMatchObject({ ok: true });
    world.signInAs(player.id);
    expect(await undo(player, gm)).toMatchObject({ ok: false, reason: 'not-allowed' });
    for (const change of [{ approval: 'pending' as const }, { archived: true }, { dead: true }])
      expect(await runCommand(registry, world.db, player, pickPatron, { character: { ...wren, ...change }, patronId: 'circle-farrow', garb: [] })).toMatchObject({ ok: false, reason: 'not-allowed' });
  });
});

describe('what the app offers and sends', () => {
  const offered = patronsFor([OMBREY, FARROW].map((data) => ({ packEntryId: data.id, name: data.name, data })), 'reed-singer');
  const fits = (alignment: string) => openToCharacter(offered, alignment, ['Lawful', 'Neutral']).map((o) => [o.patron.id, o.fit]);

  // Purpose (pcp-4): one whose followers can't have the character's alignment is closed; with no alignment none is.
  it("closes a patron that doesn't take the character's own alignment", () => {
    expect(fits('neutral')).toEqual([['circle-ombrey', 'ok'], ['circle-farrow', 'closed']]);
    expect(fits('')).toEqual([['circle-ombrey', 'ok'], ['circle-farrow', 'ok']]);
  });

  const items = [
    { kind: 'item', packEntryId: 'dusk-hood', entryId: 'a', name: 'Dusk hood', data: {} },
    { kind: 'item', packEntryId: 'new-lamp', entryId: 'b', name: 'Lamp', data: { replaces: ['old-lamp'] } },
  ] as unknown as ResolvedEntry[];
  // Purpose: an item two tiers name is sent once, and one that is not on this device is left out.
  it('names each garb item once, by its entry', () => {
    expect(garbEntries(['dusk-hood', 'dusk-hood', 'nowhere', 'old-lamp'], items)).toEqual(['a', 'b']);
  });

  // Purpose: a renamed item the database can't settle never holds the whole pick; another refusal is not sent again.
  it('sends once more without the renamed items when the garb is refused', async () => {
    const sent: string[][] = [];
    const send = (message: string) => async (garb: readonly string[]) => {
      sent.push([...garb]);
      return garb.includes('b') ? { ok: false as const, message } : { ok: true as const };
    };
    expect(await sendPick(['dusk-hood', 'old-lamp'], items, send("That garb isn't given with it."))).toEqual({ ok: true });
    expect(await sendPick(['dusk-hood', 'old-lamp'], items, send('That was picked already.'))).toMatchObject({ ok: false });
    expect(sent).toEqual([['a', 'b'], ['a'], ['a', 'b']]);
  });
});
