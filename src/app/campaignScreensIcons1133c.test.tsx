// @vitest-environment jsdom
// #1133 group c (Francis, 2026-12-19, "Take your advice" on the rest list): the campaign, sign-in and creation screens'
// buttons carry an icon left of their words (rule 3), and their how-to lines sit behind an ⓘ (rule 4). One check per
// part that draws without a database; the screens that need one are checked in their own tests. Invented content only
// (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { SheetChange } from '../modules/characters/sheetChanges.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { CreationStep, nextIconOf, RollSequence, StartOverCallout, TableSheet } from '../ui/creation.tsx';
import { SheetChangeCard } from './SheetChangeCards.tsx';
import { SignedIn } from './SignedIn.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { ICON_SET } from '../ui/iconSet.ts';
import { Stepper, Toast, TypedStepper } from '../ui/parts.tsx';
import { START_WORDS, StartTimeForm, StartTimeHeading, WhichSeason } from './CalendarStart.tsx';
import { InviteCodeBox } from './Campaigns.tsx';
import { PatronFirstDialog } from './GuidedCreation.tsx';

afterEach(cleanup);

const noop = () => undefined;
/** Whether a button draws an icon left of its words: its first element is the app's icon (`svg.icon`). */
const hasIcon = (button: HTMLElement) => button.firstElementChild?.matches('svg.icon') === true;

