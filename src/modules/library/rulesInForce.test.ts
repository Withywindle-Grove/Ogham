// Which rules sets count before a campaign's setting is read (#2048, part 4): the same answer as the setting in play gives
// for the same packs and choices. Invented packs only.
import { describe, expect, it } from 'vitest';
import type { CampaignPack } from './campaignPacks.ts';
import type { PackEntry } from './packFile.ts';
import { rulesSetsInForce, type ChosenPack } from './rulesInForce.ts';
import { settingInPlay } from './settingInPlay.ts';

const entry = (kind: PackEntry['kind'], id: string, data: Record<string, unknown> = {}): PackEntry => ({ kind, packEntryId: id, name: id, data: { id, name: id, ...data } });
const onOff = (more: Record<string, unknown> = {}) => ({ choices: [{ id: 'off' }, { id: 'on' }], ...more });

interface Given {
  id: string;
  entries: PackEntry[];
  choices?: Record<string, string>;
  more?: Partial<CampaignPack>;
}
const linkOf = ({ id, choices = {}, more }: Given, priority: number): CampaignPack => ({
  id: `link-${id}`, campaignId: 'camp', packId: `row-${id}`, metaId: id, refId: id, name: id, shortName: id, version: '1', kind: 'homebrew',
  optionChoices: choices, priority, overrides: {}, campaignHomebrew: false, ...more,
});

/** The ids of the sets that count, by this reader and by the setting in play; both must be one answer. */
function both(given: Given[]): string[] {
  const links = given.map(linkOf);
  const here = rulesSetsInForce(given.map((g, at) => ({ entries: g.entries, choices: g.choices ?? {}, link: links[at]! }))).map(({ entry: e }) => e.packEntryId);
  const sent = given.flatMap((g, at) => g.entries.map((e) => ({ ...e, packId: links[at]!.packId })));
  expect(settingInPlay(links, sent, null).rulesSets.map((r) => r.id)).toEqual(here);
  return here;
}

const gated = entry('rulesSet', 'tidal', { option: 'tide=on' });
const plain = entry('rulesSet', 'fen-core');

describe('the rules sets in force, before the setting is read', () => {
  // Purpose: a stored choice counts, else the option's declared default; with neither, the set gives nothing.
  it('reads the choice, else the default, else nothing', () => {
    const at = (option: Record<string, unknown>, choices?: Record<string, string>) => both([{ id: 'fen', entries: [plain, entry('option', 'tide', option), gated], ...(choices ? { choices } : {}) }]);
    expect(at(onOff({ default: 'off' }), { tide: 'on' })).toEqual(['fen-core', 'tidal']);
    expect(at(onOff({ default: 'on' }))).toEqual(['fen-core', 'tidal']);
    expect(at(onOff({ default: 'off' }))).toEqual(['fen-core']);
    expect(at({ choices: [{ id: 'on' }, { id: 'off' }] })).toEqual(['fen-core']);
  });

  // Purpose: an option whose needed choice is not made reads its default, whatever is stored (07, `requires`).
  it('reads an option that needs another at its default until that one is made', () => {
    const at = (songs: string) => both([{ id: 'fen', entries: [entry('option', 'songs', onOff({ default: 'off' })), entry('option', 'tide', onOff({ default: 'off', requires: { songs: 'on' } })), gated], choices: { songs, tide: 'on' } }]);
    expect(at('off')).toEqual([]);
    expect(at('on')).toEqual(['tidal']);
  });

  // Purpose: a choice stored with one pack does not decide another pack's own option.
  it('reads an option by the choices of its own pack', () => {
    expect(both([{ id: 'fen', entries: [entry('option', 'tide', onOff({ default: 'off' })), gated] }, { id: 'moss', entries: [], choices: { tide: 'on' } }])).toEqual([]);
  });

  // Purpose: a key that names a pack reads that pack's option; one that names a pack not there is off.
  it('finds another pack’s option by the pack’s ids', () => {
    const at = (key: string, tide: string) => both([{ id: 'fen', entries: [entry('option', 'tide', onOff({ default: 'off' }))], choices: { tide } }, { id: 'reed', entries: [entry('rulesSet', 'reed-rules', { option: key })] }]);
    expect(at('fen:tide=on', 'on')).toEqual(['reed-rules']);
    expect(at('fen:tide=on', 'off')).toEqual([]);
    expect(at('moor:tide=on', 'on')).toEqual([]);
  });

  // Purpose: a set that a patch takes away, and one in an article the campaign does not allow, give nothing.
  it('leaves out a set a patch removes, and one of an article not allowed', () => {
    const patch = entry('patch', 'no-core', { byOption: 'tide=on', match: { kind: 'rulesSet', ids: ['fen-core'] }, option: null });
    const patched = (tide: string) => both([{ id: 'fen', entries: [plain, entry('option', 'tide', onOff({ default: 'off' })), patch], choices: { tide } }]);
    expect(patched('off')).toEqual(['fen-core']);
    expect(patched('on')).toEqual([]);
    const parts = [{ id: 'mire', name: 'The mire', kind: 'adventure' as const }];
    const inPart = (allowed: string) => both([{ id: 'fen', entries: [plain, entry('rulesSet', 'mire-rules', { part: 'mire' })], choices: { '$part:mire': allowed }, more: { parts } }]);
    expect(inPart('on')).toEqual(['fen-core', 'mire-rules']);
    expect(inPart('off')).toEqual(['fen-core']);
  });

  // Purpose: a setting's own toolkit that starts allowed counts with nothing stored, as the kind of its pack says.
  it('counts a set of a setting’s toolkit that starts allowed', () => {
    const parts = [{ id: 'tools', name: 'Fen tools', kind: 'toolkit' as const, startsOn: true as const }];
    const at = (kind: CampaignPack['kind']) => both([{ id: 'fen', entries: [plain, entry('rulesSet', 'tool-rules', { part: 'tools' })], more: { kind, parts } }]);
    expect(at('setting')).toEqual(['fen-core', 'tool-rules']);
    expect(at('homebrew')).toEqual(['fen-core']);
  });

  // Purpose: the Rules tab hands in the entries of the setting it has read; a set that was off then counts once its rule is
  // tried on, and the other way round.
  it('reads the entries of a setting read before afresh', () => {
    const fen = { id: 'fen', entries: [entry('option', 'tide', onOff({ default: 'off' })), gated] };
    const at = (stored: string, tried: string) => {
      const link = linkOf({ ...fen, choices: { tide: stored } }, 0);
      const { all } = settingInPlay([link], fen.entries.map((e) => ({ ...e, packId: link.packId })), null);
      return rulesSetsInForce([{ entries: all, choices: { tide: tried }, link }]).length;
    };
    expect([at('off', 'on'), at('on', 'off'), at('on', 'on')]).toEqual([1, 0, 1]);
  });

  // Purpose: a pack about to be added has no link yet, so nothing says its id: a key that names a pack nobody else is
  // finds it by its option.
  it('takes a pack with no ids for the one a key names', () => {
    const packs = (tide: string): ChosenPack[] => [{ entries: [entry('option', 'tide', onOff({ default: 'off' }))], choices: { tide } }, { entries: [entry('rulesSet', 'reed-rules', { option: 'fen:tide=on' })], choices: {} }];
    expect(rulesSetsInForce(packs('on'))).toHaveLength(1);
    expect(rulesSetsInForce(packs('off'))).toEqual([]);
  });
});
