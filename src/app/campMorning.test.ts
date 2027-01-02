// What a camp's night gives each one at Next day, worked out from the camp's record and the setting's sleep step. That it
// is sent with the move, and who an encounter leaves without spells: src/modules/expedition/stepAdvance.test.ts. Invented.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCampaignSetting } from './campaignSetting.ts';
import { campInfo } from './campView.ts';
import { campMorning } from './campMorning.ts';import type { CampEntry } from '../modules/expedition/camp.ts';
import { readExploration } from '../modules/expedition/modes.ts';
import type { NightRule } from '../modules/expedition/nightRules.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { fenTrekRules, stepTable, type StepTable } from '../testing/stepWorlds.ts';

let world: FakeWorld;
let t: StepTable;
beforeEach(() => {
  world = createFakeDb();
  t = stepTable(world);
  fenTrekRules(world, t);
  world.signInAs(t.gm);
  for (const actor_id of [t.wren, t.ash]) {
    world.tables.character_play.push({ actor_id, campaign_id: t.campaign, prepared: [{ spell: 'mire-lamp', level: 1 }], chosen: null, uses_spent: {}, spells_cast: { '1:mire-lamp': 1 }, ac_override: null, form_id: null, rested_once: true });
  }
});

const rule: NightRule = { modeId: 'fen-trek', text: null, source: null, heal: 1, conditions: [{ id: 'sore', name: 'Sore-boned', icon: null, stacks: false, levels: null, defaultRounds: null, note: null }], spellsAfterBad: false, spellRisk: { after: ['badRest', 'watch'], text: '1-in-6' }, rolls: true };
const entry = (kind: CampEntry['kind'], more: Partial<CampEntry> = {}): CampEntry => ({ id: kind, campId: 'camp', kind, actorId: t.wren, qty: 0, seconds: 0, at: 0, lineId: null, foodName: null, foodKind: null, fromPot: false, outcome: null, detail: [], createdBy: null, createdAt: '', ...more });

/** The morning of both; the Fen trek's sleep says Easy beside a fire, else Hard, which is `hard` here. */
async function morning(entries: CampEntry[], hard: 'bad' | 'check' = 'check', quick = false) {
  const setting = (await loadCampaignSetting(world.db, t.gm, t.campaign))!;
  const { modes } = readExploration(setting.rulesSets);
  const info = campInfo({ setting, mode: modes.find((m) => m.id === 'fen-trek')!, modes, units: { day: 86400, hour: 3600, minute: 60 }, choices: {}, gm: true })!;
  const sleep = { ...info.camp.sleep!, difficulties: info.camp.sleep!.difficulties.map((d) => (d.id === 'hard' ? { ...d, result: hard } : d)) };
  return campMorning(world.db, t.campaign, { setting, info: { ...info, camp: { ...info.camp, sleep } }, rule, now: 0 }, [{ members: [t.wren, t.ash], entries, broken: false, quick }]);
}
const short = (results: Awaited<ReturnType<typeof morning>>) => results?.map((r) => [r.characterId === t.wren ? 'Wren' : 'Ash', r.well, 'spells' in r, r.spellRisk ?? null]);

describe('the morning after a camp', () => {
  // Purpose: nobody tapped Slept well or Slept badly, and the Sleep step says "slept badly" with no roll: no spells. The
  // record wins over it, and a fire makes it a good night.
  it('reads how each one slept as the Sleep step shows it', async () => {
    expect(short(await morning([], 'bad'))).toEqual([['Wren', false, false, 'badRest'], ['Ash', false, false, 'badRest']]);
    expect(short(await morning([entry('sleep', { outcome: 'good' })], 'bad'))).toEqual([['Wren', true, true, null], ['Ash', false, false, 'badRest']]);
    expect(short(await morning([entry('fuel', { qty: 1, seconds: 3600 })], 'bad'))).toEqual([['Wren', true, true, null], ['Ash', true, true, null]]);
  });

  // Purpose (csw-7; Francis, 2027-01-01, "Everyone"): a quick camp has no Sleep step and no fire, so a row that says
  // "slept badly" with no roll takes nobody's spells there.
  it('reads no sleep rows for a quick camp', async () => {
    expect(short(await morning([], 'bad', true))).toEqual([['Wren', true, true, null], ['Ash', true, true, null]]);
  });

  // Purpose: a roll nobody entered is no bad night, and the camp's own watches say whose spells may fail after one.
  it('a night with no word is a good one, and who stood watch is read from the camp', async () => {
    expect(short(await morning([entry('watches', { watches: [[t.ash]] })]))).toEqual([['Wren', true, true, null], ['Ash', true, true, 'watch']]);
  });

  // Purpose: healing and the bad night's condition are taps in the camp, so Next day must not give them a second time.
  it('sends no healing and no condition', async () => {
    const results = await morning([entry('sleep', { outcome: 'bad' })]);
    expect(results?.length).toBe(2);
    for (const r of results!) expect([r.heal, r.conditions]).toEqual([undefined, undefined]);
  });

  // Purpose: one with no spells who slept badly is no good sleeper, else Next day would end what an earlier bad night put on.
  it('one with no magic who slept badly is not sent as slept well', async () => {
    world.tables.character_play.splice(0);
    const results = await morning([entry('sleep', { outcome: 'bad' })]);
    expect(results?.filter((r) => r.well).map((r) => r.characterId)).toEqual([t.ash]);
  });

  // Purpose: a way of exploring with no camp of its own still closes the camp: what nobody can say is a good night.
  it('with no camp rule, everyone slept well', async () => {
    const setting = (await loadCampaignSetting(world.db, t.gm, t.campaign))!;
    const results = await campMorning(world.db, t.campaign, { setting, info: null, rule: null, now: 0 }, [{ members: [t.wren, t.ash], entries: [], broken: false }]);
    expect(short(results)).toEqual([['Wren', true, true, null], ['Ash', true, true, null]]);
  });

  // Purpose: what each one carries decides how they slept, so a failed read is no answer.
  it('answers null when the packs can’t be read', async () => {
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'locations' ? { select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: { message: 'offline' } }) }) }) }) } : from(table as 'locations'))) as typeof from);
    expect(await morning([])).toBeNull();
  });
});
