// @vitest-environment jsdom
// Memorise (loop 9b, MP-3 #991; spec magic-tab-memorise-and-pray, Solution "Memorise" and "The book not at hand", seam
// B; page 84, frames 84-C1, 84-C2, 84-P2, approved 2026-12-10). Rendered on the stand-in database with the real commands.
// Invented names only (hard rule 2): the Fen Rules, Wenna Rook a Reed-reader (an arcane book caster), her spells
// Glimmer, Reed whisper, Ward of the fen and Unmake fear (reversed: Make fear). Purposes, in plain words:
//   1. Next rest's Memorise opens a sheet named Memorise: the rule Notice first (when the spells come back, and only the
//      book's spells), each level's head and line ("2 a day. 2 chosen"), a stepper a spell of the book (none from
//      outside it), today's set on the steppers; the two foot buttons and the rule link.
//   2. The steppers change only the sheet; Memorise saves the choice for the next rest, closes, and its toast's Undo
//      gives the choice before back; today's ready set is untouched.
//   3. + on a full level, and − on a spell not chosen, stay tappable and say why in a pop-up (hard rule 10).
//   4. A class that memorises each spell once (`duplicates: false`) refuses a second copy with a pop-up.
//   5. A reversible spell under `reverseAt: "memorise"` has its two ways on its row; Make fear chosen is saved the
//      reversed way.
//   6. A spell memorised the reversed way says "⇄ memorised as Make fear" on the tab, and Cast casts it that way,
//      never asking; its Undo gives that casting back.
//   7. Same as today saves today's set in one tap, with Undo.
//   8. While the first spells are open, the Notice says what is chosen is ready at once, Same as today is not offered,
//      and Memorise makes the choice ready now.
//   9. "Rules: Memorising spells ›" opens Magic rules at its memorising section, over the sheet.
//  10. With no book at hand (84-C2) the sheet says why and what stays, offers Spellbook and the lost books' rules link,
//      and has no stepper and no Memorise.
//  11. Every caller of Prepare still works: a divine caster's Pray opens the built Prepare.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { spellSheetView } from '../modules/characters/memorisePray.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MemoriseSheet } from './MemoriseSheet.tsx';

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

type Spell = { spell: string; level: number; reversed?: true };
const at = (spell: string, level: number): Spell => ({ spell, level });

/**
 * Wenna Rook, a level 3 Reed-reader of the Fen Rules: 2 a day at level 1 and 1 at level 2; her book holds Glimmer, Reed
 * whisper, Ward of the fen and Unmake fear (not Mire grip, which the list has). `kind` divine: Brother Aldo instead.
 */
