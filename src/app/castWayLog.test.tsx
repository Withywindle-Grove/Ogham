// @vitest-environment jsdom
// The Log names the way a spell was cast (#2386): from the tap on a way to the line in the Log, read by the caster, by
// another player and by the GM. Invented names only (hard rule 2). Purposes:
//   1. A cast the reversed way from the Magic tab reads by the pack's reversed name, for each of them; the spell's own
//      way reads by its own name.
//   2. The line stores no name; a reader whose device is not sent the spell reads its level, and nothing of the way.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { Root } from './App.tsx';
import { LogView } from './LogView.tsx';

let world: FakeWorld;
let people: Record<'gm' | 'wren' | 'ash', string>;
let campaign = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  people = { gm: world.addPerson('priya@lantern.example', 'Priya'), wren: world.addPerson('sam@lantern.example', 'Sam'), ash: world.addPerson('jo@lantern.example', 'Jo') };
  campaign = world.addCampaign('The Ash Barrows', people.gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: people.gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('class', 'lantern-warden', 'Lantern Warden', { spellcasting: { listId: 'warden-list', type: 'divine', castingType: 'divine' }, progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [2] }] });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spell', 'lantern-glow', 'Lantern glow', { range: '60 ft', reversible: true, reversed: { name: 'Lantern gloom' } });
  entry('spellList', 'warden-list', 'Warden spells', { levels: [{ level: 1, spells: ['lantern-glow'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: people.wren });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 6, hp_max: 6, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [1, 2].map(() => ({ spell: 'lantern-glow', level: 1 })), spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, pins: [], version: 1 });
  world.addMember(campaign, people.wren, 'player', wren);
  world.addMember(campaign, people.ash, 'player', world.addCharacter(campaign, 'Ash', { ownerId: people.ash }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Wren's player casts Lantern glow from the Magic tab, the way named. */
async function castWay(way: 'Lantern glow' | 'Lantern gloom', times: number) {
  world.signInAs(people.wren);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Magic');
  await user.click(within(await screen.findByRole('region', { name: 'Spells' })).getByRole('button', { name: 'Cast Lantern glow' }));
  // The pop-up opens on the spell's own way; Reverse turns it to the other, and Cast casts the one that shows (#2370).
  const sheet = await screen.findByRole('dialog', { name: /^Lantern glow/ });
  if (way === 'Lantern gloom') await user.click(within(sheet).getByRole('button', { name: 'Reverse' }));
  await user.click(within(await screen.findByRole('dialog', { name: new RegExp(`^${way}`) })).getByRole('button', { name: `Cast ${way}` }));
  await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:lantern-glow': times }));
  cleanup();
}

/** The casts in the Log as this person reads it, newest first. */
async function castsRead(who: keyof typeof people): Promise<string[]> {
  world.signInAs(people[who]);
  forgetCampaignSetting();
  render(<LogView db={world.db} user={{ id: people[who], roles: { [campaign]: who === 'gm' ? 'gm' : 'player' } }} campaignId={campaign} />);
  const found = await screen.findAllByText(/ cast .+ for Wren/);
  const read = found.map((line) => line.textContent!.replace(/^.*? cast /, '').replace(/( for Wren).*$/, '$1'));
  cleanup();
  return read;
}

describe('the Log of a spell with two ways (#2386)', () => {
  // Purpose 1.
  it('names the way that was cast, for the caster, another player and the GM', async () => {
    await castWay('Lantern gloom', 1);
    await castWay('Lantern glow', 2);
    for (const who of ['wren', 'ash', 'gm'] as const) expect(await castsRead(who), who).toEqual(['Lantern glow for Wren', 'Lantern gloom for Wren']);
  });

  // Purpose 2 (hard rule 5): the stored line holds no name, so a device that is not sent the spell can't show one.
  it('names neither the spell nor its way to a reader who is not sent the spell', async () => {
    await castWay('Lantern gloom', 1);
    expect(JSON.stringify(world.tables.events.filter((e) => e.type === 'character.castSpell'))).not.toMatch(/Lantern glo/);
    world.tables.library_entries = world.tables.library_entries.filter((e) => e.kind !== 'spell');
    for (const who of ['ash', 'gm'] as const) expect(await castsRead(who), who).toEqual(['a level 1 spell for Wren']);
  });
});
