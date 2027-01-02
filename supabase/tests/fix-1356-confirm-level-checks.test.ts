// What public.confirm_level checks when a player takes a level (#1356;
// supabase/migrations/20261222130000_fix_1356_confirm_level_checks.sql). Test database only; invented names (Wren, Odo,
// Dame Orrin, Gaffer Sedge, the Heron Mother, the Eel Father). In plain words:
//   1. The XP: the owner's level is refused below the level's start in the class's XP table; the GM's is not, nor a
//      level the GM gave, nor one whose table the database can't find.
//   2. The needs: the same for the campaign's gates (downtime, training), read from the setting rules and the campaign.
//   3. The mentor: a training already done for the level is taken again after an Undo, sent or not, so the record and
//      the log line name the mentor as they did the first time.
//   4. The Undo: once the GM set hidden charges on a level's garb, the owner's Undo of the level is refused.
//   5. The garb: an item an Update renamed is still found; the owner takes only their own patron's, at the tier the
//      level reaches.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { confirmLevelWords } from '../../src/modules/characters/levelLogWords.ts';
import { allowTraining, askTraining, confirmLevel, giveLevel, markMentor, showMentor, type LevelConfirm, type LevellingCharacter } from '../../src/modules/characters/levelUpData.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);

const NOT_MET = "This level's needs aren't met yet.";
const NO_FIT = "The level's picks don't fit.";
const USED = 'The garb has been used since. Put it back first.';

