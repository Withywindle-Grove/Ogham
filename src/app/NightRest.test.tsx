// @vitest-environment jsdom
// The GM's rest prompt's Sheet (NightRest.tsx; dec-8 piece D, mp-5). Invented names: Wren, Brother Alder, Pike and
// his Bird friend.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { chooseSpells, firstSpellsOpen } from '../modules/characters/magicState.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import type { RestRow } from '../modules/characters/magicView.ts';
import { loadCharacterPlay } from '../modules/characters/playState.ts';
import { nightResults } from '../modules/expedition/nightRules.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { applyNightRest, loadRestCharacters, NightRestSheet, type Rester } from './NightRest.tsx';

afterEach(() => cleanup());

const caster = (id: string): RestRow => ({ characterId: id, caster: true, becomeReady: [], castsCleared: {}, usesBack: [] });
const ROWS: RestRow[] = [caster('wren'), caster('alder'), { characterId: 'pike', caster: false, becomeReady: [], castsCleared: {}, usesBack: [{ name: 'Bird friend', uses: 1, spent: 1 }] }];
const NAMES = new Map([
  ['wren', 'Wren'],
  ['alder', 'Brother Alder'],
  ['pike', 'Pike'],
]);

describe("A night's rest (the GM's rest prompt)", () => {
  // Purpose: each row is the ruled switch (ds-1c) named by the character, in the order given, every one on at the
  // start; there is no instruction line (mc-46); Pike's power is the line under his; a tap switches one off and a
  // second tap back, and Apply rest hands over the marks as they stand.
  it('a switch a character, in order, all on; a tap switches; Apply hands over the marks', async () => {
    const onApply = vi.fn();
    const user = userEvent.setup();
    render(<NightRestSheet rows={ROWS} names={NAMES} onApply={onApply} onClose={() => {}} />);
    const sheet = within(screen.getByRole('dialog', { name: "A night's rest" }));
    const switches = within(sheet.getByRole('group', { name: 'Who rested' })).getAllByRole('switch');
    expect(switches.map((s) => [s.textContent, s.getAttribute('aria-checked')])).toEqual([
      ['Wren', 'true'],
      ['Brother Alder', 'true'],
      ['Pike', 'true'],
    ]);
    expect(sheet.getByText('Who gets their magic back?')).toBeTruthy();
    expect(sheet.queryByText(/Tap a mark/)).toBeNull();
    expect(sheet.getByText('Bird friend, once a rest')).toBeTruthy();
    await user.click(sheet.getByRole('switch', { name: 'Brother Alder' }));
    expect(sheet.getByRole('switch', { name: 'Brother Alder' }).getAttribute('aria-checked')).toBe('false');
    await user.click(sheet.getByRole('switch', { name: 'Pike' }));
    await user.click(sheet.getByRole('switch', { name: 'Pike' }));
    await user.click(sheet.getByRole('button', { name: 'Apply rest' }));
    expect(onApply).toHaveBeenCalledWith({ wren: true, alder: false, pike: true });
  });

  // Purpose (#790 review, items 3 and 6): a refused full rest writes no spells at all; after a full rest that went
  // through, a caster whose own change is refused is named, and the others still get theirs.
  it('Apply rest: no spells after a refused full rest; a refused caster is named', async () => {
    const play = (over: Partial<Rester['rest']['play']>) => ({ prepared: [{ spell: 'marsh-light', level: 1 }], chosen: null, spellsCast: { '1:marsh-light': 1 }, usesSpent: {}, ...over });
    const rester = (id: string, name: string): Rester => ({
      ref: { id, campaignId: 'c', ownerType: 'user', ownerUserId: null, approval: 'approved', archived: false },
      name,
      rest: { id, slots: [1], powers: [], play: play({}) },
    });
    const resters = [rester('wren', 'Wren'), rester('ash', 'Ash')];
    const marks = { wren: true, ash: true };

    const act = vi.fn(async () => null);
    expect(await applyNightRest({ resters, marks, act, fullRest: async () => false })).toEqual({ done: false, notBack: [] });
    expect(act).not.toHaveBeenCalled();

    const some = vi.fn(async (_command: unknown, input: { character: { id: string } }) => (input.character.id === 'ash' ? null : {}));
    const result = await applyNightRest({ resters, marks, act: some as never, fullRest: async () => true });
    expect(result).toEqual({ done: true, notBack: ['Ash'] });
    expect(some).toHaveBeenCalledTimes(2);
  });

  // Purpose (ic-1, ap-4; pq-1): Apply rest is the shared stacked button, primary, the set's night-sleep icon at the left
  // of its word (#1130), never the icon alone; and the sheet, the piece's own surface, is in the book's scope.
  it("Apply rest is a primary stacked button with night-sleep; the sheet is in the book's scope", () => {
    render(<NightRestSheet rows={ROWS} names={NAMES} onApply={() => {}} onClose={() => {}} />);
    const sheet = screen.getByRole('dialog', { name: "A night's rest" });
    const apply = within(sheet).getByRole('button', { name: 'Apply rest' });
    expect(apply.classList.contains('stacked-button')).toBe(true);
    expect(apply.classList.contains('button-primary')).toBe(true);
    expect([...apply.children].map((child) => child.tagName.toLowerCase())).toEqual(['svg', 'span']);
    expect(apply.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['night-sleep'].d);
    expect(apply.querySelector('span')!.textContent).toBe('Apply rest');
    expect(sheet.closest('.book-type') ?? (sheet.classList.contains('book-type') ? sheet : null)).not.toBeNull();
  });

  // Purpose: the sheet's one accent is Apply rest, and there is no Cancel beside its ✕ (mc-78); ✕ closes without applying.
  it('one accent, no Cancel; ✕ closes and applies nothing', async () => {
    const onApply = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<NightRestSheet rows={ROWS} names={NAMES} onApply={onApply} onClose={onClose} />);
    const sheet = screen.getByRole('dialog', { name: "A night's rest" });
    expect([...sheet.querySelectorAll('.button-primary')].map((b) => b.textContent)).toEqual(['Apply rest']);
    expect(within(sheet).queryByRole('button', { name: 'Cancel' })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
  });
});

