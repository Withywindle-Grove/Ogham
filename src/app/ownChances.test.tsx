// @vitest-environment jsdom
// A player's own chances over a rule in Adventure (scene-build SB17; pts-4; page 97, 97-P35; #1691), from an invented pack
// on the stand-in database. What each figure is, is src/modules/characters/actionFigures.test.ts. In plain words:
//   * over the rule's words stand the player's own character and a row for each action: name, what changes it, the figure,
//     the figure in words for a screen reader; the book's words stay whole under them;
//   * where they cannot it says so, in words; a rule with no action, or none with anything to say, shows its words alone;
//   * nobody else's name, sheet or figure is read or drawn (hard rule 5), and the GM's reader never draws a player's own.
// That it is the Player tab's own figure on the whole screen: questSheet.test.tsx (9).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ruleFills, type Filled } from '../modules/library/fills.ts';
import type { CampaignPack } from '../modules/library/campaignPacks.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { settingInPlay, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { CampaignRuleReader } from './RuleReader.tsx';
import type { OwnCharacter } from './ownChances.ts';

const FEN = {
  meta: { id: 'fen', name: 'Fen Rules', kind: 'setting' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      abilities: [{ key: 'MIG', name: 'Might' }],
      gmReference: [
        {
          id: 'hatches',
          title: 'Hatches',
          rulesFor: 'adventuring',
          actions: [
            { name: 'Listen', icon: 'listen', die: 'd8', default: 2, fill: { classes: { 'latch-warden': 3 } } },
            { name: 'Force a hatch', die: 'd8', default: 2, fill: { ability: { from: 'MIG', column: 'hatches' } } },
            { name: 'Pick a lock', icon: 'lock', skill: 'locks' },
          ],
          entries: [{ text: 'Lean on it.', source: 'p. 12' }],
        },
        { id: 'turns', title: 'Turns', rulesFor: 'adventuring', entries: [{ text: 'A candle stub.' }] },
        { id: 'omens', title: 'Omens', rulesFor: 'adventuring', actions: [{ name: 'Read an omen', die: 'd8', default: 1, fill: { ability: { from: 'WIT', column: 'omens' } } }], entries: [{ text: 'Ask the herons.' }] },
      ],
    },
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

/** Wren the latch warden, strong, with no skill at locks. */
function wren(): OwnCharacter {
  const klass = { id: 'latch-warden', name: 'Latch Warden' };
  const who = { level: 1, classRef: 'latch-warden', raceRef: null, klass, race: null, bests: {} };
  const hooked = { 'abilityModifiers.MIG': { hatches: 1 } } as unknown as Filled;
  return { id: 'wren', name: 'Wren', initials: 'W', portraitAssetId: null, figures: { ...who, filled: { ...hooked, ...ruleFills([], who, hooked) } }, abilityName: (key) => (key === 'MIG' ? 'Might' : key) };
}

async function open({ gm = false, own = wren() as OwnCharacter | null, words = 'Lean on it.' } = {}) {
  setting.now = settingOf();
  const world = createFakeDb();
  const from = vi.spyOn(world.db, 'from');
  const rpc = vi.spyOn(world.db, 'rpc');
  render(<CampaignRuleReader db={world.db} userId="sam" campaignId="camp" gm={gm} own={own} onClose={() => {}} />);
  expect(await screen.findByText(words)).toBeTruthy();
  return { from, rpc };
}
const chances = () => screen.queryByRole('region', { name: 'Wren’s chances' });
/** Each row as it is heard: the words for the figure in place of its short form. */
const rows = () =>
  within(chances()!)
    .getAllByRole('listitem')
    .map((r) => [r.querySelector('.own-chances__words')!.firstElementChild!.textContent, r.querySelector('.own-chances__why')?.textContent ?? '', (r.querySelector('.visually-hidden') ?? r.lastElementChild!).textContent]);

describe('a player’s own chances (97-P35)', () => {
  // Purpose (SB17): the action, what changes it, the figure, in the pack's order; the skill they lack says so.
  it('shows each action with what changes it and its figure, over the book’s words', async () => {
    await open();
    expect(rows()).toEqual([
      ['Listen', 'Latch Warden', '1 to 3 on d8'],
      ['Force a hatch', 'Might +1', '1 to 3 on d8'],
      ['Pick a lock', 'Needs the skill', 'Cannot'],
    ]);
    expect(chances()!.compareDocumentPosition(screen.getByText('Lean on it.')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Fen Rules, p. 12')).toBeTruthy();
  });

  // Purpose: a rule with no action, and one whose only chance nobody can say, show their words alone.
  it('shows nothing over a rule it can say nothing of', async () => {
    await open();
    for (const [heading, words] of [['Turns', 'A candle stub.'], ['Omens', 'Ask the herons.']] as const) {
      await userEvent.click(screen.getByRole('button', { name: heading }));
      expect(screen.getByText(words)).toBeTruthy();
      expect(chances()).toBeNull();
    }
  });

  // Purpose (hard rule 5; pts-4): no other sheet is asked for, and no table of the party stands there.
  it('reads nobody’s sheet for it', async () => {
    const { from, rpc } = await open();
    expect(chances()).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(from).not.toHaveBeenCalledWith('actors');
    expect(rpc).not.toHaveBeenCalled();
  });

  // Purpose: with no character of their own, and in the GM's own reader, the rule stands alone.
  it('draws none without a character, or for the GM', async () => {
    await open({ own: null });
    expect(chances()).toBeNull();
    cleanup();
    await open({ gm: true });
    expect(chances()).toBeNull();
  });
});
