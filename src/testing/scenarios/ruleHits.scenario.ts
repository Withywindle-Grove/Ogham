// "Who slipped?" (M14 of the Scene build, #1911; docs/specs/scene-build.md, SB4; hard rule 5). The first scenario is the
// leak: which rule caught somebody is the GM's alone, for a rule the book keeps, one the GM closed and an open one alike;
// what players read is what happened to people. Then: an animal, a character and a hireling; all of it or none; one Undo by
// every door; a repeat and two devices; a secret condition, one that stacks and one with a hidden time. One that lasts
// until a rest is ruleRest.scenario.ts's; the damage, case by case, is ruleHarm.scenario.ts's. The pack is imported by the
// GM through the app. Invented names.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLogNames, type LogEntry } from '../../core/events.ts';
import { addNote } from '../../core/notes.ts';
import { latestChange } from '../../core/undo.ts';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { setHp } from '../../modules/characters/hp.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { setRuleEye } from '../../modules/expedition/placeRules.ts';
import { hitByRule, type HitByRule, type RuleHit } from '../../modules/expedition/ruleHits.ts';
import { addStatus, readCondition } from '../../modules/expedition/statusPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021557_m14_1911_rule_hits.sql (three of its functions replaced in 20261226021610_m14_1954_until_rest.sql)';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m14-1911-rule-hits.test.ts' });
const registry = createAppRegistry();
const REFUSED = "You don't have permission to do that.";
const CHANGED = "That's changed since. Undo the later change first.";

// The cellar sits in the shrine. Its first rule is the book's own secret, its second one the GM closes; the shrine's is
// open. The vault keeps all its rules for the GM. The mill is another place, not in the chain.
const KEPT = { id: 'slick-ledge-7q', name: 'The slick ledge 7q', text: 'Save or slip.', gmOnly: true };
const CLOSED = { id: 'loose-boards-7w', name: 'Loose boards 7w', text: 'Save or fall.' };
const OPEN = { id: 'bell-rope-7z', name: 'The bell rope 7z', text: 'Save or be struck.' };
const VAULTED = { id: 'cold-breath-7v', name: 'Cold breath 7v', text: 'Save or shiver.' };
const ELSEWHERE = { id: 'mill-wheel-7m', name: 'The mill wheel 7m', text: 'Save or be caught.' };
const SHRINE = { id: 'shrine-7p', name: 'The Drowned Shrine 7p', type: 'area', mode: 'dungeon', rules: [OPEN] };
const CELLAR = { id: 'cellar-7p', name: 'The Bell Cellar 7p', type: 'location', parentId: SHRINE.id, rules: [KEPT, CLOSED] };
const VAULT = { id: 'vault-7p', name: 'The Reed Vault 7p', type: 'location', parentId: SHRINE.id, rules: [VAULTED], gmOnly: ['rules'] };
const MILL = { id: 'mill-7p', name: 'The Old Mill 7p', type: 'location', rules: [ELSEWHERE] };

const SOAKED = { id: 'soaked', name: 'Soaked', notes: 'Wet through', icon: '☂' };
const SINGED = { id: 'singed', name: 'Singed', notes: 'Smarts.', stacks: true };
const CHILLED = { id: 'chilled', name: 'Chilled', levels: [{ id: 'cool', name: 'Cool' }, { id: 'frozen', name: 'Frozen' }] };
const FEVER = { id: 'heron-fever', name: 'Heron fever', appearsAs: 'Flushed', notes: 'Cannot sleep while the herons call', levels: [{ id: 'shivers', name: 'Shivers' }, { id: 'raving', name: 'Raving' }], gmOnly: ['name', 'notes', 'levels'] };
/** Their length alone is the GM's, by each mark a pack has for it: for ruleRest.scenario.ts. */
const HUSH = { id: 'marsh-hush', name: 'Marsh hush', notes: 'Hears nothing.', duration: { value: 1, unit: 'rest' }, gmOnly: ['duration'] };
const ACHE = { id: 'reed-ache', name: 'Reed ache', notes: 'Walks slowly.', duration: { value: 1, unit: 'rest' }, durationHidden: true };
const FEVER_SECRETS = ['Heron fever', 'heron-fever', 'herons call', 'Shivers', 'Raving'];

const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: c.ownerId ? 'user' : 'gm', ownerUserId: c.ownerId, approval: 'approved', archived: false });
const targetOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });

