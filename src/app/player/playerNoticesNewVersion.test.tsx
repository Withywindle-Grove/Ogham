// @vitest-environment jsdom
// "A new version is ready" in the player's Notices box (#1340, notices-for-the-gm, table 92-T: an item in Notices with
// Reload, never a toast). The held version is a stand-in (AppUpdate.test.tsx proves when a version is held and what
// Reload does). Invented names only. Purposes, in plain words:
//   * a held version is the box's one notice, its words and its Reload, and one tap on the box runs Reload;
//   * beside another notice it is counted with it and its Reload is under its words in the sheet;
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

afterEach(() => {
  cleanup();
  reload.mockReset();
});

const user: CurrentUser = { id: 'person-1', roles: {} };

function box(notices: { key: string; title: string }[] = []) {
  return <PlayerNotices db={createFakeDb().db} user={user} notices={notices} sheetNotices={[]} characterId="actor-1" campaignId="campaign-1" />;
}

describe('a new version in the player\'s Notices box', () => {
  it('is the box\'s one notice with Reload, and one tap on the box runs Reload', async () => {
    const tap = userEvent.setup();
    render(box());
    // One full stop, never "ready.. Reload" (review nit).
    const button = screen.getByRole('button', { name: 'A new version is ready. Reload' });
    expect(button.textContent).toBe('A new version is ready, Reload');
    await tap.click(button);
    expect(reload).toHaveBeenCalledOnce();
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('beside another notice, is counted with it, and its Reload is under its words in the sheet', async () => {
    const tap = userEvent.setup();
    render(box([{ key: 'weather', title: 'Weather: no season set yet.' }]));
    await tap.click(screen.getByRole('button', { name: '2 notices, open them' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Notices' }));
    if (!sheet.queryByText('A new version is ready.')) await tap.click(sheet.getByRole('button', { name: /Next/ }));
    expect(sheet.getByText('A new version is ready.')).toBeTruthy();
    await tap.click(sheet.getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("is left out of the GM's view of a player", () => {
    render(<PlayerViewContext.Provider value={{} as PlayerView}>{box()}</PlayerViewContext.Provider>);
    expect(screen.getByRole('button', { name: 'No notices, nothing new' })).toBeTruthy();
  });
});
