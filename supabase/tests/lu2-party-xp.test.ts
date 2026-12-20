// The level-up loop, LU2 (#824; docs/specs/level-up-loop.md, "The data" and "The commands", Testing Decisions Seam 2;
// supabase/migrations/20261211050000_lu2_824_party_xp.sql). TEST project only; invented names (Wren, Odo, Bog lurker).
//   1. Hidden means hidden, and commands only: every member reads party XP and a non-member reads nothing; nobody
//      writes a line or a record through the API, and a line is never deleted. A player reads their own character's
//      share-out record and not another's; the GM reads every record.
//   2. xp.addToParty, xp.editPartyLine and xp.removePartyLine: the GM's, each logged under its name and each undone from
//      the log; a player is refused; a shared or taken-out line can't be edited.
//   3. The treasure mark (lu-3): a treasure is counted once (a second return counts nothing), a taken-out line still
//      marks it, and an undone count frees it.
//   4. xp.shareOut: the lines the GM saw go out together, one record a character with its parts, each character's XP
//      raised per class, in one request; a line changed since refuses the whole share-out; Undo from the log puts the
//      XP and the lines back and marks the records undone.
//   5. xp.give: XP to characters at once, a GM ruling with its reason on the line; or a line into party XP. Each undone
//      from the log.
//   6. The five commands' rows in public.logged_commands: Simple, the GM's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addToPartyXp, editPartyXpLine, giveXp, removePartyXpLine, shareOutPartyXp, type PartyXpLine } from '../../src/modules/characters/partyXp.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, reason?: string) {
  return runCommand(registry, asDb(person), await userOf(person), command, input, reason ? { reason } : {});
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);

type Table = { campaignId: string; wren: string; odo: string };

/** A fresh campaign: Wren (player A's, one class, 100 XP) and Odo (player B's, two classes, 40 and 60 XP). */
async function freshTable(): Promise<Table> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Fen Almanac', created_by: world.gm.id }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaign.id, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  const pc = (name: string, owner: Person, classes: unknown[]) => ({ campaign_id: campaign.id, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1, classes });
  const [wren, odo] = must(
    await world.admin
      .from('actors')
      .insert([
        pc('Wren', world.playerA, [{ classRef: 'lantern-warden', level: 1, xp: 100 }]),
        pc('Odo', world.playerB, [{ classRef: 'hedge-caster', level: 1, xp: 40 }, { classRef: 'lantern-warden', level: 1, xp: 60 }]),
      ])
      .select('id'),
  ) as { id: string }[];
  return { campaignId: campaign.id as string, wren: wren!.id, odo: odo!.id };
}

const add = (person: Person, t: Table, line: { source: string; amount: number; what: string; from?: { kind: string; ref: string } }) =>
  as(person, addToPartyXp, { campaignId: t.campaignId, ...line });
