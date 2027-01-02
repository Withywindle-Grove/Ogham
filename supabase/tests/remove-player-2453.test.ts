// #2453: the GM removes a player from a campaign, with Undo. TEST project or a local database only; invented content.
// The rows a removal and its Undo leave, and the words of the log, are src/testing/scenarios/removePlayer.scenario.ts, run
// on this database too; every table and function read as the removed person is S4 of hidden-canary.test.ts. In plain words:
//   1. Only the GM removes, only a player of that campaign, never themselves, and not in a retired campaign.
//   2. The removed person writes nothing: no company, coin, message, note, character, draft, answer or picture; also with
//      an approved character still in their name, which is what the old rule asked. A player who stays keeps every right.
//   2b. The rules that asked only who owns or sent a thing: the GM's words on a thing sent back, a company's invitations.
//   3. Their characters stay where they were, as the GM's; a draft stays theirs and unread; their other campaigns stand.
//   4. An open page: the person's device hears their own tick, and nothing that happens in the campaign after it.
//   5. Two removals at the same moment, and one request sent twice, make one.
//   6. Undo gives back exactly what the person had: the rows as they were, a waiting switch and who was in play too. Only
//      the GM undoes, once.
//   7. A link closed at the removal opens again by Undo; one the GM closed before it stays closed, and so does each while
//      a later removal that closed the links stands.
//   8. The person's account deleted later takes the record with it.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { BUCKET, buildWorld, MESSAGE_BUCKET, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;

interface Table {
  id: string;
  /** Player A's: in play, a companion, one archived, one waiting for the GM's yes, a draft; and a GM's own. */
  wren: string;
  mule: string;
  moss: string;
  reed: string;
  fern: string;
  /** Player B's. */
  ash: string;
  company: string;
}

const add = async (table: string, row: Row) => (must(await world.admin.from(table).insert(row).select('*').single()) as Row).id as string;

/** A fresh campaign of the same GM, with both players, Player A's five characters and a company. */
async function campaign(): Promise<Table> {
  const id = await add('campaigns', { name: 'The Eel Weirs', created_by: world.gm.id });
  must(await world.admin.from('members').insert([
    { campaign_id: id, user_id: world.gm.id, base_role: 'gm' },
    { campaign_id: id, user_id: world.playerA.id, base_role: 'player' },
    { campaign_id: id, user_id: world.playerB.id, base_role: 'player' },
  ]).select('id'));
  const company = await add('companies', { campaign_id: id, name: 'The Sluice Gate Company' });
  const character = (name: string, owner: Person, more: Row = {}) =>
    add('actors', { campaign_id: id, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', hp_current: 5, hp_max: 5, ...more });
  const wren = await character('Wren', world.playerA, { company_id: company });
  const mule = await character('Thistledown', world.playerA, { kind: 'animal', company_id: company });
  const moss = await character('Moss', world.playerA, { status: 'archived' });
  const reed = await character('Reed', world.playerA, { approval: 'pending' });
  const fern = await character('Fern', world.playerA, { approval: 'draft' });
  const ash = await character('Ash', world.playerB, { company_id: company });
  must(await world.admin.from('members').update({ active_actor_id: wren }).eq('campaign_id', id).eq('user_id', world.playerA.id).select('id'));
  return { id, wren, mule, moss, reed, fern, ash, company };
}

const remove = (t: { id: string }, by: Person = world.gm, player: Person = world.playerA, close_links = true) =>
  by.db.rpc('remove_player', { campaign: t.id, player: player.id, close_links });
const removed = async (t: { id: string }, close = true) => must(await remove(t, world.gm, world.playerA, close)) as string;
const membership = async (t: { id: string }, who: Person = world.playerA) =>
  (must(await world.admin.from('members').select('*').eq('campaign_id', t.id).eq('user_id', who.id)) as Row[])[0] ?? null;
const actors = async (t: { id: string }) => must(await world.admin.from('actors').select('id, name, owner_type, owner_user_id, approval, status, company_id').eq('campaign_id', t.id).order('id')) as Row[];
const lineOf = async (record: string) =>
  (must(await world.admin.from('events').select('id').eq('target_table', 'removed_players').eq('target_id', record).is('before', null).single()) as Row).id as string;
const undo = async (record: string, by: Person = world.gm) => by.db.rpc('undo_request', { event_id: await lineOf(record) });
const events = async (t: { id: string }) => (must(await world.admin.from('events').select('id').eq('campaign_id', t.id).limit(1000)) as Row[]).length;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. who may remove whom', () => {
  // Purpose: a player can't throw another player, or themselves, out, and the GM can't lock themselves out.
  it('is the GM alone, a player of that campaign alone, and never themselves', async () => {
    const t = await campaign();
    for (const [by, player] of [
      [world.playerA, world.playerB], [world.playerA, world.playerA], [world.playerA, world.gm], [world.outsider, world.playerA],
      [world.gm, world.gm], [world.gm, world.outsider],
    ] as const) {
      expect((await remove(t, by, player)).error, 'refused').toMatchObject({ code: '42501' });
    }
    // The world's other campaign has the same GM, and Player A is not in it.
    expect((await remove({ id: world.otherCampaignId })).error).toMatchObject({ code: '42501' });
    expect(must(await world.admin.from('members').select('id').eq('campaign_id', t.id))).toHaveLength(3);
    expect(must(await world.admin.from('removed_players').select('id').eq('campaign_id', t.id))).toEqual([]);
  });

  // Purpose: nobody writes the record by hand, so no one is brought back, or hidden, past the command and its Undo.
  it("leaves the record to the command: not even the GM writes, changes or deletes it", async () => {
    const t = await campaign();
    const record = await removed(t);
    const db = world.gm.db.from('removed_players');
    expect((await db.update({ undone: true }).eq('id', record).select('id')).error).toMatchObject({ code: '42501' });
    expect((await db.delete().eq('id', record).select('id')).error).toMatchObject({ code: '42501' });
    expect((await db.insert({ campaign_id: t.id, user_id: world.playerB.id, name: 'Sam' })).error).toMatchObject({ code: '42501' });
    expect(await membership(t)).toBeNull();
  });

  // Purpose: a retired campaign is read only, so its player list stays as it is, and so does a removal made before.
  it('is refused in a retired campaign, and so is its Undo', async () => {
    const t = await campaign();
    const record = must(await remove(t, world.gm, world.playerB)) as string;
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', t.id).select('id'));
    expect((await remove(t)).error?.message).toMatch(/retired/i);
    expect((await undo(record)).error?.message).toMatch(/retired/i);
    expect(await membership(t)).toMatchObject({ active_actor_id: t.wren });
    expect(await membership(t, world.playerB)).toBeNull();
  });
});

