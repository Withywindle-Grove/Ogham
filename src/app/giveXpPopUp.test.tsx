// @vitest-environment jsdom
// Give XP or a level…, its screen half (the level-up loop, LU6, #829; Seam 3; page 75, frames 75-G1, 75-G2). Invented
// names only (hard rule 2). In plain words:
//   1. The pop-up (75-G1): XP · A level, To naming the chosen characters, How much each, Why, the line on what happens
//      and the one accent "Give 150 XP to 3".
//   2. A level stays tappable and says, in a pop-up, that it comes with the level-up.
//   3. Give to (75-G2): Party XP and the party's circles; picking Party XP clears the people, a person clears Party XP;
//      someone with no class says why they can't be given XP. Done goes back with the pick in the To field.
//   4. Give runs xp.give with the reason, closes, and shows a toast with Undo; what is missing is said, not blocked.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { ShareFolk } from './shareXp.ts';

const state = vi.hoisted(() => ({ toasts: [] as { text: string; onUndo?: () => void }[], given: new Map<string, number[]>() as Map<string, number[]> | null }));
vi.mock('../ui/ToastHost.tsx', async (actual) => ({
  ...(await actual<typeof import('../ui/ToastHost.tsx')>()),
  useToast: () => (t: { text: string; onUndo?: () => void }) => state.toasts.push(t),
}));
const folk = (id: string, name: string, extra: Partial<ShareFolk> = {}): ShareFolk => ({
  id, name, kind: 'character', whose: null, hasClass: true, chosen: false, bonuses: [], xp: 0, level: 1, xpLevels: null, portraitAssetId: null, ...extra,
});
const PARTY = [folk('w', 'Wren', { level: 3 }), folk('o', 'Odo', { level: 2 }), folk('s', 'Sister Hale', { level: 9 }), folk('a', 'Ash', { hasClass: false }), folk('p', 'Pip', { kind: 'hireling' })];
vi.mock('./shareXp.ts', async (actual) => ({
  ...(await actual<typeof import('./shareXp.ts')>()),
  loadSharePeople: async () => PARTY,
  loadGivenLevels: async () => state.given,
}));

const { GiveXp } = await import('./GiveXp.tsx');

afterEach(cleanup);
beforeEach(() => {
  state.toasts = [];
  state.given = new Map();
});

function setup() {
  const run = vi.fn(async () => ({ value: { actorIds: ['w'], line: null }, on: { table: 'actors' as const, id: 'w' } }));
  const undo = vi.fn();
  const onClose = vi.fn();
  render(<GiveXp db={{} as Db} campaignId="c" setting={null} run={run} undo={undo} onClose={onClose} />);
  return { run, undo, onClose, user: userEvent.setup() };
}

