// @vitest-environment jsdom
// The import preview (ruled A by Francis, 2026-11-03). Invented packs only. What it checks:
//   * a pack that needs another (`meta.requires`) is labelled "Overlay", whatever its meta.kind; a plain setting
//     stays "Setting";
//   * a rules or overlay pack's `locations` (07 G-58) are listed as text, with nothing said about them being left out;
//   * a pack's top-level `gmReference` (07 G-55) is counted as GM reference panels, not called an unknown part;
//   * an id renamed by `replaces` that another attached pack still names is a line under "Good to know" (#343);
//   * an Update names the characters it changes, then its counts (0 left out), and its button says the campaigns (56-5, #318).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { NamingPack } from '../modules/library/renamedStillNamed.ts';
import type { LibraryPack } from '../modules/library/library.ts';
import { comparePacks, readPackJson } from '../modules/library/packFile.ts';
import { PackPreview } from './PackPreview.tsx';

afterEach(cleanup);

const show = (file: Record<string, unknown>, attached: NamingPack[] = []) => {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, ...file }));
  if (!read.ok) throw new Error(read.message);
  render(<PackPreview preview={{ mode: 'import', pack: read.pack }} busy={false} onSave={() => {}} onCancel={() => {}} attached={attached} />);
};
const classes = [{ id: 'lantern-warden', name: 'Lantern Warden' }];

describe('the import preview', () => {
  it('labels a pack with meta.requires "Overlay", even when its kind says homebrew or something unknown', () => {
    show({ meta: { name: 'Lantern Wardens', version: '0.1', kind: 'homebrew', requires: [{ packId: 'fen-rules' }] }, classes });
    expect(screen.getByText('Version 0.1, Overlay')).toBeTruthy();
    cleanup();
    show({ meta: { name: 'Bog Beasts', version: '0.1.0', kind: 'overlay', requires: [{ packId: 'fen-rules' }] }, classes });
    expect(screen.getByText('Version 0.1.0, Overlay')).toBeTruthy();
  });

  it('keeps "Setting" for a plain setting with no meta.requires', () => {
    show({ meta: { name: 'Fen Rules', version: '2', kind: 'setting' }, classes });
    expect(screen.getByText('Version 2, Setting')).toBeTruthy();
  });

  it('lists a pack\'s places as text, and doesn\'t say they were left out', () => {
    show({
      meta: { name: 'Lantern Wardens', kind: 'homebrew', requires: [{ packId: 'fen-rules' }] },
      classes,
      locations: [
        { id: 'the-reed-inn', name: 'The Reed Inn', type: 'building', playerView: { text: 'Smoke, eel stew and a low ceiling.' }, gm: { notes: 'The keeper fences stolen lanterns.' } },
        { id: 'the-old-weir', name: 'The Old Weir', type: 'location' },
      ],
    });
    expect(screen.getByText('Places, kept as text for now')).toBeTruthy();
    const inn = screen.getByText('The Reed Inn').closest('li');
    expect(inn?.textContent).toBe('The Reed Inn: Smoke, eel stew and a low ceiling.');
    expect(screen.getByText('The Old Weir').closest('li')?.textContent).toBe('The Old Weir');
    expect(screen.queryByText(/isn't a part/)).toBeNull();
    expect(screen.getByText(/2 places/)).toBeTruthy();
  });

  it('counts top-level GM reference panels and doesn\'t call them an unknown part', () => {
    show({ meta: { name: 'Lantern Wardens', kind: 'homebrew', requires: [{ packId: 'fen-rules' }] }, classes, gmReference: [{ id: 'lantern-lore', title: 'Lantern lore', entries: [{ heading: 'Wick', text: 'Burns blue.' }] }] });
    expect(screen.getByText(/1 GM reference panel\b/)).toBeTruthy();
    expect(screen.queryByText(/isn't a part/)).toBeNull();
  });

  const pearl = { id: 'marsh-pearl', name: 'Marsh pearl', category: 'gem' };
  const fenRules: NamingPack = { name: 'Fen rules', entries: [{ kind: 'item', packEntryId: 'marsh-pearl', name: 'Marsh pearl', data: pearl }] };

  // Purpose: an item id shared with an attached pack is listed, with the line saying which copy wins.
  it('lists an item id shared with an attached pack, and says the pack on top wins', () => {
    show({ meta: { name: 'Fen gear extras', kind: 'homebrew' }, items: [pearl] }, [fenRules]);
    expect(screen.getByText('Same item id as an attached pack')).toBeTruthy();
    expect(screen.getByText('Marsh pearl (marsh-pearl), also in Fen rules')).toBeTruthy();
    expect(screen.getByText('The pack on top wins; the other copy stays one tap away in Rules.')).toBeTruthy();
  });

  // Purpose: with no shared id the block is not shown.
  it('shows no clash block when no item id is shared', () => {
    show({ meta: { name: 'Fen gear extras', kind: 'homebrew' }, items: [{ ...pearl, id: 'reed-lantern', name: 'Reed lantern' }] }, [fenRules]);
    expect(screen.queryByText('Same item id as an attached pack')).toBeNull();
  });

  const lurker = { id: 'fen-lurker', name: 'Fen lurker', replaces: ['bog-lurker'] };
  const marsh = (statBlockIds: string[]): NamingPack => ({
    name: 'Fen setting',
    entries: [{ kind: 'table', packEntryId: 'wandering-marsh', name: 'Wandering marsh', data: { id: 'wandering-marsh', name: 'Wandering marsh', rows: [{ min: 1, max: 6, result: 'Lurkers', statBlockIds }] } }],
  });

  // Purpose: a supplement that renames "bog-lurker" to "fen-lurker", imported beside an attached pack whose table still
  // names "bog-lurker", says so under "Good to know" (the pack has no other notes).
  it('notes an id it renames that an attached pack still names', () => {
    show({ meta: { name: 'Mire zine', kind: 'setting' }, statBlocks: [lurker] }, [marsh(['bog-lurker'])]);
    expect(screen.getByText('Good to know')).toBeTruthy();
    expect(screen.getByText('Mire zine renames "bog-lurker" to "fen-lurker"; Fen setting still names "bog-lurker" in tables: "Wandering marsh".')).toBeTruthy();
  });

  // Purpose: no note, and no "Good to know" at all, when nothing attached names the old id.
  it('says nothing when no attached pack names the old id', () => {
    show({ meta: { name: 'Mire zine', kind: 'setting' }, statBlocks: [lurker] }, [marsh(['fen-lurker'])]);
    expect(screen.queryByText('Good to know')).toBeNull();
  });

  // Purpose: updating a pack doesn't hold its new file against its own old copy in the campaign.
  it("doesn't note the pack's own old copy when updating", () => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fen setting', kind: 'setting' }, statBlocks: [lurker] }));
    if (!read.ok) throw new Error(read.message);
    const target = { name: 'Fen setting' } as LibraryPack;
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks([], read.pack.entries), changes: [], campaigns: 0 }} busy={false} onSave={() => {}} onCancel={() => {}} attached={[marsh(['bog-lurker'])]} />);
    expect(screen.queryByText('Good to know')).toBeNull();
  });
});

