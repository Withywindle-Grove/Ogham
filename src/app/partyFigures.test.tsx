// @vitest-environment jsdom
// The party's figures over a rule in Adventure (#1744; scene-build SB8; pts-4, pts-5; page 97, 97-G69, chosen 2026-12-22),
// from an invented pack and the characters' sheets on the stand-in database. In plain words:
//   * the GM reads one table over the rule's words: a column for each character, by name, a row for each action;
//   * a rule with no action, or with no figure for anyone, shows its words alone;
//   * a player's reader has no table and never asks for the party's sheets (hard rule 5);
//   * while the sheets are read the circles and the actions stand; when they can't be read it says so, the rule still there;
//   * nothing marks a best figure.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { CampaignPack } from '../modules/library/campaignPacks.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { settingInPlay, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { PartyFigures, type PartyMemberShown } from './PartyFigures.tsx';
import { CampaignRuleReader } from './RuleReader.tsx';

const FEN = {
  meta: { id: 'fen', name: 'Fen Rules', kind: 'setting' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      abilities: [{ key: 'MIG', name: 'Might' }],
      abilityModifiers: { MIG: [{ range: '3-12', hatches: 0 }, { range: '13-18', hatches: 1 }] },
      gmReference: [
        {
          id: 'hatches',
          title: 'Hatches',
          rulesFor: 'adventuring',
          actions: [
            { name: 'Listen', icon: 'listen', die: 'd8', default: 1 },
            { name: 'Force a hatch', die: 'd8', default: 2, fill: { ability: { from: 'MIG', column: 'hatches' } } },
            { name: 'Pick a lock', icon: 'lock', skill: 'locks' },
          ],
          entries: [{ text: 'Lean on it.', source: 'p. 12' }],
        },
        { id: 'turns', title: 'Turns', rulesFor: 'adventuring', entries: [{ text: 'A candle stub.' }] },
        { id: 'omens', title: 'Omens', rulesFor: 'adventuring', actions: [{ name: 'Read an omen', skill: 'omens' }], entries: [{ text: 'Ask the herons.' }] },
      ],
    },
  ],
  classes: [
    { id: 'reed-hand', name: 'Reed Hand' },
    { id: 'latch-warden', name: 'Latch Warden', skills: { names: { locks: 'Locks' }, die: 'd8', byLevel: [{ level: 1, locks: 5 }] } },
  ],
  hooks: [
    { id: 'fill-scores', kind: 'fill', when: 'abilityScoreChanged', from: 'abilityModifiers' },
    { id: 'fill-skills', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['skills'] },
  ],
};

function settingOf(): CampaignSetting {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, ...FEN }));
  if (!read.ok) throw new Error(read.message);
  const pack: CampaignPack = { id: 'link-fen', campaignId: 'camp', packId: 'fen', name: 'Fen Rules', shortName: 'Fen Rules', version: '0.1', kind: 'setting', optionChoices: {}, priority: 1, overrides: {}, campaignHomebrew: false };
  return settingInPlay([pack], read.pack.entries.map((e) => ({ ...e, packId: 'fen' })), null);
}

const { setting } = vi.hoisted(() => ({ setting: { now: null as unknown } }));
vi.mock('./campaignSetting.ts', () => ({ loadCampaignSetting: () => Promise.resolve(setting.now), useRulesEpoch: () => 0 }));

afterEach(cleanup);

/** Wren the reed hand, strong, and Ash the latch warden, in a campaign of their own. */
function table() {
  setting.now = settingOf();
  const world = createFakeDb();
  world.signInAs('gm');
  const campaignId = world.addCampaign('gm', 'The Fen');
  const add = (name: string, classRef: string, might: number): PartyMemberShown => {
    const id = world.addCharacter(campaignId, name, { ownerId: 'gm', approval: 'approved' });
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { classes: [{ classRef, level: 1, xp: 0 }], creation: { scores: { MIG: might } } });
    return { id, name, initials: name[0]!, portraitAssetId: null };
  };
  const party = [add('Wren', 'reed-hand', 15), add('Ash', 'latch-warden', 9)];
  return { world, campaignId, party };
}
const open = (db: Db, campaignId: string, party: readonly PartyMemberShown[], gm = true) => render(<CampaignRuleReader db={db} userId="gm" campaignId={campaignId} gm={gm} party={party} onClose={() => {}} />);

/** The table as read aloud, one line a row. */
const rows = () => within(screen.getByRole('table')).getAllByRole('row').map((r) => [...r.children].map((c) => (c.querySelector('.visually-hidden') ?? c).textContent));

