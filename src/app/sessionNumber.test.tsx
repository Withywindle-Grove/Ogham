// @vitest-environment jsdom
// FX2-14 (#755, item 12; fx2-2, fx2-25; page 72, 72-G2 and G3, approved 2026-12-07): the session number set by hand,
// clicked through like a person would against the stand-in database. Seam 2. Invented names only.
// What it checks, in plain words:
//   * in the GM's header "Session 2" is a button read aloud "Session 2. Change the number"; it opens "Session number"
//     with the number in its field, Set, and the line "The next session will be 3.";
//   * a number another session holds adds "Session 1 is in the log already: both stay, each with its date.";
//   * Set with the field empty, 0 or not a whole number stays a button and says why in a pop-up, changing nothing;
//   * − and + step the number by one (Francis, 2026-12-28); below 1 the number stays and the same pop-up says why;
//   * Set changes the header ("Session 1") with no toast (the header shows it, 92-T; #1342), and the log's Undo puts 2
//     back;
//   * a player's header has the same words with no button.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

/** A GM and a player in a campaign that has played sessions 1 and 2 (the second ended). */
function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Reed Marches', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  for (const [n, day] of [[1, '2026-12-01'], [2, '2026-12-05']] as const) {
    world.tables.sessions.push({ id: `session-${n}`, campaign_id: campaign, number: n, started_at: `${day}T18:00:00Z`, ended_at: `${day}T22:00:00Z`, started_by: gm, ended_by: gm, undone: false, version: 1 });
  }
  return { gm, sam };
}

async function openScene(person: string) {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
  return user;
}

const sheet = () => within(screen.getByRole('dialog', { name: 'Session number' }));

describe('the session number (FX2-14; 72-G2, G3)', () => {
  // Purpose: "Session 2." is the GM's link; it opens the pop-up with the number, Set and the next session's line.
  it('opens the number from the head', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Session 2. Change the number' }));
    expect((sheet().getByRole('textbox', { name: 'Session number' }) as HTMLInputElement).value).toBe('2');
    expect(sheet().getByRole('button', { name: 'Set' }).className).toContain('button-primary');
    expect(sheet().getByText('The next session will be 3.')).toBeTruthy();
  });

  // Purpose (fx2-25): a number another session holds is allowed, and the line says both stay.
  it('says both stay when the number is used', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Session 2. Change the number' }));
    const field = sheet().getByRole('textbox', { name: 'Session number' });
    await user.clear(field);
    await user.type(field, '1');
    expect(await sheet().findByText('The next session will be 2. Session 1 is in the log already: both stay, each with its date.')).toBeTruthy();
    await user.clear(field);
    await user.type(field, '999');
    expect(sheet().getByText('The next session will be 1000.')).toBeTruthy();
  });

  // Purpose (Francis, 2026-12-28: "the number field needs steppers"): + and − step the number and its line; at 1, −
  // keeps the number and says why.
  it('steps the number with + and −, and says why below 1', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Session 2. Change the number' }));
    const field = sheet().getByRole('textbox', { name: 'Session number' }) as HTMLInputElement;
    await user.click(sheet().getByRole('button', { name: 'Raise Session number' }));
    expect(field.value).toBe('3');
    expect(sheet().getByText('The next session will be 4.')).toBeTruthy();
    const less = sheet().getByRole('button', { name: 'Lower Session number' });
    await user.click(less);
    await user.click(less);
    expect(field.value).toBe('1');
    await user.click(less);
    expect(within(screen.getByRole('dialog', { name: 'A whole number first' })).getByText('A session number is a whole number, 1 or more.')).toBeTruthy();
    expect(field.value).toBe('1');
    expect(world.tables.events.some((e) => e.type === 'session.setNumber')).toBe(false);
  });

  // Purpose (hard rule 10): Set with no whole number stays a button and says why; nothing changes.
  it.each(['', '0', '2.5'])('explains Set with %j in the field', async (typed) => {
    const { gm } = table();
    const user = await openScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Session 2. Change the number' }));
    const field = sheet().getByRole('textbox', { name: 'Session number' });
    await user.clear(field);
    if (typed) await user.type(field, typed);
    await user.click(sheet().getByRole('button', { name: 'Set' }));
    const why = screen.getByRole('dialog', { name: 'A whole number first' });
    expect(within(why).getByText('A session number is a whole number, 1 or more.')).toBeTruthy();
    await user.click(within(why).getByRole('button', { name: 'Close' }));
    expect(world.tables.sessions.map((s) => s.number)).toEqual([1, 2]);
    expect(world.tables.events.some((e) => e.type === 'session.setNumber')).toBe(false);
  });

  // Purpose (72-G3; 92-T, #1342): Set changes the head with no toast, and the log's Undo (a reversing event) puts 2 back.
  it("sets the number with no toast, and the log's Undo puts it back", async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await user.click(await screen.findByRole('button', { name: 'Session 2. Change the number' }));
    const field = sheet().getByRole('textbox', { name: 'Session number' });
    await user.clear(field);
    await user.type(field, '1');
    await user.click(sheet().getByRole('button', { name: 'Set' }));
    expect(screen.queryByRole('dialog', { name: 'Session number' })).toBeNull();
    await screen.findByRole('button', { name: 'Session 1. Change the number' });
    expect(screen.queryByText('Session 2 is now Session 1.')).toBeNull();
    expect(world.tables.sessions.map((s) => s.number)).toEqual([1, 1]);
    expect((await undoNewestFromLog(world, { id: gm, roles: { [world.tables.sessions[0]!.campaign_id as string]: 'gm' } }, world.tables.sessions[0]!.campaign_id as string, 'session.setNumber')).ok).toBe(true);
    expect(world.tables.sessions.map((s) => s.number)).toEqual([1, 2]);
    expect(world.tables.events.some((e) => e.reverts_event_id)).toBe(true);
  });

  // Purpose: a player reads the same words in the header, plain, with no button.
  it("is plain words in a player's header", async () => {
    const { sam } = table();
    const user = await openScene(sam);
    await openTab(user, 'Scene');
    await waitFor(() => expect(document.querySelector('.top-row .scene-bar__session')?.textContent).toBe('Session 2'));
    expect(screen.queryByRole('button', { name: /Change the number/ })).toBeNull();
  });
});
