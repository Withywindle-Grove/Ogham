// @vitest-environment jsdom
// A person's request in the GM's place text (#2417; docs/design/rulings/requests-as-quests-2026-12-28.md, raq-1 to raq-7), on
// the GM's place page and the stand-in database. Invented places and people only. In plain words:
//   * the stabbed note stands after the last word of the paragraph or point that links the request; the word and the note
//     both open "Who hears it?" straight away; told, the text says "✓ Given", until the last send is undone;
//   * it is told to the party, or to one character and then another; the same one twice is refused with a reason;
//   * a request no pack has is plain words; one read ahead has no note and tells nothing;
//   * outside a settlement a request the text links does not bring up "Calls to adventure" (raq-7);
//   * the page asks for nothing more as it opens.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { forgetPlaceEntries } from '../modules/expedition/placeEntriesKept.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { regionTile } from '../testing/regionTile.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { NOT_HERE } from './bookStanding.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const ASK = '[[adventureHook:oswy-ask|Requests]]';
const FERRY = '[[adventureHook:reed-marches:ferry-ask|A fare unpaid]]';
type Blocks = Record<string, unknown>[];
/** Oswy asks for one thing in his row and for another in a point of his list. */
const JETTY: Blocks = [
  { id: 'aloud', aloud: true, p: 'Wet planks and a bell on a post.' },
  { id: 'ask', lead: ASK, text: 'Find my brother’s lantern.' },
  { id: 'wants', list: ['He hums.', `${FERRY}: three nights owed.`] },
];
const jetty = (blocks: Blocks, more: Record<string, unknown> = {}) => ({ id: 'the-jetty', name: 'The jetty', key: '1', type: 'location', parentId: 'the-cove', gm: { text: { blocks } }, ...more });
const COVE = { id: 'the-cove', name: 'The Cove', type: 'area' };
const LEDGE = { id: 'the-ledge', name: 'The ledge', key: '2', type: 'location', parentId: 'the-cove', gm: { text: { blocks: [{ id: 'gulls', aloud: true, p: 'Gulls, and a long drop.' }, { id: 'ledge-ask', lead: ASK, text: 'He asks here too.' }] } } };

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

function addEntry(kind: string, id: string, name: string, data: Record<string, unknown>) {
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data: { id, name, ...data } });
}

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  const samId = world.addPerson('sam@lantern.example', 'Sam');
  world.addMember(campaign, samId, 'player', world.addCharacter(campaign, 'Wren', { ownerId: samId }));
  world.addCharacter(campaign, 'Moss', { ownerId: samId });
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetPlaceEntries();
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: { id: 'reed-marches' } });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  const giver = { name: 'Oswy', role: 'ferryman', place: '1 The jetty' };
  addEntry('adventureHook', 'oswy-ask', 'Oswy: Requests', { text: 'Find my brother’s lantern.', pays: '', giverNpcId: 'oswy', giver, suits: 'Suits one who owes Oswy.', order: 0 });
  addEntry('adventureHook', 'ferry-ask', 'Oswy: A fare unpaid', { text: 'Three nights owed.', pays: '', giverNpcId: 'oswy', giver, order: 1 });
  addEntry('npc', 'oswy', 'Oswy', { locationId: 'the-jetty', holds: [{ itemId: 'reed-gin' }] });
  addEntry('item', 'reed-gin', 'Reed gin', { category: 'gear', description: 'It burns.' });
  for (const data of [COVE, LEDGE]) addEntry('location', data.id, data.name, data);
});
afterEach(cleanup);

/** The GM's page with the party at the jetty; answers how to open it again. */
async function page(blocks: Blocks = JETTY, more: Record<string, unknown> = {}) {
  const data = jetty(blocks, more);
  addEntry('location', data.id, data.name, data);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } };
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, started.data.id))!.get(1)!;
  const open = async () => {
    cleanup();
    render(
      <ToastHost>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={started.data.id} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={vi.fn()} />
        </SceneWaitingProvider>
      </ToastHost>,
    );
    await screen.findByText('Wet planks and a bell on a post.', { exact: false });
  };
  await open();
  return open;
}

/** The signs after the text's words, in its order: a note, its room, "Given", or the open hand of a thing. */
const signs = () =>
  [...document.querySelectorAll('.book-rows .book-rows__hand, .book-rows .book-rows__given')].map((sign) =>
    sign.matches('.book-rows__given') ? 'given' : sign.matches('.book-rows__hand--unread') ? 'room' : sign.matches('.book-rows__hand--request') ? 'note' : 'hand',
  );
const shows = (wanted: ReturnType<typeof signs>) => waitFor(() => expect(signs()).toEqual(wanted));
const who = () => screen.findByRole('dialog', { name: 'Who hears it?' });
const TO_TELL = 'Requests, tell the players';
const TOLD = 'Requests, given';
/** Tells the request behind `link` to the party (null) or to one character. */
async function tell(link: string, to: string | null = null) {
  await userEvent.click(await screen.findByRole('link', { name: link }));
  const sheet = within(await who());
  if (to) await userEvent.click(await sheet.findByRole('radio', { name: to }));
  await userEvent.click(await sheet.findByRole('button', { name: `Tell ${to ?? 'the party'}` }));
}
const sends = () => world.tables.hook_sends.filter((s) => !s.undone).map((s) => [s.hook_key, s.actor_id === null ? 'party' : world.tables.actors.find((a) => a.id === s.actor_id)!.name]);
async function undoSend(at: number) {
  const line = world.tables.events.filter((e) => e.type === 'hook.send')[at]!;
  expect(await runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId })).toMatchObject({ ok: true });
}