describe("A night's rest closes the first spells (fsr-5)", () => {
  const registry = createAppRegistry();
  const lamp = [{ spell: 'mire-lamp', level: 1 }];
  const fog = [{ spell: 'fog-ring', level: 1 }];
  function table() {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.addMember(campaign, sam, 'player');
    const wren: CharacterRef = { id: world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' }), campaignId: campaign, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false };
    const as = (id: string): CurrentUser => {
      world.signInAs(id);
      return { id, roles: { [campaign]: id === gm ? 'gm' : 'player' } };
    };
    const play = async () => (await loadCharacterPlay(world.db, wren.id))!;
    const rest = async () =>
      applyNightRest({
        resters: [{ ref: wren, name: 'Wren', rest: { id: wren.id, slots: [1], powers: [], play: await play() } }],
        marks: { [wren.id]: true },
        act: async (command, input) => {
          const done = await runCommand(registry, world.db, as(gm), command, input);
          return done.ok ? done.value : null;
        },
        fullRest: async () => true,
      });
    const undoRest = () => {
      const line = world.tables.events.find((e) => e.type === 'character.setSpells')!;
      return runCommand(registry, world.db, as(gm), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm });
    };
    const choose = (chosen: typeof lamp) => runCommand(registry, world.db, as(sam), chooseSpells, { character: wren, chosen, slots: [1] });
    return { world, play, rest, undoRest, choose };
  }

  // Purpose: after Apply rest a new caster is marked rested, so a choice waits for the next rest; Undo of the rest's
  // line from the log brings the first spells back, and the next choice is ready at once.
  it('Apply rest marks a new caster rested; Undo of its line from the log opens the first spells again', async () => {
    const { play, rest, undoRest, choose } = table();
    await choose(lamp);
    expect(await play()).toMatchObject({ prepared: lamp, chosen: null, restedOnce: false });
    expect(await rest()).toEqual({ done: true, notBack: [] });
    expect(await play()).toMatchObject({ prepared: lamp, restedOnce: true });
    expect(firstSpellsOpen(await play())).toBe(false);
    expect(await undoRest()).toMatchObject({ ok: true });
    expect(firstSpellsOpen(await play())).toBe(true);
    await choose(fog);
    expect(await play()).toMatchObject({ prepared: fog, chosen: null });
  });

  // Purpose (honest note, not a ruling): a caster with no play row at all whose first rest makes the row keeps that
  // rest, as any Undo of a row's making is refused; nothing ready is lost, and a choice then waits for the next rest.
  it("a first rest that made the caster's row can't be undone, as any row's making can't", async () => {
    const { play, rest, undoRest } = table();
    expect(firstSpellsOpen(await play())).toBe(true);
    await rest();
    expect(await play()).toMatchObject({ prepared: [], restedOnce: true });
    expect(await undoRest()).toMatchObject({ ok: false, message: "Making or deleting things can't be undone." });
  });
});

