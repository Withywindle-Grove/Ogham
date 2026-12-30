// @vitest-environment jsdom
// The review's findings on the To finish card's owed picks (missedTalents.test.tsx): the line for a missing field stands
// only where somebody can bring the field back, its tap tells the GM how, and a pick from the card leaves every other
// value of the sheet alone. Invented content only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { entryOf, settingOfEntries, type FixtureEntry } from '../testing/settingFixture.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { FinishCreation, finishSteps } from './FinishCreation.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const fieldOf = (key: string, type: FieldDefinition['type'], from: string | null = null): FieldDefinition => ({ id: `field-${key}`, campaignId: 'c1', key, label: key, type, choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from });
const tricksField = fieldOf('tricks', 'list', 'lamp-tricks');
const motto = fieldOf('motto', 'text');

const layout = entryOf('fieldTemplate', { id: 'fen-sheet', appliesTo: 'pc', fields: [{ key: 'tricks', label: 'Tricks', type: 'list', from: 'lamp-tricks' }] });
const settingWith = (...more: FixtureEntry[]) =>
  settingOfEntries([
    entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden', progression: [{ level: 1 }] }),
    entryOf('traitList', { id: 'lamp-tricks', name: 'Lamp tricks', atLevels: [2, 6], forClasses: ['lantern-warden'], entries: [{ id: 'long-wick', name: 'Long wick' }] }),
    ...more,
  ]);

/** The card's lines for a Lantern Warden of level 2 whose sheet has no field for the list. */
const lines = (setting: ReturnType<typeof settingOfEntries>, campaignFields: FieldDefinition[], toFinish: string[] = []) => {
  const input = { creation: { toFinish }, classRef: 'lantern-warden', raceRef: null, fieldDefs: campaignFields, campaignFields, setting, level: 2, weaponSkills: [], fields: {} };
  return finishSteps(input).map((s) => s.name);
};

describe('the line for a pick that no field keeps', () => {
  // Purpose: with the field in a sheet layout, the GM can bring it back; with none, nobody at the table could clear the line.
  it.fails('stands only where a sheet layout has the field', () => {
    expect(lines(settingWith(layout), [motto])).toEqual(['Lamp tricks: no field on the sheet']);
    expect(lines(settingWith(), [motto])).toEqual([]);
  });

  // Purpose: the campaign's fields could not be read (the sheet then holds none): that is no missing field.
  it('is not shown when the fields could not be read', () => {
    expect(lines(settingWith(layout), [])).toEqual([]);
  });

  // Purpose: put off at creation, then the GM deleted the field: the line changes its words and does not vanish.
  it.fails('replaces the line of a list put off, once', () => {
    expect(lines(settingWith(layout), [motto, tricksField], ['lamp-tricks'])).toEqual(['Lamp tricks']);
    expect(lines(settingWith(layout), [motto], ['lamp-tricks'])).toEqual(['Lamp tricks: no field on the sheet']);
  });
});

/** The card of a Lantern Warden of level 2, for the GM or the owner; `fieldDefs`: what the sheet shows of the campaign's fields. */
function card({ gm, campaignFields, fieldDefs = campaignFields }: { gm: boolean; campaignFields: FieldDefinition[]; fieldDefs?: FieldDefinition[] }) {
  const world = createFakeDb();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gmId);
  world.addMember(campaign, me, 'player');
  const id = world.addCharacter(campaign, 'Reed', { ownerId: me });
  const actor = world.tables.actors.find((a) => a.id === id)!;
  const fields = { motto: 'Keep the light' };
  Object.assign(actor, { level: 2, fields, creation: {} });
  for (const f of campaignFields) world.tables.field_definitions.push({ id: f.id, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type, choices: [], field_group: '', sort_order: 0, show_on_card: false, hidden: false, fill: null, required: false, from_list: f.from, created_at: '2026-10-18T12:00:00Z' });
  world.signInAs(gm ? gmId : me);
  const character: CharacterRef = { id, campaignId: campaign,ownerType: 'user',ownerUserId: me, archived: false, approval: 'approved' };
  const user: CurrentUser = { id: gm ? gmId : me, roles: { [campaign]: gm ? 'gm' : 'player' } };
  const all = { campaignFields };
  render(
    <ToastHost>
      <FinishCreation db={world.db} user={user} character={character} fields={fields} creation={{}} classRef="lantern-warden" raceRef={null} fieldDefs={fieldDefs} {...all} setting={settingWith(layout)} level={2} approved gm={gm} weaponSkills={[]} onSaved={() => undefined} />
    </ToastHost>,
  );
  return actor;
}

describe('a tap on the card', () => {
  // Purpose: the GM is told where the field comes back.
  it.fails('tells the GM how to bring the field back', async () => {
    card({ gm: true, campaignFields: [motto] });
    await userEvent.setup().click(screen.getByRole('button', { name: /Lamp tricks: no field on the sheet/ }));
    expect(await screen.findByText('The character sheet has no field for Lamp tricks. In Setting rules, Sheet layout brings back a deleted one.', { selector: '.button-tip strong' })).toBeTruthy();
  });

  // Purpose: a value in a field that is off for the character (the sheet does not show it) stays when a pick is made here.
  it.fails('a pick leaves a value the sheet does not show', async () => {
    const actor = card({ gm: false, campaignFields: [motto, tricksField], fieldDefs: [tricksField] });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Lamp tricks: 1 to pick/ }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Lamp tricks' }));
    await user.click(dialog.getByRole('checkbox', { name: /^Pick Long wick/ }));
    await user.click(dialog.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(actor.fields).toEqual({ motto: 'Keep the light', tricks: 'long-wick' }));
  });
});
