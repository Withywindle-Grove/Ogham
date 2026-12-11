// The commands of camp, travel and groups, each with the row it answers (FX3-15 expand part 4, #939; answeredRows.ts).
// A camp command answers the camp it made or the entry it added; a travel command the group's travel day or its Lost
// mark; a group change one character's group row (its id is the character's); a marching change the order it changed.
import { addCampFuel, campSleep, campTalk, cookAtCamp, eatAtCamp, openCamp, setCampWatches } from '../../modules/expedition/campPlay.ts';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { applyMarchingPreset, deleteMarchingPreset, saveMarchingPreset, setMarchingOrder, toMarchingOrder } from '../../modules/expedition/marchingPlay.ts';
import { forceMarch, resolveLost, setLost, setTravelBudget, spendTravelDay, toGroupLost, toTravelGroup, travelMove } from '../../modules/expedition/travelPlay.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** An expedition under way, and the campaign in Adventure, as start_expedition leaves them. */
const underWay = (w: RowWorld) => {
  w.fake.tables.expeditions.push({
    id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'wading', started_at: 0, ended_at: null, created_at: '2026-12-01T18:00:00Z',
    who_went: [w.wrenId], summary: null, safe_paths: false, ended_safe: null, started_by: w.gm.id, undone: false, version: 1,
  });
  w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.mode = 'adventure';
};

/** The party's camp for the first evening, with a campfire that burns driftwood, as open_camp leaves it. */
const campOf = (w: RowWorld) => {
  underWay(w);
  w.fake.tables.camps.push({
    id: 'camp-1', campaign_id: w.campaignId, expedition_id: 'expedition-1', group_number: 1, day: 0, quick: false, fire_type_id: 'driftwood-fire', fire_name: 'Driftwood fire',
    fuel_item: 'driftwood', applied_at: null, created_by: w.gm.id, undone: false, version: 1, created_at: '2026-12-01T19:00:00Z', updated_at: '2026-12-01T19:00:00Z',
  });
  return 'camp-1';
};

/** Wren as a character acting in camp. */
const wrenInCamp = (w: RowWorld) => ({ campaignId: w.campaignId, id: w.wrenId, ownerUserId: w.player.id });

/** The party's travel day 0, 2 of 6 points spent, as start_travel_day leaves it. */
const travelDay = (w: RowWorld) => {
  underWay(w);
  const row = {
    id: 'travel-1', campaign_id: w.campaignId, expedition_id: 'expedition-1', group_number: 1, day: 0, total: 6, gm_per_day: null, pace: 'foot', spent: 2, forced: 0,
    terrain_id: null, route_id: null, pending_place_name: null, pending_place_id: null, pending_terrain_id: null, pending_route_id: null, pending_owed: null,
    created_by: w.gm.id, undone: false, version: 1, created_at: '2026-12-01T18:00:00Z',
  };
  w.fake.tables.travel_groups.push(row);
  return toTravelGroup(row);
};

/** The party lost since day 0, as set_lost leaves it. */
const lostMark = (w: RowWorld) => {
  underWay(w);
  const row = {
    id: 'lost-1', campaign_id: w.campaignId, expedition_id: 'expedition-1', group_number: 1, since_day: 0, found_day: null, attempts: 0, roll: null, roll_by: null, note: '',
    created_by: w.gm.id, undone: false, version: 1, created_at: '2026-12-01T18:00:00Z',
  };
  w.fake.tables.group_lost.push(row);
  return toGroupLost(row);
};

/** A second character, Ash, Sam's too: the party has two to order and split. */
const withAsh = (w: RowWorld) => w.fake.addCharacter(w.campaignId, 'Ash', { ownerId: w.player.id });

/** The party's marching order (Wren ahead of Ash), with one saved order, "Reeds", as the database keeps it. */
const partyOrder = (w: RowWorld) => {
  const ash = withAsh(w);
  const row = {
    id: `marching-${w.campaignId}`, campaign_id: w.campaignId, group_number: 1, rows: [[w.wrenId], [ash]], presets: [{ name: 'Reeds', rows: [[ash], [w.wrenId]] }],
    last_preset: null, locked: false, version: 1,
  };
  w.fake.tables.marching_orders.push(row);
  return { order: toMarchingOrder(row), ash };
};

const marching = (w: RowWorld) => ({ campaignId: w.campaignId, group: 1, playersReorder: true });

/** Wren in group 2 of her own, the party split, as choose_party_group leaves it. */
const wrenApart = (w: RowWorld) => {
  withAsh(w);
  w.fake.tables.party_groups.push({ id: `group-${w.campaignId}-1`, campaign_id: w.campaignId, number: 1 }, { id: `group-${w.campaignId}-2`, campaign_id: w.campaignId, number: 2 });
  for (const a of w.fake.tables.actors) w.fake.tables.party_group_members.push({ id: a.id, actor_id: a.id, campaign_id: w.campaignId, group_number: a.id === w.wrenId ? 2 : 1, version: 1 });
};