describe('the party’s figures (97-G69)', () => {
  // Purpose (pts-5): one table over the rule's words, a column a character by name and a row an action, worked out from
  // each sheet: Wren's Might betters the hatch, and only Ash can pick a lock.
  it('shows the GM each character’s figure for each action, over the words', async () => {
    const { world, campaignId, party } = table();
    open(world.db, campaignId, party);
    await waitFor(() => expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('false'));
    expect(rows()).toEqual([
      ['d8', 'Wren', 'Ash'],
      ['Listen', '1', '1'],
      ['Force a hatch', '1 to 3', '1 to 2'],
      ['Pick a lock', 'no figure', '1 to 5'],
    ]);
    const order = screen.getByRole('table').compareDocumentPosition(screen.getByText('Lean on it.'));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose (#1846): a skill typed in Edit is the figure on the GM's table, as on the character's own sheet; one stored
  // with no mark is only what creation filled, and the table keeps the setting's.
  it('has the skill typed in Edit, and not one that creation stored', async () => {
    const { world, campaignId, party } = table();
    world.tables.field_definitions.push({ id: 'field-locks', campaign_id: campaignId, applies_to: 'pc', key: 'locks', label: 'Locks', type: 'number', choices: [], field_group: '', sort_order: 1, show_on_card: false, hidden: false, fill: 'skills.locks', required: false, from_list: null, created_at: '2026-12-25T12:00:00Z' });
    const ash = world.tables.actors.find((a) => a.id === party[1]!.id)!;
    for (const [edited, shown] of [[['locks'], '1 to 7'], [[], '1 to 5']] as const) {
      Object.assign(ash, { fields: { locks: 7 }, edited_fields: edited });
      cleanup();
      open(world.db, campaignId, party);
      await waitFor(() => expect(rows().at(-1)).toEqual(['Pick a lock', 'no figure', shown]));
    }
  });

  // Purpose (pts-5, "No best figure is marked"): the best and the worst cell of a row are the same to the eye.
  it('marks no best figure', async () => {
    const { world, campaignId, party } = table();
    open(world.db, campaignId, party);
    await screen.findByText('1–3');
    const cells = [...document.querySelectorAll('tbody td')];
    expect(cells).toHaveLength(6);
    expect(new Set(cells.map((c) => `${c.className}|${c.getAttribute('style')}`)).size).toBe(1);
    expect(document.querySelector('tbody :is(strong, b, mark)')).toBeNull();
  });

  // Purpose: a rule with no action, and one whose only action nobody has a figure for, show their words alone.
  it('shows no table for a rule with no figure', async () => {
    const { world, campaignId, party } = table();
    open(world.db, campaignId, party);
    await screen.findByText('1–3');
    for (const [heading, words] of [['Turns', 'A candle stub.'], ['Omens', 'Ask the herons.']] as const) {
      await userEvent.click(screen.getByRole('button', { name: heading }));
      expect(screen.getByText(words)).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
    }
  });

  // Purpose (pts-4; hard rule 5): a player's reader draws no table and reads nobody's sheet, even when handed the party.
  it('gives a player no table, and never reads the party', async () => {
    const { world, campaignId, party } = table();
    const from = vi.spyOn(world.db, 'from');
    open(world.db, campaignId, party, false);
    expect(await screen.findByText('Lean on it.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(from).not.toHaveBeenCalledWith('actors');
  });

  // Purpose: while the sheets are read the head and the rows stand, their figures empty, so the words do not jump.
  it('stands empty while it reads', () => {
    const { world, campaignId, party } = table();
    const listen = { name: 'Listen', icon: null, skill: 'hark', own: null };
    render(<PartyFigures db={world.db} campaignId={campaignId} party={{ people: party, characters: undefined }} actions={[listen]} rulesSets={[]} stacked={false} />);
    expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('true');
    expect(rows()).toEqual([
      ['', 'Wren', 'Ash'],
      ['Listen', '', ''],
    ]);
  });

  // Purpose: a failed read says so in the table's place, and the rule stays.
  it('says when the sheets cannot be read, and keeps the rule', async () => {
    const { world, campaignId, party } = table();
    world.failTable('actors', 'offline');
    open(world.db, campaignId, party);
    expect(await screen.findByText('Couldn’t read the party’s figures. Close this and try again.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Lean on it.')).toBeTruthy();
  });

  // Purpose: with nobody in the party there is nothing to set out.
  it('shows no table for an empty party', async () => {
    const { world, campaignId } = table();
    open(world.db, campaignId, []);
    expect(await screen.findByText('Lean on it.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
