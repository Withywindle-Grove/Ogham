// @vitest-environment jsdom
// The day a share-out is given (the level-up loop, LU13, #1090; lu-37): Give out on the End card's Share party XP keeps
// the day in words on each character's record, for the player's Last share-out row (86-C1). Invented names only (hard
// rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { addToPartyXp } from '../modules/characters/partyXp.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { ShareXpRow } from './ShareXp.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

// Who shares, as the sheet reads it (its own read is LU4's, tested in shareXp.test.tsx): Wren, who went.
vi.mock('./shareXp.ts', async (original) => ({
  ...(await original<typeof import('./shareXp.ts')>()),
  loadSharePeople: (_db: unknown, _campaign: string, _setting: unknown, whoWent: readonly string[]) =>
    Promise.resolve(whoWent.map((id) => ({ id, name: 'Wren', kind: 'character', whose: null, hasClass: true, chosen: true, bonuses: [], xp: 0, level: 1, xpLevels: null, sessionXp: 0, portraitAssetId: null }))),
}));

afterEach(cleanup);

const registry = createAppRegistry();
const setting = { rulesSets: [], all: [], packs: [], choices: {}, rulesSetsByPack: [] } as unknown as CampaignSetting;

describe('the share-out’s day (LU13, lu-37)', () => {
  // Purpose: Give out writes the day it was given on each record, so the player's Last share-out row can say it.
  it('keeps the day on each record', async () => {
    const fake = createFakeDb();
    const gmId = fake.addPerson('gm@example.test');
    const camp = fake.addCampaign('The Reed Marches', gmId);
    const wren = fake.addCharacter(camp, 'Wren', { ownerId: gmId });
    Object.assign(fake.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
    fake.signInAs(gmId);
    const db = fake.db as unknown as Db;
    const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
    await runCommand(registry, db, gm, addToPartyXp, { campaignId: camp, source: 'foes', amount: 70, what: 'Bog lurker ×2' });
    const run = async <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => {
      const done = await runCommand(registry, db, gm, command, input);
      return done.ok ? { value: done.value, on: done.target ?? null } : null;
    };
    render(<ShareXpRow db={db} campaignId={camp} setting={setting} safe whoWent={[wren]} when="Day 14" run={run} undo={() => undefined} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Share party XP, 70' }));
    const sheet = within(await screen.findByRole('dialog', { name: /Share party XP/ }));
    // Who shares is read first: Wren went, so she is in.
    await sheet.findByRole('button', { name: /^Wren/, pressed: true });
    await user.click(await sheet.findByRole('button', { name: /^Give out \d+ XP$/ }));
    await waitFor(() => expect(fake.tables.xp_shares).toHaveLength(1));
    expect(fake.tables.xp_shares[0]!.parts).toMatchObject({ when: 'Day 14' });
  });
});