describe('2. what the removed person can still do', () => {
  /** Two characters of theirs in no company, and the path of a portrait they uploaded. */
  type Ready = [string, string, string];
  const PICTURE = () => new Blob(['invented picture'], { type: 'image/png' });
  /** The writes of a player on their own character, each as the app sends it. */
  const writes = (t: Table, person: Person, own: string, draft: string, alone: Ready): [string, () => PromiseLike<{ data: unknown; error: unknown }>][] => [
    ['found a company', () => person.db.rpc('found_company', { actor: alone[0], company_name: 'The Late Lanterns' })],
    ['ask to join a company', () => person.db.rpc('ask_or_invite', { actor: alone[1], ask: true, company: t.company })],
    ['ask the GM', () => person.db.rpc('send_request', { campaign: t.id, actor: own, kind: 'describe', body: 'Wade across the eel pool.' })],
    ['spend coin', async () => taggedDb(person.db as unknown as Db, { type: 'purse.spend', level: 'simple' }).rpc('purse_spend', { campaign: t.id, actor: own, coins: { heron: 1 }, what_for: 'Eel pie' })],
    ['write their notes', () => person.db.rpc('write_player_notes', { campaign: t.id, body: 'Still here.' })],
    ['note', () => person.db.from('notes').insert({ campaign_id: t.id, text: 'Still here.' }).select('id')],
    ['change their hit points', () => person.db.from('actors').update({ hp_current: 4 }).eq('id', own).select('id')],
    ['change a draft', () => person.db.from('actors').update({ name: 'Renamed' }).eq('id', draft).select('id')],
    ['make a character', () => person.db.from('actors').insert({ campaign_id: t.id, kind: 'pc', name: 'Sneak', owner_type: 'user', owner_user_id: person.id }).select('id')],
    ['upload a picture', () => person.db.storage.from(BUCKET).upload(alone[2], PICTURE(), { upsert: true })],
    ['make a new picture', () => person.db.from('assets').insert({ campaign_id: t.id, kind: 'portrait', name: 'Sneak', visibility: 'all' }).select('id')],
    ['delete a draft', () => person.db.from('actors').delete().eq('id', draft).select('id')],
  ];
  /** Coin for the one in play, too. */
  const ready = async (t: Table, person: Person, own: string, approval = 'approved'): Promise<Ready> => {
    must(await world.admin.from('purses').update({ coins: { heron: 5 } }).eq('actor_id', own).select('id').single());
    const one = (name: string) => add('actors', { campaign_id: t.id, kind: 'pc', name, owner_type: 'user', owner_user_id: person.id, approval });
    const { storage_path: path } = must(await person.db.from('assets').insert({ campaign_id: t.id, kind: 'portrait', name: 'Wren', visibility: 'all' }).select('storage_path').single()) as { storage_path: string };
    must(await person.db.storage.from(BUCKET).upload(path, PICTURE()));
    return [await one('Nettle'), await one('Bulrush'), path];
  };
  const went = ({ data, error }: { data: unknown; error: unknown }) => !error && !(Array.isArray(data) && data.length === 0);
  const results = async (list: ReturnType<typeof writes>) => {
    const done: string[] = [];
    for (const [name, act] of list) if (went(await act())) done.push(name);
    return done;
  };

  // Purpose: every write that a player may do goes through before the removal, and none after it, on the same sign-in.
  // After it the GM approves characters that still waited in their name: the old rule asked only for such a one.
  it('is nothing: each write goes through before, and none after, also with a character in their name', async () => {
    const before = await campaign();
    const all = writes(before, world.playerA, before.wren, before.fern, await ready(before, world.playerA, before.wren));
    const could = await results(all);
    expect(all.map(([name]) => name).filter((name) => !could.includes(name))).toEqual([]);

    const t = await campaign();
    const teasel = await add('actors', { campaign_id: t.id, kind: 'pc', name: 'Teasel', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'pending' });
    const alone = await ready(t, world.playerA, t.reed, 'pending');
    await removed(t);
    must(await world.gm.db.from('actors').update({ approval: 'approved' }).in('id', [t.reed, teasel, alone[0], alone[1]]).select('id'));
    expect((await actors(t)).filter((a) => a.owner_user_id === world.playerA.id && a.approval === 'approved')).toHaveLength(4);
    const invitation = must(await world.gm.db.rpc('ask_or_invite', { actor: teasel, ask: false, company: await add('companies', { campaign_id: t.id, name: 'The Reed Cutters' }) })) as string;
    const count = await events(t);
    expect(await results([...writes(t, world.playerA, t.reed, t.fern, alone), ['answer an invitation', () => world.playerA.db.rpc('answer_invitation', { invitation, accept: true })]])).toEqual([]);
    expect(await events(t)).toBe(count);
    expect((await actors(t)).find((a) => a.id === t.fern)).toMatchObject({ name: 'Fern', approval: 'draft' });
  });

  // Purpose: the new question, "are they a member?", takes nothing from a player who was never removed, nor from the GM.
  it('is unchanged for the player who stays, and for the GM', async () => {
    const t = await campaign();
    const sedge = await add('actors', { campaign_id: t.id, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'draft' });
    must(await world.admin.from('character_alignments').upsert([{ actor_id: t.ash, campaign_id: t.id, owner_user_id: world.playerB.id, alignment: 'neutral' }], { onConflict: 'actor_id' }).select('actor_id'));
    await removed(t);
    const all = writes(t, world.playerB, t.ash, sedge, await ready(t, world.playerB, t.ash));
    const could = await results(all);
    expect(all.map(([name]) => name).filter((name) => !could.includes(name))).toEqual([]);
    expect(must(await world.playerB.db.from('character_alignments').select('actor_id').eq('actor_id', t.ash))).toHaveLength(1);
    const heron = await add('actors', { campaign_id: t.id, kind: 'pc', name: 'Heron', owner_type: 'gm', approval: 'approved' });
    expect((await world.gm.db.rpc('ask_or_invite', { actor: heron,ask: false, company: await add('companies', { campaign_id: t.id, name: 'The Reed Cutters' }) })).error).toBeNull();
  });

  // Purpose: files have rules of their own, so the person opens no picture and no file of a message, their own neither.
  // Each file is read at a fresh address, past the storage's stored copy, so the answer is the database's rule on every
  // kind of database (#2535); how long a stored copy still answers at the old address is #2196's, not covered here.
  it('opens no file of the campaign, and gets no new link to one', async () => {
    const t = await campaign();
    const [, , portrait] = await ready(t, world.playerA, t.wren);
    const message = await add('messages', { campaign_id: t.id, actor_id: t.wren, player_user_id: world.playerA.id, sender_user_id: world.gm.id, from_gm: true, body: 'The eels are watching you.', attachment_name: 'eels.png', attachment_type: 'image/png', attachment_size: 16 });
    const sent = `${t.id}/${message}`;
    must(await world.gm.db.storage.from(MESSAGE_BUCKET).upload(sent, PICTURE()));
    const opened = async () => {
      const out: string[] = [];
      for (const [bucket, path] of [[BUCKET, portrait], [MESSAGE_BUCKET, sent]] as const) {
        const files = world.playerA.db.storage.from(bucket);
        if (!(await files.download(path, { cacheNonce: crypto.randomUUID() })).error) out.push(`${bucket} opened`);
        if (!(await files.createSignedUrl(path, 60)).error) out.push(`${bucket} linked`);
        if (((await files.list(t.id)).data ?? []).length > 0) out.push(`${bucket} listed`);
      }
      return out;
    };
    expect(await opened()).toHaveLength(6);
    await removed(t);
    expect(await opened()).toEqual([]);
    expect(must(await world.playerA.db.from('messages').select('id').eq('campaign_id', t.id))).toEqual([]);
  });

  // Purpose: the alignment of a draft was read by its owner alone, so it was the one rule that never asked for membership.
  it("reads no alignment, not even their own draft's", async () => {
    const t = await campaign();
    must(await world.admin.from('character_alignments').upsert([t.wren, t.fern].map((actor_id) => ({ actor_id, campaign_id: t.id, owner_user_id: world.playerA.id, alignment: 'neutral' })), { onConflict: 'actor_id' }).select('actor_id'));
    const reads = async () => (must(await world.playerA.db.from('character_alignments').select('actor_id').eq('campaign_id', t.id)) as Row[]).length;
    expect(await reads()).toBe(2);
    await removed(t);
    expect(await reads()).toBe(0);
  });
});

