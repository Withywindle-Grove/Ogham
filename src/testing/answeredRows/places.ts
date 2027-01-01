// The commands of places, pieces and towns, each with the row it answers (FX3-15 expand part 3, #938;
// answeredRows.ts). A visit (Where now?, Move on) answers the group's visit; a piece made, changed or removed its own
// row; an eye on a piece the piece's show on that visit (a place's, or a place in town's); Hide all one of the shows it
// hid; the picture its piece (the one taken off, when it is taken off); the map its place, and its share the map's copy;
// a rule's switch its switch row (a Region's too, #1663); a way of exploring the choice's row (#1663); a section's share
// its share row; a town's list the town's row; the town switches the campaign's row; Open the way the way's row; a magic
// item's truth the piece's show; an eye on a row of a place's book text the row's record for the group (#1657); Destroy,
// and a gift to someone outside the party, the record of the units gone (#1659, #1732). Every name is invented (hard
// rule 2).
import { setKnowledgeShare } from '../../modules/expedition/placeKnowledge.ts';
import { setPlaceMap, shareMap } from '../../modules/expedition/placeMap.ts';
import { moveOn, openWay } from '../../modules/expedition/placeMove.ts';
import { setPlacePicture } from '../../modules/expedition/placePicture.ts';
import { addPiece, editPiece, hideAllPieces, hidePiece, removePiece, setPlace, showPiece, toPlace } from '../../modules/expedition/placePlay.ts';
import { chooseExploration, markOutdoors } from '../../modules/expedition/exploration.ts';
import { setCheckInForce, setRegionSwitch, setRuleEye } from '../../modules/expedition/placeRules.ts';
import { destroyTreasure, giveOutside } from '../../modules/expedition/hoardUnits.ts';
import { showItemTruth } from '../../modules/expedition/itemTruth.ts';
import { toClock } from '../../modules/expedition/play.ts';
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { readyBookRow, unreadyBookRow } from '../../modules/expedition/rowsAhead.ts';
import { hideMagicRow, showMagicRow } from '../../modules/expedition/magicItemRows.ts';
import { hideTownPiece, showTownPiece } from '../../modules/expedition/townParts.ts';
import { showTownKey } from '../../modules/expedition/townNames.ts';
import { openTownPlace, showTownPlace } from '../../modules/expedition/townPlaces.ts';
import { resetTownSwitches, setActiveNight, setOutDay } from '../../modules/expedition/townPlay.ts';
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

type Row = Record<string, unknown>;
const AT = '2026-12-01T18:00:00Z';

/** An expedition under way, and the campaign in Adventure. */
const underWay = (w: RowWorld): string => {
  w.fake.tables.expeditions.push({
    id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'wading', started_at: 0, ended_at: null, created_at: AT,
    who_went: [w.wrenId], summary: null, safe_paths: false, ended_safe: null, started_by: w.gm.id, undone: false, version: 1,
  });
  w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.mode = 'adventure';
  return 'expedition-1';
};

/** A place of the campaign (made by hand, unless `fields` say a pack's). */
const placeOf = (w: RowWorld, id: string, fields: Row = {}): Row => {
  const row: Row = {
    id, campaign_id: w.campaignId, name: 'The Sunken Mill', description: '', version: 1, undone: false, created_by: w.gm.id, created_at: AT, updated_at: AT,
    pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null, players_name: '', region_id: null, terrain_id: null,
    safety: null, town: {}, settlement: null, map_asset_id: null, ...fields,
  };
  w.fake.tables.places.push(row);
  return row;
};

/** The party (group 1) at a place, on an expedition under way: the visit's id. */
const visitAt = (w: RowWorld, placeId: string): string => {
  const expedition = w.fake.tables.expeditions.find((x) => x.campaign_id === w.campaignId && !x.undone)?.id ?? underWay(w);
  w.fake.tables.group_places.push({ id: 'visit-1', campaign_id: w.campaignId, expedition_id: expedition, group_number: 1, place_id: placeId, shown: false, moved_on: false, undone: false, created_at: AT, updated_at: AT });
  return 'visit-1';
};

/** A piece of a place. */
const pieceOf = (w: RowWorld, id: string, placeId: string, fields: Row = {}): string => {
  w.fake.tables.place_pieces.push({ id, campaign_id: w.campaignId, place_id: placeId, kind: 'clue', body: 'A wet footprint on the stair', position: 0, gm_value: '', gm_trigger: '', gm_stat_line: '', lead: null, undone: false, version: 1, created_at: AT, ...fields });
  return id;
};

