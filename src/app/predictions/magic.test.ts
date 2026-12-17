// @vitest-environment jsdom
// How the group "Magic and abilities" shows on the campaign store's slices (DC5, #889; docs/specs/device-copy.md, The
// taps): a cast and its Undo, a use marked, bonus hit points taken and a charge spent, each at the tap. Invented names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores } from '../../core/campaignStore.ts';
import { lastWentBack, NO_ANSWER, showUndo, TAP_LIMIT } from '../../core/commandQueue.ts';
import { createRegistry, defineCommand, failed, ok, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { SheetCharacter } from '../../core/characterSheet.ts';
import { dropUndo } from '../../core/tapUndo.ts';
import { grantBonusHp, hpKey } from '../../modules/characters/hp.ts';
import { castKey, castSpell, uncastSpell } from '../../modules/characters/magicState.ts';
import { playKey, readPlay, useAbility, type CharacterPlay } from '../../modules/characters/playState.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { useCharge } from '../../modules/inventory/charges.ts';
import { lineKey, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PlayerTab } from '../playerTabForPlayers.ts';
import { PLAYER_TAB_SLICE, SCENE_SLICE, predictedTaps, registerStorePredictions, storeMapping } from '../storePredictions.ts';

const CAMPAIGN = 'camp-reed';
const wren = { id: 'wren', campaignId: CAMPAIGN, ownerUserId: 'sam' };
const carrier: CarrierRef = { campaignId: CAMPAIGN, actorId: 'wren', locationId: null, ownerUserId: 'sam', archived: false };
const finds = () => null;

/** A Scene slice holding the characters' play rows, the host's own rows and the lines, as the store would. */
function scene({ play = {}, characters = [], lines = [] }: { play?: Record<string, Partial<CharacterPlay>>; characters?: Record<string, unknown>[]; lines?: Partial<InventoryLine>[] }): PlayersScene {
  const plays = new Map(Object.entries(play).map(([id, row]) => [id, { ...readPlay(null), ...row }]));
  return { shared: { play: plays, host: { characters }, inventory: { lines: lines as InventoryLine[], stashId: null }, finds } } as unknown as PlayersScene;
}

/** Makes each of a change's slice predictions on the value given for that slice. */
function made(change: Parameters<typeof storeMapping.slices>[0], values: Record<string, unknown>) {
  return Object.fromEntries(storeMapping.slices(change).map(({ screen, apply }) => [screen, apply(values[screen])]));
}

/** Makes a change's Undo, from the values before the tap, on the values given (each slice's now). */
function undone(change: Parameters<typeof storeMapping.slices>[0], was: Record<string, unknown>, now: Record<string, unknown>) {
  return Object.fromEntries(storeMapping.undo!(change, new Map(Object.entries(was)))!.map(({ screen, apply }) => [screen, apply(now[screen])]));
}

const playOf = (value: unknown, id = 'wren') => (value as PlayersScene).shared!.play.get(id)!;

describe('the group is gathered', () => {
  it('names the five taps of the group, each once', () => {
    // Purpose: the registry finds the group by its file alone, and no other group names one of its taps.
    expect([...predictedTaps.keys()]).toEqual(expect.arrayContaining(['character.castSpell', 'character.uncastSpell', 'character.useAbility', 'character.grantBonusHp', 'inventory.useCharge']));
  });
});

describe('a cast and its Undo shown at once', () => {
  const input = { character: wren, spell: 'mire-lamp', level: 1, name: 'Mire lamp', light: { typeId: 'glow', seconds: 600, warnSeconds: 60 } };

  it("adds one casting to today's count on the character's play row, and changes nothing else", () => {
    // Purpose: the Magic tab's dots show the cast at the tap; the light it starts and its other rows wait for the read.
    const change = castSpell.change!(input)!;
    expect(change).toEqual({ campaignId: CAMPAIGN, kind: 'character.castSpell', values: [playKey('wren')], payload: { characterId: 'wren', key: castKey(1, 'mire-lamp'), by: 1 } });
    const before = scene({ play: { wren: { spellsCast: { [castKey(1, 'mire-lamp')]: 1, [castKey(2, 'eel-ward')]: 1 }, usesSpent: { 'Reed sense': 1 } }, tam: {} } });
    const shown = made(change, { [SCENE_SLICE]: before })[SCENE_SLICE];
    expect(playOf(shown)).toEqual({ ...playOf(before), spellsCast: { [castKey(1, 'mire-lamp')]: 2, [castKey(2, 'eel-ward')]: 1 } });
    expect(playOf(shown, 'tam')).toBe(playOf(before, 'tam'));
    expect((shown as PlayersScene).shared!.finds).toBe(finds);
    expect(playOf(before).spellsCast[castKey(1, 'mire-lamp')]).toBe(1);
  });

  it('counts a cast past what is ready, leaving the refusal to the database', () => {
    // Purpose: whether a casting is left is the database's (a cap): the tap shows, and a refusal takes it back.
    const shown = made(castSpell.change!(input)!, { [SCENE_SLICE]: scene({ play: { wren: {} } }) })[SCENE_SLICE];
    expect(playOf(shown).spellsCast).toEqual({ [castKey(1, 'mire-lamp')]: 1 });
  });

  it('takes one casting back on its Undo, and the spell leaves the count at 0', () => {
    // Purpose: the toast's Undo (an uncast) shows at once as a tap of its own, and 0 reads as the row reads it.
    const change = uncastSpell.change!(input)!;
    expect(change.kind).toBe('character.uncastSpell');
    const twice = made(change, { [SCENE_SLICE]: scene({ play: { wren: { spellsCast: { [castKey(1, 'mire-lamp')]: 2 } } } }) })[SCENE_SLICE];
    expect(playOf(twice).spellsCast).toEqual({ [castKey(1, 'mire-lamp')]: 1 });
    const once = made(change, { [SCENE_SLICE]: scene({ play: { wren: { spellsCast: { [castKey(1, 'mire-lamp')]: 1 } } } }) })[SCENE_SLICE];
    expect(playOf(once).spellsCast).toEqual({});
    const none = made(change, { [SCENE_SLICE]: scene({ play: { wren: {} } }) })[SCENE_SLICE];
    expect(playOf(none).spellsCast).toEqual({});
  });

  it('leaves a Scene with no play row for the character as it is', () => {
    // Purpose: a slice that does not hold the character (someone else's, or not read) is never given a made-up row.
    const before = scene({ play: { tam: {} } });
    expect(made(castSpell.change!(input)!, { [SCENE_SLICE]: before })[SCENE_SLICE]).toBe(before);
  });
});

describe('a use marked shown at once', () => {
  it("sets the ability's uses spent as the tap sends them, and marking one back to 0 clears it", () => {
    // Purpose: the Traits row's count shows at the tap; its Undo (a use marked back) shows the same way.
    const change = useAbility.change!({ character: wren, ability: 'Reed sense', spent: 2, of: 3 })!;
    expect(change).toMatchObject({ kind: 'character.useAbility', values: [playKey('wren')] });
    const before = scene({ play: { wren: { usesSpent: { 'Reed sense': 1, 'Eel grip': 1 } } } });
    expect(playOf(made(change, { [SCENE_SLICE]: before })[SCENE_SLICE]).usesSpent).toEqual({ 'Reed sense': 2, 'Eel grip': 1 });
    const back = useAbility.change!({ character: wren, ability: 'Reed sense', spent: 0, of: 3 })!;
    expect(playOf(made(back, { [SCENE_SLICE]: before })[SCENE_SLICE]).usesSpent).toEqual({ 'Eel grip': 1 });
  });

  it('shows nothing for a count the command refuses', () => {
    // Purpose: a count past the uses, or not whole, is never shown as a value.
    expect(useAbility.change!({ character: wren, ability: 'Reed sense', spent: 4, of: 3 })).toBeNull();
    expect(useAbility.change!({ character: wren, ability: 'Reed sense', spent: 1.5, of: 3 })).toBeNull();
  });
});

describe('bonus hit points taken shown at once', () => {
  const character = { ...wren, ownerType: 'user' as const, approval: 'approved' as const, archived: false };
  const input = { character, amount: 4, source: { id: 'reed-charm', name: ' Reed charm ' }, ends: 'rest' as const };
  const columns = { bonus_hp: 4, bonus_hp_source: { id: 'reed-charm', name: 'Reed charm' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null };

  it("writes the four bonus columns on the host's row and on the Player tab's sheet, under the hit points' key", () => {
    // Purpose: the hit points box shows its bonus band at the tap, on both slices that hold it.
    const change = grantBonusHp.change!(input)!;
    expect(change).toMatchObject({ kind: 'character.grantBonusHp', values: [hpKey('wren')] });
    const sheet = { id: 'wren', hpCurrent: 9 } as SheetCharacter;
    const shown = made(change, { [SCENE_SLICE]: scene({ characters: [{ id: 'wren', hp_current: 9, bonus_hp: 2 }, { id: 'tam', hp_current: 5 }] }), [PLAYER_TAB_SLICE]: { sheets: new Map([['wren', sheet]]) } });
    expect((shown[SCENE_SLICE] as PlayersScene).shared!.host.characters).toEqual([{ id: 'wren', hp_current: 9, ...columns }, { id: 'tam', hp_current: 5 }]);
    expect((shown[PLAYER_TAB_SLICE] as PlayerTab).sheets.get('wren')).toEqual({ id: 'wren', hpCurrent: 9, bonusHp: columns });
  });

  it('keeps an end on the clock, and shows nothing for an input the command refuses', () => {
    // Purpose: the end the tap sends shows as sent; a slip (0, no source, a broken end) is never shown.
    const ends = grantBonusHp.change!({ ...input, ends: { atClock: 3600 } })!;
    expect((ends.payload as { columns: unknown }).columns).toEqual({ ...columns, bonus_hp_until_rest: false, bonus_hp_ends_at: 3600 });
    expect(grantBonusHp.change!({ ...input, amount: 0 })).toBeNull();
    expect(grantBonusHp.change!({ ...input, source: { name: '  ' } })).toBeNull();
    expect(grantBonusHp.change!({ ...input, ends: { atClock: -1 } })).toBeNull();
  });

  it('puts the bonus before back on both slices on its Undo, none where there was none', () => {
    // Purpose: the toast's Undo shows the earlier bonus (its source and end too) at once, on both slices.
    const change = grantBonusHp.change!(input)!;
    const earlier = { bonus_hp: 2, bonus_hp_source: { name: 'Eel oil' }, bonus_hp_until_rest: false, bonus_hp_ends_at: 900 };
    const sheet = { id: 'wren', hpCurrent: 9, bonusHp: earlier } as SheetCharacter;
    const was = { [SCENE_SLICE]: scene({ characters: [{ id: 'wren', hp_current: 9, ...earlier }] }), [PLAYER_TAB_SLICE]: { sheets: new Map([['wren', sheet]]) } };
    const back = undone(change, was, made(change, was));
    expect((back[SCENE_SLICE] as PlayersScene).shared!.host.characters).toEqual([{ id: 'wren', hp_current: 9, ...earlier }]);
    expect((back[PLAYER_TAB_SLICE] as PlayerTab).sheets.get('wren')!.bonusHp).toEqual(earlier);
    const bare = { [SCENE_SLICE]: scene({ characters: [{ id: 'wren', hp_current: 9 }] }), [PLAYER_TAB_SLICE]: { sheets: new Map() } };
    expect((undone(change, bare, made(change, bare))[SCENE_SLICE] as PlayersScene).shared!.host.characters[0]).toEqual({ id: 'wren', hp_current: 9, bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: null, bonus_hp_ends_at: null });
    expect(storeMapping.row!(change)).toEqual({ table: 'actors', id: 'wren' });
  });
});

describe('a charge spent shown at once', () => {
  const rod = { id: 'rod', name: 'Reed rod', chargesLeft: 3, chargesHidden: false, chargesUsed: 0, version: 4 };

  it('takes one charge off a count shown, and counts one more use on hidden charges', () => {
    // Purpose: At hand, the Pack and the item's sheet show the charge spent at the tap; a hidden total stays hidden.
    const change = useCharge.change!({ line: { id: 'rod', carrier }, hidden: false })!;
    expect(change).toEqual({ campaignId: CAMPAIGN, kind: 'inventory.useCharge', values: [lineKey('rod')], payload: { lineId: 'rod', hidden: false } });
    const lines = (value: unknown) => (value as PlayersScene).shared!.inventory!.lines;
    expect(lines(made(change, { [SCENE_SLICE]: scene({ lines: [rod] }) })[SCENE_SLICE])).toEqual([{ ...rod, chargesLeft: 2 }]);
    const hidden = useCharge.change!({ line: { id: 'rod', carrier }, hidden: true })!;
    const veiled = { ...rod, chargesLeft: null, chargesHidden: true, chargesUsed: 2 };
    expect(lines(made(hidden, { [SCENE_SLICE]: scene({ lines: [veiled] }) })[SCENE_SLICE])).toEqual([{ ...veiled, chargesUsed: 3 }]);
  });

  it('leaves a count not set, or at 0, to the refusal, and a line not in the slice to the read', () => {
    // Purpose: the prediction never shows a count the database would refuse to write.
    const change = useCharge.change!({ line: { id: 'rod', carrier }, hidden: false })!;
    const lines = (value: unknown) => (value as PlayersScene).shared!.inventory!.lines;
    expect(lines(made(change, { [SCENE_SLICE]: scene({ lines: [{ ...rod, chargesLeft: 0 }] }) })[SCENE_SLICE])).toEqual([{ ...rod, chargesLeft: 0 }]);
    expect(lines(made(change, { [SCENE_SLICE]: scene({ lines: [{ ...rod, chargesLeft: null }] }) })[SCENE_SLICE])).toEqual([{ ...rod, chargesLeft: null }]);
    const other = scene({ lines: [{ ...rod, id: 'cup' }] });
    expect(made(change, { [SCENE_SLICE]: other })[SCENE_SLICE]).toBe(other);
  });

  it('puts the count (or the hidden uses) back as the Scene held it on its Undo, found by its line', () => {
    // Purpose: the toast's Undo, which looks the use up by its line, shows the charge back at once.
    const change = useCharge.change!({ line: { id: 'rod', carrier }, hidden: false })!;
    const was = { [SCENE_SLICE]: scene({ lines: [rod] }) };
    expect((undone(change, was, made(change, was))[SCENE_SLICE] as PlayersScene).shared!.inventory!.lines).toEqual([rod]);
    const hidden = useCharge.change!({ line: { id: 'rod', carrier }, hidden: true })!;
    expect((undone(hidden, was, made(hidden, was))[SCENE_SLICE] as PlayersScene).shared!.inventory!.lines).toEqual([rod]);
    expect(undone(change, { [SCENE_SLICE]: scene({}) }, was)).toEqual({});
    expect(storeMapping.row!(change)).toEqual({ table: 'inventory_lines', id: 'rod' });
  });
});

describe('the group on the stand-in database: refused, unanswered, and an Undo shown at once', () => {
  let world: FakeWorld;
  let sam: CurrentUser;
  let answer: () => Promise<ReturnType<typeof ok<Record<string, number>>> | ReturnType<typeof failed<Record<string, number>>>>;
  let stopSlice: () => void = () => undefined;
  let unregister: () => void = () => undefined;
  // The commands as the group declares them; their sends are the test's (the database's own functions are tested in supabase/tests).
  const use = defineCommand({ ...useAbility, run: async () => answer() });
  const charge = defineCommand({ ...useCharge, run: async () => ok(2) });
  const registry = createRegistry();
  registry.register(use as never);
  registry.register(charge as never);
  const shownScene = () => campaignStore(world.db, sam.id, CAMPAIGN).snapshot<PlayersScene>(SCENE_SLICE).value!;
  const rod = { id: 'rod', name: 'Reed rod', chargesLeft: 3, chargesHidden: false, chargesUsed: 0, version: 4 };

  beforeEach(async () => {
    world = createFakeDb();
    sam = { id: 'sam', roles: { [CAMPAIGN]: 'player' } };
    unregister = registerStorePredictions();
    let tick = 0;
    const reader = async () => ({ value: scene({ play: { wren: { usesSpent: { 'Reed sense': 1 } } }, lines: [rod] }), tick: (tick += 1) });
    stopSlice = campaignStore(world.db, sam.id, CAMPAIGN).subscribe(SCENE_SLICE, reader, () => undefined);
    await vi.waitFor(() => expect(shownScene()).toBeTruthy());
  });
  afterEach(() => {
    stopSlice();
    unregister();
    clearCampaignStores(world.db, null);
    vi.useRealTimers();
  });

  it('shows a use at the tap, and puts it back with the refusal when the database refuses', async () => {
    // Purpose: pst-1: the count shows before the answer; refused, it goes back and the refusal is told, not silently.
    let refuse!: (result: ReturnType<typeof failed<Record<string, number>>>) => void;
    answer = () => new Promise((resolve) => (refuse = resolve));
    const done = runCommand(registry, world.db, sam, use, { character: wren, ability: 'Reed sense', spent: 2, of: 3 });
    expect(playOf(shownScene()).usesSpent).toEqual({ 'Reed sense': 2 });
    await vi.waitFor(() => expect(refuse).toBeDefined());
    refuse(failed('Reed sense has 3 uses.'));
    await expect(done).resolves.toMatchObject({ ok: false });
    expect(playOf(shownScene()).usesSpent).toEqual({ 'Reed sense': 1 });
    expect(lastWentBack(world.db, CAMPAIGN, playKey('wren'))).toMatchObject({ reason: 'refused', silent: false, message: 'Reed sense has 3 uses.' });
  });

  it('puts a use back with "Not saved" when the database does not answer in time', async () => {
    // Purpose: pst-9: a tap with no answer goes back and says so.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    answer = () => new Promise(() => undefined);
    const done = runCommand(registry, world.db, sam, use, { character: wren, ability: 'Reed sense', spent: 2, of: 3 });
    expect(playOf(shownScene()).usesSpent).toEqual({ 'Reed sense': 2 });
    await vi.advanceTimersByTimeAsync(TAP_LIMIT);
    await expect(done).resolves.toEqual({ ok: false, reason: 'failed', message: NO_ANSWER });
    expect(playOf(shownScene()).usesSpent).toEqual({ 'Reed sense': 1 });
    expect(lastWentBack(world.db, CAMPAIGN, playKey('wren'))).toMatchObject({ reason: 'no-answer', message: NO_ANSWER });
  });

  it("shows a charge's Undo at once by its line, and puts the use back with the fade when the Undo is refused", async () => {
    // Purpose: DC1's mechanism carries the group's Undo: the charge comes back on the tap of Undo, before any request.
    const lines = () => shownScene().shared!.inventory!.lines;
    expect(await runCommand(registry, world.db, sam, charge, { line: { id: 'rod', carrier }, hidden: false })).toMatchObject({ ok: true });
    expect(lines()).toEqual([{ ...rod, chargesLeft: 2 }]);
    const shown = showUndo(world.db, sam.id, CAMPAIGN, useCharge.name, { row: { table: 'inventory_lines', id: 'rod' } });
    expect(shown).not.toBeNull();
    expect(lines()).toEqual([rod]);
    dropUndo(shown, "That's changed since.");
    expect(lines()).toEqual([{ ...rod, chargesLeft: 2 }]);
    expect(lastWentBack(world.db, CAMPAIGN, lineKey('rod'))).toMatchObject({ reason: 'refused', silent: false });
  });
});
