// Update all from several files (spec supplement-import, B4, ticket #319; I2, p58-1): the order the files run in, from
// the packs' `requires` and never from file names; each file paired with its library pack or marked new; what can't
// run named with its reason. Then the runner: each pack saved by the same command as a single Update (or Import), in
// order, stopping at the first failure with what was done. Data and logic only: its screen waits for page 58 (B-3 A).
// Invented packs only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { loadCurrentUser } from '../../core/currentUser.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { importPack, type LibraryPack } from './library.ts';
import type { PackKind, ReadPack } from './packFile.ts';
import { planUpdateAll, runUpdateAll, type PlannedPack, type ReadFile } from './updateAll.ts';

/** A read pack file: its name, kind, `meta.id`, and what it needs and replaces (both kept in its extra meta). */
function pack(name: string, kind: PackKind, extra: Record<string, unknown> = {}): ReadPack {
  return {
    meta: { name, version: '2', kind, formatVersion: 2, source: '', notes: '', extra },
    entries: [{ kind: 'item', packEntryId: 'reed-basket', name: 'Reed basket', data: {} }],
    counts: { item: 1 },
    warnings: [],
    problems: [],
  };
}
const file = (name: string, read: ReadPack): ReadFile => ({ file: name, read: { ok: true, pack: read } });

const setting = pack('The Fen Rules', 'setting', { id: 'fen-rules' });
const zine = pack('The Reed Zine', 'adventure', { id: 'reed-zine', requires: [{ packId: 'fen-rules' }] });
const overlay = pack('Lantern overlay', 'homebrew', { id: 'lantern-overlay', requires: ['reed-zine', 'fen-rules'] });

/** A library pack, as loadLibrary gives it: only its id, name and stored meta matter here. */
const inLibrary = (id: string, name: string, extraMeta: Record<string, unknown>): Pick<LibraryPack, 'id' | 'name' | 'extraMeta'> => ({ id, name, extraMeta });

const order = (planned: readonly PlannedPack[]) => planned.map((p) => p.pack.meta.name);

describe('planUpdateAll: the order (I2, story 19)', () => {
  // Purpose: a setting, a zine that needs it and an overlay that needs both, given in reverse file order, come out
  // setting first, then the zine, then the overlay: the order comes from `requires`, never from the files' order.
  it('puts the setting first, whatever the order of the files', () => {
    const plan = planUpdateAll([file('a-overlay.json', overlay), file('b-zine.json', zine), file('c-setting.json', setting)], []);
    expect(order(plan.run)).toEqual(['The Fen Rules', 'The Reed Zine', 'Lantern overlay']);
    expect(plan.skipped).toEqual([]);
  });

  // Purpose: packs that need nothing of each other come in the same order however the files are named or given
  // (setting before adventure before homebrew, then by the pack's name), so file names never decide.
  it('orders packs that need nothing of each other by kind and name, not by file', () => {
    const moss = pack('Moss Rules', 'setting', { id: 'moss-rules' });
    const abbey = pack('The Drowned Abbey', 'adventure', { id: 'drowned-abbey' });
    const one = planUpdateAll([file('1.json', abbey), file('2.json', moss), file('3.json', setting)], []);
    const two = planUpdateAll([file('z.json', setting), file('y.json', abbey), file('x.json', moss)], []);
    expect(order(one.run)).toEqual(['Moss Rules', 'The Fen Rules', 'The Drowned Abbey']);
    expect(order(two.run)).toEqual(order(one.run));
  });

  // Purpose: a need the library already holds is met (the pack is not skipped) and sets no order among the files.
  it('takes a need met by the library as met', () => {
    const plan = planUpdateAll([file('zine.json', zine)], [inLibrary('lib-fen', 'The Fen Rules', { id: 'fen-rules' })]);
    expect(order(plan.run)).toEqual(['The Reed Zine']);
    expect(plan.skipped).toEqual([]);
  });

  // Purpose: a need naming a pack's old id (`meta.replaces`) is met by the pack that replaces it (07, Update's table).
  it('meets a need for an old id through the pack that replaces it', () => {
    const renamed = pack('The Fen Rules', 'setting', { id: 'fen-rules-2', replaces: ['fen-rules'] });
    const plan = planUpdateAll([file('zine.json', zine), file('setting.json', renamed)], []);
    expect(order(plan.run)).toEqual(['The Fen Rules', 'The Reed Zine']);
  });
});