/** A piece's show on the visit, shown or hidden. */
const showOf = (w: RowWorld, id: string, visitId: string, pieceId: string, shown: boolean, table: 'piece_shows' | 'town_piece_shows' = 'piece_shows') => {
  w.fake.tables[table].push({ id, campaign_id: w.campaignId, group_place_id: visitId, piece_id: pieceId, group_number: 1, shown, shown_at: AT, undone: false });
};

/** The party at the Sunken Mill with one piece: the visit and the piece. */
const atTheMill = (w: RowWorld) => {
  placeOf(w, 'place-mill');
  return { visit: visitAt(w, 'place-mill'), piece: pieceOf(w, 'piece-footprint', 'place-mill') };
};

/** An adventure pack attached to the campaign, with one location (its data as given) and any more entries. */
const packWith = (w: RowWorld, location: Row, more: Row[] = []) => {
  w.fake.tables.packs.push({ id: 'pack-weirs', owner_user_id: w.gm.id, campaign_id: null, name: 'The Weirs', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: AT, extra_meta: {} });
  w.fake.tables.campaign_packs.push({ id: 'link-weirs', campaign_id: w.campaignId, pack_id: 'pack-weirs', pack_name: 'The Weirs', option_choices: {}, overrides: {}, priority: 1 });
  w.fake.tables.library_entries.push({ id: 'entry-lock', pack_id: 'pack-weirs', kind: 'location', pack_entry_id: 'lock-house', name: 'The Lock House', data: { id: 'lock-house', name: 'The Lock House', ...location } }, ...more);
  return { campaignId: w.campaignId, packId: 'pack-weirs', entryId: 'lock-house' };
};

/** The party at the Lock House, whose book text has one row; what the GM's eye on it sends. */
const atTheLockHouse = (w: RowWorld) => {
  packWith(w, { gm: { text: { blocks: [{ id: 'gauge', p: 'The gauge is painted over.' }] } } });
  placeOf(w, 'place-lock', { name: 'The Lock House', pack_id: 'pack-weirs', pack_entry_id: 'lock-house' });
  visitAt(w, 'place-lock');
  return { campaignId: w.campaignId, placeId: 'place-lock', group: 1, rowId: 'gauge' };
};

/** That row's record, shown or hidden. */
const bookRowShown = (w: RowWorld, shown: boolean) => {
  const input = atTheLockHouse(w);
  w.fake.tables.place_row_shows.push({
    id: 'row-show-gauge', campaign_id: w.campaignId, place_id: 'place-lock', group_number: 1, row_id: 'gauge', table_row: null, words: { blocks: [{ p: 'The gauge is painted over.' }] },
    book_order: 1, shown, shown_at: AT, undone: false, replaced: false, replaced_at: null, carried: false, created_by: w.gm.id,
  });
  return input;
};

/** The Lock House read ahead, the party not there; that row's record, its eye open or shut, or none yet. */
const lockHouseAhead = (w: RowWorld, waiting?: boolean) => {
  const at = packWith(w, { gm: { text: { blocks: [{ id: 'gauge', p: 'The gauge is painted over.' }] } } });
  if (waiting !== undefined) {
    w.fake.tables.place_rows_ahead.push({
      id: 'row-ahead-gauge', campaign_id: w.campaignId, pack_id: at.packId, pack_entry_id: at.entryId, group_number: 1, row_id: 'gauge', table_row: null, waiting, arrival_id: null, show_id: null, undone: false,
      replaced: false,
    });
  }
  return { ...at, group: 1, rowId: 'gauge' };
};

/** The party at the Lock House, whose treasure has a magic item with one property; what the GM's eye on it sends. */
const atTheSlateLoft = (w: RowWorld) => {
  packWith(w, { treasure: [{ text: 'A green glass dagger', magicItem: { name: 'Sliver of the Slate Mere', properties: [{ id: 'sl-keen', lead: 'Keen', text: 'Its edge never dulls.' }] } }] });
  placeOf(w, 'place-lock', { name: 'The Lock House', pack_id: 'pack-weirs', pack_entry_id: 'lock-house' });
  return { campaignId: w.campaignId, placeId: 'place-lock', itemKey: '0:thing', rowId: 'sl-keen' };
};

