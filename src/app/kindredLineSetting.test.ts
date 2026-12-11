// The kindred abilities line read from a campaign as the app loads it (spec kindred-abilities-line, seam 1; ticket
// #780): a setting and a supplement read through settingInPlay, the supplement's kindred following the setting's rule by
// the cross-pack key (cl-1). Invented packs only: Fen Rules (the setting) and The Reed Zine (a supplement).
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { kindredAbilityLines, kindredChanges, kindredChangeWords, kindredLineWords, kindredsOf, type RuleInput } from '../modules/library/kindredLines.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { choicesInPlay, ruleChoiceKeys, settingInPlay, withPackChoices } from '../modules/library/settingInPlay.ts';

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

const onOff = { default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] };
const fen: CampaignEntry[] = [
  entry('fen-rules', 'option', 'open-lineages', 'Open lineages', onOff),
  entry('fen-rules', 'race', 'fenfolk', 'Fenfolk', { optionalAbilities: { whenOption: 'open-lineages=on', abilities: [{ name: 'Bog sight', effect: 'Sees through peat smoke.' }] } }),
];
const zine: CampaignEntry[] = [
  entry('reed-zine', 'race', 'hillfolk', 'Hillfolk', { byOption: { 'fen-rules:open-lineages=on': { abilities: [{ name: 'Stone sense', effect: 'Hears the stone.' }] } } }),
];
const entries = [...fen, ...zine];

/** The campaign's lines for Fen Rules' "Open lineages", as Rules for this campaign reads them. */
function linesAt(choice: string) {
  const setting = settingInPlay([link('fen-rules', 'Fen Rules', 1, { 'open-lineages': choice }), link('reed-zine', 'The Reed Zine', 2, {})], entries, null);
  const choices = withPackChoices(setting, choicesInPlay(setting));
  const rule: RuleInput = { choices: onOff.choices, keys: ruleChoiceKeys(setting, 'open-lineages', rowId('fen-rules')), current: choice };
  const kindreds = kindredsOf(entriesInPlay(setting.all), entries);
  return { setting, choices, kindreds, lines: kindredAbilityLines(kindreds, choices, rule).map((l) => kindredLineWords(l, rule).text) };
}

describe('the kindred line in a campaign (cl-1)', () => {
  // Purpose: the rule's keys are its bare id and its pack's keys, so a supplement's cross-pack key counts on the
  // setting's rule: the line names both the setting's kindred and the supplement's.
  it('a cross-pack key counts on the rule of the pack it names', () => {
    const { setting } = linesAt('off');
    expect(ruleChoiceKeys(setting, 'open-lineages', rowId('fen-rules'))).toEqual(['open-lineages', 'fen-rules:open-lineages']);
    expect(linesAt('off').lines).toEqual(['Turning it on also gives Fenfolk: Bog sight; Hillfolk: Stone sense.']);
    expect(linesAt('on').lines).toEqual(['Also gives Fenfolk: Bog sight; Hillfolk: Stone sense.']);
  });

  // Purpose: the reader reads the kindreds as the pack wrote them, not the setting's copy (which already carries the
  // current choice's abilities), and the setting's own reading of the kindreds does not change.
  it('reads the raw kindreds; the setting’s kindreds are as before', () => {
    const { setting } = linesAt('on');
    const abilities = (id: string) => ((setting.all.find((e) => e.kind === 'race' && e.packEntryId === id)!.data.abilities ?? []) as { name: string }[]).map((a) => a.name);
    expect(abilities('fenfolk')).toEqual(['Bog sight']);
    expect(abilities('hillfolk')).toEqual(['Stone sense']);
  });

  // Purpose: a second pack's option of the same id is not the copy the bare id reads, so its keys are its pack's only.
  it('a second pack’s option of the same id holds only its pack’s keys', () => {
    const moss = entry('moss-rules', 'option', 'open-lineages', 'Open lineages', onOff);
    const setting = settingInPlay([link('fen-rules', 'Fen Rules', 1, {}), link('moss-rules', 'Moss Rules', 2, {})], [...fen, moss], null);
    expect(ruleChoiceKeys(setting, 'open-lineages', rowId('moss-rules'))).toEqual(['moss-rules:open-lineages']);
    expect(ruleChoiceKeys(setting, 'open-lineages', rowId('no-such-pack'))).toEqual([]);
  });

  // Purpose: the "Change <rule>?" pop-up's words come from the choices before and after, read with the pack keys.
  it('the change’s gains, across packs', () => {
    const before = linesAt('off');
    const after = linesAt('on');
    expect(kindredChangeWords(kindredChanges(before.kindreds, before.choices, after.choices))).toEqual(['Fenfolk characters gain Bog sight.', 'Hillfolk characters gain Stone sense.']);
  });
});
