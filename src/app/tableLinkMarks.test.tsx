// @vitest-environment jsdom
// A pack's link marks in its tables and in the rules browser (#2071; 07 Links; pw-5, the Link in text): the marks are
// never shown raw. Invented setting only (hard rule 2). Purposes:
//   In a table that is only read (the GM reference, Table library ›), a link to a thing this person's setting holds
//   opens it; one to a thing it does not hold is its label, so nobody learns more than the words.
//   In a row that is itself a tap, what the tap records and what a list says, a link is its label.
//   In the rules browser, an entry's notes and its lines follow the same rule; one pack's entries alone (the library)
//   have no setting to open a link from.
//   The weather's words, which the database keeps as the pack wrote them, read as labels.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import type { LogEntry, LogWords } from '../core/events.ts';
import { checkRollSentence } from '../modules/expedition/checkLog.ts';
import { readByHandSentence } from '../modules/expedition/clockLog.ts';
import type { EncounterCard } from '../modules/expedition/encounterPlay.ts';
import { toCheckResult } from '../modules/expedition/reminderPlay.ts';
import { readTable } from '../modules/expedition/tables.ts';
import { toWeatherRoll, weatherTagParts } from '../modules/expedition/weatherPlay.ts';
import { weatherTableRows } from '../modules/expedition/weatherSheet.ts';
import { buildReference, searchReference } from '../modules/library/gmReference.ts';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import { EncounterWaitingSource } from './EncounterWaiting.tsx';
import { startWords } from './encounterWords.ts';
import { TableListItem, TableRoll, TableRollPopUp, TableRows, TablesLibrary, type TableTap } from './EncounterTables.tsx';
import { ReferenceBook } from './GmReference.tsx';
import { linkDetailsOf } from './placeLinesAtHand.ts';
import { RulesBrowser } from './RulesBrowser.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

const FEN: CampaignPack = { id: 'link-fen', campaignId: 'c', packId: 'fen', name: 'Fen rules', shortName: 'Fen', version: '1', kind: 'setting', optionChoices: {}, priority: 0, overrides: {}, campaignHomebrew: false };

const entry = (kind: CampaignEntry['kind'], packEntryId: string, name: string, data: Record<string, unknown>): CampaignEntry => ({ kind, packId: 'fen', packEntryId, name, data });
const lurker = entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A thing of reeds and mud.' });

/** The first row names a creature the setting holds, the second a person it does not. */
const SIGHTINGS = {
  die: 'd6',
  description: 'Who walks by [[item:reed-lantern|lantern light]].',
  note: 'Roll at [[place:black-weir|the weir]].',
  rows: [
    { min: 1, max: 3, result: '[[statBlock:bog-lurker|Bog lurkers]] rise', note: 'Driven by [[npc:old-tom|the ferryman]].' },
    { min: 4, max: 6, result: 'A lamp, held by [[npc:old-tom|the ferryman]]' },
  ],
};
const sightings = entry('table', 'fen-sightings', 'Fen sightings', SIGHTINGS);
const table = () => ({ ...readTable('fen-sightings', 'Fen sightings', SIGHTINGS)!, packId: 'fen' });
const links = linkDetailsOf({ packs: [FEN], entries: [sightings, lurker] });

const noRawMarks = () => {
  expect(document.body.textContent).not.toContain('[[');
  expect(document.body.textContent).not.toContain('old-tom');
};

