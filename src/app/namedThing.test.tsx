// @vitest-environment jsdom
// A thing that a sentence of the GM's place text names (#2385; approved by Francis, 28 Dec 2026), on the GM's place page and
// the stand-in database. Invented places and things only. In plain words:
//   * a thing that a person here holds, or that is in the place's treasure, has the open hand after its name; one that
//     nobody here has is a plain link; a row that has the hand itself has only the one;
//   * a thing that nobody here holds is given from its details, one at a time, as often as the GM says; the details then
//     say where the last one went, and the text "Given"; each give has its own Undo, in the toast and in the log;
//   * once a person's own is gone, the same road gives another;
//   * what the players read of it names no place and no true name; the page asks for nothing more as it opens.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCommandLog } from '../core/events.ts';
import { giveFind, liveSends, undoFind } from '../modules/expedition/findSend.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { newestUndo } from '../testing/toasts.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const GIN = '[[item:reed-gin|reed gin]]';
const BELL = '[[item:tin-bell|tin bell]]';
const WHISTLE = '[[item:tin-whistle|tin whistle]]';
/** The loft: Old Hamo has the gin, a whistle lies under the bed, and nobody has the bell. */
const LOFT = {
  id: 'ferry-loft',
  name: 'The Ferry Loft',
  type: 'location',
  gm: {
    text: {
      blocks: [
        { id: 'aloud', aloud: true, p: 'Straw and a wool blanket.' },
        { title: 'Old Hamo', box: [{ p: `He gives away his last bottle of ${GIN}.` }], tap: { npc: 'old-hamo' } },
        { id: 'talk', lead: 'Talk', text: `He asks after the ${BELL} of the weir.` },
        { id: 'under', lead: 'Under the bed', text: `A ${WHISTLE} in the straw.`, tap: { hoard: 'Under the bed' } },
        { id: 'song', lead: 'Song', text: `A ${WHISTLE} calls the ferry.` },
      ],
    },
  },
  playerView: { people: [{ npcId: 'old-hamo', description: 'A man with a net.' }] },
  hoards: [{ name: 'Under the bed', text: 'A tin whistle.' }],
  treasure: [{ text: 'Tin whistle', itemId: 'tin-whistle', hoard: 'Under the bed' }],
};
/** A place with no treasure and no person: its text names the bell alone. */
const WEIR = { id: 'ferry-loft', name: 'The Ferry Loft', type: 'location', gm: { text: { blocks: [{ id: 'aloud', aloud: true, p: 'Straw and a wool blanket.' }, { id: 'talk', lead: 'Talk', text: `They ask after the ${BELL}.` }] } } };

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  const samId = world.addPerson('sam@lantern.example', 'Sam');
  world.addMember(campaign, samId, 'player', world.addCharacter(campaign, 'Wren', { ownerId: samId }));
  world.signInAs(gmId);
  forgetPackPlaces();
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  const entries = [
    ['npc', { id: 'old-hamo', name: 'Old Hamo', holds: [{ itemId: 'reed-gin' }] }],
    ['item', { id: 'reed-gin', name: 'Reed gin', category: 'gear', description: 'It burns all the way down.' }],
    ['item', { id: 'tin-bell', name: 'Tin bell', category: 'gear', description: 'It is cracked.' }],
    ['item', { id: 'tin-whistle', name: 'Tin whistle', category: 'gear', description: 'It is shrill.' }],
    ['rulesSet', { id: 'fen-rules', name: 'Fen rules', currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] }],
  ] as const;
  for (const [kind, data] of entries) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });
});
afterEach(cleanup);

/** The GM's page at a place; answers how to open it again, as the Scene's log would have it read again. */
async function page(room: Record<string, unknown> = LOFT) {
  world.tables.library_entries.push({ id: 'entry-ferry-loft', pack_id: 'pack-reed', kind: 'location', pack_entry_id: LOFT.id, name: LOFT.name, data: room });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } };
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: LOFT.id, name: LOFT.name, data: room } });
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
    await screen.findByText('Straw and a wool blanket.', { exact: false });
  };
  await open();
  return open;
}