describe('2b. rules that asked who owns or sent a thing', () => {
  // Purpose: the GM's words on a thing sent back are the player's to read while they play here, and not after.
  it("shows them the GM's words on a thing sent back before the removal, and not after; Undo shows them again", async () => {
    const t = await campaign();
    const line = await add('inventory_lines', { campaign_id: t.id, actor_id: t.wren, name: 'Bone whistle', category: 'gear', stack: 1, qty: 1, how_got: 'found' });
    expect((await taggedDb(world.gm.db as unknown as Db, { type: 'inventory.decline', level: 'simple' }).rpc('decline_item', { line, word: 'Too loud for the marsh.' })).error).toBeNull();
    const words = async (who: Person) => (must(await who.db.rpc('sent_back_words', { campaign: t.id })) as { word: string }[]).map((w) => w.word);
    expect(await words(world.playerA)).toEqual(['Too loud for the marsh.']);
    const record = await removed(t);
    expect(await words(world.playerA)).toEqual([]);
    expect(await words(world.gm)).toEqual(['Too loud for the marsh.']);
    expect((await undo(record)).error).toBeNull();
    expect(await words(world.playerA)).toEqual(['Too loud for the marsh.']);
  });

  // Purpose: a company's member invites, answers one who asks and takes an invitation back; one who is out does none of
  // it, also when a character in the company is in their name, and learns from the refusal nothing of what is there. The
  // same calls go through for the player who stays.
  it('lets only a member of the campaign invite, answer or take back for a company, and tells one who is out nothing', async () => {
    const t = await campaign();
    const loner = (name: string) => add('actors', { campaign_id: t.id, kind: 'pc', name, owner_type: 'gm', approval: 'approved' });
    const [heron, crake, teal, rail] = [await loner('Heron'), await loner('Crake'), await loner('Teal'), await loner('Rail')];
    const invite = (who: Person, actor: string) => who.db.rpc('ask_or_invite', { company: t.company, actor, ask: false });
    const asking = (actor: string) => add('company_invitations', { campaign_id: t.id, company_id: t.company, actor_id: actor, kind: 'ask' });
    const answer = (who: Person, invitation: string) => who.db.rpc('answer_invitation', { invitation, accept: false });
    const cancel = (who: Person, invitation: string) => who.db.rpc('cancel_invitation', { invitation });
    const [asked, askedToo] = [await asking(teal), await asking(rail)];
    // As a member, each goes through.
    const gone = must(await invite(world.playerA, heron)) as string;
    expect((await cancel(world.playerA, gone)).error).toBeNull();
    expect((await answer(world.playerA, asked)).error).toBeNull();
    const sent = must(await invite(world.playerA, heron)) as string;

    await removed(t);
    // The GM lets the waiting character in and puts it in the company: it is in the person's name still.
    must(await world.admin.from('actors').update({ approval: 'approved', company_id: t.company }).eq('id', t.reed).select('id'));
    expect((await actors(t)).find((a) => a.id === t.reed)).toMatchObject({ owner_user_id: world.playerA.id, company_id: t.company });
    // Refused, each by one answer for a thing that is there (open or closed), and for one that is not.
    const nothing = crypto.randomUUID();
    const said = async (call: PromiseLike<{ error: { code?: string; message: string } | null }>) => {
      const { error } = await call;
      return error && [error.code, error.message];
    };
    const over = ['P0001', "That isn't waiting any more."];
    for (const invitation of [sent, askedToo, gone, asked, nothing]) {
      expect(await said(cancel(world.playerA, invitation))).toEqual(over);
      expect(await said(answer(world.playerA, invitation))).toEqual(over);
    }
    const notHere = ['P0001', "That company or character isn't here."];
    const ask = (company: string, actor: string, asks: boolean) => world.playerA.db.rpc('ask_or_invite', { company, actor, ask: asks });
    // In no company, in one already, their own, and none.
    for (const actor of [crake, t.ash, t.reed, nothing]) {
      for (const company of [t.company, nothing]) for (const asks of [true, false]) expect(await said(ask(company, actor, asks))).toEqual(notHere);
    }
    const found = (actor: string) => said(world.playerA.db.rpc('found_company', { actor, company_name: 'The Late Lanterns' }));
    const noCompany = await found(nothing);
    expect(noCompany).not.toBeNull();
    for (const actor of [crake, t.ash, t.reed]) expect(await found(actor)).toEqual(noCompany);
    // With companies switched off the answers are the same: the person does not learn the switch.
    must(await world.admin.from('campaigns').update({ settings: { companies: false } }).eq('id', t.id).select('id'));
    expect([await said(cancel(world.playerA, sent)), await said(answer(world.playerA, sent)), await said(ask(t.company, crake, true)), await found(t.reed)]).toEqual([over, over, notHere, noCompany]);
    must(await world.admin.from('campaigns').update({ settings: {} }).eq('id', t.id).select('id'));
    const open = must(await world.admin.from('company_invitations').select('id').eq('campaign_id', t.id).eq('status', 'open')) as Row[];
    expect(open.map((i) => i.id).sort()).toEqual([sent, askedToo].sort());

    const theirs = must(await invite(world.playerB, crake)) as string;
    expect((await cancel(world.playerB, theirs)).error).toBeNull();
    expect((await answer(world.playerB, askedToo)).error).toBeNull();
    expect((await cancel(world.gm, sent)).error).toBeNull();
  });
});