// The patron's penalty at the rest (MP-2 #990; stories 56 and 57). Brother Aldo's patron, the Lantern Saint, withholds
// his level 2 prayers; Wenna Rook has no standing (favoured).
describe("A night's rest under the patron's penalty (MP-2)", () => {
  function world() {
    const w = createFakeDb();
    const gm = w.addPerson('priya@lantern.example', 'Priya');
    const sam = w.addPerson('sam@lantern.example', 'Sam');
    const campaign = w.addCampaign('The Ash Barrows', gm);
    w.addMember(campaign, sam, 'player');
    const aldo = w.addCharacter(campaign, 'Brother Aldo', { ownerId: sam, approval: 'approved' });
    const wenna = w.addCharacter(campaign, 'Wenna Rook', { ownerId: sam, approval: 'approved' });
    const chosen = [{ spell: 'mend-wounds', level: 1 }, { spell: 'lamp-of-the-saint', level: 2 }];
    for (const id of [aldo, wenna]) w.tables.character_play.push({ actor_id: id, campaign_id: campaign, prepared: [], uses_spent: {}, chosen, spells_cast: {}, rested_once: true });
    w.tables.patron_standings.push({ actor_id: aldo, campaign_id: campaign, favoured: false, since: 60, rolls: null, spells_a_day: [{ level: 2, count: 0 }], other: null, why: null, atone: null });
    w.signInAs(gm);
    return { w, gm, campaign, aldo, wenna, chosen };
  }

  // Purpose: the rest's read gives each character the cut of their patron's penalty; one with no standing has none.
  it('each character carries their cut; none without a standing', async () => {
    const { w, aldo, wenna } = world();
    const resters = await loadRestCharacters(w.db, null, [aldo, wenna]);
    expect(resters?.map((r) => r.rest.limits)).toEqual([{ cut: [{ level: 2, count: 0 }] }, { cut: [] }]);
  });

  // Purpose: Apply rest makes Aldo's chosen spells ready less the withheld level, through the GM's set; Wenna's whole.
  it("Apply rest withholds Aldo's level 2 and gives Wenna hers whole", async () => {
    const { w, gm, campaign, aldo, wenna, chosen } = world();
    const registry = createAppRegistry();
    const user: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
    const resters = (await loadRestCharacters(w.db, null, [aldo, wenna]))!;
    const result = await applyNightRest({
      resters,
      marks: { [aldo]: true, [wenna]: true },
      act: async (command, input) => {
        const done = await runCommand(registry, w.db, user, command, input);
        return done.ok ? done.value : null;
      },
      fullRest: async () => true,
    });
    expect(result).toEqual({ done: true, notBack: [] });
    expect((await loadCharacterPlay(w.db, aldo))?.prepared).toEqual([{ spell: 'mend-wounds', level: 1 }]);
    expect((await loadCharacterPlay(w.db, wenna))?.prepared).toEqual(chosen);
  });
});

