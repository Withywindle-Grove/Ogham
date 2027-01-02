// The commands of characters, purses and lights, each with the row it answers (FX3-15, #941; answeredRows.ts): hit
// points and bonus hit points, a character's edit and a draft's race or class changed, statuses, coin, and a light.
import type { Coins } from '../../modules/inventory/purse.ts';
import { addCoin, giveCoin, removeCoin, spendCoin, takeCoin } from '../../modules/inventory/purse.ts';
import { divideStash } from '../../modules/inventory/stashDivide.ts';
import type { CarrierRef } from '../../modules/inventory/inventory.ts';
import { editCharacter, type CharacterRef } from '../../modules/characters/commands.ts';
import { characterDies } from '../../modules/characters/dies.ts';
import { grantBonusHp, setHp } from '../../modules/characters/hp.ts';
import { movePoints } from '../../modules/characters/movePoints.ts';
import { pickOwed } from '../../modules/characters/pickOwed.ts';
import { redoCreation } from '../../modules/characters/redo.ts';
import { setSpellList } from '../../modules/characters/spellListSet.ts';
import { addToPartyXp, giveXp, shareOutPartyXp } from '../../modules/characters/partyXp.ts';
import { rollEarlier } from '../../modules/characters/earlierRoll.ts';
import { giveLevel } from '../../modules/characters/levelUpData.ts';
import { allowTraining, askTraining, confirmLevel, notYetTraining } from '../../modules/characters/levelUpData.ts';
import { castSpell } from '../../modules/characters/magicState.ts';
import { pickPatron } from '../../modules/characters/patronPick.ts';
import { setPatronStanding } from '../../modules/characters/patronStanding.ts';
import { addSpellBook, markSpellBook, renameSpellBook } from '../../modules/characters/spellBook.ts';
import type { LightType } from '../../modules/expedition/light.ts';
import { douseLight, keepLightLit, lightLight, refillLight, toCharacterLight, type CharacterLight } from '../../modules/expedition/lightPlay.ts';
import { addStatus, hideStatusPart, removeStatus, setStatusTime, showStatusPart, stepStatus, toCharacterStatus, type CharacterStatus } from '../../modules/expedition/statusPlay.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** Wren as the permission rules see her: the player's approved character. */
const wrenRef = (w: RowWorld): CharacterRef => ({ id: w.wrenId, campaignId: w.campaignId, ownerType: 'user', ownerUserId: w.player.id, approval: 'approved', archived: false });