const pack = (name: string, parts: Record<string, unknown>) => JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version: '1', kind: 'homebrew' }, ...parts });
const training = { kind: 'requirement', id: 'mentoring', name: 'Mentoring', weeks: { set: 1 } };
const PACKS = {
  // The classes, their XP tables, and two patrons with their garb.
  fen: pack('Fen ways', {
    classes: [
      { id: 'lantern-warden', name: 'Lantern warden', xpTableId: 'warden-xp' },
      {
        id: 'hedge-caster',
        name: 'Hedge caster',
        xpTableId: 'caster-xp',
        progression: [
          { level: 1, spellSlots: [1] },
          { level: 4, spellSlots: [2, 1] },
          { level: 6, spellSlots: [2, 2, 1] },
        ],
      },
      { id: 'reed-singer', name: 'Reed singer' },
    ],
    xpTables: [
      { id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 4000 }] },
      { id: 'caster-xp', name: 'Caster XP', levels: [{ level: 1, xp: 0 }, { level: 4, xp: 5000 }, { level: 5, xp: 5000 }] },
    ],
    patrons: [
      {
        id: 'heron-mother',
        name: 'The Heron Mother',
        replaces: ['old-heron'],
        holyGarb: [
          { atSpellLevel: 1, text: 'A reed belt', itemIds: ['reed-belt'] },
          { atSpellLevel: 2, text: 'A reed mantle and a lamp', itemIds: ['reed-mantle', 'old-lamp', 'old-bell'] },
          { atSpellLevel: 3, text: 'A reed crown', itemIds: ['reed-crown'] },
        ],
      },
      { id: 'eel-father', name: 'The Eel Father', holyGarb: [{ atSpellLevel: 2, text: 'An eel hood', itemIds: ['eel-hood'] }] },
    ],
    items: [
      { id: 'reed-belt', name: 'Reed belt', category: 'clothing', forSale: false },
      { id: 'reed-mantle', name: 'Reed mantle', category: 'clothing', forSale: false },
      { id: 'reed-crown', name: 'Reed crown', category: 'clothing', forSale: false },
      { id: 'eel-hood', name: 'Eel hood', category: 'clothing', forSale: false },
      { id: 'marsh-lamp', name: 'Marsh lamp', category: 'treasure', forSale: false },
      // The lamp an Update renamed: the patron still names it by its old id.
      { id: 'heron-lamp', name: 'Heron lamp', category: 'clothing', forSale: false, replaces: ['old-lamp'] },
      // Two items both claim the old bell, so it is neither's.
      { id: 'tin-bell', name: 'Tin bell', category: 'clothing', forSale: false, replaces: ['old-bell'] },
      { id: 'horn-bell', name: 'Horn bell', category: 'clothing', forSale: false, replaces: ['old-bell'] },
    ],
  }),
  // The warden's table again, with a lower start for level 2.
  kinder: pack('Kinder ways', { xpTables: [{ id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1000 }] }] }),
  mentors: pack('Mentor house', { rulesSets: [{ id: 'mentor-rules', name: 'Mentor rules', levelUp: { gates: [training] } }] }),
  choosy: pack('Choosy house', {
    options: [{ id: 'mentors', name: 'Mentors', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
    rulesSets: [{ id: 'choosy-rules', name: 'Choosy rules', levelUp: { gates: [{ ...training, option: 'mentors' }] } }],
  }),
  resting: pack('Resting house', { rulesSets: [{ id: 'rest-rules', name: 'Rest rules', levelUp: { when: 'downtime' } }] }),
  free: pack('Free house', { rulesSets: [{ id: 'free-rules', name: 'Free rules', levelUp: { when: 'anyTime' } }] }),
  // The older word and the gates, saying different things.
  both: pack('Both house', { rulesSets: [{ id: 'both-rules', name: 'Both rules', levelUp: { when: 'downtime', gates: [] } }] }),
  // An item that still has the id the fen's lamp had before its Update.
  spare: pack('Spare lamps', { items: [{ id: 'old-lamp', name: 'Old lamp', category: 'clothing', forSale: false }] }),
};
type PackKey = keyof typeof PACKS;
const packIds = {} as Record<PackKey, string>;
const itemIds = new Map<string, string>();
const entry = (id: string) => itemIds.get(id)!;

interface Table {
  campaignId: string;
  wren: LevellingCharacter;
  odo: LevellingCharacter;
}
const HERON = { patron: { id: 'heron-mother', name: 'The Heron Mother' } };

/** An expedition is under way: that is an adventure for a level's needs, as the app reads it (#2683). */
const setOut = async (campaign: string) => must(await world.admin.from('expeditions').insert({ campaign_id: campaign, mode: 'wilderness' }).select('id'));

/**
 * A fresh campaign with the fen pack (and those named): Wren (player A's, a level 1 warden with 2,000 XP, the start of
 * level 2) and Odo (player B's, a level 3 caster with 5,000 XP, the start of level 4, following the Heron Mother).
 */
async function table(more: { packs?: PackKey[]; choices?: Partial<Record<PackKey, Record<string, string>>>; mode?: 'adventure' | 'downtime'; when?: 'downtime' | 'anyTime'; wren?: Record<string, unknown>; odo?: Record<string, unknown> } = {}): Promise<Table> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Heron Fen', created_by: world.gm.id, mode: more.mode ?? 'downtime', settings: more.when ? { levelUpWhen: more.when } : {} }).select('id').single()).id as string;
  if (more.mode === 'adventure') await setOut(campaign);
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaign, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  for (const key of ['fen', ...(more.packs ?? [])] as PackKey[]) {
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: packIds[key] }));
    const choices = more.choices?.[key];
    if (choices) must(await world.admin.from('campaign_packs').update({ option_choices: choices }).eq('campaign_id', campaign).eq('pack_id', packIds[key]).select('id'));
  }
  const pc = (name: string, owner: Person, level: number, classRef: string, xp: number, creation: unknown) => ({
    campaign_id: campaign,
    kind: 'pc',
    name,
    owner_type: 'user',
    owner_user_id: owner.id,
    approval: 'approved',
    status: 'active',
    level,
    classes: [{ classRef, level, xp }],
    hp_max: 8,
    hp_current: 8,
    creation,
  });
  const rows = must(
    await world.admin
      .from('actors')
      .insert([
        { ...pc('Wren', world.playerA, 1, 'lantern-warden', 2000, {}), ...more.wren },
        { ...pc('Odo', world.playerB, 3, 'hedge-caster', 5000, HERON), ...more.odo },
      ])
      .select('id, name, campaign_id, owner_user_id'),
  ) as { id: string; name: string; campaign_id: string; owner_user_id: string }[];
  const ref = (name: string): LevellingCharacter => {
    const row = rows.find((r) => r.name === name)!;
    return { id: row.id, campaignId: row.campaign_id, ownerUserId: row.owner_user_id };
  };
  return { campaignId: campaign, wren: ref('Wren'), odo: ref('Odo') };
}

