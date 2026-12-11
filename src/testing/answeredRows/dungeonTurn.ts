// The dungeon turn's commands, each with the row it answers (DT-A, #944; answeredRows.ts): a Player Action chosen or
// cleared answers its line; the familiar mark its turn state; a hidden way's reveal its reveal row; a door's state its
// door row. Every name is invented (hard rule 2).
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { clearTurnAction, revealWay, setDoorState, setTurnAction, setTurnFamiliar } from '../../modules/expedition/dungeonTurn.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

const AT = '2026-12-11T18:00:00Z';

/** Wren, the player's character, as the commands take it. */
const wrenRef = (w: RowWorld): CharacterRef => ({ id: w.wrenId, campaignId: w.campaignId, ownerType: 'user', ownerUserId: w.player.id, approval: 'approved', archived: false });

/** The party (group 1) at the Lamp Cellar, on an expedition under way. */
const inCellar = (w: RowWorld) => {
  w.fake.tables.expeditions.push({
    id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'delving', started_at: 0, ended_at: null, created_at: AT,
    who_went: [w.wrenId], summary: null, safe_paths: false, ended_safe: null, started_by: w.gm.id, undone: false, version: 1,
  });
  w.fake.tables.group_places.push({ id: 'visit-1', campaign_id: w.campaignId, expedition_id: 'expedition-1', group_number: 1, place_id: 'place-cellar', shown: true, moved_on: false, undone: false, created_at: AT, updated_at: AT });
};

/** Wren's live line for the turn: Listen, chosen by the player. */
const liveListen = (w: RowWorld) => {
  w.fake.tables.turn_actions.push({ id: 'turn-action-wren', campaign_id: w.campaignId, actor_id: w.wrenId, group_number: 1, clock_seconds: 0, place_id: 'place-cellar', action_id: 'listen', action_name: 'Listen', words: null, closed: null, undone: false, version: 1, created_by: w.player.id, created_at: AT, updated_at: AT });
};

/** An adventure pack attached to the campaign with these routes. */
const routes = (w: RowWorld, ...data: Record<string, unknown>[]) => {
  w.fake.tables.packs.push({ id: 'pack-cellar', owner_user_id: w.gm.id, campaign_id: null, name: 'The Lamp Cellar', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: AT, extra_meta: {} });
  w.fake.tables.campaign_packs.push({ id: 'link-cellar', campaign_id: w.campaignId, pack_id: 'pack-cellar', pack_name: 'The Lamp Cellar', option_choices: {}, overrides: {}, priority: 1 });
  for (const route of data) w.fake.tables.library_entries.push({ id: `entry-${String(route.id)}`, pack_id: 'pack-cellar', kind: 'route', pack_entry_id: route.id, name: String(route.id), data: route });
};

export const DUNGEON_TURN_ROW_CASES: RowCase[] = [
  rowCase("a player chooses their character's action for the turn", setTurnAction, 'player', (w) => {
    inCellar(w);
    return { character: wrenRef(w), actionId: 'search', actionName: 'Search' };
  }, { table: 'turn_actions' }),
  rowCase("a player replaces their character's action with a new one", setTurnAction, 'player', (w) => {
    inCellar(w);
    liveListen(w);
    return { character: wrenRef(w), actionId: 'other', actionName: 'Something else', words: 'Tap the walls with a pole' };
  }, { table: 'turn_actions' }),
  rowCase("a player clears their character's action", clearTurnAction, 'player', (w) => {
    inCellar(w);
    liveListen(w);
    return { character: wrenRef(w) };
  }, { table: 'turn_actions' }),
  rowCase('the GM marks the turn as familiar ground', setTurnFamiliar, 'gm', (w) => ({ campaignId: w.campaignId, group: 1, familiar: true }), { table: 'turn_states' }),
  rowCase('the GM shows players a hidden way', revealWay, 'gm', (w) => {
    routes(w, { id: 'bolt-hole-way', from: 'lamp-cellar', to: 'bolt-hole', hidden: true, type: 'secret' });
    return { campaignId: w.campaignId, packId: 'pack-cellar', route: 'bolt-hole-way', label: '11. The Bolt Hole', shown: true };
  }, { table: 'way_reveals' }),
  rowCase("the GM sets a door's state", setDoorState, 'gm', (w) => {
    routes(w, { id: 'pantry-door', from: 'lamp-cellar', to: 'pantry', type: 'door' });
    return { campaignId: w.campaignId, packId: 'pack-cellar', route: 'pantry-door', state: 'open' as const, label: 'The pantry door' };
  }, { table: 'door_states' }),
];