describe('the Update preview (frame 56-5, #318)', () => {
  const before = [
    { kind: 'race' as const, packEntryId: 'ash-kin', name: 'Ash-kin', data: {} },
    { kind: 'spell' as const, packEntryId: 'mud-step', name: 'Mud step', data: {} },
  ];
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { name: 'The Reed Zine', kind: 'setting' }, races: [{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] }] }));
  if (!read.ok) throw new Error(read.message);
  const target = { name: 'The Reed Zine' } as LibraryPack;
  const changes = [
    { characterId: 'a-wren', name: 'Wren', campaignName: 'The Marsh Road', changes: ['Her kindred Ash-kin is now called Ash-born. She keeps it.'] },
    { characterId: 'a-pell', name: 'Pell', campaignName: 'Winter at Reedholm', changes: ['His spell Mud step is no longer in The Reed Zine. It stays on his sheet, marked Off.'] },
  ];
  const update = (over: { changes?: typeof changes; campaigns?: number } = {}) =>
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks(before, read.pack.entries), changes: over.changes ?? changes, campaigns: over.campaigns ?? 3 }} busy={false} onSave={() => {}} onCancel={() => {}} />);

  // Purpose: each changed character is named with their campaign and their sentence, under "2 characters it changes".
  it('names who it changes, with their campaigns and sentences', () => {
    update();
    expect(screen.getByText('Update The Reed Zine')).toBeTruthy();
    expect(screen.getByText('2 characters it changes')).toBeTruthy();
    expect(screen.getByText('Wren')).toBeTruthy();
    expect(screen.getByText('The Marsh Road')).toBeTruthy();
    expect(screen.getByText('His spell Mud step is no longer in The Reed Zine. It stays on his sheet, marked Off.')).toBeTruthy();
  });

  // Purpose: a count of 0 isn't drawn (nothing new or changed here), and a count's row opens its list.
  it('leaves out a count of 0 and opens a count’s list', () => {
    update();
    expect(screen.getByRole('button', { name: 'Renamed: 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Removed: 1' })).toBeTruthy();
    expect(screen.queryByText(/^New:/)).toBeNull();
    expect(screen.queryByText(/^Changed:/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Removed: 1' }));
    expect(screen.getByRole('dialog').textContent).toContain('Mud step');
  });

  // Purpose: with no character touched, no list and no "characters it changes" line are drawn.
  it('draws no names when the Update touches no character', () => {
    update({ changes: [] });
    expect(screen.queryByText(/it changes$/)).toBeNull();
  });

  // Purpose: the one accent button says how many campaigns the Update reaches: 0, 1 and 3.
  it('says the campaigns on its button', () => {
    for (const [campaigns, words] of [[0, 'Update'], [1, 'Update in 1 campaign'], [3, 'Update in 3 campaigns']] as const) {
      update({ campaigns });
      expect(screen.getByRole('button', { name: words })).toBeTruthy();
      cleanup();
    }
  });
});