const warden = (xp: number) => ({ classes: [{ classRef: 'lantern-warden', level: 1, xp }] });
/** Wren takes level 2 (as player A, or as the GM). */
const wrenLevels = (t: Table, more: Partial<LevelConfirm> = {}, person: Person = world.playerA) => as(person, confirmLevel, { character: t.wren, classIndex: 0, level: 2, hpGain: 4, ...more });
/** Odo takes level 4, with this garb (as player B, or as the GM). */
const odoLevels = (t: Table, garb: string[], person: Person = world.playerB, level = 4) => as(person, confirmLevel, { character: t.odo, classIndex: 0, level, hpGain: 3, garb: garb.map(entry) });
const levelOf = async (who: LevellingCharacter) => must(await world.admin.from('actors').select('level').eq('id', who.id).single()).level as number;
const packOf = async (who: LevellingCharacter) => (must(await world.admin.from('inventory_lines').select('name').eq('actor_id', who.id).order('name')) as { name: string }[]).map((l) => l.name);
const levelLine = async (t: Table) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', 'level.confirm').eq('target_table', 'actors').is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = async (person: Person, t: Table, author: Person) => as(person, undoChange, { campaignId: t.campaignId, eventId: await levelLine(t), authorUserId: author.id });

/** The log's words for the newest level taken in the campaign. */
async function loggedLevel(t: Table): Promise<string | null> {
  const made = must(await world.playerA.db.from('events').select('after').eq('campaign_id', t.campaignId).eq('target_table', 'level_ups').is('before', null).order('seq', { ascending: false }).limit(1)) as { after: Record<string, unknown> }[];
  const log = { events: made.map((e) => ({ targetTable: 'level_ups', before: null, after: e.after })) } as unknown as Parameters<typeof confirmLevelWords>[0];
  return confirmLevelWords(log, { names: { characters: new Map([[t.wren.id, 'Wren']]) }, named: (map: Map<string, string>, id: unknown, fallback: string) => map.get(String(id)) ?? fallback } as unknown as Parameters<typeof confirmLevelWords>[1]) as string | null;
}

/** A person of the campaign the GM shows as a mentor. */
async function mentor(t: Table, name: string): Promise<string> {
  const person = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: t.campaignId, kind: 'npc', name, owner_type: 'gm', owner_user_id: null, approval: 'approved', status: 'active', level: 7, classes: [{ classRef: 'lantern-warden', level: 7, xp: 0 }] })
      .select('id')
      .single(),
  ).id as string;
  const shown = { campaignId: t.campaignId, person: { actorId: person }, words: { name, classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep' } };
  await ok(as(world.gm, markMentor, shown));
  return (await ok(as(world.gm, showMentor, shown))).id;
}
/** Wren's training for level 2 with a mentor, a week long, allowed by the GM. */
async function trained(t: Table, name: string) {
  const asked = await ok(as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 1, cost: {}, mentorId: await mentor(t, name) }));
  return ok(as(world.gm, allowTraining, { training: asked }));
}
/** The campaign's clock, set on by so many days. */
async function daysOn(t: Table, days: number) {
  const { error } = await world.admin.from('campaign_clocks').upsert({ campaign_id: t.campaignId, seconds: days * 86_400 }, { onConflict: 'campaign_id' });
  if (error) throw error;
}