async function wenna({
  prepared = [at('glimmer', 1), at('reed-whisper', 1)],
  chosen = null,
  rested = true,
  duplicates,
  kind = 'arcane',
}: { prepared?: Spell[]; chosen?: Spell[] | null; rested?: boolean; duplicates?: false; kind?: 'arcane' | 'divine' } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    saveCategories: [{ key: 'S', name: 'Save vs spells', short: 'Spells' }],
    magic: { text: { blocks: [{ h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Memorising spells' }, { p: 'A caster studies at dawn.' }] } },
  });
  entry('class', 'reed-reader', 'Reed-reader', {
    spellcasting:
      kind === 'arcane'
        ? { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy', reverseAt: 'memorise', ...(duplicates === false ? { duplicates: false } : {}) }
        : { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 3, hitDice: '1d8', thac0: 19, saves: { S: 13 }, spellSlots: [2, 1] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: '5 turns', notes: 'A small green light.' });
  entry('spell', 'reed-whisper', 'Reed whisper', { range: 'touch', duration: 'instant' });
  entry('spell', 'ward-of-the-fen', 'Ward of the fen', { range: 'the caster', duration: '1 turn' });
  entry('spell', 'mire-grip', 'Mire grip', { range: '70 ft' });
  entry('spell', 'unmake-fear', 'Unmake fear', { range: '60 ft', duration: '1 turn', reversible: true, reversedName: 'Make fear' });
  entry('spellList', 'fen-list', 'Fen spells', {
    levels: [
      { level: 1, spells: ['glimmer', 'reed-whisper', 'ward-of-the-fen', 'mire-grip'] },
      { level: 2, spells: ['unmake-fear'] },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Wenna Rook', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 3,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'reed-reader', level: 3, xp: 0 }],
    spell_book: ['glimmer', 'reed-whisper', 'ward-of-the-fen', 'unmake-fear'],
  });
  if (rested || prepared.length > 0) {
    world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared, chosen, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: rested });
  }
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const play = () => world.tables.character_play[0]!;

async function openMemorise(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Memorise' }));
  return within(await screen.findByRole('dialog', { name: 'Memorise' }));
}

describe('Memorise (MP-3; 84-C1, 84-P2)', () => {
  it('1. opens a sheet named Memorise: the rule first, the book’s spells by level, today’s set on the steppers, the foot', async () => {
    const user = await wenna();
    const sheet = await openMemorise(user);
    expect(screen.queryByRole('dialog', { name: 'Prepare' })).toBeNull();
    const notice = sheet.getByRole('note');
    expect(notice.textContent).toBe('Ready after your next rest: a full night’s sleep with no break, then study. Only spells in the book you have with you.');
    const one = within(sheet.getByRole('region', { name: 'Level 1' }));
    expect(one.getByText('2 a day. 2 chosen')).toBeTruthy();
    expect(one.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Glimmer', 'Reed whisper', 'Ward of the fen']);
    expect(one.queryByText('Mire grip')).toBeNull();
    expect(one.getByRole('group', { name: 'Glimmer' }).textContent).toContain('1');
    expect(within(sheet.getByRole('region', { name: 'Level 2' })).getByText('1 a day. None chosen')).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Same as today' })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Memorise' })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Rules: Memorising spells ›' })).toBeTruthy();
    // No "…" in a button's words (Francis, 11 Dec).
    expect(sheet.queryByText(/…/)).toBeNull();
  });

  it('2. the steppers change only the sheet; Memorise saves the choice, closes, and Undo gives the choice before back', async () => {
    const user = await wenna();
    const sheet = await openMemorise(user);
    const one = within(sheet.getByRole('region', { name: 'Level 1' }));
    await user.click(one.getByRole('button', { name: 'Less Reed whisper' }));
    await user.click(one.getByRole('button', { name: 'More Glimmer' }));
    expect(one.getByRole('group', { name: 'Glimmer' }).textContent).toContain('2');
    expect(play().chosen).toBeNull();
    expect(world.tables.events.some((e) => e.type === 'character.chooseSpells')).toBe(false);

    await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    await vi.waitFor(() => expect(play().chosen).toEqual([at('glimmer', 1), at('glimmer', 1)]));
    expect(play().prepared).toEqual([at('glimmer', 1), at('reed-whisper', 1)]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
    expect(await screen.findByText('Chosen for your next rest: Glimmer ×2')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(play().chosen).toBeNull());
  });

  it('3. + on a full level and − on a spell not chosen stay tappable and say why', async () => {
    const user = await wenna();
    const sheet = await openMemorise(user);
    const one = within(sheet.getByRole('region', { name: 'Level 1' }));
    await user.click(one.getByRole('button', { name: 'More Ward of the fen' }));
    const full = within(await screen.findByRole('dialog', { name: 'Level 1 is full' }));
    expect(full.getByText('Wenna Rook has 2 a day at level 1 and both are chosen. Take one out first.')).toBeTruthy();
    await user.click(full.getByRole('button', { name: 'Close' }));
    // The pop-up closed back to the sheet, which is still open.
    expect(screen.getByRole('dialog', { name: 'Memorise' })).toBeTruthy();
    await user.click(one.getByRole('button', { name: 'Less Ward of the fen' }));
    const none = within(await screen.findByRole('dialog', { name: "Ward of the fen isn't chosen" }));
    expect(none.getByText("Wenna Rook hasn't chosen Ward of the fen for the next rest, so there's none to take out.")).toBeTruthy();
  });

  it('4. a class that memorises each spell once refuses a second copy with a pop-up', async () => {
    const user = await wenna({ prepared: [at('glimmer', 1)], duplicates: false });
    const sheet = await openMemorise(user);
    const one = within(sheet.getByRole('region', { name: 'Level 1' }));
    await user.click(one.getByRole('button', { name: 'More Glimmer' }));
    const twice = within(await screen.findByRole('dialog', { name: 'Glimmer is chosen already' }));
    expect(twice.getByText('Wenna Rook’s class memorises each spell once only. Choose another spell.')).toBeTruthy();
    expect(one.getByRole('group', { name: 'Glimmer' }).textContent).toContain('1');
  });

  it('5. a reversible spell offers its two ways on its row; Make fear is saved the reversed way', async () => {
    const user = await wenna();
    const sheet = await openMemorise(user);
    const two = within(sheet.getByRole('region', { name: 'Level 2' }));
    const ways = within(two.getByRole('group', { name: 'Unmake fear: which way' }));
    expect(ways.getByRole('button', { name: 'Unmake fear' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(ways.getByRole('button', { name: 'Make fear' }));
    expect(ways.getByRole('button', { name: 'Make fear' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(two.getByRole('button', { name: 'More Unmake fear' }));
    await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    await vi.waitFor(() => expect(play().chosen).toEqual([at('glimmer', 1), at('reed-whisper', 1), { spell: 'unmake-fear', level: 2, reversed: true }]));
    expect(await screen.findByText('Chosen for your next rest: Glimmer, Reed whisper, Make fear')).toBeTruthy();
  });

  it('6. memorised the reversed way: the tab says so, and Cast casts that way, never asking; Undo gives it back', async () => {
    const user = await wenna({ prepared: [at('glimmer', 1), { spell: 'unmake-fear', level: 2, reversed: true }] });
    const level = within(screen.getByRole('region', { name: 'Level 2, 1 a day' }));
    expect(level.getByText(/⇄ memorised as Make fear/)).toBeTruthy();
    await user.click(level.getByRole('button', { name: 'Cast Unmake fear' }));
    await vi.waitFor(() => expect(play().spells_cast).toEqual({ '~2:unmake-fear': 1 }));
    expect(screen.queryByRole('dialog', { name: 'Unmake fear' })).toBeNull();
    expect(await screen.findByText('Make fear cast')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(play().spells_cast).toEqual({}));
  });

  it('7. Same as today saves today’s set in one tap, with Undo', async () => {
    const user = await wenna({ chosen: [at('ward-of-the-fen', 1)] });
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Same as today' }));
    await vi.waitFor(() => expect(play().chosen).toEqual([at('glimmer', 1), at('reed-whisper', 1)]));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
    expect(await screen.findByText('Same as today: Glimmer, Reed whisper')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(play().chosen).toEqual([at('ward-of-the-fen', 1)]));
  });

  it('8. the first spells open: the Notice says ready at once, no Same as today, and Memorise makes them ready now', async () => {
    const user = await wenna({ prepared: [], rested: false });
    const sheet = await openMemorise(user);
    expect(sheet.getByRole('note').textContent).toBe('Until your first cast or rest, what you choose is ready at once. Only spells in the book you have with you.');
    expect(sheet.queryByRole('button', { name: 'Same as today' })).toBeNull();
    await user.click(within(sheet.getByRole('region', { name: 'Level 1' })).getByRole('button', { name: 'More Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    await vi.waitFor(() => expect(play().prepared).toEqual([at('glimmer', 1)]));
    expect(await screen.findByText('Ready now: Glimmer')).toBeTruthy();
  });

  it('9. "Rules: Memorising spells ›" opens Magic rules at its section, over the sheet', async () => {
    const user = await wenna();
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Rules: Memorising spells ›' }));
    const rules = await screen.findByRole('dialog', { name: 'Magic rules' });
    expect(within(rules).getByText('A caster studies at dawn.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Memorise' })).toBeTruthy();
  });

  it('11. a divine caster’s Pray still opens the built Prepare (until MP-4)', async () => {
    const user = await wenna({ kind: 'divine' });
    await user.click(screen.getByRole('button', { name: 'Pray' }));
    expect(await screen.findByRole('dialog', { name: 'Prepare' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull();
  });
});

describe('the book not at hand (84-C2)', () => {
  it('10. says why and what stays, offers Spellbook and the lost books’ rules; no stepper and no Memorise', async () => {
    const user = userEvent.setup();
    const onBook = vi.fn();
    const onRules = vi.fn();
    const view = spellSheetView({
      klass: { spellcasting: { type: 'book', castingType: 'arcane', recover: 'restAndStudy' } },
      play: { prepared: [at('glimmer', 1)], chosen: null, spellsCast: {} },
      slots: [2],
      candidates: new Map([[1, ['glimmer']]]),
      spellData: () => ({}),
      classKeys: [],
      bookAtHand: false,
    });
    render(
      <MemoriseSheet
        view={view}
        nameOf={(s) => s}
        lineOf={() => ''}
        reversedNameOf={(s) => s}
        levelTitle={(l) => `Level ${l}`}
        manyOf={(l) => `level ${l} spells`}
        wayOf={() => 'normal'}
        emptyBook={false}
        firstSpellsOpen={false}
        onMore={vi.fn()}
        onFewer={vi.fn()}
        onWay={vi.fn()}
        onOpen={vi.fn()}
        onSameAsToday={vi.fn()}
        onMemorise={vi.fn()}
        onRules={onRules}
        onBook={onBook}
        onClose={vi.fn()}
      />,
    );
    const sheet = within(screen.getByRole('dialog', { name: 'Memorise' }));
    expect(sheet.getByText('Your spell book is not with you.')).toBeTruthy();
    expect(sheet.getByText('An arcane caster memorises only from a book at hand.')).toBeTruthy();
    expect(sheet.getByText('You keep the spells already in memory until you cast them.')).toBeTruthy();
    expect(sheet.queryAllByRole('group')).toHaveLength(0);
    expect(sheet.queryByRole('button', { name: 'Memorise' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Spellbook' }));
    expect(onBook).toHaveBeenCalledTimes(1);
    await user.click(sheet.getByRole('button', { name: 'Rules: Lost spell books ›' }));
    expect(onRules).toHaveBeenCalledWith('lostBooks');
  });
});