describe('planUpdateAll: what is skipped, and why (stories 18 and 19)', () => {
  // Purpose: a pack whose need is in neither the library nor the files is named with that need and skipped; the
  // rest still run.
  it('names and skips a pack with a missing need', () => {
    const hollow = pack('Moth Hollow', 'adventure', { id: 'moth-hollow', requires: ['moth-rules'] });
    const plan = planUpdateAll([file('hollow.json', hollow), file('setting.json', setting)], []);
    expect(order(plan.run)).toEqual(['The Fen Rules']);
    expect(plan.skipped).toEqual([{ file: 'hollow.json', name: 'Moth Hollow', reason: 'It needs "moth-rules", which is in neither your library nor these files.' }]);
  });

  // Purpose: two packs that need each other are each named, the cycle said, and both skipped; the rest still run.
  it('names and skips the packs of a cycle', () => {
    const bog = pack('Bog Lurkers', 'adventure', { id: 'bog-lurkers', requires: ['mud-step'] });
    const mud = pack('Mud Step', 'adventure', { id: 'mud-step', requires: ['bog-lurkers'] });
    const plan = planUpdateAll([file('bog.json', bog), file('mud.json', mud), file('setting.json', setting)], []);
    expect(order(plan.run)).toEqual(['The Fen Rules']);
    expect(plan.skipped).toEqual([
      { file: 'bog.json', name: 'Bog Lurkers', reason: 'Bog Lurkers and Mud Step need each other, so neither can go first.' },
      { file: 'mud.json', name: 'Mud Step', reason: 'Bog Lurkers and Mud Step need each other, so neither can go first.' },
    ]);
  });

  // Purpose: a pack that needs itself is a cycle of one, named and skipped.
  it('names a pack that needs itself', () => {
    const self = pack('Bog Lurkers', 'adventure', { id: 'bog-lurkers', requires: ['bog-lurkers'] });
    expect(planUpdateAll([file('bog.json', self)], []).skipped).toEqual([{ file: 'bog.json', name: 'Bog Lurkers', reason: 'Bog Lurkers needs itself, so it can never go first.' }]);
  });

  // Purpose: a pack that needs a skipped one is skipped too, named with the pack it waits on, rather than run
  // ahead of it.
  it('skips a pack that needs a skipped one', () => {
    const hollow = pack('Moth Hollow', 'setting', { id: 'moth-hollow', requires: ['moth-rules'] });
    const after = pack('Moth Hollow tales', 'adventure', { id: 'moth-tales', requires: ['moth-hollow'] });
    const plan = planUpdateAll([file('tales.json', after), file('hollow.json', hollow)], []);
    expect(plan.run).toEqual([]);
    expect(plan.skipped).toContainEqual({ file: 'tales.json', name: 'Moth Hollow tales', reason: 'It needs Moth Hollow, which is skipped.' });
  });

  // Purpose: a file the app can't read is named with the reader's own reason, and the rest still run.
  it('names an unreadable file with its reason', () => {
    const plan = planUpdateAll([{ file: 'torn.json', read: { ok: false, message: "This file isn't a pack file." } }, file('setting.json', setting)], []);
    expect(order(plan.run)).toEqual(['The Fen Rules']);
    expect(plan.skipped).toEqual([{ file: 'torn.json', name: null, reason: "This file isn't a pack file." }]);
  });

  // Purpose: two files that are the same pack (one `meta.id`) are both named and skipped: neither file's order may pick.
  it('skips two files that are the same pack', () => {
    const plan = planUpdateAll([file('fen-1.json', setting), file('fen-2.json', setting)], []);
    expect(plan.run).toEqual([]);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['Two files are the same pack: fen-1.json and fen-2.json.', 'Two files are the same pack: fen-1.json and fen-2.json.']);
  });

  // Purpose: two files of one pack under its old and new ids (one's `meta.replaces` names the other's `meta.id`) are
  // the same pack too, so both are skipped rather than run in a guessed order (review of spec supplement-import, nit 10).
  it('skips two files of one pack when one replaces the other', () => {
    const renamed = pack('The Fen Rules', 'setting', { id: 'fen-rules-2', replaces: ['fen-rules'] });
    const plan = planUpdateAll([file('fen-old.json', setting), file('fen-new.json', renamed)], []);
    expect(plan.run).toEqual([]);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['Two files are the same pack: fen-old.json and fen-new.json.', 'Two files are the same pack: fen-old.json and fen-new.json.']);
  });

  // Purpose: a need met only by a file of this run that is itself skipped says so, never that the pack is in neither the
  // library nor the files (review of spec supplement-import, nit 10).
  it('says a need met by a skipped file is skipped', () => {
    const plan = planUpdateAll([file('zine.json', zine), file('fen-1.json', setting), file('fen-2.json', setting)], []);
    expect(plan.run).toEqual([]);
    expect(plan.skipped).toContainEqual({ file: 'zine.json', name: 'The Reed Zine', reason: 'It needs The Fen Rules, which is skipped.' });
  });
});

