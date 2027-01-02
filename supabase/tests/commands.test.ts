// Runs every case in the shared permission table for real, as that person, against the test project.
// Each case must agree twice: the app's can() and the database's access rules give the same answer.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { activityRunOf, logOffersUndo } from '../../src/app/logUndo.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { groupEntries, shownInLog, toLogEvent } from '../../src/core/events.ts';
import { undoChange } from '../../src/core/undo.ts';
import { undoActivity } from '../../src/modules/expedition/activityPlay.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import { assetPath, FILES_BUCKET } from '../../src/core/files.ts';
import type { Db } from '../../src/core/supabase.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { setHp } from '../../src/modules/characters/hp.ts';
import { patronPickOf, pickPatron, undoPickPatron } from '../../src/modules/characters/patronPick.ts';
import { toPartyXpLine } from '../../src/modules/characters/partyXp.ts';
import { toMentor, toTraining } from '../../src/modules/characters/levelUpData.ts';
import { toClock, toExpedition, toSession } from '../../src/modules/expedition/play.ts';
import { toCheckResult, toCheckReveal, toReminder } from '../../src/modules/expedition/reminderPlay.ts';
import { toTablePin } from '../../src/modules/expedition/tablePins.ts';
import { toWaitingEncounter } from '../../src/modules/expedition/encounterPlay.ts';
import { forceMarch, toGroupLost, toTravelGroup } from '../../src/modules/expedition/travelPlay.ts';
import { toWeatherRoll } from '../../src/modules/expedition/weatherPlay.ts';
import { toMarchingOrder } from '../../src/modules/expedition/marchingPlay.ts';
import { toCharacterStatus } from '../../src/modules/expedition/statusPlay.ts';
import { loadAddedNotes } from '../../src/modules/inventory/addedNotes.ts';
import { answerRequest, loadRequests, sendRequest, toRequest } from '../../src/modules/requests/requests.ts';
import { replyRequest } from '../../src/modules/requests/townRequests.ts';
import { loadSheetChanges } from '../../src/modules/characters/sheetChanges.ts';
import { loadCharacterSwitches } from '../../src/modules/characters/characterSwitch.ts';
import { permissionCases, UNLOGGED_COMMANDS as UNLOGGED, type CaseWorld, type Who } from '../../src/testing/permissionCases.ts';
import { BUCKET, buildWorld, must, PACK_BUCKET, tearDownWorld, type World } from './world.ts';

let world: World;
let cases: CaseWorld;
// The invented weather pack (M5b cases), made once.
let weatherPack: string | undefined;
const users = {} as Record<Who, CurrentUser>;
const registry = createAppRegistry();

function person(who: Who) {
  return { gm: world.gm, playerA: world.playerA, playerB: world.playerB, outsider: world.outsider, newcomer: world.newcomer }[who];
}

async function characterRef(id: string): Promise<CharacterRef> {
  return toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', id).single()));
}

/**
 * Taps the Undo that the Log offers this person on each line of a request, then the one on the line of that Undo, and
 * answers what the database refused (#2152). The End of an expedition is left out, also the one at a place: its Undo works
 * (m5-clock.test.ts, endExpeditionAt.scenario.ts), but this table's bare expedition has no start that it could go back to.
 */
async function refusedUndos(who: Who, requestId: string): Promise<string[]> {
  const db = person(who).db as unknown as Db;
  const user = (await loadCurrentUser(db))!;
  const refused: string[] = [];
  let requests = [requestId];
  for (const line of ['the line', "its Undo's line"]) {
    const rows = must(await db.from('events').select('*').in('request_id', requests).order('seq'));
    requests = [];
    for (const entry of groupEntries(rows.map(toLogEvent))) {
      const { main } = entry;
      const campaignId = rows.find((r) => r.id === main.id)!.campaign_id;
      const offered = shownInLog(entry, new Map()) && logOffersUndo(entry, { gm: user.roles[campaignId] === 'gm', userId: user.id, retired: user.retired?.includes(campaignId) ?? false }, registry.undoKinds());
      if (!offered || main.type === 'expedition.end' || main.type === 'expedition.endAt') continue;
      const runId = activityRunOf(entry);
      const input = { campaignId, authorUserId: main.actorUserId };
      const undone = runId
        ? await runCommand(registry, db, user, undoActivity, { ...input, runId })
        : patronPickOf(entry)
          ? await runCommand(registry, db, user, undoPickPatron, { ...input, characterId: patronPickOf(entry)! })
          : await runCommand(registry, db, user, undoChange, { ...input, eventId: main.id });
      if (!undone.ok) refused.push(`${line}, ${main.type}: ${undone.message}`);
      // The Undo's own request: a death's names itself.
      else requests.push(...must(await world.admin.from('events').select('request_id').eq('reverts_event_id', main.id)).flatMap((e) => (e.request_id ? [e.request_id as string] : [])));
    }
  }
  return refused;
}

