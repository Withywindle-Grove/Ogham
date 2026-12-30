// The Scene's last undoable commands and the campaign's settings, each with the row it answers (FX3-15 contract,
// #849; answeredRows.ts): a reminder its own row, a pin and a row read by hand theirs, a called rest the caller's rest
// row, the campaign's settings the campaign's row, the day's weather its roll. Every name is invented (hard rule 2).
import { removePlayer, revokeInvite, updateCampaign } from '../../core/campaignCommands.ts';
import { breakNight, endNight, putNightAway, startNight } from '../../modules/expedition/groupNights.ts';
import { toClock } from '../../modules/expedition/play.ts';
import { addReminder, editReminder, toReminder } from '../../modules/expedition/reminderPlay.ts';
import { answerGroupRest, answerRest, callRest } from '../../modules/expedition/restFlow.ts';
import { pinTable, readTableByHand, toTablePin, unpinTable } from '../../modules/expedition/tablePins.ts';
import { hitByRule } from '../../modules/expedition/ruleHits.ts';
import { disarmTrap, rearmTrap, springTrap } from '../../modules/expedition/trapState.ts';
import { correctWeather, enterWeather, toWeatherRoll } from '../../modules/expedition/weatherPlay.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** An invented weather table, in an invented setting pack the campaign plays (its rules name it for the weather). */
const REED_SKY = { id: 'reed-sky', name: 'Reed sky', die: 'd6', rows: [{ roll: '1-3', result: 'Mist', tags: [] }, { roll: '4-6', result: 'Rain', tags: ['wet'] }] };

