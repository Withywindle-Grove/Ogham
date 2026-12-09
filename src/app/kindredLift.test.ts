// The setting's switch that lifts the kindreds' class and level limits (cl-1, spec creation-loop, seam 1), read through
// settingInPlay as the app builds the campaign's rules. Invented packs only: Fen Rules (the setting, with the lift and
// the Human's follow-up) and The Reed Zine (a supplement whose kindred follows the setting's lift by the cross-pack
// key "fen-rules:lift-kindred-limits=on"). Every reader of the cap is asked the same question: the class offer, the
// class entry's "Level cap" line, the kindred entry's "May not be…" line, the "Fixed level" stepper's cap
// (classLevelCap of the race as played, Characters.tsx) and the sheet's Level pop-up (level-up's cap, explainLevel).
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { classesFor, classLevelCap, raceAsPlayed } from '../modules/characters/creation.ts';
import { classHeadings, raceHeadings } from '../modules/characters/creationSteps.ts';
import { explainLevel } from '../modules/characters/explain.ts';
import { choicesInPlay, settingInPlay, withPackChoices } from '../modules/library/settingInPlay.ts';

// As the app loads them: an entry's and a link's packId is the library row's id; other packs name the pack by its
// link's metaId and refId (its `meta.id`), which a cross-pack key uses.
const rowId = (metaId: string) => `row-${metaId}`;
const entry = (metaId: string, kind: CampaignEntry['kind'], id: string, name: string, data: Record<string, unknown> = {}): CampaignEntry => ({ packId: rowId(metaId), kind, packEntryId: id, name, data: { id, name, ...data } });
const link = (packId: string, name: string, priority: number, choices: Record<string, string>): CampaignPack => ({
  id: `link-${packId}`,
  campaignId: 'camp-reed',
  packId: rowId(packId),
  metaId: packId,
  refId: packId,
  name,
  shortName: name,
  version: '1',
  kind: packId === 'fen-rules' ? 'setting' : 'homebrew',
  optionChoices: choices,
  priority,
  overrides: {},
  campaignHomebrew: false,
});

const LIFT = { classMaxLevels: {}, npcOnlyClasses: [] };
const fen: CampaignEntry[] = [
  entry('fen-rules', 'option', 'lift-kindred-limits', 'Lift kindred limits', { default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }),
  entry('fen-rules', 'option', 'kindred-gifts', 'Kindred gifts', { default: 'on', requires: { 'lift-kindred-limits': 'on' }, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }),
  entry('fen-rules', 'class', 'lantern-warden', 'Lantern Warden'),
  entry('fen-rules', 'class', 'reed-cutter', 'Reed Cutter'),
  // A class naming a kindred's limit itself (pg-2): the lift must win over it too.
  entry('fen-rules', 'class', 'bell-ringer', 'Bell Ringer', { raceMaxLevels: { 'marsh-folk': 4 } }),
  entry('fen-rules', 'race', 'marsh-folk', 'Marsh folk', { classMaxLevels: { 'lantern-warden': 8, 'reed-cutter': 6 }, npcOnlyClasses: ['lantern-warden'], byOption: { 'lift-kindred-limits=on': LIFT } }),
  entry('fen-rules', 'race', 'human', 'Human', {
    abilities: [{ name: 'Steady hands', effect: 'Holds a lantern still.' }],
    byOption: { 'lift-kindred-limits=on': { optionalAbilities: { whenOption: 'kindred-gifts=on', abilities: [{ name: 'Any road', effect: 'Learns one more trade.' }] } } },
  }),
];
const zine: CampaignEntry[] = [
  entry('reed-zine', 'race', 'stone-kin', 'Stone kin', { classMaxLevels: { 'reed-cutter': 5 }, byOption: { 'fen-rules:lift-kindred-limits=on': { classMaxLevels: {} } } }),
  // Keys naming a pack the campaign hasn't attached, and an option Fen Rules lacks: they change nothing.
  entry('reed-zine', 'race', 'bog-kin', 'Bog kin', { classMaxLevels: { 'reed-cutter': 3 }, byOption: { 'moss-rules:lift-kindred-limits=on': { classMaxLevels: {} }, 'fen-rules:lift-every-limit=on': { classMaxLevels: {} } } }),
];

const settingWith = (fenChoices: Record<string, string>) => settingInPlay([link('fen-rules', 'Fen Rules', 1, fenChoices), link('reed-zine', 'The Reed Zine', 2, {})], [...fen, ...zine], null);
type Setting = ReturnType<typeof settingWith>;
const found = (setting: Setting, kind: string, id: string) => setting.all.find((e) => e.kind === kind && e.packEntryId === id)!;
const classes = (setting: Setting) => setting.all.filter((e) => e.kind === 'class');
const offer = (setting: Setting, raceId: string) => classesFor(classes(setting), null, found(setting, 'race', raceId), {}).map((o) => o.entry.packEntryId);

/** The cap each reader gives for this kindred and class: the stepper's, the class entry's line, and the Level pop-up's. */
function caps(setting: Setting, raceId: string, classId: string) {
  const race = found(setting, 'race', raceId);
  const klass = found(setting, 'class', classId);
  const stepper = classLevelCap(klass, raceAsPlayed(race, klass));
  const line = classHeadings(klass, race, {}, [], (k) => k).find((h) => h.label === 'Level cap')?.text ?? null;
  const popUp = explainLevel({ level: 2, filled: {}, klass: klass.data, klassName: klass.name, race: race.data, raceName: race.name, xpTable: null });
  return { stepper, line, popUpCap: popUp.find((l) => /goes no higher/.test(l)) ?? null };
}