beforeAll(async () => {
  world = await buildWorld();
  for (const who of ['gm', 'playerA', 'playerB', 'outsider', 'newcomer'] as const) {
    const user = await loadCurrentUser(person(who).db as unknown as Db);
    if (!user) throw new Error(`${who} isn't signed in`);
    users[who] = user;
  }
  cases = {
    campaignId: world.campaignId,
    companyId: world.companyId,
    userId: (who) => person(who).id,
    wren: await characterRef(world.wrenId),
    ash: await characterRef(world.ashId),
    async freshCompany() {
      return must(await world.admin.from('companies').insert({ campaign_id: world.campaignId, name: 'A fresh company' }).select().single()).id;
    },
    async freshCharacter(owner, approval, archived = false) {
      const row = must(
        await world.admin
          .from('actors')
          .insert({
            campaign_id: world.campaignId,
            kind: 'pc',
            name: 'A fresh character',
            owner_type: 'user',
            owner_user_id: person(owner).id,
            approval,
            status: archived ? 'archived' : 'active',
          })
          .select()
          .single(),
      );
      return toCharacterRef(row);
    },
    async freshDead() {
      const living = await this.freshCharacter('playerA', 'approved');
      return toCharacterRef(must(await world.admin.from('actors').update({ status: 'dead' }).eq('id', living.id).select().single()));
    },
    async freshField() {
      const key = `fresh_${Math.random().toString(36).slice(2, 8)}`;
      const row = must(
        await world.admin
          .from('field_definitions')
          .insert({ campaign_id: world.campaignId, key, label: 'A fresh field', type: 'text' })
          .select()
          .single(),
      );
      return { id: row.id, campaignId: row.campaign_id, key: row.key };
    },
    async freshChange(by) {
      // A fresh approved character (Player B's own when Player B makes the change), and an HP change logged by `by`.
      const character = await this.freshCharacter(by === 'playerB' ? 'playerB' : 'playerA', 'approved');
      const db = taggedDb(person(by).db as unknown as Db, { type: 'character.setHp', level: 'verbose' });
      const changed = await setHp.run(db, users[by], { character, hpCurrent: 9 });
      if (!changed.ok) throw new Error(changed.message);
      const event = must(await world.admin.from('events').select('id').eq('target_id', character.id).eq('type', 'character.setHp').single());
      return { campaignId: world.campaignId, eventId: event.id, authorUserId: person(by).id };
    },
    async freshPack(owner) {
      const made = await person(owner).db.rpc('import_pack', {
        meta: { name: 'A fresh pack', version: '1', kind: 'setting', format_version: 2, source: '', notes: '' },
        entries: [{ kind: 'item', pack_entry_id: 'rope', name: 'Rope', data: { id: 'rope', name: 'Rope' } }],
        replace_pack_id: null,
      });
      if (made.error) throw made.error;
      return { packId: made.data as string, ownerUserId: person(owner).id };
    },
    async freshAttachedPack() {
      const { packId, ownerUserId } = await this.freshPack('gm');
      // On top of the stack, like the app attaches it.
      const links = must(await world.admin.from('campaign_packs').select('priority').eq('campaign_id', world.campaignId));
      const priority = Math.max(0, ...links.map((link) => link.priority as number)) + 1;
      const row = must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, option_choices: {}, priority }).select().single());
      return { campaignPackId: row.id as string, packId, ownerUserId };
    },
    async freshHomebrewEntry() {
      // Straight into the campaign's homebrew pack (made here once, like the app does on first save).
      const found = must(await world.admin.from('packs').select('id').eq('campaign_id', world.campaignId));
      const packId =
        found[0]?.id ??
        must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: world.campaignId, name: 'Homebrew', kind: 'homebrew' }).select().single()).id;
      if (found.length === 0) must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, priority: 100 }).select());
      const id = `dazed-${crypto.randomUUID().slice(0, 8)}`;
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'condition', pack_entry_id: id, name: 'Dazed', data: { id, name: 'Dazed' } }).select());
      return id;
    },
    async clockOf(campaignId) {
      return toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));
    },
    async freshSession(campaignId) {
      must(await world.admin.from('sessions').update({ ended_at: new Date().toISOString() }).eq('campaign_id', campaignId).is('ended_at', null).select());
      return toSession(must(await world.admin.from('sessions').insert({ campaign_id: campaignId, number: 1 }).select().single()));
    },
    async freshReminder(campaignId) {
      return toReminder(
        must(
          await world.admin
            .from('reminders')
            .insert({ campaign_id: campaignId, label: 'Listen for bog lurkers', kind: 'check', encounter_check: true, every_value: 2, every_unit: 'turn' })
            .select()
            .single(),
        ),
      );
    },
    async onAdventure(campaignId) {
      must(await world.admin.from('campaigns').update({ mode: 'adventure' }).eq('id', campaignId).select());
    },
    async freshTableCampaign() {
      const campaignId = await this.freshCampaign(false);
      const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: campaignId, name: 'Homebrew', kind: 'homebrew' }).select().single());
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: pack.id, priority: 100 }).select());
      const table = { id: 'bog-things', name: 'Bog things', die: 'd6', rows: [{ min: 1, max: 6, result: 'Bog lurkers' }] };
      must(await world.admin.from('library_entries').insert({ pack_id: pack.id, kind: 'table', pack_entry_id: 'bog-things', name: 'Bog things', data: table }).select());
      return campaignId;
    },
    async freshTownShop() {
      // #2257: a pack with the coins, a town, two items and the forge, and the town's place in a fresh campaign.
      const campaignId = await this.freshCampaign(false);
      const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: campaignId, name: 'The forge', kind: 'homebrew' }).select('id').single()).id as string;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, priority: 100 }).select('id'));
      const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
      const forge = { locationId: 'market', trades: [{ id: 'blades', name: 'Blades', goods: [{ itemId: 'knife' }], makes: [{ id: 'plain', name: 'Plain' }] }] };
      const entries = [entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 1 }] }), entry('item', 'knife', { category: 'gear' }), entry('item', 'rope', { category: 'gear' }), entry('location', 'market', {}), entry('shop', 'marl', forge)];
      must(await world.admin.from('library_entries').insert(entries).select('id'));
      const townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
      return { campaignId, townId, shop: 'shop:marl' };
    },
    async freshTablePin(campaignId) {
      return toTablePin(must(await world.admin.from('table_pins').insert({ campaign_id: campaignId, table_id: 'bog-things' }).select().single()));
    },
    async freshWaitingEncounter(campaignId) {
      const hit = await this.freshCheckResult(campaignId);
      return toWaitingEncounter(must(await world.admin.from('waiting_encounters').insert({ campaign_id: campaignId, check_result_id: hit.id }).select().single()));
    },
    async freshClassedCharacter(owner) {
      const row = must(
        await world.admin
          .from('actors')
          .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'A fresh warden', owner_type: 'user', owner_user_id: person(owner).id, approval: 'approved', status: 'active', level: 1, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] })
          .select()
          .single(),
      );
      return toCharacterRef(row);
    },
    async freshPatronlessCharacter(picked = false) {
      const packs = must(await world.admin.from('packs').select('id').eq('campaign_id', world.campaignId));
      const packId = packs[0]?.id ?? must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: world.campaignId, name: 'Homebrew', kind: 'homebrew' }).select().single()).id;
      if (packs.length === 0) must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, priority: 100 }).select());
      const circle = { id: 'circle-ombrey', name: 'Circle Ombrey', followers: { classes: ['lantern-warden'] } };
      if (must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', circle.id)).length === 0)
        must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'patron', pack_entry_id: circle.id, name: circle.name, data: circle }).select());
      const character = await this.freshClassedCharacter('playerA');
      if (picked) {
        const done = await runCommand(registry, world.playerA.db as unknown as Db, users.playerA, pickPatron, { character, patronId: circle.id, garb: [] });
        if (!done.ok) throw new Error(done.message);
      }
      return character;
    },
    async freshOwedPick() {
      const mark = crypto.randomUUID().slice(0, 8);
      const entries = [
        { kind: 'class', data: { id: `caller-${mark}`, name: 'Reed caller', spellcasting: { listId: `rites-${mark}`, firstSpells: { choose: 1 } }, progression: [{ level: 1, spellSlots: [1] }] } },
        { kind: 'spellList', data: { id: `rites-${mark}`, name: 'Reed rites', levels: [{ level: 1, spells: [`water-${mark}`] }] } },
        { kind: 'spell', data: { id: `water-${mark}`, name: 'Calm water' } },
      ];
      const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: `Rites ${mark}`, kind: 'setting' }).select().single());
      const links = must(await world.admin.from('campaign_packs').select('priority').eq('campaign_id', world.campaignId));
      must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack.id, priority: Math.max(0, ...links.map((l) => l.priority)) + 1 }).select());
      must(await world.admin.from('library_entries').insert(entries.map(({ kind, data }) => ({ pack_id: pack.id, kind, pack_entry_id: data.id, name: data.name, data }))).select());
      const made = await this.freshCharacter('playerA', 'approved');
      must(await world.admin.from('actors').update({ classes: [{ classRef: `caller-${mark}`, level: 1, xp: 0 }] }).eq('id', made.id).select());
      return { character: made, pick: { spellIds: [`water-${mark}`] } };
    },
    async freshTraining() {
      const character = await this.freshClassedCharacter('playerA');
      return toTraining(must(await world.playerA.db.rpc('ask_training', { campaign: world.campaignId, actor: character.id, to_level: 2, weeks_count: 2, coins: {} })));
    },
    async freshMentor(shown) {
      const person = await this.freshCharacter('playerB', 'approved');
      const words = { actorId: person.id, name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep' };
      const marked = toMentor(must(await world.gm.db.rpc('mark_mentor', { campaign: world.campaignId, mentor: words })));
      return shown ? toMentor(must(await world.gm.db.rpc('show_mentor', { campaign: world.campaignId, mentor: words }))) : marked;
    },
    async freshPartyXpLine(campaignId) {
      return toPartyXpLine(must(await world.admin.from('party_xp_lines').insert({ campaign_id: campaignId, source: 'foes', amount: 12, what: 'Bog lurker' }).select().single()));
    },
    async freshTravel(group = 1) {
      const expedition = await this.freshExpedition(world.campaignId);
      return toTravelGroup(must(await world.admin.from('travel_groups').insert({ campaign_id: world.campaignId, expedition_id: expedition.id, group_number: group, day: 0, total: 8 }).select().single()));
    },
    async freshMarch(by) {
      // The party together, a fresh day, then this player's own forced march (4 points), tagged as the app tags it.
      await this.party('together');
      const row = await this.freshTravel();
      const db = taggedDb(person(by).db as unknown as Db, { type: 'travel.forceMarch', level: 'simple' });
      const marched = await forceMarch.run(db, users[by], { target: { campaignId: world.campaignId, group: 1, mine: true }, row, added: 4 });
      if (!marched.ok) throw new Error(marched.message);
      const event = must(await world.admin.from('events').select('id').eq('target_id', row.id).eq('type', 'travel.forceMarch').single());
      return { campaignId: world.campaignId, eventId: event.id, authorUserId: person(by).id };
    },
    async freshActivityRun() {
      // Wren with the party, a day started, then Player A's own activity (nothing found, a point spent).
      await this.party('together');
      await this.freshTravel();
      const run = must(
        await world.playerA.db.rpc('apply_activity', {
          campaign: world.campaignId, group_no: 1, activity_id: 'gather-reeds', activity_name: 'Gather reeds', actors: [world.wrenId],
          finder: world.wrenId, rolls: [], outcome: 'done', spend: 1,
        }),
      ) as { id: string };
      return run.id;
    },
    async freshCamp() {
      // The party together, a fresh expedition, the GM's camp for it, and three Sling stones in Wren's pack.
      await this.party('together');
      await this.freshExpedition(world.campaignId);
      const camp = must(await world.gm.db.rpc('open_camp', { campaign: world.campaignId, group_no: 1, day: 0 })) as { id: string };
      const line = await this.freshLine('wren');
      return { campId: camp.id, lineId: line.id };
    },
    async freshLost(open) {
      const expedition = await this.freshExpedition(world.campaignId);
      const campaign = must(await world.admin.from('campaigns').select('settings').eq('id', world.campaignId).single());
      const settings = { ...((campaign.settings as Record<string, unknown> | null) ?? {}), gettingLost: open ? 'open' : 'secret' };
      must(await world.admin.from('campaigns').update({ settings }).eq('id', world.campaignId).select('id'));
      return toGroupLost(must(await world.admin.from('group_lost').insert({ campaign_id: world.campaignId, expedition_id: expedition.id, group_number: 1, since_day: 0 }).select().single()));
    },
    async freshCheckResult(campaignId) {
      return toCheckResult(
        must(
          await world.admin
            .from('check_results')
            .insert({ campaign_id: campaignId, check_key: 'gm:listen', name: 'Listen for bog lurkers', source: 'gm', outcome: 'hit' })
            .select()
            .single(),
        ),
      );
    },
    async freshReveal(campaignId) {
      // Words standing for a fresh hit (sf-7a), written with the secret key as the hit is: no device writes this table.
      const hit = await this.freshCheckResult(campaignId);
      return toCheckReveal(
        must(await world.admin.from('check_reveals').insert({ campaign_id: campaignId, check_result_id: hit.id, words: 'Two pale shapes rise from the reeds.' }).select().single()),
      );
    },
    async freshExpedition(campaignId, ended = false) {
      must(await world.admin.from('expeditions').update({ ended_at: 0, summary: { seconds: 0 } }).eq('campaign_id', campaignId).is('ended_at', null).eq('undone', false).select());
      const made = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select().single());
      if (!ended) return toExpedition(made);
      return toExpedition(must(await world.admin.from('expeditions').update({ ended_at: made.started_at, summary: { seconds: 0 } }).eq('id', made.id).select().single()));
    },
    async freshPlace(shown = false, picture = false, map = false, magic = false) {
      const expedition = await this.freshExpedition(world.campaignId);
      const name = `The Moth Gallery ${crypto.randomUUID().slice(0, 8)}`;
      // The GM's picture of it (M5b step 1 follow-up), when asked for.
      const image = picture ? (must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'place', name, visibility: 'gm' }).select('id').single()).id as string) : null;
      // The GM's map of it (dec-7 5m-2), tied to it, when asked for.
      const mapAsset = map ? (must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'map', name, visibility: 'gm' }).select('id').single()).id as string) : null;
      const place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name, map_asset_id: mapAsset }).select().single());
      // The picture is a piece of its own kind (ruled B, 2026-11-03), hidden.
      const pictured = image ? must(await world.admin.from('place_pieces').insert({ campaign_id: world.campaignId, place_id: place.id, kind: 'picture', body: 'A picture', asset_id: image, position: -1 }).select('id').single()) : null;
      must(await world.admin.from('place_notes').insert({ id: place.id, campaign_id: world.campaignId }).select());
      const row = must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition.id, group_number: 1, place_id: place.id }).select().single());
      if (shown) must(await world.admin.from('group_places').update({ shown: true }).eq('id', row.id).select());
      // Its one piece (M5b g2), shown to the party when the place is; with `magic`, a magic item's truth (B15: kind
      // 'other', led by the item's real name), the only piece place.showItemTruth accepts.
      const one = magic
        ? { kind: 'other' as const, lead: 'The Moth Lamp', body: 'A lamp of folded wings; lit, it draws every moth within ten paces.' }
        : { kind: 'exit' as const, lead: null, body: 'An archway to the east' };
      const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: world.campaignId, place_id: place.id, kind: one.kind, lead: one.lead, body: one.body }).select().single());
      if (shown) must(await world.admin.from('piece_shows').insert({ campaign_id: world.campaignId, group_place_id: row.id, piece_id: piece.id, group_number: 1 }).select());
      return {
        pieces: [{ id: piece.id as string, kind: one.kind, text: one.body, ...(one.lead ? { lead: one.lead } : {}), shown, shownAt: null, gm: { value: '', trigger: '', statLine: '' }, version: 1 }],
        id: row.id as string,
        campaignId: world.campaignId,
        expeditionId: expedition.id,
        group: 1,
        placeId: place.id as string,
        shown,
        place: { id: place.id as string, campaignId: world.campaignId, name, description: '', notes: null, version: 1, notesVersion: 1 },
        picture: pictured && image ? { id: pictured.id as string, assetId: image, shown: false, shownAt: null } : null,
      };
    },
    async freshMap() {
      // A map of the GM's (dec-7 5m-3), hidden: the campaign's copy, as + Map stores it.
      return must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'map', name: 'The harbour chart', visibility: 'gm' }).select('id').single()).id as string;
    },
    async freshReturnVisit() {
      // The earlier visit, shown with its picture (an old piece with an eye: only those come back, #2019) and moved on
      // from; then a new visit to the same place with nothing shown.
      const was = await this.freshPlace(true, true);
      must(await world.admin.from('piece_shows').insert({ campaign_id: world.campaignId, group_place_id: was.id, piece_id: was.picture!.id, group_number: 1 }).select('id'));
      must(await world.admin.from('group_places').update({ moved_on: true }).eq('id', was.id).select());
      const row = must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: was.expeditionId, group_number: 1, place_id: was.placeId }).select().single());
      return { ...was, id: row.id as string, shown: false, pieces: was.pieces.map((p) => ({ ...p, shown: false, shownAt: null })) };
    },
    async freshPackPlace() {
      const { packId } = await this.freshAttachedPack();
      const packEntryId = `the-reed-inn-${crypto.randomUUID().slice(0, 8)}`;
      const data = {
        id: packEntryId,
        name: 'The Reed Inn',
        type: 'building',
        playerView: { text: 'Smoke and eel stew.' },
        gm: { notes: 'The keeper fences stolen lanterns.', sections: [{ heading: 'The keeper', text: 'Fences stolen lanterns.' }] },
        // A section of Knowledge, for placeKnowledge.share (P4, p4s-2). A rule and a check of its own, for placeRule.eye and placeRule.inForce (dec-7 piece 3).
        rules: [{ id: 'slick-piles', name: 'Slick piles', text: 'Footing is poor.' }],
        encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
      };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: packEntryId, name: 'The Reed Inn', data }).select());
      return { packId, packEntryId, name: 'The Reed Inn', data };
    },
    async freshClosedWay() {
      // EB8: a route of an attached pack that waits for the GM to open it (invented words), never opened.
      const { packId } = await this.freshAttachedPack();
      const route = `reed-gate-way-${crypto.randomUUID().slice(0, 8)}`;
      const data = { id: route, from: 'lamp-quay', to: 'reed-gate', travel: { value: 1, unit: 'turn' }, onlyAfter: { note: 'when three lamps are lit' } };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'route', pack_entry_id: route, name: 'The Reed Gate way', data }).select());
      return { packId, route };
    },
    async freshMapCopy() {
      // DM3: a place of the campaign with the GM's copy of its map, not shown to players, and no grid yet.
      const asset = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'map', name: 'The cellar plan', visibility: 'gm' }).select('id').single()).id as string;
      const place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: `The Lamp Cellar ${crypto.randomUUID().slice(0, 8)}`, map_asset_id: asset }).select('id').single()).id as string;
      return { placeId: place, assetId: asset };
    },
    async freshLevelGrid() {
      // DM3 and sb-1: a live 10 by 8 grid kept by the GM on a fresh map copy, and a players' copy of its picture, its file
      // stored and not shown yet (#1925: the tie shows it).
      const { placeId, assetId } = await this.freshMapCopy();
      const made = await world.gm.db.rpc('add_level_grid', { place: placeId, asset: assetId, width: 10, height: 8, feet: 5, pixels: 70 });
      if (made.error) throw made.error;
      const view = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'mapView', name: 'The cellar plan, as players see it', visibility: 'gm' }).select('id').single()).id as string;
      const file = await world.gm.db.storage.from(FILES_BUCKET).upload(assetPath(world.campaignId, view), new Blob(['a copy'], { type: 'image/png' }));
      if (file.error) throw file.error;
      return { campaignId: world.campaignId, gridId: (made.data as { id: string }).id, viewAssetId: view };
    },
    async freshMarker(drawn = false) {
      // M10 (#1790): the party on an expedition, set down at 1,1 of a fresh grid, its plan (when asked for) drawn by the GM.
      await this.party('together');
      await this.freshPlace();
      const { campaignId, gridId } = await this.freshLevelGrid();
      const put = await world.gm.db.rpc('place_party', { campaign: campaignId, party_group: 1, grid: gridId, x: 1, y: 1 });
      if (put.error) throw put.error;
      const plan = drawn ? await world.gm.db.rpc('set_group_plan', { campaign: campaignId, party_group: 1, grid: gridId, path: [[2, 1], [3, 1]] }) : null;
      if (plan?.error) throw plan.error;
      return { campaignId, gridId };
    },
    async freshNight(where, open = true) {
      // M13 (#1804): group 1 on an expedition, asleep from now for an hour. The GM's own campaign has one of their characters.
      const campaignId = where === 'gm' ? await this.freshCampaign(false) : world.campaignId;
      if (where === 'gm') must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'The Fen Guide', owner_type: 'gm', approval: 'approved', status: 'active' }).select('id'));
      else await this.party('together');
      const expedition = await this.freshExpedition(campaignId);
      if (!open) return { campaignId, nightId: '', group: 1 };
      const { seconds } = await this.clockOf(campaignId);
      const night = must(await world.admin.from('group_nights').insert({ campaign_id: campaignId, expedition_id: expedition.id, group_number: 1, began_at: seconds, ends_at: seconds + 3600 }).select('id').single());
      return { campaignId, nightId: night.id as string, group: 1 };
    },
    async freshPlaceRule() {
      // M14 (#1911): the campaign's place from a pack location with a rule of its own (freshPackPlace's Slick piles).
      const { packId, packEntryId, name } = await this.freshPackPlace();
      const place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name, pack_id: packId, pack_entry_id: packEntryId }).select('id').single()).id as string;
      return { campaignId: world.campaignId, group: 1, placeId: place, entryId: packEntryId, ruleId: 'slick-piles' };
    },
    async freshTrap(state) {
      // M12 (#1796): the campaign's place from a pack location with a trap that names its row; `sprung`: on nobody.
      const { packId } = await this.freshAttachedPack();
      const entry = `the-reed-cellar-${crypto.randomUUID().slice(0, 8)}`;
      const data = { id: entry, name: 'The Reed Cellar', type: 'building', hazards: [{ name: 'The low beam', row: 'low-beam' }] };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: entry, name: data.name, data }).select());
      const place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: data.name, pack_id: packId, pack_entry_id: entry }).select('id').single()).id as string;
      if (state === 'sprung') {
        const sprung = await world.gm.db.rpc('spring_trap', { campaign: world.campaignId, place, book_row: 'low-beam', people: [] });
        if (sprung.error) throw sprung.error;
      }
      return { campaignId: world.campaignId, placeId: place, rowId: 'low-beam' };
    },
    async freshGridReveal() {
      // DM6: a room of a fresh grid revealed to the players by the GM.
      const { campaignId, gridId } = await this.freshLevelGrid();
      const shown = await world.gm.db.rpc('reveal_grid', { grid: gridId, label: '3. The Lamp Cellar', squares: [[1, 1], [2, 1]] });
      if (shown.error) throw shown.error;
      return { campaignId, revealId: (shown.data as { id: string }).id };
    },
    async freshCallerGrid() {
      // DM8: the caller's campaign, with a live 10 by 8 grid the GM kept there.
      const { caller, other } = await this.freshCaller();
      const asset = must(await world.admin.from('assets').insert({ campaign_id: caller.campaignId, kind: 'map', name: 'The cellar plan', visibility: 'gm' }).select('id').single()).id as string;
      const place = must(await world.admin.from('places').insert({ campaign_id: caller.campaignId, name: 'The Lamp Cellar', map_asset_id: asset }).select('id').single()).id as string;
      const made = await world.gm.db.rpc('add_level_grid', { place, asset, width: 10, height: 8, feet: 5, pixels: 70 });
      if (made.error) throw made.error;
      return { caller, other, gridId: (made.data as { id: string }).id };
    },
    async freshHiddenWay() {
      // DT3: a `hidden` route of an attached pack (invented words), never revealed.
      const { packId } = await this.freshAttachedPack();
      const route = `bolt-hole-way-${crypto.randomUUID().slice(0, 8)}`;
      const data = { id: route, from: 'lamp-quay', to: 'bolt-hole', hidden: true, type: 'secret', travel: { value: 1, unit: 'turn' } };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'route', pack_entry_id: route, name: 'The Bolt Hole way', data }).select());
      return { packId, route };
    },
    async freshDoor() {
      // DT4: a door of an attached pack (invented words), its state never set: stuck, as it has no lock.
      const { packId } = await this.freshAttachedPack();
      const route = `strongroom-door-${crypto.randomUUID().slice(0, 8)}`;
      const data = { id: route, from: 'lamp-quay', to: 'strongroom', type: 'door', travel: { value: 1, unit: 'turn' } };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'route', pack_entry_id: route, name: 'The strongroom door', data }).select());
      return { packId, route };
    },
    async freshTurnAction(on) {
      // DT2: an expedition under way with the party at a place, and a live line the GM set for the character.
      await this.freshPlace(true);
      const character = on === 'wren' ? this.wren : this.ash;
      const set = await world.gm.db.rpc('set_turn_action', { actor: character.id, action_id: `search-${crypto.randomUUID().slice(0, 8)}`, action_name: 'Search' });
      if (set.error) throw set.error;
      return character;
    },
    async freshIdlePlace() {
      const campaignId = await this.freshCampaign(false);
      const place = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Drowned Stair' }).select().single());
      must(await world.admin.from('place_notes').insert({ id: place.id, campaign_id: campaignId }).select());
      return { campaignId, placeId: place.id as string };
    },
    async freshMovePlace() {
      const campaignId = await this.freshCampaign(false);
      await this.freshExpedition(campaignId);
      const place = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Eel Steps' }).select().single());
      must(await world.admin.from('place_notes').insert({ id: place.id, campaign_id: campaignId }).select());
      return { campaignId, placeId: place.id as string };
    },
    async freshAdventureHook() {
      // An adventure pack attached to the campaign with one hook, never sent (dec-12 piece B; invented words).
      const hookId = `ew-bog-bounty-${crypto.randomUUID().slice(0, 8)}`;
      const made = await world.gm.db.rpc('import_pack', {
        meta: { name: 'The eel weirs', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' },
        entries: [{ kind: 'adventureHook', pack_entry_id: hookId, name: 'Bounty on the Bog lurker', data: { text: 'Nailed to the quay post: a bounty.', pays: 'Ten silver a head', giver: null, order: 0 } }],
        replace_pack_id: null,
      });
      if (made.error) throw made.error;
      const packId = made.data as string;
      const links = must(await world.admin.from('campaign_packs').select('priority').eq('campaign_id', world.campaignId));
      const priority = Math.max(0, ...links.map((link) => link.priority as number)) + 1;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, option_choices: {}, priority }).select());
      return { packId, hookId };
    },
    async freshRumour() {
      // An adventure pack attached to the campaign with one rumours table, never given (dec-12 piece E; invented words).
      const tableId = `ew-quay-rumours-${crypto.randomUUID().slice(0, 8)}`;
      const made = await world.gm.db.rpc('import_pack', {
        meta: { name: 'The eel weirs', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' },
        entries: [{ kind: 'table', pack_entry_id: tableId, name: 'What they say on the quay', data: { uses: ['world.rumours'], die: 'd4', rows: [{ min: 1, max: 1, result: 'The cog went down with her captain still aboard.', truth: 'true' }] } }],
        replace_pack_id: null,
      });
      if (made.error) throw made.error;
      const packId = made.data as string;
      const links = must(await world.admin.from('campaign_packs').select('priority').eq('campaign_id', world.campaignId));
      const priority = Math.max(0, ...links.map((link) => link.priority as number)) + 1;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, option_choices: {}, priority }).select());
      return { packId, tableId, min: 1, max: 1 };
    },
    async freshCallSend(to: 'party' | 'wren') {
      // A call the GM just sent (P7): a fresh hook, sent to the party or to Wren, so a mark is never a repeat.
      const { packId, hookId } = await this.freshAdventureHook();
      const sent = await world.gm.db.rpc('send_hook', { campaign: world.campaignId, pack: packId, hook_key: hookId, body: 'Nailed to the quay post: a bounty.', pays: '', ...(to === 'wren' ? { to_actor: this.wren.id } : {}) });
      if (sent.error) throw sent.error;
      const row = (Array.isArray(sent.data) ? sent.data[0] : sent.data) as { id: string };
      return { id: row.id, campaignId: world.campaignId, actorId: to === 'wren' ? this.wren.id : null, playerUserId: to === 'wren' ? world.playerA.id : null };
    },
    async freshMessage() {
      const message = must(
        await world.admin
          .from('messages')
          .insert({ campaign_id: world.campaignId, actor_id: this.wren.id, player_user_id: world.playerA.id, from_gm: true, sender_user_id: world.gm.id, body: 'A cold draught from the east.' })
          .select('id')
          .single(),
      );
      return message.id as string;
    },
    async freshRequest() {
      const row = must(
        await world.admin
          .from('requests')
          .insert({ campaign_id: world.campaignId, requester_id: world.playerA.id, actor_id: this.wren.id, kind: 'describe', direction: 'playerAsks', text: 'Pry the idol loose.' })
          .select()
          .single(),
      );
      return toRequest(row as Record<string, unknown>);
    },
    async freshSheetChange() {
      // Player A asks for a Max HP Wren doesn't have yet, as the Edit screen's Send to the GM does.
      // Always a figure Wren doesn't hold now (an earlier case may have approved one; dice tests can pin Math.random).
      const now = must(await world.admin.from('actors').select('hp_max').eq('id', this.wren.id).single()).hp_max as number | null;
      const made = must(await world.playerA.db.rpc('request_sheet_change', { actor: this.wren.id, field: 'hpMax', label: 'Max HP', to_value: (now ?? 100) + 1 }));
      const found = (await loadSheetChanges(world.playerA.db, world.campaignId, { actorId: this.wren.id })) ?? [];
      const change = found.find((c) => c.id === (made as { id: string }).id);
      if (!change) throw new Error('The sheet change was not made.');
      return change;
    },
    async freshOffer() {
      // Wren's Sell… (a coil of rope, to a stall), answered by the GM with an offer, as the app would.
      const row = must(
        await world.admin
          .from('requests')
          .insert({ campaign_id: world.campaignId, requester_id: world.playerA.id, actor_id: this.wren.id, kind: 'sell', direction: 'playerAsks', text: 'Sell Rope to the stall', prompt: { lineId: crypto.randomUUID(), item: 'Rope', qty: 1, of: 1, buyer: 'A stall' } })
          .select('id')
          .single(),
      );
      const answered = must(await world.gm.db.rpc('answer_request', { request: row.id as string, answer: { kind: 'offer', price: '3 gp', note: '' } }));
      return toRequest(answered as unknown as Record<string, unknown>);
    },
    async freshPurchase() {
      // A real purchase through the commands, as dec3-w11b-buy-undo.test.ts's boughtLantern makes it: Player A asks to
      // buy a lantern for Wren, the GM answers In stock, and Player A's Buy it brings the line in as bought (version 1,
      // with Player A's creating event under the reply's request id). Fresh each time, so it is never touched.
      const as = async <I, T, O>(who: Who, command: Command<I, T, O>, input: I): Promise<O> => {
        const done = await runCommand(registry, person(who).db as unknown as Db, users[who], command, input);
        if (!done.ok) throw new Error(done.message);
        return done.value;
      };
      const reload = async (id: string) => (await loadRequests(world.playerA.db as unknown as Db, world.campaignId))!.find((r) => r.id === id)!;
      const asked = await as('playerA', sendRequest, {
        character: this.wren,
        kind: 'buy',
        text: 'Lantern from the stall',
        prompt: { item: 'Lantern', itemId: null, shop: 'The stall', serviceId: 'buy-gear', price: '10 gp' },
      });
      await as('gm', answerRequest, { request: asked, answer: { kind: 'buy', result: 'inStock', price: '10 gp', note: '' } });
      const carrier = await this.carrier('wren');
      await as('playerA', replyRequest, {
        request: await reload(asked.id),
        accept: true,
        buy: { carrier, item: { libraryEntryId: null, name: 'Lantern', category: 'gear', weightCoin: 30, slots: null, stack: 1 }, cost: '10 gp' },
      });
      return reload(asked.id);
    },
    async freshInn() {
      // A fresh expedition at a place marked Safe whose one lodging the GM shows, open.
      const visit = await this.freshPlace();
      const key = 'lodging:the lantern rest';
      must(
        await world.admin
          .from('places')
          .update({ safety: 'safe', town: { [key]: { name: 'The Lantern Rest', kind: 'lodging', shown: true, open: true } } })
          .eq('id', visit.placeId)
          .select('id'),
      );
      return { key, name: 'The Lantern Rest', town: visit.place!.name };
    },
    async freshTownPart(shown = false) {
      // A Safe town made from a pack, the party there on a fresh expedition; a place one level under it, in the town's
      // list as `place:<id>`, with one piece, hidden or (`shown`) shown to the party (a store row, as the GM's show
      // writes it).
      const { packId } = await this.freshAttachedPack();
      const tag = crypto.randomUUID().slice(0, 8);
      const townId = `fenwick-${tag}`;
      const chapelId = `lantern-chapel-${tag}`;
      const expedition = await this.freshExpedition(world.campaignId);
      const town = must(
        await world.admin
          .from('places')
          .insert({ campaign_id: world.campaignId, name: `Fenwick ${tag}`, pack_id: packId, pack_entry_id: townId, safety: 'safe', town: { [`place:${chapelId}`]: { name: 'The Lantern Chapel', kind: 'other', shown: true, open: true } } })
          .select('id')
          .single(),
      );
      const chapel = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: `The Lantern Chapel ${tag}`, pack_id: packId, pack_entry_id: chapelId, pack_parent_id: townId }).select('id').single());
      const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: world.campaignId, place_id: chapel.id, kind: 'description', body: 'Candles in green glass.' }).select('id').single());
      const visit = must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition.id, group_number: 1, place_id: town.id }).select('id').single());
      if (shown) must(await world.admin.from('town_piece_shows').insert({ campaign_id: world.campaignId, group_place_id: visit.id, piece_id: piece.id, group_number: 1 }).select('id'));
      return { visitId: visit.id as string, pieceId: piece.id as string };
    },
    async freshBookRow(shown = false) {
      // A place made from a pack, its book text one row, the party there on a fresh expedition; the row hidden or
      // (`shown`) shown to the party (a store row, as the GM's show writes it).
      const { packId } = await this.freshAttachedPack();
      const entryId = `eel-mill-${crypto.randomUUID().slice(0, 8)}`;
      const words = { blocks: [{ p: 'Rain drums on a slate roof.' }] };
      const data = { id: entryId, name: 'The Eel Mill', type: 'location', gm: { text: { blocks: [{ id: 'arrive', ...words.blocks[0] }] } } };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: entryId, name: 'The Eel Mill', data }).select('id'));
      const expedition = await this.freshExpedition(world.campaignId);
      const mill = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: `The Eel Mill ${entryId}`, pack_id: packId, pack_entry_id: entryId }).select('id').single());
      must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition.id, group_number: 1, place_id: mill.id }).select('id'));
      if (shown) must(await world.admin.from('place_row_shows').insert({ campaign_id: world.campaignId, place_id: mill.id, group_number: 1, row_id: 'arrive', words, book_order: 1 }).select('id'));
      return { placeId: mill.id as string, group: 1, rowId: 'arrive' };
    },
    async freshRowAhead(ready = false) {
      const { packId } = await this.freshAttachedPack();
      const entryId = `eel-weir-${crypto.randomUUID().slice(0, 8)}`;
      const data = { id: entryId, name: 'The Eel Weir', type: 'location', gm: { text: { blocks: [{ id: 'arrive', p: 'Water combs through the stakes.' }] } } };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: entryId, name: 'The Eel Weir', data }).select('id'));
      if (ready) must(await world.admin.from('place_rows_ahead').insert({ campaign_id: world.campaignId, pack_id: packId, pack_entry_id: entryId, group_number: 1, row_id: 'arrive' }).select('id'));
      return { packId, entryId, group: 1, rowId: 'arrive' };
    },
    async freshMagicRow(shown = false) {
      // A place made from a pack whose treasure has one magic item; its property hidden or (`shown`) shown (store rows,
      // as the GM's show writes them).
      const { packId } = await this.freshAttachedPack();
      const entryId = `slate-loft-${crypto.randomUUID().slice(0, 8)}`;
      const treasure = [{ text: 'A green glass dagger', magicItem: { name: 'Sliver of the Slate Mere', properties: [{ id: 'sl-keen', lead: 'Keen', text: 'Its edge never dulls.' }] } }];
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: entryId, name: 'The Slate Loft', data: { id: entryId, name: 'The Slate Loft', type: 'location', treasure } }).select('id'));
      const loft = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: `The Slate Loft ${entryId}`, pack_id: packId, pack_entry_id: entryId }).select('id').single());
      if (shown) {
        const face = 'A green glass dagger';
        const item = must(
          await world.admin.from('magic_items').insert({ campaign_id: world.campaignId, source: 'place', place_id: loft.id, pack_id: packId, spot: 0, face, name: 'Sliver of the Slate Mere', property_ids: ['sl-keen'] }).select('id').single(),
        );
        must(await world.admin.from('magic_row_shows').insert({ campaign_id: world.campaignId, magic_item_id: item.id, row_id: 'sl-keen', lead: 'Keen', words: 'Its edge never dulls.', face, book_order: 1 }).select('id'));
      }
      return { placeId: loft.id as string, itemKey: '0:thing', rowId: 'sl-keen' };
    },
    async freshPicture(shown = false) {
      // A creature of a pack with its picture kept, and the players' copy uploaded; hidden or (`shown`) shown to the party
      // (a store row, as the GM's show writes it).
      const { packId } = await this.freshAttachedPack();
      const png = () => new Blob(['invented picture'], { type: 'image/png' });
      const data = { id: 'bog-lurker', name: 'Bog lurker', imageId: 'fen-art', imageAlt: 'A pale eye.' };
      must(await world.admin.from('library_entries').upsert({ pack_id: packId, kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data }, { onConflict: 'pack_id,kind,pack_entry_id' }).select('id'));
      must(await world.admin.storage.from(PACK_BUCKET).upload(`${packId}/fen-art`, png()));
      const copy = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'mapView', visibility: 'gm' }).select('id').single()).id as string;
      must(await world.admin.storage.from(BUCKET).upload(`${world.campaignId}/${copy}`, png()));
      if (shown) {
        const show = { campaign_id: world.campaignId, group_number: 1, pack_id: packId, entry_kind: 'statBlock', entry_id: 'bog-lurker', entry_name: 'Bog lurker', asset_id: copy, alt: 'A pale eye.' };
        must(await world.admin.from('picture_shows').insert(show).select('id'));
      }
      return { group: 1, entry: { packId, kind: 'statBlock' as const, entryId: 'bog-lurker' }, copyId: copy };
    },
    async freshSecretRequest() {
      // A day started for group 1, then Wren's own request to Scout ahead (2 points), as send_request would store it.
      const travel = await this.freshTravel();
      const row = must(
        await world.admin
          .from('requests')
          .insert({
            campaign_id: world.campaignId,
            expedition_id: travel.expeditionId,
            group_number: 1,
            requester_id: world.playerA.id,
            actor_id: this.wren.id,
            kind: 'secretActivity',
            direction: 'playerAsks',
            text: 'Scout ahead',
            prompt: { activityId: 'scout', group: 1, actorIds: [], spend: 2 },
          })
          .select()
          .single(),
      );
      return toRequest(row as Record<string, unknown>);
    },
    async freshAsked(who) {
      const expedition = await this.freshExpedition(world.campaignId);
      const prompt = { roll: { save: 'breath' }, modifiers: [], depth: 0, levelsDown: 1 };
      const asked = who === 'each' ? { requester_id: world.playerA.id, actor_id: this.wren.id } : { requester_id: null, actor_id: null };
      const row = must(
        await world.admin
          .from('requests')
          .insert({ campaign_id: world.campaignId, expedition_id: expedition.id, kind: 'escapeRoll', direction: 'gmAsks', prompt, ...asked })
          .select()
          .single(),
      );
      return toRequest(row as Record<string, unknown>);
    },
    async freshTownCampaign() {
      const id = await this.freshCampaign(false);
      must(await world.admin.from('campaigns').update({ mode: 'adventure' }).eq('id', id).select());
      return id;
    },
    async freshCampaign(retired) {
      const made = must(await world.admin.from('campaigns').insert({ name: 'A fresh campaign', created_by: world.gm.id }).select().single());
      must(await world.admin.from('members').insert({ campaign_id: made.id, user_id: world.gm.id, base_role: 'gm' }).select());
      if (retired) must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', made.id).select());
      return made.id as string;
    },
    async carrier(of) {
      if (of === 'stash') {
        const [stash] = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash'));
        return { campaignId: world.campaignId, actorId: null, locationId: stash!.id as string, ownerUserId: null, archived: false };
      }
      const character = of === 'wren' ? this.wren : this.ash;
      return { campaignId: world.campaignId, actorId: character.id, locationId: null, ownerUserId: character.ownerUserId, archived: false };
    },
    async freshFind() {
      // K16b: the GM sends a one-off thing to Player A's character from a fresh place, as the app does (find.give).
      const db = taggedDb(world.gm.db as unknown as Db, { type: 'find.give', level: 'simple', requestId: crypto.randomUUID() }) as unknown as typeof world.gm.db;
      const place = (await this.freshPlace()).placeId!;
      const sent = await db.rpc('give_find', { campaign: world.campaignId, to_actor: world.wrenId, place, things: [{ name: 'A silver hook', qty: 1 }], coins: {}, rows: [] });
      if (sent.error) throw sent.error;
      return sent.data as string;
    },
    async freshCoins(on, coins) {
      // December step 6b: a purse holding exactly this coin; `fallen` is a new character of Player B's who is dead,
      // `archived` a new archived character of Player A's, `pip` a new hireling of theirs, `draft` a new draft of theirs.
      let ref: { campaignId: string; actorId: string | null; locationId: string | null; ownerUserId: string | null; archived: boolean; kind?: string; approval?: string };
      if (on === 'fallen') {
        const fallen = await this.freshCharacter('playerB', 'approved');
        must(await world.admin.from('actors').update({ status: 'dead' }).eq('id', fallen.id).select('id'));
        ref = { campaignId: world.campaignId, actorId: fallen.id, locationId: null, ownerUserId: fallen.ownerUserId, archived: false };
      } else if (on === 'archived') {
        const kept = await this.freshCharacter('playerA', 'approved', true);
        ref = { campaignId: world.campaignId, actorId: kept.id, locationId: null, ownerUserId: kept.ownerUserId, archived: true };
      } else if (on === 'pip') {
        const hireling = { campaign_id: world.campaignId, kind: 'hireling', name: 'Pip the link-boy', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' };
        const pip = must(await world.admin.from('actors').insert(hireling).select('id').single()).id as string;
        ref = { campaignId: world.campaignId, actorId: pip, locationId: null, ownerUserId: world.playerA.id, archived: false, kind: 'hireling' };
      } else if (on === 'draft') {
        const mine = await this.freshCharacter('playerA', 'draft');
        ref = { campaignId: world.campaignId, actorId: mine.id, locationId: null, ownerUserId: mine.ownerUserId, archived: false, approval: mine.approval };
      } else {
        const carrier = await this.carrier(on);
        ref = { campaignId: carrier.campaignId, actorId: carrier.actorId, locationId: carrier.locationId, ownerUserId: carrier.ownerUserId, archived: carrier.archived };
      }
      const purse = ref.actorId ? world.admin.from('purses').update({ coins }).eq('actor_id', ref.actorId) : world.admin.from('purses').update({ coins }).eq('location_id', ref.locationId!);
      expect(must(await purse.select('id'))).toHaveLength(1);
      return ref;
    },
    async freshAddedNote() {
      // PLT10 (#1825): Player A adds coin to Wren's purse, as the app does; the GM's note on it is open.
      const db = taggedDb(world.playerA.db as unknown as Db, { type: 'purse.add', level: 'simple', requestId: crypto.randomUUID() });
      const added = await db.rpc('purse_add', { campaign: world.campaignId, actor: world.wrenId, location: null as unknown as string, coins: { heron: 3 } });
      if (added.error) throw added.error;
      const [note] = (await loadAddedNotes(world.gm.db as unknown as Db, world.campaignId))!.filter((n) => n.playerUserId === world.playerA.id);
      return { campaignId: world.campaignId, playerUserId: note!.playerUserId, through: note!.through };
    },
    async freshArmour(on, picked) {
      const carrier = await this.carrier(on);
      const row = must(
        await world.admin
          .from('inventory_lines')
          .insert({
            campaign_id: world.campaignId,
            actor_id: carrier.actorId,
            location_id: carrier.locationId,
            name: 'Glimmer mail',
            category: 'armour',
            weight_coin: 200,
            stack: 1,
            qty: 1,
            how_got: 'found',
            item_data: { slot: 'armour', armour: { magicBonus: 1, baseArmour: { choose: ['reed-coat', 'bark-vest'] } } },
            base_armour_id: picked ? 'reed-coat' : null,
          })
          .select('id')
          .single(),
      );
      return { id: row.id as string, carrier, baseArmourId: picked ? 'reed-coat' : null };
    },
    async freshLine(on, chargesLeft, conditions = []) {
      const named = on === 'wren' || on === 'ash' || on === 'stash';
      const holder = named ? null : await this.freshCharacter('playerA', on === 'draft' ? 'draft' : 'approved', on === 'archived');
      const carrier = holder ? { campaignId: world.campaignId, actorId: holder.id, locationId: null, ownerUserId: holder.ownerUserId, archived: holder.archived } : await this.carrier(on as 'wren' | 'ash' | 'stash');
      const row = must(
        await world.admin
          .from('inventory_lines')
          .insert({ campaign_id: world.campaignId, actor_id: carrier.actorId, location_id: carrier.locationId, name: 'Sling stones', category: 'gear', weight_coin: 1, stack: 20, qty: 3, how_got: 'found', charges_left: chargesLeft ?? null, conditions })
          .select('id')
          .single(),
      );
      // Nothing can be put on a dead character (#1870), so it dies with the thing on it: a plain write, which moves nothing.
      const since = on === 'dead' ? { status: 'dead' } : on === 'down' ? { hp_max: 6, hp_current: 0 } : null;
      if (holder && since) must(await world.admin.from('actors').update(since).eq('id', holder.id).select('id'));
      return { id: row.id as string, carrier };
    },
    async marching(state = {}) {
      const locked = state.locked ?? false;
      const playersReorder = state.playersReorder ?? true;
      // The setting, then a preset to use (made once), then the stored lock (the GM's old function: only the GM
      // writes it; since B11 it stops nobody, which the "locked before the lock went" cases prove on the database).
      const campaign = must(await world.admin.from('campaigns').select('settings').eq('id', world.campaignId).single());
      const settings = { ...((campaign.settings as Record<string, unknown> | null) ?? {}), playersReorderMarching: playersReorder };
      must(await world.admin.from('campaigns').update({ settings }).eq('id', world.campaignId).select('id'));
      const read = async () =>
        toMarchingOrder(must(await world.admin.from('marching_orders').select('*').eq('campaign_id', world.campaignId).eq('group_number', 1).single()));
      if (!(await read()).presets.some((p) => p.name === 'Tunnel')) {
        if ((await read()).locked) must(await world.gm.db.rpc('lock_marching_order', { campaign: world.campaignId, lock_it: false }));
        must(await world.gm.db.rpc('set_marching_order', { campaign: world.campaignId, new_rows: [[world.ashId], [world.wrenId]] }));
        must(await world.gm.db.rpc('save_marching_preset', { campaign: world.campaignId, preset_name: 'Tunnel' }));
      }
      // Never in the preset's order, so using it always changes something; and the move is to Ash first, so it does too.
      const ashFirst = [[world.ashId], [world.wrenId]];
      if (JSON.stringify((await read()).rows) === JSON.stringify(ashFirst)) {
        must(await world.gm.db.rpc('set_marching_order', { campaign: world.campaignId, new_rows: [[world.wrenId], [world.ashId]] }));
      }
      if ((await read()).locked !== locked) must(await world.gm.db.rpc('lock_marching_order', { campaign: world.campaignId, lock_it: locked }));
      return { target: { campaignId: world.campaignId, group: 1, playersReorder }, order: await read(), rows: ashFirst };
    },
    async party(state) {
      // The GM's own functions: Wren split off into a group of their own, or every group joined back into the party.
      const at = async () =>
        Number(must(await world.admin.from('party_group_members').select('group_number').eq('actor_id', world.wrenId).single()).group_number);
      if (state === 'split' && (await at()) === 1) must(await world.gm.db.rpc('choose_party_group', { actor: world.wrenId, to_group: null }));
      if (state === 'together') {
        const groups = must(await world.admin.from('party_group_members').select('group_number').eq('campaign_id', world.campaignId)) as { group_number: number }[];
        for (const n of new Set(groups.map((g) => g.group_number).filter((n) => n !== 1))) {
          must(await world.gm.db.rpc('join_party_groups', { campaign: world.campaignId, from_group: n, into_group: 1 }));
        }
      }
      return at();
    },
    async freshStatus(on, levels = false, timed = false, secretName) {
      const actor = on === 'wren' ? this.wren : this.ash;
      if (secretName) {
        // KG-2: a status from the invented secret condition "Fen lure" (players see "Restless"), its truth in the GM's
        // table; with its name shown, nothing is hidden, so the row carries the truth and the condition's id.
        const shown = secretName === 'shown';
        const row = { campaign_id: world.campaignId, actor_id: actor.id, source: 'condition', name: shown ? 'Fen lure' : 'Restless', condition_id: shown ? 'fen-lure' : null, ...(levels ? { levels: [{ id: 'uneasy', name: 'Uneasy' }, { id: 'drawn', name: 'Drawn to the water' }], level: 0 } : {}) };
        const status = must(await world.admin.from('character_statuses').insert(row).select().single());
        must(
          await world.admin
            .from('status_hidden_parts')
            .insert({ id: status.id, campaign_id: world.campaignId, condition_id: 'fen-lure', name: 'Fen lure', players_name: 'Restless', parts: ['name'], shown: shown ? ['name'] : [] })
            .select(),
        );
        return toCharacterStatus(status);
      }
      const levelled = { name: 'Dazed', condition_id: 'dazed', source: 'condition', levels: [{ id: 'dazed', name: 'Dazed' }, { id: 'reeling', name: 'Reeling' }, { id: 'out-cold', name: 'Out cold' }], level: 0 };
      const row = { campaign_id: world.campaignId, actor_id: actor.id, ...(levels ? levelled : { name: 'Muddy boots' }) };
      if (timed) {
        // Timed: 3 turns left of 3 from the clock's now (the GM's stepper changes it).
        const now = Number((await world.admin.from('campaign_clocks').select('seconds').eq('campaign_id', world.campaignId).maybeSingle()).data?.seconds ?? 0);
        const clock = { ends_at: now + 1800, total_seconds: 1800, unit: 'turn', started_at: now };
        return toCharacterStatus(must(await world.admin.from('character_statuses').insert({ ...row, ...clock }).select().single()));
      }
      return toCharacterStatus(must(await world.admin.from('character_statuses').insert(row).select().single()));
    },
    async freshPins(on) {
      // Two fresh trait pins, the list replaced by them so the 24-pin limit is never met (row P2's moves).
      const keys = [`Fen sight ${crypto.randomUUID().slice(0, 8)}`, `Horn charge ${crypto.randomUUID().slice(0, 8)}`];
      const actorId = on === 'wren' ? world.wrenId : world.ashId;
      must(
        await world.admin
          .from('character_play')
          .upsert({ actor_id: actorId, campaign_id: world.campaignId, pins: keys.map((key) => ({ kind: 'trait', key })) })
          .select('actor_id'),
      );
      return keys;
    },
    async freshReadySpell(on, cast = false) {
      const spell = `mire-lamp-${crypto.randomUUID()}`;
      const actorId = on === 'wren' ? world.wrenId : world.ashId;
      must(
        await world.admin
          .from('character_play')
          .upsert({ actor_id: actorId, campaign_id: world.campaignId, prepared: [{ spell, level: 1 }], chosen: null, spells_cast: cast ? { [`1:${spell}`]: 1 } : {} })
          .select('actor_id'),
      );
      return { spell, level: 1 };
    },
    async freshSpellBook() {
      const character = await this.freshCharacter('playerA', 'approved');
      must(await world.admin.from('actors').update({ spell_book: ['glimmer'] }).eq('id', character.id).select('id'));
      const book = must(await world.admin.from('spell_books').select('id').eq('actor_id', character.id).single());
      return { character, bookId: book.id as string, spell: 'glimmer' };
    },
    async freshSpellCopy() {
      const { character, bookId } = await this.freshSpellBook();
      const scroll = { campaign_id: world.campaignId, actor_id: character.id, name: 'Reed scroll', category: 'scroll', qty: 1, how_got: 'found', item_data: { spells: ['reed-hum'] } };
      const line = must(await world.admin.from('inventory_lines').insert(scroll).select('id').single());
      return { character, bookId, lineId: line.id as string, spell: 'reed-hum', copied: true };
    },
    async freshLight(on, holder = false) {
      const carrier = await this.carrier(on);
      const line = must(
        await world.admin
          .from('inventory_lines')
          .insert({ campaign_id: world.campaignId, actor_id: carrier.actorId, name: holder ? 'Reed lamp' : 'Glow-moss', category: 'light', qty: 1, how_got: 'found', item_data: { lightTypeId: holder ? 'reed-lamp' : 'glow-moss' } })
          .select('id')
          .single(),
      ).id as string;
      if (holder) {
        // A flask of fen oil from setting rules (a carried-over copy: it keeps its pack and its id there).
        const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen lights' }).select('id').single()).id;
        must(
          await world.admin
            .from('inventory_lines')
            .insert({ campaign_id: world.campaignId, actor_id: carrier.actorId, name: 'Fen oil', category: 'light', qty: 1, how_got: 'found', source_pack_id: pack, source_entry_id: 'fen-oil' })
            .select('id'),
        );
      }
      const long = 60 * 60 * 24 * 365;
      must(
        await world.admin
          .from('character_lights')
          .update({
            line_id: line,
            type_id: holder ? 'reed-lamp' : 'glow-moss',
            name: holder ? 'Reed lamp' : 'Glow-moss',
            lit_at: 0,
            burn_seconds: holder ? long : null,
            full_seconds: holder ? long : null,
            warn_seconds: null,
            left_seconds: null,
            consumed: false,
            fuel_item: holder ? 'fen-oil' : null,
            keep_lit: false,
            out_at: null,
          })
          .eq('actor_id', carrier.actorId!)
          .select('id'),
      );
      return line;
    },
    async freshPlayersCampaign() {
      const campaignId = await this.freshCampaign(false);
      must(
        await world.admin
          .from('members')
          .insert([
            { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
            { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
          ])
          .select(),
      );
      return campaignId;
    },
    async freshCaller() {
      const campaignId = await this.freshPlayersCampaign();
      const pc = (name: string, owner: 'playerA' | 'playerB') => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: person(owner).id, approval: 'approved', status: 'active' });
      const [caller, other] = must(await world.admin.from('actors').insert([pc('Wenna Rook', 'playerA'), pc('Tam of the Reeds', 'playerB')]).select());
      must(await world.admin.from('campaigns').update({ settings: { caller: caller!.id } }).eq('id', campaignId).select());
      return { caller: toCharacterRef(caller!), other: toCharacterRef(other!) };
    },
    async freshInTown() {
      // #2245: an expedition that ended in a town, whose yard the GM opened the eye of.
      const { caller, other } = await this.freshCaller();
      const { campaignId } = caller;
      const yard = { name: 'The Tar Yard', kind: 'other', shown: true, open: true };
      const market = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', safety: 'safe', town: { yard } }).select('id').single()).id as string;
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
      must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: market }).select('id'));
      must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
      return { campaignId, wren: caller, ash: other };
    },
    async freshArrival() {
      // #2252: the party just came to a town of a pack that has its art, and the players' copy of it is uploaded.
      const { campaignId } = (await this.freshCaller()).caller;
      const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: campaignId, name: 'The lamp quay', kind: 'homebrew' }).select('id').single()).id as string;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, priority: 100 }).select('id'));
      const data = { id: 'quay', name: 'Lamp Quay', settlement: { size: 'Village', arrival: 'quay-art' } };
      must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: 'quay', name: 'Lamp Quay', data }).select('id'));
      const png = () => new Blob(['invented picture'], { type: 'image/png' });
      must(await world.admin.storage.from(PACK_BUCKET).upload(`${packId}/quay-art`, png()));
      const copyId = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'mapView', visibility: 'gm' }).select('id').single()).id as string;
      must(await world.admin.storage.from(BUCKET).upload(`${campaignId}/${copyId}`, png()));
      const quay = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Lamp Quay', pack_id: packId, pack_entry_id: 'quay', settlement: { size: 'Village' } }).select('id').single()).id as string;
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
      must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: quay }).select('id'));
      const scene = (await world.gm.db.rpc('scene_for_gm' as never, { campaign: campaignId } as never)).data as { parts: { town: { arrival: { id: string } } } } | null;
      return { campaignId, arrivalId: scene!.parts.town.arrival.id, copyId };
    },
    async freshShopPurchase(buyer) {
      // #2259: the party in a town of a pack whose setting has one general shop with a feather in it.
      const { caller: wren, other: ash } = await this.freshCaller();
      const { campaignId } = wren;
      const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: campaignId, name: 'The feather stall', kind: 'homebrew' }).select('id').single()).id as string;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, priority: 100 }).select('id'));
      const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
      const rules = { currency: [{ key: 'heron', valueInBase: 1 }], settlement: { services: [{ id: 'general', name: 'General goods', kind: 'buy' }] } };
      must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules', rules), entry('item', 'feather', { category: 'gear', value: { heron: 0 }, availability: { chance: 'always' } }), entry('location', 'market', {})]).select('id'));
      const market = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
      must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: market }).select('id'));
      return { buyer: { wren, ash }[buyer], key: 'service:general', trade: 'goods', make: '', ref: 'feather', count: 1, price: { heron: 0 } };
    },
    async freshShopAsking(of) {
      // #2261: that feather, which the GM took out of stock.
      const { buyer, key, trade, make, ref, count } = await this.freshShopPurchase(of);
      const { campaignId } = buyer;
      const town = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'market').single()).id as string;
      const gm = taggedDb(world.gm.db as unknown as Db, { type: 'shop.setStock', level: 'simple', requestId: crypto.randomUUID() }) as unknown as typeof world.gm.db;
      must(await gm.rpc('set_in_town_shop', { campaign: campaignId, town, shop: 'service:general', what: 'stock', value: false, trade: 'goods', make: '', item: 'feather' }));
      return { buyer, key, trade, make, ref, count };
    },
    async freshShopAsk(of, offered) {
      // #2261: asked for by its character's player, and answered by the GM.
      const { buyer, key, trade, make, ref, count } = await this.freshShopAsking(of);
      const as = (person: typeof world.gm, type: string) => taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId: crypto.randomUUID() }) as unknown as typeof world.gm.db;
      const id = must(await as(of === 'wren' ? world.playerA : world.playerB, 'shop.ask').rpc('ask_in_town_shop', { campaign: buyer.campaignId, actor: buyer.id, entry_key: key, trade, make, ref, how_many: count }));
      if (offered) must(await as(world.gm, 'shop.answer').rpc('answer_shop_ask', { ask: id, price: { heron: 0 }, days: 0 }));
      return { id, campaignId: buyer.campaignId, actorId: buyer.id, ownerUserId: buyer.ownerUserId, version: offered ? 2 : 1 };
    },
    async freshSale(of, priced) {
      // #2263: a cup in that town, whose general shop pays half of a thing's price.
      const { buyer: seller, key } = await this.freshShopPurchase(of);
      const { campaignId } = seller;
      const town = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'market').single()).id as string;
      const gm = taggedDb(world.gm.db as unknown as Db, { type: 'shop.setBuying', level: 'simple', requestId: crypto.randomUUID() }) as unknown as typeof world.gm.db;
      must(await gm.rpc('set_in_town_shop', { campaign: campaignId, town, shop: 'service:general', what: 'share', value: 50 }));
      const cup = { campaign_id: campaignId, actor_id: seller.id, name: 'Tin cup', category: 'gear', qty: 1, how_got: 'found', item_data: priced ? { madeValue: { heron: 4 } } : {} };
      const lineId = must(await world.admin.from('inventory_lines').insert(cup).select('id').single()).id as string;
      return { seller, key, lineId, count: 1, price: { heron: 2 } };
    },
    async freshSaleAsk(of, offered) {
      // #2263: offered by its character's player, and answered by the GM.
      const { seller, key, lineId } = await this.freshSale(of, false);
      const as = (person: typeof world.gm, type: string) => taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId: crypto.randomUUID() }) as unknown as typeof world.gm.db;
      const id = must(await as(of === 'wren' ? world.playerA : world.playerB, 'shop.askSale').rpc('ask_town_shop_to_buy', { campaign: seller.campaignId, actor: seller.id, entry_key: key, line: lineId, how_many: 1 }));
      if (offered) must(await as(world.gm, 'shop.answerSale').rpc('answer_shop_sale', { ask: id, price: { heron: 1 } }));
      return { id, campaignId: seller.campaignId, actorId: seller.id, ownerUserId: seller.ownerUserId, version: offered ? 2 : 1 };
    },
    async freshServiceAsking(of) {
      // #2680: the party in a town of a pack whose setting has one common service, with no one price.
      const { caller: wren, other: ash } = await this.freshCaller();
      const { campaignId } = wren;
      const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: campaignId, name: 'The bone teller', kind: 'homebrew' }).select('id').single()).id as string;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, priority: 100 }).select('id'));
      const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
      const rules = { currency: [{ key: 'heron', valueInBase: 1 }], settlement: { services: [{ id: 'teller', name: 'Bone teller', kind: 'identify' }] } };
      must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules', rules), entry('location', 'market', {})]).select('id'));
      const market = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
      must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: market }).select('id'));
      return { buyer: { wren, ash }[of], key: 'service:teller', ref: 'service:teller' };
    },
    async freshServiceAsk(of, offered) {
      // #2680: asked for by its character's player, and answered by the GM.
      const { buyer, key } = await this.freshServiceAsking(of);
      const as = (person: typeof world.gm, type: string) => taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId: crypto.randomUUID() }) as unknown as typeof world.gm.db;
      const id = must(await as(of === 'wren' ? world.playerA : world.playerB, 'service.ask').rpc('ask_town_service', { campaign: buyer.campaignId, actor: buyer.id, entry_key: key, ref: key }));
      if (offered) must(await as(world.gm, 'service.answer').rpc('answer_service_ask', { ask: id, price: { heron: 0 } }));
      return { id, campaignId: buyer.campaignId, actorId: buyer.id, ownerUserId: buyer.ownerUserId, version: offered ? 2 : 1 };
    },
    async freshCoinChange(of) {
      // #2266: the party in a town of a pack whose setting has a money changer, each of the two with ten bits.
      const { caller: wren, other: ash } = await this.freshCaller();
      const { campaignId } = wren;
      const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: campaignId, name: 'The scales', kind: 'homebrew' }).select('id').single()).id as string;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, priority: 100 }).select('id'));
      const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
      const rules = { currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }], betweenAdventures: { coinChanging: true }, settlement: { services: [{ id: 'scales', name: 'The scales', kind: 'change' }] } };
      must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules', rules), entry('location', 'market', {})]).select('id'));
      const townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
      must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
      must(await world.admin.from('purses').update({ coins: { bit: 10 } }).in('actor_id', [wren.id, ash.id]).select('id'));
      return { town: { campaignId, townId, shop: 'service:scales' }, change: { who: { wren, ash }[of], key: 'service:scales', from: 'bit', count: 10, into: 'heron', seen: { fee: {}, get: { heron: 1 } } } };
    },
    async freshStoredCoins(of, fee) {
      // #2268: that town with a place to store coins, and ten bits of theirs in it.
      const { town, change } = await this.freshCoinChange(of);
      const { campaignId, townId } = town;
      const { pack_id: packId } = must(await world.admin.from('places').select('pack_id').eq('id', townId).single());
      const rules = must(await world.admin.from('library_entries').select('id, data').eq('pack_id', packId!).eq('kind', 'rulesSet').single());
      const storedPlaces = [{ name: 'The strongbox', kind: 'bank', ...(fee ? { fee: { share: 10, unit: 'percent' } } : {}) }];
      must(await world.admin.from('library_entries').update({ data: { ...(rules.data as object), downtime: { storedPlaces } } }).eq('id', rules.id).select('id'));
      must(await world.admin.from('town_deposits').insert({ campaign_id: campaignId, actor_id: change.who.id, town_id: townId, coin: 'bit', count: 10, count_left: 10, stored_seconds: 0 }).select('id'));
      return { who: change.who, key: change.key, coin: 'bit', count: 10, seen: { bit: 1 } };
    },
    async freshStoredRequest(of) {
      const { who, coin, count } = await this.freshStoredCoins(of, true);
      const { town_id } = must(await world.admin.from('town_deposits').select('town_id').eq('actor_id', who.id).single());
      const id = must(await world.admin.from('town_coin_asks').insert({ campaign_id: who.campaignId, actor_id: who.id, town_id, coin, count, asked_seconds: 0 }).select('id').single()).id as string;
      return { id, campaignId: who.campaignId, ownerUserId: who.ownerUserId };
    },
    async freshAtInn(buyer, row) {
      // #2269: an expedition that ended in a town, and both in its inn, where a bunk and a stew cost nothing.
      const { caller: wren, other: ash } = await this.freshCaller();
      const { campaignId } = wren;
      const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: campaignId, name: 'The feather inn', kind: 'homebrew' }).select('id').single()).id as string;
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, priority: 100 }).select('id'));
      const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
      const services = [{ id: 'bunk', name: 'A bunk', price: { heron: 0 }, innList: 'lodging', sleeps: 2 }, { id: 'stew', name: 'Eel stew', price: { heron: 0 } }, { id: 'mend', name: 'A page mended', price: { heron: 0 }, onItem: true }];
      must(await world.admin.from('library_entries').insert([
        // And a common service of the setting, for #2264.
        // And a way of living, for #2275.
        entry('rulesSet', 'rules', {
          currency: [{ key: 'heron', valueInBase: 1 }], settlement: { services: [{ id: 'teller', name: 'Bone teller', kind: 'identify', price: { heron: 0 } }] },
          downtime: { lifestyles: [{ name: 'Modest', rate: { heron: 0 } }] },
        }),
        entry('location', 'market', {}), entry('location', 'rest', { parentId: 'market', offers: 'lodging' }), entry('shop', 'host', { locationId: 'rest', services }),
      ]).select('id'));
      const town = { 'place:rest': { name: 'rest', kind: 'other', shown: true, open: true } };
      const market = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town }).select('id').single()).id as string;
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
      must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: market }).select('id'));
      must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
      for (const who of [wren, ash]) must(await world.admin.from('character_settlements').insert({ campaign_id: campaignId, actor_id: who.id, place_id: market, expedition_id: trip, spot: 'place:rest', arrived_seconds: 0 }).select('id'));
      const at = row === 'teller' ? { key: 'service:teller', ref: 'service:teller' } : { key: 'place:rest', ref: `service:host:${row}` };
      return { buyer: { wren, ash }[buyer], ...at, price: { heron: 0 } };
    },
    async freshSharedRoom(who, shared) {
      // #2270: that bunk, taken by one of the two; the other shares it, or could.
      const { buyer: payer, key: inn, ref: room } = await this.freshAtInn(who, 'bunk');
      const { campaignId } = payer;
      const stands = must(await world.admin.from('character_settlements').select('actor_id, place_id').eq('campaign_id', campaignId)) as { actor_id: string; place_id: string }[];
      const taken = { campaign_id: campaignId, actor_id: payer.id, town_id: stands[0]!.place_id, inn, room, name: 'A bunk', price: { heron: 0 }, pay: 'byDay', taken_seconds: 0 };
      const roomId = must(await world.admin.from('town_rooms').insert(taken).select('id').single()).id as string;
      const sharer = { id: stands.find((s) => s.actor_id !== payer.id)!.actor_id, campaignId, ownerUserId: who === 'wren' ? world.playerB.id : world.playerA.id };
      if (shared) must(await world.admin.from('town_room_shares').insert({ campaign_id: campaignId, room_id: roomId, actor_id: sharer.id, began_seconds: 0 }).select('id'));
      return { payer, sharer, roomId };
    },
    async freshDueNight(who) {
      // #2271: a night of that bunk, not paid at dawn.
      const { payer, roomId } = await this.freshSharedRoom(who, false);
      must(await world.admin.from('town_nights').insert({ campaign_id: payer.campaignId, room_id: roomId, actor_id: payer.id, at_seconds: 0, what: 'due', price: { heron: 0 } }).select('id'));
      return { buyer: payer, price: { heron: 0 }, roomId };
    },
    async freshDueDay(who) {
      // #2275: a day of living in that town, not paid at dawn.
      const { payer, roomId } = await this.freshSharedRoom(who, false);
      const { town_id } = must(await world.admin.from('town_rooms').select('town_id').eq('id', roomId).single());
      must(await world.admin.from('lifestyle_days').insert({ campaign_id: payer.campaignId, actor_id: payer.id, town_id, way: 'modest', name: 'Modest', at_seconds: 0, what: 'due', price: { heron: 0 } }).select('id'));
      return { buyer: payer, price: { heron: 0 } };
    },
    async freshRest(who) {
      // #2273: a full day of rest in that town, under way.
      const { payer, roomId } = await this.freshSharedRoom(who, false);
      const { town_id } = must(await world.admin.from('town_rooms').select('town_id').eq('id', roomId).single());
      const rest = { campaign_id: payer.campaignId, actor_id: payer.id, town_id, kind: 'day', began_seconds: 0, ends_seconds: 5 * 24 * 3600 };
      return { campaignId: payer.campaignId, restId: must(await world.admin.from('town_rests').insert(rest).select('id').single()).id as string };
    },
    async freshWaking(who) {
      // #2274: a night in that town is over, and the character has a wound.
      const { campaignId: campaign_id, restId } = await this.freshRest(who);
      const { actor_id, town_id } = must(await world.admin.from('town_rests').select('actor_id, town_id').eq('id', restId).single());
      const { owner_user_id } = must(await world.admin.from('actors').update({ hp_current: 1, hp_max: 6 }).eq('id', actor_id).select('owner_user_id').single());
      const gain = { campaign_id, rest_id: restId, actor_id, town_id, at_seconds: 0, what: 'night', heal: 1 };
      return { guest: { id: actor_id, campaignId: campaign_id, ownerUserId: owner_user_id }, gainId: must(await world.admin.from('town_rest_gains').insert(gain).select('id').single()).id as string };
    },
    async freshRoomLeft(who) {
      // #2272: that bunk's payer left with an expedition, and its question is open.
      const { payer, roomId } = await this.freshSharedRoom(who, false);
      const { town_id } = must(await world.admin.from('town_rooms').select('town_id').eq('id', roomId).single());
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: payer.campaignId, mode: 'wilderness' }).select('id').single()).id as string;
      const question = { campaign_id: payer.campaignId, expedition_id: trip, actor_id: payer.id, town_id, room_id: roomId, left_seconds: 0 };
      return { guest: payer, questionId: must(await world.admin.from('town_leavings').insert(question).select('id').single()).id as string, nights: 0, price: { heron: 0 } };
    },
    async freshItemToLeave(of) {
      // #2265: a torn map in that person's pack, at the inn where a page is mended for nothing.
      const at = await this.freshAtInn(of, 'mend');
      const map = { campaign_id: at.buyer.campaignId, actor_id: at.buyer.id, name: 'Torn map', category: 'gear', stack: 1, qty: 1, how_got: 'found' };
      return { ...at, line: { id: must(await world.admin.from('inventory_lines').insert(map).select('id').single()).id as string } };
    },
    async freshLeftItem(of) {
      // #2265: left there by the GM, who says that it is ready.
      const ask = await this.freshItemToLeave(of);
      const gm = (type: string) => taggedDb(world.gm.db as unknown as Db, { type, level: 'simple', requestId: crypto.randomUUID() }) as unknown as typeof world.gm.db;
      const { campaignId, ownerUserId } = ask.buyer;
      const id = must(await gm('service.leaveItem').rpc('leave_at_town_service', { campaign: campaignId, actor: ask.buyer.id, entry_key: ask.key, ref: ask.ref, line: ask.line.id, seen_price: ask.price }));
      must(await gm('service.setReady').rpc('set_left_item', { item: id, days: 0, answer: '' }));
      return { id, campaignId, ownerUserId };
    },
    async freshSceneVote(over) {
      // #1660: written as a call would leave it, with its time already over when asked, so no case waits.
      const { caller } = await this.freshCaller();
      const endsAt = new Date(Date.now() + (over ? -60_000 : 180_000)).toISOString();
      const id = must(await world.admin.from('scene_votes').insert({ campaign_id: caller.campaignId, called_by: world.playerA.id, ends_at: endsAt }).select('id').single()).id as string;
      const ballot = (player: string, choice: string | null) => ({ vote_id: id, campaign_id: caller.campaignId, player_user_id: player, choice });
      must(await world.admin.from('scene_ballots').insert([ballot(world.playerA.id, 'yay'), ballot(world.playerB.id, null)]).select('id'));
      return { id, campaignId: caller.campaignId };
    },
    async freshTimer(state) {
      // #1666: written as the GM's commands leave it.
      const { caller } = await this.freshCaller();
      const clock = { none: {}, running: { ends_at: new Date(Date.now() + 300_000).toISOString() }, paused: { paused_seconds: 90 } }[state];
      must(await world.admin.from('campaign_timers').insert({ campaign_id: caller.campaignId, ...clock }).select('id'));
      return caller.campaignId;
    },
    async freshSceneSuggestion() {
      // #1661: Player B's own, sent as the app sends it, so it is with the caller.
      const { caller, other } = await this.freshCaller();
      const sent = await world.playerB.db.rpc('send_scene_suggestion', { actor: other.id, what: { kind: 'wait', wait: 'dusk' } });
      if (sent.error) throw sent.error;
      return { id: (sent.data as { id: string }).id, campaignId: caller.campaignId, caller };
    },
    async freshCharacterSwitch() {
      // #1827: Player A plays the caller's character on an expedition, and asks for a second one of theirs.
      const { caller } = await this.freshCaller();
      const { campaignId } = caller;
      const second = { campaign_id: campaignId, kind: 'pc', name: 'Moss the Ferrier', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active' };
      const moss = must(await world.admin.from('actors').insert(second).select('id').single()).id as string;
      must(await world.admin.from('members').update({ active_actor_id: caller.id }).eq('campaign_id', campaignId).eq('user_id', world.playerA.id).select('id'));
      await this.freshExpedition(campaignId);
      const asked = await world.playerA.db.rpc('switch_character', { campaign: campaignId, actor: moss });
      if (asked.error) throw asked.error;
      const [request] = (await loadCharacterSwitches(world.playerA.db as unknown as Db, campaignId)) ?? [];
      return request!;
    },
    async freshWeather(rolledBy) {
      const campaignId = await this.freshPlayersCampaign();
      must(await world.admin.from('campaigns').update({ settings: { weatherRolledBy: rolledBy } }).eq('id', campaignId).select());
      // Invented setting rules: weather on a d6 table, its first rows wet.
      weatherPack ??= await (async () => {
        const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen weather' }).select('id').single()).id as string;
        must(
          await world.admin
            .from('library_entries')
            .insert([
              { pack_id: pack, kind: 'rulesSet', pack_entry_id: 'fen-weather', name: 'Fen weather', data: { id: 'fen-weather', name: 'Fen weather', weather: { tables: { any: 'fen-sky' }, tags: { wet: { name: 'Wet', note: 'Fires are hard to light' } } } } },
              { pack_id: pack, kind: 'table', pack_entry_id: 'fen-sky', name: 'Fen sky', data: { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 3, result: 'Drizzle', tags: ['wet'] }, { min: 4, max: 6, result: 'Clear skies' }] } },
            ])
            .select('id'),
        );
        return pack;
      })();
      must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: weatherPack, option_choices: {}, priority: 1 }).select());
      // A day-by-day expedition: the rules set's weather is rolled on those (a player enters only the step under way).
      const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select().single());
      return { campaignId, expeditionId: expedition.id as string, tableId: 'fen-sky' };
    },
    async freshWeatherRoll() {
      const { campaignId, expeditionId, tableId } = await this.freshWeather('players');
      return toWeatherRoll(
        must(await world.admin.from('weather_rolls').insert({ campaign_id: campaignId, expedition_id: expeditionId, period: 0, table_id: tableId, roll: '2', result: '—' }).select().single()),
      );
    },
    async freshCompanyInvitation() {
      const companyId = await this.freshCompany();
      const character = await this.freshCharacter('playerA', 'approved');
      return must(
        await world.admin
          .from('company_invitations')
          .insert({ campaign_id: world.campaignId, company_id: companyId, actor_id: character.id, kind: 'invite', created_by: world.gm.id })
          .select('id')
          .single(),
      ).id as string;
    },
    async freshContainer(on) {
      const carrier = await this.carrier(on);
      const sack = must(
        await world.admin
          .from('inventory_lines')
          .insert({ campaign_id: world.campaignId, actor_id: carrier.actorId, name: 'Sack', category: 'gear', qty: 1, how_got: 'found', item_data: { container: { capacityCoin: 200 } } })
          .select('id')
          .single(),
      );
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: world.campaignId, actor_id: carrier.actorId, name: 'Chalk', category: 'gear', qty: 1, how_got: 'found', container_line_id: sack.id });
      return { id: sack.id as string, carrier };
    },
    async freshNote(by) {
      const row = must(await person(by).db.from('notes').insert({ campaign_id: world.campaignId, text: 'A fresh note' }).select().single());
      return { id: row.id as string, campaignId: world.campaignId, authorUserId: person(by).id };
    },
    async freshInvite() {
      const row = must(await world.admin.from('invites').insert({ campaign_id: world.campaignId }).select().single());
      return { id: row.id, code: row.code };
    },
  };
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the signed-in person', () => {
  it("loads each person's role in each campaign", () => {
    expect(users.gm.roles[world.campaignId]).toBe('gm');
    expect(users.playerA.roles[world.campaignId]).toBe('player');
    expect(users.outsider.roles[world.campaignId]).toBeUndefined();
  });
});