describe('a request in the place’s text (#2417)', () => {
  // Purpose: each request has its own note after the last word of its row or its point, not after its link, and the
  // note is hidden from a screen reader, which hears it in the link's name; the point with no request has none.
  it('has its note after the last word of its paragraph or its point', async () => {
    await page();
    await shows(['note', 'note']);
    const row = screen.getByRole('link', { name: TO_TELL }).closest('p')!;
    expect(row.textContent!.trim()).toMatch(/lantern\.$/);
    const last = row.querySelector('.book-rows__signed')!;
    expect(last.textContent!.trim()).toBe('lantern.');
    expect(last.querySelector('.book-rows__hand--request')!.closest('[aria-hidden="true"]')).toBeTruthy();
    const points = screen.getByRole('link', { name: 'A fare unpaid, tell the players' }).closest('ul')!.querySelectorAll('li');
    expect([...points].map((li) => li.querySelectorAll('.book-rows__hand--request').length)).toEqual([0, 1]);
  });

  // Purpose: the word and the note open the same pop-up straight over the page, with the request's own words and the
  // GM's line; ✕ tells nobody and puts the focus back on the link.
  it.each(['the word', 'the note'])('opens who hears it from %s, and ✕ tells nobody', async (from) => {
    await page();
    await shows(['note', 'note']);
    const link = screen.getByRole('link', { name: TO_TELL });
    await userEvent.click(from === 'the word' ? link : document.querySelector('.book-rows__request')!);
    const sheet = within(await who());
    expect(await sheet.findByText('Oswy: Requests')).toBeTruthy();
    expect(sheet.getByText('Suits one who owes Oswy.')).toBeTruthy();
    expect(sheet.queryByRole('heading', { name: 'Who hears it?' })).toBeNull();
    await userEvent.click(sheet.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sends()).toEqual([]);
    expect(document.activeElement).toBe(link);
    await shows(['note', 'note']);
  });

  // Purpose: told to the party, the pop-up closes on the page, the text says Given for that request alone, its link still
  // opens the pop-up; the log's Undo brings the note back.
  it('says Given once the party has it, until the log’s Undo', async () => {
    const open = await page();
    await shows(['note', 'note']);
    await tell(TO_TELL);
    await shows(['given', 'note']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sends()).toEqual([['oswy-ask', 'party']]);
    const link = screen.getByRole('link', { name: TOLD });
    expect(document.activeElement).toBe(link);
    await userEvent.click(link);
    expect(await within(await who()).findByText('Given to the party')).toBeTruthy();
    await undoSend(0);
    await open();
    await shows(['note', 'note']);
    expect(screen.getByRole('link', { name: TO_TELL })).toBeTruthy();
  });

  // Purpose: told to one character, then to another from the same link; the same one a second time is refused with the
  // reason and sends nothing; with one of the two undone the text still says Given.
  it('is told to one character and then another, never twice to the same', async () => {
    const open = await page();
    await tell(TO_TELL, 'Wren');
    await shows(['given', 'note']);
    await tell(TOLD, 'Moss');
    await waitFor(() => expect(sends()).toEqual([['oswy-ask', 'Wren'], ['oswy-ask', 'Moss']]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await tell(TOLD, 'Wren');
    expect(await screen.findByText(/Wren .*already|already .*Wren/)).toBeTruthy();
    expect(sends()).toHaveLength(2);
    await undoSend(1);
    await open();
    await shows(['given', 'note']);
  });

  // Purpose: the GM ends the request from the same pop-up; it stays Given in the text, for the players were told.
  it('is ended from the same pop-up', async () => {
    await page();
    await tell(TO_TELL);
    await shows(['given', 'note']);
    await userEvent.click(screen.getByRole('link', { name: TOLD }));
    const sheet = within(await who());
    await userEvent.click(await sheet.findByRole('button', { name: 'End it for the party' }));
    expect(await sheet.findByText('Ended')).toBeTruthy();
    expect(world.tables.events.filter((e) => e.type === 'hook.end')).toHaveLength(1);
    expect(signs()).toEqual(['given', 'note']);
  });

  // Purpose: a request that no pack has, one of a pack not attached, and one that this pack lacks though its link names it
  // are plain words with no note.
  it('is plain words where no pack has it', async () => {
    await page([JETTY[0]!, { id: 'gone', p: 'He asks for [[adventureHook:no-such|a favour]] and [[adventureHook:the-moor:oswy-ask|a boat]] and [[adventureHook:reed-marches:none|a rope]].' }]);
    expect(await screen.findByText('He asks for a favour and a boat and a rope.', { exact: false })).toBeTruthy();
    // The entries and the calls are read by the time the page has its lines.
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelectorAll('.book-rows .link-in-text')).toHaveLength(0);
    expect(signs()).toEqual([]);
  });

  // Purpose: a small-arrow row that links it has the note (#2415); a paragraph that names a thing to give and a request
  // has the hand on the thing's name and the note after the last word; one linked twice in a paragraph has one note.
  it('stands with a small arrow, beside a thing’s hand, and once for a request linked twice', async () => {
    await page([
      JETTY[0]!,
      { id: 'sub', sub: true, lead: 'Oswy', text: `has ${ASK} of his own.` },
      { id: 'both', p: `He pours [[item:reed-gin|reed gin]] and tells ${FERRY} to all.` },
      { id: 'twice', p: `${ASK}, and again ${ASK}` },
    ], { treasure: [{ text: 'Reed gin', itemId: 'reed-gin' }] });
    await shows(['note', 'hand', 'note', 'note']);
    const both = screen.getByRole('link', { name: 'reed gin' }).closest('p')!;
    expect(both.querySelector('.book-rows__hand--request')!.closest('.book-rows__signed')!.textContent!.trim()).toBe('all.');
  });

  // Purpose: until the sends are read the note's room is kept and no note shows; the link is there from the entries.
  it('keeps the note’s room while the sends are read', async () => {
    let answer = () => {};
    const wait = new Promise<void>((done) => (answer = done));
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never) as unknown as { select: (...args: unknown[]) => unknown };
      if (table !== 'hook_sends') return query;
      const chain = { eq: () => chain, then: (done: (value: unknown) => unknown, failed: (why: unknown) => unknown) => wait.then(() => ({ data: [], error: null })).then(done, failed) };
      return { select: () => chain };
    }) as never);
    await page();
    await shows(['room', 'room']);
    expect(screen.getByRole('link', { name: 'Requests' })).toBeTruthy();
    answer();
    await shows(['note', 'note']);
  });

  // Purpose: at a place read ahead the request has no note, and a tap on its link says that the party isn't there and
  // tells nobody.
  it('tells nothing at a place read ahead', async () => {
    await page();
    await shows(['note', 'note']);
    await userEvent.click(await within(await screen.findByRole('navigation', { name: 'Where it sits' })).findByRole('button', { name: 'The Cove' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'The Cove: Locations' })).getByRole('button', { name: /The ledge/ }));
    await screen.findByText('Gulls, and a long drop.', { exact: false });
    const link = await screen.findByRole('link', { name: 'Requests' });
    expect(signs()).toEqual([]);
    await userEvent.click(link);
    expect(await screen.findByText(NOT_HERE.title)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Who hears it?' })).toBeNull();
    expect(sends()).toEqual([]);
  });
});