export const CAMP_TRAVEL_GROUP_ROW_CASES: RowCase[] = [
  rowCase('the GM makes camp for the party', openCamp, 'gm', (w) => {
    underWay(w);
    return { target: { campaignId: w.campaignId, group: 1, mine: false }, day: 0, quick: false, fire: { typeId: 'driftwood-fire', name: 'Driftwood fire', fuelItem: 'driftwood' } };
  }, { table: 'camps' }),
  rowCase('a player puts firewood from their pack on the fire', addCampFuel, 'player', (w) => {
    const campId = campOf(w);
    const wood = w.line(w.wren, { name: 'Driftwood', source_entry_id: 'driftwood' });
    return { campId, actor: wrenInCamp(w), lineId: wood.id, qty: 2, secondsEach: 3600 };
  }, { table: 'camp_entries' }),
  rowCase('a player cooks from their pack', cookAtCamp, 'player', (w) => {
    const campId = campOf(w);
    const eel = w.line(w.wren, { name: 'Smoked eel' });
    return { campId, actor: wrenInCamp(w), ingredients: [{ lineId: eel.id, qty: 1 }], portions: 2 };
  }, { table: 'camp_entries' }),
  rowCase('a player says how campfire talk went', campTalk, 'player', (w) => ({ campId: campOf(w), actor: wrenInCamp(w), outcome: 'worked' as const }), { table: 'camp_entries' }),
  rowCase('a player eats food from their pack', eatAtCamp, 'player', (w) => {
    const campId = campOf(w);
    const cake = w.line(w.wren, { name: 'Reed cake', item_data: { food: 'preserved' } });
    return { campId, actor: wrenInCamp(w), fromPot: false, lineId: cake.id };
  }, { table: 'camp_entries' }),
  rowCase('a player sets the watches', setCampWatches, 'player', (w) => ({ campId: campOf(w), actor: wrenInCamp(w), watches: [[w.wrenId]] }), { table: 'camp_entries' }),
  rowCase('a player says how they slept', campSleep, 'player', (w) => ({ campId: campOf(w), actor: wrenInCamp(w), outcome: 'good' as const }), { table: 'camp_entries' }),
  rowCase('the GM moves the party on, paid in full today', travelMove, 'gm', (w) => ({
    campaignId: w.campaignId, row: travelDay(w), cost: 2, terrainId: 'reed-bed', routeId: null, placeName: 'The Sunken Mill', placeId: null,
  }), { table: 'travel_groups' }),
  rowCase('the GM moves the party on, owing some tomorrow', travelMove, 'gm', (w) => ({
    campaignId: w.campaignId, row: travelDay(w), cost: 9, terrainId: 'reed-bed', routeId: null, placeName: 'The Sunken Mill', placeId: null,
  }), { table: 'travel_groups' }),
  rowCase("the GM changes the day's pace", setTravelBudget, 'gm', (w) => ({ campaignId: w.campaignId, row: travelDay(w), total: 8, pace: 'riding' as const, gmPerDay: null }), { table: 'travel_groups' }),
  rowCase('a player forces the march', forceMarch, 'player', (w) => ({ target: { campaignId: w.campaignId, group: 1, mine: true }, row: travelDay(w), added: 3 }), { table: 'travel_groups' }),
  rowCase('the GM spends the day looking', spendTravelDay, 'gm', (w) => ({ campaignId: w.campaignId, row: travelDay(w) }), { table: 'travel_groups' }),
  rowCase('the GM marks the party lost', setLost, 'gm', (w) => {
    underWay(w);
    return { campaignId: w.campaignId, group: 1, day: 0 };
  }, { table: 'group_lost' }),
  rowCase('the GM says the party found the way', resolveLost, 'gm', (w) => ({ campaignId: w.campaignId, lost: lostMark(w), outcome: 'found' as const, day: 1 }), { table: 'group_lost' }),
  rowCase('the GM says the party is still lost', resolveLost, 'gm', (w) => ({ campaignId: w.campaignId, lost: lostMark(w), outcome: 'still' as const, day: 1 }), { table: 'group_lost' }),
  rowCase('a player puts their character in a group of its own', chooseGroup, 'player', (w) => {
    withAsh(w);
    return { character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, group: null };
  }, { table: 'party_group_members' }),
  rowCase("the GM moves a character into another's group", chooseGroup, 'gm', (w) => {
    wrenApart(w);
    return { character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, group: 1 };
  }, { table: 'party_group_members' }),
  rowCase('the GM joins two groups up', joinUp, 'gm', (w) => {
    wrenApart(w);
    return { campaignId: w.campaignId, together: false, from: 2, into: 1 };
  }, { table: 'party_group_members' }),
  rowCase('a player reorders the marching order', setMarchingOrder, 'player', (w) => {
    const { order, ash } = partyOrder(w);
    return { target: marching(w), order, rows: [[ash, w.wrenId]] };
  }, { table: 'marching_orders' }),
  rowCase('a player marches as a saved order', applyMarchingPreset, 'player', (w) => ({ target: marching(w), order: partyOrder(w).order, name: 'Reeds' }), { table: 'marching_orders' }),
  rowCase('a player saves the order under a name', saveMarchingPreset, 'player', (w) => ({ target: marching(w), order: partyOrder(w).order, name: 'Ford crossing' }), { table: 'marching_orders' }),
  rowCase('a player deletes a saved order', deleteMarchingPreset, 'player', (w) => ({ target: marching(w), order: partyOrder(w).order, name: 'Reeds' }), { table: 'marching_orders' }),
];
