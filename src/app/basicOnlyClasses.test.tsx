// @vitest-environment jsdom
// A class offered only by its own creation methods (spec fixes-loop, FX7, #669; rulings fxb-1 to fxb-5 of
// docs/design/rulings/fixes-loop-basic-only-2026-12-05.md; FX7 a, b and d in the spec's Further Notes). An invented
// setting of its own (the shared creation fixture's rules set, kept unmarked): two methods, "Rolled" and "Point buy";
// the Marsh Chaplain is marked `creationMethodsOnly` and written for Rolled alone; the Fen Cantor is written for Rolled
// alone and not marked. Purposes:
//   Under Point buy the marked class has no row, open or folded, and no Open classes chip; the unmarked one stays in the
//     fold with its note; under Rolled both are offered.
//   The method's row names the unmarked class it leaves out, and never the marked one.
//   A draft that already holds the marked class keeps it, picked and flagged; another pick takes it from the list, and
//     that pick's Undo brings it back; taken off by its Picked ✓, it is gone with no toast (FX7 d).
//   Picking a method that hides the draft's class clears it with a toast and Undo (FX7 a); no other method tap does.
//   With every class hidden the step's built line shows; a pack of 0 classes and one of 40 read as before.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { forgetAllKept, keepPicks, type KeptPicks } from './keptCreation.ts';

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
  forgetAllKept();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

const METHODS = {
  id: 'build-way',
  name: 'How characters are made',
  ruleKey: 'creation-method',
  default: 'players-choose',
  choices: [
    { id: 'players-choose', name: 'Each player chooses', methods: ['rolled', 'point-buy'] },
    { id: 'rolled', name: 'Rolled', races: 'required' },
    { id: 'point-buy', name: 'Point buy', races: 'required' },
  ],
};
// The fixture's Lantern Warden, offered by every method: its prime requisite leaves a trade, so its pick goes on to Adjust scores.
const { creationMethods: _methods, ...fixtureWarden } = pack.classes!.find((c) => c.id === 'lantern-warden')!;
void _methods;
const WARDEN = fixtureWarden;
const CHAPLAIN = { id: 'marsh-chaplain', name: 'Marsh Chaplain', blurb: 'Rings the drowned bells.', hitDie: 'd6', creationMethods: ['rolled'], creationMethodsOnly: true };
const CANTOR = { id: 'fen-cantor', name: 'Fen Cantor', blurb: 'Sings the reeds still.', hitDie: 'd6', creationMethods: ['rolled'] };
// No prime requisite: its pick ends these steps (Pick → Who they are).
const LAMPLIGHTER = { id: 'mothwing', name: 'Mothwing Lamplighter', blurb: 'Lights the last lamp.', hitDie: 'd4' };
const LONG_NAME = 'Chaplain of the Nine Drowned Bells of Mirkby';
const LONG = { id: 'nine-bells', name: LONG_NAME, blurb: 'Rings all nine.', hitDie: 'd6', creationMethods: ['rolled'], creationMethodsOnly: true };

/** The invented setting on a campaign: the fixture's rules set, the two methods, one kindred open to every class listed. */
function fenWorld(classes: Record<string, unknown>[] = [WARDEN, CHAPLAIN, CANTOR, LAMPLIGHTER]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  entry('option', METHODS);
  entry('race', { id: 'bog-folk', name: 'Bog folk', blurb: 'Short, damp and hard to drown.', classMaxLevels: Object.fromEntries(classes.map((c) => [String(c.id), 8])) });
  for (const c of classes) entry('class', c);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(me);
  return { me, campaign };
}

function openApp(): User {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  return user;
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
const pickBox = (name: string) => screen.getByRole('checkbox', { name: `Pick ${name}` });
const pick = (user: User, name: string) => user.click(pickBox(name));
const isPicked = (name: string) => pickBox(name).getAttribute('aria-checked') === 'true';

async function toCreate(user: User) {
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
}

/** Guided creation under a method, to the Class step: the scores at the dice average, then Bog folk. */
async function toClass(user: User, method: 'Rolled' | 'Point buy') {
  await toCreate(user);
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: 'How do you want to build?' });
  await pick(user, method);
  await next(user);
  await screen.findByRole('heading', { name: 'Scores' });
  await next(user);
  await screen.findByRole('heading', { name: 'Kindred' });
  await pick(user, 'Bog folk');
  await screen.findByRole('heading', { name: 'Class' });
}