describe('#1133 group c: icons left of the words (rule 3)', () => {
  // Purpose: the creation foot's forward button picks its icon by its words; words the advice gives none keep none.
  it('the creation foot: Next a chevron, Done a check-mark, Back to review the back arrow, others none', () => {
    expect(nextIconOf('Next')).toBe('chevron');
    expect(nextIconOf('Next: setting rules')).toBe('chevron');
    expect(nextIconOf('Done')).toBe('check-mark');
    expect(nextIconOf('Back to review')).toBe('back');
    expect(nextIconOf('Send to the GM')).toBeNull();
    expect(nextIconOf('Create campaign')).toBeNull();
  });

  // Purpose: a creation step's foot draws Back and Next each with its icon (R3-11).
  it('a creation step: Back and Next each draw an icon', () => {
    const { container } = render(
      <CreationStep title="Kindred" counter={{ at: 2, of: 6 }} why="Who your folk are." help={null} onBack={noop} hint="" onNext={noop}>
        <p>Rows</p>
      </CreationStep>,
    );
    const foot = within(container.querySelector<HTMLElement>('.creation-step__actions')!);
    expect(hasIcon(foot.getByRole('button', { name: /^Back/ }))).toBe(true);
    expect(hasIcon(foot.getByRole('button', { name: 'Next' }))).toBe(true);
  });

  // Purpose: the weak roll call-out's Start over and Keep each draw an icon (R3-12).
  it('the weak roll call-out: Start over and Keep them draw icons', () => {
    render(<StartOverCallout text="Your scores are low." onStartOver={noop} onKeep={noop} />);
    expect(hasIcon(screen.getByRole('button', { name: 'Start over' }))).toBe(true);
    expect(hasIcon(screen.getByRole('button', { name: 'Keep them' }))).toBe(true);
  });

  // Purpose: the patron pop-up's way back draws the back icon; Choose a patron has none that fits (R3-14).
  it('the patron pop-up: Back to the class step draws the back icon; Choose a patron none', () => {
    render(<PatronFirstDialog className="Bog Warden" said="patron"classStep="Class" onBack={noop} onChoose={noop} />);
    expect(hasIcon(screen.getByRole('button', { name: 'Back to Class' }))).toBe(true);
    expect(hasIcon(screen.getByRole('button', { name: 'Choose a patron' }))).toBe(false);
  });

  // Purpose: the steppers draw − and + as icons, their names unchanged (R3-51).
  it('the steppers: − and + are icons, still named for a screen reader', () => {
    render(
      <>
        <Stepper label="Torches" value={3} min={0} max={999} onChange={noop} onLimit={noop} />
        <TypedStepper label="Muscle" value="12" onChange={noop} onStep={noop} />
      </>,
    );
    for (const name of ['Less Torches', 'More Torches', 'Lower Muscle', 'Raise Muscle']) {
      const button = screen.getByRole('button', { name });
      expect(hasIcon(button)).toBe(true);
      expect(button.textContent).toBe('');
    }
  });

  // Purpose: the toast's Undo draws the turned-back arrow (R3-50).
  it("the toast's Undo draws its icon", () => {
    render(<Toast text="Took the rope." onUndo={noop} onDone={noop} />);
    expect(hasIcon(screen.getByRole('button', { name: 'Undo' }))).toBe(true);
  });

  // Purpose: a pop-up's back mark is the back icon, not the "‹" character (R3-52), in both its forms.
  it("a pop-up's back mark is the back icon", () => {
    render(
      <>
        <Dialog label="Reed table" onClose={noop} onBack={noop}>
          <p>Rows</p>
        </Dialog>
        <Dialog label="Second step" onClose={noop} onBack={noop} backTo="First step">
          <p>Rows</p>
        </Dialog>
      </>,
    );
    const back = screen.getByRole('button', { name: 'Back' });
    expect(hasIcon(back)).toBe(true);
    expect(back.textContent).not.toContain('‹');
    const step = screen.getByRole('button', { name: 'Back to First step' });
    expect(hasIcon(step)).toBe(true);
    expect(step.textContent).toBe('Back');
  });

  // Purpose: a full pop-up's bar draws its Back as every pop-up does: the back icon, not "‹", then the word (R3-52; prt-7).
  it("a full pop-up's bar: Back is the back icon and the word", () => {
    render(
      <Dialog label="Reed table" full onClose={noop} onBack={noop}>
        <p>Rows</p>
      </Dialog>,
    );
    const back = screen.getByRole('button', { name: 'Back' });
    expect(back.closest('.dialog__bar')).not.toBeNull();
    expect(hasIcon(back)).toBe(true);
    expect(back.textContent).toBe('Back');
  });

  // Purpose: a table sheet's Take it, Done and Clear each draw their icon left of the word (R3-13); Take it's is the
  // tick, not the grabbing hand (Francis's pick, 2026-12-28, #2377).
  it('a table sheet: Take it, Done and Clear draw their icons, Take it the tick', () => {
    const rows = [{ key: '1', text: 'A heron feather', picked: false, onPick: noop }];
    const { unmount } = render(<TableSheet label="Keepsake" groups={[{ rows }]} onDone={noop} onClear={noop} take={{ marked: false, onTake: noop }} preview />);
    const takeIt = screen.getByRole('button', { name: 'Take it' });
    expect(hasIcon(takeIt)).toBe(true);
    expect(takeIt.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['check-mark'].d);
    expect(hasIcon(screen.getByRole('button', { name: 'Clear' }))).toBe(true);
    unmount();
    render(<TableSheet label="Keepsake" groups={[{ rows }]} onDone={noop} preview />);
    expect(hasIcon(screen.getByRole('button', { name: 'Done' }))).toBe(true);
  });

  // Purpose: the roll sequence's Back and Next, and Done on its last step, draw their icons (R3-11, the roll sequence).
  it('the roll sequence: Back, Next and Done draw their icons', () => {
    const rows = [{ key: '0', text: '1–2: Eel knife', picked: false, onPick: noop }];
    const { unmount } = render(<RollSequence label="Dredger's kit" line="Step 1 of 2: Tools" rows={rows} status="Tap what you rolled" last={false} onBack={noop} onNext={noop} onClose={noop} preview />);
    expect(hasIcon(screen.getByRole('button', { name: 'Back' }))).toBe(true);
    expect(hasIcon(screen.getByRole('button', { name: 'Next' }))).toBe(true);
    unmount();
    render(<RollSequence label="Dredger's kit" line="Step 2 of 2: Tools" rows={rows} status="Tap what you rolled" last onBack={noop} onNext={noop} onClose={noop} preview />);
    expect(hasIcon(screen.getByRole('button', { name: 'Done' }))).toBe(true);
  });

  // Purpose: a sheet change card's Approve and Refuse, and its refuse form's Refuse and Cancel, draw their icons
  // (R3-43, R3-44): Refuse the cross, Cancel the crossed circle.
  it('a sheet change card: Approve, Refuse, and the refuse form, draw their icons', async () => {
    const user = userEvent.setup();
    const change: SheetChange = { id: 'change-1', campaignId: 'c', actorId: 'a', requesterId: 'p', field: 'hpMax', label: 'Max HP', from: 7, to: 9, status: 'waiting', reason: '', answeredAt: null, createdAt: '2026-12-19T12:00:00Z', version: 1 };
    render(<SheetChangeCard db={{} as Db} user={{ id: 'gm' } as CurrentUser} waiting={{ change, character: 'Tam', player: 'Jo' }} onAnswered={noop} />);
    expect(hasIcon(screen.getByRole('button', { name: 'Approve' }))).toBe(true);
    expect(hasIcon(screen.getByRole('button', { name: 'Refuse' }))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Refuse' }));
    const refuse = screen.getByRole('button', { name: 'Refuse' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(hasIcon(refuse)).toBe(true);
    expect(hasIcon(cancel)).toBe(true);
    expect(refuse.firstElementChild!.outerHTML).not.toBe(cancel.firstElementChild!.outerHTML);
  });

  // Purpose: when the account can't load, Try again and Sign out draw their icons (R3-47).
  it("the account that can't load: Try again and Sign out draw their icons", async () => {
    const world = createFakeDb();
    const id = world.addPerson('heron@lantern.example', 'Heron');
    world.signInAs(id);
    world.failTable('profiles', 'The connection dropped.');
    render(<SignedIn db={world.db} userId={id} />);
    expect(await screen.findByText(/Couldn't load your account/)).toBeTruthy();
    expect(hasIcon(screen.getByRole('button', { name: 'Try again' }))).toBe(true);
    expect(hasIcon(screen.getByRole('button', { name: 'Sign out' }))).toBe(true);
  });
});

describe('#1133 group c: how-to lines behind an ⓘ (rule 4)', () => {
  // Purpose: "Which season?" shows only the seasons; its ⓘ opens what picking does (R4-6).
  it('Which season?: the how-to opens from the ⓘ and is gone from the face', async () => {
    const user = userEvent.setup();
    render(<WhichSeason seasons={['spring', 'summer']} nameOf={(s) => s} onPick={noop} onNotNow={noop} onCancel={noop} />);
    expect(screen.queryByText(START_WORDS.season)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About picking the season' }));
    expect(screen.getByText(START_WORDS.season)).toBeTruthy();
  });

  // Purpose: the start time's how-to, before and after the clock moved, opens from the ⓘ after its words (R4-7, R4-8;
  // std-21, #2456); the form under them has no ⓘ of its own, and with no clock read yet the words stand alone. They are
  // plain words, not a heading, on the tile (#2509).
  it('the start time: its how-to opens from the ⓘ after the words, moved or not', async () => {
    const user = userEvent.setup();
    const form = render(<StartTimeForm start={{ hour: 6, minute: 0 }} moved={false} hoursInDay={24} minutesInHour={60} onSave={noop} />);
    expect(screen.queryByRole('button', { name: 'About Start time' })).toBeNull();
    form.unmount();
    const unread = render(<StartTimeHeading moved={null} />);
    expect(screen.getByText('Start time')).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('button', { name: 'About Start time' })).toBeNull();
    unread.unmount();
    const { unmount } = render(<StartTimeHeading moved={false} />);
    expect(screen.queryByText(START_WORDS.notMoved)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About Start time' }));
    expect(within(screen.getByRole('dialog', { name: 'Start time' })).getByText(START_WORDS.notMoved)).toBeTruthy();
    unmount();
    render(<StartTimeHeading moved />);
    expect(screen.queryByText(START_WORDS.moved)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About Start time' }));
    expect(within(screen.getByRole('dialog', { name: 'Start time' })).getByText(START_WORDS.moved)).toBeTruthy();
  });

  // Purpose: the invite code box shows an ⓘ only when given words, and the ⓘ opens them (R4-1).
  it('the invite code box: an ⓘ only with words, and it opens them', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<InviteCodeBox onCode={noop} />);
    expect(screen.queryByRole('button', { name: 'About invite codes' })).toBeNull();
    unmount();
    render(<InviteCodeBox onCode={noop} about="Start one as GM, or enter an invite code from your GM." />);
    expect(screen.queryByText('Start one as GM, or enter an invite code from your GM.')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About invite codes' }));
    expect(screen.getByText('Start one as GM, or enter an invite code from your GM.')).toBeTruthy();
  });
});