/** That property's record, shown or hidden. */
const magicRowShown = (w: RowWorld, shown: boolean) => {
  const input = atTheSlateLoft(w);
  const face = 'A green glass dagger';
  w.fake.tables.magic_items.push({ id: 'magic-sliver', campaign_id: w.campaignId, source: 'place', place_id: 'place-lock', pack_id: 'pack-weirs', spot: 0, face, name: 'Sliver of the Slate Mere', property_ids: ['sl-keen'], line_ids: [] });
  w.fake.tables.magic_row_shows.push({ id: 'magic-show-keen', campaign_id: w.campaignId, magic_item_id: 'magic-sliver', row_id: 'sl-keen', lead: 'Keen', words: 'Its edge never dulls.', face, book_order: 1, shown, shown_at: AT, undone: false });
  return input;
};

/** A town of a pack (the Lock House) holding one place in town (the Chandler's) in its list, the party there. */
const inTown = (w: RowWorld, shown = false) => {
  const town = placeOf(w, 'place-town', { name: 'The Lock House', pack_id: 'pack-weirs', pack_entry_id: 'lock-house', settlement: { size: 'village' }, town: shown ? { 'place:chandler': { name: "The Chandler's", kind: 'shop', shown: true, open: true } } : { 'place:chandler': { name: "The Chandler's", kind: 'shop', shown: false, open: true } } });
  placeOf(w, 'place-chandler', { name: "The Chandler's", pack_id: 'pack-weirs', pack_entry_id: 'chandler', pack_parent_id: 'lock-house' });
  const entry: TownPlaceRef = { key: 'place:chandler', name: "The Chandler's", group: 'shop' };
  return { town: toPlace(town, null), entry, visit: visitAt(w, 'place-town'), part: pieceOf(w, 'piece-candles', 'place-chandler', { body: 'Tallow candles by the dozen' }) };
};

const clockOf = (w: RowWorld) => toClock(w.fake.tables.campaign_clocks.find((c) => c.campaign_id === w.campaignId)!);

