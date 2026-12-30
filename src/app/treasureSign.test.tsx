// @vitest-environment jsdom
// The sign on a row that gives treasure (#2383; approved by Francis, 28 Dec 2026), on the GM's place page and the stand-in
// database. Invented places and things only. In plain words:
//   * a row whose treasure is still there ends in the open hand; the row above it, with no treasure, has none;
//   * the sign stays while a part is left; all given, the row says "✓ Given"; Undo brings the sign back;
//   * all destroyed, the row has neither; one hoard given changes no other row;
//   * a thing that a person there holds has the sign until it goes, also where only the book's text names the person;
//   * until what went is read the hand's room is kept, with no sign and no "Given".
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { giveFind } from '../modules/expedition/findSend.ts';
import { destroyTreasure } from '../modules/expedition/hoardUnits.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const ROOM = {
  id: 'ferry-loft',
  name: 'The Ferry Loft',
  type: 'location',
  gm: {
    text: {
      blocks: [
        { id: 'bed', lead: 'Bed', text: 'Straw and a wool blanket.' },
        { id: 'under', lead: 'Under the bed', text: '40 herons, a tin whistle.', tap: { hoard: 'Under the bed' } },
        { id: 'jar', lead: 'Clay jar', text: 'A brass key in lamp oil.', tap: { hoard: 'Clay jar' } },
        { title: 'Old Hamo', box: [{ p: 'He mends nets.' }], tap: { npc: 'old-hamo' } },
        { title: 'Tin bell', box: [{ p: 'On a cord round his neck.' }], tap: { item: 'tin-bell' } },
      ],
    },
  },
  playerView: { people: [{ npcId: 'old-hamo', description: 'A man with a net.' }] },
  hoards: [{ name: 'Under the bed', text: '40 herons, a tin whistle.' }, { name: 'Clay jar', text: 'A brass key.' }],
  treasure: [
    { text: '40 herons', coins: { heron: 40 }, hoard: 'Under the bed' },
    { text: 'Tin whistle', hoard: 'Under the bed' },
    { text: 'Brass key', hoard: 'Clay jar' },
  ],
};
const HAMO = { id: 'old-hamo', name: 'Old Hamo', holds: [{ itemId: 'tin-bell', text: 'A tin bell' }] };
const BELL = { id: 'tin-bell', name: 'Tin bell', category: 'gear', description: 'It is cracked.' };
const RULES = { id: 'fen-rules', name: 'Fen rules', currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] };

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  for (const [kind, data] of [['location', ROOM], ['npc', HAMO], ['item', BELL], ['rulesSet', RULES]] as const) {
    world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });
  }
});
afterEach(cleanup);

/** Some of the loft's treasure sent to the party stash. */
async function sent(placeId: string, of: { herons: number; whistle?: boolean }) {
  const things = of.whistle ? [{ name: 'Tin whistle', qty: 1 }] : [];
  const rows = [{ key: '0:coin', coin: 'heron', qty: of.herons, of: 40 }, ...(of.whistle ? [{ key: '1:thing', qty: 1, of: 1 }] : [])];
  const done = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: null, placeId, things, coins: { heron: of.herons }, rows });
  if (!done.ok) throw new Error(done.message);
}

/** The GM's page at the loft, after `before` was done there. */
async function page(before?: (placeId: string) => Promise<unknown>, room: Record<string, unknown> = ROOM) {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } };
  world.tables.library_entries.find((e) => e.pack_entry_id === ROOM.id)!.data = room;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: ROOM.id, name: ROOM.name, data: room } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, started.data.id))!.get(1)!;
  await before?.(row.placeId!);
  render(
    <ToastHost>
      <SceneWaitingProvider>
        <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={started.data.id} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={vi.fn()} />
      </SceneWaitingProvider>
    </ToastHost>,
  );
  await screen.findByText('Straw and a wool blanket.', { exact: false });
}

/** What a row of the book shows, by words in it: the sign, "Given", the hand's empty room, or nothing. */
function signOf(words: string): 'sign' | 'given' | 'room' | null {
  const row = [...document.querySelectorAll<HTMLElement>('.book-rows__row')].find((el) => el.textContent!.includes(words))!;
  const hand = row.querySelector('.book-rows__hand');
  if (row.querySelector('.book-rows__given')) return 'given';
  if (hand?.classList.contains('book-rows__hand--unread')) return 'room';
  return hand ? 'sign' : null;
}
const signs = () => ['wool blanket', '40 herons', 'brass key', 'mends nets', 'round his neck'].map(signOf);
const shows = (wanted: ReturnType<typeof signs>) => waitFor(() => expect(signs()).toEqual(wanted));

