// @vitest-environment jsdom
// Level-0 spells that a pack names on each spell (`lists`), not in the spell list's `levels`: Memorise offers them, as
// creation does. And the first ones of a caster made before the campaign switched the rule for them on: To finish asks
// for them. Rendered on the stand-in database with the real commands. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { finishSteps } from './FinishCreation.tsx';
import { characterFigures } from './fromSetting.ts';
import { prepareSource } from './PrepareScreen.tsx';
import { cantripsOwedPlan } from './spellsLeft.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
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

/** How the pack puts its level-0 spells on the list: on each spell, in the list's levels, or both. */
type Named = 'spell' | 'list' | 'both';
const GLIMMERS = [['spark', 'Spark of the fen'], ['whistle', 'Reed whistle'], ['dew', 'Dew drop']] as const;
const RULE = { id: 'small-lights', name: 'Small lights', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], default: 'off', on: 'on' };

/** The pack's entries: a book caster with two glimmers at level 1, three from level 3, under the rule "small-lights". */
function entries(named: Named = 'spell') {
  return [
    entryOf('rulesSet', { id: 'fen-rules', name: 'Fen rules', abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }] }),
    entryOf('option', RULE),
    entryOf('class', {
      id: 'lantern-warden',
      name: 'Lantern Warden',
      spellcasting: { listId: 'warden-list', type: 'book', firstSpells: { choose: 1 }, known: { option: 'small-lights=on', listLevel: 0, memorise: 2, byLevel: [{ level: 1, count: 2 }, { level: 3, count: 3 }] } },
      progression: [1, 2, 3].map((level) => ({ level, hitDice: `${level}d8`, thac0: 19, spellSlots: [1] })),
    }),
    entryOf('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] }),
    entryOf('spellList', {
      id: 'warden-list',
      name: 'Warden spells',
      levelNames: { '0': { one: 'glimmer', many: 'glimmers' } },
      levels: [...(named === 'spell' ? [] : [{ level: 0, spells: GLIMMERS.map(([id]) => id) }]), { level: 1, spells: ['mire-lamp'] }],
    }),
    ...GLIMMERS.map(([id, name]) => entryOf('spell', { id, name, option: 'small-lights=on', ...(named === 'list' ? {} : { lists: { 'warden-list': 0 } }) })),
    entryOf('spell', { id: 'mire-lamp', name: 'Mire lamp' }),
  ];
}

interface Table {
  book: string[];
  named?: Named;
  rule?: 'on' | 'off';
  as?: 'player' | 'gm';
  approval?: 'approved' | 'draft';
  creation?: Record<string, unknown>;
}

/** Wren, a level 1 Lantern Warden, in a campaign with the pack. */
async function wren({ book, named, rule = 'on', as = 'player', approval = 'approved', creation = {} }: Table) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
  for (const e of entries(named)) world.tables.library_entries.push({ id: `entry-${e.packEntryId}`, pack_id: 'pack-fen', kind: e.kind, pack_entry_id: e.packEntryId, name: String(e.data.name ?? e.packEntryId), data: e.data });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: { 'small-lights': rule }, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Wren', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level: 1, hp_current: 6, hp_max: 6, approval, fields: { STR: 10 }, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }], creation, spell_book: book });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true, pins: [] });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(as === 'gm' ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

const bookNow = () => world.tables.actors.find((a) => a.name === 'Wren')!.spell_book;

describe('Memorise offers the level-0 spells in the book', () => {
  // Purpose: a glimmer in the book is offered once, whether the pack names it on the spell, in the list, or both ways;
  // one that is not in the book is not offered.
  it.each(['spell', 'list', 'both'] as const)('named by the pack: %s', async (named) => {
    const user = await wren({ book: ['spark', 'whistle', 'mire-lamp'], named });
    await openTab(user, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Memorise' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Prepare' }));
    expect(sheet.getAllByRole('button', { name: /^More / }).map((b) => b.getAttribute('aria-label'))).toEqual(['More Spark of the fen', 'More Reed whistle', 'More Mire lamp']);
    expect(sheet.queryByText(/none in your book/)).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'More Spark of the fen' }));
    await waitFor(() => expect(world.tables.character_play[0]!.chosen).toEqual([{ spell: 'spark', level: 0 }]));
  });

  // Purpose: with the rule off, a glimmer in the book is not offered.
  it('not with the rule off', async () => {
    const user = await wren({ book: ['spark', 'mire-lamp'], rule: 'off' });
    await openTab(user, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Memorise' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Prepare' }));
    expect(sheet.getAllByRole('button', { name: /^More / }).map((b) => b.getAttribute('aria-label'))).toEqual(['More Mire lamp']);
  });
});