/** Picks kept on this device (cw-13), then Create's Continue. */
async function continueKept(user: User, me: string, campaign: string, picks: Partial<KeptPicks>) {
  keepPicks(me, campaign, { step: 'class', method: null, typed: {}, race: { id: 'bog-folk', name: 'Bog folk' }, klass: null, trades: [], ...picks });
  await toCreate(user);
  await user.click(await screen.findByRole('button', { name: 'Continue' }));
}

/** The Class step's rows: each class's name, and whether it sits in the approval fold. */
function classRows() {
  const group = screen.getByRole('group', { name: 'Classes' });
  return within(group)
    .queryAllByRole('checkbox')
    .map((box) => [box.getAttribute('aria-label') ?? box.textContent ?? '', !!box.closest('.creation-fold')] as const);
}
const rowNamed = (name: string) => classRows().find(([label]) => label.includes(name)) ?? null;
const rowOf = (name: string) => pickBox(name).closest('.pick-row') as HTMLElement;
const toastWords = (name: string, method: string) => `${name} isn't offered with ${method}. Your class was cleared.`;

describe('the Class step under a method that hides a marked class (fxb-1, fxb-2)', () => {
  // Purpose: under Point buy the marked Marsh Chaplain is in neither the open rows nor the fold, and nothing opens it;
  // the unmarked Fen Cantor is in the fold with its note.
  it('under Point buy: the marked class has no row; the unmarked one is in the fold with its note', async () => {
    fenWorld();
    const user = openApp();
    await toClass(user, 'Point buy');
    expect(rowNamed('Marsh Chaplain')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Marsh Chaplain/ })).toBeNull();
    expect(rowNamed('Fen Cantor')?.[1]).toBe(true);
    expect(rowOf('Fen Cantor').textContent).toContain('Not with Point buy');
    expect(rowOf('Fen Cantor').textContent).toContain("Needs the GM's special approval");
    // One class needs the GM: the fold counts the Fen Cantor alone.
    expect(screen.getByText("1 more needs the GM's approval")).toBeTruthy();
    expect(rowNamed('Lantern Warden')?.[1]).toBe(false);
  });

  // Purpose: under Rolled, both classes are offered, open, as before.
  it('under Rolled: both are offered', async () => {
    fenWorld();
    const user = openApp();
    await toClass(user, 'Rolled');
    expect(rowNamed('Marsh Chaplain')?.[1]).toBe(false);
    expect(rowNamed('Fen Cantor')?.[1]).toBe(false);
  });

  // Purpose: with every class marked and left out, the step shows its built line, the fact only (#1133 R4-52: the
  // how-to sentence went).
  it('shows the built line when every class is hidden', async () => {
    fenWorld([CHAPLAIN, LONG]);
    const user = openApp();
    await toClass(user, 'Point buy');
    expect(screen.getByText('No class is open to this pick.')).toBeTruthy();
    expect(screen.queryByText(/Go back and change it/)).toBeNull();
    expect(classRows()).toEqual([]);
  });

  // Purpose: messy data. A pack of 40 classes, half marked, lists the 20 unmarked under Point buy.
  it('reads a pack of 40 classes', async () => {
    const forty = Array.from({ length: 40 }, (_, n) => ({ id: `calling-${n}`, name: `Calling ${String(n).padStart(2, '0')}`, creationMethods: ['rolled'], ...(n % 2 === 0 ? { creationMethodsOnly: true } : {}) }));
    fenWorld(forty);
    const user = openApp();
    await toClass(user, 'Point buy');
    expect(classRows()).toHaveLength(20);
    expect(classRows().every(([label]) => Number(label.match(/\d+/)![0]) % 2 === 1)).toBe(true);
  });
});

describe("the method's row (fxb-3)", () => {
  // Purpose: the method's row names the unmarked class it leaves out and never the marked one; with only marked ones
  // left out it has no line.
  it('names the unmarked class alone, and gives no line for marked ones only', async () => {
    fenWorld();
    const user = openApp();
    await toCreate(user);
    await user.click(await screen.findByRole('button', { name: /^Guided/ }));
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    const line = (name: string) => (screen.getByRole('button', { name: new RegExp(`^${name}`) }).closest('.pick-row') as HTMLElement).querySelector('.warning-line')?.textContent ?? null;
    expect(line('Point buy')).toBe('The Fen Cantor then needs the GM’s special approval');
    expect(line('Rolled')).toBeNull();
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    fenWorld([WARDEN, CHAPLAIN, LONG]);
    const again = openApp();
    await toCreate(again);
    await again.click(await screen.findByRole('button', { name: /^Guided/ }));
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    expect(line('Point buy')).toBeNull();
  });
});