const withPack = (w: RowWorld) => {
  const t = w.fake.tables;
  t.packs.push({ id: 'pack-reed', owner_user_id: w.gm.id, campaign_id: null, name: 'Reed sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
  t.library_entries.push({ id: 'e-rules', pack_id: 'pack-reed', kind: 'rulesSet', pack_entry_id: 'reed-rules', name: 'Reed rules', data: { id: 'reed-rules', weather: { tables: { any: 'reed-sky' } } } });
  t.library_entries.push({ id: 'e-sky', pack_id: 'pack-reed', kind: 'table', pack_entry_id: 'reed-sky', name: 'Reed sky', data: REED_SKY });
  t.campaign_packs.push({ id: 'link-reed', campaign_id: w.campaignId, pack_id: 'pack-reed', pack_name: 'Reed sample', option_choices: {}, overrides: {}, priority: 1 });
};

/** An expedition under way, as start_expedition leaves it. */
const underWay = (w: RowWorld) => {
  w.fake.tables.expeditions.push({ id: 'expedition-1', campaign_id: w.campaignId, mode: 'wading', started_at: 0, ended_at: null, who_went: [w.wrenId], undone: false, version: 1 });
  w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.mode = 'adventure';
};

const reminderOf = (w: RowWorld) => {
  const row = {
    id: 'reminder-1', campaign_id: w.campaignId, label: 'Lantern oil', kind: 'reminder', encounter_check: false, every_value: 3, every_unit: 'turn', anchor: 0, active: true,
    is_public: false, chance: null, table_id: null, note: null, created_by: w.gm.id, undone: false, version: 1, created_at: '2026-12-01T18:00:00Z',
  };
  w.fake.tables.reminders.push(row);
  return toReminder(row);
};

const pinOf = (w: RowWorld) => {
  const row = { id: 'pin-1', campaign_id: w.campaignId, table_id: 'reed-sky', pinned_at: '2026-12-01T18:00:00Z', pinned_by: w.gm.id, unpinned_at: null, undone: false, version: 1 };
  w.fake.tables.table_pins.push(row);
  return toTablePin(row);
};

const weatherOf = (w: RowWorld) => {
  const row = {
    id: 'weather-1', campaign_id: w.campaignId, expedition_id: 'expedition-1', period: 0, starts_at: 0, table_id: 'reed-sky', roll: '2', result: 'Mist', tags: [],
    entered_by: w.gm.id, entered_at: '2026-12-01T18:00:00Z', corrected_by: null, undone: false, version: 1,
  };
  w.fake.tables.weather_rolls.push(row);
  return toWeatherRoll(row);
};

/** The party asleep since the clock's time now, for nine hours (M13 of the Scene build, #1804). */
const asleep = (w: RowWorld) => {
  underWay(w);
  const clock = toClock(w.fake.tables.campaign_clocks.find((c) => c.campaign_id === w.campaignId)!);
  w.fake.tables.group_nights.push({
    id: 'night-1', campaign_id: w.campaignId, expedition_id: 'expedition-1', group_number: 1, began_at: clock.seconds, ends_at: clock.seconds + 32400, broken: false, closed: null, undone: false,
  });
  return { campaignId: w.campaignId, nightId: 'night-1', clock };
};

/** Wren as the rest's caller holds her: a character of the campaign, played by Sam. */
const wrenOf = (w: RowWorld) => ({ id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id });

const fields = { label: 'Lantern oil', kind: 'reminder' as const, encounterCheck: false, every: { value: 3, unit: 'turn' }, isPublic: false, chance: null, tableId: null, note: null };

/** A place of the campaign with a trap in it (M12, #1796). */
function trapIn(w: RowWorld) {
  withPack(w);
  const jetty = { id: 'reed-jetty', name: 'The Reed Jetty', type: 'location', hazards: [{ name: 'The loose plank', row: 'plank' }] };
  w.fake.tables.library_entries.push({ id: 'e-jetty', pack_id: 'pack-reed', kind: 'location', pack_entry_id: jetty.id, name: jetty.name, data: jetty });
  w.fake.tables.places.push({ id: 'place-jetty', campaign_id: w.campaignId, name: jetty.name, pack_id: 'pack-reed', pack_entry_id: jetty.id, version: 1, undone: false });
  return { campaignId: w.campaignId, placeId: 'place-jetty', rowId: 'plank' };
}

export const SCENE_AND_CAMPAIGN_ROW_CASES: RowCase[] = [
  rowCase('the GM makes a reminder', addReminder, 'gm', (w) => ({ campaignId: w.campaignId, fields }), { table: 'reminders' }),
  rowCase('the GM changes a reminder', editReminder, 'gm', (w) => ({ campaignId: w.campaignId, reminder: reminderOf(w), changes: { label: 'Lamp oil' } }), { table: 'reminders' }),
  rowCase('the GM stops a reminder', editReminder, 'gm', (w) => ({ campaignId: w.campaignId, reminder: reminderOf(w), changes: { active: false } }), { table: 'reminders' }),
  rowCase('the GM pins a table for the session', pinTable, 'gm', (w) => {
    withPack(w);
    return { campaignId: w.campaignId, tableId: 'reed-sky' };
  }, { table: 'table_pins' }),
  rowCase('the GM unpins a table', unpinTable, 'gm', (w) => {
    withPack(w);
    return { campaignId: w.campaignId, pin: pinOf(w) };
  }, { table: 'table_pins' }),
  rowCase('the GM reads a row of a table by hand', readTableByHand, 'gm', (w) => {
    withPack(w);
    return { campaignId: w.campaignId, tableId: 'reed-sky', roll: '4', rowText: 'Rain' };
  }, { table: 'table_reads' }),
  rowCase('a player calls a rest for the group', callRest, 'player', (w) => {
    underWay(w);
    return { character: wrenOf(w) };
  }, { table: 'character_rests' }),
  rowCase('the GM answers a rest for one character', answerRest, 'gm', (w) => {
    underWay(w);
    return { target: { campaignId: w.campaignId, characters: [wrenOf(w)] }, answer: 'rest' as const };
  }, { table: 'character_rests' }),
  rowCase('the caller answers a rest for the group', answerGroupRest, 'player', (w) => {
    underWay(w);
    w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.settings = { caller: w.wrenId };
    const caller = { ...wrenOf(w), ownerType: 'user' as const, approval: 'approved' as const, archived: false };
    return { target: { campaignId: w.campaignId, group: 1, caller }, answer: 'rest' as const };
  }, { table: 'character_rests' }),
  rowCase("the GM starts the party's night", startNight, 'gm', (w) => {
    const { clock } = asleep(w);
    w.fake.tables.group_nights.length = 0;
    return { campaignId: w.campaignId, group: 1, endsAt: clock.seconds + 32400 };
  }, { table: 'group_nights' }),
  rowCase("the GM marks the party's night broken", breakNight, 'gm', asleep, { table: 'group_nights' }),
  rowCase("the GM puts the party's night away", putNightAway, 'gm', asleep, { table: 'group_nights' }),
  rowCase("the GM ends the party's night", endNight, 'gm', (w) => ({ ...asleep(w), results: [] }), { table: 'group_nights' }),
  rowCase("the GM says who a place's rule caught", hitByRule, 'gm', (w) => {
    withPack(w);
    const pier = { id: 'reed-pier', name: 'The Reed Pier', type: 'location', rules: [{ id: 'slick-piles', name: 'Slick piles', text: 'Footing is poor.' }] };
    w.fake.tables.library_entries.push({ id: 'e-pier', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'reed-pier', name: pier.name, data: pier });
    w.fake.tables.places.push({ id: 'place-pier', campaign_id: w.campaignId, name: pier.name, pack_id: 'pack-reed', pack_entry_id: 'reed-pier', version: 1, undone: false });
    w.fake.tables.actors.find((a) => a.id === w.wrenId)!.hp_current = 6;
    return { campaignId: w.campaignId, group: 1, placeId: 'place-pier', entryId: 'reed-pier', ruleId: 'slick-piles', people: [{ characterId: w.wrenId, damage: 1 }] };
  }, { table: 'rule_hits' }),
  rowCase('the GM springs a trap', springTrap, 'gm', (w) => {
    const trap = trapIn(w);
    w.fake.tables.actors.find((a) => a.id === w.wrenId)!.hp_current = 6;
    return { ...trap, people: [{ characterId: w.wrenId, damage: 1, words: ['Save vs the cold'] }] };
  }, { table: 'trap_changes' }),
  rowCase('the GM disarms a trap', disarmTrap, 'gm', (w) => trapIn(w), { table: 'trap_changes' }),
  rowCase('the GM arms a trap again', rearmTrap, 'gm', (w) => {
    const trap = trapIn(w);
    w.fake.tables.trap_changes.push({ id: 'trap-1', campaign_id: w.campaignId, place_id: trap.placeId, row_id: trap.rowId, state: 'disarmed', trap_name: 'The loose plank', caught: null, undone: false });
    return trap;
  }, { table: 'trap_changes' }),
  rowCase("the GM changes the campaign's settings", updateCampaign, 'gm', (w) => ({ campaignId: w.campaignId, settings: { travelInDarkness: true } }), { table: 'campaigns' }),
  rowCase("the GM renames the campaign", updateCampaign, 'gm', (w) => ({ campaignId: w.campaignId, name: 'The Reed Weirs' }), { table: 'campaigns' }),
  rowCase('the GM deactivates an invite link', revokeInvite, 'gm', (w) => {
    w.fake.addInvite(w.campaignId, 'REEDWEIR');
    return { campaignId: w.campaignId, inviteId: String(w.fake.tables.invites.find((i) => i.code === 'REEDWEIR')!.id) };
  }, { table: 'invites' }),
  rowCase('the GM removes a player', removePlayer, 'gm', (w) => ({ campaignId: w.campaignId, userId: w.player.id, closeLinks: true }), { table: 'removed_players' }),
  rowCase("the GM enters the day's weather", enterWeather, 'gm', (w) => {
    withPack(w);
    underWay(w);
    return { campaignId: w.campaignId, expeditionId: 'expedition-1', period: 0, startsAt: 0, tableId: 'reed-sky', roll: '5', rolledBy: 'players' as const };
  }, { table: 'weather_rolls' }),
  rowCase("the GM changes the day's weather", correctWeather, 'gm', (w) => {
    withPack(w);
    underWay(w);
    return { campaignId: w.campaignId, weather: weatherOf(w), tableId: 'reed-sky', roll: '5' };
  }, { table: 'weather_rolls' }),
];
