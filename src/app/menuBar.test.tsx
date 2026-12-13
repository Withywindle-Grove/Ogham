// @vitest-environment jsdom
// The tablet's and PC's Menu bar and its drawer (mpd-1 to mpd-3; ticket 1167; frames 89-D1, 89-D2, 89-D6), with
// invented names. What it checks:
//   * the Menu bar holds ≡ and Notices (then a retired mark) in its left group, the title in the middle, Messages alone
//     on the right, and no Log, Reference or ⋯;
//   * ≡ opens the drawer, whose first group, Sections, lists the tabs it is given and then Log, the open tab marked as
//     the current page; Escape closes it and focus comes back to ≡;
//   * a Sections row keeps what waits on its tab in its words ("Players, 1 waiting", "Pack, 2 new", "99+");
//   * Reference is the first row of As the GM when given; with no sections and no Reference the drawer is the phone's;
//   * the Log row hands over to its opener and closes the drawer;
//   * the Notices button shows no badge at 0, its count up to 99 and "99+" past it, and says the count in its name.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuItem } from '../ui/MoreMenu.tsx';
import { gmTabs, NOTHING_WAITING, playerTabs, type PlayerTab } from './navTabs.ts';
import { NoticesButton } from './NoticesButton.tsx';
import { CampaignMenuProvider, DrawerSections, sectionWords, ShellDrawer } from './shellMenu.tsx';
import { TopRow } from './TopRow.tsx';

// Messages needs a campaign's messaging; here a stand-in button with the real one's name shows where it sits.
vi.mock('./Messages.tsx', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./Messages.tsx')>();
  return {
    ...actual,
    MessagesButton: () => (
      <button type="button" className="log-button messages-button" aria-label="Messages">
        ✉
      </button>
    ),
  };
});

afterEach(cleanup);

const none = () => undefined;
const TITLE = 'Brannoch Fenward, the Bog folk, Warden';

function playerBar(current: PlayerTab = 'player', onSelect: (tab: PlayerTab) => void = none) {
  return (
    <TopRow
      onBack={none}
      drawer="The Lantern Marsh"
      title={TITLE}
      menuBar={{
        sections: <DrawerSections tabs={playerTabs(true, 2)} current={current} onSelect={onSelect} />,
        notices: <NoticesButton count={2} onOpen={none} />,
        mark: <span data-testid="mark">Retired</span>,
      }}
    >
      <MenuItem onClick={none}>Edit the sheet</MenuItem>
    </TopRow>
  );
}