describe('planUpdateAll: paired with the library, or new (story 17)', () => {
  // Purpose: a file is paired with the library pack of the same `meta.id`, and becomes its Update.
  it('pairs a file with its library pack by meta.id', () => {
    const library = [inLibrary('lib-fen', 'The Fen Rules', { id: 'fen-rules' }), inLibrary('lib-moss', 'Moss Rules', { id: 'moss-rules' })];
    expect(planUpdateAll([file('setting.json', setting)], library).run[0]!.target).toMatchObject({ id: 'lib-fen' });
  });

  // Purpose: a file whose `meta.replaces` names a library pack's id is that pack's Update, not a new pack.
  it('pairs a file with the library pack it replaces', () => {
    const renamed = pack('The Fen Rules', 'setting', { id: 'fen-rules-2', replaces: ['fen-rules'] });
    expect(planUpdateAll([file('setting.json', renamed)], [inLibrary('lib-fen', 'The Fen Rules', { id: 'fen-rules' })]).run[0]!.target).toMatchObject({ id: 'lib-fen' });
  });

  // Purpose: a pack not in the library is marked new (no target), to be imported in the same run.
  it('marks a pack not in the library as new', () => {
    const plan = planUpdateAll([file('setting.json', setting), file('zine.json', zine)], [inLibrary('lib-fen', 'The Fen Rules', { id: 'fen-rules' })]);
    expect(plan.run.map((p) => [p.pack.meta.name, p.target?.id ?? 'new'])).toEqual([
      ['The Fen Rules', 'lib-fen'],
      ['The Reed Zine', 'new'],
    ]);
  });

  // Purpose: a file without a `meta.id` can't say which pack it is, so among two good files it is named and skipped,
  // never imported as a new pack nor matched by its name, and the good ones still run (#464; #319 ⚑ 1, sitting C).
  it('skips a file without a meta.id and names it', () => {
    const plain = pack('The Fen Rules', 'setting');
    const plan = planUpdateAll([file('zine.json', zine), file('plain.json', plain), file('setting.json', setting)], [inLibrary('lib-fen', 'The Fen Rules', { id: 'fen-rules' })]);
    expect(order(plan.run)).toEqual(['The Fen Rules', 'The Reed Zine']);
    expect(plan.run[0]!.file).toBe('setting.json');
    expect(plan.skipped).toEqual([{ file: 'plain.json', name: 'The Fen Rules', reason: "It has no pack id, so it can't say which pack it is." }]);
  });

  // Purpose: a file with old ids (`meta.replaces`) but no `meta.id` of its own is skipped too: it still can't say which
  // pack it is now, and a need for its old id is said to be skipped rather than met.
  it('skips a file with old ids but no meta.id', () => {
    const plain = pack('The Fen Rules', 'setting', { replaces: ['fen-rules'] });
    const plan = planUpdateAll([file('plain.json', plain), file('zine.json', zine)], []);
    expect(plan.run).toEqual([]);
    expect(plan.skipped).toEqual([
      { file: 'plain.json', name: 'The Fen Rules', reason: "It has no pack id, so it can't say which pack it is." },
      { file: 'zine.json', name: 'The Reed Zine', reason: 'It needs The Fen Rules, which is skipped.' },
    ]);
  });

  // Purpose: a skipped no-id file's old ids no longer make a good file count as the same pack: beside a file with
  // `id: 'fen-rules'`, a file with no id and `replaces: ['fen-rules']` is skipped alone, and the good one runs (#464).
  it("lets a good file run beside a no-id file whose old ids name it", () => {
    const plain = pack('The Fen Rules (draft)', 'setting', { replaces: ['fen-rules'] });
    const plan = planUpdateAll([file('plain.json', plain), file('setting.json', setting)], []);
    expect(plan.run.map((p) => p.file)).toEqual(['setting.json']);
    expect(plan.skipped).toEqual([{ file: 'plain.json', name: 'The Fen Rules (draft)', reason: "It has no pack id, so it can't say which pack it is." }]);
  });

  // Purpose: a file that two library packs both answer to is named and skipped, never paired by a guess.
  it('skips a file two library packs answer to', () => {
    const renamed = pack('The Fen Rules', 'setting', { id: 'fen-rules-2', replaces: ['fen-rules'] });
    const library = [inLibrary('lib-old', 'Old Fen Rules', { id: 'fen-rules' }), inLibrary('lib-new', 'Fen Rules (copy)', { id: 'fen-rules-2' })];
    expect(planUpdateAll([file('setting.json', renamed)], library).skipped).toEqual([
      { file: 'setting.json', name: 'The Fen Rules', reason: 'It matches two packs in your library: Old Fen Rules and Fen Rules (copy).' },
    ]);
  });
});

