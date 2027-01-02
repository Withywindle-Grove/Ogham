// The option for restricted weapons in play (#2666; Francis, 30 Dec 2026: "Class and race"): with it on, a weapon that
// the class or the race forbids can be wielded, with the penalty once; with it off it stays refused. Through the real
// import, attach and setOptions commands on the fake database, the step's list (weaponSetup) and the equip context the
// Pack loads (loadEquipContext). Invented content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { equipCheckWith, equippedProblems, loadEquipContext } from './EquipWarning.tsx';
import { characterFigures } from './fromSetting.ts';
import { playerFigures } from './player/playerFigures.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import { setupApprovals, weaponSetup } from './weaponSetup.ts';
import { weaponSkillsDetail } from './weaponSkillsDetail.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { attachPack, setPackOptions } from '../modules/library/campaignPacks.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { weaponRulesIn } from '../modules/inventory/equipWarnings.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';

const choices = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
const weapon = (id: string, name: string, tag: string) => ({ id, name, category: 'weapon', slot: 'hand', hands: 1, weaponTags: [tag], weapon: { damage: '1d6' } });
const ITEMS = [
  weapon('reed-spear', 'Reed spear', 'Melee'),
  weapon('reed-cleaver', 'Reed cleaver', 'Melee'),
  weapon('bog-sling', 'Bog sling', 'Missile'),
  weapon('marsh-bow', 'Marsh bow', 'Missile'),
  weapon('thunder-tube', 'Thunder tube', 'Thunder'),
  weapon('tar-lance', 'Tar lance', 'Tar'),
];
const WEAPONS = ITEMS.map((i) => i.id);
const fen = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Rules', version: '1', kind: 'setting', id: 'fen-rules' },
  options: [
    { id: 'weapon-skills', name: 'Weapon skills', default: 'on', choices },
    { id: 'odd-weapons', name: 'Odd weapons', default: 'off', choices },
    { id: 'odd-gear', name: 'Odd gear', default: 'off', choices },
  ],
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      weaponProficiency: {
        option: 'weapon-skills',
        byCategory: { martial: { start: 2, gainEvery: 3, penalty: -2 } },
        restrictedWeapons: { option: 'odd-weapons', note: 'Any other weapon is used at -2.' },
      },
      disallowedGear: { option: 'odd-gear', attack: -3, armourClass: -1 },
      weaponRules: [
        { category: 'Thunder', classCategories: ['martial'], bars: { races: ['stone-kin'] } },
        { category: 'Tar', classCategories: ['martial'], bars: { classes: ['lantern-warden'] } },
      ],
    },
  ],
  races: [
    { id: 'stone-kin', name: 'Stone kin', weaponsAllowed: { mode: 'any', exclude: ['reed-cleaver', 'marsh-bow'], note: 'Too short.' } },
    { id: 'fen-folk', name: 'Fen folk' },
  ],
  classes: [
    { id: 'lantern-warden', name: 'Lantern Warden', weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'tags', allowTags: ['Melee', 'Thunder'] }, armourAllowed: { types: ['light'], shields: false } },
    { id: 'bog-scribe', name: 'Bog scribe', progression: [{ level: 1, attackBonus: 0 }], weaponsAllowed: { mode: 'tags', allowTags: ['Melee'] } },
  ],
  items: ITEMS,
});

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
let fenLink = '';
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaignId = world.addCampaign('The Lantern Road', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaignId]: 'gm' } };
  forgetCampaignSetting(campaignId);
  const read = readPackJson(fen);
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
  fenLink = attached.value.id;
});

const choose = async (optionChoices: Record<string, string>) => {
  const saved = await run(setPackOptions, { campaignId, campaignPackId: fenLink, optionChoices });
  if (!saved.ok) throw new Error(saved.message);
  forgetCampaignSetting(campaignId);
};