beforeAll(async () => {
  world = await buildWorld();
  for (const key of Object.keys(PACKS) as PackKey[]) {
    const read = readPackJson(PACKS[key]);
    if (!read.ok) throw new Error(read.message);
    packIds[key] = await ok(as(world.gm, importPack, { pack: read.pack }));
  }
  for (const row of must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packIds.fen).eq('kind', 'item')) as { id: string; pack_entry_id: string }[]) itemIds.set(row.pack_entry_id, row.id);
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('1. the XP the level starts at', () => {
  // Purpose (item 2): a player who calls the function directly, one XP short of the level's start in the class's table,
  // is refused, and nothing changes.
  it('refuses the owner below the level’s start', async () => {
    const t = await table({ wren: warden(1999) });
    expect(said(await wrenLevels(t))).toBe(NOT_MET);
    expect(await levelOf(t.wren)).toBe(1);
  });

  // Purpose: exactly the level's start is enough.
  it('lets the owner through at the level’s start', async () => {
    const t = await table();
    expect(said(await wrenLevels(t))).toBe('done');
  });

  // Purpose: the GM's confirm is not held to the XP.
  it('does not hold the GM to it', async () => {
    const t = await table({ wren: warden(0) });
    expect(said(await wrenLevels(t, {}, world.gm))).toBe('done');
  });

  // Purpose (lu-29): a level the GM gave has no needs, so the owner takes it with neither the XP nor the downtime.
  it('lets the owner take a level the GM gave, in an adventure and short of the XP', async () => {
    const t = await table({ wren: warden(0), mode: 'adventure', when: 'downtime' });
    await ok(as(world.gm, giveLevel, { character: t.wren, classIndex: 0, level: 2, reason: 'Held the keep door', gains: [] }));
    expect(said(await wrenLevels(t))).toBe('done');
  });

  // Purpose: where the database finds no table (a class with none, a class no attached pack has, a level past the
  // table's end), it can't say the XP is short, so it blocks nothing.
  it('blocks nothing where it finds no start for the level', async () => {
    for (const classes of [[{ classRef: 'reed-singer', level: 1, xp: 0 }], [{ classRef: 'mire-stalker', level: 1, xp: 0 }]]) {
      const t = await table({ wren: { classes } });
      expect(said(await wrenLevels(t))).toBe('done');
    }
    const past = await table({ wren: { level: 3, classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }] } });
    expect(said(await wrenLevels(past, { level: 4 }))).toBe('done');
  });

  // Purpose: when two attached packs give the table different starts, the owner is held to the lower one: which copy the
  // screen reads depends on the packs' order, and a level a screen offers is never refused.
  it('holds the owner to the lowest start the attached packs give', async () => {
    const enough = await table({ packs: ['kinder'], wren: warden(1000) });
    expect(said(await wrenLevels(enough))).toBe('done');
    const short = await table({ packs: ['kinder'], wren: warden(999) });
    expect(said(await wrenLevels(short))).toBe(NOT_MET);
  });
});

describe('2. the campaign’s needs', () => {
  // Purpose (item 2, lu-14): with levels only in downtime (the campaign's own switch), the owner is refused during an
  // adventure and let through in downtime.
  it('refuses the owner in an adventure where the campaign says downtime', async () => {
    const t = await table({ mode: 'adventure', when: 'downtime' });
    expect(said(await wrenLevels(t))).toBe(NOT_MET);
    must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('campaign_id', t.campaignId).select('id'));
    must(await world.admin.from('campaigns').update({ mode: 'downtime' }).eq('id', t.campaignId).select('id'));
    expect(said(await wrenLevels(t))).toBe('done');
  });

  // Purpose: the same gate from the setting rules.
  it('refuses the owner in an adventure where the setting rules say downtime', async () => {
    const t = await table({ packs: ['resting'], mode: 'adventure' });
    expect(said(await wrenLevels(t))).toBe(NOT_MET);
  });

  // Purpose: the campaign's switch "any time" drops the setting rules' downtime gate, as the app reads it.
  it('lets the owner through where the campaign says any time', async () => {
    const t = await table({ packs: ['resting'], mode: 'adventure', when: 'anyTime' });
    expect(said(await wrenLevels(t))).toBe('done');
  });

  // Purpose: where two packs speak of the needs, the top one (the last attached) is the one that holds.
  it('holds the owner to the top pack’s needs alone', async () => {
    const freed = await table({ packs: ['mentors', 'free'] });
    expect(said(await wrenLevels(freed))).toBe('done');
    const held = await table({ packs: ['free', 'mentors'] });
    expect(said(await wrenLevels(held))).toBe(NOT_MET);
  });

  // Purpose: in one rules set, the list of gates wins over the older `when` word: an empty list holds nothing.
  it('reads the gates before the older word for downtime', async () => {
    const t = await table({ packs: ['both'], mode: 'adventure' });
    expect(said(await wrenLevels(t))).toBe('done');
  });

  // Purpose: the GM's confirm is not held to the gates.
  it('does not hold the GM to the gates', async () => {
    const t = await table({ packs: ['resting', 'mentors'], mode: 'adventure' });
    expect(said(await wrenLevels(t, {}, world.gm))).toBe('done');
  });

  // Purpose (item 2, trap 4): where a level needs training, a call that sends none is refused.
  it('refuses the owner with no training where the level needs one', async () => {
    const t = await table({ packs: ['mentors'] });
    expect(said(await wrenLevels(t))).toBe(NOT_MET);
  });

  // Purpose: a training the GM allowed meets the need only once its weeks have run on the campaign's clock.
  it('refuses the owner until the training’s weeks have run', async () => {
    const t = await table({ packs: ['mentors'] });
    const weeks = await trained(t, 'Dame Orrin');
    await daysOn(t, 6);
    expect(said(await wrenLevels(t, { trainingId: weeks.id }))).toBe(NOT_MET);
    await daysOn(t, 7);
    expect(said(await wrenLevels(t, { trainingId: weeks.id }))).toBe('done');
  });

  // Purpose (of-3): a gate with an option holds only while that option is on.
  it('holds a gate with an option only while the option is on', async () => {
    const off = await table({ packs: ['choosy'] });
    expect(said(await wrenLevels(off))).toBe('done');
    const on = await table({ packs: ['choosy'], choices: { choosy: { mentors: 'on' } } });
    expect(said(await wrenLevels(on))).toBe(NOT_MET);
  });
});