describe('the sign on a row that gives treasure (#2383)', () => {
  // Purpose: each hoard's row and the held thing's box have the sign; the plain row and the person's box have none. The
  // sign is the row's own tap, said by its button, and nothing of it is read out.
  it('stands on the rows that give, and on no other', async () => {
    await page();
    await shows([null, 'sign', 'sign', null, 'sign']);
    expect(screen.getByRole('button', { name: 'Open the treasure: Under the bed' })).toBeTruthy();
    expect([...document.querySelectorAll('.book-rows__hand')].every((hand) => hand.closest('[aria-hidden="true"]') && !hand.closest('button'))).toBe(true);
  });

  // Purpose: a hoard's name that holds a mark or a link is said in plain words by the row's button.
  it('says a hoard’s name in plain words', async () => {
    const name = 'Under the [[item:tin-bell|bed]]';
    const { gm: words, ...room } = ROOM;
    const blocks = words.text.blocks.map((block) => (block.id === 'under' ? { ...block, tap: { hoard: name } } : block));
    await page(undefined, { ...room, gm: { text: { blocks } }, hoards: [{ name, text: '40 herons.' }], treasure: [{ text: '40 herons', coins: { heron: 40 }, hoard: name }] });
    expect(await screen.findByRole('button', { name: 'Open the treasure: Under the bed' })).toBeTruthy();
  });

  // Purpose (Francis, 29 Dec 2026: no text that gives stands without its hand): at a place with no treasure of its own,
  // where only the book's text names the person, the thing they hold has the hand, and the give from it says Given.
  it('stands on a thing whose holder only the book’s text names', async () => {
    const { id, name, type, gm: words } = ROOM;
    await page(undefined, { id, name, type, gm: words });
    await waitFor(() => expect(signOf('round his neck')).toBe('sign'));
    await userEvent.click(screen.getByRole('button', { name: 'Open Tin bell' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Tin bell' })).getByRole('button', { name: 'Give' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: /^Give / })).getByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(signOf('round his neck')).toBe('given'));
  });

  // Purpose: 30 of the 40 herons and the whistle gone, the row still gives.
  it('stays while a part is left', async () => {
    await page((placeId) => sent(placeId, { herons: 30, whistle: true }));
    await shows([null, 'sign', 'sign', null, 'sign']);
  });

  // Purpose: once the rest is given too, only that hoard's own row says so, also to a screen reader.
  it('says Given on that row alone once all is given', async () => {
    await page(async (placeId) => {
      await sent(placeId, { herons: 30 });
      await sent(placeId, { herons: 10, whistle: true });
    });
    await shows([null, 'given', 'sign', null, 'sign']);
    expect(screen.getByRole('button', { name: 'Open the treasure: Under the bed, given' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open the treasure: Clay jar' })).toBeTruthy();
  });

  // Purpose: the last thing sent from the page itself turns the sign into "Given" at once, and Undo brings it back.
  it('follows a send from the page, and its Undo', async () => {
    await page();
    await shows([null, 'sign', 'sign', null, 'sign']);
    await userEvent.click(screen.getByRole('button', { name: 'Open the treasure: Clay jar' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Treasure here' })).getByRole('button', { name: 'Give brass key' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Give the brass key' })).getByRole('button', { name: 'Send to party stash' }));
    await shows([null, 'sign', 'given', null, 'sign']);
    await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
    await shows([null, 'sign', 'sign', null, 'sign']);
  });

  // Purpose: nothing of a destroyed hoard went to the party, so the row says neither.
  it('shows nothing where all was destroyed', async () => {
    await page((placeId) => runCommand(registry, world.db, gm(), destroyTreasure, { campaignId: campaign, placeId, units: { key: '2:thing', qty: 1, of: 1 }, name: 'Brass key' }));
    await shows([null, 'sign', null, null, 'sign']);
  });

  // Purpose: while what went can't be read, no row says that it gives or that it was given, and each keeps the hand's
  // room, so no word moves when the answer comes.
  it('keeps the hand’s room until what went is read', async () => {
    world.failTable('place_units_gone', 'Failed to fetch');
    await page();
    await screen.findByRole('button', { name: 'Open the treasure: Under the bed' });
    await shows([null, 'room', 'room', null, 'room']);
  });
});