describe("a kindred's Open classes (FX7 b)", () => {
  /** The kindred's entry, opened on the Kindred step under a method. */
  const chips = async (user: User, method: 'Rolled' | 'Point buy') => {
    await toCreate(user);
    await user.click(await screen.findByRole('button', { name: /^Guided/ }));
    await pick(user, method);
    await next(user);
    await next(user);
    await screen.findByRole('heading', { name: 'Kindred' });
    await user.click(screen.getByRole('button', { name: /^Bog folk/ }));
    return within(await screen.findByRole('dialog', { name: 'Bog folk' }));
  };

  // Purpose: under Point buy the kindred's entry has no chip for the marked class; the unmarked one keeps its chip.
  it('has no chip for a hidden class', async () => {
    fenWorld();
    const sheet = await chips(openApp(), 'Point buy');
    expect(sheet.queryByRole('button', { name: /^Marsh Chaplain/ })).toBeNull();
    expect(sheet.getByRole('button', { name: /^Fen Cantor/ })).toBeTruthy();
  });

  // Purpose: under Rolled the kindred's entry has the marked class's chip.
  it('has the chip under a method that offers it', async () => {
    fenWorld();
    const sheet = await chips(openApp(), 'Rolled');
    expect(sheet.getByRole('button', { name: /^Marsh Chaplain/ })).toBeTruthy();
  });

  // Purpose (KG-8, #967): a hidden class the kindred names by an old id its entry's `replaces` lists has no chip either.
  it('has no chip for a hidden class named by its old id', async () => {
    fenWorld([WARDEN, { ...CHAPLAIN, replaces: ['old-chaplain'] }, CANTOR, LAMPLIGHTER]);
    const folk = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-folk')!;
    (folk.data as Record<string, unknown>).classMaxLevels = { 'lantern-warden': 8, 'old-chaplain': 8, 'fen-cantor': 8, mothwing: 8 };
    const sheet = await chips(openApp(), 'Point buy');
    expect(sheet.queryByRole('button', { name: /^Marsh Chaplain/ })).toBeNull();
    expect(sheet.getByRole('button', { name: /^Fen Cantor/ })).toBeTruthy();
  });

  // Purpose (KG-8, #967): a chip for a class the kindred names by its old id opens that class to read.
  it('opens the class a chip names by its old id', async () => {
    fenWorld([WARDEN, { ...CHAPLAIN, replaces: ['old-chaplain'] }, CANTOR, LAMPLIGHTER]);
    const folk = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-folk')!;
    (folk.data as Record<string, unknown>).classMaxLevels = { 'lantern-warden': 8, 'old-chaplain': 8, 'fen-cantor': 8, mothwing: 8 };
    const user = openApp();
    const sheet = await chips(user, 'Rolled');
    await user.click(sheet.getByRole('button', { name: /^Marsh Chaplain/ }));
    expect(await screen.findByRole('dialog', { name: 'Marsh Chaplain' })).toBeTruthy();
  });

  // Purpose: the draft's held class stays a chip.
  it('keeps a chip for the held class', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'race', method: 'point-buy', race: null, klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'Kindred' });
    await user.click(screen.getByRole('button', { name: /^Bog folk/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Bog folk' }));
    expect(sheet.getByRole('button', { name: /^Marsh Chaplain/ })).toBeTruthy();
  });
});