describe('3. the mentor, after an Undo', () => {
  // Purpose (item 1): the training stays done after the level's Undo (lu-31); sent again for the same level and
  // character, it is accepted and the record names the mentor.
  it('takes a done training again', async () => {
    const t = await table();
    const weeks = await trained(t, 'Dame Orrin');
    await ok(wrenLevels(t, { trainingId: weeks.id }));
    await ok(undo(world.playerA, t, world.playerA));
    expect(await ok(wrenLevels(t, { trainingId: weeks.id }))).toMatchObject({ trainingId: weeks.id, mentorName: 'Dame Orrin' });
  });

  // Purpose (item 1): the app sends no training after an Undo, so the database finds the done one itself: the record and
  // the log line name the mentor as they did the first time, and the level's Undo still works.
  it('finds the done training when none is sent, and the log line names the mentor again', async () => {
    const t = await table({ packs: ['mentors'] });
    const weeks = await trained(t, 'Dame Orrin');
    await daysOn(t, 7);
    await ok(wrenLevels(t, { trainingId: weeks.id }));
    const first = await loggedLevel(t);
    expect(first).toBe('Wren reached level 2, trained with Dame Orrin.');
    await ok(undo(world.playerA, t, world.playerA));
    expect(await ok(wrenLevels(t))).toMatchObject({ trainingId: weeks.id, mentorName: 'Dame Orrin' });
    expect(await loggedLevel(t)).toBe(first);
    await ok(undo(world.playerA, t, world.playerA));
    expect(await levelOf(t.wren)).toBe(1);
    expect(must(await world.admin.from('trainings').select('state').eq('id', weeks.id).single()).state).toBe('done');
  });

  // Purpose: with two trainings done for the level, the one found is the latest.
  it('finds the latest of two done trainings', async () => {
    const t = await table();
    for (const name of ['Dame Orrin', 'Gaffer Sedge']) {
      const weeks = await trained(t, name);
      await ok(wrenLevels(t, { trainingId: weeks.id }));
      await ok(undo(world.playerA, t, world.playerA));
    }
    expect((await ok(wrenLevels(t))).mentorName).toBe('Gaffer Sedge');
  });

  // Purpose: a done training meets the training need alone: the level taken again is still refused in an adventure where
  // the campaign says downtime.
  it('opens no other need with the done training', async () => {
    const t = await table({ packs: ['mentors'], when: 'downtime' });
    const weeks = await trained(t, 'Dame Orrin');
    await daysOn(t, 7);
    await ok(wrenLevels(t, { trainingId: weeks.id }));
    await ok(undo(world.playerA, t, world.playerA));
    must(await world.admin.from('campaigns').update({ mode: 'adventure' }).eq('id', t.campaignId).select('id'));
    await setOut(t.campaignId);
    expect(said(await wrenLevels(t))).toBe(NOT_MET);
  });

  // Purpose: a done training is found for the class whose level was undone, not for the character's other class.
  it('does not find it for another class', async () => {
    const t = await table({ wren: { level: 2, classes: [{ classRef: 'lantern-warden', level: 1, xp: 2000 }, { classRef: 'reed-singer', level: 1, xp: 0 }] } });
    const weeks = await trained(t, 'Dame Orrin');
    await ok(wrenLevels(t, { trainingId: weeks.id }));
    await ok(undo(world.playerA, t, world.playerA));
    expect(await ok(wrenLevels(t, { classIndex: 1 }))).toMatchObject({ trainingId: null, mentorName: null });
  });

  // Purpose: a training that is sent wins over a done one.
  it('keeps to the training that is sent', async () => {
    const t = await table();
    const first = await trained(t, 'Dame Orrin');
    await ok(wrenLevels(t, { trainingId: first.id }));
    await ok(undo(world.playerA, t, world.playerA));
    const second = await trained(t, 'Gaffer Sedge');
    expect(await ok(wrenLevels(t, { trainingId: second.id }))).toMatchObject({ trainingId: second.id, mentorName: 'Gaffer Sedge' });
  });

  // Purpose: only a done training is found: with none, or with one still running, the record names no mentor and the
  // running one is left as it is. One only asked for is still refused when sent, as is one that ran for another level.
  it('records no training where none is done, and still refuses one that does not fit', async () => {
    const none = await table();
    expect(await ok(wrenLevels(none))).toMatchObject({ trainingId: null, mentorName: null });
    const running = await table();
    const weeks = await trained(running, 'Dame Orrin');
    expect(await ok(wrenLevels(running))).toMatchObject({ trainingId: null, mentorName: null });
    expect(must(await world.admin.from('trainings').select('state').eq('id', weeks.id).single()).state).toBe('allowed');
    const asking = await table();
    const asked = await ok(as(world.playerA, askTraining, { character: asking.wren, level: 2, weeks: 1, cost: {} }));
    expect(said(await wrenLevels(asking, { trainingId: asked.id }))).toBe("That training isn't for this level.");
    const later = await ok(as(world.gm, allowTraining, { training: asked }));
    await ok(wrenLevels(asking, { trainingId: later.id }));
    must(await world.admin.from('actors').update({ classes: [{ classRef: 'lantern-warden', level: 2, xp: 4000 }] }).eq('id', asking.wren.id).select('id'));
    expect(said(await wrenLevels(asking, { level: 3, trainingId: later.id }))).toBe("That training isn't for this level.");
    expect((await ok(wrenLevels(asking, { level: 3 }))).trainingId).toBeNull();
  });
});