const latestEvent = async (t: Table, type: string) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (person: Person, t: Table, eventId: string) => as(person, undoChange, { campaignId: t.campaignId, eventId, authorUserId: world.gm.id });
const lineOf = async (id: string) => must(await world.admin.from('party_xp_lines').select('amount, what, removed, undone, shared_in').eq('id', id).single());
const xpOf = async (actor: string) => (must(await world.admin.from('actors').select('classes').eq('id', actor).single()).classes as { xp: number }[]).map((c) => c.xp);

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. who reads and who writes', () => {
  let t: Table;
  let line: PartyXpLine;
  beforeAll(async () => {
    t = await freshTable();
    line = await ok(add(world.gm, t, { source: 'foes', amount: 12, what: 'Bog lurker' }));
  }, 120_000);

  // Purpose (lu-1, hard rule 5): every member reads party XP; someone outside the campaign reads none of it.
  it('a member reads party XP; a non-member reads nothing', async () => {
    for (const member of [world.gm, world.playerA, world.playerB]) {
      expect(must(await member.db.from('party_xp_lines').select('id, amount, what').eq('campaign_id', t.campaignId))).toEqual([{ id: line.id, amount: 12, what: 'Bog lurker' }]);
    }
    expect(must(await world.outsider.db.from('party_xp_lines').select('id').eq('campaign_id', t.campaignId))).toEqual([]);
  });

  // Purpose (hard rules 3 and 4): nobody writes a line through the API, not even the GM, and nobody deletes one.
  it('a direct write is refused, and a line is never deleted', async () => {
    for (const person of [world.playerA, world.gm]) {
      expect((await person.db.from('party_xp_lines').insert({ campaign_id: t.campaignId, source: 'gm', amount: 999, what: 'Made up' }).select()).error).toBeTruthy();
      // A player's update matches no row (the rules let only the GM's undo through); the GM's is refused by the guard.
      await person.db.from('party_xp_lines').update({ amount: 999 }).eq('id', line.id);
      await person.db.from('party_xp_lines').delete().eq('id', line.id);
    }
    expect((await world.gm.db.from('party_xp_lines').update({ amount: 999 }).eq('id', line.id).select()).error).toBeTruthy();
    expect(await lineOf(line.id)).toMatchObject({ amount: 12, removed: false, undone: false });
    expect(must(await world.admin.from('party_xp_lines').select('id').eq('campaign_id', t.campaignId))).toHaveLength(1);
  });

  // Purpose (lu-10, hard rule 5): a player reads their own character's share-out record, not another player's; the
  // GM reads them all.
  it("a player reads their own share-out record and not another's", async () => {
    const shares = await ok(as(world.gm, shareOutPartyXp, { campaignId: t.campaignId, lineIds: [line.id], shares: [{ actorId: t.wren, gains: [6], parts: {} }, { actorId: t.odo, gains: [3, 3], parts: {} }] }));
    expect(shares).toHaveLength(2);
    const read = async (person: Person) => (must(await person.db.from('xp_shares').select('actor_id').eq('campaign_id', t.campaignId)) as { actor_id: string }[]).map((r) => r.actor_id).sort();
    expect(await read(world.playerA)).toEqual([t.wren]);
    expect(await read(world.playerB)).toEqual([t.odo]);
    expect(await read(world.gm)).toEqual([t.wren, t.odo].sort());
    expect(await read(world.outsider)).toEqual([]);
    expect((await world.gm.db.from('xp_shares').update({ given: 999 }).eq('actor_id', t.wren).select()).error).toBeTruthy();
  });
});