describe('the Menu bar', () => {
  it('holds ≡, Notices and the mark on the left, the title in the middle and Messages alone on the right', () => {
    const { container } = render(playerBar());
    const bar = container.querySelector('.top-row--menu-bar') as HTMLElement;
    const left = bar.querySelector('.top-row__lead .top-row__group') as HTMLElement;
    const names = within(left).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Menu', 'Notices, 2 new']);
    expect(left.lastElementChild).toBe(screen.getByTestId('mark'));
    expect(bar.querySelector('.top-row__title--centred')?.textContent).toBe(TITLE);
    const end = bar.querySelector('.top-row__end') as HTMLElement;
    expect(within(end).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Messages']);
    // No Log, Reference or ⋯ in the bar (mpd-1): the drawer holds Log; the screen's own ⋯ options are not drawn.
    expect(screen.queryByRole('button', { name: 'Log' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reference/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /options/ })).toBeNull();
  });

  it('opens the drawer from ≡ with Sections first, the open tab marked, then Log; Escape closes it and focus returns to ≡', async () => {
    const user = userEvent.setup();
    render(playerBar('pack'));
    const menu = screen.getByRole('button', { name: 'Menu' });
    await user.click(menu);
    const drawer = screen.getByRole('dialog', { name: 'The Lantern Marsh' });
    const groups = within(drawer).getAllByRole('region');
    expect(groups[0]!.getAttribute('aria-label')).toBe('Sections');
    const rows = within(groups[0]!).getAllByRole('button').map((b) => b.textContent);
    expect(rows).toEqual(['Player', 'Scene', 'Pack, 2 new', 'Magic', 'Log']);
    const current = within(groups[0]!).getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'page');
    expect(current.map((b) => b.textContent)).toEqual(['Pack, 2 new']);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(menu);
  });

  it('changes tab from the drawer and closes it', async () => {
    const user = userEvent.setup();
    const chosen: PlayerTab[] = [];
    render(playerBar('player', (tab) => chosen.push(tab)));
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Scene' }));
    expect(chosen).toEqual(['scene']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the drawer on a tablet and a PC', () => {
  it('keeps what waits on a tab in its row\'s words', () => {
    const [, players] = gmTabs({ ...NOTHING_WAITING, toApprove: 1 });
    expect(sectionWords(players!)).toBe('Players, 1 waiting');
    expect(sectionWords({ id: 'pack', name: 'Pack', icon: 'sack', badge: 2, badgeLabel: 'new' })).toBe('Pack, 2 new');
    expect(sectionWords({ id: 'pack', name: 'Pack', icon: 'sack', badge: 120, badgeLabel: 'new' })).toBe('Pack, 99+ new');
    expect(sectionWords({ id: 'rules', name: 'Rules', icon: 'scales' })).toBe('Rules');
  });

  it('puts Reference first in As the GM, before the GM\'s own rows', () => {
    render(
      <CampaignMenuProvider gm={<MenuItem onClick={none}>Parties</MenuItem>}>
        <ShellDrawer
          title="The Lantern Marsh"
          onYourCampaigns={none}
          onClose={none}
          sections={<DrawerSections tabs={gmTabs(NOTHING_WAITING)} current="scene" onSelect={none} />}
          onLog={none}
          reference={<MenuItem onClick={none}>Reference</MenuItem>}
        />
      </CampaignMenuProvider>,
    );
    const gm = screen.getByRole('region', { name: 'As the GM' });
    expect(within(gm).getAllByRole('button').map((b) => b.textContent)).toEqual(['Reference', 'Parties']);
    const sections = screen.getByRole('region', { name: 'Sections' });
    expect(within(sections).getAllByRole('button').map((b) => b.textContent)).toEqual(['Scene', 'Players', 'Rules', 'Log']);
  });

  it('is the phone\'s drawer when given no sections and no Reference: no Sections group, no empty As the GM', () => {
    render(<ShellDrawer title="Reedmouth" onYourCampaigns={none} onClose={none} />);
    expect(screen.queryByRole('region', { name: 'Sections' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'As the GM' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Elsewhere' })).toBeTruthy();
  });

  it('hands the Log row to its opener and closes the drawer', async () => {
    const user = userEvent.setup();
    const onLog = vi.fn();
    const onClose = vi.fn();
    render(<ShellDrawer title="Reedmouth" onYourCampaigns={none} onClose={onClose} onLog={onLog} />);
    await user.click(screen.getByRole('button', { name: 'Log' }));
    expect(onLog).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the Notices button', () => {
  it('shows no badge at 0 and is named plainly', () => {
    const { container } = render(<NoticesButton count={0} onOpen={none} />);
    expect(screen.getByRole('button', { name: 'Notices' })).toBeTruthy();
    expect(container.querySelector('.notices-button__badge')).toBeNull();
  });

  it('shows its count, "99+" past 99, and says the whole count in its name', () => {
    const { container, rerender } = render(<NoticesButton count={2} onOpen={none} />);
    expect(screen.getByRole('button', { name: 'Notices, 2 new' })).toBeTruthy();
    expect(container.querySelector('.notices-button__badge')?.textContent).toBe('2');
    rerender(<NoticesButton count={120} onOpen={none} />);
    expect(screen.getByRole('button', { name: 'Notices, 120 new' })).toBeTruthy();
    expect(container.querySelector('.notices-button__badge')?.textContent).toBe('99+');
  });

  it('says the GM\'s count in the GM\'s words and opens what its owner gives', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<NoticesButton count={1} countWord="waiting" onOpen={onOpen} />);
    await user.click(screen.getByRole('button', { name: 'Notices, 1 waiting' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
