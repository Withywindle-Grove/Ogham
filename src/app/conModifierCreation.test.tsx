// @vitest-environment jsdom
// The hit point prompt in guided creation at a level whose class row stops the score's hit point modifier (#562, M1;
// Francis, sitting B, 2026-12-08). Seam 2: creation rendered over the invented fixture pack
// scripts/fixtures/m5b-creation.fixture.json, the campaign starting characters at level 3 and asking hit points.
// Every name and number is invented (hard rule 2). Purposes, in plain words:
//   1. When the Lantern Warden's level 3 row says `conModifierApplies: false`, the prompt names no modifier, and the
//      modifier counts on the dice from before level 3 only (Francis, sitting C, 9 December, "CON on the earlier dice"):
//      the level 1 row's one die, so Grit −1 once.
//   2. The same row without the flag names the modifier (counted for each of the three dice), as before.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean };

/** The fixture's setting at level 3, asking hit points; `stops` puts `conModifierApplies: false` on the warden's level 3 row. */
function fenWorld({ stops }: { stops: boolean }) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { hpRequired: true, startLevel: 'fixed', startLevelFixed: 3 } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  const withFlag = (klass: Record<string, unknown>) =>
    stops && klass.id === 'lantern-warden'
      ? { ...klass, progression: (klass.progression as Record<string, unknown>[]).map((row) => (row.level === 3 ? { ...row, conModifierApplies: false } : row)) }
      : klass;
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r);
  for (const c of pack.classes!) entry('class', withFlag(c));
  for (const h of pack.hooks!) entry('hook', h);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const layout = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => !['background', 'languages', 'hp', 'alignment'].includes(f.key));
  layout.forEach((f, order) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, created_at: '2026-10-18T12:00:00Z' }),
  );
  world.signInAs(me);
}

const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
const pick = (user: User, name: string) => user.click(screen.getByRole('checkbox', { name: `Pick ${name}` }));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';

async function typeIn(user: User, label: string, value: string) {
  const field = screen.getByRole('textbox', { name: label });
  await user.clear(field);
  if (value) await user.type(field, value);
}

/** Scores (Grit 6: a bog folk's 5, so −1 hit points), Bog folk, Lantern Warden, to "Who they are". */
async function toWho(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  await typeIn(user, 'Grit', '6');
  await next(user);
  // The pick moves on to Class (ct-1); a Next there would only say "Pick a class first." from the button.
  await pick(user, 'Bog folk');
  await pick(user, 'Lantern Warden');
  await next(user);
  if (heading() === 'Adjust scores') await next(user);
  await screen.findByRole('heading', { name: 'Who they are' });
  return user;
}

describe('the hit point prompt where a class row stops the modifier (#562)', () => {
  // Purpose 1.
  it('at a level whose row has the flag, counts the modifier on the dice from before that level only', async () => {
    fenWorld({ stops: true });
    const user = await toWho();
    expect(screen.getByText('Roll 3d8 for hit points and enter it.')).toBeTruthy();
    await typeIn(user, 'Hit points', '10');
    expect(screen.getByText('10 rolled, −1 for Grit 5 (1 a die, on the die from before level 3): 9 hit points')).toBeTruthy();
  });

  // Purpose 2.
  it('names the modifier at the same level when the row has no flag', async () => {
    fenWorld({ stops: false });
    const user = await toWho();
    await typeIn(user, 'Hit points', '10');
    // Three dice at level 3: the modifier counted for each.
    expect(screen.getByText('10 rolled, −3 for Grit 5 (1 a die): 7 hit points')).toBeTruthy();
  });
});
