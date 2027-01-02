// @vitest-environment jsdom
// The import preview (ruled A by Francis, 2026-11-03). Invented packs only. What it checks:
//   * a pack that needs another (`meta.requires`) is labelled "Overlay", whatever its meta.kind; a plain setting
//     stays "Setting";
//   * a rules or overlay pack's `locations` (07 G-58) are listed as text, with nothing said about them being left out;
//   * a pack's top-level `gmReference` (07 G-55) is counted as GM reference panels, not called an unknown part;
//   * an id renamed by `replaces` that another attached pack still names is a line under "Good to know" (#343);
//   * an Update names the characters it changes, and its button says the campaigns (56-5, #318);
//   * then what changed, one row a kind with its counts (a kind with nothing changed left out), a kind over 50 with a
//     find field, the places refreshed and kept with Compare, and why it changed, three then a fold (58-4 to 58-6, #384);
//   * a find that matches nothing reads "No item matches “quill”." with no list heads, and a list the find leaves
//     empty is not drawn, its head included (sdq-3, frames 74-B1 and 74-B3, #794).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { NamingPack } from '../modules/library/renamedStillNamed.ts';
import type { LibraryPack } from '../modules/library/library.ts';
import { comparePacks, readPackJson } from '../modules/library/packFile.ts';
import type { KeptPlaceLine } from '../modules/expedition/updatePlaces.ts';
import { PackPreview, type Preview } from './PackPreview.tsx';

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

  // Purpose: an item id shared with an attached pack is listed, and the line saying which copy wins stands behind the
  // ⓘ beside the heading, not on the face (#1133 C, R4-11).
  it('lists an item id shared with an attached pack, and says behind its ⓘ that the pack on top wins', () => {
    show({ meta: { name: 'Fen gear extras', kind: 'homebrew' }, items: [pearl] }, [fenRules]);
    expect(screen.getByText('Same item id as an attached pack')).toBeTruthy();
    expect(screen.getByText('Marsh pearl (marsh-pearl), also in Fen rules')).toBeTruthy();
    expect(screen.queryByText('The pack on top wins; the other copy stays one tap away in Rules.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'The pack on top wins; the other copy stays one tap away in Rules.' }));
    expect(within(screen.getByRole('dialog')).getByText('The pack on top wins; the other copy stays one tap away in Rules.')).toBeTruthy();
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

  // Purpose: a supplement's patch naming an ability the attached setting's class doesn't have is named under "Good to
  // know", so the GM sees that change won't be made (cl-3, #607); one naming an ability the class has says nothing.
  it("names a patch's list member an attached pack's entry lacks", () => {
    const fen: NamingPack = { name: 'Fen setting', entries: [{ kind: 'class', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: { id: 'lantern-warden', name: 'Lantern Warden', abilities: [{ id: 'wade', name: 'Wade', level: 1 }] } }] };
    const patch = (path: string) => ({ meta: { name: 'The Reed Zine', kind: 'setting' }, options: [{ id: 'lamps', name: 'Lamps', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }], patches: [{ byOption: 'lamps=on', match: { kind: 'class', ids: ['lantern-warden'] }, change: { [path]: 1 } }] });
    show(patch('abilities[name=Read runes].level'), [fen]);
    expect(screen.getByText('The Reed Zine’s change to Lantern Warden can’t find “Read runes” in its abilities, so it isn’t made.')).toBeTruthy();
    cleanup();
    show(patch('abilities[name=Wade].level'), [fen]);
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
  type Extra = Partial<Pick<Extract<Preview, { mode: 'update' }>, 'renamedUsers' | 'places' | 'changelog'>>;
  const update = (over: { changes?: typeof changes; campaigns?: number } & Extra = {}) =>
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks(before, read.pack.entries), changes: over.changes ?? changes, campaigns: over.campaigns ?? 3, ...(over.renamedUsers ? { renamedUsers: over.renamedUsers } : {}), ...(over.places ? { places: over.places } : {}), ...(over.changelog ? { changelog: over.changelog } : {}) }} busy={false} onSave={() => {}} onCancel={() => {}} />);

  // Purpose: each changed character is named with their campaign and their sentence, under "2 characters it changes".
  it('names who it changes, with their campaigns and sentences', () => {
    update();
    expect(screen.getByText('Update The Reed Zine')).toBeTruthy();
    expect(screen.getByText('2 characters it changes')).toBeTruthy();
    expect(screen.getByText('Wren')).toBeTruthy();
    expect(screen.getByText('The Marsh Road')).toBeTruthy();
    expect(screen.getByText('His spell Mud step is no longer in The Reed Zine. It stays on his sheet, marked Off.')).toBeTruthy();
  });

  // Purpose (58-4, #384): under the names, What changed has one row a kind with its counts, a kind with nothing
  // changed left out; a row opens its list, a rename with its old name and who uses it.
  it('groups what changed by kind, leaves out a kind with nothing changed, and opens a kind’s list', () => {
    update({ renamedUsers: new Map([['race/ash-born', ['Wren']]]) });
    const head = screen.getByRole('heading', { name: 'What changed' });
    expect(screen.getByRole('heading', { name: '2 characters it changes' }).compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Races, 1 renamed' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Spells, 1 removed' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Items/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Races, 1 renamed' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Ash-born');
    expect(dialog.textContent).toContain('was Ash-kin. Wren uses it.');
    // One list alone has no find field (a kind of 50 or fewer) and no head of its own.
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  // Purpose (58-4, critique 3): a kind of more than 50 has a find field; typing narrows its list; 9,999 fits its words.
  it('gives a kind over 50 a find field that narrows its list, and writes large counts with a comma', () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ kind: 'item' as const, packEntryId: `reed-${i}`, name: `Reed token ${i}`, data: {} }));
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks([], many), changes: [], campaigns: 1 }} busy={false} onSave={() => {}} onCancel={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Items, 51 new' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find an item' }), { target: { value: 'token 50' } });
    expect(screen.getByRole('dialog').querySelectorAll('li')).toHaveLength(1);
    cleanup();
    const lots = Array.from({ length: 9999 }, (_, i) => ({ kind: 'item' as const, packEntryId: `r-${i}`, name: `R ${i}`, data: {} }));
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks(lots, lots.map((e) => ({ ...e, data: { v: 2 } }))), changes: [], campaigns: 1 }} busy={false} onSave={() => {}} onCancel={() => {}} />);
    expect(screen.getByRole('button', { name: 'Items, 9,999 reworded' })).toBeTruthy();
  });

  // Purpose (sdq-3, frame 74-B1): a find that matches nothing shows one quiet line and no list heads; while some lists
  // still match, a list with no match is not drawn, its head included; the find keeps what was typed.
  it('shows one line for a find that matches nothing, and leaves out a list with no match', () => {
    const gone = [{ kind: 'item' as const, packEntryId: 'reed-lamp', name: 'Reed lamp', data: {} }];
    const many = Array.from({ length: 60 }, (_, i) => ({ kind: 'item' as const, packEntryId: `reed-${i}`, name: `Reed token ${i}`, data: {} }));
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks(gone, many), changes: [], campaigns: 1 }} busy={false} onSave={() => {}} onCancel={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Items, 1 removed, 60 new' }));
    const dialog = screen.getByRole('dialog');
    const findField = screen.getByRole('searchbox', { name: 'Find an item' });
    expect(dialog.textContent).toContain('Removed');
    expect(dialog.textContent).toContain('New');
    fireEvent.change(findField, { target: { value: 'lamp' } });
    expect(dialog.querySelectorAll('li')).toHaveLength(1);
    expect(dialog.textContent).toContain('Removed');
    expect(dialog.textContent).not.toContain('New');
    // The status is there and empty while some list matches, so a screen reader hears the line when it fills.
    expect(screen.getByRole('status').textContent).toBe('');
    fireEvent.change(findField, { target: { value: ' quill ' } });
    expect(screen.getByRole('status').textContent).toBe('No item matches “quill”.');
    expect(dialog.querySelectorAll('li, ul')).toHaveLength(0);
    expect(dialog.textContent).not.toContain('Removed');
    expect((findField as HTMLInputElement).value).toBe(' quill ');
  });

  // Purpose (#476): a find that changes a long list's rows swaps the list whole, never row by row: Safari counts every
  // bullet left again after each row taken out, 16 s for 9,999. One that changes no row leaves the list as it is.
  it('swaps a kind’s list whole when the find changes its rows, and keeps it when it changes none', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ kind: 'item' as const, packEntryId: `reed-${i}`, name: `Reed token ${i}`, data: {} }));
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks([], many), changes: [], campaigns: 1 }} busy={false} onSave={() => {}} onCancel={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Items, 200 new' }));
    const list = () => screen.getByRole('dialog').querySelector('ul')!;
    const find = (value: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Find an item' }), { target: { value } });
    const whole = list();
    find('reed');
    expect(list()).toBe(whole);
    find('token 199');
    expect(whole.isConnected).toBe(false);
    expect(whole.children).toHaveLength(200);
    expect([...list().children].map((row) => row.textContent)).toEqual(['Reed token 199']);
  });

  const place = (over: Partial<KeptPlaceLine> = {}): KeptPlaceLine => ({
    placeId: 'place-mill',
    name: 'The Sunken Mill',
    campaignName: 'The Marsh Road',
    shownKept: 0,
    notesEmptied: false,
    compare: () => [{ label: 'What the players see', mine: 'A tall mill, its wheel still.', book: [{ text: 'A tall mill ', changed: false }, { text: 'on stilts.', changed: true }] }],
    ...over,
  });

  // Purpose (58-5, A-I2, p58-10): the places' section says how many take the book's new words and where, names each
  // kept place with "Book’s words changed." and Compare, the parts players saw, and a campaign another GM runs.
  it('lists the places refreshed and kept, and a campaign another GM runs', () => {
    update({
      places: {
        refreshed: [{ placeId: 'place-lock', name: 'The Fen Lock', campaignName: 'The Marsh Road' }],
        refreshedIn: ['The Marsh Road'],
        emptied: [],
        emptiedIn: [],
        kept: [place(), place({ placeId: 'place-shed', name: '4. The Customs Shed', campaignName: 'Winter at Reedholm', shownKept: 2 })],
        others: [{ campaignId: 'c-hollow', campaignName: 'Reed Hollow', gmName: 'Ada' }],
      },
    });
    expect(screen.getByRole('heading', { name: 'Places in your campaigns' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1 takes the book’s new words, In The Marsh Road' })).toBeTruthy();
    expect(screen.getByText('2 keep your words')).toBeTruthy();
    expect(screen.getByText('The Marsh Road. Book’s words changed.')).toBeTruthy();
    expect(screen.getByText('Winter at Reedholm. Book’s words changed. 2 parts players saw kept.')).toBeTruthy();
    expect(screen.getByText('Reed Hollow is run by Ada: its places stay as they are.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '1 takes the book’s new words, In The Marsh Road' }));
    expect(screen.getByRole('dialog').textContent).toContain('The Fen Lock');
  });

  // Purpose (#2472; 134-5, 134-6): the card says in how many places, and where, old notes are emptied, a kept place's line
  // too; its pop-up names them, and why is behind its ⓘ.
  it('says which places have their old notes emptied, and why', () => {
    const shed = { placeId: 'place-shed', name: 'The Customs Shed', campaignName: 'Winter at Reedholm' };
    update({
      places: {
        refreshed: [],
        refreshedIn: [],
        emptied: [shed, { placeId: 'place-mill', name: 'The Sunken Mill', campaignName: 'The Marsh Road' }],
        emptiedIn: ['Winter at Reedholm', 'The Marsh Road'],
        kept: [place({ notesEmptied: true })],
        others: [],
      },
    });
    expect(screen.queryByText(/new words/)).toBeNull();
    expect(screen.getByText('The Marsh Road. Book’s words changed. Old notes emptied.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Old notes emptied in 2, In Winter at Reedholm and The Marsh Road$/ }));
    const dialog = screen.getByRole('dialog', { name: 'Old notes emptied' });
    expect(within(dialog).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['The Customs ShedWinter at Reedholm', 'The Sunken MillThe Marsh Road']);
    expect(dialog.textContent).not.toContain('An older import');
    fireEvent.click(within(dialog).getByRole('button', { name: /^An older import copied/ }));
    expect(screen.getByText('An older import copied lines of the book into your notes. The place’s page shows those lines itself now, so the copies go. A note with a word of yours in it stays.')).toBeTruthy();
  });

  // Purpose (#2472): an Update whose only change to the places is emptied notes still draws the section, and one that
  // empties none has no row about notes.
  it('draws the section for emptied notes alone, and no such row without any', () => {
    const { unmount } = update({ places: { refreshed: [], refreshedIn: [], emptied: [{ placeId: 'p', name: 'The Fen Lock', campaignName: 'The Marsh Road' }], emptiedIn: ['The Marsh Road'], kept: [], others: [] } });
    expect(screen.getByRole('button', { name: 'Old notes emptied in 1, In The Marsh Road' })).toBeTruthy();
    unmount();
    update({ places: { refreshed: [], refreshedIn: [], emptied: [], emptiedIn: [], kept: [place()], others: [] } });
    expect(screen.queryByText(/Old notes emptied/)).toBeNull();
  });

  // Purpose (sitting C of #476, 4 Dec, ruled A; p58 Empty row): the places' section is not drawn when the only campaign
  // with places is one another GM runs; the reader's own campaigns made none.
  it('draws no places section when the only campaign with places is another GM’s', () => {
    update({ places: { refreshed: [], refreshedIn: [], emptied: [], emptiedIn: [], kept: [], others: [{ campaignId: 'c-hollow', campaignName: 'Reed Hollow', gmName: 'Ada' }] } });
    expect(screen.queryByRole('heading', { name: 'Places in your campaigns' })).toBeNull();
    expect(screen.queryByText(/Reed Hollow is run by/)).toBeNull();
  });

  // Purpose (review of #476, nit 6): two campaigns run by other GMs that share a name are both named, each its own line.
  it('names two other GMs’ campaigns that share a name, each once', () => {
    update({
      places: {
        refreshed: [],
        refreshedIn: [],
        emptied: [],
        emptiedIn: [],
        kept: [place()],
        others: [
          { campaignId: 'c-hollow-1', campaignName: 'Reed Hollow', gmName: 'Ada' },
          { campaignId: 'c-hollow-2', campaignName: 'Reed Hollow', gmName: 'Bram' },
        ],
      },
    });
    expect(screen.getByText('Reed Hollow is run by Ada: its places stay as they are.')).toBeTruthy();
    expect(screen.getByText('Reed Hollow is run by Bram: its places stay as they are.')).toBeTruthy();
  });

  // Purpose (#384's picture, driver's note b): a kind's list sorts the numbers in names as numbers, "2" before "10".
  it('sorts the numbers in a kind’s names as numbers', () => {
    const rooms = [10, 2, 1].map((n) => ({ kind: 'item' as const, packEntryId: `room-${n}`, name: `Room ${n}`, data: {} }));
    render(<PackPreview preview={{ mode: 'update', target, pack: read.pack, diff: comparePacks([], rooms), changes: [], campaigns: 1 }} busy={false} onSave={() => {}} onCancel={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Items, 3 new' }));
    expect([...screen.getByRole('dialog').querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Room 1', 'Room 2', 'Room 10']);
  });

  // Purpose (58-6, critique 4): Compare shows the GM's words beside the book's, the book's changed words underlined and
  // said to a screen reader.
  it('opens Compare with the GM’s words beside the book’s, the changes underlined', () => {
    update({ places: { refreshed: [], refreshedIn: [], emptied: [], emptiedIn: [], kept: [place()], others: [] } });
    fireEvent.click(screen.getByRole('button', { name: 'Compare The Sunken Mill, The Marsh Road' }));
    const dialog = screen.getByRole('dialog', { name: 'The Sunken Mill' });
    expect(dialog.textContent).toContain('A tall mill, its wheel still.');
    expect(dialog.querySelector('u')?.textContent).toBe('on stilts.');
    expect(dialog.textContent).toContain('changed: on stilts., end of change');
  });

  // Purpose (#1133 C, R4-14): Compare's "The book's changed words are underlined." is gone from its face and opens from
  // the ⓘ beside the book's head.
  it('says what the underline means behind the ⓘ beside the book’s words, not on the face', () => {
    update({ places: { refreshed: [], refreshedIn: [], emptied: [], emptiedIn: [], kept: [place()], others: [] } });
    fireEvent.click(screen.getByRole('button', { name: 'Compare The Sunken Mill, The Marsh Road' }));
    const dialog = screen.getByRole('dialog', { name: 'The Sunken Mill' });
    expect(within(dialog).queryByText('The book’s changed words are underlined.')).toBeNull();
    // The top head (wide) and the first part's head (narrow) each hold it; CSS shows one.
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'The book’s changed words are underlined.' })[0]!);
    expect(within(screen.getByRole('dialog', { name: 'The book’s new words' })).getByText('The book’s changed words are underlined.')).toBeTruthy();
  });

  // Purpose (#1133 C, R3-37): the preview's Cancel draws its icon at the left of its word.
  it('draws Cancel with its icon', () => {
    show({ meta: { name: 'Fen gear extras', kind: 'homebrew' }, items: [{ id: 'reed-lantern', name: 'Reed lantern', category: 'gem' }] });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel.firstElementChild?.tagName.toLowerCase()).toBe('svg');
  });

  // Purpose (58-5, p58-12): why it changed shows three notes by date, newest first, the rest folded with their count.
  it('shows why it changed, three notes then a fold', () => {
    const note = (day: number) => ({ version: String(day), date: `2026-11-${String(day).padStart(2, '0')}`, text: `Note of the ${day}th.` });
    update({ changelog: [28, 20, 12, 10, 6, 4, 2].map(note) });
    expect(screen.getByRole('heading', { name: 'Why it changed' })).toBeTruthy();
    expect(screen.getByText('28 November')).toBeTruthy();
    expect(screen.getByText('Note of the 12th.')).toBeTruthy();
    expect(screen.getByText('4 more')).toBeTruthy();
    expect(screen.getByText('2 to 10 November')).toBeTruthy();
  });

  // Purpose (58's Empty state): no places made from the pack and no changelog draw no section at all.
  it('draws no places or why section when there are none', () => {
    update({ places: { refreshed: [], refreshedIn: [], emptied: [], emptiedIn: [], kept: [], others: [] }, changelog: [] });
    expect(screen.queryByRole('heading', { name: 'Places in your campaigns' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Why it changed' })).toBeNull();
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
