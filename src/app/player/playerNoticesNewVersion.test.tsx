// @vitest-environment jsdom
// "A new version is ready" among the player's Notices (#1340, notices-for-the-gm, table 92-T: an item in Notices with
// Reload, never a toast). The held version is a stand-in (AppUpdate.test.tsx proves when a version is held and what
// Reload does). Invented names only. Purposes, in plain words:
//   * a held version is counted, and its Reload is under its words in the sheet, with no toast;
//   * beside another notice it is counted with it, and its Reload still works;
//   * the GM's view of a player leaves it out (the GM's own Notices has it).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { PlayerViewContext, type PlayerView } from '../playerView.ts';
import { PlayerNotices } from './PlayerNotices.tsx';

const reload = vi.hoisted(() => vi.fn());
vi.mock('../AppUpdate.tsx', async () => {
  const actual = await vi.importActual<typeof import('../AppUpdate.tsx')>('../AppUpdate.tsx');
  return {
    ...actual,
    useAppUpdateNotice: () => ({
      key: 'app-update',
      title: 'A new version is ready.',
      quick: { words: 'Reload', heard: 'Reload', run: reload },
      action: (
        <button type="button" className="button-secondary" onClick={reload}>
          Reload
        </button>
      ),
    }),
  };
});

const onCount = vi.fn();
afterEach(() => {
  cleanup();
  reload.mockReset();
  onCount.mockReset();
});

const user: CurrentUser = { id: 'person-1', roles: {} };

/** The notices with their sheet open, as after a tap on the banner. */
function opened(notices: { key: string; title: string }[] = []) {
  return (
    <PlayerNotices
      db={createFakeDb().db}
      user={user}
      notices={notices}
      sheetNotices={[]}
      characterId="actor-1"
      campaignId="campaign-1"
      held={{ open: true, setOpen: () => undefined, roll: null, setRoll: () => undefined }}
      onCount={onCount}
    />
  );
}
const sheet = () => within(screen.getByRole('dialog', { name: 'Notices' }));

describe('a new version among the player’s Notices', () => {
  it('is counted, and its Reload is under its words, with no toast', async () => {
    render(opened());
    expect(onCount).toHaveBeenLastCalledWith(1, 1);
    expect(sheet().getByText('A new version is ready.')).toBeTruthy();
    await userEvent.setup().click(sheet().getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledOnce();
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('beside another notice, is counted with it, and its Reload is under its words in the sheet', async () => {
    const tap = userEvent.setup();
    render(opened([{ key: 'weather', title: 'Weather: no season set yet.' }]));
    expect(onCount).toHaveBeenLastCalledWith(2, 2);
    if (!sheet().queryByText('A new version is ready.')) await tap.click(sheet().getByRole('button', { name: /Next/ }));
    expect(sheet().getByText('A new version is ready.')).toBeTruthy();
    await tap.click(sheet().getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("is left out of the GM's view of a player", () => {
    render(<PlayerViewContext.Provider value={{} as PlayerView}>{opened()}</PlayerViewContext.Provider>);
    expect(onCount).toHaveBeenLastCalledWith(0, 0);
    expect(sheet().getByText('Nothing new.')).toBeTruthy();
  });
});