const setting = async () => (await loadCampaignSetting(world.db, gm, campaignId))!;
const line = (id: string, equipped = false): InventoryLine => {
  const item = ITEMS.find((i) => i.id === id)!;
  return { id: `line-${id}`, name: item.name, category: 'weapon', equipped, details: item, sourceEntryId: id } as unknown as InventoryLine;
};
/** The equip context of a new character of the class and race, as the Pack loads it. */
const contextFor = async (classRef: string, raceRef: string) => {
  const actor = world.addCharacter(campaignId, `A ${classRef}`, { ownerId: gm, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { classes: [{ classRef, level: 1, xp: 0 }], race_ref: raceRef });
  const context = await loadEquipContext(world.db, gm, campaignId, actor);
  if (!context) throw new Error('the equip context did not load');
  return context;
};
const refused = async (classRef: string, raceRef: string) => {
  const context = await contextFor(classRef, raceRef);
  return WEAPONS.filter((id) => equipCheckWith(context, line(id), []).blocked.length > 0);
};
const ids = (list: readonly { packEntryId: string }[]) => list.map((w) => w.packEntryId).sort();

describe('the option for restricted weapons, in play (#2666)', () => {
  // Purpose: with the option off nothing changes: what the class or the race forbids stays refused at Wield.
  it('off: Wield refuses what the class or the race forbids', async () => {
    expect(await refused('lantern-warden', 'stone-kin')).toEqual(['reed-cleaver', 'bog-sling', 'marsh-bow', 'thunder-tube', 'tar-lance']);
  });

  // Purpose: with it on, Wield takes a weapon that the class, the race or both forbid; a weapon rule that bars the class
  // or the race (pp-11) still refuses, because it stands above every list.
  it('on: Wield accepts them; a weapon rule that bars still refuses', async () => {
    await choose({ 'odd-weapons': 'on' });
    expect(await refused('lantern-warden', 'stone-kin')).toEqual(['thunder-tube', 'tar-lance']);
    expect(equippedProblems(await contextFor('lantern-warden', 'stone-kin'), [line('marsh-bow', true)]).size).toBe(0);
  });

  // Purpose: the option is a part of weapon skills: with those off, or for a class that has none, there is no penalty to
  // count, so the refusal stays.
  it('on, but without weapon skills: the refusal stays', async () => {
    await choose({ 'odd-weapons': 'on' });
    expect(await refused('bog-scribe', 'fen-folk')).toEqual(['bog-sling', 'marsh-bow', 'thunder-tube', 'tar-lance']);
    await choose({ 'odd-weapons': 'on', 'weapon-skills': 'off' });
    expect(await refused('lantern-warden', 'stone-kin')).toContain('reed-cleaver');
  });

  // Purpose: the option speaks of weapons only: armour that the class forbids stays refused.
  it('on: forbidden armour stays refused', async () => {
    await choose({ 'odd-weapons': 'on' });
    const coat = { ...line('reed-spear'), name: 'Bog-iron coat', category: 'armour', details: { slot: 'armour', armourType: 'heavy' } } as unknown as InventoryLine;
    expect(equipCheckWith(await contextFor('lantern-warden', 'stone-kin'), coat, []).blocked).toEqual(["Lantern Warden can't use Bog-iron coat."]);
  });

  // Purpose (#2643): the option for disallowed gear opens weapons and armour for every class, one with no weapon skills
  // too; a rule's bar still refuses; and the weapon's rolls count its own penalty, by its reason, and only for such a weapon.
  it('the option for disallowed gear opens weapons and armour, at its own penalty to hit', async () => {
    const coat = { ...line('reed-spear'), name: 'Bog-iron coat', category: 'armour', details: { slot: 'armour', armourType: 'heavy' } } as unknown as InventoryLine;
    const hit = async () => {
      const s = await setting();
      const character = { id: 'a', name: 'Wren', level: 1, fields: {}, creation: null, classRef: 'bog-scribe', raceRef: 'fen-folk', weaponSkills: [] } as unknown as MyCharacter;
      const { weaponRolls } = playerFigures({ setting: s, character, figures: characterFigures(s, character, []), targetLabel: 'Attack', damageReason: null, skills: [], carried: new Set() });
      const rows = (id: string, classOk: boolean) => JSON.stringify(weaponRolls(ITEMS.find((i) => i.id === id)!, 0, { entryId: id, classOk } as never));
      return [rows('bog-sling', false), rows('reed-spear', true)].map((r) => /Not your class’s weapon/.test(r) && /-3|−3/.test(r));
    };
    expect(await hit()).toEqual([false, false]);
    await choose({ 'odd-gear': 'on' });
    expect(await refused('bog-scribe', 'fen-folk')).toEqual([]);
    expect(await refused('lantern-warden', 'stone-kin')).toEqual(['thunder-tube', 'tar-lance']);
    expect(equipCheckWith(await contextFor('lantern-warden', 'stone-kin'), coat, []).blocked).toEqual([]);
    expect(await hit()).toEqual([true, false]);
  });

  // Purpose: the ruling opens the class's and the race's lists, not what the class's current form can hold (eq-8): a form
  // with a weapon limit of its own still refuses, so a change to it still takes the weapon off; a form without one
  // follows the class.
  it('on: a weapon limit of the current form’s own still refuses', async () => {
    await choose({ 'odd-weapons': 'on' });
    const context = await contextFor('lantern-warden', 'fen-folk');
    const character = context.character as Record<string, unknown> & { class: Record<string, unknown> };
    const forms = [{ id: 'heron', name: 'Heron', note: 'A heron holds nothing.', weaponsAllowed: { mode: 'list', ids: [] } }, { id: 'marsh', name: 'Marsh' }];
    const inForm = (formId: string) => ({ ...context, character: { ...character, class: { ...character.class, forms }, formId } as never });
    expect(equipCheckWith(inForm('heron'), line('reed-spear'), []).blocked).toEqual(["Lantern Warden can't use Reed spear in Heron. A heron holds nothing."]);
    expect(equipCheckWith(inForm('marsh'), line('bog-sling'), []).blocked).toEqual([]);
  });

  // Purpose: each fold of the race's weapons says the words on its own weapons: the race's limit over those that can be
  // picked, the rule's bar over those that stay refused.
  it('on: the race’s limit and a rule’s bar keep their own words', async () => {
    await choose({ 'odd-weapons': 'on' });
    const { raceRefused } = weaponSetup(await setting(), 'lantern-warden', 'stone-kin', 1)!;
    expect([raceRefused!.openNote, raceRefused!.note]).toEqual(['Too short.', 'The Thunder rule bars Stone kin.']);
  });

  // Purpose: where the pack gives no words of its own for the option, the GM's card says who forbids the weapon.
  it('on: the GM’s card says who forbids the weapon when the pack has no words', async () => {
    await choose({ 'odd-weapons': 'on' });
    const setup = weaponSetup(await setting(), 'lantern-warden', 'stone-kin', 1)!;
    const wordless = { ...setup, proficiency: { ...setup.proficiency, restricted: { note: '' } } };
    const picks = ['reed-spear', 'bog-sling', 'reed-cleaver'].map((itemId) => ({ itemId }));
    expect(setupApprovals(wordless, picks).map((a) => a.requirement)).toEqual(["Not one of your class's weapons", 'Not a weapon for Stone kin']);
  });

  // Purpose: what the step offers and what Wield accepts are one verdict, so no pick is refused in play.
  it.each(['on', 'off'])('%s: every weapon the step offers can be wielded, and no other', async (choice) => {
    await choose({ 'odd-weapons': choice });
    const setup = weaponSetup(await setting(), 'lantern-warden', 'stone-kin', 1)!;
    const no = await refused('lantern-warden', 'stone-kin');
    expect(ids([...setup.groups.flatMap((g) => g.items), ...setup.exceptions])).toEqual(WEAPONS.filter((id) => !no.includes(id)).sort());
  });

  // Purpose: Details' page shows for each pick what the attack counts: the penalty once, by the class's name for it when
  // both forbid the weapon, and by the race's when the race alone does.
  it('on: a pick that the class, the race or both forbid counts the penalty once', async () => {
    await choose({ 'odd-weapons': 'on' });
    const s = await setting();
    const picks = ['reed-spear', 'bog-sling', 'reed-cleaver', 'marsh-bow'].map((itemId) => ({ itemId }));
    const detail = weaponSkillsDetail(s, { classRef: 'lantern-warden', raceRef: 'stone-kin', level: 1, weaponSkills: picks }, { formId: null, weaponRules: weaponRulesIn(s) })!;
    expect(detail.picks.map((p) => p.modifiers?.map((m) => `${m.label} ${m.attack}`))).toEqual([
      [],
      ['Not your class’s weapon -2'],
      ['Not a weapon for Stone kin -2'],
      ['Not your class’s weapon -2'],
    ]);
  });
});
