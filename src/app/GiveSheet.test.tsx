// @vitest-environment jsdom
// The one Give sheet (97-G27; docs/specs/scene-build.md, SB9; #1672), drawn alone. Invented people and things. In plain
// words:
//   1. Who is offered: the party, then hirelings, animal companions, then Someone else; coin to no animal companion.
//   2. Nobody is chosen until the person chooses, and a tap on Give then says so; who got the last one is remembered.
//   3. A stack has its count in the title, "Give − 3 + dry rations" (pk-5, Francis, 2026-12-22): all of it unless
//      changed, stepped or typed; a bad count is refused with its reason.
//   4. Someone else needs a name; Send to party stash needs no one chosen.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { NamedCarrier } from '../modules/inventory/inventory.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { GiveSheet, treasureTakers } from './GiveSheet.tsx';

const carrier = (name: string, kind: string): NamedCarrier => ({ campaignId: 'campaign-reedmouth', actorId: `actor-${name.toLowerCase()}`, locationId: null, name, kind }) as NamedCarrier;
const PEOPLE = [carrier('Mutt', 'animal'), carrier('Tam', 'hireling'), carrier('Wren', 'pc'), carrier('Ash', 'pc')];

function draw(props: Partial<Parameters<typeof GiveSheet>[0]> = {}) {
  const calls = { onGive: vi.fn(), onStash: vi.fn(), onSomeoneElse: vi.fn() };
  render(
    <ToastHost>
      <GiveSheet db={{} as Db} campaignId="campaign-reedmouth" titleOf={(n) => (n > 1 ? `Give ${n} storm flasks` : 'Give the silver ring')} remember="gear" people={PEOPLE} busy={false} onClose={() => undefined} {...calls} {...props} />
    </ToastHost>,
  );
  return calls;
}
/** A tap on empty space closes a reason's pop-up and does nothing else (92-8, #2755). */
const closeReason = () => userEvent.click(screen.getByRole('dialog'));
const tapGive = () => userEvent.click(screen.getByRole('button', { name: 'Give' }));
const said = async () => (await screen.findByRole('status')).textContent;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('who gets it', () => {
  // Purpose: the party comes first, then hirelings, animal companions and Someone else, each as a row to choose; a
  // hireling's, an animal's and someone else's circles are dashed, and a quiet line under a hireling's name says so (105-6).
  it('lists the party, hirelings, animal companions and Someone else', () => {
    draw();
    expect(screen.getAllByRole('radio').map((r) => r.querySelector('.person-row__name')?.textContent)).toEqual(['Wren', 'Ash', 'Tam', 'Mutt', 'Someone else']);
    expect(screen.getAllByRole('radio').map((r) => r.querySelector('.person-row__circle--dashed') !== null)).toEqual([false, false, true, true, true]);
    expect(screen.getAllByRole('radio').map((r) => r.querySelector('.person-row__line')?.textContent ?? '')).toEqual(['', '', 'Hireling', '', '']);
  });

  // Purpose (#1870): treasure is offered to nobody dead, neither a thing nor coin.
  it('leaves out the dead', () => {
    const fallen = { ...carrier('Brannoch', 'pc'), dead: true as const };
    for (const coin of [false, true]) expect(treasureTakers([fallen, carrier('Wren', 'pc')], coin).map((c) => c.name)).toEqual(['Wren']);
  });

  // Purpose (#1660): an animal companion has no purse, so it is offered a thing and never coin; the party stash is not a
  // person, so it is not among them.
  it('offers an animal companion a thing, never coin', () => {
    const stash = { ...carrier('Party Stash', 'pc'), actorId: null, locationId: 'location-stash' } as unknown as NamedCarrier;
    expect(treasureTakers([...PEOPLE, stash], false).map((c) => c.name)).toEqual(['Mutt', 'Tam', 'Wren', 'Ash']);
    expect(treasureTakers([...PEOPLE, stash], true).map((c) => c.name)).toEqual(['Tam', 'Wren', 'Ash']);
  });

  // Purpose: nobody is chosen at first, so a quick tap on Give gives nothing away; it says what is missing.
  it('chooses nobody by itself, and Give says so', async () => {
    const { onGive } = draw();
    expect(screen.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
    await tapGive();
    expect(await said()).toContain('Choose who gets it.');
    expect(onGive).not.toHaveBeenCalled();
  });

  // Purpose: who got the last one of this kind is chosen the next time, on this device; for another kind nobody is.
  it('remembers who got the last one of the kind', async () => {
    const { onGive } = draw();
    await userEvent.click(screen.getByRole('radio', { name: 'Ash' }));
    await tapGive();
    expect(onGive).toHaveBeenCalledWith(1, expect.objectContaining({ actorId: 'actor-ash' }));
    cleanup();
    draw();
    expect(screen.getByRole('radio', { name: 'Ash' }).getAttribute('aria-checked')).toBe('true');
    cleanup();
    draw({ remember: 'coin' });
    expect(screen.getByRole('radio', { name: 'Ash' }).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: with no character and no one outside to give to, one sentence says so; the stash button stays.
  it('says when no one can take it', () => {
    draw({ people: [], onSomeoneElse: null });
    expect(screen.getByText('No character can take it yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send to party stash' })).toBeTruthy();
  });
});

describe('someone else, and the stash', () => {
  // Purpose: Someone else asks for a name, spaces are no name, and Give passes the name on.
  it('asks who it is', async () => {
    const { onSomeoneElse } = draw();
    expect(screen.queryByLabelText('Who or what gets it')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Someone else' }));
    await userEvent.type(screen.getByLabelText('Who or what gets it'), '  ');
    await tapGive();
    expect(await said()).toContain('Say who or what gets it.');
    expect(onSomeoneElse).not.toHaveBeenCalled();
    await closeReason();
    await userEvent.type(screen.getByLabelText('Who or what gets it'), 'Old Marrow');
    await tapGive();
    expect(onSomeoneElse).toHaveBeenCalledWith(1, 'Old Marrow');
  });

  // Purpose: the stash needs no one chosen; where the thing is in the stash already there is no such button.
  it('sends to the party stash in one tap, unless it is there already', async () => {
    const { onStash } = draw();
    await userEvent.click(screen.getByRole('button', { name: 'Send to party stash' }));
    expect(onStash).toHaveBeenCalledWith(1);
    cleanup();
    draw({ onStash: null });
    expect(screen.queryByRole('button', { name: 'Send to party stash' })).toBeNull();
  });

  // Purpose: the foot holds the stash, then Give, the sheet's one accent, and ends the sheet.
  it('has one accent, Give, last in the foot', () => {
    draw();
    const foot = screen.getByRole('dialog').lastElementChild!;
    expect([...foot.children].map((b) => b.textContent)).toEqual(['Send to party stash', 'Give']);
    expect(screen.getByRole('dialog').querySelectorAll('.button-primary')).toHaveLength(1);
    expect(foot.children[1]!.classList.contains('button-primary')).toBe(true);
  });
});

describe('how many', () => {
  const count = () => screen.getByLabelText<HTMLInputElement>('How many');

  const title = () => screen.getByRole('dialog').querySelector<HTMLElement>('.dialog__title')!;

  // Purpose: one thing has a plain title; a stack's holds the count, all of it at first, and says how many go.
  it('counts only a stack, in its title, starting at all of it', async () => {
    draw();
    expect(screen.queryByLabelText('How many')).toBeNull();
    expect(title().textContent).toBe('Give the silver ring');
    cleanup();
    const { onStash } = draw({ of: 12 });
    expect(count().value).toBe('12');
    expect(title().contains(count())).toBe(true);
    expect(title().textContent).toBe('Givestorm flasks');
    expect(screen.getByRole('dialog', { name: 'Give 12 storm flasks' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Lower How many' }));
    expect(screen.getByRole('dialog', { name: 'Give 11 storm flasks' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Send to party stash' }));
    expect(onStash).toHaveBeenCalledWith(11);
  });

  // Purpose (#2384): the sheet can begin at the number picked on the thing's own sheet, and it can still be changed.
  it('begins at the number it was given', async () => {
    const { onStash } = draw({ of: 12, startAt: 3 });
    expect(count().value).toBe('3');
    await userEvent.click(screen.getByRole('button', { name: 'Raise How many' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send to party stash' }));
    expect(onStash).toHaveBeenCalledWith(4);
  });

  // Purpose: a heap can be typed (20 of 240), not only stepped 220 times.
  it('takes a typed count', async () => {
    const { onStash } = draw({ of: 240 });
    await userEvent.clear(count());
    await userEvent.type(count(), '20');
    await userEvent.click(screen.getByRole('button', { name: 'Send to party stash' }));
    expect(onStash).toHaveBeenLastCalledWith(20);
  });

  // Purpose: the count stands once in the title, wherever the caller's words put it: before the thing, after it as a
  // pack writes it, with a thousands comma; a name that starts with a number keeps it.
  it.each([
    ['Give 1,240 herons', 1240, 'Giveherons'],
    ['Give Reed arrows ×18', 18, 'GiveReed arrows'],
    ['Give 10 span rope ×3', 3, 'Give10 span rope'],
    ['Give 7 from a quiver of reed arrows', 7, 'Givefrom a quiver of reed arrows'],
  ])('takes the count out of %s', (said, of, shown) => {
    draw({ of, titleOf: () => said });
    expect(title().textContent).toBe(shown);
  });

  // Purpose: 0, a word, or more than there is gives nothing and says why; so does a step past either end.
  it.each([
    ['0', 'Say how many: a whole number, 1 or more.'],
    ['two', 'Say how many: a whole number, 1 or more.'],
    ['999', '12 at most.'],
  ])('refuses %s with its reason', async (typed, why) => {
    const { onStash } = draw({ of: 12 });
    await userEvent.clear(count());
    await userEvent.type(count(), typed);
    await userEvent.click(screen.getByRole('button', { name: 'Send to party stash' }));
    expect(await said()).toContain(why);
    expect(onStash).not.toHaveBeenCalled();
  });

  it('says why a step past an end does nothing', async () => {
    draw({ of: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Raise How many' }));
    expect(await said()).toContain('2 at most.');
    await closeReason();
    await userEvent.click(screen.getByRole('button', { name: 'Lower How many' }));
    await userEvent.click(screen.getByRole('button', { name: 'Lower How many' }));
    expect(await said()).toContain('1 at least.');
    expect(count().value).toBe('1');
  });

  // Purpose: a stack that shrank on another device never gives more than is there now.
  it('follows a stack that shrank', () => {
    const sheet = (of: number) => (
      <ToastHost>
        <GiveSheet db={{} as Db} campaignId="campaign-reedmouth" titleOf={(n) => `Give ${n} storm flasks`} of={of} remember="gear" people={PEOPLE} busy={false} onGive={() => undefined} onStash={() => undefined} onSomeoneElse={null} onClose={() => undefined} />
      </ToastHost>
    );
    const { rerender } = render(sheet(12));
    rerender(sheet(7));
    expect(within(screen.getByRole('dialog', { name: 'Give 7 storm flasks' })).getByLabelText<HTMLInputElement>('How many').value).toBe('7');
  });
});
