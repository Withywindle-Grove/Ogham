// @vitest-environment jsdom
// A cast that starts a light (the magic loop, MG6 #668; spec docs/specs/magic-loop.md, SB-8, SB-9; page 68, frames
// 68-F1 to 68-F3). Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): the
// Fen Rules, Wren a Lantern Warden whose glimmer Spark of the Fen names the light type "fen-glow", and her rushlights.
// Purposes:
//   Cast on a glimmer that brings light lights Wren's light with it, with no toast ("Spark of the Fen cast" is gone;
//   the log keeps the Undo), and At hand's light block shows the spell's light, lit for the light type's 6 turns (its own duration is words), its
//   ring "Put out Spark of the Fen" with its 6 turns inside it, its name opening the spell's entry, and no Keep lit
//   row. The rushlight lit before is put out with its time kept.
//   The log's Undo of the cast puts the spell's light out and relights the rushlight as it was; once the rushlights it
//   kept time on are handed on, that Undo is refused, as the database refuses it.
//   When the light has run out, the tile says "Ended" under the spell's name, with no Light another on it (lsc-4); its
//   ring "Light Spark of the Fen" opens the pop-up that lights the rushlight (lsc-3).
//   Off the Player tab (the Magic tab, the Party page), the "!"'s Light another on the burnt-out rushlight (no burnout
//   toast since sitting C, 19 Dec: 92-T) opens "Light which?" where the player is, with the glimmer's Cast row; closed
//   there, it does not open again by itself back on the tabs.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openMenuItem, openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TURN = 600;

/**
 * Wren, a level 1 Lantern Warden whose glimmers are always ready, with Spark of the Fen in her book and three
 * rushlights in her pack, one lit 2 turns ago (4 of its 6 turns left). `light` replaces her light row's state.
 */
