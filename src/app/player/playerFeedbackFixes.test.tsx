// @vitest-environment jsdom
// Francis's Player screen feedback of 29 Nov 2026 (row fix-player-feedback, items 2 and 4), against the shared P1-like
// character (Brannoch) on the invented fixture pack. Invented names and numbers only (hard rule 2). Purposes:
//   2a. A sheet layout with more than one attack field (the attack figure, a THAC0 and an attack bonus) puts none of
//       them in the Player tab's Details: the Attack box already shows the figure.
//   2b. The full sheet's "Details and backstory" leaves them out too (one list, built once).
//   4a. A score whose row in the modifier table holds only plain figures and words (no modifier column) still shows
//       "+0" under it, and is heard with it (tfr-3: under each score its modifier always shows).
//   4b. A score the modifier table has no row for shows "+0" under it too, on the Player tab and on the full sheet's
//       own page.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { openFullSheetFromMenu } from '../../testing/openFullSheet.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Pack = Record<string, Record<string, unknown>[]>;
/** A fresh copy of the fixture pack, so one test's change never reaches another. */
const freshPack = () => JSON.parse(fixture) as Pack;

/** Brannoch on the given pack, signed in as Sam, on the Player tab; `then` changes his stored figures first. */
async function brannoch(pack: Pack, then?: (actor: Record<string, unknown>) => void) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack: pack, head: 'details' });
  const actor = world.tables.actors.find((a) => a.name === P1_CHARACTER) as unknown as Record<string, unknown>;
  then?.(actor);
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return { user };
}

/** The pack with two more attack fields in its sheet layout, beside the fixture's own Attack (fill "attack"). */
function withThreeAttackFields(): Pack {
  const pack = freshPack();
  const template = pack.fieldTemplates![0]! as { fields: Record<string, unknown>[] };
  const at = template.fields.findIndex((f) => f.key === 'attack');
  template.fields.splice(
    at + 1,
    0,
    { key: 'thac0', label: 'THAC0', type: 'number', group: 'Fight' },
    { key: 'attackBonus', label: 'Attack bonus', type: 'number', group: 'Fight', fill: 'attack' },
  );
  return pack;
}

describe("Francis's Player screen feedback, 29 Nov 2026 (items 2 and 4)", () => {
  // Purpose 2a.
  it('puts none of a layout’s attack fields in the Player tab’s Details', async () => {
    const { user } = await brannoch(withThreeAttackFields(), (actor) => {
      actor.fields = { ...(actor.fields as Record<string, unknown>), thac0: 19, attackBonus: 0 };
    });
    const vitals = screen.getByRole('region', { name: 'Vitals' });
    await user.click(screen.getByRole('button', { name: 'Character' }));
    await user.click(screen.getByRole('button', { name: 'Details' }));
    const contents = within(await screen.findByRole('dialog', { name: 'Details' })).getByRole('navigation', { name: 'Contents' });
    const labels = [...contents.querySelectorAll('.open-book__entry')].map((l) => l.textContent);
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.filter((l) => /attack|thac0/i.test(l ?? ''))).toEqual([]);
    // The Attack box still shows the figure.
    expect(within(vitals).getByRole('button', { name: /^Attack /, hidden: true })).toBeTruthy();
  });

  // Purpose 2b.
  it('leaves them out of the full sheet’s Details and backstory too', async () => {
    const { user } = await brannoch(withThreeAttackFields(), (actor) => {
      actor.fields = { ...(actor.fields as Record<string, unknown>), thac0: 19, attackBonus: 0 };
    });
    await openFullSheetFromMenu(user);
    const details = await screen.findByRole('region', { name: 'Details and backstory' });
    expect(details.textContent).not.toMatch(/THAC0|Attack/);
  });

  // Purpose 4a.
  it('shows "+0" under a score whose row holds only plain figures and words, and says it', async () => {
    const pack = freshPack();
    // Wit's row (10: one more language, "Reads") read as a plain figure and words, as a book prints them: no modifier.
    pack.rulesSets![0]!.abilityModifierColumns = { extraLanguages: 'value' };
    await brannoch(pack);
    const wit = await screen.findByRole('button', { name: /^Wit 10/ });
    expect(wit.textContent).toBe('Wit10+0');
    expect(wit.getAttribute('aria-label')).toBe('Wit 10, +0: where it comes from');
    // A score with a modifier keeps it.
    expect(screen.getByRole('button', { name: /^Muscle 15/ }).textContent).toBe('Muscle15+2');
  });

  // Purpose 4b.
  it('shows "+0" under a score the modifier table has no row for, on the Player tab and the full sheet’s page', async () => {
    const pack = freshPack();
    const table = pack.rulesSets![0]!.abilityModifiers as Record<string, unknown>;
    delete table.CHARM;
    const { user } = await brannoch(pack);
    expect((await screen.findByRole('button', { name: /^Charm 11/ })).textContent).toBe('Charm11+0');
    await openFullSheetFromMenu(user);
    await screen.findByRole('region', { name: 'Level' });
    const scores = within(screen.getByRole('region', { name: 'Scores' }));
    expect(scores.getByRole('button', { name: /^Charm 11/ }).textContent).toBe('Charm11+0');
  });
});
