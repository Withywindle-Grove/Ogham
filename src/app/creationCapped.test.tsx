// @vitest-environment jsdom
// Capped scores (cl-7, cl-11, cl-15; docs/specs/creation-loop.md, seam 2; mockup december/63, frames 63-C1 to C5), on
// the invented fixture pack scripts/fixtures/m5b-creation.fixture.json, whose setting's scores run 2 to 16. Every
// name and number is invented. Purpose:
//   A kindred's change stops at the setting's highest or lowest score; the strip on Kindred and Class says "capped" on
//   that score's entry, which is a button opening the score's pop-up with "Capped at 16." (high) or "Capped at 2."
//   (low); the Adjust tiles read the capped score and their pop-up says so too; the review keeps the roll ("16
//   (rolled 15)") and the stored character holds the capped score beside the roll. With no range, nothing is capped.
import { cleanup, render, screen, within } from '@testing-library/react';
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

afterEach(() => cleanup());

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const FULL_NAMES: Record<string, string> = { MUS: 'Muscle', NIM: 'Nimbleness', GRT: 'Grit', WIT: 'Wit', LORE: 'Lore', CHARM: 'Charm' };

/** The fixture's setting on a campaign, its bog folk changing Nimbleness by +2 and Grit by −2; `noRange` drops the range. */
function fenWorld({ noRange = false }: { noRange?: boolean } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name), data });
  for (const r of pack.rulesSets!) {
    if (!noRange) entry('rulesSet', r);
    else {
      // No range anywhere: the scores block keeps its dice only (so no rule) and no modifier table says a range.
      entry('rulesSet', Object.fromEntries(Object.entries(r).filter(([key]) => key !== 'scores' && key !== 'abilityModifiers')));
    }
  }
  for (const r of pack.races!) entry('race', r.id === 'bog-folk' ? { ...r, abilityModifiers: { NIM: 2, GRT: -2 } } : r);
  for (const c of pack.classes!) entry('class', c);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  let order = 0;
  for (const key of Object.keys(FULL_NAMES)) {
    world.tables.field_definitions.push({ id: `field-${key}`, campaign_id: campaign, applies_to: 'pc', key, label: key, type: 'number', choices: [], field_group: 'Abilities', sort_order: order++, show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' });
  }
  world.signInAs(me);
}

const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';

async function typeScore(user: User, key: string, value: string) {
  const field = screen.getByLabelText(FULL_NAMES[key] ?? key);
  await user.clear(field);
  await user.type(field, value);
}

/** Guided creation to the Kindred step with Nimbleness 15 and Grit 3 rolled. */
async function toKindred(user: User) {
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: 'Scores' });
  // Every score typed: without a scores rule the tiles start empty.
  for (const key of Object.keys(FULL_NAMES)) await typeScore(user, key, key === 'NIM' ? '15' : key === 'GRT' ? '3' : '9');
  await next(user);
  expect(heading()).toBe('Kindred');
}

const strip = () => within(screen.getByRole('list', { name: 'Your scores' }));

describe('capped scores at creation (cl-7, cl-11, cl-15)', () => {
  it('the strip says "capped" on each capped score, as a button that opens the pop-up with "Capped at N."; other entries stay words', async () => {
    fenWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toKindred(user);
    await user.click(screen.getByRole('button', { name: /^Bog folk/ }));
    await user.click(await screen.findByRole('button', { name: 'Pick Bog folk' }));
    expect(heading()).toBe('Class');
    // High side: 15 + 2 stops at 16; low side: 3 − 2 stops at 2.
    const high = strip().getByRole('button', { name: 'Nimbleness 16, capped: read why' });
    expect(high.textContent).toBe('NIM 15 → 16 bog folk +2, capped');
    const low = strip().getByRole('button', { name: 'Grit 2, capped: read why' });
    expect(low.textContent).toBe('GRT 3 → 2 bog folk −2, capped');
    // Only the capped entries are taps.
    expect(strip().getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('list', { name: 'Your scores' }).className).toContain('scores-strip--taps');
    await user.click(high);
    const pop = within(await screen.findByRole('dialog', { name: 'Nimbleness' }));
    expect(pop.getByText('Capped at 16.').closest('p')!.textContent).toBe('Capped at 16. Your kindred’s +2 would take your 15 past 16, your setting’s highest score.');
    await user.click(pop.getByRole('button', { name: /Close/ }));
    await user.click(strip().getByRole('button', { name: 'Grit 2, capped: read why' }));
    const lowPop = within(await screen.findByRole('dialog', { name: 'Grit' }));
    expect(lowPop.getByText('Capped at 2.').closest('p')!.textContent).toBe('Capped at 2. Your kindred’s −2 would take your 3 below 2, your setting’s lowest score.');
  });

  it('the Adjust tiles read the capped score and their pop-up says why; the review keeps the roll and the record holds the capped score', async () => {
    fenWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toKindred(user);
    await user.click(screen.getByRole('checkbox', { name: 'Pick Bog folk' }));
    await user.click(screen.getByRole('checkbox', { name: 'Pick Lantern Warden' }));
    await screen.findByRole('heading', { name: 'Adjust scores' });
    const nimble = screen.getByRole('button', { name: 'Nimbleness: what it does' }).closest('.score-tile') as HTMLElement;
    expect(nimble.querySelector('.score-tile__now')!.textContent).toBe('16');
    await user.click(screen.getByRole('button', { name: 'Nimbleness: what it does' }));
    const pop = within(await screen.findByRole('dialog', { name: 'Nimbleness' }));
    expect(pop.getByText('Capped at 16.')).toBeTruthy();
    await user.click(pop.getByRole('button', { name: /Close/ }));
    await next(user);
    await screen.findByRole('heading', { name: 'Who they are' });
    await user.type(screen.getByLabelText('Name'), 'Reed');
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    await user.clear(screen.getByRole('textbox', { name: 'Starting coin' }));
    await user.type(screen.getByRole('textbox', { name: 'Starting coin' }), '90');
    await next(user);
    expect(await screen.findByText(/Nimbleness 16 \(rolled 15\)/)).toBeTruthy();
    expect(screen.getByText(/Grit 2 \(rolled 3\)/)).toBeTruthy();
    expect(world.tables.actors.find((a) => a.name === 'Reed')!.creation).toMatchObject({ rolled: { NIM: 15, GRT: 3 }, scores: { NIM: 16, GRT: 2 } });
  });

  it('a setting with no range caps nothing: the strip is all words', async () => {
    fenWorld({ noRange: true });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await toKindred(user);
    await user.click(screen.getByRole('checkbox', { name: 'Pick Bog folk' }));
    expect(heading()).toBe('Class');
    expect(strip().queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('list', { name: 'Your scores' }).textContent).toContain('NIM 15 → 17 bog folk +2');
    expect(screen.getByRole('list', { name: 'Your scores' }).textContent).toContain('GRT 3 → 1 bog folk −2');
    expect(screen.getByRole('list', { name: 'Your scores' }).className).not.toContain('scores-strip--taps');
  });
});