export const PLACE_ROW_CASES: RowCase[] = [
  rowCase('the GM moves the party to a named place (Where now?)', setPlace, 'gm', (w) => {
    underWay(w);
    return { campaignId: w.campaignId, group: 1, name: 'The Sunken Mill' };
  }, { table: 'group_places' }),
  rowCase('the GM moves the party on along a way (Move on)', moveOn, 'gm', (w) => {
    underWay(w);
    placeOf(w, 'place-mill');
    return { campaignId: w.campaignId, placeId: 'place-mill', turns: 1, seconds: 600, clock: clockOf(w) };
  }, { table: 'group_places' }),
  rowCase('the GM adds a piece to a place', addPiece, 'gm', (w) => {
    placeOf(w, 'place-mill');
    return { campaignId: w.campaignId, placeId: 'place-mill', kind: 'clue' as const, text: 'A wet footprint on the stair' };
  }, { table: 'place_pieces' }),
  rowCase('the GM changes a piece', editPiece, 'gm', (w) => {
    const { piece } = atTheMill(w);
    return { campaignId: w.campaignId, piece: { id: piece, version: 1 }, kind: 'clue' as const, text: 'Two wet footprints on the stair' };
  }, { table: 'place_pieces' }),
  rowCase('the GM removes a piece', removePiece, 'gm', (w) => ({ campaignId: w.campaignId, piece: { id: atTheMill(w).piece } }), { table: 'place_pieces' }),
  rowCase('the GM shows a piece for the first time on the visit', showPiece, 'gm', (w) => {
    const { visit, piece } = atTheMill(w);
    return { campaignId: w.campaignId, row: { id: visit }, piece: { id: piece } };
  }, { table: 'piece_shows' }),
  rowCase('the GM shows a piece again, hidden earlier on the visit', showPiece, 'gm', (w) => {
    const { visit, piece } = atTheMill(w);
    showOf(w, 'show-footprint', visit, piece, false);
    return { campaignId: w.campaignId, row: { id: visit }, piece: { id: piece } };
  }, { table: 'piece_shows' }),
  rowCase('the GM hides a shown piece', hidePiece, 'gm', (w) => {
    const { visit, piece } = atTheMill(w);
    showOf(w, 'show-footprint', visit, piece, true);
    return { campaignId: w.campaignId, row: { id: visit }, piece: { id: piece } };
  }, { table: 'piece_shows' }),
  rowCase('the GM hides all, with one piece hidden already and two shown', hideAllPieces, 'gm', (w) => {
    const { visit, piece } = atTheMill(w);
    pieceOf(w, 'piece-rope', 'place-mill', { body: 'A frayed rope' });
    pieceOf(w, 'piece-door', 'place-mill', { body: 'A door swollen shut' });
    showOf(w, 'show-door', visit, 'piece-door', false);
    showOf(w, 'show-footprint', visit, piece, true);
    showOf(w, 'show-rope', visit, 'piece-rope', true);
    return { campaignId: w.campaignId, row: { id: visit } };
  }, { table: 'piece_shows' }),
  rowCase("the GM changes a place's picture", setPlacePicture, 'gm', (w) => {
    placeOf(w, 'place-mill');
    pieceOf(w, 'piece-old-picture', 'place-mill', { kind: 'picture', asset_id: 'asset-old', body: 'A picture' });
    w.fake.tables.assets.push({ id: 'asset-new', campaign_id: w.campaignId, kind: 'place', name: 'The Sunken Mill', visibility: 'gm' });
    return { campaignId: w.campaignId, place: { id: 'place-mill' }, assetId: 'asset-new' };
  }, { table: 'place_pieces' }),
  rowCase("the GM takes a place's picture off", setPlacePicture, 'gm', (w) => {
    placeOf(w, 'place-mill');
    pieceOf(w, 'piece-other', 'place-mill');
    pieceOf(w, 'piece-picture', 'place-mill', { kind: 'picture', asset_id: 'asset-old', body: 'A picture' });
    return { campaignId: w.campaignId, place: { id: 'place-mill' }, assetId: null };
  }, { table: 'place_pieces' }),
  rowCase("the GM ties a map to a place", setPlaceMap, 'gm', (w) => {
    placeOf(w, 'place-mill');
    w.fake.tables.assets.push({ id: 'asset-map', campaign_id: w.campaignId, kind: 'map', name: 'The Mill race', visibility: 'gm' });
    return { campaignId: w.campaignId, place: { id: 'place-mill', version: 1 }, assetId: 'asset-map' };
  }, { table: 'places' }),
  rowCase("the GM shares a place's map with the players", shareMap, 'gm', (w) => {
    w.fake.tables.assets.push({ id: 'asset-map', campaign_id: w.campaignId, kind: 'map', name: 'The Mill race', visibility: 'gm' });
    return { campaignId: w.campaignId, assetId: 'asset-map', shown: true };
  }, { table: 'assets' }),
  rowCase("the GM opens a place's rule to the players", setRuleEye, 'gm', (w) => ({ ...packWith(w, { rules: [{ id: 'eel-toll', name: 'The eel toll', text: 'Pay or swim.' }] }), ruleId: 'eel-toll', open: true }), { table: 'place_rule_switches' }),
  rowCase("the GM turns a place's own check off", setCheckInForce, 'gm', (w) => ({ ...packWith(w, { encounterCheck: { name: 'Lock check', every: 2, chance: 1 } }), on: false }), { table: 'place_rule_switches' }),
  rowCase("the GM turns a place's encounters off", setRegionSwitch, 'gm', (w) => ({ ...packWith(w, {}), which: 'encounters' as const, on: false }), { table: 'place_rule_switches' }),
  rowCase('the GM chooses how a place is explored', chooseExploration, 'gm', (w) => ({ place: { id: String(placeOf(w, 'place-mill').id), campaignId: w.campaignId }, way: 'waterborne' as const }), { table: 'exploration_choices' }),
  rowCase('the GM marks a place outdoors', markOutdoors, 'gm', (w) => ({ place: { id: String(placeOf(w, 'place-mill').id), campaignId: w.campaignId }, outdoors: true }), { table: 'exploration_choices' }),
  rowCase("the GM shares a section of a place's knowledge", setKnowledgeShare, 'gm', (w) => ({
    ...packWith(w, { gm: { sections: [{ heading: 'The keeper', text: 'Sleeps by day.' }] } }), group: 1, sectionAt: 0, share: true,
  }), { table: 'knowledge_shares' }),
  rowCase('the GM shows a place in town', showTownPlace, 'gm', (w) => {
    const { town, entry } = inTown(w);
    return { campaignId: w.campaignId, place: town, entry, shown: true };
  }, { table: 'places' }),
  rowCase("the GM shows the key of a town's map", showTownKey, 'gm', (w) => ({ campaignId: w.campaignId, place: inTown(w).town, shown: true }), { table: 'places' }),
  rowCase('the GM closes a place in town', openTownPlace, 'gm', (w) => {
    const { town, entry } = inTown(w);
    return { campaignId: w.campaignId, place: town, entry, open: false };
  }, { table: 'places' }),
  rowCase("the GM shows a part of a place in town", showTownPiece, 'gm', (w) => {
    packWith(w, {});
    const { visit, part } = inTown(w, true);
    return { campaignId: w.campaignId, visitId: visit, pieceId: part };
  }, { table: 'town_piece_shows' }),
  rowCase("the GM hides a part of a place in town", hideTownPiece, 'gm', (w) => {
    packWith(w, {});
    const { visit, part } = inTown(w, true);
    showOf(w, 'town-show-candles', visit, part, true, 'town_piece_shows');
    return { campaignId: w.campaignId, visitId: visit, pieceId: part };
  }, { table: 'town_piece_shows' }),
  rowCase("the GM shows a row of a place's book text", showBookRow, 'gm', atTheLockHouse, { table: 'place_row_shows' }),
  rowCase("the GM shows a row of a place's book text again, hidden earlier", showBookRow, 'gm', (w) => bookRowShown(w, false), { table: 'place_row_shows' }),
  rowCase("the GM hides a row of a place's book text", hideBookRow, 'gm', (w) => bookRowShown(w, true), { table: 'place_row_shows' }),
  rowCase('the GM opens the eye of a row at a place read ahead', readyBookRow, 'gm', (w) => lockHouseAhead(w), { table: 'place_rows_ahead' }),
  rowCase('the GM opens it again, shut earlier', readyBookRow, 'gm', (w) => lockHouseAhead(w, false), { table: 'place_rows_ahead' }),
  rowCase('the GM shuts the eye of a row at a place read ahead', unreadyBookRow, 'gm', (w) => lockHouseAhead(w, true), { table: 'place_rows_ahead' }),
  rowCase('the GM shows a row of a magic item', showMagicRow, 'gm', atTheSlateLoft, { table: 'magic_row_shows' }),
  rowCase('the GM shows a row of a magic item again, hidden earlier', showMagicRow, 'gm', (w) => magicRowShown(w, false), { table: 'magic_row_shows' }),
  rowCase('the GM hides a row of a magic item', hideMagicRow, 'gm', (w) => magicRowShown(w, true), { table: 'magic_row_shows' }),
  rowCase('the GM turns Out and about today on', setOutDay, 'gm', (w) => ({ campaignId: w.campaignId, on: true }), { table: 'campaigns' }),
  rowCase('the GM turns Active tonight on', setActiveNight, 'gm', (w) => ({ campaignId: w.campaignId, on: true }), { table: 'campaigns' }),
  rowCase("the morning resets the town's switches", resetTownSwitches, 'gm', (w) => {
    w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.out_day = true;
    return { campaignId: w.campaignId };
  }, { table: 'campaigns' }),
  rowCase('the GM opens a way that waits for an event', openWay, 'gm', (w) => {
    packWith(w, {}, [{ id: 'entry-sluice', pack_id: 'pack-weirs', kind: 'route', pack_entry_id: 'sluice-gate', name: 'The sluice gate', data: { id: 'sluice-gate', onlyAfter: { event: 'The keeper is paid' } } }]);
    return { campaignId: w.campaignId, packId: 'pack-weirs', route: 'sluice-gate', label: 'The Lock House' };
  }, { table: 'way_states' }),
  rowCase("the GM shows a magic item's truth", showItemTruth, 'gm', (w) => {
    placeOf(w, 'place-mill');
    const visit = visitAt(w, 'place-mill');
    pieceOf(w, 'piece-truth', 'place-mill', { kind: 'other', lead: 'The Drowned Lamp', body: 'It burns under water.' });
    return { campaignId: w.campaignId, row: { id: visit }, piece: { id: 'piece-truth' }, lines: [] };
  }, { table: 'piece_shows' }),
  rowCase('the GM destroys a thing found at a place', destroyTreasure, 'gm', (w) => {
    placeOf(w, 'place-mill');
    return { campaignId: w.campaignId, placeId: 'place-mill', units: { key: '0:thing', qty: 1, of: 2 }, name: 'Damp letter' };
  }, { table: 'place_units_gone' }),
  rowCase('the GM gives treasure from a place to someone outside the party', giveOutside, 'gm', (w) => {
    placeOf(w, 'place-mill');
    return { campaignId: w.campaignId, placeId: 'place-mill', to: 'Old Marrow', units: [{ key: '0:thing', qty: 1, of: 2 }], name: 'Damp letter' };
  }, { table: 'place_units_gone' }),
];
