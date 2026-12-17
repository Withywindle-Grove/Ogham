// The commands of characters, purses and lights, each with the row it answers (FX3-15, #941; answeredRows.ts): hit
// points and bonus hit points, a character's edit and a draft's race or class changed, statuses, coin, and a light.
import type { Coins } from '../../modules/inventory/purse.ts';
import { addCoin, giveCoin, removeCoin, spendCoin, takeCoin } from '../../modules/inventory/purse.ts';
import { divideStash } from '../../modules/inventory/stashDivide.ts';
import type { CarrierRef } from '../../modules/inventory/inventory.ts';
import { editCharacter, type CharacterRef } from '../../modules/characters/commands.ts';
import { grantBonusHp, setHp } from '../../modules/characters/hp.ts';
import { redoCreation } from '../../modules/characters/redo.ts';
import type { LightType } from '../../modules/expedition/light.ts';
import { douseLight, keepLightLit, lightLight, refillLight, toCharacterLight, type CharacterLight } from '../../modules/expedition/lightPlay.ts';
import { addStatus, hideStatusPart, removeStatus, setStatusTime, showStatusPart, stepStatus, toCharacterStatus, type CharacterStatus } from '../../modules/expedition/statusPlay.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** Wren as the permission rules see her: the player's approved character. */
const wrenRef = (w: RowWorld): CharacterRef => ({ id: w.wrenId, campaignId: w.campaignId, ownerType: 'user', ownerUserId: w.player.id, approval: 'approved', archived: false });

/** A purse with this coin in it (the character's, or the Party stash's), as the database keeps it. */
const purse = (w: RowWorld, on: CarrierRef, coins: Coins): CarrierRef => {
  const found = w.fake.tables.purses.find((p) => p.campaign_id === w.campaignId && (on.actorId ? p.actor_id === on.actorId : p.location_id === on.locationId));
  if (found) found.coins = { ...coins };
  else w.fake.tables.purses.push({ id: `purse-${on.actorId ?? on.locationId}`, campaign_id: w.campaignId, actor_id: on.actorId, location_id: on.locationId, coins: { ...coins }, version: 1 });
  return on;
};

/** Wren's light row, as the database keeps it, with these columns. */
const wrenLight = (w: RowWorld, fields: Record<string, unknown> = {}): CharacterLight => {
  const row = {
    id: 'light-wren', actor_id: w.wrenId, campaign_id: w.campaignId, line_id: null, type_id: null, name: '', lit_at: null, burn_seconds: null,
    full_seconds: null, warn_seconds: null, left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: null, spell_id: null,
    before_cast: null, version: 1, ...fields,
  };
  w.fake.tables.character_lights.push(row);
  return toCharacterLight(row);
};

const rushlight: LightType = { id: 'rushlight', name: 'Rushlight', seconds: 3600, warnSeconds: 600, consumed: true, fuel: null };
const eelLamp: LightType = { id: 'eel-lamp', name: 'Eel-oil lamp', seconds: 3600, warnSeconds: 600, consumed: false, fuel: 'eel-oil' };
const optionOf = (line: { id: string }, name: string, type: LightType) => ({
  line: { id: line.id, name, qty: 1, version: 1, needsFuel: false, fuelLeftSeconds: null },
  type,
  unit: null,
  radius: null,
});

/** A status on Wren, as + Status leaves it, with these columns (a secret timer keeps its time in the GM's table). */
const wrenStatus = (w: RowWorld, fields: Record<string, unknown> = {}): CharacterStatus => {
  const row = {
    id: `status-${w.fake.tables.character_statuses.length + 1}`, campaign_id: w.campaignId, actor_id: w.wrenId, name: 'Soaked', condition_id: null, icon: null,
    stacks: 1, stacking: false, levels: null, level: null, source: 'typed', note: null, started_at: 0, ends_at: null, total_seconds: null, unit: null,
    secret: false, until_rest: false, ended_at: null, end_reason: null, caster_id: null, length_figures: null, ended_for: null, undone: false, version: 1,
    created_at: '2026-12-10T12:00:00Z', ...fields,
  };
  w.fake.tables.character_statuses.push(row);
  if (row.secret) w.fake.tables.status_secrets.push({ id: row.id, campaign_id: w.campaignId, ends_at: 600, total_seconds: 600, unit: 'turn', length_figures: null, version: 1 });
  return toCharacterStatus(row);
};
const wrenForStatus = (w: RowWorld) => ({ id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id });
/** KG-5: Wren's status from a secret condition ("Restless", truly "Fen lure"), its name and effect kept from players; `shown` as given. */
const wrenSecretStatus = (w: RowWorld, shown: string[]): CharacterStatus => {
  const status = wrenStatus(w, { name: shown.includes('name') ? 'Fen lure' : 'Restless', source: 'condition' });
  w.fake.tables.status_hidden_parts.push({
    id: status.id, campaign_id: w.campaignId, condition_id: 'fen-lure', name: 'Fen lure', note: 'Follows the marsh lights.', levels: null,
    players_name: 'Restless', parts: ['name', 'notes'], shown, version: 1,
  });
  return status;
};
const soaked = { name: 'Soaked', condition: null, timer: null, secret: false };

