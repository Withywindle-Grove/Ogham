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

const state = vi.hoisted(() => ({ toasts: [] as { text: string; onUndo?: () => void }[] }));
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
}));

const { GiveXp } = await import('./GiveXp.tsx');

afterEach(cleanup);
beforeEach(() => {
  state.toasts = [];
});

function setup() {
  const run = vi.fn(async () => ({ value: { actorIds: ['w'], line: null }, on: { table: 'actors' as const, id: 'w' } }));
  const undo = vi.fn();
  const onClose = vi.fn();
  render(<GiveXp db={{} as Db} campaignId="c" setting={null} run={run} undo={undo} onClose={onClose} />);
  return { run, undo, onClose, user: userEvent.setup() };
}

describe('Give XP or a level… (75-G1, G2)', () => {
  // Purpose (stories 72, 73; 75-G1): everything the frame draws, the party's characters already chosen.
  it('draws XP · A level, To, How much each, Why and the one accent', async () => {
    const { user } = setup();
    const pop = screen.getByRole('dialog', { name: 'Give XP or a level' });
    expect(within(pop).getByRole('button', { name: 'XP' })).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'A level' })).toBeTruthy();
    expect(await within(pop).findByText('Wren, Odo, Sister Hale')).toBeTruthy();
    await user.type(within(pop).getByLabelText('How much each'), '150');
    expect(within(pop).getByText('Taken at once, with no wait for safety. The log says why.')).toBeTruthy();
    expect(within(pop).getByRole('button', { name: 'Give 150 XP to 3' }).className).toContain('button-primary');
    expect(pop.querySelectorAll('.button-primary')).toHaveLength(1);
  });

  // Purpose (hard rule 10; LU9 builds A level): A level is never dead: it says why in a pop-up.
  it('says A level comes with the level-up', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'A level' }));
    expect(await screen.findByText('A level comes with the level-up')).toBeTruthy();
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
