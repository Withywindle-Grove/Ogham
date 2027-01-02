// @vitest-environment jsdom
// A kindred's better chances (`skillTargets`) read with the skill's name in the rules browser, never its id: a skill is
// a row of a rules set's `skills`, not an entry of its own. Invented packs, kindreds and skills only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CampaignPack } from '../modules/library/campaignPacks.ts';
import type { EntryKind } from '../modules/library/packFile.ts';
import { RulesBrowser } from './RulesBrowser.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const link = { campaignId: 'camp', version: '1', optionChoices: {}, campaignHomebrew: false, overrides: {} };
const fen: CampaignPack = { ...link, id: 'link-fen', packId: 'fen', name: 'Fen Rules', shortName: 'Fen Rules', kind: 'setting', priority: 1 };
const zine: CampaignPack = { ...link, id: 'link-zine', packId: 'zine', name: 'The Reed Zine', shortName: 'Reed Zine', kind: 'homebrew', priority: 2 };
const entry = (packId: string, kind: EntryKind, packEntryId: string, name: string, data: Record<string, unknown> = {}) => ({ packId, kind, packEntryId, name, data: { id: packEntryId, name, ...data } });

const fenRules = entry('fen', 'rulesSet', 'fen-rules', 'Fen rules', {
  skills: [
    { id: 'mud-trap', name: 'Find mud traps', default: 1 },
    { id: 'hark', name: 'Hark', default: 1 },
  ],
});
const zineRules = entry('zine', 'rulesSet', 'zine-rules', 'Zine rules', { skills: [{ id: 'mud-trap', name: 'Spot mud traps', default: 1 }] });
const bogFolk = (skillTargets: Record<string, unknown>) => entry('fen', 'race', 'bog-folk', 'Bog folk', { skillTargets });

/** The open kindred's "Skill targets" row: its term and all its words, in order. */
async function skillTargetsRow(): Promise<string> {
  await userEvent.setup().click(screen.getByRole('button', { name: /^Bog folk/ }));
  return screen.getByText('Skill targets').nextElementSibling?.textContent ?? '';
}

describe("a kindred's skill targets in the rules browser", () => {
  // Purpose: in the Rules library (one pack, no campaign) each skill reads by the name the pack's rules set gives it.
  it('in the Rules library: "Find mud traps 2", not "mud-trap 2"', async () => {
    render(<RulesBrowser gm entries={[fenRules, bogFolk({ 'mud-trap': 2, hark: 3 })]} />);
    expect(await skillTargetsRow()).toBe('Find mud traps 2, Hark 3');
  });

  // Purpose: in a campaign the name is the highest rules set's that names the skill (the zine's "Spot mud traps"); a
  // skill only the lower set names keeps that set's name.
  it("in a campaign: the highest rules set's name for the skill", async () => {
    render(<RulesBrowser gm={false} stack={[zine, fen]} entries={[fenRules, zineRules, bogFolk({ 'mud-trap': 2, hark: 3 })]} />);
    expect(await skillTargetsRow()).toBe('Spot mud traps 2, Hark 3');
  });

  // Purpose: a target that holds only in a situation ({ value, when }) names its skill too.
  it('a target that holds in a situation names its skill', async () => {
    render(<RulesBrowser gm entries={[fenRules, bogFolk({ 'mud-trap': { value: 3, when: 'wading' } })]} />);
    const row = await skillTargetsRow();
    expect(row).toContain('Find mud traps');
    expect(row).toContain('wading');
    expect(row).not.toContain('mud-trap');
  });

  // Purpose (#2532): a class's target for a situation names its skill as a kindred's does.
  it("a class's target that holds in a situation names its skill", async () => {
    render(<RulesBrowser gm entries={[fenRules, entry('fen', 'class', 'reed-hand', 'Reed Hand', { skillTargets: { 'mud-trap': { value: 3, when: 'wading' } } })]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /^Reed Hand/ }));
    const row = screen.getByText('Skill targets').nextElementSibling?.textContent ?? '';
    expect(row).toContain('Find mud traps');
    expect(row).toContain('wading');
    expect(row).not.toContain('mud-trap');
  });

  // Purpose (#2662, #2597): a trait's better chance names its skill too, inside its list; the raw `bonuses`, whose words
  // the trait says itself, are not listed.
  it("a trait's chance names its skill, and its bonuses are not listed", async () => {
    const keenEars = { id: 'keen-ears', name: 'Keen ears', notes: 'You hear the reeds move.', skillTargets: { 'mud-trap': 3 }, bonuses: [{ attack: 1 }] };
    render(<RulesBrowser gm entries={[fenRules, entry('fen', 'traitList', 'gifts', 'Hedge gifts', { entries: [keenEars] })]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /^Hedge gifts/ }));
    const words = document.body.textContent ?? '';
    expect(words).toContain('Find mud traps 3');
    expect(words).not.toContain('mud-trap');
    expect(words).not.toMatch(/bonuses/i);
  });

  // Purpose: the skill's name wins over an entry that has the same id (here a spell), which is another thing.
  it("a skill whose id is also a spell's reads the skill's name", async () => {
    render(<RulesBrowser gm entries={[fenRules, entry('fen', 'spell', 'hark', 'Harken to the reeds'), bogFolk({ hark: 3 })]} />);
    expect(await skillTargetsRow()).toBe('Hark 3');
  });

  // Purpose: a skill no rules set names never takes the name of an entry that has the same id (here a spell).
  it("a skill no rules set names doesn't read as the spell with its id", async () => {
    render(<RulesBrowser gm entries={[fenRules, entry('fen', 'spell', 'reed-call', 'Call of the reeds'), bogFolk({ 'reed-call': 3 })]} />);
    expect(await skillTargetsRow()).toBe('reed-call 3');
  });

  // Purpose: a skill no rules set names (or names blank) stays as the pack wrote it, so nothing is lost.
  it('a skill no rules set names keeps its id', async () => {
    render(<RulesBrowser gm entries={[entry('fen', 'rulesSet', 'fen-rules', 'Fen rules', { skills: [{ id: 'hark', name: ' ' }] }), bogFolk({ 'mud-trap': 2, hark: 3 })]} />);
    expect(await skillTargetsRow()).toBe('mud-trap 2, Hark 3');
  });
});