describe('4. the Undo of a level whose garb the GM touched', () => {
  // Purpose (hard rule 4, deletion exception 5): the GM's hidden charges are on a row, and a log line, the player never
  // reads; the owner's Undo is refused all the same, and the garb and the GM's row stay.
  it('refuses the owner’s Undo once the GM set hidden charges on the garb', async () => {
    const t = await table();
    await ok(odoLevels(t, ['reed-mantle']));
    const line = must(await world.admin.from('inventory_lines').select('id').eq('actor_id', t.odo.id).single()).id as string;
    must(await world.gm.db.from('inventory_line_secrets').insert({ id: line, campaign_id: t.campaignId, charges_total: 3, spent: false }).select('id'));
    expect(must(await world.playerB.db.from('events').select('id').eq('campaign_id', t.campaignId).eq('target_table', 'inventory_line_secrets'))).toEqual([]);
    expect(said(await undo(world.playerB, t, world.playerB))).toBe(USED);
    expect(await levelOf(t.odo)).toBe(4);
    expect(must(await world.admin.from('inventory_line_secrets').select('charges_total').eq('id', line))).toEqual([{ charges_total: 3 }]);
  });

  // Purpose: garb nobody touched still goes with the owner's Undo.
  it('still takes untouched garb back out', async () => {
    const t = await table();
    await ok(odoLevels(t, ['reed-mantle']));
    await ok(undo(world.playerB, t, world.playerB));
    expect([await levelOf(t.odo), await packOf(t.odo)]).toEqual([3, []]);
  });
});