describe('3. what stays', () => {
  // Purpose: the party keeps the characters in their company, and the GM never sees the person's draft.
  it("is every character in its company, as the GM's; a draft and a waiting one stay the person's; other campaigns stand", async () => {
    const [t, elsewhere] = [await campaign(), await campaign()];
    const was = await actors(t);
    const other = [await membership(elsewhere), await actors(elsewhere)];
    await removed(t);
    const theirs = new Set([t.wren, t.mule, t.moss]);
    expect(await actors(t)).toEqual(was.map((a) => (theirs.has(a.id as string) ? { ...a, owner_type: 'gm', owner_user_id: null } : a)));
    expect((must(await world.gm.db.from('actors').select('id').eq('id', t.fern)) as Row[]).length).toBe(0);
    expect([await membership(elsewhere), await actors(elsewhere)]).toEqual(other);
    expect(must(await world.playerA.db.from('actors').select('id').eq('campaign_id', elsewhere.id).eq('id', elsewhere.wren))).toHaveLength(1);
    expect(must(await world.playerA.db.from('actors').select('id').eq('campaign_id', t.id))).toEqual([]);
  });

  // Purpose: one who joins again by a new link finds their draft, and nothing that is the GM's now.
  it('comes back to one who joins again: their draft, and no character that went to the GM', async () => {
    const t = await campaign();
    await removed(t);
    const { code } = must(await world.gm.db.from('invites').insert({ campaign_id: t.id }).select('code').single()) as { code: string };
    expect(must(await world.playerA.db.rpc('redeem_invite', { invite_code: code }))).toBe(t.id);
    expect(await membership(t)).toMatchObject({ base_role: 'player', active_actor_id: null });
    expect((must(await world.playerA.db.from('actors').select('id').eq('campaign_id', t.id).eq('owner_user_id', world.playerA.id)) as Row[]).map((a) => a.id).sort()).toEqual([t.reed, t.fern].sort());
    // A second removal is one of its own, and the first can't be undone under it.
    const first = (must(await world.admin.from('removed_players').select('id').eq('campaign_id', t.id).single()) as Row).id as string;
    expect((await undo(first)).error?.message).toMatch(/has joined again since/);
    expect((await remove(t)).error).toBeNull();
    expect((await undo(first)).error?.message).toMatch(/has joined again since/);
    expect(await membership(t)).toBeNull();
  });
});

