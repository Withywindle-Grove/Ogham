// @vitest-environment jsdom
// Page 122 on screen (lrs-1 to lrs-7; #2611, #2678, #2679) and the hit points of a high level (#2633), through the real
// app on the invented fixture pack scripts/fixtures/m5b-creation.fixture.json. Every name and number is invented.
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

type User = ReturnType<typeof userEvent.setup>;
type Data = Record<string, unknown>;
let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

const pack = JSON.parse(fixture) as Record<string, Data[]>;

/** The fixture's rules, kindreds, classes and tables, with this added to the stone kin; an optional rule for several classes, on or off, or none. */
function fenWorld(stoneKin: Data, severalClasses?: 'on' | 'off') {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Data) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r.id === 'stone-kin' ? { ...r, ...stoneKin } : r);
  for (const c of pack.classes!) entry('class', c);
  for (const t of pack.tables!) entry('table', t);
  if (severalClasses) entry('option', { id: 'two-trades', name: 'Two trades', default: 'off', severalClasses: true, choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: severalClasses ? { 'two-trades': severalClasses } : {}, overrides: {}, priority: 1 });
  world.signInAs(me);
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
const settle = () => new Promise((r) => setTimeout(r, 30));

/** Sam, with a stone kin, on the Class step. */
async function toClass(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  await next(user);
  await user.click(screen.getByRole('checkbox', { name: 'Pick Stone kin' }));
  await screen.findByRole('heading', { name: 'Class' });
  return user;
}

/** On to Details as Tam, a Lantern Warden: each step between put off, or passed with its first pick. */
async function toDetails(user: User) {
  await user.click(screen.getByRole('checkbox', { name: 'Pick Lantern Warden' }));
  for (let n = 0; n < 12 && heading() !== 'Details'; n++) {
    const here = heading();
    if (here === 'Who they are') await user.type(screen.getByLabelText('Name'), 'Tam');
    if (here === 'Languages') await user.click(screen.getAllByRole('checkbox', { name: /^Pick / })[0]!);
    await settle();
    if (heading() === here) await user.click(screen.queryByRole('button', { name: 'Decide later' }) ?? screen.getByRole('button', { name: 'Next' }));
    await settle();
  }
  expect(heading()).toBe('Details');
}

const tile = (name: string) => screen.getByText(name, { selector: '.physical-row *' }).closest<HTMLElement>('.physical-row')!;

describe('a lifespan on Details (#2611)', () => {
  // Purpose: the lifespan is the second of four tiles, starts at the average with its dice above it, and the review
  // shows it only once it is changed.
  it('stands after the age with its dice, and the review shows it once it is rolled', async () => {
    fenWorld({ lifespan: '80 + 2d20 years', usual: { ...(pack.races!.find((r) => r.id === 'stone-kin')!.usual as Data), lifespan: { base: 80, dice: '2d20', unit: 'years' } } });
    const user = await toClass();
    await toDetails(user);
    expect([...document.querySelectorAll('.physical-row')].map((row) => row.querySelector('input')?.getAttribute('aria-label') ?? row.textContent)).toHaveLength(4);
    expect(tile('Lifespan').textContent).toContain('2d20 + 80');
    expect((screen.getByRole('textbox', { name: 'Lifespan' }) as HTMLInputElement).value).toBe('101');
    await user.click(screen.getByRole('button', { name: 'Raise Lifespan' }));
    await next(user);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    const details = screen.getByRole('region', { name: 'Details' });
    expect(details.textContent).toContain('102 years');
    expect(within(details).queryByText(/^Age/)).toBeNull();
  });

  // Purpose: a lifespan the book gives in a word stands as that word: no box, no buttons, not counted as asked.
  it('shows a lifespan without dice as its word alone', async () => {
    fenWorld({ lifespan: 'Immortal' });
    const user = await toClass();
    await toDetails(user);
    expect(tile('Lifespan').textContent).toBe('LifespanImmortal');
    expect(within(tile('Lifespan')).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Lifespan' })).toBeNull();
  });
});

describe('the Class step (#2678, #2679)', () => {
  // Purpose: a rare class shows the book's word, stands among the open classes, and is picked with nothing to approve.
  it('shows the book’s word on a rare class, and picks it with no approval', async () => {
    fenWorld({ classMaxLevels: { 'lantern-warden': 8, 'marsh-chaplain': { maxLevel: 5, word: 'Rare' } } });
    const user = await toClass();
    const row = screen.getByRole('checkbox', { name: 'Pick Marsh Chaplain' }).closest<HTMLElement>('.pick-row')!;
    expect(row.querySelector('.pick-row__word')?.textContent).toBe('Rare');
    expect(row.textContent).not.toMatch(/approval|leave/);
    expect(document.querySelectorAll('.pick-row__word')).toHaveLength(1);
    await user.click(screen.getByRole('checkbox', { name: 'Pick Marsh Chaplain' }));
    await settle();
    expect(screen.queryByText(/approval/)).toBeNull();
  });

  const LINE = /Pick one here\. Keep the (second|others) by hand, in Notes\./;
  // Purpose: the line on a second class shows for a kindred of two classes, and for everybody while the rule is on;
  // never with the rule off or with neither.
  it('says how a second class is kept, only where there is one', async () => {
    for (const [stoneKin, rule, line] of [
      [{ twoClasses: true }, undefined, 'This kindred has two classes. Pick one here. Keep the second by hand, in Notes.'],
      [{}, 'on', 'You may have more than one class. Pick one here. Keep the others by hand, in Notes.'],
      [{}, 'off', null],
      [{}, undefined, null],
    ] as const) {
      cleanup();
      world = createFakeDb();
      forgetCampaignSetting();
      localStorage.clear();
      sessionStorage.clear();
      fenWorld(stoneKin, rule);
      await toClass();
      expect(screen.queryByText(LINE)?.textContent ?? null).toBe(line);
    }
  });
});
