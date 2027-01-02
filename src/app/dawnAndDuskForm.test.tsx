// @vitest-environment jsdom
// Dawn and dusk in Rules for this campaign (#2271; docs/specs/town.md, TWN1; twn-53, twn-69; picture M143). In plain words:
//   * the GM reads the hours that count now, in the group and in the folded group's line;
//   * Set dawn and dusk saves both hours; every other setting stays;
//   * a wrong hour, and a dawn after dusk, are said and save nothing; a retired campaign changes nothing.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { checkDawnAndDusk } from './DawnAndDusk.tsx';
import { RETIRED_WORDS, RulesForCampaign } from './RulesForCampaign.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const HOUR = 3600;
let world: FakeWorld;
let campaignId: string;
let gm: CurrentUser;
const stored = () => world.tables.campaigns.find((c) => c.id === campaignId)!.settings as Record<string, unknown>;

beforeEach(async () => {
  forgetCampaignSetting();
  world = createFakeDb();
  const id = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(id);
  campaignId = world.addCampaign('The Mire Road', id);
  world.tables.campaigns.find((c) => c.id === campaignId)!.settings = { caller: 'actor-wren' };
  gm = (await loadCurrentUser(world.db))!;
});
afterEach(cleanup);

async function open(retiredAt?: string) {
  const user = userEvent.setup({ delay: null });
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm} campaignId={campaignId}>
        <RulesForCampaign db={world.db} user={gm} campaign={{ id: campaignId, name: 'The Mire Road', role: 'gm', line: null, ...(retiredAt ? { retiredAt } : {}) }} />
      </CampaignLog>
    </ToastHost>,
  );
  await user.click(await screen.findByRole('button', { name: /Time and calendar/ }));
  await screen.findByRole('button', { name: 'Set dawn and dusk' });
  const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
  const type = async (name: string, words: string) => {
    await user.clear(box(name));
    await user.type(box(name), words);
  };
  return { user, box, type, set: () => user.click(screen.getByRole('button', { name: 'Set dawn and dusk' })) };
}

describe('dawn and dusk in the campaign’s settings', () => {
  // Purpose: the hours that count now stand in the boxes and in the group's line; one tap saves both, and nothing else changes.
  it('shows the hours that count, and saves two new ones', async () => {
    const { box, type, set } = await open();
    expect(['Dawn: hour', 'Dawn: minute', 'Dusk: hour', 'Dusk: minute'].map((name) => box(name).value)).toEqual(['06', '00', '18', '00']);
    expect(screen.getByRole('button', { name: /Time and calendar.*Dawn 06:00, dusk 18:00/ })).toBeTruthy();
    await type('Dawn: hour', '7');
    await type('Dusk: hour', '20');
    await type('Dusk: minute', '30');
    await set();
    expect(await screen.findByRole('button', { name: /Dawn 07:00, dusk 20:30/ })).toBeTruthy();
    expect(stored().dawnAndDusk).toMatchObject({ dawn: 7 * HOUR, dusk: 20 * HOUR + 1800 });
    expect(stored().caller).toBe('actor-wren');
  });

  // Purpose: what cannot be is said in words that name the hour, and nothing is saved.
  it('says what is wrong, and saves nothing', async () => {
    const { type, set } = await open();
    await type('Dusk: hour', '24');
    await set();
    expect((await screen.findByRole('alert')).textContent).toBe('Dusk: the hour is a whole number from 0 to 23.');
    await type('Dusk: hour', '5');
    await set();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Dawn must come before dusk.'));
    expect(stored().dawnAndDusk).toBeUndefined();
  });

  // Purpose: a retired campaign says why, and keeps its hours.
  it('changes nothing in a retired campaign', async () => {
    const { type, set } = await open('2026-12-01T10:00:00Z');
    await type('Dawn: hour', '7');
    await set();
    expect(await screen.findByText(RETIRED_WORDS)).toBeTruthy();
    expect(stored().dawnAndDusk).toBeUndefined();
  });
});

describe('checkDawnAndDusk', () => {
  // Purpose: a campaign with days of another length has its own limits; one hour for both is no day.
  it('counts in the campaign’s own day', () => {
    const units = { day: 10 * HOUR, hour: HOUR, turn: 600 };
    const typed = (dawn: string, dusk: string) => ({ dawn: { hour: dawn, minute: '0' }, dusk: { hour: dusk, minute: '0' } });
    expect(checkDawnAndDusk(typed('2', '9'), units)).toEqual({ dawn: 2 * HOUR, dusk: 9 * HOUR });
    expect(checkDawnAndDusk(typed('2', '10'), units)).toEqual({ problem: 'Dusk: the hour is a whole number from 0 to 9.' });
    expect(checkDawnAndDusk(typed('2', '2'), units)).toEqual({ problem: 'Dawn must come before dusk.' });
  });
});