describe('Give XP or a level (75-G1, G2)', () => {
  // Purpose (stories 72, 73; 75-G1): everything the frame draws, the party's characters already chosen; the line on
  // what happens is behind ⓘ, as its name (page 75's redraw, D6; #1330).
  it('draws XP · A level, To, How much each, Why, what happens behind ⓘ and the one accent', async () => {
    const { user } = setup();
    const pop = screen.getByRole('dialog', { name: 'Give XP or a level' });
    expect(within(pop).getByRole('button', { name: 'XP' })).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'A level' })).toBeTruthy();
    expect(await within(pop).findByText('Wren, Odo, Sister Hale')).toBeTruthy();
    await user.type(within(pop).getByLabelText('How much each'), '150');
    expect(within(pop).queryByText('Taken at once, with no wait for safety. The log says why.')).toBeNull();
    expect(within(pop).getByRole('button', { name: 'Taken at once, with no wait for safety. The log says why.' }).className).toBe('info-button');
    expect(within(pop).getByRole('button', { name: 'Give 150 XP to 3' }).className).toContain('button-primary');
    expect(pop.querySelectorAll('.button-primary')).toHaveLength(1);
  });

  // Purpose (75-G3, LU9): A level takes no amount; its line, behind ⓘ (#1330), says the XP rises to the level's start,
  // and the accent names how many get a level.
  it('draws A level: no amount, its line behind ⓘ, and "Give a level to 3"', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'A level' }));
    const pop = screen.getByRole('dialog', { name: 'Give XP or a level' });
    expect(await within(pop).findByText('Wren, Odo, Sister Hale')).toBeTruthy();
    expect(within(pop).queryByLabelText('How much each')).toBeNull();
    await user.click(within(pop).getByRole('button', { name: 'Each can level up at once, with no gate. XP below the level’s start rises to it.' }));
    expect(within(screen.getByRole('dialog', { name: 'What happens' })).getByText('Each can level up at once, with no gate. XP below the level’s start rises to it.')).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'Give a level to 3' }).className).toContain('button-primary');
    expect(pop.querySelectorAll('.button-primary')).toHaveLength(1);
  });

  // Purpose (stories 77, 78; lu-28): each character gets level.give with the reason, one at a time; the toast's Undo
  // takes each back; Party XP can't be given a level, and says so.
  it('gives a level to each with the reason, and the toast’s Undo takes each back', async () => {
    const { user, run, undo, onClose } = setup();
    run.mockImplementation((async (_c: unknown, input: { character: { id: string } }) => ({ value: {}, on: { table: 'given_levels' as const, id: `g-${input.character.id}` } })) as never);
    await user.click(screen.getByRole('button', { name: 'A level' }));
    await screen.findByText('Wren, Odo, Sister Hale');
    await user.click(screen.getByRole('button', { name: 'Give a level to 3' }));
    expect(screen.getByRole('alert').textContent).toBe('Say why. The log keeps it.');
    await user.type(screen.getByLabelText('Why'), 'At the keep’s door');
    await user.click(screen.getByRole('button', { name: 'Give a level to 3' }));
    expect(run).toHaveBeenCalledTimes(3);
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ name: 'level.give' }), expect.objectContaining({ character: expect.objectContaining({ id: 'w' }), level: 4, reason: 'At the keep’s door' }), 'At the keep’s door');
    expect(onClose).toHaveBeenCalled();
    expect(state.toasts[0]!.text).toBe('Gave a level each to 3');
    state.toasts[0]!.onUndo!();
    expect(undo.mock.calls).toEqual([
      ['level.give', { table: 'given_levels', id: 'g-w' }],
      ['level.give', { table: 'given_levels', id: 'g-o' }],
      ['level.give', { table: 'given_levels', id: 'g-s' }],
    ]);
  });

  // Purpose (#2657; 124-7): a level given before and not taken stops the gift to all, and says whose it is; when that
  // can't be read, the gift goes on and the database decides.
  it('gives nobody a level while one of them has not taken the last', async () => {
    const give = async () => {
      const { user, run } = setup();
      await user.click(screen.getByRole('button', { name: 'A level' }));
      await screen.findByText('Wren, Odo, Sister Hale');
      await user.type(screen.getByLabelText('Why'), 'A milestone');
      await user.click(screen.getByRole('button', { name: 'Give a level to 3' }));
      return run;
    };
    state.given = new Map([['o', [3]], ['w', [3]]]);
    const run = await give();
    expect((await screen.findByRole('alert')).textContent).toBe('Odo has not taken level 3 yet.');
    expect(run).not.toHaveBeenCalled();
    cleanup();
    state.given = null;
    expect(await give()).toHaveBeenCalledTimes(3);
  });

  const LIMIT = { level: 2, by: 'kindred' as const, words: 'Level 2 is the highest for a Bog folk Lantern Warden.' };
  const LAST = { level: 9, by: 'class' as const, words: 'Level 9 is the highest for a Marsh Chaplain.' };
  /** Give a level to the three, each at this highest level; answers the ids given and the levels. */
  async function atTop(tops: Record<string, ShareFolk['highest']>, press: string[]) {
    PARTY.forEach((p) => (p.highest = tops[p.id] ?? null));
    const kit = setup();
    await kit.user.click(screen.getByRole('button', { name: 'A level' }));
    await screen.findByText('Wren, Odo, Sister Hale');
    await kit.user.type(screen.getByLabelText('Why'), 'A milestone');
    await kit.user.click(screen.getByRole('button', { name: 'Give a level to 3' }));
    for (const name of press) await kit.user.click(screen.getByRole('button', { name }));
    PARTY.forEach((p) => (p.highest = null));
    return { ...kit, given: (kit.run.mock.calls as unknown as [unknown, { character: { id: string } }][]).map((c) => c[1].character.id) };
  }

  // Purpose (124-2a; clw-3): at a kindred's limit nothing is given yet; the pop-up says the limit. Leave Odo out gives
  // the level to the others, Give it anyway to all.
  it("asks first at the highest level of a kindred: leave out, or give it anyway", async () => {
    expect((await atTop({ o: LIMIT }, [])).given).toEqual([]);
    const pop = screen.getByRole('dialog', { name: 'Odo is at the highest level' });
    expect(within(pop).getByText(LIMIT.words)).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'Leave Odo out' }).className).toContain('button-primary');
    cleanup();
    expect((await atTop({ o: LIMIT }, ['Leave Odo out'])).given).toEqual(['w', 's']);
    cleanup();
    expect((await atTop({ o: LIMIT }, ['Give it anyway'])).given).toEqual(['w', 'o', 's']);
  });

  // Purpose (124-2b; clw-4): at a class's last level the GM can only leave them out.
  it("has no Give it anyway at the class's last level", async () => {
    await atTop({ s: LAST }, []);
    expect(within(screen.getByRole('dialog', { name: 'Sister Hale is at the highest level' })).queryByRole('button', { name: 'Give it anyway' })).toBeNull();
  });

  // Purpose: one at each kind of limit: the class's is asked first, then the kindred's, which the GM may still go over.
  it('asks about a last level before a limit of a kindred', async () => {
    expect((await atTop({ o: LIMIT, s: LAST }, ['Leave Sister Hale out', 'Give it anyway'])).given).toEqual(['w', 'o']);
  });

  // Purpose (124-2a, for two): one title, a line for each by name, "Leave them out".
  it('names two in one pop-up', async () => {
    const { given } = await atTop({ w: { ...LIMIT, level: 3 }, o: LIMIT }, []);
    const pop = screen.getByRole('dialog', { name: 'Wren and Odo are at the highest level' });
    expect(within(pop).getByText(`Odo: ${LIMIT.words}`)).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'Leave them out' })).toBeTruthy();
    expect(given).toEqual([]);
  });

  // Purpose: when all are left out, nothing is given and the pop-up is back with nobody picked.
  it('gives nothing when the only ones picked are left out', async () => {
    const { given, onClose } = await atTop({ w: { ...LIMIT, level: 3 }, o: LIMIT, s: { ...LAST, by: 'kindred' } }, ['Leave them out']);
    expect(given).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Pick who gets it')).toBeTruthy();
  });

  // Purpose (lu-29): a level goes to characters; Party XP picked says so in the pop-up, and nothing runs.
  it('says a level does not go to party XP', async () => {
    const { user, run } = setup();
    await user.click(screen.getByRole('button', { name: 'A level' }));
    await user.click(await screen.findByRole('button', { name: /^To/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Give to' })).getByRole('button', { name: 'Party XP, waits for safety' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Give to' })).getByRole('button', { name: 'Done' }));
    await user.type(screen.getByLabelText('Why'), 'A milestone');
    await user.click(screen.getByRole('button', { name: 'Give a level' }));
    expect(screen.getByRole('alert').textContent).toBe('A level goes to characters, not to party XP. Pick who gets it.');
    expect(run).not.toHaveBeenCalled();
  });

  // Purpose (story 74; 75-G2, ⚑ 3 as drawn): Party XP and the people clear each other; Done brings the pick back.
  it('picks Party XP or people in Give to', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: /^To/ }));
    const to = screen.getByRole('dialog', { name: 'Give to' });
    const pressed = (name: string) => within(to).getByRole('button', { name }).getAttribute('aria-pressed');
    expect(pressed('Wren, Level 3')).toBe('true');
    expect(pressed('Pip, A hireling')).toBe('false');
    expect(pressed('Party XP, waits for safety')).toBe('false');
    await user.click(within(to).getByRole('button', { name: 'Party XP, waits for safety' }));
    expect(pressed('Party XP, waits for safety')).toBe('true');
    expect(pressed('Wren, Level 3')).toBe('false');
    await user.click(within(to).getByRole('button', { name: 'Pip, A hireling' }));
    expect(pressed('Party XP, waits for safety')).toBe('false');
    expect(pressed('Pip, A hireling')).toBe('true');
    await user.click(within(to).getByRole('button', { name: 'Ash, No class yet' }));
    expect(await screen.findByText('Ash has no class yet')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Ash has no class yet' })).getByRole('button', { name: 'Close' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Give to' })).getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('dialog', { name: 'Give XP or a level' }).textContent).toContain('Pip');
  });

  // Purpose (stories 75, 76, 78): Give runs xp.give with the reason, closes, and the toast has Undo; with nothing
  // typed it says what is missing.
  it('gives with the reason, and the toast has Undo', async () => {
    const { user, run, undo, onClose } = setup();
    await screen.findByText('Wren, Odo, Sister Hale');
    await user.click(screen.getByRole('button', { name: 'Give XP to 3' }));
    expect(screen.getByRole('alert').textContent).toBe('Say how much XP each, a whole number above 0.');
    await user.type(screen.getByLabelText('How much each'), '150');
    await user.click(screen.getByRole('button', { name: 'Give 150 XP to 3' }));
    expect(screen.getByRole('alert').textContent).toBe('Say why. The log keeps it.');
    await user.type(screen.getByLabelText('Why'), 'At the keep’s door');
    await user.click(screen.getByRole('button', { name: 'Give 150 XP to 3' }));
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ name: 'xp.give' }), { campaignId: 'c', to: 'characters', gives: [{ actorId: 'w', gains: [150] }, { actorId: 'o', gains: [150] }, { actorId: 's', gains: [150] }] }, 'At the keep’s door');
    expect(onClose).toHaveBeenCalled();
    expect(state.toasts[0]!.text).toBe('Gave 150 XP each to 3');
    state.toasts[0]!.onUndo!();
    expect(undo).toHaveBeenCalledWith('xp.give', { table: 'actors', id: 'w' });
  });
});