/** An empty spell book of Wren's, as the database keeps it. */
const wrensBook = (w: RowWorld) => {
  const book = { id: 'spell-book-wren', campaign_id: w.campaignId, actor_id: w.wrenId, name: 'Spell book', state: null, spells: [], place: 1, undone: false };
  if (!w.fake.tables.spell_books.some((b) => b.id === book.id)) w.fake.tables.spell_books.push(book);
  return { character: { id: w.wrenId, campaignId: w.campaignId }, bookId: book.id };
};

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
  // Dies (#1828; the Down pop-up's toast, #1841): the character's own row.
  rowCase('the GM marks a character dead', characterDies, 'gm', (w) => ({ character: wrenRef(w) })),
  rowCase("a player saves a detail of their character's", editCharacter, 'player', (w) => ({ character: wrenRef(w), changes: { notes: 'Owes the ferryman a favour.' } })),
  // Skill points moved after approval (PLT11, #1826): the character's own row.
  rowCase("a player moves their character's skill points", movePoints, 'player', (w) => {
    const klass = { id: 'lamplighter', name: 'Lamplighter', skills: { die: 'd6', rollMode: 'x-in-6', names: { WL: 'Wick lore', SB: 'Soft boots' }, points: { atStart: 3, perLevel: 1, base: 1, best: 3 } } };
    w.fake.tables.packs.push({ id: 'pack-lamps', owner_user_id: w.gm.id, campaign_id: null, name: 'Lamp rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-12-25T12:00:00Z', extra_meta: {} });
    w.fake.tables.library_entries.push({ id: 'entry-lamplighter', pack_id: 'pack-lamps', pack_entry_id: 'lamplighter', kind: 'class', name: 'Lamplighter', data: klass });
    w.fake.tables.campaign_packs.push({ id: 'link-lamps', campaign_id: w.campaignId, pack_id: 'pack-lamps', pack_name: 'Lamp rules', option_choices: {}, overrides: {}, priority: 1 });
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { level: 1, classes: [{ classRef: 'lamplighter', level: 1, xp: 0 }], expertise: { WL: 2, SB: 1 } });
    return { character: wrenRef(w), seen: { WL: 2, SB: 1 }, points: { WL: 1, SB: 2 } };
  }),
  rowCase('the GM sets a missing spell list', setSpellList, 'gm', (w) => ({ character: wrenRef(w), list: 'marsh-rites', offered: ['lamp-lore', 'marsh-rites'] })),
  // A patron picked in play (#2681): the character's row; the Undo takes the patron off the record.
  rowCase('a player picks a patron in play', pickPatron, 'player', (w) => {
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { level: 1, classes: [{ classRef: 'reed-singer', level: 1, xp: 0 }], creation: {} });
    w.fake.tables.packs.push({ id: 'pack-circles', owner_user_id: w.gm.id, campaign_id: null, name: 'Dusk circles', version: '1', kind: 'homebrew', format_version: 2, source: '', notes: '', updated_at: '2026-12-11T05:00:00Z', extra_meta: {} });
    w.fake.tables.campaign_packs.push({ id: 'link-circles', campaign_id: w.campaignId, pack_id: 'pack-circles', pack_name: 'Dusk circles', option_choices: {}, overrides: {}, priority: 9 });
    for (const [kind, data] of [['class', { id: 'reed-singer', name: 'Reed singer' }], ['patron', { id: 'circle-ombrey', name: 'Circle Ombrey', followers: { classes: ['reed-singer'] } }]] as const)
      w.fake.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-circles', pack_entry_id: data.id, kind, name: data.name, data });
    return { character: wrenRef(w), patronId: 'circle-ombrey', garb: [] };
  }),
  rowCase('the player picks the spells their class gives since', pickOwed, 'player', (w) => {
    w.fake.tables.packs.push({ id: 'pack-rites', owner_user_id: w.gm.id, campaign_id: null, name: 'Rites', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
    const entries: [string, { id: string; name: string } & Record<string, unknown>][] = [
      ['class', { id: 'reed-caller', name: 'Reed caller', spellcasting: { listId: 'reed-rites', firstSpells: { choose: 1 } }, progression: [{ level: 1, spellSlots: [1] }] }],
      ['spellList', { id: 'reed-rites', name: 'Reed rites', levels: [{ level: 1, spells: ['calm-water'] }] }],
      ['spell', { id: 'calm-water', name: 'Calm water' }],
    ];
    for (const [kind, data] of entries) w.fake.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-rites', pack_entry_id: data.id, kind, name: data.name, data });
    w.fake.tables.campaign_packs.push({ id: 'link-rites', campaign_id: w.campaignId, pack_id: 'pack-rites', pack_name: 'Rites', option_choices: {}, overrides: {}, priority: 1 });
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { level: 1, classes: [{ classRef: 'reed-caller', level: 1, xp: 0 }], spell_book: [] });
    return { character: wrenRef(w), pick: { spellIds: ['calm-water'] } };
  }),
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
  // The cast's own row, the castings, also when it puts a ring on the caster (#1005).
  rowCase('a player casts a concentration spell', castSpell, 'player', (w) => {
    w.fake.tables.character_play.push({ actor_id: w.wrenId, campaign_id: w.campaignId, prepared: [{ spell: 'reed-hum', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
    return {
      character: wrenForStatus(w),
      spell: 'reed-hum',
      level: 1,
      name: 'Reed hum',
      effect: { targets: [], conditionId: null, length: { timer: null, untilRest: false, figures: null }, cumulative: null, concentration: true },
    };
  }),
  // MP-1 (#989): the GM marks a character disfavoured; its row (made apart on a first change) is the character's own.
  rowCase('the GM marks a character disfavoured by their patron', setPatronStanding, 'gm', (w) => ({
    character: { id: w.wrenId, campaignId: w.campaignId },
    favoured: false,
    rolls: 1,
    spellsADay: [{ level: 2, count: 0 }],
    other: null,
    why: 'Left the lantern unlit',
    atone: null,
  })),
  // MGT2 (#996): the book added, named or marked is the row it wrote.
  rowCase('the GM gives a character a spell book', addSpellBook, 'gm', (w) => ({ character: { id: w.wrenId, campaignId: w.campaignId }, name: 'Oilskin book' })),
  rowCase("the GM names a character's spell book", renameSpellBook, 'gm', (w) => ({ ...wrensBook(w), name: 'Oilskin book' })),
  rowCase("the GM marks a character's spell book lost", markSpellBook, 'gm', (w) => ({ ...wrensBook(w), state: 'lost' as const })),
  // Coin: the purse the person acts on (the giver's, the taker's; both purses hold an event of a give or a take).
  rowCase('the GM gives a character coin', addCoin, 'gm', (w) => ({ to: purse(w, w.wren, {}), coins: { heron: 40 } })),
  rowCase("the GM takes coin out of a character's purse", removeCoin, 'gm', (w) => ({ from: purse(w, w.wren, { heron: 5 }), coins: { heron: 2 } })),
  rowCase('a player spends coin', spendCoin, 'player', (w) => ({ from: purse(w, w.wren, { heron: 30 }), coins: { heron: 2 }, whatFor: 'Eel pie' })),
  rowCase('a player puts coin in the Party stash', giveCoin, 'player', (w) => ({ from: purse(w, w.wren, { heron: 30 }), to: purse(w, w.stash, {}), coins: { heron: 10 } })),
  rowCase('a player takes coin from the Party stash', takeCoin, 'player', (w) => ({ from: purse(w, w.stash, { heron: 10 }), to: purse(w, w.wren, {}), coins: { heron: 4 } })),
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
  // Foes' XP added at an encounter card's close (LU13, #1090): the line it made; its Undo takes the line out.
  rowCase("the GM adds the foes' XP to party XP", addToPartyXp, 'gm', (w) => ({ campaignId: w.campaignId, source: 'foes', amount: 70, what: 'Bog lurker ×2', from: { kind: 'encounter', ref: 'encounter-1' } })),
  // Party XP shared out (LU4, #827): the first record it wrote; its Undo takes every character's XP and every line back.
  rowCase('the GM shares party XP out', shareOutPartyXp, 'gm', (w) => {
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { classes: [{ classRef: 'lantern-warden', level: 1, xp: 40 }] });
    w.fake.tables.party_xp_lines.push({
      id: 'party-xp-1', campaign_id: w.campaignId, source: 'foes', amount: 35, what: 'Bog lurker', from_kind: null, from_ref: null, shared_in: null, removed: false, undone: false, version: 1,
      created_by: null, created_at: '2026-12-11T05:00:00Z',
    });
    return { campaignId: w.campaignId, lineIds: ['party-xp-1'], shares: [{ actorId: w.wrenId, gains: [35], parts: { bonuses: [] } }] };
  }),
  // The GM's XP (LU6, #829): to a character, the first character it raised; into party XP, its line.
  rowCase('the GM gives a character XP', giveXp, 'gm', (w) => {
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { classes: [{ classRef: 'lantern-warden', level: 1, xp: 40 }] });
    return { campaignId: w.campaignId, to: 'characters' as const, gives: [{ actorId: w.wrenId, gains: [150] }] };
  }),
  rowCase('the GM gives XP into party XP', giveXp, 'gm', (w) => ({ campaignId: w.campaignId, to: 'party' as const, amount: 150, what: 'Held the keep door' })),
  // A level the GM gave (LU9, #831): its given level's row.
  rowCase('the GM gives a character a level', giveLevel, 'gm', (w) => {
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { level: 1, classes: [{ classRef: 'lantern-warden', level: 1, xp: 40 }] });
    return { character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, classIndex: 0, level: 2, reason: 'Held the keep door', gains: [160] };
  }),
  // Training (LU10, #832): the ask's training row; the GM's Allow on that row; Not yet on its request's row.
  rowCase('the player asks the GM to train Wren alone', askTraining, 'player', (w) => ({ character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, level: 2, weeks: 2, cost: {}, text: 'Wren asks to train for level 2' })),
  rowCase('the GM allows Wren’s training', allowTraining, 'gm', (w) => ({ training: askedTraining(w) })),
  rowCase('the GM says Not yet to Wren’s training', notYetTraining, 'gm', (w) => ({ training: askedTraining(w) })),
  // Confirm (LU12b, #834): the player takes Wren's level; the level_ups row it made, where the toast's Undo looks.
  rowCase('the player takes Wren’s level 2', confirmLevel, 'player', (w) => {
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { level: 1, classes: [{ classRef: 'lantern-warden', level: 1, xp: 2000 }] });
    return { character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, classIndex: 0, level: 2, hpGain: 4, hpRoll: 4, figures: {}, picks: { words: ['Hit points 6 → 10'] } };
  }),
  // A roll for a level taken before (#2569): its own row, where the toast's Undo looks; with a sign, and with a miss.
  rowCase('the player rolls a sign for Wren’s level 2', rollEarlier, 'player', (w) => {
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { level: 3, classes: [{ classRef: 'lantern-warden', level: 3, xp: 2000 }] });
    return { character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, level: 2, picks: { roll: { steps: [{ table: 'new-sign', row: '7–8' }], added: ['marsh-door'] }, spells: ['marsh-door'], words: ['Fen signs: Marsh Door'] } };
  }),
  rowCase('the player’s roll for Wren’s level 2 misses', rollEarlier, 'player', (w) => {
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wrenId)!, { level: 3, classes: [{ classRef: 'lantern-warden', level: 3, xp: 2000 }] });
    return { character: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, level: 2, picks: { roll: { steps: [{ table: 'new-sign', row: '2–3' }], added: [] }, spells: [], words: ['Fen signs: The lamps stay dark'] } };
  }),
];

/** Wren's training asked for, waiting on the GM: its row and its request, as ask_training writes them. */
function askedTraining(w: RowWorld) {
  const id = 'training-wren';
  w.fake.tables.requests.push({
    id: 'request-training-wren', campaign_id: w.campaignId, expedition_id: null, group_number: null, requester_id: w.player.id, actor_id: w.wrenId, kind: 'training', direction: 'playerAsks', text: '', cost_text: '',
    prompt: { training: id, level: 2, weeks: 2, cost: {}, mentor: null, mentorName: null }, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null, undone: false, version: 1, created_by: w.player.id, created_at: '2026-12-11T08:00:00Z',
  });
  w.fake.tables.trainings.push({ id, campaign_id: w.campaignId, actor_id: w.wrenId, level: 2, mentor_id: null, mentor_name: null, weeks: 2, cost: {}, started_clock: null, state: 'asked', request_id: 'request-training-wren', undone: false, version: 1, created_by: w.player.id, created_at: '2026-12-11T08:00:00Z' });
  return { id, campaignId: w.campaignId, version: 1 };
}