describe('4. a page that is still open', () => {
  // Purpose: the open page reads again at once (its own tick), is refused, and hears no change made at the table after.
  it('hears its own tick, and nothing that happens in the campaign after the removal', async () => {
    const t = await campaign();
    const heard: { user: unknown; table: string }[] = [];
    const channel = world.playerA.db.channel(`removed-${crypto.randomUUID()}`);
    for (const table of ['campaign_ticks', 'events']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `campaign_id=eq.${t.id}` }, (payload) => heard.push({ user: (payload.new as Row).user_id ?? null, table }));
    }
    await new Promise<void>((resolve, reject) => {
      channel.subscribe((status, error) => (status === 'SUBSCRIBED' ? resolve() : status !== 'CLOSED' ? reject(error ?? new Error(status)) : undefined));
    });
    const change = () => add('companies', { campaign_id: t.id, name: `The Reed Lantern ${crypto.randomUUID().slice(0, 4)}` });
    try {
      // A channel says it is in a moment before its changes are sent: small changes until one is heard on both.
      await vi.waitFor(async () => {
        await change();
        expect(heard.some((h) => h.table === 'events')).toBe(true);
        expect(heard.some((h) => h.table === 'campaign_ticks' && h.user === null)).toBe(true);
      }, { timeout: 40_000, interval: 300 });
      // Ticks of the campaign's making may still come in; then their own stands still.
      await new Promise((done) => setTimeout(done, 1500));
      const own = () => heard.filter((h) => h.user === world.playerA.id && h.table === 'campaign_ticks').length;
      const had = own();
      await removed(t);
      await vi.waitFor(() => expect(own()).toBeGreaterThan(had), { timeout: 40_000, interval: 300 });
      // What was sent before the removal may still be on its way.
      await new Promise((done) => setTimeout(done, 1500));
      const from = heard.length;
      for (let i = 0; i < 5; i += 1) await change();
      await new Promise((done) => setTimeout(done, 3000));
      expect(heard.slice(from)).toEqual([]);
      expect(must(await world.playerA.db.from('campaigns').select('id').eq('id', t.id))).toEqual([]);
    } finally {
      await world.playerA.db.removeChannel(channel);
    }
  }, 120_000);
});

