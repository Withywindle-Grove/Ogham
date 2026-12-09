// A pack's pick list is built from its own entries, before packs stack (#560; docs/specs/reader-faults.md, "#560, the
// list", Seam 1). Invented packs only: "Fen Rules" (`fen`) lists "Lantern Warden" and "Bog Mage" in its pick list;
// "Moss Rules" (`moss`) has its own "Lantern Warden" with the same id.
// What it checks:
//   * each pack's own list keeps its own member, with its own allowed state, whichever copy wins the stack;
//   * the winning copy is the one in `all`, as before, and creation's classes follow the stack.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { pickMembers } from '../modules/library/supplementList.ts';
import { ownEntriesOf, settingInPlay } from '../modules/library/settingInPlay.ts';

const groups = [{ id: 'callings', name: 'Callings' }, { id: 'allowed-classes', name: 'Allowed classes', parentId: 'callings', mode: 'pickMany' as const, of: 'classes' as const }];
const parts = [{ id: 'classes', name: 'Classes and levels', kind: 'rules' as const, group: 'callings' }];

const link = (packId: string, priority: number, optionChoices: Record<string, string> = {}, more: Partial<CampaignPack> = {}): CampaignPack => ({
  id: `link-${packId}`, campaignId: 'c', packId, name: packId, shortName: packId, version: '1', kind: 'setting', optionChoices, priority, overrides: {}, campaignHomebrew: false, ...more,
});
const cls = (packId: string, id: string, name: string, more: Record<string, unknown> = {}): CampaignEntry => ({ packId, kind: 'class', packEntryId: id, name, data: { id, name, ...more } });

/** Fen Rules on top of Moss Rules, both with "Lantern Warden"; Fen's choices as given. */
function twoPacks(fenChoices: Record<string, string> = {}, mossKind: CampaignPack['kind'] = 'setting') {
  const fen = link('fen', 2, fenChoices, { parts, groups });
  const moss = link('moss', 1, {}, { kind: mossKind });
  return settingInPlay(
    [fen, moss],
    [
      cls('fen', 'lantern-warden', 'Lantern Warden', { part: 'classes', group: 'allowed-classes' }),
      cls('fen', 'bog-mage', 'Bog Mage', { part: 'classes', group: 'allowed-classes' }),
      cls('moss', 'lantern-warden', 'Lantern Warden'),
    ],
    null,
  );
}

/** Fen Rules' pick list as the Rules tab builds it: its members and whether each is allowed. */
function fenList(setting: ReturnType<typeof twoPacks>, choices: Record<string, string> = {}) {
  const source = { kind: 'setting' as const, choices, supplement: { parts, groups, entries: ownEntriesOf(setting, 'fen'), writtenFor: '' } };
  return pickMembers(groups[1]!, source).map((m) => `${m.name}: ${m.allowed ? 'on' : 'off'}`);
}

describe('a pick list built from its own pack’s entries (#560)', () => {
  // Purpose: with both copies allowed, the setting's copy wins the stack and its list holds both its members, on.
  it('lists both members while the setting’s copy is on', () => {
    const setting = twoPacks();
    expect(fenList(setting)).toEqual(['Lantern Warden: on', 'Bog Mage: on']);
    expect(setting.all.find((e) => e.packEntryId === 'lantern-warden')?.packId).toBe('fen');
  });

  // Purpose: switched off in its own list, the setting's copy stays in that list, off, while the other pack's copy
  // wins the stack and creation still offers it from there.
  it('keeps the setting’s member in its own list, off, when the other pack’s copy wins', () => {
    const off = { '$pick:lantern-warden': 'off' };
    const setting = twoPacks(off);
    expect(fenList(setting, off)).toEqual(['Lantern Warden: off', 'Bog Mage: on']);
    expect(setting.all.find((e) => e.packEntryId === 'lantern-warden')?.packId).toBe('moss');
    expect(entriesInPlay(setting.all).filter((e) => e.kind === 'class').map((e) => `${e.packId}/${e.packEntryId}`).sort()).toEqual(['fen/bog-mage', 'moss/lantern-warden']);
    expect(ownEntriesOf(setting, 'moss').map((e) => e.packEntryId)).toEqual(['lantern-warden']);
  });

  // Purpose: a homebrew's copy is always on top of the stack; the setting's own copy still stays in its own list, on.
  it('keeps the setting’s member in its own list under a homebrew’s copy', () => {
    const setting = twoPacks({}, 'homebrew');
    expect(setting.all.find((e) => e.packEntryId === 'lantern-warden')?.packId).toBe('moss');
    expect(fenList(setting)).toEqual(['Lantern Warden: on', 'Bog Mage: on']);
  });

  // Purpose: a fixture built by hand, with no own entries, reads its pack's entries from `all`, as before.
  it('reads `all` when a setting has no own entries', () => {
    const setting = twoPacks();
    const byHand = { all: setting.all };
    expect(ownEntriesOf(byHand, 'fen').map((e) => e.packEntryId)).toEqual(['lantern-warden', 'bog-mage']);
  });
});