describe('2. add, edit and take out a line', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose: the GM adds a line, edits it and takes it out, each logged under its command's name and each undone from
  // the log, which puts the line back as it was.
  it('each is logged under its name and undone from the log', async () => {
    const line = await ok(add(world.gm, t, { source: 'foes', amount: 12, what: 'Bog lurker' }));
    await ok(as(world.gm, editPartyXpLine, { campaignId: t.campaignId, lineId: line.id, amount: 24, what: 'Two bog lurkers' }));
    expect(await lineOf(line.id)).toMatchObject({ amount: 24, what: 'Two bog lurkers' });
    await ok(undo(world.gm, t, await latestEvent(t, 'xp.editPartyLine')));
    expect(await lineOf(line.id)).toMatchObject({ amount: 12, what: 'Bog lurker' });

    await ok(as(world.gm, removePartyXpLine, { campaignId: t.campaignId, lineId: line.id }));
    expect(await lineOf(line.id)).toMatchObject({ removed: true });
    await ok(undo(world.gm, t, await latestEvent(t, 'xp.removePartyLine')));
    expect(await lineOf(line.id)).toMatchObject({ removed: false });

    await ok(undo(world.gm, t, await latestEvent(t, 'xp.addToParty')));
    expect(await lineOf(line.id)).toMatchObject({ undone: true });
  });

  // Purpose (hard rule 3): a player is refused each, and nothing changes.
  it('a player is refused', async () => {
    const line = await ok(add(world.gm, t, { source: 'gm', amount: 5, what: 'A clever plan' }));
    expect((await add(world.playerA, t, { source: 'gm', amount: 5, what: 'Me' })).ok).toBe(false);
    expect((await as(world.playerA, editPartyXpLine, { campaignId: t.campaignId, lineId: line.id, amount: 500, what: 'More' })).ok).toBe(false);
    expect((await as(world.playerB, removePartyXpLine, { campaignId: t.campaignId, lineId: line.id })).ok).toBe(false);
    expect(await lineOf(line.id)).toMatchObject({ amount: 5, removed: false });
  });

  // Purpose: a line already taken out, or already shared, can't be edited or taken out again.
  it("a taken-out or shared line can't be changed", async () => {
    const out = await ok(add(world.gm, t, { source: 'foes', amount: 7, what: 'Reed snake' }));
    await ok(as(world.gm, removePartyXpLine, { campaignId: t.campaignId, lineId: out.id }));
    expect(said(await as(world.gm, editPartyXpLine, { campaignId: t.campaignId, lineId: out.id, amount: 9, what: 'Reed snake' }))).toBe('That party XP has been shared out or taken out already.');
    const shared = await ok(add(world.gm, t, { source: 'foes', amount: 8, what: 'Mire hound' }));
    await ok(as(world.gm, shareOutPartyXp, { campaignId: t.campaignId, lineIds: [shared.id], shares: [{ actorId: t.wren, gains: [8], parts: {} }] }));
    expect(said(await as(world.gm, removePartyXpLine, { campaignId: t.campaignId, lineId: shared.id }))).toBe('That party XP has been shared out or taken out already.');
  });
});

describe('3. the treasure mark (lu-3)', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (lu-3): a treasure is counted once; a second return counts nothing, even after the GM took the first line
  // out; an undone count frees it to be counted again.
  it('is counted once, stays counted when taken out, and is freed by an undo', async () => {
    const hook = { kind: 'inventory_line', ref: crypto.randomUUID() };
    const first = await ok(add(world.gm, t, { source: 'treasure', amount: 50, what: 'A silver hook', from: hook }));
    expect(first.from).toEqual(hook);
    expect(said(await add(world.gm, t, { source: 'treasure', amount: 50, what: 'A silver hook', from: hook }))).toBe('That treasure has been counted already.');
    await ok(as(world.gm, removePartyXpLine, { campaignId: t.campaignId, lineId: first.id }));
    expect(said(await add(world.gm, t, { source: 'treasure', amount: 50, what: 'A silver hook', from: hook }))).toBe('That treasure has been counted already.');
    // The database keeps the rule itself, whatever a device sends.
    expect((await world.admin.from('party_xp_lines').insert({ campaign_id: t.campaignId, source: 'treasure', amount: 50, what: 'A silver hook', from_kind: hook.kind, from_ref: hook.ref }).select()).error).toBeTruthy();
    await ok(undo(world.gm, t, await latestEvent(t, 'xp.removePartyLine')));
    await ok(undo(world.gm, t, await latestEvent(t, 'xp.addToParty')));
    expect((await add(world.gm, t, { source: 'treasure', amount: 50, what: 'A silver hook', from: hook })).ok).toBe(true);
  });
});