describe('Memorise and Pray at the other levels', () => {
  // Purpose: one who prays is offered every spell of the list at a level, those named on the spell too, but none that an
  // option of the campaign switches off.
  it('offers a prayer named on the spell, and none that is switched off', () => {
    const all = [
      entryOf('option', RULE),
      entryOf('class', { id: 'mud-friar', name: 'Mud friar', spellcasting: { listId: 'mud-rites', type: 'divine' }, progression: [{ level: 1, spellSlots: [1] }] }),
      entryOf('spellList', { id: 'mud-rites', name: 'Mud rites', levels: [{ level: 1, spells: ['calm'] }] }),
      entryOf('spell', { id: 'calm', name: 'Calm water' }),
      entryOf('spell', { id: 'mend', name: 'Mend the net', lists: { 'mud-rites': 1 } }),
      entryOf('spell', { id: 'glow', name: 'Glow', lists: { 'mud-rites': 1 }, option: 'small-lights=on' }),
    ];
    const friar = { classRef: 'mud-friar', raceRef: null, level: 1, creation: {}, fields: {}, spellBook: [] } as unknown as MyCharacter;
    const offered = (rule: string) => {
      const setting = settingOfEntries(all, { choices: { 'small-lights': rule } });
      return prepareSource(setting, characterFigures(setting, friar, []), friar).candidates.get(1);
    };
    expect(offered('off')).toEqual(['calm', 'mend']);
    expect(offered('on')).toEqual(['calm', 'mend', 'glow']);
  });
});

