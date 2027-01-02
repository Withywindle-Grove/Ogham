// @vitest-environment jsdom
// A method with no Kindred step gives a class that is no kindred the setting's default one (#2636), on the invented
// fixture pack: Bog folk as the default kindred (Nimbleness +1, Grit −1). The rule itself: modules/characters/creation.test.ts.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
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

/** Guided creation by "Calling as kindred", every score 10, this class picked, to the review. `plain`: the default kindred gives nothing. */
async function toReview(klass: string, { plain = false } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', { ...r, defaultRace: 'bog-folk' });
  for (const r of pack.races!) entry('race', plain ? { ...r, abilityModifiers: {}, abilities: [] } : r);
  for (const c of pack.classes!) entry('class', c);
  for (const o of pack.options!) entry('option', o);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: { 'creation-path': 'calling-only' }, overrides: {}, priority: 1 });
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  for (const label of ['Muscle', 'Nimbleness', 'Grit', 'Wit', 'Lore', 'Charm']) {
    await user.clear(screen.getByLabelText(label));
    await user.type(screen.getByLabelText(label), '10');
  }
  await onwards(user, klass);
  return user;
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
const settle = () => new Promise((r) => setTimeout(r, 30));
/** Next, step after step, to the review: the class picked, the name typed, what can wait put off. */
async function onwards(user: ReturnType<typeof userEvent.setup>, klass: string) {
  for (let n = 0; n < 24 && !screen.queryByRole('button', { name: 'Send to the GM' }); n++) {
    const here = heading();
    expect(here).not.toBe('Kindred');
    if (here === 'Class' && !screen.queryByRole('checkbox', { name: `Pick ${klass}`, checked: true })) await user.click(screen.getByRole('checkbox', { name: `Pick ${klass}` }));
    if (here === 'Who they are' && !(screen.getByLabelText('Name') as HTMLInputElement).value) await user.type(screen.getByLabelText('Name'), 'Tam');
    await settle();
    if (heading() === here) await user.click(screen.queryByRole('button', { name: 'Decide later' }) ?? screen.getByRole('button', { name: 'Next' }));
    await settle();
  }
  expect(screen.getByRole('button', { name: 'Send to the GM' })).toBeTruthy();
}
const tam = () => world.tables.actors.find((a) => a.name === 'Tam') as { race_ref: string | null; creation: { rolled: unknown; scores: unknown } };

describe('a method with no Kindred step', () => {
  // Purpose: an ordinary class is made with the default kindred and its score changes; the review names the kindred and
  // offers no Change of it, for the method has no such step; and a walk again from the class neither adds the changes
  // twice nor reads them as trades the player made.
  it('gives an ordinary class the default kindred, its score changes once', async () => {
    const user = await toReview('Lantern Warden');
    const rolled = tam().creation.rolled as Record<string, number>;
    expect(rolled).toEqual(Object.fromEntries(Object.keys(rolled).map((k) => [k, 10])));
    const asPlayed = { race_ref: 'bog-folk', creation: { scores: { ...rolled, NIM: 11, GRT: 9 } } };
    expect(tam()).toMatchObject(asPlayed);
    expect(screen.getByText('Kindred: Bog folk')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Change Kindred' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Change (Calling|Class)$/ }));
    await settle();
    await onwards(user, 'Lantern Warden');
    expect(tam()).toMatchObject(asPlayed);
  }, 60_000);

  // Purpose: a draft made before this rule, with no kindred, walks its class again and keeps its scores and its later
  // picks: no kindred comes in, which would clear them.
  it('leaves a draft saved without a kindred as it is', async () => {
    const user = await toReview('Lantern Warden');
    const rolled = tam().creation.rolled;
    Object.assign(tam(), { race_ref: null, weapon_skills: [{ id: 'reed-knife' }], creation: { ...tam().creation, scores: rolled } });
    await user.click(screen.getAllByRole('button', { name: 'Save and leave' }).at(-1)!);
    await user.click(await screen.findByRole('button', { name: 'Open Tam' }));
    await user.click(await screen.findByRole('button', { name: /^Change (Calling|Class|Calling and class|.* and .*)$/ }));
    await settle();
    await onwards(user, 'Lantern Warden');
    expect(tam()).toMatchObject({ race_ref: null, weapon_skills: [{ id: 'reed-knife' }], creation: { scores: rolled } });
    expect(screen.queryByText(/Kindred changed/)).toBeNull();
  }, 60_000);

  // Purpose: nothing changes where the default kindred gives nothing of its own (the option that gives it is off).
  it('gives none when the default kindred gives nothing', async () => {
    await toReview('Lantern Warden', { plain: true });
    expect(tam()).toMatchObject({ race_ref: null, creation: { scores: tam().creation.rolled } });
  }, 60_000);

  // Purpose: nothing changes for a class that is a kindred.
  it('leaves a kindred-class its own kindred, its scores as rolled', async () => {
    await toReview('Mire Stalker');
    expect(tam()).toMatchObject({ race_ref: 'bog-folk', creation: { scores: tam().creation.rolled } });
  }, 60_000);
});
