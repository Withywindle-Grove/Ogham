// The seasons and the weather joined from every rules set in force (#2416; tsr-8, tsr-9, tsr-23, tsr-25). The cases that the
// database shares are in src/testing/joinedWeatherCases.ts; here the app's reader runs them on a real setting in play.
import { describe, expect, it } from 'vitest';
import { dueInDays, JOINED_WEATHER_CASES, joinedWeatherDue, joiningRules, type JoinedWeatherCase } from '../../testing/joinedWeatherCases.ts';
import type { CampaignEntry, CampaignPack } from '../library/campaignPacks.ts';
import { settingInPlay, settledChoices } from '../library/settingInPlay.ts';
import { readExploration } from './modes.ts';
import { hasWeatherRules, nextStep, weatherNow } from './procedure.ts';
import { dayBudget, weatherTagsFor } from './travel.ts';
import { weatherTagParts } from './weatherPlay.ts';
import { timeUnits } from './clock.ts';

const settingOf = ({ packs }: Pick<JoinedWeatherCase, 'packs'>) => {
  const links = packs.map((p, i) => ({ id: `link-${i}`, campaignId: 'c', packId: `pack-${i}`, name: `Pack ${i}`, shortName: `Pack ${i}`, version: '1', kind: 'homebrew', optionChoices: p.choices ?? {}, priority: i + 1, overrides: {} }) as unknown as CampaignPack);
  const entry = (i: number, kind: string, id: string, data: Record<string, unknown>) => ({ entryId: `${kind}-${i}`, packId: `pack-${i}`, kind, packEntryId: id, name: id, data }) as unknown as CampaignEntry;
  const entries = packs.flatMap((p, i) => [
    entry(i, 'rulesSet', String(p.rules.id), p.rules),
    ...(p.option ? [entry(i, 'option', 'weather-effects', { id: 'weather-effects', name: 'Weather effects', default: p.option, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] })] : []),
  ]);
  return settingInPlay(links, entries, null);
};

const reach = JOINED_WEATHER_CASES[0]!.packs[0]!;
const both = settingOf({ packs: [reach, { rules: joiningRules }] }).rulesSets;

describe('the weather from any pack in force', () => {
  // Purpose: the app finds each case's weather, and the campaign has weather rules wherever a roll can fall due.
  it.each(JOINED_WEATHER_CASES)('$name', (c) => {
    const setting = settingOf(c);
    const due = joinedWeatherDue(c, setting.rulesSets, settledChoices(setting));
    expect(dueInDays(due)).toEqual(c.due);
    if (due) expect(hasWeatherRules(setting.rulesSets, settledChoices(setting))).toBe(true);
  });

  // Purpose: with the option off, or with no weather anywhere, the campaign has no weather rules, so no Weather tile stands.
  it('no weather rules: nothing in any pack, or its option off', () => {
    const dry = { rules: { ...reach.rules, exploration: { modes: [{ id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, procedure: [] }] } } };
    expect(hasWeatherRules(settingOf({ packs: [dry] }).rulesSets, {})).toBe(false);
    const gated = settingOf({ packs: [dry, { rules: { id: 'over', extends: 'reach', byOption: { 'weather-effects=on': { weather: joiningRules.weather } } }, option: 'off' }] });
    expect(hasWeatherRules(gated.rulesSets, settledChoices(gated))).toBe(false);
  });

  // Purpose: a pack that is off is not read: its rules set behind an option not chosen gives no weather.
  it('a rules set that its option switches off gives nothing', () => {
    const off = settingOf({ packs: [reach, { rules: { ...joiningRules, option: 'weather-effects=on' }, option: 'off' }] });
    expect(readExploration(off.rulesSets)).toMatchObject({ weather: null, seasons: [] });
  });

  // Purpose: seasons and special seasons join by id, the pack on top in the place of the same id, new ones last; the ways
  // of exploring stay the setting's.
  it('joins the seasons and the special seasons by id', () => {
    const low = { ...reach.rules, seasons: [{ id: 'dust', name: 'Dust' }, { id: 'thaw', name: 'Old thaw' }], specialSeasons: [{ id: 'gloam', name: 'Old gloam', weatherFrom: 'dust' }] };
    const read = readExploration([low, joiningRules]);
    expect(read.seasons).toEqual([{ id: 'dust', name: 'Dust' }, { id: 'thaw', name: 'Thaw' }, { id: 'frost', name: 'Frost' }]);
    expect(read.specialSeasons).toMatchObject([{ id: 'gloam', name: 'Gloam', weatherTableId: 'gloam-sky', weatherFrom: null }, { id: 'longmist', weatherTableId: null, weatherFrom: 'frost', effects: 'Sound carries far.' }]);
    expect(read.modes.map((m) => m.id)).toEqual(['delve', 'trudge', 'row']);
    // An empty list says nothing.
    expect(readExploration([low, { id: 'over', seasons: [] }]).seasons).toHaveLength(2);
  });

  // Purpose: the tags join by id: the one on top whole, the others kept.
  it('joins the tags by id', () => {
    const low = { ...reach.rules, weather: { tables: {}, tags: { wet: { name: 'Damp', budget: -1 }, still: { name: 'Still' } } } };
    const tags = readExploration([low, joiningRules]).weather!.tags;
    expect(tags).toMatchObject({ wet: { name: 'Wet', note: 'Tinder is damp.', budget: null }, still: { name: 'Still' } });
  });
});

describe('one weather a day', () => {
  const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
  const rules = readExploration(both);
  const at = (mode: string, now: number) => ({ rules, mode: rules.modes.find((m) => m.id === mode)!, units, startedAt: 0, now, situation: { season: 'thaw' } });

  // Purpose (tsr-8): the day keeps its weather when the party changes its way of exploring: the same step of the weather,
  // so the roll stored for it stands on foot, on the water and out of a dungeon.
  it('the same step of the weather in every way of exploring', () => {
    const day = 86_400;
    const dawn = day / 4;
    for (const [now, period] of [[0, 0], [dawn - 1, 0], [dawn, 1], [day + dawn - 1, 1], [4 * day + 600, 4]] as const) {
      const steps = [weatherNow(at('trudge', now)), weatherNow(at('row', now)), weatherNow({ ...at('delve', now), way: 'wilderness' })];
      expect(new Set(steps.map((s) => `${s?.period} ${s?.startsAt} ${s?.endsAt}`)).size).toBe(1);
      expect(steps[0]!.period).toBe(period);
    }
  });

  // Purpose: the day's question comes from the joined weather too: the next day asks for the season's table once.
  it('a new day asks for the joined weather, once', () => {
    const asked = nextStep(at('trudge', 0))!.prompts.filter((p) => p.kind === 'weather');
    expect(asked).toMatchObject([{ tableId: 'thaw-sky', count: 1 }]);
  });
});

// Purpose (tsr-25): an effect with no number is the book's words: it is said, and changes no travel points.
it('an effect with no number shows its words and changes nothing', () => {
  const rules = readExploration([{ ...reach.rules, exploration: { modes: [{ id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, procedure: [], movement: { kind: 'budget', name: 'Travel points', unit: 'points' } }] } }, joiningRules]);
  const mode = rules.modes[0]!;
  const tags = weatherTagsFor(mode, rules);
  expect(weatherTagParts(['wet'], tags, 'travel points')).toEqual([{ label: 'Wet', words: ['Tinder is damp.'] }]);
  const budget = (weatherTags: string[]) => dayBudget(mode.wild.travel!, tags, { travellers: [], weatherTags, gmPerDay: 6 });
  expect(budget(['wet'])).toEqual(budget([]));
  expect(budget([]).total).toBe(6);
});