describe('the app and the database agree', () => {
  it.each(permissionCases.map((c) => [c.says, c] as const))('%s', async (_says, c) => {
    const { target, run } = await c.prepare(cases);
    // Loaded again: a case may have just made a campaign this person runs.
    const user = await loadCurrentUser(person(c.who).db as unknown as Db);
    if (!user) throw new Error(`${c.who} isn't signed in`);
    expect(registry.can(user, c.commandName, target)).toBe(c.allowed);
    // Run it for real, skipping the app's check, so the database's rules decide. Tagged like runCommand does,
    // so its events can be found.
    const requestId = crypto.randomUUID();
    const db = taggedDb(person(c.who).db as unknown as Db, { type: c.commandName, level: 'simple', requestId });
    const result = await run(db, user);
    expect(result.ok, result.ok ? 'the database allowed it' : `the database refused: ${result.message}`).toBe(c.allowed);
    // A refusal must come from the access rules, not from some other error that would hide a broken command.
    if (!result.ok) expect(result.reason, result.message).toBe('not-allowed');

    // Everything allowed is logged under the command's name, but for the rests in a night's end, which the database names
    // itself (#1804); nothing refused is logged at all.
    const logged = must(await world.admin.from('events').select('type').eq('request_id', requestId)) as { type: string }[];
    if (!c.allowed) expect(logged).toEqual([]);
    else if (!UNLOGGED.has(c.commandName) && !c.changesNothing) {
      expect(logged.length, 'no event was written').toBeGreaterThan(0);
      expect([...new Set(logged.map((e) => e.type))].sort()).toEqual(c.commandName === 'night.end' ? ['night.end', 'night.rested'] : [c.commandName]);
    }
    // What the Log then offers this person to undo, the database accepts, and so for the line of that Undo (#2152).
    if (c.allowed && (c.who === 'gm' || c.who.startsWith('player'))) expect(await refusedUndos(c.who, requestId)).toEqual([]);
  });
});