describe('5. twice', () => {
  // Purpose: two taps, or two of the GM's devices, make one removal, so one Undo takes it all back.
  it('at the same moment, or as one request sent again, makes one removal', async () => {
    const t = await campaign();
    const both = await Promise.all([remove(t), remove(t)]);
    expect(both.filter((r) => !r.error)).toHaveLength(1);
    expect(both.find((r) => r.error)?.error?.message).toBe('That player was already removed.');
    expect(must(await world.admin.from('removed_players').select('id').eq('campaign_id', t.id))).toHaveLength(1);

    const again = await campaign();
    const request = crypto.randomUUID();
    const send = async () => taggedDb(world.gm.db as unknown as Db, { type: 'member.remove', level: 'simple', requestId: request }).rpc('remove_player', { campaign: again.id, player: world.playerA.id });
    const [first, second] = [await send(), await send()];
    expect([first.error, second.error]).toEqual([null, null]);
    expect(second.data).toBe(first.data);
  });

  // Purpose: a character approved in the same moment goes to the GM, or stays in the name of one who is out and can do nothing with it.
  it('beside an approval of their waiting character leaves the person nothing to read or do with it', async () => {
    const t = await campaign();
    await Promise.all([remove(t), world.gm.db.from('actors').update({ approval: 'approved' }).eq('id', t.reed)]);
    const reed = (await actors(t)).find((a) => a.id === t.reed)!;
    expect(await membership(t)).toBeNull();
    if (reed.approval === 'approved' && reed.owner_type === 'user') {
      // Approved after they were out: still nothing for them to read or do.
      expect(must(await world.playerA.db.from('actors').select('id').eq('id', t.reed))).toEqual([]);
      expect((await world.playerA.db.rpc('found_company', { actor: t.reed, company_name: 'The Late Lanterns' })).error).not.toBeNull();
    }
  });
});

