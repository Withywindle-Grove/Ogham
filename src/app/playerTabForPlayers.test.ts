// The Player tab's one read, turned into what each of the tab's own reads gave (perf P4, #728;
// docs/specs/performance-store.md, The read functions). Pure, and through the fake database; invented names only (hard
// rule 2). What it checks, in plain words:
//   1. The answer's parts read as loadCharacterSheet, loadFieldDefinitions, loadCompanies, loadSheetChanges and
//      loadTreasureSwitches give them: a sheet carries its alignment; fields come in the GM's order; companies by name;
//      each character's changes newest first.
//   2. The answer has no part when someone is named (the GM's view as a player, ⚑ 17): no tab, not an empty one.
//   3. Through the fake database: the player's read equals, part by part, what today's reads give that player; a refusal
//      is 'refused', and an error is no answer (null).
import { describe, expect, it } from 'vitest';
import { loadCharacterSheet } from '../core/characterSheet.ts';
import { loadCompanies } from '../core/companies.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { loadTreasureSwitches } from '../modules/inventory/treasureSwitch.ts';
import { loadFieldDefinitions } from '../modules/characters/fields.ts';
import { playerTabOf, readPlayerTabForPlayers } from './playerTabForPlayers.ts';
import { loadSheetChanges } from '../modules/characters/sheetChanges.ts';

const sheet = (id: string, name: string, more: Record<string, unknown> = {}) => ({
  id, campaign_id: 'c1', owner_type: 'user', owner_user_id: 'u1', approval: 'approved', status: 'active', name, level: 2, hp_current: 5, hp_max: 9,
  backstory: '', notes: '', fields: { muscle: 12 }, portrait_asset_id: null, company_id: 'co1', classes: [{ classRef: 'lantern-warden', level: 2, xp: 300 }],
  race_ref: null, creation: null, weapon_skills: null, expertise: null, spell_book: null, edited_fields: null, bonus_hp: null, bonus_hp_source: null,
  bonus_hp_until_rest: null, bonus_hp_ends_at: null, ...more,
});
const field = (id: string, key: string, order: number) => ({
  id, campaign_id: 'c1', key, label: key, type: 'number', choices: null, field_group: null, sort_order: order, show_on_card: false, hidden: false,
  created_at: '2026-12-01T10:00:00Z', fill: null, required: false, from_list: null,
});
const change = (id: string, actor: string, at: string) => ({
  id, campaign_id: 'c1', actor_id: actor, requester_id: 'u1', field: 'muscle', label: 'Muscle', from_value: 12, to_value: 13, status: 'waiting', reason: '', answered_at: null, created_at: at, version: 1,
});

describe("the Player tab's one read (P4)", () => {
  // Purpose 1.
  it("reads each part as the tab's own read gives it", () => {
    const tab = playerTabOf({
      role: 'player',
      parts: {
        sheets: [sheet('wren', 'Wren'), sheet('reed', 'Reed', { fields: null })],
        alignments: [{ actor_id: 'wren', alignment: 'Weir-bound' }],
        field_definitions: [field('f2', 'wits', 2), field('f1', 'muscle', 1)],
        companies: [{ id: 'co2', name: 'Weir Wardens' }, { id: 'co1', name: 'eel-catchers' }],
        sheet_changes: [change('s2', 'wren', '2026-12-02T10:00:00Z'), change('s1', 'wren', '2026-12-01T10:00:00Z'), change('s3', 'reed', '2026-12-03T10:00:00Z')],
        treasure_switches: [{ id: 'wren', carrying_treasure: true }, { id: 'ash', carrying_treasure: null }],
      },
    })!;
    expect(tab.role).toBe('player');
    const wren = tab.sheets.get('wren')!;
    expect(wren).toMatchObject({ name: 'Wren', classRef: 'lantern-warden', xp: 300, archived: false, fields: { muscle: 12, alignment: 'Weir-bound' } });
    expect(tab.sheets.get('reed')!.fields).toBeNull();
    expect(tab.fields.map((f) => f.key)).toEqual(['muscle', 'wits']);
    expect(tab.companies.map((c) => c.name)).toEqual(['eel-catchers', 'Weir Wardens']);
    expect(tab.changes('wren').map((c) => c.id)).toEqual(['s2', 's1']);
    expect(tab.changes('ash')).toEqual([]);
    expect(tab.treasure).toEqual(new Map([['wren', true], ['ash', null]]));
  });

  // Purpose 2.
  it('has no tab when the answer has no part', () => {
    expect(playerTabOf({ role: 'gm', parts: {} })).toBeNull();
  });

  // Purpose 3.
  it("gives the player, through the fake database, exactly today's reads; refused and no answer told apart", async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@weirs.example', 'Priya');
    const sam = world.addPerson('sam@weirs.example', 'Sam');
    const campaign = world.addCampaign('The Eel Weirs', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    for (const row of [field('f2', 'wits', 2), field('f1', 'muscle', 1)]) world.tables.field_definitions.push({ ...row, campaign_id: campaign, applies_to: 'pc' });
    world.tables.companies.push({ id: 'co1', campaign_id: campaign, name: 'Weir Wardens' });
    world.tables.sheet_changes.push({ ...change('s1', wren, '2026-12-01T10:00:00Z'), campaign_id: campaign, requester_id: sam, undone: false });
    world.signInAs(sam);
    const read = await readPlayerTabForPlayers(world.db, campaign);
    if (!read || read === 'refused') throw new Error('no answer');
    const tab = read.value;
    expect(tab.sheets.get(wren)).toEqual(await loadCharacterSheet(world.db, wren));
    expect(tab.fields).toEqual(await loadFieldDefinitions(world.db, campaign));
    expect(tab.companies).toEqual(await loadCompanies(world.db, campaign));
    expect(tab.changes(wren)).toEqual(await loadSheetChanges(world.db, campaign, { actorId: wren }));
    expect(tab.changes(wren)).toHaveLength(1);
    expect(tab.treasure).toEqual(await loadTreasureSwitches(world.db, campaign));
    // Someone outside the campaign: refused.
    const outsider = world.addPerson('ola@weirs.example', 'Ola');
    world.signInAs(outsider);
    expect(await readPlayerTabForPlayers(world.db, campaign)).toBe('refused');
  });
});
