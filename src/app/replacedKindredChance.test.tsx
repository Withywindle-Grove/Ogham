// @vitest-environment jsdom
// A chance the setting gives by kindred, for a class that replaces its kindred's traits (cs-4; #1946), on an invented
// pack and the stand-in database. Purposes:
//   In the party's figures over a rule (97-G69), such a class has its own chance, or the base, never the kindred's
//   better one; an ordinary class, and one that says it keeps the kindred's traits, still have the kindred's. The same
//   for an action's own chance and for a skill of the rules.
//   In the Player tab's Skills book the same rule holds, and a chance the class gives is never said to be the
//   kindred's, though the two are equal.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { CampaignRuleReader } from './RuleReader.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const RULES = {
  id: 'fen-rules',
  name: 'Fen rules',
  skills: [{ id: 'hark', name: 'Hark', die: 'd8', default: 1, fill: { races: { 'mire-born': 2 }, classes: { 'mire-listener': 2 } } }],
  gmReference: [
    {
      id: 'hush',
      title: 'Listening',
      rulesFor: 'adventuring',
      actions: [
        { name: 'Listen at a hatch', die: 'd8', default: 1, fill: { races: { 'mire-born': 3 }, classes: { 'mire-listener': 2 } } },
        { name: 'Hark', skill: 'hark' },
      ],
      entries: [{ text: 'Hold your breath.' }],
    },
  ],
};
const CLASSES = [
  { id: 'reed-hand', name: 'Reed Hand' },
  // The kindred as a class; the digger names it by the id it had before.
  { id: 'mire-digger', name: 'Mire Digger', race: 'bog-born' },
  { id: 'mire-listener', name: 'Mire Listener', race: 'mire-born' },
  { id: 'mire-guide', name: 'Mire Guide', race: 'mire-born', replacesRaceTraits: false },
];

/** The Fen's rules on Priya's campaign; `add` gives Sam a mire-born of a class. */
function fen() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, data: { id: string; name: string; replaces?: string[] }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-fen', kind, pack_entry_id: data.id, name: data.name, data });
  entry('rulesSet', RULES);
  entry('race', { id: 'mire-born', name: 'Mire-born', replaces: ['bog-born'] });
  CLASSES.forEach((c) => entry('class', c));
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const add = (name: string, classRef: string): PartyMemberShown => {
    const id = world.addCharacter(campaign, name, { ownerId: sam, approval: 'approved' });
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { race_ref: 'mire-born', classes: [{ classRef, level: 1, xp: 0 }] });
    return { id, name, initials: name[0]!, portraitAssetId: null };
  };
  return { gm, sam, campaign, add };
}

/** The words of Hark's page in the Skills book, for a mire-born of this class. */
async function harkPage(classRef: string) {
  const { sam, campaign, add } = fen();
  world.addMember(campaign, sam, 'player', add('Wren', classRef).id);
  world.signInAs(sam);
  render(<Root db={world.db} />);
  await userEvent.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Character' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Skills' }));
  const book = within(await screen.findByRole('dialog', { name: 'Skills' }));
  await userEvent.click(await book.findByRole('button', { name: 'Hark' }));
  return (await book.findByRole('article', { name: 'Hark' })).textContent;
}

describe('a kindred’s chance, and a class that replaces its traits (cs-4)', () => {
  it('gives such a class its own chance in the party’s figures', async () => {
    const { gm, campaign, add } = fen();
    world.signInAs(gm);
    const party = [add('Sedge', 'reed-hand'), add('Dig', 'mire-digger'), add('Lis', 'mire-listener'), add('Gad', 'mire-guide')];
    render(<CampaignRuleReader db={world.db} userId={gm} campaignId={campaign} gm party={party} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('false'));
    const rows = within(screen.getByRole('table')).getAllByRole('row').map((r) => [...r.children].map((c) => (c.querySelector('.visually-hidden') ?? c).textContent));
    expect(rows).toEqual([
      ['d8', 'Sedge', 'Dig', 'Lis', 'Gad'],
      ['Listen at a hatch', '1 to 3', '1', '1 to 2', '1 to 3'],
      ['Hark', '1 to 2', '1', '1 to 2', '1 to 2'],
    ]);
  });

  // 2 in 8 is 25%, and 1 in 8 is 13% (rounded).
  it.each(['reed-hand', 'mire-guide'])('keeps the kindred’s chance in the Skills book for a class that keeps its traits (%s)', async (classRef) => {
    expect(await harkPage(classRef)).toMatch(/25% or lower/);
  });

  it('gives such a class the base chance in the Skills book', async () => {
    expect(await harkPage('mire-digger')).toMatch(/13% or lower/);
  });

  it('never says a class’s own chance is the kindred’s', async () => {
    const page = await harkPage('mire-listener');
    expect(page).toMatch(/25% or lower/);
    expect(page).not.toMatch(/race|kindred/i);
  });
});