// A rest with one of a mage's books lost (#2204). Wenna Rook, a book caster, holds Glimmer in the home book and Reed
// whisper in the river book, which is lost; both are cast. Brother Aldo prays, and has the same rows by mistake.
describe("A night's rest with a lost spell book (#2204)", () => {
  const GLIMMER = { spell: 'glimmer', level: 1 };
  const REED = { spell: 'reed-whisper', level: 1 };
  const casterClass = (id: string, type: string) => entryOf('class', { id, name: id, spellcasting: { type }, progression: [{ level: 1, spellSlots: [2] }] });
  const setting = settingOfEntries([
    casterClass('reed-reader', 'book'),
    casterClass('lantern-warden', 'divine'),
    entryOf('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['spellSlots'] }),
  ]);

  function world(state: 'lost' | 'destroyed' | null) {
    const w = createFakeDb();
    const gm = w.addPerson('priya@lantern.example', 'Priya');
    const campaign = w.addCampaign('The Ash Barrows', gm);
    const add = (name: string, classRef: string) => {
      const id = w.addCharacter(campaign, name, { approval: 'approved' });
      Object.assign(w.tables.actors.find((a) => a.id === id)!, { level: 1, classes: [{ classRef, level: 1, xp: 0 }], spell_book: ['glimmer', 'reed-whisper'] });
      w.tables.character_play.push({ actor_id: id, campaign_id: campaign, prepared: [GLIMMER, REED], uses_spent: {}, chosen: null, spells_cast: { '1:glimmer': 1, '1:reed-whisper': 1 }, rested_once: true });
      const book = (n: number, more: Record<string, unknown>) => w.tables.spell_books.push({ id: `${id}-book-${n}`, campaign_id: campaign, actor_id: id, place: n, undone: false, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z', ...more });
      book(1, { name: 'Home book', state: null, spells: ['glimmer'] });
      book(2, { name: 'River book', state, spells: ['reed-whisper'] });
      return id;
    };
    const wenna = add('Wenna Rook', 'reed-reader');
    const aldo = add('Brother Aldo', 'lantern-warden');
    w.signInAs(gm);
    const user: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
    return { w, user, wenna, aldo };
  }

  // Purpose: Apply rest reads the books: Wenna gets the home book's spell alone; with the book found, both. A caster who
  // prays has no book to lose.
  it.each([
    ['lost', [GLIMMER]],
    ['destroyed', [GLIMMER]],
    [null, [GLIMMER, REED]],
  ] as const)('Apply rest, the river book %s', async (state, back) => {
    const { w, user, wenna, aldo } = world(state);
    const registry = createAppRegistry();
    const resters = (await loadRestCharacters(w.db, setting, [wenna, aldo]))!;
    await applyNightRest({
      resters,
      marks: {},
      act: async (command, input) => {
        const done = await runCommand(registry, w.db, user, command, input);
        return done.ok ? done.value : null;
      },
      fullRest: async () => true,
    });
    expect(await loadCharacterPlay(w.db, wenna)).toMatchObject({ prepared: back, chosen: null, spellsCast: {} });
    expect(await loadCharacterPlay(w.db, aldo)).toMatchObject({ prepared: [GLIMMER, REED], chosen: null, spellsCast: {} });
  });

  // Purpose: the Scene's night gives the same spells in the morning as Apply rest does.
  it("the night's morning brings back the same", async () => {
    const { w, wenna, aldo } = world('lost');
    const people = (await loadRestCharacters(w.db, setting, [wenna, aldo]))!.map((r) => r.rest);
    expect(nightResults(people, new Set([wenna, aldo]), null).map((r) => [r.characterId, r.spells])).toEqual([
      [wenna, { ready: [GLIMMER] }],
      [aldo, { ready: [GLIMMER, REED] }],
    ]);
  });
});

// The powers of a class with no spell slots (#1998; 104-A8). Sedge, a Marsh keeper, has used one power: Call the eels
// (twice a day), Reed breath (once a rest) or Tide call (once a week).
describe("A night's rest and the powers of a class with no slots (#1998)", () => {
  const power = (id: string, name: string, usage: object) => entryOf('spell', { id, name, usage });
  const setting = settingOfEntries([
    entryOf('class', { id: 'marsh-keeper', name: 'Marsh keeper', spellcasting: { listId: 'moss-knacks', known: { listLevel: 1, memorise: 'all', byLevel: [{ level: 1, count: 3 }] } }, progression: [{ level: 1 }] }),
    entryOf('spellList', { id: 'moss-knacks', name: 'Moss knacks', levels: [{ level: 1, spells: ['call-the-eels', 'reed-breath', 'tide-call'] }] }),
    power('call-the-eels', 'Call the eels', { times: 2, per: 'day' }),
    power('reed-breath', 'Reed breath', { times: 1, per: 'rest' }),
    power('tide-call', 'Tide call', { times: 1, per: 'week' }),
  ]);
  function world(cast: Record<string, number>) {
    const w = createFakeDb();
    const gm = w.addPerson('priya@lantern.example', 'Priya');
    const campaign = w.addCampaign('The Ash Barrows', gm);
    const sedge = w.addCharacter(campaign, 'Sedge', { approval: 'approved' });
    Object.assign(w.tables.actors.find((a) => a.id === sedge)!, { level: 1, classes: [{ classRef: 'marsh-keeper', level: 1, xp: 0 }], spell_book: ['call-the-eels', 'reed-breath', 'tide-call'] });
    w.tables.character_play.push({ actor_id: sedge, campaign_id: campaign, prepared: [], uses_spent: {}, chosen: null, spells_cast: cast, rested_once: true });
    w.signInAs(gm);
    const user: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
    return { w, user, sedge };
  }

  // Purpose: Apply rest gives a used power back as its pack says: "a day" to all at the new day, "a rest" only to one who
  // rested, "a week" not at all.
  it.each([
    ['1:call-the-eels', true, {}],
    ['1:call-the-eels', false, {}],
    ['1:reed-breath', true, {}],
    ['1:reed-breath', false, { '1:reed-breath': 1 }],
    ['1:tide-call', true, { '1:tide-call': 1 }],
  ] as const)('Apply rest: %s, rested %s', async (key, rested, left) => {
    const { w, user, sedge } = world({ [key]: 1 });
    const registry = createAppRegistry();
    await applyNightRest({
      resters: (await loadRestCharacters(w.db, setting, [sedge]))!,
      marks: { [sedge]: rested },
      act: async (command, input) => {
        const done = await runCommand(registry, w.db, user, command, input);
        return done.ok ? done.value : null;
      },
      fullRest: async () => true,
    });
    expect((await loadCharacterPlay(w.db, sedge))?.spellsCast).toEqual(left);
  });

  // Purpose (a known limit, not a ruling): the database clears a character's casts all at once, so one power that is due
  // brings the others back too, a weekly one with a daily one.
  it('one that is due brings back the others', async () => {
    const { w, sedge } = world({ '1:call-the-eels': 1, '1:tide-call': 1 });
    const people = (await loadRestCharacters(w.db, setting, [sedge]))!.map((r) => r.rest);
    expect(nightResults(people, new Set([sedge]), null)).toEqual([{ characterId: sedge, well: true, spells: { ready: [] } }]);
  });
});
