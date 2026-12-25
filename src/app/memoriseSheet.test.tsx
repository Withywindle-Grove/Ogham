// @vitest-environment jsdom
// Memorise (loop 9b, MP-3 #991; spec magic-tab-memorise-and-pray, Solution: Memorise and The book not at hand, stories
// 1 to 22; page 84, frames 84-C1, 84-C2, 84-P2, approved 2026-12-10, redrawn and approved 2026-12-17). Rendered on the
// stand-in database with the real commands, as the Magic tab opens it. Invented names only (hard rule 2): the Fen Rules,
// Wenna Rook a Reed-reader (an arcane book caster), Brother Aldo (divine); Glimmer, Reed whisper, Unmake fear (reversed:
// Make fear). Purposes, each a plain sentence:
//   1. Memorise opens a sheet named Memorise: its rule behind the head's ⓘ, each level "Level 1, 2 a day", a stepper a
//      spell of the book starting from what the next rest brings, and the foot "Rules: Memorising spells ›" with Same as
//      today and Memorise.
//   2. + on a full level answers with a pop-up and adds nothing; − and + change only the sheet until Memorise saves the
//      choice, with a toast whose Undo puts back the choice before; ✕ saves nothing.
//   3. Same as today drops a choice, with a toast and Undo.
//   4. A class with `duplicates: false` refuses a second copy with a pop-up (never a disabled button).
//   5. A reversible spell under `reverseAt: "memorise"` offers its two ways; the way picked is saved, the tab says
//      "⇄ memorised as Make fear", and Cast casts that way; a choice holding both ways shows neither pressed (5c).
//   6. "Rules: Memorising spells ›" opens Spellcasting at that section.
//   7. A divine caster's Pray opens the Pray sheet (MP-4), never Memorise or Prepare.
//   8. The rule's words follow the class's recovery and say a book caster memorises only from the book at hand.
//   9. With no book at hand the sheet says why and what stays, offers Spellbook and "Rules: Lost spell books ›", and has
//      no steppers (drawn: the book's state comes with loop 9c).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { KEEPS_LINE, memoriseRule, NO_BOOK_LEAD } from './MemoriseScreen.tsx';
import { RestSheet } from './RestSheet.tsx';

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

/**
 * A level 1 caster of the Fen Rules with 2 spells a day: `kind` arcane (Wenna, a book of Glimmer, Reed whisper and
 * Unmake fear) or divine (Aldo). `duplicates`: the class's `spellcasting.duplicates`; `memoriseWay`: `reverseAt:
 * "memorise"`; `noKind`: a class that says neither arcane nor divine; `prepared` and `chosen`: the play row's.
 */
