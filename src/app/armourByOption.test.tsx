// Armour by option (pp-12, ruled 2026-12-05 at sitting A, ⚑ 2: no new field): a class's `byOption`, or a patch on
// several classes, widens its `armourAllowed` while the option is on, and the equip check reads the class as merged;
// armour worn when the option goes off shows disallowed. A supplement's class follows the setting's option through the
// cross-pack key (cl-1). Through the real import, attach and setOptions commands on the fake database and the equip
// context the Pack loads (loadEquipContext). Invented content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { equipCheckWith, equippedProblems, loadEquipContext } from './EquipWarning.tsx';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { attachPack, setPackOptions } from '../modules/library/campaignPacks.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';

const lightOnly = { types: ['light'], shields: false };
const heavyMail = { id: 'heavy-mail-for-all', name: 'Heavy mail for all', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] };
const fen = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Rules', version: '1', kind: 'setting', id: 'fen-rules' },
  options: [heavyMail],
  classes: [
    {
      id: 'lantern-warden',
      name: 'Lantern Warden',
      armourAllowed: lightOnly,
      byOption: { 'heavy-mail-for-all=on': { armourAllowed: { types: ['light', 'heavy'], shields: false } } },
    },
    { id: 'reed-cutter', name: 'Reed cutter', armourAllowed: lightOnly },
    { id: 'bog-scribe', name: 'Bog scribe', armourAllowed: lightOnly },
  ],
  patches: [{ id: 'mail-for-cutters', byOption: 'heavy-mail-for-all=on', match: { kind: 'class', ids: ['reed-cutter', 'bog-scribe'] }, change: { 'armourAllowed.types': { append: 'heavy' } } }],
});
const zine = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'The Reed Zine', version: '1', kind: 'setting', id: 'reed-zine', requires: ['fen-rules'] },
  classes: [{ id: 'marsh-hermit', name: 'Marsh hermit', armourAllowed: lightOnly, byOption: { 'fen-rules:heavy-mail-for-all=on': { armourAllowed: { types: ['light', 'heavy'], shields: false } } } }],
});

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
let fenLink = '';
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);

const attach = async (text: string): Promise<string> => {
  const read = readPackJson(text);
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
  return attached.value.id;
};

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaignId = world.addCampaign('The Lantern Road', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaignId]: 'gm' } };
  forgetCampaignSetting(campaignId);
  fenLink = await attach(fen);
  await attach(zine);
});

const switchMail = async (choice: 'on' | 'off') => {
  const saved = await run(setPackOptions, { campaignId, campaignPackId: fenLink, optionChoices: { 'heavy-mail-for-all': choice } });
  if (!saved.ok) throw new Error(saved.message);
  forgetCampaignSetting(campaignId);
};

/** Bog-iron coat, heavy armour, worn or not. */
const coat = (equipped: boolean): InventoryLine =>
  ({ id: 'line-coat', name: 'Bog-iron coat', category: 'armour', equipped, details: { slot: 'armour', armourType: 'heavy' }, sourceEntryId: 'bog-iron-coat' }) as unknown as InventoryLine;

/** The equip context of a new character of the class, as the Pack loads it. */
const contextFor = async (classRef: string) => {
  const actor = world.addCharacter(campaignId, `A ${classRef}`, { ownerId: gm, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { classes: [{ classRef, level: 1, xp: 0 }] });
  const context = await loadEquipContext(world.db, gm, campaignId, actor);
  if (!context) throw new Error('the equip context did not load');
  return context;
};
const blockedFor = async (classRef: string) => equipCheckWith(await contextFor(classRef), coat(false), []).blocked;

describe('armour by option reaches the equip check (pp-12)', () => {
  // Purpose: a class's byOption widens its armourAllowed only while the option is on.
  it("a class's byOption lets it wear heavy armour while the option is on", async () => {
    expect(await blockedFor('lantern-warden')).toEqual(["Lantern Warden can't use Bog-iron coat."]);
    await switchMail('on');
    expect(await blockedFor('lantern-warden')).toEqual([]);
  });

  // Purpose: one patch on several classes widens each class's armourAllowed while the option is on.
  it('a patch on several classes lets each wear heavy armour while the option is on', async () => {
    expect(await blockedFor('reed-cutter')).toHaveLength(1);
    await switchMail('on');
    expect(await blockedFor('reed-cutter')).toEqual([]);
    expect(await blockedFor('bog-scribe')).toEqual([]);
  });

  // Purpose: a supplement's class follows the setting's option through its cross-pack key (cl-1).
  it("a supplement's class follows the setting's option through the cross-pack key", async () => {
    expect(await blockedFor('marsh-hermit')).toHaveLength(1);
    await switchMail('on');
    expect(await blockedFor('marsh-hermit')).toEqual([]);
  });

  // Purpose: armour worn while the option was on stays worn when it goes off, shown in the disallowed state.
  it('armour worn when the option goes off shows disallowed', async () => {
    await switchMail('on');
    expect(equippedProblems(await contextFor('lantern-warden'), [coat(true)]).size).toBe(0);
    await switchMail('off');
    expect(equippedProblems(await contextFor('lantern-warden'), [coat(true)]).get('line-coat')).toBe("Lantern Warden can't use Bog-iron coat.");
  });
});