describe('a table that is only read', () => {
  /** The rows' words with the marks gone, the known creature a link that opens, the unknown person plain words. */
  const readsWithItsLinks = async (name: string) => {
    const list = within(screen.getByRole('list', { name }));
    expect(list.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1–3Bog lurkers riseDriven by the ferryman.', '4–6A lamp, held by the ferryman']);
    expect(screen.getByText(/Who walks by lantern light\./)).toBeTruthy();
    expect(screen.getByText(/Roll at the weir\./)).toBeTruthy();
    noRawMarks();
    expect(list.getAllByRole('link').map((l) => l.textContent)).toEqual(['Bog lurkers']);
    fireEvent.click(list.getByRole('link', { name: 'Bog lurkers' }));
    expect(within(await screen.findByRole('dialog', { name: 'Bog lurker' })).getByText(/A thing of reeds and mud\./)).toBeTruthy();
  };

  it.fails('in the GM reference: a link the setting holds opens its entry, any other is its label', async () => {
    const panel = entry('rulesSet', 'fen-rules', 'Rules', { gmReference: [{ id: 'fen', title: 'Fen', entries: [{ heading: 'Wading', text: 'Slow going.', tableId: 'fen-sightings' }] }] });
    render(<ReferenceBook campaignId="c" packs={[FEN]} entries={[sightings, lurker, panel]} />);
    fireEvent.click(screen.getByRole('button', { name: /^Fen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the table ›' }));
    await readsWithItsLinks('Fen sightings');
  });

  it.fails('in Table library ›: the list says labels, the open table has its links', async () => {
    render(<TablesLibrary tables={new Map([['fen-sightings', table()]])} pinned={null} describe={(row) => row.note} {...{ links }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Table library ›' }));
    expect(screen.getByRole('button', { name: /Who walks by lantern light\./ })).toBeTruthy();
    noRawMarks();
    fireEvent.click(screen.getByRole('button', { name: /Fen sightings/ }));
    await readsWithItsLinks('Fen sightings');
  });

  it.fails('without a setting to read, every link is its label', () => {
    render(<TableRows table={table()} trail={['Fen sightings']} column={null} lit={null} describe={(row) => row.note} leadsTo={() => null} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1–3Bog lurkers riseDriven by the ferryman.', '4–6A lamp, held by the ferryman']);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('a row that is itself a tap', () => {
  const tapped = (tap: TableTap | undefined) => {
    expect(tap?.words).toBe('Bog lurkers rise');
    expect(tap?.rowText).toBe('Fen sightings: Bog lurkers rise');
  };

  it.fails('in the "Roll…" pop-up: the row says labels and holds no link, and the tap records labels', () => {
    const onRow = vi.fn<(tap: TableTap) => void>();
    render(<TableRollPopUp title="Fen sightings" table={table()} tables={new Map([['fen-sightings', table()]])} describe={(row) => row.note} onRow={onRow} onClose={() => undefined} />);
    noRawMarks();
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /Bog lurkers rise.*Driven by the ferryman\./ }));
    tapped(onRow.mock.calls[0]?.[0]);
  });

  /** The rows say labels and hold no link, though the setting could open one, and the tap records labels. */
  const saysLabels = (book: boolean, role: 'radio' | 'button') => {
    const onTap = vi.fn<(tap: TableTap) => void>();
    render(<TableRows book={book} table={table()} trail={['Fen sightings']} column={null} lit={null} describe={(row) => row.note} leadsTo={() => null} onTap={onTap} {...{ links }} />);
    noRawMarks();
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole(role, { name: /Bog lurkers rise/ }));
    tapped(onTap.mock.calls[0]?.[0]);
  };

  it.fails('in the encounter tables: the same, even where the setting could open the link', () => {
    saysLabels(true, 'radio');
  });

  it.fails('in a table opened from a place: the same, even where the setting could open the link', () => {
    saysLabels(false, 'button');
  });

  it.fails('a typed roll reads the row with its labels', () => {
    render(<TableRoll table={table()} column={null} onRead={() => undefined} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Read the row' }));
    expect(screen.getByRole('status').textContent).toBe('A lamp, held by the ferryman');
  });

  it.fails('a table in a list says its description with labels', () => {
    render(<TableListItem table={table()} tag="" onOpen={() => undefined} />);
    expect(screen.getByRole('button').textContent).toContain('Who walks by lantern light.');
  });
});

describe('a hit on the encounter card', () => {
  // A hit tapped before #2071: the database still holds its row's words with the marks.
  const stored = (change: Record<string, unknown>) =>
    toCheckResult({ id: 'h', campaign_id: 'c', expedition_id: 'e', check_key: 'mode:h', name: 'Fen', source: 'mode', outcome: 'hit', table_id: 'fen-sightings', roll: '1–3', row_text: 'Fen sightings: [[statBlock:bog-lurker|Bog lurkers]] rise', ...change });
  const cardOf = (hit: ReturnType<typeof toCheckResult>): EncounterCard => ({ encounter: { id: 'h', campaignId: 'c', expeditionId: 'e', checkResultId: 'h', watch: null, state: 'waiting', createdAt: '2026-11-03T20:00:00Z', version: 1 }, hit });
  const tables = new Map([['fen-sightings', table()]]);

  it.fails('says the row and its note with labels', () => {
    render(<EncounterWaitingSource cards={[cardOf(stored({}))]} tables={tables} statBlock={() => null} onDone={() => undefined} />);
    expect(screen.getByText('Bog lurkers rise')).toBeTruthy();
    expect(screen.getByText('Driven by the ferryman.')).toBeTruthy();
    noRawMarks();
  });

  it.fails('starts "Reveal to players" from labels, so no id goes to a player', () => {
    expect(startWords(cardOf(stored({})), tables, null)).toBe('Bog lurkers rise');
    expect(stored({ note: 'Ask [[npc:old-tom|the ferryman]].' }).note).toBe('Ask the ferryman.');
    expect(stored({ row_text: null, note: '  ' })).toMatchObject({ rowText: null, note: null });
  });

  it.fails('reads with labels in an older log line', () => {
    const entry = { main: { after: { roll: '1–3', row_text: 'Fen sightings: [[statBlock:bog-lurker|Bog lurkers]] rise' } }, events: [] } as unknown as LogEntry;
    const words = { by: (said: string) => `You ${said}` } as unknown as LogWords;
    expect(checkRollSentence(entry, words)).toBe('You rolled 1–3 for a hit: Fen sightings: Bog lurkers rise');
    expect(readByHandSentence(entry, words)).toBe('You rolled 1–3 by hand: Fen sightings: Bog lurkers rise');
  });
});

describe('a stat block', () => {
  const warden = { description: 'Serves [[npc:old-tom|the ferryman]].', fields: { Attacks: '1 × [[item:reed-spear|spear]]' }, abilities: ['Hates [[item:reed-lantern|lamps]].', { name: '[[spell:mire|Mire]]', note: 'As [[spell:mire|the spell]].' }] };

  it.fails('says its description, figures and abilities with labels', () => {
    const shown = layOutStatBlock(warden, null);
    expect(shown.notes).toEqual(['Serves the ferryman.']);
    expect(shown.line).toEqual([{ label: 'Attacks', value: '1 × spear' }]);
    expect(shown.abilities).toEqual([{ name: '', note: 'Hates lamps.' }, { name: 'Mire', note: 'As the spell.' }]);
  });

  // Purpose: a row with no note says its creature's description, which may be another pack's than the table's: a link in
  // it never opens the table's own pack's creature of the same id.
  it.fails('named by a row of another pack’s table: its description’s links are labels', () => {
    const MARSH: CampaignPack = { ...FEN, id: 'link-marsh', packId: 'marsh', refId: 'marsh', name: 'Marsh', shortName: 'Marsh' };
    const heron: CampaignEntry = { ...entry('statBlock', 'heron', 'Heron', { description: 'Hunts the [[statBlock:eel|eel]].' }), packId: 'marsh' };
    const wading = entry('table', 'fen-wading', 'Fen wading', { die: 'd4', rows: [{ min: 1, max: 4, result: 'A tall bird', statBlockRef: 'marsh:heron' }] });
    render(<ReferenceBook campaignId="c" packs={[FEN, MARSH]} entries={[wading, heron, entry('statBlock', 'eel', 'Fen eel', { description: 'Long.' })]} />);
    fireEvent.click(screen.getByRole('button', { name: /^Tables/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Fen wading/ }));
    expect(screen.getByText('Hunts the eel.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('an entry in the rules browser', () => {
  const lantern = entry('item', 'reed-lantern', 'Reed lantern', { notes: 'A [[statBlock:bog-lurker|bog lurker]] shuns it; [[npc:old-tom|the ferryman]] sells it.' });
  const open = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));

  it.fails('draws the links of its notes and of a table’s lines that this person’s setting holds, and labels for the rest', async () => {
    render(<RulesBrowser gm entries={[lantern, sightings, lurker]} stack={[FEN]} />);
    open('Reed lantern');
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'A bog lurker shuns it; the ferryman sells it.')).toBeTruthy();
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['bog lurker']);
    noRawMarks();
    cleanup();

    render(<RulesBrowser gm entries={[lantern, sightings, lurker]} stack={[FEN]} />);
    open('Fen sightings');
    noRawMarks();
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['lantern light', 'Bog lurkers']);
    fireEvent.click(screen.getByRole('link', { name: 'Bog lurkers' }));
    expect(await screen.findByRole('dialog', { name: 'Bog lurker' })).toBeTruthy();
  });

  it.fails('says labels alone for one pack’s entries, and for a person whose setting lacks the creature', () => {
    render(<RulesBrowser gm entries={[sightings, lurker]} />);
    open('Fen sightings');
    noRawMarks();
    expect(screen.queryByRole('link')).toBeNull();
    cleanup();

    render(<RulesBrowser gm={false} entries={[sightings]} stack={[FEN]} />);
    open('Fen sightings');
    noRawMarks();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it.fails('and in the GM reference, an entry’s words and lines do the same', () => {
    render(<ReferenceBook campaignId="c" packs={[FEN]} entries={[lantern, lurker, entry('class', 'reed-warden', 'Reed warden', { description: 'Hunts the [[statBlock:bog-lurker|bog lurker]].', oath: 'Sworn to [[npc:old-tom|the ferryman]]' })]} />);
    fireEvent.click(screen.getByRole('button', { name: /^Class abilities/ }));
    const warden = within(screen.getByRole('article', { name: 'Reed warden' }));
    expect(warden.getByRole('link', { name: 'bog lurker' })).toBeTruthy();
    expect(warden.getByText('Sworn to the ferryman')).toBeTruthy();
    noRawMarks();
  });

  it.fails('an ability with a note in blocks says its other words by the same rule', () => {
    const scout = entry('class', 'reed-scout', 'Reed scout', { abilities: [{ name: 'Sight', level: 1, effect: 'Sees [[statBlock:bog-lurker|lurkers]] and [[npc:old-tom|the ferryman]].', note: { blocks: [{ p: 'By night too.' }] } }] });
    render(<RulesBrowser gm entries={[scout, lurker]} stack={[FEN]} />);
    open('Reed scout');
    expect(screen.getByText('By night too.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'lurkers' })).toBeTruthy();
    noRawMarks();
  });

  it.fails('is found by the words on the screen, not by the marks', () => {
    const packs = buildReference([FEN], [lantern, lurker]);
    expect(searchReference(packs, 'bog lurker shuns').map((h) => h.entry.heading)).toEqual(['Reed lantern']);
    expect(searchReference(packs, 'old-tom')).toEqual([]);
  });
});

describe('the weather’s words', () => {
  it.fails('read as labels, on the GM’s sheet and as the database keeps them', () => {
    const sky = readTable('fen-sky', 'Fen sky', { die: 'd4', rows: [{ min: 1, max: 4, result: 'Fog off [[place:black-weir|the weir]]' }] })!;
    expect(weatherTableRows(sky, null).map((r) => r.words)).toEqual(['Fog off the weir']);
    expect(toWeatherRoll({ id: 'w', result: 'Fog off [[place:black-weir|the weir]]' }).result).toBe('Fog off the weir');
    expect(weatherTagParts(['wet'], { wet: { name: 'Wet', note: 'A fire needs [[item:tinder|dry tinder]].', budget: null, warn: null, icon: null } })).toEqual([{ label: 'Wet', words: ['A fire needs dry tinder.'] }]);
  });
});