/** What each name in the text shows after it, as the card draws them: the bell, the whistle in the treasure's row, the whistle of the song, then Hamo's gin (the boxes stand last). */
const signs = () =>
  [...document.querySelectorAll<HTMLElement>('.book-rows .link-in-text')].map((link) => {
    const hand = link.querySelector('.book-rows__hand');
    return link.querySelector('.book-rows__given') ? 'given' : hand?.classList.contains('book-rows__hand--unread') ? 'room' : hand ? 'sign' : null;
  });
const shows = (wanted: ReturnType<typeof signs>) => waitFor(() => expect(signs()).toEqual(wanted));
const openThing = async (link: string, name: string) => {
  await userEvent.click(await screen.findByRole('link', { name: link }));
  return within(await screen.findByRole('dialog', { name }));
};
/** Gives one of the thing whose link it is, from its details, to a person of the party or to the stash. */
async function give(link: string, name: string, to: 'Wren' | null) {
  await userEvent.click(await (await openThing(link, name)).findByRole('button', { name: 'Give' }));
  const sheet = within(await screen.findByRole('dialog', { name: `Give the ${name}` }));
  if (to) await userEvent.click(sheet.getByRole('radio', { name: to }));
  await userEvent.click(sheet.getByRole('button', { name: to ? 'Give' : 'Send to party stash' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}
const givenLines = () => world.tables.inventory_lines.map((l) => [l.name, l.actor_id === null ? 'stash' : 'Wren', l.qty]);

describe('a thing that a sentence names (#2385)', () => {
  // Purpose: Old Hamo's gin and the whistle of the place's treasure have the hand after their names; the bell that nobody
  // here has is a plain link; the row that opens the treasure has one hand, its own, and none on the word inside it.
  it('has the open hand where it can be given here, and nowhere else', async () => {
    await page();
    await shows([null, null, 'sign', 'sign']);
    const row = screen.getByRole('button', { name: 'Open the treasure: Under the bed' }).closest('.book-rows__row')!;
    expect(row.querySelectorAll('.book-rows__hand')).toHaveLength(1);
    // The hand is not read out: the link keeps its name.
    expect(screen.getByRole('link', { name: 'reed gin' })).toBeTruthy();
  });

  // Purpose: the hand is a part of its link: a tap on it opens the gin, not the box of the person behind it.
  it('opens the thing from the hand too', async () => {
    await page();
    await shows([null, null, 'sign', 'sign']);
    await userEvent.click(screen.getByRole('link', { name: 'reed gin' }).querySelector('.book-rows__hand')!);
    expect(await screen.findByRole('dialog', { name: 'Reed gin' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Old Hamo' })).toBeNull();
  });

  // Purpose: the gin given from Hamo's sentence says so there, also to a screen reader; Undo of the toast and Undo of the
  // log line each bring the hand back and leave no gin in the stash.
  it.each(['the toast', 'the log'])('says Given after what a person held, until Undo from %s', async (from) => {
    const open = await page();
    await shows([null, null, 'sign', 'sign']);
    await give('reed gin', 'Reed gin', null);
    await shows([null, null, 'sign', 'given']);
    expect(screen.getByRole('link', { name: 'reed gin, given' })).toBeTruthy();
    expect(givenLines()).toEqual([['Reed gin', 'stash', 1]]);
    if (from === 'the toast') await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
    else {
      const eventId = String(world.tables.events.find((e) => e.type === giveFind.name)!.id);
      expect(await runCommand(registry, world.db, gm(), undoFind, { campaignId: campaign, eventId })).toMatchObject({ ok: true });
      await open();
    }
    await shows([null, null, 'sign', 'sign']);
    expect(givenLines()).toEqual([]);
  });

  // Purpose: Hamo's one bottle gone, the details still have Give and say who has it; a second give names no row, since it
  // takes nothing from him.
  it('gives another once a person’s own is gone', async () => {
    await page();
    await shows([null, null, 'sign', 'sign']);
    await give('reed gin', 'Reed gin', 'Wren');
    await shows([null, null, 'sign', 'given']);
    expect(await (await openThing('reed gin, given', 'Reed gin')).findByText('Given to Wren')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await give('reed gin, given', 'Reed gin', null);
    expect(givenLines()).toEqual([['Reed gin', 'Wren', 1], ['Reed gin', 'stash', 1]]);
    const rows = world.tables.events.filter((e) => e.type === giveFind.name && e.audience === 'gm').map((e) => (JSON.parse(String(e.reason)) as { find: { rows?: string[] } }).find.rows);
    expect(rows).toEqual([['held:old-hamo:reed-gin'], undefined]);
  });

  // Purpose: the bell that nobody has goes to Wren, then once more to the stash: Give stays, the details name the last one,
  // the text says Given though the word had no hand; the last give's Undo leaves Wren's, and each send is undone by itself.
  it('gives what nobody holds as often as the GM says, each with its own Undo', async () => {
    const open = await page();
    await shows([null, null, 'sign', 'sign']);
    const first = await openThing('tin bell', 'Tin bell');
    expect(first.getByText('It is cracked.', { exact: false })).toBeTruthy();
    expect(first.queryByText(/^Given to|In the party stash/)).toBeNull();
    await userEvent.click(first.getByRole('button', { name: 'Close' }));
    await give('tin bell', 'Tin bell', 'Wren');
    expect(await screen.findByText('Tin bell sent to Wren.')).toBeTruthy();
    await shows(['given', null, 'sign', 'sign']);
    await give('tin bell, given', 'Tin bell', null);
    expect(givenLines()).toEqual([['Tin bell', 'Wren', 1], ['Tin bell', 'stash', 1]]);
    await userEvent.click(newestUndo());
    await waitFor(() => expect(givenLines()).toEqual([['Tin bell', 'Wren', 1]]));
    expect(await (await openThing('tin bell, given', 'Tin bell')).findByText('Given to Wren')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await give('tin bell, given', 'Tin bell', null);
    expect(await (await openThing('tin bell, given', 'Tin bell')).findByText('In the party stash')).toBeTruthy();
    const stands = liveSends((await loadCommandLog(world.db, campaign, giveFind.name))!);
    expect(stands.map(({ to }) => to === null)).toEqual([false, true]);
    for (const { eventId } of stands) expect(await runCommand(registry, world.db, gm(), undoFind, { campaignId: campaign, eventId })).toMatchObject({ ok: true });
    expect(givenLines()).toEqual([]);
    await open();
    await shows([null, null, 'sign', 'sign']);
  });

  // Purpose: nobody outside the party is offered: the app would keep nothing of such a gift, since nothing here has less.
  it('offers the party and its stash, and nobody else', async () => {
    await page();
    await userEvent.click(await (await openThing('tin bell', 'Tin bell')).findByRole('button', { name: 'Give' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Give the Tin bell' }));
    expect(sheet.getAllByRole('radio').map((r) => r.getAttribute('aria-label') ?? r.closest('label')?.textContent)).toHaveLength(1);
    expect(sheet.queryByText('Someone else')).toBeNull();
  });

  // Purpose: a place whose text names only a thing that nobody has asks for no send as it opens; the tap that opens the
  // details reads them, and from then on the text says Given.
  it('reads what went only from the first tap, where the page reads none', async () => {
    const asked = vi.spyOn(world.db, 'from');
    await page(WEIR);
    await shows([null]);
    const events = () => asked.mock.calls.filter(([table]) => (table as string) === 'events').length;
    await screen.findByRole('link', { name: 'tin bell' });
    const before = events();
    expect(before).toBe(0);
    await give('tin bell', 'Tin bell', 'Wren');
    expect(events()).toBeGreaterThan(before);
    await shows(['given']);
  });

  // Purpose: a refused give says why and leaves the details open, and nothing went.
  it('says why a give was refused', async () => {
    await page();
    await userEvent.click(await (await openThing('tin bell', 'Tin bell')).findByRole('button', { name: 'Give' }));
    world.tables.places.length = 0;
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Give the Tin bell' })).getByRole('button', { name: 'Send to party stash' }));
    expect(await screen.findByText('That place isn\'t in this campaign.')).toBeTruthy();
    expect(givenLines()).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Tin bell' })).toBeTruthy();
  });
});