interface Table {
  campaign: CampaignHandle;
  packId: string;
  cellar: PlaceHandle;
  vault: PlaceHandle;
  /** Player A's. */
  wren: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
  /** The GM's: a hireling, and an animal. */
  moss: CharacterHandle;
  heron: CharacterHandle;
}

/** The party at the cellar, the second rule closed by the GM. */
async function atTheCellar(ctx: ScenarioContext): Promise<Table> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const moss = await ctx.build.character(campaign, { owner: 'gm', name: 'Moss, who carries the lamp', kind: 'hireling' });
  const heron = await ctx.build.character(campaign, { owner: 'gm', name: 'Grey, the tame heron', kind: 'animal' });
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'bell-cellar', name: 'Bell cellar', version: '1.0.0', kind: 'adventure' }, locations: [SHRINE, CELLAR, VAULT, MILL], conditions: [SOAKED, SINGED, CHILLED, FEVER, HUSH, ACHE] }));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const place = (at: { id: string; name: string }) => ctx.build.place(campaign, { name: at.name, pack_id: packId, pack_entry_id: at.id });
  const cellar = await place(CELLAR);
  const vault = await place(VAULT);
  await ctx.as('gm', setRuleEye, { campaignId: campaign.id, packId, entryId: CELLAR.id, ruleId: CLOSED.id, open: false });
  return { campaign, packId, cellar, vault, wren, ash, moss, heron };
}

/** The input of a hit at the cellar: by the closed rule unless said. */
const hitOf = (t: Table, people: [CharacterHandle, number][], more: Partial<HitByRule> = {}): HitByRule => ({
  campaignId: t.campaign.id, group: 1, placeId: t.cellar.id, entryId: CELLAR.id, ruleId: CLOSED.id, people: people.map(([c, damage]) => ({ characterId: c.id, damage })), ...more,
});
const KEPT_AT = { entryId: CELLAR.id, ruleId: KEPT.id };
const CLOSED_AT = { entryId: CELLAR.id, ruleId: CLOSED.id };
const OPEN_AT = { entryId: SHRINE.id, ruleId: OPEN.id };
const hit = (ctx: ScenarioContext, input: HitByRule) => ctx.as('gm', hitByRule, input);

/** Everything a hit may change, as it is kept. */
async function kept(ctx: ScenarioContext, t: Table) {
  const campaign = { campaign_id: t.campaign.id };
  const by = (a: Row, b: Row) => String(a.id).localeCompare(String(b.id));
  const actors = (await ctx.stored('actors', campaign)).map(({ id, hp_current, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at }) => ({ id, hp_current, bonus_hp: bonus_hp ?? null, bonus_hp_source: bonus_hp_source ?? null, bonus_hp_until_rest: bonus_hp_until_rest ?? false, bonus_hp_ends_at: bonus_hp_ends_at ?? null }));
  const statuses = (await ctx.stored('character_statuses', campaign)).filter((s) => !s.undone).map(({ id, name, stacks, level, ended_at }) => ({ id, name, stacks, level, ended_at }));
  const records = (await ctx.stored('rule_hits', campaign)).filter((h) => !h.undone).map(({ id, rule_id }) => ({ id, rule_id }));
  return { actors: actors.sort(by), statuses: statuses.sort(by), records: records.sort(by) };
}
const hpOf = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('actors', { id: c.id }))[0]!.hp_current;
const statusesOf = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('character_statuses', { actor_id: c.id })).filter((s) => !s.undone && s.ended_at === null);

/** The log's newest line, as this person's device reads it: the entry and its words. */
async function newest(ctx: ScenarioContext, who: Who, t: Table): Promise<{ entry: LogEntry; says: string }> {
  const { events } = await logRead(ctx, who, t.campaign.id);
  const entry = groupEntries(events)[0]!;
  const says = await ctx.read(who, async (db, user) => {
    const names = await loadLogNames(db, t.campaign.id, user.id);
    const eventTypes = new Map(events.map((e) => [e.id, e.type]));
    return describeEntry(entry, { ...names, eventTypes, people: new Map([[ctx.who('gm').userId, 'Priya']]) }, registry);
  });
  return { entry, says };
}
const undoEvent = (ctx: ScenarioContext, t: Table, eventId: string, who: Who = 'gm') => ctx.undo(who, { campaignId: t.campaign.id, eventId });
/** The words a command's refusal says. */
const refusal = (ctx: ScenarioContext, input: HitByRule) => ctx.read('gm', async (db, user) => {
  const done = await runCommand(registry, db, user, hitByRule, input);
  return done.ok ? 'done' : done.message;
});

