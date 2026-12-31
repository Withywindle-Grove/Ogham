// A level with the roll and the language of #2569, part 1, on the real database: public.confirm_level needed no change
// for them (supabase/migrations/20261222130000_fix_1356_confirm_level_checks.sql), and this holds it to that. Test
// database only; invented names. In plain words:
//   1. The rolled sign joins the character's own, and the language stands in its field; a sign rolled again stays in the
//      record alone.
//   2. The record keeps the rows tapped, so an undone level can open with them again.
//   3. The Undo takes both back: the signs and the languages stand as before.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { confirmLevel, type LevellingCharacter } from '../../src/modules/characters/levelUpData.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaign: string;
let wren: LevellingCharacter;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

beforeAll(async () => {
  world = await buildWorld();
  campaign = must(await world.admin.from('campaigns').insert({ name: 'The Heron Fen', created_by: world.gm.id, mode: 'downtime' }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  const row = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: campaign,
        kind: 'pc',
        name: 'Wren',
        owner_type: 'user',
        owner_user_id: world.playerA.id,
        approval: 'approved',
        status: 'active',
        level: 3,
        classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }],
        hp_max: 12,
        hp_current: 12,
        fields: { languages: 'Common, Eelish' },
        spell_book: ['cold-wick'],
      })
      .select('id')
      .single(),
  );
  wren = { id: row.id as string, campaignId: campaign, ownerUserId: world.playerA.id };
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const sheet = async () => must(await world.admin.from('actors').select('level, spell_book, fields').eq('id', wren.id).single());

// Purpose (#2569): the owner's level writes the new sign and the language, the record keeps the rows, and the owner's
// Undo puts the sheet back as it stood.
it('writes the rolled sign and the language, keeps the roll, and the Undo takes both back', async () => {
  const before = await sheet();
  const roll = { steps: [{ table: 'new-sign', row: '7–8' }, { table: 'bright-signs', row: '3' }], spells: ['marsh-door'], added: ['marsh-door'] };
  await as(world.playerA, confirmLevel, {
    character: wren,
    classIndex: 0,
    level: 4,
    hpGain: 4,
    figures: { languages: 'Common, Eelish, Heronspeech' },
    picks: { spells: ['marsh-door'], roll, language: [{ entryId: 'heronspeech' }] },
  });
  expect(await sheet()).toMatchObject({ level: 4, spell_book: ['cold-wick', 'marsh-door'], fields: { languages: 'Common, Eelish, Heronspeech' } });
  const record = must(await world.playerA.db.from('level_ups').select('picks').eq('actor_id', wren.id).single());
  expect(record.picks).toMatchObject({ roll, language: [{ entryId: 'heronspeech' }] });

  const line = must(await world.admin.from('events').select('id').eq('campaign_id', campaign).eq('type', 'level.confirm').eq('target_table', 'actors').is('reverts_event_id', null).limit(1))[0]!.id as string;
  await as(world.playerA, undoChange, { campaignId: campaign, eventId: line, authorUserId: world.playerA.id });
  expect(await sheet()).toEqual(before);
}, 120_000);

// Purpose (#2569): the spell book holds each spell once, so a sign rolled again must stay out of `spells` (the app sends
// it in `roll` alone, and that level is taken); sent in both, the database refuses the whole level.
it('takes a sign rolled again in the roll alone, and refuses it among the spells', async () => {
  const roll = { steps: [{ table: 'new-sign', row: '7–8' }, { table: 'bright-signs', row: '2' }], spells: ['cold-wick'], added: [] };
  const level = (spells: string[]) => as(world.playerA, confirmLevel, { character: wren, classIndex: 0, level: 4, hpGain: 4, picks: { spells, roll } });
  await expect(level(['cold-wick'])).rejects.toThrow('Each spell goes in the book once.');
  await level([]);
  expect(await sheet()).toMatchObject({ level: 4, spell_book: ['cold-wick'] });
}, 120_000);