async function caster(
  kind: 'arcane' | 'divine',
  { duplicates, memoriseWay = false, prepared = [{ spell: 'glimmer', level: 1 }, { spell: 'glimmer', level: 1 }], chosen = null, noKind = false }: { noKind?: boolean; duplicates?: boolean; memoriseWay?: boolean; prepared?: Spell[]; chosen?: Spell[] | null } = {},
) {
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
  const arcane = kind === 'arcane';
  entry('class', 'reed-reader', arcane ? 'Reed-reader' : 'Lantern Warden', {
    spellcasting: arcane
      ? { listId: 'fen-list', type: 'book', ...(noKind ? {} : { castingType: 'arcane' }), recover: 'restAndStudy', ...(duplicates === undefined ? {} : { duplicates }), ...(memoriseWay ? { reverseAt: 'memorise' } : {}) }
      : { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { S: 13 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: 'Instant', notes: 'A small green light.' });
  entry('spell', 'reed-whisper', 'Reed whisper', { range: 'Touch', notes: 'The reeds carry a word.' });
  entry('spell', 'unmake-fear', 'Unmake fear', { range: '60 ft', notes: 'Courage returns.', reversible: true, reversedName: 'Make fear' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer', 'reed-whisper', 'unmake-fear'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, arcane ? 'Wenna Rook' : 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }],
    spell_book: arcane ? ['glimmer', 'reed-whisper', 'unmake-fear'] : [],
  });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared, chosen, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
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
const tiles = () => within(screen.getByRole('group', { name: 'Magic today' }));
/** The Next rest tile's switch, which only a class with no casting kind keeps (#2141, until #2145). */
const sameAsToday = () => within(screen.getByRole('group', { name: 'More magic' })).getByRole('switch', { name: 'Same as today' });

async function openMemorise(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Memorise' }));
  return within(await screen.findByRole('dialog', { name: 'Memorise' }));
}

describe('Memorise (MP-3; 84-C1, 84-P2)', () => {
  it('1. opens a sheet named Memorise: the rule behind ⓘ, "Level 1, 2 a day", a stepper a book spell, and the foot', async () => {
    const user = await caster('arcane');
    const sheet = await openMemorise(user);
    // The rule is the ⓘ's name (`redraw-17-dec`), not a line on the sheet.
    expect(sheet.getByRole('button', { name: 'Ready after your next rest: a full night’s sleep with no break, then study. Only spells in the book you have with you.' })).toBeTruthy();
    const level = within(sheet.getByRole('region', { name: 'Level 1, 2 a day' }));
    expect(level.getByRole('heading', { name: 'Level 1, 2 a day' })).toBeTruthy();
    // The steppers start from what the next rest brings (today's two Glimmers), the chosen first.
    expect(level.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Glimmer', 'Reed whisper', 'Unmake fear']);
    expect(within(level.getByRole('group', { name: 'Glimmer' })).getByText('2')).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Rules: Memorising spells ›' })).toBeTruthy();
    const foot = sheet.getByRole('button', { name: 'Memorise' }).closest('.button-group')!;
    expect([...foot.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Same as today', 'Memorise']);
    expect(sheet.getByRole('button', { name: 'Memorise' }).className).toContain('button-primary');
  });

  it('2. + on a full level explains; the steps stay in the sheet until Memorise saves them, with Undo; ✕ saves nothing', async () => {
    const user = await caster('arcane');
    let sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'More Reed whisper' }));
    expect(await screen.findByText('Level 1 is full')).toBeTruthy();
    expect(screen.getByText('Wenna Rook has 2 a day at level 1 and both are chosen. Take one out first.')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'More Reed whisper' }));
    expect(play().chosen).toBeNull();
    // ✕ leaves the choice as it was: nothing saved.
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
    expect(play().chosen).toBeNull();
    // Again, and Memorise saves it.
    sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'More Reed whisper' }));
    await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'glimmer', level: 1 }, { spell: 'reed-whisper', level: 1 }]));
    expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull();
    expect(await screen.findByText('Chosen for your next rest')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(play().chosen).toBeNull());
  });

  it('3. Same as today drops a choice, with a toast and Undo', async () => {
    const user = await caster('arcane', { chosen: [{ spell: 'reed-whisper', level: 1 }] });
    const sheet = await openMemorise(user);
    expect(within(sheet.getByRole('group', { name: 'Reed whisper' })).getByText('1')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Same as today' }));
    await waitFor(() => expect(play().chosen).toBeNull());
    expect(await screen.findByText('Today’s spells again at your next rest')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'reed-whisper', level: 1 }]));
  });

  /** From now on no read of the Scene, which brings the play row, is answered: the row on screen stays as it is. */
  function playReadsHeld() {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => PromiseLike<unknown>;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args?: unknown) => {
      const request = rpc(name, args);
      if (name === 'scene_for_players') request.then = (() => new Promise(() => undefined)) as never;
      return request;
    }) as never);
  }
  /** Memorise with one Glimmer changed for one of `spell`. */
  async function memoriseWith(user: ReturnType<typeof userEvent.setup>, spell: string, instead = 'Glimmer') {
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: `Less ${instead}` }));
    await user.click(sheet.getByRole('button', { name: `More ${spell}` }));
    await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
  }
  const glimmerAnd = (spell: string) => [{ spell: 'glimmer', level: 1 }, { spell, level: 1 }];

  // Purpose (#1991, second pass): while the row read after a save is still on its way, Same as today, in the sheet and on
  // the tab (a class with no casting kind keeps its switch there, and chooses in Prepare), knows the choice just saved
  // and drops it.
  it('3b. Same as today in the sheet drops a choice just saved, though the row on screen holds none', async () => {
    const user = await caster('arcane');
    playReadsHeld();
    await memoriseWith(user, 'Reed whisper');
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('reed-whisper')));
    await user.click((await openMemorise(user)).getByRole('button', { name: 'Same as today' }));
    await waitFor(() => expect(play().chosen).toBeNull());
  });

  it('3b. Same as today on the tab drops a choice just saved, though the row on screen holds none', async () => {
    const user = await caster('arcane', { noKind: true });
    playReadsHeld();
    await user.click(screen.getByRole('button', { name: 'Memorise' }));
    const prepare = within(await screen.findByRole('dialog', { name: 'Prepare' }));
    await user.click(prepare.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(prepare.getByRole('button', { name: 'More Reed whisper' }));
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('reed-whisper')));
    await user.click(prepare.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(sameAsToday().getAttribute('aria-checked')).toBe('false'));
    await user.click(sameAsToday());
    await waitFor(() => expect(play().chosen).toBeNull());
    await waitFor(() => expect(sameAsToday().getAttribute('aria-checked')).toBe('true'));
  });

  // Purpose (#1991, second pass): the sheet opened again starts from the choice just saved, and Undo of the second choice
  // puts the first one back, not what the row on screen held before both.
  it('3c. Undo after two choices puts the first one back, though the row on screen holds neither', async () => {
    const user = await caster('arcane');
    playReadsHeld();
    await memoriseWith(user, 'Reed whisper');
    await memoriseWith(user, 'Unmake fear', 'Reed whisper');
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('unmake-fear')));
    const undo = await screen.findAllByRole('button', { name: 'Undo' });
    await user.click(undo.at(-1)!);
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('reed-whisper')));
  });

  // Purpose (#1991, review 11): a save that answers after its sheet was closed with ✕ leaves the sheet opened since, and
  // what is picked there, alone: when it is kept, and when it is refused with the newer sheet's save waiting behind it.
  it.each(['kept', 'refused, with the next one waiting'])('3d. a save answered after its sheet was closed, %s, does not close the sheet opened since', async (how) => {
    const user = await caster('arcane');
    const answers: (() => void)[] = [];
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { upsert: (row: unknown) => { select: (columns: string) => PromiseLike<unknown> } };
      const upsert = query.upsert.bind(query);
      if (table === 'character_play')
        query.upsert = (row) => ({
          select: (columns) =>
            new Promise((done) => {
              const refuse = how !== 'kept' && answers.length === 0;
              answers.push(() => (refuse ? done({ data: null, error: { message: 'Failed to fetch' } }) : void upsert(row).select(columns).then(done)));
            }),
        });
      return query;
    }) as never);
    let sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    await waitFor(() => expect(answers).toHaveLength(1));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
    sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'More Reed whisper' }));
    if (how !== 'kept') await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    answers[0]!();
    if (how === 'kept') await screen.findByText('Chosen for your next rest');
    else await waitFor(() => expect(answers).toHaveLength(2));
    const still = within(screen.getByRole('dialog', { name: 'Memorise' }));
    expect(within(still.getByRole('group', { name: 'Reed whisper' })).getByText('1')).toBeTruthy();
    if (how === 'kept') return;
    answers[1]!();
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('reed-whisper')));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
  });

  it('4. a class that takes each spell once refuses a second copy with a pop-up, never a disabled button', async () => {
    const user = await caster('arcane', { duplicates: false, prepared: [{ spell: 'glimmer', level: 1 }] });
    const sheet = await openMemorise(user);
    const more = sheet.getByRole('button', { name: 'More Glimmer' });
    expect(more.hasAttribute('disabled')).toBe(false);
    await user.click(more);
    expect(await screen.findByText('Glimmer is chosen')).toBeTruthy();
    expect(screen.getByText('Wenna Rook can memorise Glimmer only once.')).toBeTruthy();
    expect(within(sheet.getByRole('group', { name: 'Glimmer' })).getByText('1')).toBeTruthy();
  });

  it('5. a reversible spell memorised its other way: its two ways, saved; the tab says it and Cast casts that way', async () => {
    const user = await caster('arcane', { memoriseWay: true });
    const sheet = await openMemorise(user);
    // A spell that isn't reversible has no ways; Unmake fear has both, the normal way first.
    expect(sheet.queryByRole('group', { name: 'Memorise Glimmer as' })).toBeNull();
    const ways = within(sheet.getByRole('group', { name: 'Memorise Unmake fear as' }));
    expect(ways.getByRole('button', { name: 'Unmake fear' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(ways.getByRole('button', { name: 'Make fear' }));
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'More Unmake fear' }));
    await user.click(sheet.getByRole('button', { name: 'Memorise' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'glimmer', level: 1 }, { spell: 'unmake-fear', level: 1, reversed: true }]));
  });

  it('5c. a choice holding both ways of a spell shows neither way pressed (review of PR 1320, fix line 2)', async () => {
    const both = [{ spell: 'unmake-fear', level: 1 }, { spell: 'unmake-fear', level: 1, reversed: true as const }];
    const user = await caster('arcane', { memoriseWay: true, chosen: both });
    const sheet = await openMemorise(user);
    const ways = within(sheet.getByRole('group', { name: 'Memorise Unmake fear as' }));
    expect(ways.getByRole('button', { name: 'Unmake fear' }).getAttribute('aria-pressed')).toBe('false');
    expect(ways.getByRole('button', { name: 'Make fear' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('5b. a spell ready its reversed way: "⇄ memorised as Make fear" on its row, and Cast casts it that way', async () => {
    const user = await caster('arcane', { memoriseWay: true, prepared: [{ spell: 'unmake-fear', level: 1, reversed: true }] });
    const list = within(screen.getByRole('region', { name: 'Spells' }));
    expect(list.getByText(/⇄ memorised as Make fear/)).toBeTruthy();
    await user.click(list.getByRole('button', { name: 'Cast Unmake fear' }));
    await waitFor(() => expect(play().spells_cast).toEqual({ '~1:unmake-fear': 1 }));
  });

  it('6. "Rules: Memorising spells ›" opens Spellcasting at that section', async () => {
    const user = await caster('arcane');
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Rules: Memorising spells ›' }));
    const rules = await screen.findByRole('dialog', { name: 'Spellcasting' });
    expect(within(rules).getByText('A caster studies at dawn.')).toBeTruthy();
    expect(within(rules).queryByText('A caster speaks the words aloud.')).toBeNull();
  });

  it('7. a divine caster’s Pray opens the Pray sheet, never Memorise or Prepare', async () => {
    const user = await caster('divine');
    await user.click(tiles().getByRole('button', { name: 'Pray' }));
    expect(await screen.findByRole('dialog', { name: 'Pray' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Prepare' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull();
  });
});

describe('Memorise’s rule and the book not at hand (84-C2)', () => {
  it('8. the rule follows the class’s recovery and the book; while the first spells are open, they are ready at once', () => {
    expect(memoriseRule({ recover: 'rest', bookOnly: false })).toBe('Ready after your next rest: a full night’s sleep with no break.');
    expect(memoriseRule({ recover: null, bookOnly: true })).toBe('Ready after your next rest. Only spells in the book you have with you.');
    expect(memoriseRule({ recover: 'restAndStudy', bookOnly: true }, true)).toBe('Until your first cast or rest, what you choose is ready at once.');
  });

  it('9. with no book at hand: why and what stays, Spellbook and the lost books’ rules, and no steppers', async () => {
    const user = userEvent.setup();
    const asked: string[] = [];
    const nothing = () => {};
    render(
      <RestSheet
        title="Memorise"
        info="Ready after your next rest."
        notice={
          <>
            <p className="rest-sheet__notice" role="note">
              {NO_BOOK_LEAD}
            </p>
            <p>{KEEPS_LINE}</p>
          </>
        }
        view={{ levels: [] }}
        levelTitle={(level) => `Level ${level}`}
        nameOf={(spell) => spell}
        lineOf={() => ''}
        wayOf={() => 'normal'}
        onWay={nothing}
        onMore={nothing}
        onFewer={nothing}
        onOpen={nothing}
        rules={{ label: 'Lost spell books', onOpen: () => asked.push('rules') }}
        buttons={[{ label: 'Spellbook', icon: 'spell-book', onClick: () => asked.push('book') }]}
        onClose={nothing}
      />,
    );
    const sheet = within(screen.getByRole('dialog', { name: 'Memorise' }));
    expect(sheet.getByRole('note').textContent).toContain('Your spell book is not with you.');
    expect(sheet.getByText('You keep the spells already in memory until you cast them.')).toBeTruthy();
    expect(sheet.queryAllByRole('group')).toHaveLength(0);
    await user.click(sheet.getByRole('button', { name: 'Spellbook' }));
    await user.click(sheet.getByRole('button', { name: 'Rules: Lost spell books ›' }));
    expect(asked).toEqual(['book', 'rules']);
  });
});