export const CHARACTER_ROW_CASES: RowCase[] = [
  // Hit points and bonus hit points: the character's own row.
  rowCase('a player sets their hit points', setHp, 'player', (w) => ({ character: wrenRef(w), hpCurrent: 3 })),
  rowCase('a blow takes bonus hit points first', setHp, 'player', (w) => {
    w.fake.tables.actors.find((a) => a.id === w.wrenId)!.bonus_hp = 4;
    return { character: wrenRef(w), hpCurrent: 5, bonusLeft: 1 };
  }),
  rowCase('a player takes bonus hit points', grantBonusHp, 'player', (w) => ({ character: wrenRef(w), amount: 3, source: { name: 'Eel blessing' }, ends: 'rest' as const })),
  rowCase("a player saves a detail of their character's", editCharacter, 'player', (w) => ({ character: wrenRef(w), changes: { notes: 'Owes the ferryman a favour.' } })),
  rowCase("a player changes their draft's class from the review", redoCreation, 'player', (w) => {
    const moss = w.fake.addCharacter(w.campaignId, 'Moss', { ownerId: w.player.id, approval: 'draft' });
    const draft = w.fake.tables.actors.find((a) => a.id === moss)!;
    draft.classes = [{ classRef: 'reed-cutter', level: 1, xp: 0 }];
    return {
      character: { id: moss, campaignId: w.campaignId, ownerType: 'user' as const, ownerUserId: w.player.id, approval: 'draft' as const, archived: false },
      choice: { classRef: 'lantern-warden', raceRef: null, method: null, rolled: {}, scores: {} },
    };
  }),
  // Statuses: the status's own row; a secret timer's time is kept in the GM's table, and its row holds the change.
  rowCase('the GM puts a status on a character', addStatus, 'gm', (w) => ({ target: { campaignId: w.campaignId, characters: [wrenForStatus(w)], secret: false }, status: soaked })),
  rowCase('the GM adds one to a status that stacks', addStatus, 'gm', (w) => {
    wrenStatus(w, { stacking: true });
    return { target: { campaignId: w.campaignId, characters: [wrenForStatus(w)], secret: false }, status: { ...soaked, stacks: true } };
  }),
  // Wren has it already and it doesn't stack, so her row is left as it was: the answer is Moss's new row, never Wren's
  // older one (whose Undo would take back an add from before).
  rowCase('the GM puts a status on two characters, one of whom has it already', addStatus, 'gm', (w) => {
    wrenStatus(w);
    const moss = w.fake.addCharacter(w.campaignId, 'Moss', { ownerId: w.player.id });
    return {
      target: { campaignId: w.campaignId, characters: [wrenForStatus(w), { id: moss, campaignId: w.campaignId, ownerUserId: w.player.id }], secret: false },
      status: soaked,
    };
  }),
  rowCase('a player removes a status from their character', removeStatus, 'player', (w) => ({ character: wrenForStatus(w), status: wrenStatus(w) })),
  rowCase('a player steps a status down a level', stepStatus, 'player', (w) => ({
    character: wrenForStatus(w),
    status: wrenStatus(w, { levels: [{ id: 'damp', name: 'Damp' }, { id: 'drenched', name: 'Drenched' }], level: 1 }),
    step: -1 as const,
  })),
  rowCase("the GM changes a status's time left", setStatusTime, 'gm', (w) => ({ character: wrenForStatus(w), status: wrenStatus(w, { ends_at: 600, total_seconds: 600, unit: 'turn' }), secondsLeft: 1200 }), {
    table: 'character_statuses',
  }),
  rowCase("the GM changes a secret timer's time left", setStatusTime, 'gm', (w) => ({ character: wrenForStatus(w), status: wrenStatus(w, { secret: true }), secondsLeft: 1200 }), {
    table: 'status_secrets',
  }),
  // KG-5: a secret part shown or hidden: the status's truth (status_hidden_parts), which every show and hide changes.
  rowCase('the GM shows a secret status’s name to the party', showStatusPart, 'gm', (w) => ({ character: wrenForStatus(w), status: wrenSecretStatus(w, []), part: 'name' as const }), {
    table: 'status_hidden_parts',
  }),
  rowCase('the GM hides a secret status’s name again', hideStatusPart, 'gm', (w) => ({ character: wrenForStatus(w), status: wrenSecretStatus(w, ['name']), part: 'name' as const }), {
    table: 'status_hidden_parts',
  }),
  // Coin: the purse the person acts on (the giver's, the taker's; both purses hold an event of a give or a take).
  rowCase('the GM gives a character coin', addCoin, 'gm', (w) => ({ to: purse(w, w.wren, {}), coins: { heron: 40 } })),
  rowCase("the GM takes coin out of a character's purse", removeCoin, 'gm', (w) => ({ from: purse(w, w.wren, { heron: 5 }), coins: { heron: 2 } })),
  rowCase('a player spends coin', spendCoin, 'player', (w) => ({ from: purse(w, w.wren, { heron: 30 }), coins: { heron: 2 }, whatFor: 'Eel pie' })),
  rowCase('a player puts coin in the Party stash', giveCoin, 'player', (w) => ({ from: purse(w, w.wren, { heron: 30 }), to: purse(w, w.stash, {}), coins: { heron: 10 } })),
  rowCase('a player takes coin from the Party stash', takeCoin, 'player', (w) => ({ from: { ...purse(w, w.stash, { heron: 10 }), downOrDead: false }, to: purse(w, w.wren, {}), coins: { heron: 4 } })),
  // MG-1: a division answers the stash's purse, which every member reads; Undo takes all of it back.
  rowCase('a player divides the Party stash', divideStash, 'player', (w) => {
    purse(w, w.wren, {});
    const thing = w.line(w.stash, { qty: 1 });
    return { stash: purse(w, w.stash, { heron: 7 }), sharers: [w.wrenId], things: [{ lineId: thing.id, to: w.wrenId }], seenCoins: { heron: 7 } };
  }),
  // No coin moves (none in the stash): the first thing given holds the event.
  rowCase('a player divides only things out of the Party stash', divideStash, 'player', (w) => {
    purse(w, w.wren, {});
    const thing = w.line(w.stash, { qty: 1 });
    return { stash: purse(w, w.stash, {}), sharers: [w.wrenId], things: [{ lineId: thing.id, to: w.wrenId }], seenCoins: {} };
  }),
  // A light: the character's light row.
  rowCase('a player lights a rushlight', lightLight, 'player', (w) => {
    const line = w.line(w.wren, { name: 'Rushlight', qty: 4 });
    return { character: wrenForStatus(w), light: wrenLight(w), option: optionOf(line, 'Rushlight', rushlight) };
  }),
  rowCase('a player puts their light out', douseLight, 'player', (w) => {
    const line = w.line(w.wren, { name: 'Rushlight', qty: 4 });
    return { character: wrenForStatus(w), light: wrenLight(w, { line_id: line.id, type_id: 'rushlight', name: 'Rushlight', lit_at: 0, burn_seconds: 3600, full_seconds: 3600, consumed: true }) };
  }),
  rowCase('a player keeps their light lit', keepLightLit, 'player', (w) => {
    const line = w.line(w.wren, { name: 'Rushlight', qty: 4 });
    return { character: wrenForStatus(w), light: wrenLight(w, { line_id: line.id, type_id: 'rushlight', name: 'Rushlight', lit_at: 0, burn_seconds: 3600, full_seconds: 3600 }), keep: true };
  }),
  rowCase('a player refills their lamp with the last flask of oil', refillLight, 'player', (w) => {
    const lamp = w.line(w.wren, { name: 'Eel-oil lamp', qty: 1 });
    w.line(w.wren, { name: 'Flask of eel oil', qty: 1, source_entry_id: 'eel-oil' });
    const light = wrenLight(w, { line_id: lamp.id, type_id: 'eel-lamp', name: 'Eel-oil lamp', burn_seconds: 3600, full_seconds: 3600, fuel_item: 'eel-oil', out_at: 3600 });
    return { character: wrenForStatus(w), light };
  }),
  rowCase('a player refills and lights a lamp that burnt out earlier', refillLight, 'player', (w) => {
    const lamp = w.line(w.wren, { name: 'Eel-oil lamp', qty: 1, needs_fuel: true });
    const torch = w.line(w.wren, { name: 'Rushlight', qty: 2 });
    w.line(w.wren, { name: 'Flask of eel oil', qty: 2, source_entry_id: 'eel-oil' });
    const light = wrenLight(w, { line_id: torch.id, type_id: 'rushlight', name: 'Rushlight', lit_at: 0, burn_seconds: 3600, full_seconds: 3600, consumed: true });
    return { character: wrenForStatus(w), light, option: optionOf(lamp, 'Eel-oil lamp', eelLamp) };
  }),
];
