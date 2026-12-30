// The eel weir: a campaign with a pack of hooks in play, and what each person's device reads of a sent one. The place of
// the sent hooks' scenarios (sentHooks.scenario.ts; #1728, #1951). Names invented.
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { loadPlayerCalls, type CallSendRef } from '../../modules/library/callCards.ts';
import { sendHook } from '../../modules/library/callsToAdventure.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { loadSentHooks, type SendGiver } from '../../modules/library/sentHooks.ts';
import { logRead, readText, type ScenarioContext, type Who } from './scenario.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';

export const BODY = 'Three lanterns went dark along the weir.';
export const TALLOW: SendGiver = { name: 'Mother Tallow', role: 'harbour clerk' };

/** One hook of the pack: its giver as the entry holds it, the person entry it names, and whether the pack hides its giver. */
export interface HookData {
  giver?: unknown;
  giverNpcId?: unknown;
  gmOnly?: string[];
}

/**
 * People by the mark the pack puts on the whole person: any but a list or `false` keeps them for the GM. One table for the
 * three copies of the rule: the importer (adventureHooks.test.ts), and the database and the stand-in (sentHooks.scenario.ts).
 */
export const MARKS: ReadonlyArray<[person: string, mark: unknown, hides: boolean]> = [
  ['whole-one', true, true],
  ['quoted-one', 'true', true],
  ['numbered-one', 0, true],
  ['mapped-one', {}, true],
  ['null-one', null, true],
  ['open-one', false, false],
  ['listless-one', [], false],
  ['7', true, true],
];
export const MARROW: SendGiver = { name: 'Old Marrow', role: 'ferryman' };

/** A pack of these hooks, a rumour, and the people the hooks name. */
export function packOf(hooks: Record<string, HookData>): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'eel-weir', name: 'The Eel Weir', version: '1.0.0', kind: 'adventure' },
      adventureHooks: Object.keys(hooks).map((id) => ({ id, name: `The hook ${id}`, text: BODY, pays: '' })),
      tables: [{ id: 'quay-talk', name: 'What they say on the quay', uses: ['world.rumours'], die: 'd2', rows: [{ min: 1, max: 2, result: 'The ferry bell rings at night.', truth: 'true' }] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const entries = read.pack.entries.map((e) => (e.kind === 'adventureHook' ? { ...e, data: { ...e.data, suits: 'Suits a warden who owes a debt.', ...hooks[e.packEntryId] } } : e));
  const person = (packEntryId: string, name: string, data: Record<string, unknown>) => ({ kind: 'npc' as const, packEntryId, name, data });
  return {
    ...read.pack,
    entries: [
      ...entries,
      person('mother-tallow', 'Mother Tallow', { role: 'harbour clerk', wants: 'Owes the reed guild', secret: 'Bribes the night watch', gmOnly: ['secret'] }),
      person('masked-one', 'The masked one', { role: 'Lamplighter', gmOnly: ['role'] }),
      person('nameless-one', 'The nameless one', { name: 'Lamplighter', role: 'ferry hand', gmOnly: ['name'] }),
      person('veiled-one', 'Isolde the drowned queen', { playerView: { name: 'A veiled traveller' } }),
      person('veiled-masked-one', 'The masked queen', { playerView: { name: 'A sluice keeper' }, gmOnly: ['name'] }),
      person('veiled-odd-one', 'Isolde by number', { playerView: { name: 7 } }),
      ...MARKS.map(([id, gmOnly]) => person(id, 'Old Marrow', { name: 'Old Marrow', role: 'ferryman', gmOnly })),
    ],
  };
}

export interface Weir {
  campaign: CampaignHandle;
  packId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
}

/** A campaign with the pack in play, Wren (Player A's) and Ash (Player B's). */
export async function byTheWeir(ctx: ScenarioContext, hooks: Record<string, HookData>): Promise<Weir> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: packOf(hooks) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  return { campaign, packId, wren, ash };
}

/** The pack's own giver of a hook: name and role, the place with its map key, and keys the app doesn't know. */
export const tallow = (more: Record<string, unknown> = {}): HookData => ({
  giver: { ...TALLOW, place: '2 The Harbour Office', placeId: 'harbour-office', wants: 'Owes the reed guild', ...more },
  giverNpcId: 'mother-tallow',
});

export async function send(ctx: ScenarioContext, w: Weir, hookId: string, to: CharacterHandle | null = null): Promise<CallSendRef> {
  const made = await ctx.as('gm', sendHook, { campaignId: w.campaign.id, packId: w.packId, hookId, actorId: to?.id ?? null, body: BODY, pays: '' });
  return { id: made.id, campaignId: w.campaign.id, actorId: to?.id ?? null, playerUserId: to?.ownerId ?? null };
}

/** What a person's device reads beside the sends: each giver by its send, and the ended ones. */
export async function beside(ctx: ScenarioContext, who: Who, w: Weir) {
  const read = await ctx.read(who, (db) => loadSentHooks(db, w.campaign.id));
  if (!read) throw new Error(`${who} could not read the sent hooks (${ctx.side})`);
  return { givers: Object.fromEntries(read.givers), ended: [...read.ended].sort() };
}

/** Everything a person's device can get of these: the stores asked directly, the reads, the library and the whole log. */
export async function everything(ctx: ScenarioContext, who: Who, w: Weir): Promise<string> {
  const at = w.campaign.id;
  const raw = await ctx.read(who, async (db, user) => ({
    givers: (await db.from('hook_send_givers').select('*').eq('campaign_id', at)).data,
    ends: (await db.from('hook_send_ends').select('*').eq('campaign_id', at)).data,
    sends: (await db.from('hook_sends').select('*').eq('campaign_id', at)).data,
    library: await readEntries(db, { packIds: [w.packId], hidden: true }),
    beside: await loadSentHooks(db, at),
    calls: await loadPlayerCalls(db, at, user.id),
  }));
  return readText(raw) + (await logRead(ctx, who, at)).all;
}