describe('a draft that already holds a hidden class (fxb-4, FX7 d)', () => {
  // Purpose: a kept draft holding the Marsh Chaplain under Point buy opens with it picked in the fold, with the approval
  // note; after another pick (on to Adjust scores) it is gone, and that pick's Undo brings it back.
  it('keeps it picked in the fold; another pick removes it; Undo brings it back', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { method: 'point-buy', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'Class' });
    expect(rowNamed('Marsh Chaplain')?.[1]).toBe(true);
    expect(isPicked('Marsh Chaplain')).toBe(true);
    expect(rowOf('Marsh Chaplain').textContent).toContain('Not with Point buy');
    expect(rowOf('Marsh Chaplain').textContent).toContain("Needs the GM's special approval");
    await pick(user, 'Lantern Warden');
    await screen.findByRole('heading', { name: 'Adjust scores' });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByRole('heading', { name: 'Class' });
    expect(isPicked('Marsh Chaplain')).toBe(true);
    // Picked again from Back: Lantern Warden, then Back to Class: the held class is gone.
    await pick(user, 'Lantern Warden');
    await screen.findByRole('heading', { name: 'Adjust scores' });
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Class' });
    expect(rowNamed('Marsh Chaplain')).toBeNull();
  });

  // Purpose: the same when the other pick ends these steps (Pick → Who they are): that pick's Undo brings the held class
  // back, picked and flagged as before (#683). That Undo is the caller's (Characters.tsx), not the Class step's own.
  it('another pick that ends the steps: its Undo brings the held class back', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { method: 'point-buy', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'Class' });
    await pick(user, 'Mothwing Lamplighter');
    await screen.findByRole('heading', { name: 'Who they are' });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByRole('heading', { name: 'Class' });
    expect(isPicked('Marsh Chaplain')).toBe(true);
    expect(isPicked('Mothwing Lamplighter')).toBe(false);
    expect(rowNamed('Marsh Chaplain')?.[1]).toBe(true);
    expect(rowOf('Marsh Chaplain').textContent).toContain('Not with Point buy');
    expect(rowOf('Marsh Chaplain').textContent).toContain("Needs the GM's special approval");
  });

  // Purpose (#683): that Undo puts back the draft as the pick found it, whatever class was held: the Lantern Warden is
  // picked again and the trade made for it still stands on Adjust scores.
  it('another pick that ends the steps: its Undo keeps the trades made for the class held before', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { method: 'rolled', typed: { WIT: '13' }, klass: { id: 'lantern-warden', name: 'Lantern Warden' }, trades: [{ kind: 'lower', key: 'WIT' }] });
    await screen.findByRole('heading', { name: 'Class' });
    await pick(user, 'Mothwing Lamplighter');
    await screen.findByRole('heading', { name: 'Who they are' });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByRole('heading', { name: 'Class' });
    expect(isPicked('Lantern Warden')).toBe(true);
    await next(user);
    await screen.findByRole('heading', { name: 'Adjust scores' });
    expect(screen.getByRole('button', { name: 'Undo the trade WIT −2' })).toBeTruthy();
  });

  // Purpose (#1392): one tap on Next runs one step's Next: the class step's opens Who they are, which says nothing about
  // the missing name until its own Next is tapped, and then once.
  it('the Next that opens Who they are does not run the Next of Who they are', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { method: 'point-buy', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'Class' });
    const said = () => screen.queryAllByText('Give your character a name.', { selector: '.toast *' }).length;
    await next(user);
    await screen.findByRole('heading', { name: 'Who they are' });
    expect(said()).toBe(0);
    await next(user);
    expect(said()).toBe(1);
  });

  // Purpose (FX7 d, "Leave as built"): taken off by its Picked ✓, the held class leaves the list with no toast.
  it('taken off by its Picked ✓, it is gone, with no toast', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { method: 'point-buy', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'Class' });
    await pick(user, 'Marsh Chaplain');
    expect(rowNamed('Marsh Chaplain')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose: the review's card still flags a held pick for the GM, as before (ca-3).
  it("the GM's flag on the held pick, as before", async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { method: 'point-buy', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'Class' });
    await next(user);
    await screen.findByRole('heading', { name: 'Who they are' });
    await user.type(screen.getByLabelText('Name'), 'Reed');
    for (let n = 0; n < 8 && !screen.queryByRole('region', { name: /needs the GM's special approval$/ }); n++) {
      const go = screen.queryByRole('button', { name: 'Next' });
      if (!go) break;
      await user.click(go);
    }
    const exceptions = await screen.findByRole('region', { name: "1 thing needs the GM's special approval" });
    expect(within(exceptions).getByText('Marsh Chaplain')).toBeTruthy();
    expect(within(exceptions).getByText('Not with Point buy')).toBeTruthy();
    await waitFor(() =>
      expect(world.tables.actors.find((a) => a.name === 'Reed')!.creation).toMatchObject({ specialApprovals: [{ step: 'class', entryId: 'marsh-chaplain', name: 'Marsh Chaplain', requirement: 'Not with Point buy' }] }),
    );
  });
});