describe('the first level-0 spells of a caster made before the rule was on', () => {
  const owed = (book: unknown, { level = 1, rule = 'on', more = {} }: { level?: number; rule?: string; more?: Record<string, unknown> } = {}) => {
    const all = entries().map((e) => (e.packEntryId === 'dew' ? { ...e, data: { ...e.data, ...more } } : e));
    const plan = cantripsOwedPlan(settingOfEntries(all, { choices: { 'small-lights': rule } }), { classRef: 'lantern-warden', raceRef: null, level, creation: {}, fields: {}, spellBook: book });
    return plan && [plan.cantrips.count, plan.cantrips.options.map((o) => o.id)];
  };

  // Purpose: what is owed is the class's count at this level less the glimmers held, never more than are left to pick;
  // nothing with the rule off or with all held. A glimmer held under its id from before a rename counts as held.
  it('counts what the book lacks at this level', () => {
    expect(owed(['mire-lamp'])).toEqual([2, ['spark', 'whistle', 'dew']]);
    expect(owed(['mire-lamp', 'spark'])).toEqual([1, ['whistle', 'dew']]);
    expect(owed(['mire-lamp', 'spark'], { level: 3 })).toEqual([2, ['whistle', 'dew']]);
    expect(owed(['mire-lamp', 'spark', 'dew'])).toBeNull();
    expect(owed(['mire-lamp'], { rule: 'off' })).toBeNull();
    expect(owed(['spark', 'old-dew'], { more: { replaces: ['old-dew'] } })).toBeNull();
  });

  // Purpose: a glimmer that the class itself gives is no pick, as at creation: the caster still picks two.
  it('does not count a given one as a pick', () => {
    const all = entries().map((e) => (e.packEntryId === 'lantern-warden' ? { ...e, data: { ...e.data, spellcasting: { ...(e.data as { spellcasting: object }).spellcasting, firstSpells: { given: ['spark'] } } } } : e));
    const plan = cantripsOwedPlan(settingOfEntries(all, { choices: { 'small-lights': 'on' } }), { classRef: 'lantern-warden', raceRef: null, level: 1, creation: {}, fields: {}, spellBook: ['spark'] })!;
    expect([plan.cantrips.count, plan.cantrips.options.map((o) => o.id), plan.given]).toEqual([2, ['whistle', 'dew'], []]);
  });

  // Purpose: powers, known at a higher list level, are asked for too (Francis, 2027-01-01), but not where the class also
  // picks first spells from that list: one in the book could then be either.
  it.each([
    ['powers alone are asked', {}, 1],
    ['not beside first spells', { type: 'book', firstSpells: { choose: 1 } }, null],
  ])('at a higher list level: %s', (_name, casting, count) => {
    const all = entries().map((e) => (e.packEntryId === 'lantern-warden' ? { ...e, data: { ...e.data, spellcasting: { listId: 'warden-list', known: { listLevel: 1, byLevel: [{ level: 1, count: 1 }] }, ...casting } } } : e));
    expect(cantripsOwedPlan(settingOfEntries(all), { classRef: 'lantern-warden', raceRef: null, level: 1, creation: {}, fields: {}, spellBook: [] })?.cantrips.count ?? null).toBe(count);
  });

  // Purpose: while First spells is put off, its own line asks for them, and no second line stands beside it.
  it('has no line of its own while First spells waits', () => {
    const lines = (creation: unknown) => finishSteps({ creation, classRef: 'lantern-warden', raceRef: null, fieldDefs: [], setting: settingOfEntries(entries(), { choices: { 'small-lights': 'on' } }), level: 1, weaponSkills: [], spellBook: ['mire-lamp'] }).map((s) => s.name);
    expect(lines({})).toEqual(['Glimmers: 2 to pick']);
    expect(lines({ toFinish: ['spells'] })).toEqual(['First spells']);
  });

  /** To finish's line, in the Player tab's Notices. */
  const line = () => screen.findByRole('button', { name: /^Glimmers: 2 to pick/ });

  // Purpose: an unapproved character's player picks them in creation's pop-up, which offers nothing else; the book
  // keeps what it held and the line goes.
  it('the player picks them before approval', async () => {
    const user = await wren({ book: ['mire-lamp'], approval: 'draft' });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await line());
    const sheet = within(await screen.findByRole('dialog', { name: 'Glimmers' }));
    expect(sheet.queryByRole('checkbox', { name: /Mire lamp/ })).toBeNull();
    await user.click(sheet.getByRole('checkbox', { name: /Spark of the fen/ }));
    await user.click(sheet.getByRole('checkbox', { name: /Dew drop/ }));
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect([...(bookNow() as string[])].sort()).toEqual(['dew', 'mire-lamp', 'spark']));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Glimmers/ })).toBeNull());
  });

  // Purpose (#2778): on a slow line the picks show at once: the line is gone though no read of the sheet has answered since
  // Done, for picks that take First spells off To finish as well as for those owed without a step.
  it.each<[string, Record<string, unknown>, RegExp]>([
    ['owed', {}, /^Glimmers: 2 to pick/],
    ['put off at creation', { toFinish: ['spells'] }, /^First spells/],
  ])('the line goes before the sheet is read again: %s', async (_name, creation, name) => {
    const user = await wren({ book: ['mire-lamp'], approval: 'draft', creation });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name }));
    const sheet = within(await screen.findByRole('dialog', { name: /^(Glimmers|First spells)$/ }));
    await user.click(sheet.getByRole('checkbox', { name: /Spark of the fen/ }));
    await user.click(sheet.getByRole('checkbox', { name: /Dew drop/ }));
    const rpc = world.db.rpc.bind(world.db);
    const waiting: string[] = [];
    vi.spyOn(world.db, 'rpc').mockImplementation(((read: string, args: never) => (read === 'player_tab_for_players' ? (waiting.push(read), new Promise(() => undefined)) : rpc(read as never, args))) as never);
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect([...(bookNow() as string[])].sort()).toEqual(['dew', 'mire-lamp', 'spark']));
    await waitFor(() => expect(screen.queryByRole('button', { name })).toBeNull());
    // The save's own tick asks for the sheet; the old answer, still held, does not bring the line back.
    await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name })).toBeNull();
    // Another tab and back opens the sheet again from what the device holds: the picks are in it.
    await openTab(user, 'Magic');
    await openTab(user, 'Player');
    await screen.findByRole('region', { name: 'Scores' });
    // The line would stand in Notices, which opens closed; with nothing else to say there may be no Notices at all.
    const notices = screen.queryByRole('button', { name: /^Notices/ });
    if (notices) await user.click(notices);
    expect(screen.queryByRole('button', { name })).toBeNull();
  });

  // Purpose (#2778): a read sent between the two saves of first spells answers last, with the step still on its row: the line
  // does not come back with it.
  it('the line stays away when an older read answers after Done', async () => {
    const user = await wren({ book: ['mire-lamp'], approval: 'draft', creation: { toFinish: ['spells'] } });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: /^First spells/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'First spells' }));
    await user.click(sheet.getByRole('checkbox', { name: /Spark of the fen/ }));
    await user.click(sheet.getByRole('checkbox', { name: /Dew drop/ }));
    const record = () => world.tables.actors.find((a) => a.name === 'Wren')!.creation as { toFinish?: string[] };
    // Each read of the sheet takes its answer when it is sent, and gives it when it is let go.
    const reads: { old: boolean; letGo: () => void }[] = [];
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((read: string, args: never) => {
      if (read !== 'player_tab_for_players') return rpc(read as never, args);
      const answer = Promise.resolve(rpc(read as never, args)).then((found) => structuredClone(found));
      return new Promise((resolve) => reads.push({ old: !!record().toFinish?.includes('spells'), letGo: () => resolve(answer) }));
    }) as never);
    // A slow line: the second save starts well after the first one's tick has asked for the sheet.
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never) as unknown as { select: (...of: unknown[]) => unknown };
      if (table !== 'actors') return query;
      const select = query.select.bind(query);
      query.select = (...of) => {
        const asked = select(...of) as { then: PromiseLike<unknown>['then'] };
        const then = asked.then.bind(asked);
        asked.then = ((done: never, failed: never) => new Promise((go) => setTimeout(go, 400)).then(() => then(done, failed))) as never;
        return asked;
      };
      return query;
    }) as never);
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(record().toFinish ?? []).toEqual([]), { timeout: 4000 });
    await waitFor(() => expect(screen.queryByRole('button', { name: /^First spells/ })).toBeNull(), { timeout: 4000 });
    expect(reads[0]?.old).toBe(true);
    reads[0]!.letGo();
    await new Promise((go) => setTimeout(go, 100));
    expect(screen.queryByRole('button', { name: /^First spells/ })).toBeNull();
    // The read after the save says the same.
    await waitFor(() => expect(reads.at(-1)!.old).toBe(false));
    for (const read of reads) read.letGo();
    await new Promise((go) => setTimeout(go, 100));
    expect(screen.queryByRole('button', { name: /^First spells/ })).toBeNull();
  });

  // Purpose (#2778): a save that is refused takes nothing off: the line stands, and the error says why.
  it('the line stays when the save is refused', async () => {
    const user = await wren({ book: ['mire-lamp'], approval: 'draft' });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await line());
    const sheet = within(await screen.findByRole('dialog', { name: 'Glimmers' }));
    await user.click(sheet.getByRole('checkbox', { name: /Spark of the fen/ }));
    await user.click(sheet.getByRole('checkbox', { name: /Dew drop/ }));
    const from = world.db.from.bind(world.db);
    const refused = { eq: () => ({ select: () => Promise.resolve({ data: null, error: { message: 'The fen swallowed it.' } }) }) };
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'actors' ? Object.assign(from(table as never), { update: () => refused }) : from(table as never))) as never);
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText(/The fen swallowed it/)).toBeTruthy();
    expect(await line()).toBeTruthy();
    expect(bookNow()).toEqual(['mire-lamp']);
  });

  // Purpose: after approval the GM picks them, from the character's page.
  it('the GM picks them after approval', async () => {
    const user = await wren({ book: ['mire-lamp'], as: 'gm' });
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Wren’s magic' }));
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await line());
    const sheet = within(await screen.findByRole('dialog', { name: 'Glimmers' }));
    await user.click(sheet.getByRole('checkbox', { name: /Spark of the fen/ }));
    await user.click(sheet.getByRole('checkbox', { name: /Reed whistle/ }));
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect([...(bookNow() as string[])].sort()).toEqual(['mire-lamp', 'spark', 'whistle']));
  });

  // Purpose: after approval the player picks them too, from Notices (Francis, 1 Jan 2027: "The player picks"); they join the
  // book as it stands, and the line goes.
  it('the player picks them after approval', async () => {
    const user = await wren({ book: ['mire-lamp'] });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await line());
    const sheet = within(await screen.findByRole('dialog', { name: 'Glimmers' }));
    await user.click(sheet.getByRole('checkbox', { name: /Spark of the fen/ }));
    await user.click(sheet.getByRole('checkbox', { name: /Reed whistle/ }));
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect([...(bookNow() as string[])].sort()).toEqual(['mire-lamp', 'spark', 'whistle']));
    expect(world.tables.events.map((e) => e.type)).toEqual(['character.pickOwed', 'spell_books.follow']);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Glimmers/ })).toBeNull());
  });
});
