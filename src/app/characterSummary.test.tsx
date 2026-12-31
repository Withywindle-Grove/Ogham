// @vitest-environment jsdom
// Another character's summary (scene-build SB17 "Summary"; #1692; page 97, 97-P18), on the P1 test character. Invented
// names only (hard rule 2). What it checks, in plain words:
//   1. It says who they are (name, level, class), their hit points, the one speed that counts now, and each status as a
//      ring that opens its own sheet; with no portrait, the letters of their circle.
//   2. The caller has the banner; anyone else has none.
//   3. Where the campaign keeps hit points to oneself, nothing of them is on the summary: no figure, no bonus.
//   4. What the overview never gave a player is not here: no + Status, no load, no purse, no notes.
//   5. With no statuses there is no box for them; with none that could be read, it says so.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb } from '../testing/fakeDb.ts';
import { addP1Character } from '../testing/layoutP1Character.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { CharacterSummary } from './CharacterSummary.tsx';
import { useStatusBook } from './Statuses.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

/** Jo, another player, reads the summary of Sam's Brannoch. */
async function show(more: Partial<ComponentProps<typeof CharacterSummary>> = {}) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const id = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]> });
  const campaign = world.tables.actors.find((a) => a.id === id)!.campaign_id as string;
  world.addMember(campaign, jo, 'player');
  world.signInAs(jo);
  const setting = await loadCampaignSetting(world.db, jo, campaign);
  const user = { id: jo, roles: { [campaign]: 'player' as const } };
  function Host() {
    const { book, reload } = useStatusBook(world.db, user, campaign, 0);
    return (
      <CharacterSummary
        db={world.db}
        user={user}
        character={{ id, campaignId: campaign, name: 'Brannoch Fenward', kind: 'pc', ownerUserId: sam, level: 3, hpCurrent: 11, hpMax: 16, archived: false, classRef: 'lantern-warden' }}
        initials="BF"
        isCaller={false}
        setting={setting}
        showHp
        bonus={0}
        book={book}
        refresh={0}
        onChanged={reload}
        onClose={() => undefined}
        {...more}
      />
    );
  }
  render(
    <ToastHost>
      <Host />
    </ToastHost>,
  );
  return within(await screen.findByRole('dialog', { name: 'Brannoch Fenward' }));
}

describe("another character's summary", () => {
  // Purpose 1.
  it('says who they are, their hit points and speed, and opens a status from its ring', async () => {
    const card = await show();
    expect(card.getByRole('heading', { name: 'Brannoch Fenward' })).toBeTruthy();
    expect(card.getByText('Level 3 Lantern Warden')).toBeTruthy();
    expect(card.getByText('BF')).toBeTruthy();
    expect(card.getByText('Hit points').parentElement!.textContent).toBe('Hit points11 of 16');
    expect((await card.findByText('Movement')).parentElement!.textContent).toMatch(/^Movement\d+ paces$/);
    const rings = within(await card.findByRole('group', { name: 'Statuses' })).getAllByRole('button');
    expect(rings.length).toBeGreaterThan(1);
    const name = rings[0]!.getAttribute('aria-label')!.split(/[,.]/)[0]!;
    await userEvent.click(rings[0]!);
    expect(await screen.findByRole('dialog', { name: new RegExp(`^${name}`) })).toBeTruthy();
  });

  // Purpose 2.
  it('has the banner for the caller alone', async () => {
    expect((await show()).queryByRole('img', { name: 'Caller' })).toBeNull();
    cleanup();
    expect((await show({ isCaller: true })).getByRole('img', { name: 'Caller' })).toBeTruthy();
  });

  // Purpose 3 (hard rule 5): the campaign keeps hit points to oneself; temporary hit points go with them.
  it('says nothing of hit points where the viewer may not see them', async () => {
    const card = await show({ showHp: false, bonus: 4 });
    await card.findByText('Movement');
    expect(card.queryByText('Hit points')).toBeNull();
    expect(screen.getByRole('dialog').textContent).not.toMatch(/\b11\b|\b16\b|temporary/);
  });

  // Purpose 3: with the hit points shown, the temporary ones held stand with them.
  it('says the temporary hit points with the hit points', async () => {
    const card = await show({ bonus: 4 });
    expect(card.getByText('Hit points').parentElement!.textContent).toContain('4 temporary');
  });

  // Purpose 4: only what the overview gave a player.
  it('offers no + Status, and shows no load, light or things', async () => {
    const card = await show();
    await card.findByRole('group', { name: 'Statuses' });
    expect(card.queryByRole('button', { name: /Add a status/ })).toBeNull();
    for (const words of [/Encumbrance|Load/, /At hand/, /Purse|coins/]) expect(card.queryByText(words)).toBeNull();
  });

  // Purpose 5.
  it('has no box for statuses with none on, and says when they could not be read', async () => {
    const empty = await show({ book: { campaignId: '', statuses: [], secrets: new Map(), now: 0, units: {}, conditions: [], offered: [] } });
    await empty.findByText('Movement');
    expect(empty.queryByRole('group', { name: 'Statuses' })).toBeNull();
    cleanup();
    expect((await (await show({ book: 'error' })).findByRole('alert')).textContent).toContain("Couldn't load the statuses.");
  });
});