describe('4. the share-out', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (lu-10, lu-12): the lines the GM saw go out together; each character gets one record with its parts, and
  // its XP raised class by class; one Undo from the log puts the XP and the lines back and marks the records undone.
  it('shares the lines, writes the records, raises the XP, and is undone from the log', async () => {
    const foes = await ok(add(world.gm, t, { source: 'foes', amount: 40, what: 'Bog lurker' }));
    const gm = await ok(add(world.gm, t, { source: 'gm', amount: 15, what: 'Held the keep door' }));
    const later = await ok(add(world.gm, t, { source: 'foes', amount: 9, what: 'Reed snake' }));
    const parts = { sources: [{ source: 'foes', amount: 20 }, { source: 'gm', amount: 7 }], bonuses: [{ name: 'Prime score', amount: 2 }], capLost: 0 };
    const shares = await ok(as(world.gm, shareOutPartyXp, {
      campaignId: t.campaignId,
      lineIds: [foes.id, gm.id],
      shares: [{ actorId: t.wren, gains: [29], parts }, { actorId: t.odo, gains: [14, 13], parts: {} }],
    }));
    expect(shares.map((s) => [s.actorId, s.given])).toEqual(expect.arrayContaining([[t.wren, 29], [t.odo, 27]]));
    expect(shares.find((s) => s.actorId === t.wren)!.parts).toEqual(parts);
    expect(new Set(shares.map((s) => s.shareOut)).size).toBe(1);
    expect((await lineOf(foes.id)).shared_in).toBe(shares[0]!.shareOut);
    expect((await lineOf(gm.id)).shared_in).toBe(shares[0]!.shareOut);
    expect((await lineOf(later.id)).shared_in).toBeNull();
    expect(await xpOf(t.wren)).toEqual([129]);
    expect(await xpOf(t.odo)).toEqual([54, 73]);

    await ok(undo(world.gm, t, await latestEvent(t, 'xp.shareOut')));
    expect(await xpOf(t.wren)).toEqual([100]);
    expect(await xpOf(t.odo)).toEqual([40, 60]);
    expect((await lineOf(foes.id)).shared_in).toBeNull();
    expect(must(await world.admin.from('xp_shares').select('undone').eq('share_out', shares[0]!.shareOut)).every((r) => r.undone === true)).toBe(true);
  });

  // Purpose: a line shared, taken out or changed since the GM saw it refuses the whole share-out, and nothing moves.
  it('refuses a line already gone, and changes nothing', async () => {
    const one = await ok(add(world.gm, t, { source: 'foes', amount: 10, what: 'Mire hound' }));
    const two = await ok(add(world.gm, t, { source: 'foes', amount: 10, what: 'Mire hound' }));
    await ok(as(world.gm, removePartyXpLine, { campaignId: t.campaignId, lineId: two.id }));
    const before = await xpOf(t.wren);
    expect((await as(world.gm, shareOutPartyXp, { campaignId: t.campaignId, lineIds: [one.id, two.id], shares: [{ actorId: t.wren, gains: [20], parts: {} }] })).ok).toBe(false);
    expect(await xpOf(t.wren)).toEqual(before);
    expect((await lineOf(one.id)).shared_in).toBeNull();
  });

  // Purpose (lu-3, hard rule 4): once a line is shared, the log's Undo of the line itself is refused (its XP is with the
  // characters, and a treasure's mark must stand); only the share-out's own Undo brings it back.
  it("refuses to undo a shared line's own making", async () => {
    const hook = { kind: 'inventory_line', ref: crypto.randomUUID() };
    const line = await ok(add(world.gm, t, { source: 'treasure', amount: 30, what: 'A silver hook', from: hook }));
    const adding = await latestEvent(t, 'xp.addToParty');
    await ok(as(world.gm, shareOutPartyXp, { campaignId: t.campaignId, lineIds: [line.id], shares: [{ actorId: t.wren, gains: [30], parts: {} }] }));
    expect((await undo(world.gm, t, adding)).ok).toBe(false);
    expect(await lineOf(line.id)).toMatchObject({ undone: false });
    expect(said(await add(world.gm, t, { source: 'treasure', amount: 30, what: 'A silver hook', from: hook }))).toBe('That treasure has been counted already.');
    await ok(undo(world.gm, t, await latestEvent(t, 'xp.shareOut')));
  });

  // Purpose: what a line says, its source and what it came from are refused in plain words when they don't fit.
  it('refuses a line that does not fit, in plain words', async () => {
    expect(said(await add(world.gm, t, { source: 'foes', amount: 5, what: 'x'.repeat(201) }))).toBe('Say what the XP is for in 200 characters or fewer.');
    expect(said(await add(world.gm, t, { source: 'not a source!', amount: 5, what: 'Bog lurker' }))).toBe("That isn't a source of XP.");
    expect(said(await add(world.gm, t, { source: 'foes', amount: 5, what: 'Bog lurker', from: { kind: 'Fight!', ref: 'one' } }))).toBe('Say what the XP came from, or leave it out.');
  });

  // Purpose (hard rule 3): a player can't share out party XP.
  it('a player is refused', async () => {
    const line = await ok(add(world.gm, t, { source: 'foes', amount: 10, what: 'Mire hound' }));
    expect((await as(world.playerA, shareOutPartyXp, { campaignId: t.campaignId, lineIds: [line.id], shares: [{ actorId: t.wren, gains: [10], parts: {} }] })).ok).toBe(false);
    expect((await lineOf(line.id)).shared_in).toBeNull();
  });
});