describe('the lift of the kindreds’ limits (cl-1)', () => {
  // Purpose: with the lift off, the setting's kindred and the supplement's kindred keep their limits in the offer
  // and their caps; switched on, every class is offered to both and no reader caps the level.
  it('off keeps both kindreds’ limits; on opens every class to both with no cap', () => {
    const off = settingWith({});
    expect(offer(off, 'marsh-folk')).toEqual(['bell-ringer', 'reed-cutter']);
    expect(offer(off, 'stone-kin')).toEqual(['reed-cutter']);
    expect(caps(off, 'stone-kin', 'reed-cutter')).toEqual({ stepper: 5, line: '5 as stone kin', popUpCap: 'A Stone kin goes no higher than level 5 as a Reed Cutter.' });

    const on = settingWith({ 'lift-kindred-limits': 'on' });
    expect(offer(on, 'marsh-folk')).toEqual(['bell-ringer', 'lantern-warden', 'reed-cutter']);
    expect(offer(on, 'stone-kin')).toEqual(['bell-ringer', 'lantern-warden', 'reed-cutter']);
    for (const [raceId, classId] of [['marsh-folk', 'reed-cutter'], ['stone-kin', 'reed-cutter'], ['marsh-folk', 'bell-ringer']] as const) {
      expect(caps(on, raceId, classId), `${raceId} as ${classId}`).toEqual({ stepper: null, line: null, popUpCap: null });
    }
  });

  // Purpose: the kindred's entry drops its "May not be…" line and its class chips under the lift, as the offer does.
  it('the kindred’s "May not be…" line goes with the lift', () => {
    const lines = (setting: Setting) => raceHeadings(found(setting, 'race', 'marsh-folk'), {}, (k) => k, (id) => found(setting, 'class', id)?.name).flatMap((h) => [...(h.bullets ?? []).map((b) => b.name), ...(h.chips ?? []).map((c) => c.name)]);
    expect(lines(settingWith({}))).toContain('May not be Lantern Warden');
    expect(lines(settingWith({ 'lift-kindred-limits': 'on' })).filter((l) => /May not be|to \d/.test(l))).toEqual([]);
  });

  // Purpose: the merge order holds: a race's byOption is merged before a class's raceMaxLevels (pg-2), so a lifted
  // kindred's empty table wins and the class that names the kindred's limit is open with no cap.
  it('a lifted kindred’s empty table wins over a class’s raceMaxLevels', () => {
    expect(caps(settingWith({}), 'marsh-folk', 'bell-ringer').stepper).toBe(4);
    expect(found(settingWith({ 'lift-kindred-limits': 'on' }), 'race', 'marsh-folk').data.classMaxLevels).toEqual({});
  });

  // Purpose: a supplement key naming a pack the campaign hasn't attached, or an option the named pack lacks, changes
  // nothing, with the lift on or off.
  it('a key naming an unattached pack or a missing option changes nothing', () => {
    for (const choices of [{}, { 'lift-kindred-limits': 'on' }] as Record<string, string>[]) {
      expect(offer(settingWith(choices), 'bog-kin')).toEqual(['reed-cutter']);
      expect(caps(settingWith(choices), 'bog-kin', 'reed-cutter').stepper).toBe(3);
    }
  });

  // Purpose: the Human's optional abilities live inside its lift byOption, so with the lift off they are not there
  // although the hidden follow-up reads its default "on"; on with the follow-up at its default they are; the
  // follow-up switched off, they are not.
  it('the follow-up: lift off none, lift on at its default the abilities, follow-up off none', () => {
    const abilities = (choices: Record<string, string>) => ((found(settingWith(choices), 'race', 'human').data.abilities ?? []) as { name: string }[]).map((a) => a.name);
    expect(abilities({})).toEqual(['Steady hands']);
    expect(abilities({ 'kindred-gifts': 'on' })).toEqual(['Steady hands']);
    expect(abilities({ 'lift-kindred-limits': 'on' })).toEqual(['Steady hands', 'Any road']);
    expect(abilities({ 'lift-kindred-limits': 'on', 'kindred-gifts': 'off' })).toEqual(['Steady hands']);
  });

  // Purpose: when two attached packs carry an option of the same id, a cross-pack key reads the named pack's own
  // switch, not whichever copy the bare id reads.
  it('a cross-pack key reads the named pack’s own switch when two packs share an option id', () => {
    const moss = entry('moss-rules', 'option', 'lift-kindred-limits', 'Lift kindred limits', { default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] });
    const setting = { all: [...fen, moss], packs: [link('fen-rules', 'Fen Rules', 1, {}), link('moss-rules', 'Moss Rules', 2, { 'lift-kindred-limits': 'on' })] };
    const choices = withPackChoices(setting, choicesInPlay(setting));
    expect(choices['lift-kindred-limits']).toBe('off');
    expect(choices['fen-rules:lift-kindred-limits']).toBe('off');
    expect(choices['moss-rules:lift-kindred-limits']).toBe('on');
  });
});