describe('“Calls to adventure” beside the requests of the text (raq-7)', () => {
  const line = () => screen.queryByRole('button', { name: /^Calls to adventure/ });

  // Purpose: with both of Oswy's requests linked in the text there is no line.
  it('stays away where the text links each request', async () => {
    await page();
    await shows(['note', 'note']);
    expect(line()).toBeNull();
  });

  // Purpose: the ferry request is not in the text, so the line is there for it, and counts them all.
  it('comes for a request that the text does not link', async () => {
    await page(JETTY.slice(0, 2));
    await shows(['note']);
    expect(await screen.findByRole('button', { name: 'Calls to adventure, 0 of 2 sent' })).toBeTruthy();
  });

  // Purpose: in a settlement the line is as before, whatever the text links.
  it('is as before in a settlement', async () => {
    await page(JETTY, { settlement: { size: 'Village' } });
    await shows(['note', 'note']);
    expect(await screen.findByRole('button', { name: 'Calls to adventure, 0 of 2 sent' })).toBeTruthy();
  });

  // Purpose: a page whose text links requests asks for the sends once and for no more entries than the same page with
  // the links as plain words (P-51, speed).
  it('asks for nothing more as the page opens', async () => {
    const asked = vi.spyOn(world.db, 'from');
    const reads = () => asked.mock.calls.map(([table]) => table as string).filter((table) => ['hook_sends', 'library_entries', 'events', 'actors'].includes(table)).sort();
    const open = await page();
    await shows(['note', 'note']);
    // Each opening reads the place and the packs again, as a device does that opens the app.
    const fresh = () => (forgetPackPlaces(), forgetPlaceEntries(), asked.mockClear(), open());
    await fresh();
    await shows(['note', 'note']);
    await regionTile();
    const linked = reads();
    const stored = world.tables.library_entries.find((e) => e.id === 'entry-the-jetty')!;
    stored.data = JSON.parse(JSON.stringify(stored.data).replace(/\[\[adventureHook:[^|]*\|([^\]]*)\]\]/g, '$1')) as Record<string, unknown>;
    await fresh();
    await screen.findByRole('button', { name: /^Calls to adventure/ });
    await regionTile();
    expect(linked).toEqual(reads());
    expect(linked.filter((table) => table === 'hook_sends')).toHaveLength(1);
  });
});
