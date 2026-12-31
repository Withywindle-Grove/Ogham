// @vitest-environment jsdom
// The eyes on the GM's place card when what the players were shown can't be read (#1962, early review B8; #1671;
// docs/specs/scene-build.md, SB3), on the stand-in database. Invented place and words only (hard rule 2). In plain words:
//   * a first read that fails draws no eye, never a shut one, and says so above the book's words, which still show;
//   * Try again draws the eyes as they are stored, and the line goes;
//   * a read that fails later keeps the eyes the last good read gave, with the line above the words;
//   * another group's page starts from its own read: a failed one draws no eye there either.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { EYES_UNREAD, PlaceBook } from './PlaceBook.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
const PIER = {
  id: 'reed-pier',
  name: 'Reed pier',
  type: 'location',
  gm: { text: { blocks: [{ id: 'arrive', aloud: true, p: 'The boards creak.' }, { id: 'keeper', lead: 'Keeper', text: 'He counts the boats.' }] } },
};
let world: FakeWorld;
let campaign: string;
let gmId: string;
let placeId: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const show = (rowId: string) => runCommand(registry, world.db, gm(), showBookRow, { campaignId: campaign, placeId, group: 1, rowId });
const linkDown = (down: boolean) => world.failTable('place_row_shows', down ? 'The connection dropped.' : null);

/** The party at the pier, the keeper's row shown to it. */
beforeEach(async () => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-pier', pack_id: 'pack-reed', kind: 'location', pack_entry_id: PIER.id, name: PIER.name, data: PIER });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  expect(await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: PIER.id, name: PIER.name, data: PIER } })).toMatchObject({ ok: true });
  placeId = (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!.place!.id;
  expect(await show('keeper')).toMatchObject({ ok: true });
});
afterEach(cleanup);

const card = (group = 1) => (
  <ToastHost>
    <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
      <PlaceBook db={world.db} user={gm()} campaignId={campaign} data={PIER} packId="pack-reed" entryId={PIER.id} read={null} eyes={{ placeId, group }} explain={() => undefined} onTap={() => undefined} onCreature={() => undefined} onTable={() => undefined} traps={{ group, placeId, party: [], held: null, onDone: () => undefined }} />
    </CampaignLog>
  </ToastHost>
);
const eyes = () => screen.queryAllByRole('switch').map((eye) => [eye.getAttribute('aria-label'), eye.getAttribute('aria-checked')]);
const AS_STORED = [
  ['Show players: The boards creak.', 'false'],
  ['Show players: Keeper', 'true'],
];
/** The failed line stands before the book's words in the page. */
const lineIsAbove = () => !!(screen.getByText(EYES_UNREAD).compareDocumentPosition(screen.getByText('The boards creak.')) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('the eyes when what the players were shown can’t be read', () => {
  // Purpose (B8): a row the players are reading never looks hidden to the GM: after a failed first read there is no eye
  // to misread or to tap, and the line says why above the words, which still show.
  it('draws no eye after a failed first read, and says so above the words', async () => {
    linkDown(true);
    render(card());
    expect(await screen.findByText(EYES_UNREAD)).toBeTruthy();
    expect(screen.getByText('He counts the boats.')).toBeTruthy();
    expect(eyes()).toEqual([]);
    expect(lineIsAbove()).toBe(true);
  });

  // Purpose: Try again brings every eye back as it is stored, the shown row's open, and takes the line away.
  it('draws the eyes as stored once Try again has read them', async () => {
    linkDown(true);
    render(card());
    await screen.findByText(EYES_UNREAD);
    linkDown(false);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(eyes()).toEqual(AS_STORED));
    expect(screen.queryByText(EYES_UNREAD)).toBeNull();
  });

  // Purpose: a read that fails after a good one takes no eye away: the last good read still stands, and the line says
  // above the words that it may be old.
  it('keeps the eyes of the last good read when a later one fails', async () => {
    render(card());
    await waitFor(() => expect(eyes()).toEqual(AS_STORED));
    linkDown(true);
    // Another device's show: its log line asks for the eyes again.
    await act(async () => void (await show('arrive')));
    expect(await screen.findByText(EYES_UNREAD)).toBeTruthy();
    expect(eyes()).toEqual(AS_STORED);
    expect(lineIsAbove()).toBe(true);
  });

  // Purpose: one group's good read says nothing of another's: a failed first read for the other group draws no eye.
  it('draws no eye for another group whose own read fails', async () => {
    const { rerender } = render(card());
    await waitFor(() => expect(eyes()).toEqual(AS_STORED));
    linkDown(true);
    rerender(card(2));
    expect(await screen.findByText(EYES_UNREAD)).toBeTruthy();
    expect(eyes()).toEqual([]);
  });
});