describe('6. Undo', () => {
  // Purpose: an Undo gives back what the person had, to the row, and no right or character that they did not have.
  it('gives back exactly what they had, and only the GM may, once', async () => {
    const t = await campaign();
    must(await world.admin.from('character_alignments').upsert([{ actor_id: t.wren, campaign_id: t.id, owner_user_id: world.playerA.id, alignment: 'neutral' }], { onConflict: 'actor_id' }).select('actor_id'));
    const alignment = async () => must(await world.admin.from('character_alignments').select('actor_id, owner_user_id, alignment').eq('campaign_id', t.id).order('actor_id'));
    const joined = ({ id, user_id, base_role, joined_at, active_actor_id }: Row) => ({ id, user_id, base_role, joined_at, active_actor_id });
    const had = [joined((await membership(t))!), await actors(t), await alignment()];
    const record = await removed(t);
    expect(await alignment()).not.toEqual(had[2]);
    for (const other of [world.playerA, world.playerB]) expect((await undo(record, other)).error).not.toBeNull();
    expect(await membership(t)).toBeNull();
    expect((await undo(record)).error).toBeNull();
    expect([joined((await membership(t))!), await actors(t), await alignment()]).toEqual(had);
    expect(must(await world.admin.from('members').select('id').eq('campaign_id', t.id))).toHaveLength(3);
    expect((await undo(record)).error?.message).toBe('That was already undone.');
    // They read and write again, as a player: not the GM's own.
    expect(must(await world.playerA.db.from('actors').update({ hp_current: 4 }).eq('id', t.wren).select('id'))).toHaveLength(1);
    expect((await remove(t, world.playerA, world.playerB)).error).toMatchObject({ code: '42501' });
    // And the GM can remove them again.
    expect((await remove(t)).error).toBeNull();
  });

  // Purpose: a character the person had asked to switch to waits for the GM's answer again.
  it('opens their waiting request to switch characters again', async () => {
    const t = await campaign();
    const nettle = await add('actors', { campaign_id: t.id, kind: 'pc', name: 'Nettle', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', hp_current: 5, hp_max: 5 });
    const expedition = await add('expeditions', { campaign_id: t.id, mode: 'adventure' });
    expect(expedition).toBeTruthy();
    const asked = await world.playerA.db.rpc('switch_character', { campaign: t.id, actor: nettle });
    expect(asked.error).toBeNull();
    const status = async () => (must(await world.admin.from('character_switches').select('status').eq('campaign_id', t.id)) as Row[]).map((s) => s.status);
    expect(await status()).toEqual(['waiting']);
    const record = await removed(t);
    expect(await status()).not.toEqual(['waiting']);
    expect((await undo(record)).error).toBeNull();
    expect(await status()).toEqual(['waiting']);
    expect(await membership(t)).toMatchObject({ active_actor_id: t.wren });
  });

  // Purpose: an Undo that can't give everything back gives nothing back: never a member with half of their characters.
  it('is refused whole when one of the characters has changed hands since', async () => {
    const t = await campaign();
    const record = await removed(t);
    must(await world.gm.db.from('actors').update({ owner_type: 'user', owner_user_id: world.playerB.id }).eq('id', t.mule).select('id'));
    expect((await undo(record)).error?.message).toBe("That's changed since. Undo the later change first.");
    expect(await membership(t)).toBeNull();
    expect((await actors(t)).find((a) => a.id === t.wren)).toMatchObject({ owner_type: 'gm' });
  });

  // Purpose: nobody plays an archived character, so the person comes back with nobody in play, not with that one.
  it('brings the person back with nobody in play when the one they played is archived since', async () => {
    const t = await campaign();
    const record = await removed(t);
    must(await world.gm.db.from('actors').update({ status: 'archived' }).eq('id', t.wren).select('id'));
    expect((await undo(record)).error).toBeNull();
    expect(await membership(t)).toMatchObject({ base_role: 'player', active_actor_id: null });
    expect((await actors(t)).find((a) => a.id === t.wren)).toMatchObject({ owner_user_id: world.playerA.id, status: 'archived' });
  });

  // Purpose: the person joins by an open link while the GM taps Undo: they are in once, and a refusal is in plain words.
  it('at the moment the person joins again leaves one membership, and says so in words', async () => {
    const t = await campaign();
    const { code } = must(await world.gm.db.from('invites').insert({ campaign_id: t.id }).select('code').single()) as { code: string };
    const record = await removed(t, false);
    const [undone] = await Promise.all([undo(record), world.playerA.db.rpc('redeem_invite', { invite_code: code })]);
    if (undone.error) expect(undone.error.message).toMatch(/has joined again since/);
    expect(must(await world.admin.from('members').select('id').eq('campaign_id', t.id).eq('user_id', world.playerA.id))).toHaveLength(1);
  });
});

describe('7. the invite links', () => {
  const link = async (t: Table) => must(await world.gm.db.from('invites').insert({ campaign_id: t.id }).select('id, code').single()) as { id: string; code: string };
  const statuses = async (...links: { id: string }[]) => {
    const rows = must(await world.admin.from('invites').select('id, status').in('id', links.map((l) => l.id))) as { id: string; status: string }[];
    return links.map((l) => rows.find((r) => r.id === l.id)!.status);
  };

  // Purpose: with several links open the person can use none of them, and Undo opens only those this removal closed.
  it('close all at once, and Undo opens only those', async () => {
    const t = await campaign();
    const [one, two, shut] = [await link(t), await link(t), await link(t)];
    must(await world.gm.db.from('invites').update({ status: 'revoked' }).eq('id', shut.id).select('id'));
    const record = await removed(t);
    expect(await statuses(one, two, shut)).toEqual(['revoked', 'revoked', 'revoked']);
    for (const { code } of [one, two, shut]) expect((await world.playerA.db.rpc('redeem_invite', { invite_code: code })).data).toBeNull();
    expect((await undo(record)).error).toBeNull();
    expect(await statuses(one, two, shut)).toEqual(['pending', 'pending', 'revoked']);
  });

  // Purpose: the second person removed may hold the same link, so the Undo of the first removal must not let them in by it.
  it('stay closed at an Undo while a later removal that closed the links stands', async () => {
    const t = await campaign();
    const one = await link(t);
    const [first, second] = [await removed(t), must(await remove(t, world.gm, world.playerB)) as string];
    expect((await undo(first)).error).toBeNull();
    expect(await membership(t)).toMatchObject({ active_actor_id: t.wren });
    expect(await statuses(one)).toEqual(['revoked']);
    expect((await world.playerB.db.rpc('redeem_invite', { invite_code: one.code })).data).toBeNull();
    expect((await undo(second)).error).toBeNull();
    expect(await membership(t, world.playerB)).toMatchObject({ base_role: 'player' });

    // A later removal that left the links open, or that is undone, holds none of them closed.
    const other = await campaign();
    const two = await link(other);
    const [a, b] = [await removed(other), must(await remove(other, world.gm, world.playerB, false)) as string];
    expect(b).toBeTruthy();
    expect((await undo(a)).error).toBeNull();
    expect(await statuses(two)).toEqual(['pending']);
    const third = await campaign();
    const three = await link(third);
    const [c, d] = [await removed(third), must(await remove(third, world.gm, world.playerB)) as string];
    expect((await undo(d)).error).toBeNull();
    expect((await undo(c)).error).toBeNull();
    expect(await statuses(three)).toEqual(['pending']);
  });

  // Purpose: a device that sends no choice (null) closes the links, as the default does.
  it('close when no choice is sent', async () => {
    const t = await campaign();
    const one = await link(t);
    must(await world.gm.db.rpc('remove_player', { campaign: t.id, player: world.playerA.id, close_links: null as unknown as boolean }));
    expect(await statuses(one)).toEqual(['revoked']);
  });

  // Purpose: a person who joins by the link in the moment they are removed is in by that join, or out: never in halves.
  it('used at the moment of the removal leave the person out, or in as one who joined anew', async () => {
    const t = await campaign();
    const { code } = await link(t);
    await Promise.all([remove(t), world.playerA.db.rpc('redeem_invite', { invite_code: code })]);
    const now = await membership(t);
    if (now) expect(now).toMatchObject({ base_role: 'player', active_actor_id: null });
    expect((await actors(t)).find((a) => a.id === t.wren)).toMatchObject({ owner_type: 'gm', owner_user_id: null });
    expect(must(await world.admin.from('removed_players').select('id').eq('campaign_id', t.id))).toHaveLength(1);
  });
});

describe('8. an account that is deleted', () => {
  // Purpose: a person's own deletion of their account is not held up by the record, and the record does not outlive it.
  it("takes the removed player's record along; the characters stay the GM's", async () => {
    const t = await campaign();
    must(await world.admin.from('members').insert({ campaign_id: t.id, user_id: world.latecomer.id, base_role: 'player' }).select('id'));
    const bram = await add('actors', { campaign_id: t.id, kind: 'pc', name: 'Bram', owner_type: 'user', owner_user_id: world.latecomer.id, approval: 'approved' });
    const record = must(await remove(t, world.gm, world.latecomer)) as string;
    expect((await world.admin.auth.admin.deleteUser(world.latecomer.id)).error).toBeNull();
    expect(must(await world.admin.from('removed_players').select('id').eq('id', record))).toEqual([]);
    expect((await actors(t)).find((a) => a.id === bram)).toMatchObject({ owner_type: 'gm', owner_user_id: null });
  });
});