describe('a method picked that hides the class the draft holds (FX7 a)', () => {
  // Purpose: the Marsh Chaplain picked under Rolled, then Point buy picked on its row: the class is cleared with the
  // toast; the Class step has no row for it and nothing picked; Undo puts Rolled and the Marsh Chaplain back.
  it('clears it from the row, with the toast; Undo puts the method and the class back', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'method', method: 'rolled', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    expect(isPicked('Rolled')).toBe(true);
    await pick(user, 'Point buy');
    expect(await screen.findByText(toastWords('Marsh Chaplain', 'Point buy'))).toBeTruthy();
    expect(isPicked('Point buy')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(heading()).toBe('How do you want to build?');
    expect(isPicked('Rolled')).toBe(true);
    await next(user);
    await next(user);
    await next(user);
    await screen.findByRole('heading', { name: 'Class' });
    expect(isPicked('Marsh Chaplain')).toBe(true);
  });

  // Purpose: after the clear, the Class step has no row for the class and nothing picked.
  it('leaves the Class step with no row for it and nothing picked', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'method', method: 'rolled', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    await pick(user, 'Point buy');
    await next(user);
    await next(user);
    await next(user);
    await screen.findByRole('heading', { name: 'Class' });
    expect(rowNamed('Marsh Chaplain')).toBeNull();
    expect(classRows().every(([label]) => !isPicked(label.replace(/^Pick /, '')))).toBe(true);
  });

  // Purpose: the same from Pick in the method's entry.
  it("clears it from Pick in the method's entry", async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'method', method: 'rolled', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    await user.click(screen.getByRole('button', { name: /^Point buy/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Point buy' }));
    await user.click(sheet.getByRole('button', { name: 'Pick Point buy' }));
    expect(await screen.findByText(toastWords('Marsh Chaplain', 'Point buy'))).toBeTruthy();
  });

  // Purpose: from no method, Undo leaves no method picked and the class back.
  it('from no method: Undo leaves no method and the class back', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'method', method: null, klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    await pick(user, 'Point buy');
    expect(await screen.findByText(toastWords('Marsh Chaplain', 'Point buy'))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(isPicked('Point buy')).toBe(false);
    expect(isPicked('Rolled')).toBe(false);
    await pick(user, 'Rolled');
    await next(user);
    await next(user);
    await next(user);
    await screen.findByRole('heading', { name: 'Class' });
    expect(isPicked('Marsh Chaplain')).toBe(true);
  });

  // Purpose: a kept draft's held class is cleared the same way when a method that hides it is picked.
  it("clears a kept draft's held class the same way", async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'method', method: 'point-buy', klass: { id: 'marsh-chaplain', name: 'Marsh Chaplain' } });
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    // Point buy taken off: no method hides nothing, so no toast.
    await pick(user, 'Point buy');
    expect(screen.queryByText(/isn't offered with/)).toBeNull();
    await pick(user, 'Point buy');
    expect(await screen.findByText(toastWords('Marsh Chaplain', 'Point buy'))).toBeTruthy();
  });

  // Purpose: only a hidden class is cleared: the unmarked Fen Cantor picked, then Point buy, stays picked with its note
  // and no toast; a change to a method that offers the class, and a method taken off, show no toast.
  it('clears nothing else, and says nothing', async () => {
    const { me, campaign } = fenWorld();
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'method', method: 'rolled', klass: { id: 'fen-cantor', name: 'Fen Cantor' } });
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    await pick(user, 'Point buy');
    await pick(user, 'Rolled');
    await pick(user, 'Rolled');
    await pick(user, 'Point buy');
    expect(screen.queryByText(/isn't offered with/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await next(user);
    await next(user);
    await next(user);
    await screen.findByRole('heading', { name: 'Class' });
    expect(isPicked('Fen Cantor')).toBe(true);
    expect(rowOf('Fen Cantor').textContent).toContain("Needs the GM's special approval");
  });

  // Purpose: messy data: a 44-letter class name in the toast, whole.
  it('names a 44-letter class whole in the toast', async () => {
    expect(LONG_NAME).toHaveLength(44);
    const { me, campaign } = fenWorld([WARDEN, LONG]);
    const user = openApp();
    await continueKept(user, me, campaign, { step: 'method', method: 'rolled', klass: { id: 'nine-bells', name: LONG_NAME } });
    await screen.findByRole('heading', { name: 'How do you want to build?' });
    await pick(user, 'Point buy');
    expect(await screen.findByText(toastWords(LONG_NAME, 'Point buy'))).toBeTruthy();
  });
});