describe('runUpdateAll: the run (story 15, p58-3)', () => {
  async function world() {
    const made = createFakeDb();
    const gm = made.addPerson('wren@reeds.example', 'Wren');
    made.signInAs(gm);
    const user = (await loadCurrentUser(made.db)) as CurrentUser;
    const registry = createAppRegistry();
    const first = await runCommand(registry, made.db, user, importPack, { pack: pack('The Fen Rules', 'setting', { id: 'fen-rules' }) });
    if (!first.ok) throw new Error(first.message);
    const library = [{ ...inLibrary(first.value, 'The Fen Rules', { id: 'fen-rules' }), ownerUserId: user.id }];
    return { made, user, registry, library };
  }

  // Purpose: each planned pack is saved in order, an Update through the library's update command and a new one
  // through its import, and the run says what was done.
  it('updates and imports in order, and says what was done', async () => {
    const { made, user, registry, library } = await world();
    const plan = planUpdateAll([file('zine.json', zine), file('setting.json', setting)], library);
    const result = await runUpdateAll(registry, made.db, user, plan.run);
    expect(result.failed).toBeNull();
    expect(result.done.map((d) => [d.name, d.updated])).toEqual([
      ['The Fen Rules', true],
      ['The Reed Zine', false],
    ]);
    expect(result.done[0]!.packId).toBe(library[0]!.id);
    expect(made.tables.packs.map((p) => p.name).sort()).toEqual(['The Fen Rules', 'The Reed Zine']);
  });

  // Purpose: the run stops at the first failure: what came before stays saved and is said, the failed pack is named
  // with the command's own words, and nothing after it is tried.
  it('stops at the first failure and says what was done', async () => {
    const { made, user, registry, library } = await world();
    const plan = planUpdateAll([file('setting.json', setting), file('zine.json', zine), file('overlay.json', overlay)], library);
    // The zine's update is refused: it names a library pack this person does not own.
    const run = plan.run.map((p) => (p.pack === zine ? { ...p, target: { id: 'someone-elses', ownerUserId: 'someone-else' } } : p));
    const result = await runUpdateAll(registry, made.db, user, run);
    expect(result.done.map((d) => d.name)).toEqual(['The Fen Rules']);
    expect(result.failed).toMatchObject({ name: 'The Reed Zine', file: 'zine.json' });
    expect(result.failed!.message).toBeTruthy();
    expect(made.tables.packs.map((p) => p.name)).not.toContain('Lantern overlay');
  });

  // Purpose: ✕ before a pack ends the run there (p58-3): what is saved stays, nothing after is tried, and no
  // failure is said.
  it('ends when asked, keeping what is saved', async () => {
    const { made, user, registry, library } = await world();
    const plan = planUpdateAll([file('setting.json', setting), file('zine.json', zine)], library);
    const result = await runUpdateAll(registry, made.db, user, plan.run, async (next) => next.pack !== zine);
    expect(result.done.map((d) => d.name)).toEqual(['The Fen Rules']);
    expect(result.failed).toBeNull();
    expect(result.ended).toBe(true);
    expect(made.tables.packs.map((p) => p.name)).toEqual(['The Fen Rules']);
  });
});