describe('5. xp.give (lu-29)', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (lu-29): XP the GM gives a character is taken at once, a ruling with its reason on the line; Undo from the
  // log takes it back.
  it('gives XP to characters at once, with the reason, and is undone from the log', async () => {
    await ok(as(world.gm, giveXp, { campaignId: t.campaignId, to: 'characters' as const, gives: [{ actorId: t.wren, gains: [250] }, { actorId: t.odo, gains: [0, 30] }] }, 'A clever plan at the sluice gate'));
    expect(await xpOf(t.wren)).toEqual([350]);
    expect(await xpOf(t.odo)).toEqual([40, 90]);
    const line = must(await world.admin.from('events').select('fiat, reason').eq('campaign_id', t.campaignId).eq('type', 'xp.give').eq('target_id', t.wren).single());
    expect(line).toEqual({ fiat: true, reason: 'A clever plan at the sluice gate' });
    await ok(undo(world.gm, t, await latestEvent(t, 'xp.give')));
    expect(await xpOf(t.wren)).toEqual([100]);
    expect(await xpOf(t.odo)).toEqual([40, 60]);
  });

  // Purpose (lu-29): XP the GM puts into party XP waits there as a `gm` line; Undo from the log marks it undone.
  it('puts XP into party XP as a GM line, undone from the log', async () => {
    const given = await ok(as(world.gm, giveXp, { campaignId: t.campaignId, to: 'party' as const, amount: 30, what: 'Found the drowned shrine' }));
    expect(given.line).toMatchObject({ source: 'gm', amount: 30, what: 'Found the drowned shrine' });
    await ok(undo(world.gm, t, await latestEvent(t, 'xp.give')));
    expect(await lineOf(given.line!.id)).toMatchObject({ undone: true });
  });

  // Purpose: more XP lines than the character has classes, or XP that isn't a whole number, is refused.
  it('refuses a give that does not fit the character', async () => {
    expect((await as(world.gm, giveXp, { campaignId: t.campaignId, to: 'characters' as const, gives: [{ actorId: t.wren, gains: [5, 5] }] })).ok).toBe(false);
    expect((await as(world.gm, giveXp, { campaignId: t.campaignId, to: 'characters' as const, gives: [{ actorId: t.wren, gains: [-5] }] })).ok).toBe(false);
    expect(await xpOf(t.wren)).toEqual([100]);
    expect((await as(world.playerA, giveXp, { campaignId: t.campaignId, to: 'characters' as const, gives: [{ actorId: t.wren, gains: [5] }] })).ok).toBe(false);
  });
});

describe('6. the logged commands', () => {
  // Purpose: the group's five commands are logged, Simple, and the GM's alone.
  it('has the five rows', async () => {
    const rows = must(await world.playerA.db.from('logged_commands').select('name, level, gm_only').like('name', 'xp.%').order('name'));
    expect(rows).toEqual(['xp.addToParty', 'xp.editPartyLine', 'xp.give', 'xp.removePartyLine', 'xp.shareOut'].map((name) => ({ name, level: 'simple', gm_only: true })));
  });
});