function wrenWithASpark(light: Record<string, unknown> | null = null) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'warden-list', type: 'book', known: { listLevel: 0, count: 3, memorise: 'all' } },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('lightType', 'fen-glow', 'Fen glow', { duration: 6, unit: 'turn', radius: '20 ft', warnAt: 1 });
  entry('lightType', 'rushlight', 'Rushlight', { duration: 6, unit: 'turn', warnAt: 1, consumed: true });
  entry('spell', 'spark-of-the-fen', 'Spark of the Fen', { range: 'Touch', duration: 'Instant', lightTypeId: 'fen-glow', notes: 'A small green light on the tip of a finger.' });
  entry('spell', 'mire-lamp', 'Mire lamp', { range: '30 paces', duration: '6 turns' });
  entry('spellList', 'warden-list', 'Warden spells', {
    levelNames: { '0': { one: 'glimmer', many: 'glimmers' } },
    levels: [
      { level: 0, spells: ['spark-of-the-fen'] },
      { level: 1, spells: ['mire-lamp'] },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }],
    spell_book: ['spark-of-the-fen', 'mire-lamp'],
  });
  world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [{ spell: 'mire-lamp', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
  world.addMember(campaign, me, 'player', wren);
  world.tables.inventory_lines.push({ id: 'line-rush', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Rushlights', category: 'light', qty: 3, stack: 10, approval: 'approved', item_data: { lightTypeId: 'rushlight' }, source_entry_id: null, version: 1 });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 2 * TURN;
  world.tables.character_lights.push({
    id: 'light-wren', actor_id: wren, campaign_id: campaign, line_id: 'line-rush', type_id: 'rushlight', name: 'Rushlight', lit_at: 0, burn_seconds: 6 * TURN,
    full_seconds: 6 * TURN, warn_seconds: TURN, left_seconds: null, consumed: true, fuel_item: null, keep_lit: false, out_at: null, spell_id: null, before_cast: null, version: 1,
    ...light,
  });
  return { gm, me, campaign, wren };
}

async function open(person: string, tab: 'Player' | 'Magic') {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await toTab(user, tab);
  return user;
}

async function toTab(user: ReturnType<typeof userEvent.setup>, tab: 'Player' | 'Magic') {
  await openTab(user, tab);
}

const light = () => world.tables.character_lights.find((l) => l.id === 'light-wren')!;
/** The spell symbol in the light tile. */
const spellSymbol = () => document.querySelector('.light-block--tile .spark');

describe('a cast that starts a light (68-F1)', () => {
  // Purpose: a cast that brings light lights the spell light with no toast; At hand shows it, its name opening the spell.
  it('lights the spell light with no toast; At hand shows it, its name opening the spell, with no Keep lit; the rushlight keeps its time', async () => {
    const { me } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Cast Spark of the Fen' }));
    await waitFor(() => expect(light().spell_id).toBe('spark-of-the-fen'));
    expect(screen.queryByText('Spark of the Fen cast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(light()).toMatchObject({ line_id: null, spell_id: 'spark-of-the-fen', type_id: 'fen-glow', name: 'Spark of the Fen', lit_at: 2 * TURN, burn_seconds: 6 * TURN });
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')!.fuel_left_seconds).toBe(4 * TURN);

    await toTab(user, 'Player');
    const ring = await screen.findByRole('button', { name: 'Put out Spark of the Fen' });
    // The light ring holds its 6 turns (lsc-1).
    expect(ring.querySelector('.light-ring__figure')!.textContent).toBe('6');
    expect(ring.querySelector('.light-ring__word')!.textContent).toBe('turns');
    expect(screen.queryByRole('switch', { name: 'Keep lit' })).toBeNull();
    // The spell symbol stands before the name, a picture that no spoken name holds (#2371).
    expect(spellSymbol()!.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Spark of the Fen' }));
    const sheet = await screen.findByRole('dialog', { name: 'Spark of the Fen' });
    expect(within(sheet).getByText('A small green light on the tip of a finger.')).toBeTruthy();
  });

  // Purpose: the log's Undo of the cast (it has no toast) puts the spell's light out and relights the rushlight as it was.
  it("the log's Undo of the cast puts the spell light out and relights the rushlight as it was", async () => {
    const { me, campaign } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Cast Spark of the Fen' }));
    await waitFor(() => expect(light().spell_id).toBe('spark-of-the-fen'));
    expect((await undoNewestFromLog(world, { id: me, roles: { [campaign]: 'player' } }, campaign, 'character.castSpell')).ok).toBe(true);
    await waitFor(() => expect(light()).toMatchObject({ line_id: 'line-rush', spell_id: null, name: 'Rushlight', lit_at: 2 * TURN, burn_seconds: 4 * TURN }));
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')!.fuel_left_seconds ?? null).toBeNull();
    await toTab(user, 'Player');
    expect(await screen.findByRole('button', { name: 'Put out Rushlight' })).toBeTruthy();
    // A light from the pack has no spell symbol (#2371).
    expect(spellSymbol()).toBeNull();
  });

  // Purpose (#2370): a light spell turned with Reverse and then cast lights nothing: the rushlight burns on. Turned back
  // with a second Reverse, it is cast its own way and lights.
  it.each([
    { taps: 1, cast: 'Mire gloom', lit: { line_id: 'line-rush', spell_id: null, name: 'Rushlight', lit_at: 0 } },
    { taps: 2, cast: 'Mire lamp', lit: { line_id: null, spell_id: 'mire-lamp', name: 'Mire lamp', lit_at: 2 * TURN } },
  ])('Reverse tapped $taps time(s), then Cast: $cast, with the light of that way', async ({ taps, cast, lit }) => {
    const { me, wren } = wrenWithASpark();
    mireLampLights(wren, false);
    const entry = world.tables.library_entries.find((e) => e.id === 'entry-mire-lamp')!;
    entry.data = { ...(entry.data as Record<string, unknown>), reversible: true, reversed: { name: 'Mire gloom' } };
    const user = await open(me, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Cast Mire lamp' }));
    const sheet = within(await screen.findByRole('dialog', { name: /^Mire lamp/ }));
    for (let i = 0; i < taps; i += 1) await user.click(sheet.getByRole('button', { name: 'Reverse' }));
    await user.click(sheet.getByRole('button', { name: `Cast ${cast}` }));
    await waitFor(() => expect(world.tables.character_play.find((p) => p.actor_id === wren)!.spells_cast).toEqual({ '1:mire-lamp': 1 }));
    expect(light()).toMatchObject(lit);
  });
});

// The review fixes 1, 7 and 8 of #670 (…_magic_loop_cast_undo.sql), on the stand-in database.
describe("the cast's Undos", () => {
  const castLine = () => world.tables.events.filter((e) => e.type === 'character.castSpell').at(-1)!;
  const undoFromLog = (person: string, campaign: string) => {
    world.signInAs(person);
    const user: CurrentUser = { id: person, roles: { [campaign]: 'player' } };
    return runCommand(createAppRegistry(), world.db, user, undoChange, { campaignId: campaign, eventId: String(castLine().id), authorUserId: person });
  };
  // Taps the glimmer's Cast and waits for its light to be lit (the cast has no toast now).
  const castSpark = async (user: ReturnType<typeof userEvent.setup>) => {
    const before = world.tables.events.filter((e) => e.type === 'character.castSpell').length;
    await user.click(await screen.findByRole('button', { name: 'Cast Spark of the Fen' }));
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'character.castSpell').length).toBeGreaterThan(before));
  };
  const moveClock = (campaign: string, seconds: number) => {
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = seconds;
  };

  // Purpose: the first cast of an always-ready glimmer, which makes Wren's play row, is given back by the log's Undo
  // (the row is made apart from the cast, so the cast's lines are changes only).
  it("the log's Undo of the first cast, which made the play row, gives the cast back", async () => {
    const { me, campaign, wren } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await screen.findByRole('button', { name: 'Cast Spark of the Fen' });
    // The row goes once the tab is drawn (with no row the tab opens on the first spells), so the cast makes it.
    world.tables.character_play.splice(world.tables.character_play.findIndex((p) => p.actor_id === wren), 1);
    await castSpark(user);
    expect(world.tables.events.filter((e) => e.type === 'character.castSpell').every((e) => e.before !== null)).toBe(true);
    expect(await undoFromLog(me, campaign)).toMatchObject({ ok: true });
    expect(world.tables.character_play.find((p) => p.actor_id === wren)!.spells_cast).toEqual({});
    expect(light()).toMatchObject({ line_id: 'line-rush', spell_id: null, name: 'Rushlight' });
  });

  // Purpose: the log's Undo gives the rushlight back with its time, the turn that passed under the spell kept off it:
  // relit from now with the 4 turns it had left at the cast, whether undone at once or after the clock moves on.
  it("the log's Undo gives the rushlight its time back, the same whether the clock has moved little or more", async () => {
    const { me, campaign } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await castSpark(user);
    moveClock(campaign, 3 * TURN);
    expect(await undoFromLog(me, campaign)).toMatchObject({ ok: true });
    expect(light()).toMatchObject({ line_id: 'line-rush', lit_at: 3 * TURN, burn_seconds: 4 * TURN });

    moveClock(campaign, 4 * TURN);
    await castSpark(user);
    moveClock(campaign, 5 * TURN);
    expect(await undoFromLog(me, campaign)).toMatchObject({ ok: true });
    // Lit at 3 turns for 4, the cast at 4 kept 3; relit at 5 with those 3.
    expect(light()).toMatchObject({ line_id: 'line-rush', spell_id: null, lit_at: 5 * TURN, burn_seconds: 3 * TURN, left_seconds: null, before_cast: null });
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')!.fuel_left_seconds ?? null).toBeNull();
  });

  // Purpose: the log's Undo of the cast is refused once the rushlights it kept time on are handed on, as the database
  // refuses it (supabase/tests/magic-loop-cast-undo.test.ts, "handed on with the time the cast kept on it"): it would
  // change another's line. The spell's light stays, and the line keeps the 4 turns the cast kept on it.
  it("the log's Undo of the cast is refused when the rushlights have been handed on, and the line keeps its time", async () => {
    const { me, campaign } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await castSpark(user);
    world.tables.inventory_lines.find((l) => l.id === 'line-rush')!.actor_id = 'someone-else';
    expect(await undoFromLog(me, campaign)).toMatchObject({ ok: false });
    expect(light()).toMatchObject({ spell_id: 'spark-of-the-fen' });
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-rush')!.fuel_left_seconds).toBe(4 * TURN);
  });
});

const ENDED = { line_id: null, spell_id: 'spark-of-the-fen', type_id: 'fen-glow', name: 'Spark of the Fen', lit_at: null, burn_seconds: 6 * TURN, consumed: false, out_at: 2 * TURN };

/** Wren no longer knows Spark of the Fen: it leaves her book, so it is not ready. */
const forgetSpark = (wren: string) => {
  world.tables.actors.find((a) => a.id === wren)!.spell_book = ['mire-lamp'];
};

/** Mire lamp makes light too (the fen glow), ready once today; `spent`: its one casting is cast. */
const mireLampLights = (wren: string, spent: boolean) => {
  const entry = world.tables.library_entries.find((e) => e.id === 'entry-mire-lamp')!;
  entry.data = { ...(entry.data as Record<string, unknown>), lightTypeId: 'fen-glow' };
  world.tables.character_play.find((p) => p.actor_id === wren)!.spells_cast = spent ? { '1:mire-lamp': 1 } : {};
};

const ringPopup = async (user: ReturnType<typeof userEvent.setup>, ring: string, title: string) => {
  await user.click(await screen.findByRole('button', { name: ring }));
  return screen.findByRole('dialog', { name: title });
};

/** The rows' own names: the quiet line under one ("3 left", "At will") is playerPageVitals.test.tsx's. */
const rowNames = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole('button')
    .filter((b) => !/close/i.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
    .map((b) => b.textContent?.replace(/(\d+ left|At will)$/, ''));

describe('the light ended (68-F2)', () => {
  // Purpose: a spell's light that ended says "Ended" under its name, with no Light another on the tile; its ring opens
  // the pop-up, which with the glimmer still ready lists the rushlight first, then "Cast Spark of the Fen" (#1326).
  it('says "Ended" under the spell name; its ring opens "Light which?" with the rushlight, then the cast (lsc-3)', async () => {
    const { me } = wrenWithASpark(ENDED);
    const user = await open(me, 'Player');
    await screen.findByRole('button', { name: 'Light Spark of the Fen' });
    expect(screen.getByText('Ended')).toBeTruthy();
    expect(spellSymbol()).not.toBeNull();
    expect(screen.queryByText(/Burnt out/)).toBeNull();
    // No Light another on the tile (lsc-4): the ring's pop-up does its work.
    expect(screen.queryByRole('button', { name: 'Light another' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Spark of the Fen' })).toBeTruthy();
    const dialog = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    expect(rowNames(dialog)).toEqual(['Light Rushlight', 'Cast Spark of the Fen']);
  });
});

// The ring's Cast row (#1326; lsc-3; page 91, frame 91-R4): a spell Wren can cast now that makes light is one more way
// to light, after the lights, cast as the Magic tab casts it.
describe("the ring's Cast row (91-R4)", () => {
  // Purpose: with the rushlight and the glimmer ready, "Light which?" has both rows, the Cast row last; the same with
  // the glimmer not known has the rushlight alone.
  it('with another way, a ready spell adds the Cast row last', async () => {
    const { me } = wrenWithASpark(ENDED);
    const user = await open(me, 'Player');
    const withSpell = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    expect(rowNames(withSpell)).toEqual(['Light Rushlight', 'Cast Spark of the Fen']);
    cleanup();

    const again = wrenWithASparkAgain(forgetSpark);
    const user2 = await open(again.me, 'Player');
    const without = await ringPopup(user2, 'Light Spark of the Fen', 'Light which?');
    expect(rowNames(without)).toEqual(['Light Rushlight']);
    expect(within(without).queryByRole('button', { name: /^Cast/ })).toBeNull();
  });

  // Purpose: a tap on the Cast row casts as the Magic tab does: the pop-up closes, the spell's light is lit, and the
  // light is lit, and no "Spark of the Fen cast" toast shows; the log's Undo puts the spell's light out again.
  it('a tap casts the spell and closes the pop-up, with no toast; the log’s Undo puts the light out', async () => {
    const { me, campaign } = wrenWithASpark(ENDED);
    const user = await open(me, 'Player');
    const dialog = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    await user.click(within(dialog).getByRole('button', { name: /^Cast Spark of the Fen/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Light which?' })).toBeNull());
    await waitFor(() => expect(light()).toMatchObject({ line_id: null, spell_id: 'spark-of-the-fen', name: 'Spark of the Fen', lit_at: 2 * TURN, burn_seconds: 6 * TURN }));
    expect(await screen.findByRole('button', { name: 'Put out Spark of the Fen' })).toBeTruthy();
    expect(screen.queryByText('Spark of the Fen cast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, { id: me, roles: { [campaign]: 'player' } }, campaign, 'character.castSpell')).ok).toBe(true);
    await waitFor(() => expect(light()).toMatchObject({ spell_id: 'spark-of-the-fen', lit_at: null, out_at: 2 * TURN }));
  });

  /** Holds the answer of each cast until `release`; `refusal`: the database then refuses it. */
  function holdCasts(refusal?: string) {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    const sent = vi.fn();
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'cast_spell') return rpc(name, args);
      sent();
      return gate.then(() => (refusal ? { data: null, error: { message: refusal } } : rpc(name, args)));
    }) as never);
    return { release: () => release(), sent };
  }

  // Purpose (#1398): a cast that the database refuses leaves "Light which?" open and says so from the tapped row, with no
  // toast; nothing is lit, and the row can be tapped again.
  it('a refused cast is said from its row, the pop-up still open, with no toast', async () => {
    const { me } = wrenWithASpark(ENDED);
    const user = await open(me, 'Player');
    const dialog = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    const { release, sent } = holdCasts('Something broke.');
    release();
    await user.click(within(dialog).getByRole('button', { name: /^Cast Spark of the Fen/ }));
    await waitFor(() => expect(document.querySelector('.button-tip')).not.toBeNull());
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Light which?' })).toBeTruthy();
    expect(light()).toMatchObject({ lit_at: null });
    await user.click(within(dialog).getByRole('button', { name: /^Cast Spark of the Fen/ }));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
  });

  // Purpose (#1398): the row stays while its cast is being answered, so a second tap on it must not spend a second casting.
  it('a second tap while the cast is being answered casts nothing more; the answer closes the pop-up', async () => {
    const { me } = wrenWithASpark(ENDED);
    const user = await open(me, 'Player');
    const dialog = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    const { release, sent } = holdCasts();
    const row = within(dialog).getByRole('button', { name: /^Cast Spark of the Fen/ });
    await user.click(row);
    await user.click(row);
    expect(screen.getByRole('dialog', { name: 'Light which?' })).toBeTruthy();
    release();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Light which?' })).toBeNull());
    expect(await screen.findByRole('button', { name: 'Put out Spark of the Fen' })).toBeTruthy();
    expect(sent).toHaveBeenCalledTimes(1);
  });

  // Purpose (#1398; 92-10): closed while the cast is being answered, the pop-up has no row to say a refusal from, so the
  // error toast says it.
  it('closed before the answer, a refusal is an error toast', async () => {
    const { me } = wrenWithASpark(ENDED);
    const user = await open(me, 'Player');
    const dialog = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    const { release } = holdCasts('Something broke.');
    await user.click(within(dialog).getByRole('button', { name: /^Cast Spark of the Fen/ }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Light which?' })).toBeNull());
    release();
    await waitFor(() => expect(document.querySelector('.toast')).not.toBeNull());
    expect(document.querySelector('.button-tip')).toBeNull();
  });

  // Purpose: with the spell the only way (no rushlights carried), the pop-up is "Light which?" with the one Cast row,
  // and nothing says there is nothing to light (91-R4). Without the spell, "Nothing to light" says so.
  it('with the spell the only way, "Light which?" with the one Cast row; without it, nothing to light', async () => {
    const { me } = wrenWithASparkAgain(dropRushlights);
    const user = await open(me, 'Player');
    const only = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    expect(rowNames(only)).toEqual(['Cast Spark of the Fen']);
    expect(within(only).queryByText(/nothing else to light/i)).toBeNull();
    cleanup();

    const again = wrenWithASparkAgain((wren) => {
      dropRushlights(wren);
      forgetSpark(wren);
    });
    const user2 = await open(again.me, 'Player');
    const none = await ringPopup(user2, 'Light Spark of the Fen', 'Nothing to light');
    expect(within(none).getByText('No refills, and nothing else to light.')).toBeTruthy();
    expect(within(none).queryByRole('button', { name: /^Cast/ })).toBeNull();
  });

  // Purpose: a light spell with no casting left today, or not known, gives no Cast row; the same spell with its
  // casting left gives one, at its level after the glimmer.
  it('a spent light spell, or one not known, gives no Cast row; ready, it does', async () => {
    const spent = wrenWithASparkAgain((wren) => {
      forgetSpark(wren);
      mireLampLights(wren, true);
    });
    const user = await open(spent.me, 'Player');
    const one = await ringPopup(user, 'Light Spark of the Fen', 'Light which?');
    expect(rowNames(one)).toEqual(['Light Rushlight']);
    expect(within(one).queryByRole('button', { name: /^Cast/ })).toBeNull();
    cleanup();

    const ready = wrenWithASparkAgain((wren) => mireLampLights(wren, false));
    const user2 = await open(ready.me, 'Player');
    const both = await ringPopup(user2, 'Light Spark of the Fen', 'Light which?');
    expect(rowNames(both)).toEqual(['Light Rushlight', 'Cast Spark of the Fen', 'Cast Mire lamp']);
  });
});

// The "!" off the Player tab (lsc-b1; delta review 2 of PR 1349, Important 1 and nit 6): its "Light another"
// opens the ring's pop-up wherever the player is, with the Cast row of a light spell ready now.
describe('the "!"\'s Light another off the Player tab', () => {
  /** The GM moves the clock on by `n` turns, outside Wren's screen; her rushlight burns out in the same move. */
  const gmMoves = async (gm: string, me: string, campaign: string, n: number) => {
    world.signInAs(gm);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    expect((await world.db.rpc('advance_clock', { campaign, by_seconds: n * TURN, seen_version: clock.version as number } as never)).error).toBeNull();
    world.signInAs(me);
  };
  // No burnout toast (92-T over lsc-b1, sitting C 19 Dec): the "!" holds the burnt-out light, with Light another.
  const lightAnother = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: /^Urgent, \d+ waiting$/ }));
    const urgent = await screen.findByRole('dialog', { name: 'Urgent' });
    const item = within(urgent).getByText('Your rushlight burnt out').closest('section') as HTMLElement;
    await user.click(within(item).getByRole('button', { name: 'Light another' }));
    return screen.findByRole('dialog', { name: 'Light which?' });
  };

  // Purpose: nit 6: on the Magic tab, the "!"'s Light another opens "Light which?" with the rushlight, then the Cast
  // row of the glimmer ready now; nothing is lit by the tap alone.
  it('on the Magic tab, opens "Light which?" with the Cast row', async () => {
    const { gm, me, campaign } = wrenWithASpark();
    const user = await open(me, 'Magic');
    await screen.findByRole('button', { name: 'Cast Spark of the Fen' });
    await gmMoves(gm, me, campaign, 4);
    const dialog = await lightAnother(user);
    expect(rowNames(dialog)).toEqual(['Light Rushlight', 'Cast Spark of the Fen']);
    expect(light().lit_at).toBeNull();
  });

  // Purpose: Important 1: on the Party page (no tab shown), the "!"'s Light another opens the same pop-up there, not
  // later; closed there, it does not open again by itself once the player is back on the tabs.
  it('on the Party page, opens "Light which?" there; back on the tabs, no pop-up opens by itself', async () => {
    const { gm, me, campaign } = wrenWithASpark();
    const user = await open(me, 'Player');
    await screen.findByRole('button', { name: 'Put out Rushlight' });
    await openMenuItem(user, 'Party');
    await screen.findByRole('form', { name: 'Found a party' });
    await gmMoves(gm, me, campaign, 4);
    const dialog = await lightAnother(user);
    expect(rowNames(dialog)).toEqual(['Light Rushlight', 'Cast Spark of the Fen']);
    expect(screen.getByRole('form', { name: 'Found a party' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Light which?' })).toBeNull());
    await user.click(screen.getByRole('button', { name: '‹ Wren' }));
    await screen.findByRole('button', { name: 'Light Rushlight' });
    expect(screen.queryByRole('dialog', { name: 'Light which?' })).toBeNull();
    expect(light().lit_at).toBeNull();
  });
});

/** Wren carries no rushlights: only the spell can light. */
function dropRushlights(wren: string) {
  world.tables.inventory_lines.splice(world.tables.inventory_lines.findIndex((l) => l.actor_id === wren && l.id === 'line-rush'), 1);
}

/** A fresh world with Wren's spell light ended, then `change` applied to her. */
function wrenWithASparkAgain(change: (wren: string) => void) {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  const made = wrenWithASpark(ENDED);
  change(made.wren);
  return made;
}