describe('5. the garb', () => {
  // Purpose (item 4): the patron still names the lamp by its old id; the item that replaces it is found and given.
  it('gives an item an Update renamed', async () => {
    const t = await table();
    expect(said(await odoLevels(t, ['reed-mantle', 'heron-lamp']))).toBe('done');
    expect(await packOf(t.odo)).toEqual(['Heron lamp', 'Reed mantle']);
  });

  // Purpose (hard rule 5): a player's direct read has the renamed garb item, as the level gives it (#1858), and no more:
  // an old id two items claim is neither's, and an item no garb names is neither read nor given.
  it('opens the renamed item alone, and refuses an id two items claim and an item that is no garb', async () => {
    const t = await table();
    const asked = ['heron-lamp', 'marsh-lamp', 'reed-mantle', 'tin-bell'];
    expect(must(await world.playerB.db.from('library_entries').select('pack_entry_id').eq('pack_id', packIds.fen).in('pack_entry_id', asked).order('pack_entry_id'))).toEqual([{ pack_entry_id: 'heron-lamp' }, { pack_entry_id: 'reed-mantle' }]);
    for (const id of ['tin-bell', 'marsh-lamp']) expect(said(await odoLevels(t, [id]))).toBe("That item isn't in this campaign's setting rules.");
    expect([await levelOf(t.odo), await packOf(t.odo)]).toEqual([3, []]);
  });

  // Purpose: where another attached pack still has an item with the old id, that item is the one the patron names, and the
  // renamed one is not.
  it('gives the old id to the item that still has it', async () => {
    const t = await table({ packs: ['spare'] });
    expect(said(await odoLevels(t, ['heron-lamp']))).toBe("That item isn't in this campaign's setting rules.");
  });

  // Purpose (item 5): another patron's garb is refused, and so is any garb for a character whose record names no patron.
  it('refuses the owner garb that is not their own patron’s', async () => {
    const t = await table();
    expect(said(await odoLevels(t, ['eel-hood']))).toBe(NO_FIT);
    const none = await table({ odo: { creation: {} } });
    expect(said(await odoLevels(none, ['reed-mantle']))).toBe(NO_FIT);
    expect([await levelOf(t.odo), await packOf(t.odo)]).toEqual([3, []]);
  });

  // Purpose (item 5, lu-27): a tier the level doesn't reach is refused.
  it('refuses the owner a tier the level does not reach', async () => {
    const t = await table();
    expect(said(await odoLevels(t, ['reed-crown']))).toBe(NO_FIT);
  });

  // Purpose (item 5, lu-27): a tier reached before this level was given then, so it is refused now.
  it('refuses the owner a tier reached at an earlier level', async () => {
    const t = await table();
    expect(said(await odoLevels(t, ['reed-belt']))).toBe(NO_FIT);
  });

  // Purpose: the patron's new garb goes through at the level that reaches it, also for a record that names the patron by
  // the id it had before an Update.
  it('gives the owner their patron’s garb at the tier reached', async () => {
    const t = await table({ odo: { creation: { patron: { id: 'old-heron', name: 'The Heron Mother' } } } });
    expect(said(await odoLevels(t, ['reed-mantle']))).toBe('done');
    expect(await packOf(t.odo)).toEqual(['Reed mantle']);
  });

  // Purpose: where the class gives no spells a day the database can read, it can't tell the tier, so it blocks nothing.
  it('does not judge the tier where the class gives no spells a day', async () => {
    const t = await table({ odo: { classes: [{ classRef: 'mire-stalker', level: 3, xp: 0 }] } });
    expect(said(await odoLevels(t, ['reed-mantle']))).toBe('done');
  });

  // Purpose (#1729): one item named twice refuses the whole level, for the owner and for the GM; nothing is written.
  it('refuses a level whose garb names one item twice', async () => {
    const t = await table();
    for (const person of [world.playerB, world.gm]) expect(said(await odoLevels(t, ['reed-mantle', 'heron-lamp', 'reed-mantle'], person))).toBe(NO_FIT);
    expect([await levelOf(t.odo), await packOf(t.odo)]).toEqual([3, []]);
  });

  // Purpose: the GM may give any patron's garb, at any tier, with a level.
  it('does not hold the GM to the patron or the tier', async () => {
    const t = await table({ odo: { creation: {} } });
    expect(said(await odoLevels(t, ['eel-hood', 'reed-crown'], world.gm))).toBe('done');
    expect(await packOf(t.odo)).toEqual(['Eel hood', 'Reed crown']);
  });
});