export const scenarios: Scenario[] = [
  {
    says: "which rule caught somebody is the GM's alone, open rule or not: no table, log line, Undo, note or refusal tells a player who was hit, one who was not or one of another group",
    mirrors: mirrors('the policies of public.rule_hits, private.harm_people and public.hit_by_rule'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      const campaignId = t.campaign.id;
      const readers: Who[] = ['playerA', 'playerB', 'outsider'];
      const secrets = [
        ...[KEPT, CLOSED, OPEN].flatMap((r) => [r.id, r.name]), ...[CELLAR, SHRINE].flatMap((p) => [p.id, p.name]), t.cellar.id, 'rule_hits', 'rule.hit', 'The ledge is what did it.',
      ];
      const everything = async (who: Who) =>
        readText(
          await ctx.read(who, async (db) => ({
            table: (await db.from('rule_hits').select('*').eq('campaign_id', campaignId)).data ?? [],
            events: (await db.from('events').select('*').eq('campaign_id', campaignId).in('type', ['rule.hit', 'character.harmed', 'event.undo', 'note.add', 'rule_hits.insert', 'rule_hits.update'])).data ?? [],
            notes: (await db.from('notes').select('*').eq('campaign_id', campaignId)).data ?? [],
          })),
        );
      // A player's own tries at the call, in the database's words: each rule, a rule that isn't there, and no such campaign.
      const tries = (who: Who) =>
        ctx.read(who, async (db) => {
          const answers = [];
          for (const { entryId, ruleId } of [KEPT_AT, CLOSED_AT, OPEN_AT, { entryId: 'no-such', ruleId: 'no-such' }]) {
            answers.push(await db.rpc('hit_by_rule', { campaign: campaignId, party_group: 1, place: t.cellar.id, entry_id: entryId, rule_id: ruleId, people: [{ actor: t.wren.id, damage: 1 }] }));
          }
          return answers.map(({ data, error }) => `${readText(data)} ${error?.code} ${error?.message}`);
        });

      const ids: string[] = [];
      const says: string[] = [];
      const round = async () => {
        for (const rule of [KEPT_AT, CLOSED_AT, OPEN_AT]) {
          const done = await hit(ctx, hitOf(t, [[t.wren, 2], [t.moss, 1]], { ...rule, condition: { id: SINGED.id } }));
          ids.push(done.id);
          // The hit's line and its Undo's, each with a note of the GM's on it.
          const line = (await newest(ctx, 'gm', t)).entry;
          await ctx.as('gm', addNote, { campaignId, text: 'The ledge is what did it.', annotatesEventId: line.main.id });
          for (const who of ['playerA', 'playerB'] as Who[]) says.push((await newest(ctx, who, t)).says);
          await undoEvent(ctx, t, line.main.id);
          await ctx.as('gm', addNote, { campaignId, text: 'The ledge is what did it.', annotatesEventId: (await newest(ctx, 'gm', t)).entry.main.id });
          for (const who of ['playerA', 'playerB'] as Who[]) says.push((await newest(ctx, who, t)).says);
        }
      };
      const check = async (when: string) => {
        const all = [...secrets, ...ids];
        expect(leaksIn(await everything('gm'), all), `the GM's own reads hold each, ${when} (${ctx.side})`).toEqual(all);
        for (const who of readers) {
          expect(leaksIn(await everything(who), all), `${who} reads none, ${when} (${ctx.side})`).toEqual([]);
          expect(leaksIn(readText((await logRead(ctx, who, campaignId)).events), all), `${who}'s log says none, ${when} (${ctx.side})`).toEqual([]);
          expect(await tries(who), `${who} is refused in one answer, ${when} (${ctx.side})`).toEqual(Array(4).fill(`null 42501 ${REFUSED}`));
          for (const rule of [KEPT_AT, CLOSED_AT, OPEN_AT]) await ctx.refused(who, hitByRule, hitOf(t, [[t.wren, 1]], rule));
        }
      };
      await round();
      await check('in one group');
      // Ash goes off in a group of their own.
      const other = (await ctx.as('gm', chooseGroup, { character: targetOf(t.ash), group: null })) as number;
      expect(other).toBeGreaterThan(1);
      await round();
      await check('Ash in another group');

      // What both players read is what happened, in the same words for the three rules, and its Undo.
      const happened = `${t.moss.name} lost 1 HP and has Singed. ${t.wren.name} lost 2 HP and has Singed.`;
      const undone = `Priya undid the harm to ${t.moss.name} and ${t.wren.name}.`;
      expect(says, ctx.side).toEqual(Array(6).fill([happened, happened, undone, undone]).flat());
      // A player's Undo of a line they read is refused whole, in words that say nothing of it.
      await hit(ctx, hitOf(t, [[t.wren, 2]], KEPT_AT));
      const before = await kept(ctx, t);
      const theirs = (await newest(ctx, 'playerA', t)).entry.main;
      for (const who of ['playerA', 'playerB'] as Who[]) {
        const { error } = await ctx.read(who, async (db) => db.rpc('undo_request', { event_id: theirs.id }));
        expect(`${error?.code} ${error?.message}`, `${who} (${ctx.side})`).toBe(`42501 ${REFUSED}`);
      }
      expect(await kept(ctx, t), ctx.side).toEqual(before);
      expect((await newest(ctx, 'gm', t)).says, ctx.side).toBe(`${KEPT.name} (${CELLAR.name}) caught ${t.wren.name}. ${t.wren.name} lost 2 HP.`);
    },
  },
  {
    says: 'a rule catches an animal, a character and a hireling alike, whatever its mark or eye; nobody who is not in play in this campaign, and then nothing changes for anyone',
    mirrors: mirrors('private.harm_people'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      await hit(ctx, hitOf(t, [[t.heron, 1]], { condition: { id: SOAKED.id } }));
      expect([await hpOf(ctx, t.heron), (await statusesOf(ctx, t.heron)).map((s) => s.name)], `the animal (${ctx.side})`).toEqual([5, ['Soaked']]);
      for (const [rule, left] of [[KEPT_AT, 5], [CLOSED_AT, 4], [OPEN_AT, 3]] as const) {
        const done: RuleHit = await hit(ctx, hitOf(t, [[t.wren, 1], [t.moss, 1]], rule));
        expect(done, ctx.side).toMatchObject({ group: 1, placeId: t.cellar.id, packId: t.packId, entryId: rule.entryId, ruleId: rule.ruleId, condition: null, people: [{ characterId: t.wren.id, name: t.wren.name, damage: 1 }, { characterId: t.moss.id, name: t.moss.name, damage: 1 }] });
        expect([await hpOf(ctx, t.wren), await hpOf(ctx, t.moss)], `${rule.ruleId} (${ctx.side})`).toEqual([left, left]);
      }
      // Rules the pack keeps whole for the GM, whose device reads them all the same.
      const vaulted = await hit(ctx, hitOf(t, [[t.ash, 0]], { placeId: t.vault.id, entryId: VAULT.id, ruleId: VAULTED.id }));
      expect([vaulted.ruleName, vaulted.placeName, await hpOf(ctx, t.ash)], `it only records (${ctx.side})`).toEqual([VAULTED.name, VAULT.name, 6]);

      const away = await atTheCellar(ctx);
      const cart = await ctx.build.character(t.campaign, { owner: 'gm', name: 'The reed cart', kind: 'vehicle' });
      const ferryman = await ctx.build.character(t.campaign, { owner: 'gm', name: 'The ferryman', kind: 'npc' });
      const draft = await ctx.build.character(t.campaign, { owner: 'playerB', name: 'Sedge, still a draft', approval: 'draft' });
      const gone = await ctx.build.character(t.campaign, { owner: 'playerB', name: 'Old Teasel', status: 'archived' });
      const before = await kept(ctx, t);
      const theirs = await kept(ctx, away);
      const nobody = "Somebody there isn't in play in this campaign. Look at the Scene and try again.";
      for (const who of [away.wren, cart, ferryman, draft, gone, { ...t.wren, id: crypto.randomUUID() }]) {
        expect(await refusal(ctx, hitOf(t, [[t.wren, 2], [who, 1]], { condition: { id: SOAKED.id } })), `${who.name} (${ctx.side})`).toBe(nobody);
      }
      expect(await kept(ctx, t), `nothing changed here (${ctx.side})`).toEqual(before);
      expect(await kept(ctx, away), `nor there (${ctx.side})`).toEqual(theirs);
    },
  },
  {
    says: 'one Undo, from the toast, the log or any line of the request, puts back the hit points, the bonus, the condition, a stack or a level that went up, and the record; and it is refused once something changed since',
    mirrors: mirrors('public.hit_by_rule'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      const sedge = await ctx.build.character(t.campaign, { owner: 'playerB', name: 'Sedge', bonus_hp: 3, bonus_hp_source: { name: 'Lamp ward' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null });
      const people: [CharacterHandle, number][] = [[t.wren, 2], [sedge, 4], [t.heron, 0]];
      // Wren has each already: Soaked neither stacks nor has levels, so the hit leaves it as it was, and so does the Undo.
      for (const condition of [SOAKED, SINGED, CHILLED]) await hit(ctx, hitOf(t, [[t.wren, 0]], { condition: { id: condition.id } }));
      for (const [condition, wrens] of [[SOAKED, ['Chilled', 'Singed', 'Soaked']], [SINGED, ['Chilled', 'Singed 2', 'Soaked']], [CHILLED, ['Chilled at 1', 'Singed', 'Soaked']]] as const) {
        const before = await kept(ctx, t);
        const doors: ((done: RuleHit) => Promise<string>)[] = [
          async (done) => String(await ctx.read('gm', (db, user) => latestChange(db, t.campaign.id, 'rule.hit', user.id, { table: 'rule_hits', id: done.id }))),
          async () => (await newest(ctx, 'gm', t)).entry.main.id,
          async () => (await newest(ctx, 'playerB', t)).entry.events.at(-1)!.id,
        ];
        for (const [at, door] of doors.entries()) {
          const says = `${condition.name}, door ${at + 1} (${ctx.side})`;
          const done = await hit(ctx, hitOf(t, people, { condition: { id: condition.id } }));
          expect([await hpOf(ctx, t.wren), await hpOf(ctx, sedge)], says).toEqual([4, 5]);
          const now = (await statusesOf(ctx, t.wren)).map((s) => `${String(s.name)}${Number(s.stacks) > 1 ? ` ${String(s.stacks)}` : ''}${Number(s.level) > 0 ? ` at ${String(s.level)}` : ''}`);
          expect(now.sort(), says).toEqual(wrens);
          expect((await statusesOf(ctx, t.heron)).map((s) => s.name), says).toEqual([condition.name]);
          await undoEvent(ctx, t, await door(done));
          expect(await kept(ctx, t), says).toEqual(before);
        }
      }
      expect((await newest(ctx, 'gm', t)).says, ctx.side).toBe(`Priya undid what a place's rule did to ${t.heron.name}, Sedge and ${t.wren.name}.`.replace('Priya', 'You'));

      const done = await hit(ctx, hitOf(t, people));
      const line = (await newest(ctx, 'gm', t)).entry.main.id;
      await ctx.as('gm', setHp, { character: refOf(t.wren), hpCurrent: 1 });
      const before = await kept(ctx, t);
      await expect(undoEvent(ctx, t, line), `changed since (${ctx.side})`).rejects.toThrow(CHANGED);
      expect(await kept(ctx, t), ctx.side).toEqual(before);
      expect(before.records.map((r) => r.id), ctx.side).toContain(done.id);
    },
  },
  {
    says: 'a repeat of the request changes nothing and answers the same record, and two devices at once are two hits, one after the other',
    mirrors: mirrors('public.hit_by_rule'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      const input = hitOf(t, [[t.wren, 2], [t.moss, 1]], { condition: { id: SINGED.id } });
      const send = (requestId: string) => ctx.read('gm', async (db, user) => {
        const done = await runCommand(registry, db, user, hitByRule, input, { requestId });
        if (!done.ok) throw new Error(done.message);
        return done.value;
      });
      const one = crypto.randomUUID();
      const [first, again] = await Promise.all([send(one), send(one)]);
      expect(again, `the same record (${ctx.side})`).toEqual(first);
      expect(await send(one), ctx.side).toEqual(first);
      expect([await hpOf(ctx, t.wren), (await statusesOf(ctx, t.wren)).map((s) => s.stacks)], `once (${ctx.side})`).toEqual([4, [1]]);
      const [left, right] = await Promise.all([send(crypto.randomUUID()), send(crypto.randomUUID())]);
      expect(left.id, ctx.side).not.toBe(right.id);
      expect([await hpOf(ctx, t.wren), (await statusesOf(ctx, t.wren)).map((s) => s.stacks)], `twice more (${ctx.side})`).toEqual([0, [3]]);
      expect((await kept(ctx, t)).records, ctx.side).toHaveLength(3);
      expect((await newest(ctx, 'playerA', t)).says, ctx.side).toBe(`${t.moss.name} lost 1 HP and has Singed again (×3). ${t.wren.name} lost 2 HP and has Singed again (×3).`);
    },
  },
  {
    says: "a secret condition reaches players by the name they may read, a hidden time not at all, and every word of a condition is the setting's own, as + Status puts it on",
    mirrors: mirrors('private.condition_to_put_on'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      // The hidden times have eight digits: a random id often holds four given ones, and the sweep would call that a leak.
      await hit(ctx, hitOf(t, [[t.wren, 1]], { ...KEPT_AT, condition: { id: FEVER.id, timer: { seconds: 42170463, unit: 'turn' }, hidden: true } }));
      expect((await newest(ctx, 'gm', t)).says, ctx.side).toBe(`${KEPT.name} (${CELLAR.name}) caught ${t.wren.name}. ${t.wren.name} lost 1 HP and has Shivers.`);
      const [record] = await ctx.stored('rule_hits', { campaign_id: t.campaign.id });
      expect(record!.condition, ctx.side).toEqual({ id: FEVER.id, name: FEVER.name, seconds: 42170463, unit: 'turn', hidden: true });
      const [status] = await statusesOf(ctx, t.wren);
      const read = (who: Who) => ctx.read(who, async (db) => readText({
        statuses: (await db.from('character_statuses').select('*').eq('campaign_id', t.campaign.id)).data,
        times: (await db.from('status_secrets').select('*').eq('campaign_id', t.campaign.id)).data,
        hidden: (await db.from('status_hidden_parts').select('*').eq('campaign_id', t.campaign.id)).data,
        events: (await db.from('events').select('*').eq('campaign_id', t.campaign.id).in('type', ['rule.hit', 'character.harmed'])).data,
      }));
      expect(leaksIn(await read('gm'), [...FEVER_SECRETS, '42170463']), `the GM reads it all (${ctx.side})`).toEqual([...FEVER_SECRETS, '42170463']);
      for (const who of ['playerA', 'playerB'] as Who[]) {
        expect(leaksIn(await read(who), [...FEVER_SECRETS, '42170463']), `${who} (${ctx.side})`).toEqual([]);
        expect((await newest(ctx, who, t)).says, `${who} (${ctx.side})`).toBe(`${t.wren.name} lost 1 HP and has ${FEVER.appearsAs}.`);
      }
      expect(status!.name, ctx.side).toBe(FEVER.appearsAs);

      // Each on its own: the secret condition with no word of the device's that anything is hidden, and an open one whose
      // time alone is.
      const secrets = [...FEVER_SECRETS, '42170463', '53170829'];
      for (const [who, condition, named] of [[t.ash, { id: FEVER.id }, ['Shivers', FEVER.appearsAs]], [t.heron, { id: SOAKED.id, timer: { seconds: 53170829, unit: 'turn' }, hidden: true }, [SOAKED.name, SOAKED.name]]] as const) {
        await hit(ctx, hitOf(t, [[who, 1]], { ...KEPT_AT, condition }));
        expect((await newest(ctx, 'gm', t)).says, ctx.side).toContain(`${who.name} lost 1 HP and has ${named[0]}.`);
        for (const reader of ['playerA', 'playerB'] as Who[]) {
          expect((await newest(ctx, reader, t)).says, `${reader} (${ctx.side})`).toBe(`${who.name} lost 1 HP and has ${named[1]}.`);
          expect(leaksIn(await read(reader), secrets), `${reader}, ${condition.id} (${ctx.side})`).toEqual([]);
        }
      }
      expect(leaksIn(await read('gm'), secrets), `the GM reads it all (${ctx.side})`).toEqual(secrets);

      // The same row as + Status writes, but for the words of what it does, which this one copies from the setting.
      const same = ({ name, condition_id, icon, stacking, stacks, levels, level, source, secret, ends_at, total_seconds, unit, until_rest }: Row) => ({ name, condition_id, icon, stacking, stacks, levels, level, source, secret, ends_at, total_seconds, unit, until_rest });
      for (const data of [SOAKED, SINGED, CHILLED]) {
        await hit(ctx, hitOf(t, [[t.ash, 0]], { condition: { id: data.id, timer: { seconds: 600, unit: 'turn' } } }));
        await ctx.as('gm', addStatus, { target: { campaignId: t.campaign.id, characters: [targetOf(t.moss)], secret: false }, status: { name: data.name, condition: readCondition(data.id, data), timer: { seconds: 600, unit: 'turn' }, secret: false } });
        const [ours] = await ctx.stored('character_statuses', { actor_id: t.ash.id, condition_id: data.id });
        const [theirs] = await ctx.stored('character_statuses', { actor_id: t.moss.id, condition_id: data.id });
        expect(same(ours!), `${data.name} (${ctx.side})`).toEqual(same(theirs!));
        expect(ours!.note ?? null, `${data.name} (${ctx.side})`).toBe('notes' in data ? data.notes : null);
      }
    },
  },
  {
    says: "the database takes only what it can check: a rule of the place or of one it sits in, one of the campaign's conditions, one length for it, whole damage, each person once; a refusal changes nothing",
    mirrors: mirrors('private.keep_rule_hit'),
    async run(ctx) {
      const t = await atTheCellar(ctx);
      const before = await kept(ctx, t);
      const wrens: [CharacterHandle, number][] = [[t.wren, 2]];
      const noRule = "That rule isn't in that place.";
      const noCondition = "That condition isn't in this campaign's setting rules. Read the setting again and pick it there.";
      const refusals: [string, HitByRule, string][] = [
        ['a rule of a place it does not sit in', hitOf(t, wrens, { entryId: MILL.id, ruleId: ELSEWHERE.id }), noRule],
        ['a rule of a place beside it', hitOf(t, wrens, { entryId: VAULT.id, ruleId: VAULTED.id }), noRule],
        ["the parent's rule named as its own", hitOf(t, wrens, { ruleId: OPEN.id }), noRule],
        ['no such rule', hitOf(t, wrens, { ruleId: '' }), noRule],
        ['no such place', hitOf(t, wrens, { placeId: crypto.randomUUID() }), "That place isn't there any more."],
        ['no such group', hitOf(t, wrens, { group: 7 }), "That group isn't there any more."],
        ['no such condition', hitOf(t, wrens, { condition: { id: 'marsh-lung' } }), noCondition],
        ['a timer and until a rest', hitOf(t, wrens, { condition: { id: SOAKED.id, timer: { seconds: 600, unit: 'turn' }, untilRest: true } }), "That condition can't be read."],
        ['nobody', hitOf(t, []), 'Pick who it happened to: up to 50 people.'],
        ['somebody twice', hitOf(t, [[t.wren, 1], [t.wren, 1]]), 'Somebody is named twice there. Name each person once.'],
        ['half a hit point', hitOf(t, [[t.wren, 1.5]]), "That harm can't be read."],
        ['healing', hitOf(t, [[t.wren, -1]]), "That harm can't be read."],
        ['more than anyone has', hitOf(t, [[t.wren, 10000]]), "That harm can't be read."],
      ];
      for (const [what, input, words] of refusals) expect(await refusal(ctx, input), `${what} (${ctx.side})`).toBe(words);
      // Keys no device of ours sends: a word for the log, a mark on who may read, a status of the device's own making.
      for (const more of [{ note: 'by the ledge' }, { statuses: [{ name: 'Cursed' }] }]) {
        const { error } = await ctx.read('gm', async (db) => db.rpc('hit_by_rule', { campaign: t.campaign.id, party_group: 1, place: t.cellar.id, entry_id: CELLAR.id, rule_id: KEPT.id, people: [{ actor: t.wren.id, damage: 1, ...more }] }));
        expect(error?.message, `${Object.keys(more)[0]} (${ctx.side})`).toBe("That harm can't be read.");
      }
      expect(await kept(ctx, t), ctx.side).toEqual(before);
    },
  },
];

// The table and its parts, for the damage case by case (ruleHarm.scenario.ts) and for a rest (ruleRest.scenario.ts).
export { ACHE, atTheCellar, CHILLED, hit, hitOf, HUSH, kept, mirrors, newest, refusal, SINGED, SOAKED, statusesOf, targetOf, undoEvent };
