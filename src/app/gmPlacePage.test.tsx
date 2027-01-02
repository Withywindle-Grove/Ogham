// @vitest-environment jsdom
// The GM's place page (December dec-7 piece 5b; page 11 of the December mockups, frames 1a, 1b, 2a, 2b, 4a to 4c, 5
// to 8; page 12, W1 to W3; approved pg-1). Invented places and words only, on the stand-in database. In plain words:
//   * at a place that holds spots, the page names the place with no line under it (B3), and lists the spots numbered
//     as the key writes them with their own lines, as plain rows: no eye and no count (frame 8); Region is
//     behind the Rules tile (#1742; 97-G67); the Move on tile is the accent, with the footprints (⚑ 2); no foot line;
//   * at a spot, the trail names the place it sits in, and never moves the party (a tap opens its Areas or Locations,
//     below); there is no spots list; the page has no "Waiting for you" (at a place that
//     holds spots too; notices-for-the-gm, #1334); no "Checks here" on the card (pp93-1);
//   * the card is the book's own words (#1671; srp-1; page 97; the rows, eyes and boxes: placeBook.test.tsx): no piece
//     the app rewrote, no book button, no Notes and no rule icon; no calls line (p2p-15);
//   * Region opens the levels the party is in, on Knowledge, its short facts first, its Rules a tab away (#1742; 97-G68;
//     rgs-1); the eye at each heading shows that piece to the players or hides it (rgs-2); a rule's box in the book's words
//     opens it on Rules;
//   * a place made by hand has no Knowledge, no Rules and no foot line: its Region tile says why; its Move on opens
//     the picker; with no place yet the card asks "Where are we?" and Move on opens the picker too;
//   * a place's own tables stand in a Tables card at a spot too, and a tap there opens a table's rows (#1675);
//   * while an encounter card waits, the page draws no "Waiting for you" and Move on keeps the accent (it waits behind
//     the "!"; notices-for-the-gm, "Move on");
//   * the page and the pop-ups it opens are drawn in the book's faces, and the faces' scope is not creation's (it changes
//     no part's behaviour).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useContext, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { GM_ONLY_RULE_WHY } from '../modules/expedition/placeRules.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { pickInTree } from '../testing/pickPlace.ts';
import { readStyles } from '../testing/readStyles.ts';
import { openRegion, regionTile } from '../testing/regionTile.ts';
import { TEST_UNITS, travelRow } from '../testing/travel.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { BookTypeScope, Dialog } from '../ui/Dialog.tsx';
import { Icon, StepIcon } from '../ui/icons.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage, NO_REGION, numberedName } from './GmPlacePage.tsx';
import { NO_BOOK_TEXT } from './PlaceBook.tsx';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import { EYES_UNREAD, RULES_UNREAD } from './RegionSheet.tsx';
import { WaitingForYou, WaitingPanel } from './WaitingForYou.tsx';
import { accentOwner, SceneWaitingProvider, useStripPaused, useWaitingPanel, WaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
// The arrival's treasure count, watched: it runs as it does.
vi.mock('./partyXpFeed.ts', async (original) => {
  const real = await original<typeof import('./partyXpFeed.ts')>();
  return { ...real, countTreasureOnArrival: vi.fn(real.countTreasureOnArrival) };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
/** The log's Undo (the door LogView uses) on the newest change written to one row: `undoChange` on that line's id. */
async function logUndoOf(table: string, rowId: unknown) {
  const line = [...world.tables.events].reverse().find((e) => e.target_table === table && e.target_id === rowId && !e.reverts_event_id)!;
  return runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId });
}

const HARBOUR = {
  id: 'drowned-harbour',
  name: 'The Drowned Harbour',
  type: 'region',
  identity: 'A silted harbour of five spots, crossed by boat or by swimming.',
  playerView: { text: 'Black water, a dry bar, a mast that shows at every tide.' },
  facts: [{ lead: 'Tides', text: 'Two a day; the bar dries at low water.' }],
  // A section of knowledge for the eye (P4, p4s-2).
  gm: { sections: [{ heading: 'What everyone knows', text: 'Nobody crosses at slack water.' }] },
  // The pack's own sentence for its check (p2p-14), word for word.
  encounterCheck: { name: 'Encounter check', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, note: 'Roll d6 for an encounter each time the party rows to a new Location.' },
  tableIds: ['tide-left'],
};
const FERRYMEN = 'The ferrymen moor here and nowhere else, and they notice who does not.';
// The jetty's words for the players: the place's pieces are made from them, and the GM's card never shows them.
const JETTY_SAYS = 'Black piles, a Mooring ring and a ladder; the ladder is rotten.';
const JETTY = {
  id: 'the-jetty',
  name: 'The jetty',
  key: '1',
  type: 'area',
  parentId: 'drowned-harbour',
  identity: 'Where the bog road gives out.',
  playerView: {
    text: JETTY_SAYS,
    aspects: [
      { lead: 'Mooring ring', text: 'Green copper; the fourth is new iron.' },
      { lead: 'Ladder', text: 'It goes down to a tarred skiff.' },
    ],
    exits: [{ text: 'A plank walk to the wreck.' }],
  },
  source: 'p. 38',
  tableIds: ['tide-left'],
  // The book's own text for the GM about this place (gt-1): a paragraph, a list, a boxed aside.
  gm: {
    text: {
      blocks: [
        { p: FERRYMEN },
        { list: ['The fourth mooring ring is new iron.', 'The planks of the seaward half are nailed, not pegged.'] },
        { box: [{ p: 'They say the old one went into the water with a boat on it.' }], title: 'If the party asks the ferrymen about the ring' },
      ],
    },
  },
};
const WRECK = { id: 'the-wreck', name: 'The wreck', key: '2', type: 'area', parentId: 'drowned-harbour', identity: 'A cog on her side on the bar.' };
const TIDE = { id: 'tide-left', name: 'What the tide left', die: 'd6', rows: [{ min: 1, max: 6, result: 'A drowned lantern' }] };

function seed() {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  // The wreck first: the pack's rows come back in no set order, and Spots here must still follow the key.
  for (const data of [HARBOUR, WRECK, JETTY]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  world.tables.library_entries.push({ id: 'entry-tide', pack_id: 'pack-reed', kind: 'table', pack_entry_id: TIDE.id, name: TIDE.name, data: TIDE });
}

/** The jetty with a rule that carries its own icon button (pf-12e), as the head drew one beside Move on before pp93-1. */
function withRuleButton() {
  const entry = world.tables.library_entries.find((e) => e.id === 'entry-the-jetty')!;
  entry.data = { ...JETTY, rules: [{ id: 'fell-in', name: 'Falling into the harbour', text: 'Cold, and the piles are slick.', button: { icon: 'water-splash', words: 'Someone fell in' } }] };
}

/** The harbour with two rules of its own, the second kept for the GM (pf-12d). */
function withHarbourRules() {
  const entry = world.tables.library_entries.find((e) => e.id === `entry-${HARBOUR.id}`)!;
  entry.data = {
    ...HARBOUR,
    rules: [
      { id: 'slack', name: 'Slack water', text: 'A boat drifts one spot a turn.' },
      { id: 'hides', name: 'What the ferryman hides', text: 'He sank the second boat himself.', gmOnly: true },
    ],
  };
}

/** Waits until the place's rules are read: Region's Rules tab has the jetty's rule; then closes it. */
async function rulesRead() {
  const sheet = await openRegion('Rules');
  await within(sheet).findByText('Falling into the harbour');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Region' })).toBeNull());
}

/** The party at a place: one of the pack's, or one typed by hand. */
async function at(where: 'harbour' | 'jetty' | 'typed' | 'bare-jetty') {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  // 'bare-jetty': the jetty made with no words for the players, so the party's place has no pieces (fx3-10).
  const data = where === 'harbour' ? HARBOUR : where === 'bare-jetty' ? { ...JETTY, playerView: {} } : JETTY;
  const moved =
    where === 'typed'
      ? await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: 'Fenwick Hole', placeId: null, packEntry: null })
      : await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
  if (!moved.ok) throw new Error(moved.message);
  return { trip, row: (await loadGroupPlaces(world.db, campaign, trip))!.get(1)! };
}

/** Encounters waiting, as the strip registers them in "Waiting for you" (S8a): Start is each one's first answer. */
function lurkers(n: number): WaitingSourceItem[] {
  return Array.from({ length: n }, (_, i) => {
    const name = i === 0 ? 'Bog lurker' : `Bog lurker ${i + 1}`;
    return { id: `encounter:${i + 1}`, kind: 'encounter', title: `An encounter waits: ${name}`, actions: [{ id: 'start', label: 'Start', icon: 'crossed-swords' }], card: <section aria-label={`Encounter waiting: ${name}`}>{name}</section> };
  });
}

/** A band with no session running, as SceneTime says it (its Resume session then holds the accent). */
function PausedStrip() {
  useStripPaused(true);
  return null;
}

function page(trip: string, row: GroupPlace | null, opts: { waiting?: number; paused?: boolean } = {}) {
  const onChanged = vi.fn();
  const view = render(
    <ToastHost>
      <SceneWaitingProvider>
        {opts.paused && <PausedStrip />}
        {opts.waiting ? <WaitingSource sourceKey="strip" items={lurkers(opts.waiting)} /> : null}
        <GmPlacePage
          db={world.db}
          user={gm()}
          campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }}
          expeditionId={trip}
          group={1}
          groupLabel={null}
          row={row}
          recent={[]}
          marching={<section aria-label="Marching order">Marching order</section>}
          units={TEST_UNITS}
          callerNow={noCaller}
          onChanged={onChanged}
        />
      </SceneWaitingProvider>
    </ToastHost>,
  );
  return { ...view, onChanged };
}

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  seed();
});
afterEach(cleanup);

describe('the GM’s place page', () => {
  it('at a place that holds spots: its name with no line under it, the spots as plain numbered rows, Region behind Rules, Move on, no foot line', async () => {
    const { trip, row } = await at('harbour');
    page(trip, row);
    expect(await screen.findByRole('heading', { name: 'The Drowned Harbour', level: 2 })).toBeTruthy();
    const spots = await screen.findByRole('region', { name: 'Locations' });
    expect(await within(spots).findByText('1. The jetty')).toBeTruthy();
    expect(await within(spots).findByText('Where the bog road gives out.')).toBeTruthy();
    expect(within(spots).getByText('2. The wreck')).toBeTruthy();
    // In the key's order, whatever order the pack's rows come in.
    expect([...spots.querySelectorAll('.place-page__spot-name')].map((n) => n.textContent)).toEqual(['1. The jetty', '2. The wreck']);
    // Frame 8: no eye, no count, nothing to tap.
    expect(within(spots).queryAllByRole('button')).toHaveLength(0);
    expect(within(spots).queryByText(/shown/)).toBeNull();
    expect(await regionTile()).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move on' }).className).toContain('raised-tile--accent');
    expect(screen.queryByRole('button', { name: /Change place/ })).toBeNull();
    // B3 (p2p-10; LA1's fixes): the pack's line no longer stands under the name, and the card has no foot line with its
    // lone kind word (the source line is inside Notes). Read once the pack's entry is in (its tables follow it).
    expect(await within(await screen.findByRole('region', { name: 'Tables' })).findByText('What the tide left')).toBeTruthy();
    expect(screen.queryByText('A silted harbour of five spots, crossed by boat or by swimming.')).toBeNull();
    expect(screen.queryByText(/Region\. From your adventure/)).toBeNull();
    // No "Waiting for you" on the page: what waits is behind Notices and the "!" (notices-for-the-gm, #1334).
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    expect(screen.queryByText('Nothing waits.')).toBeNull();
  });

  // Purpose (#1676, #821): the list under the card has the sheets' order whatever a place's kind: by map number as a
  // number, then those with no number.
  it('the Locations list under the card is by map number, then those with none', async () => {
    const MUD = { id: 'mud-flat', name: 'The mud flat', type: 'location', parentId: 'drowned-harbour', identity: 'Grey mud to the knee.' };
    const SLUICE = { id: 'sluice', key: '10', name: 'The sluice', type: 'location', parentId: 'drowned-harbour', identity: 'A gate the sea forgot.' };
    for (const data of [SLUICE, MUD]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const { trip, row } = await at('harbour');
    page(trip, row);
    const spots = await screen.findByRole('region', { name: 'Locations' });
    await within(spots).findByText('10. The sluice');
    expect([...spots.querySelectorAll('.place-page__spot-name')].map((n) => n.textContent)).toEqual(['1. The jetty', '2. The wreck', '10. The sluice', 'The mud flat']);
  });
  // Purpose (pp93-1; 93-22; story 15): the card holds no Checks here, though the harbour's check stands in here.
  it('at a spot: a Region in the trail opens its Areas and moves nobody; no spots list; no Waiting for you; no Checks here', async () => {
    const { trip, row } = await at('jetty');
    const { onChanged } = page(trip, row);
    expect(await screen.findByRole('heading', { name: '1. The jetty', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Locations' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    await within(await screen.findByRole('region', { name: 'Tables' })).findByText('What the tide left');
    expect(screen.queryByRole('heading', { name: 'Checks here' })).toBeNull();
    expect(screen.queryByRole('switch', { name: /Encounter check/ })).toBeNull();
    expect(document.querySelector('.place-page__check-line')).toBeNull();
    // The trail never moves the party (p2p-8). The harbour is a Region in this pack, so it opens Areas (SB5).
    const trail = screen.getByRole('navigation', { name: 'Where it sits' });
    await userEvent.click(within(trail).getByRole('button', { name: 'The Drowned Harbour' }));
    const areas = await screen.findByRole('dialog', { name: 'The Drowned Harbour: Areas' });
    expect(within(areas).getByRole('button', { name: '1 The jetty Party here' })).toBeTruthy();
    expect(onChanged).not.toHaveBeenCalled();
  });

  // Purpose (⚑ 2, ruled 2026-11-18: "Yes, footprints"): Move on carries the footprints, the app's travel mark, not the
  // map pin.
  it('Move on carries the footprints, not the pin', async () => {
    const { trip, row } = await at('jetty');
    const marks = render(
      <>
        <span data-mark="travel">
          <StepIcon name="travel" size={20} />
        </span>
        <span data-mark="pin">
          <Icon name="pin" size={20} />
        </span>
      </>,
    );
    const travel = marks.container.querySelector('[data-mark="travel"] svg')!.innerHTML;
    const pin = marks.container.querySelector('[data-mark="pin"] svg')!.innerHTML;
    marks.unmount();
    page(trip, row);
    const moveOn = await screen.findByRole('button', { name: 'Move on' });
    expect(moveOn.querySelector('svg')!.innerHTML).toBe(travel);
    expect(moveOn.querySelector('svg')!.innerHTML).not.toBe(pin);
  });

  // Purpose (p2p-15; plan B3): no calls line at a Location, even where an attached adventure has a call to give (the
  // rule behind it, a settlement only, is B19's).
  it('no calls line on the place page, even with a call to give', async () => {
    world.tables.library_entries.push({ id: 'entry-hook', pack_id: 'pack-reed', kind: 'adventureHook', pack_entry_id: 'bell', name: 'The drowned bell', data: { text: 'It rings at low tide.', pays: '', giver: null, order: 0 } });
    const { trip, row } = await at('jetty');
    page(trip, row);
    expect(await within(await screen.findByRole('region', { name: 'Tables' })).findByText('What the tide left')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('button', { name: /Calls to adventure/ })).toBeNull();
  });

  // Purpose (#1742; 97-G68): Region opens on Knowledge, the book's words whole and unfolded, with no title; Rules is a tab
  // away. The short facts stand first, before the first heading, with no eye (rgs-1); the one region's name is not drawn
  // over them (#2452).
  it('Region opens on the place’s Knowledge, its short facts first, its Rules a tab away', async () => {
    withHarbourRules();
    const user = userEvent.setup();
    const { trip, row } = await at('harbour');
    page(trip, row);
    await within(await screen.findByRole('region', { name: 'Tables' })).findByText('What the tide left');
    await user.click(await regionTile());
    const sheet = within(await screen.findByRole('dialog', { name: 'Region' }));
    const headings = () => sheet.getAllByRole('heading').map((h) => h.textContent);
    expect(sheet.getByRole('button', { name: 'Knowledge' }).getAttribute('aria-pressed')).toBe('true');
    expect(headings()).toEqual(['What everyone knows']);
    expect(sheet.getByText('Nobody crosses at slack water.')).toBeTruthy();
    const facts = sheet.getByRole('group', { name: 'Facts' });
    expect(facts.textContent).toBe('Tides. Two a day; the bar dries at low water.');
    expect(within(facts).queryByRole('switch')).toBeNull();
    expect(facts.compareDocumentPosition(sheet.getByRole('heading')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Rules' }));
    expect(headings()).toEqual(['Slack water', 'What the ferryman hides']);
    expect(sheet.getByText('A boat drifts one spot a turn.')).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Facts' })).toBeNull();
  });

  // Purpose (rgs-2; 92-6): on Knowledge the eye at a heading starts shut; a tap shares that section with the group at once,
  // with no toast; a second tap takes it back.
  it("Region: a Knowledge heading's eye shares its section, and a second tap takes it back", async () => {
    const user = userEvent.setup();
    const { trip, row } = await at('harbour');
    page(trip, row);
    const sheet = within(await openRegion());
    const eye = () => sheet.findByRole('switch', { name: 'Shown to the players: What everyone knows' });
    expect((await eye()).getAttribute('aria-checked')).toBe('false');
    await user.click(await eye());
    await waitFor(async () => expect((await eye()).getAttribute('aria-checked')).toBe('true'));
    const shared = () => world.tables.knowledge_shares.filter((k) => k.shared === true && !k.undone).map((k) => [k.group_number, k.entry_id, k.section_at]);
    expect(shared()).toEqual([[1, HARBOUR.id, 0]]);
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(await eye());
    await waitFor(async () => expect((await eye()).getAttribute('aria-checked')).toBe('false'));
    expect(shared()).toEqual([]);
  });

  // Purpose (rgs-2; mc-51, pf-12d): on Rules the eye starts open; a tap closes the rule to the players. A rule the book
  // keeps for the GM has no switch: its crossed eye says why in a pop-up, and nothing is written.
  it("Region: a rule's eye starts open and closes it; the GM's own rule says why it can't be opened", async () => {
    withHarbourRules();
    const user = userEvent.setup();
    const { trip, row } = await at('harbour');
    page(trip, row);
    const sheet = within(await openRegion('Rules'));
    const eye = () => sheet.findByRole('switch', { name: 'Shown to the players: Slack water' });
    expect((await eye()).getAttribute('aria-checked')).toBe('true');
    await user.click(await eye());
    await waitFor(async () => expect((await eye()).getAttribute('aria-checked')).toBe('false'));
    const written = () => world.tables.place_rule_switches.map((s) => [s.entry_id, s.rule_id, s.which, s.value]);
    expect(written()).toEqual([[HARBOUR.id, 'slack', 'eye', false]]);
    // The Region's two switches (#1680), and one eye.
    expect(sheet.getAllByRole('switch').map((s) => s.getAttribute('aria-label') ?? s.textContent)).toEqual(['Encounters', 'Resting', 'Shown to the players: Slack water']);
    await user.click(sheet.getByRole('button', { name: "The GM's alone: What the ferryman hides" }));
    expect(await screen.findByText(GM_ONLY_RULE_WHY)).toBeTruthy();
    expect(written()).toHaveLength(1);
  });

  // Purpose (rgs-2; hard rule 5's honesty, as the map's eye in #851): while what the players see can't be read, no eye is
  // drawn, never a shut one, and the sheet says so; the book's words still show.
  it('Region draws no eye when what the players see can’t be read, and says so', async () => {
    const { trip, row } = await at('harbour');
    page(trip, row);
    world.failTable('knowledge_shares', 'The connection dropped.');
    const sheet = within(await openRegion());
    expect(await sheet.findByText(EYES_UNREAD)).toBeTruthy();
    expect(sheet.queryAllByRole('switch')).toHaveLength(0);
    expect(sheet.getByText('Nobody crosses at slack water.')).toBeTruthy();
  });

  // Purpose (#1680; as the eyes): while the GM's switches can't be read, neither Encounters nor Resting is drawn, never one
  // that says on by mistake; the rules' words still show.
  it('Region draws no switch when the GM’s switches can’t be read, and says so', async () => {
    withHarbourRules();
    const { trip, row } = await at('harbour');
    page(trip, row);
    world.failTable('place_rule_switches', 'The connection dropped.');
    const sheet = within(await openRegion('Rules'));
    expect(await sheet.findByText(RULES_UNREAD)).toBeTruthy();
    expect(sheet.queryAllByRole('switch')).toHaveLength(0);
    expect(sheet.getByText('A boat drifts one spot a turn.')).toBeTruthy();
  });

  // Purpose (#711; page 92 part 2): the log's Undo on one section's share takes back its own section's share, not a
  // later share of another section.
  it("the log's Undo on one section's share leaves a later share of another section", async () => {
    const entry = world.tables.library_entries.find((e) => e.id === `entry-${HARBOUR.id}`)!;
    entry.data = { ...HARBOUR, gm: { sections: [...HARBOUR.gm.sections, { heading: 'What the ferrymen say', text: 'The bar moves every spring.' }] } };
    await at('harbour');
    const { setKnowledgeShare } = await import('../modules/expedition/placeKnowledge.ts');
    for (const sectionAt of [0, 1]) expect(await runCommand(registry, world.db, gm(), setKnowledgeShare, { campaignId: campaign, group: 1, packId: 'pack-reed', entryId: HARBOUR.id, sectionAt, share: true })).toMatchObject({ ok: true });
    const shared = () => world.tables.knowledge_shares.filter((k) => k.shared === true && !k.undone).map((k) => Number(k.section_at));
    expect(shared().sort()).toEqual([0, 1]);
    const first = world.tables.knowledge_shares.find((k) => Number(k.section_at) === 0 && k.shared === true)!;
    expect(await logUndoOf('knowledge_shares', first.id)).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(shared()).toEqual([1]));
  });

  // Purpose (#465; ruled A, 2026-12-03; hard rule 5): after an Update renames the place's entry, Region opens the same
  // knowledge, a section shared before the rename reads as shared, and the GM's tap takes that same share back.
  it('at a place an Update renamed, Region opens the same knowledge and takes back what was shared before', async () => {
    const user = userEvent.setup();
    const { trip, row } = await at('harbour');
    const shared = await world.db.rpc('set_knowledge_share' as never, { campaign, group_no: 1, pack: 'pack-reed', entry_id: HARBOUR.id, section_at: 0, share: true } as never);
    expect((shared as { error: unknown }).error).toBeNull();
    const entry = world.tables.library_entries.find((e) => e.pack_entry_id === HARBOUR.id)!;
    Object.assign(entry, { pack_entry_id: 'the-harbour-now', data: { ...HARBOUR, id: 'the-harbour-now', replaces: [HARBOUR.id] } });
    forgetPackPlaces();
    page(trip, row);
    // Until the pack is read, a tap says so; then the sheet opens.
    const sheet = await openRegion();
    expect(within(sheet).getByText('Nobody crosses at slack water.')).toBeTruthy();
    const eye = await within(sheet).findByRole('switch', { name: 'Shown to the players: What everyone knows' });
    expect(eye.getAttribute('aria-checked')).toBe('true');
    await user.click(eye);
    await waitFor(() => expect(world.tables.knowledge_shares.map((k) => [k.entry_id, k.shared])).toEqual([[HARBOUR.id, false]]));
  });

  // Purpose (frame 2b; pp93-1; #1669; #1671): a place typed by hand has no Knowledge, no Rules, no book's words and no
  // foot line, and its Region tile says why in a pop-up; it no longer lists the setting's check (Checks here went); no
  // Notes; Move on opens the picker at once: there is no way on to list (#1681).
  it('a place made by hand: no Knowledge, Rules, book’s words, Notes, check line or foot; Move on opens the picker', async () => {
    const user = userEvent.setup();
    const { trip, row } = await at('typed');
    page(trip, row);
    expect(await screen.findByRole('heading', { name: 'Fenwick Hole', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Knowledge' })).toBeNull();
    // The one button named Rules is the page's own tile (97-G67), under the card.
    expect(screen.getAllByRole('button', { name: 'Rules' })).toHaveLength(1);
    expect(within(screen.getByRole('region', { name: 'Where the party is' })).queryByRole('button', { name: 'Rules' })).toBeNull();
    expect(document.querySelector('.book-rows')).toBeNull();
    expect(screen.queryByText(NO_BOOK_TEXT)).toBeNull();
    expect(screen.queryByText(/From your adventure/)).toBeNull();
    expect(screen.queryByText(/Wandering encounters/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Notes' })).toBeNull();
    await user.click(await regionTile());
    expect(await screen.findByText(NO_REGION.title)).toBeTruthy();
    expect(screen.getByText(NO_REGION.why)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Region' })).toBeNull();
    // A tap on words that are no button closes it, and does nothing else.
    await user.click(screen.getByRole('heading', { name: 'Fenwick Hole', level: 2 }));
    await user.click(screen.getByRole('button', { name: 'Move on' }));
    expect(await screen.findByRole('dialog', { name: 'Where now?' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Move on' })).toBeNull();
  });

  // Purpose (#1669): with no place yet the card asks for one, and Move on, the accent, leads to the picker.
  it('no place yet: "Where are we?", and Move on leads to the picker', async () => {
    const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
    page(started.data!.id, null);
    expect(await screen.findByRole('heading', { name: 'Where are we?', level: 2 })).toBeTruthy();
    const moveOn = screen.getByRole('button', { name: 'Move on' });
    expect(moveOn.className).toContain('raised-tile--accent');
    await userEvent.click(moveOn);
    expect(await screen.findByRole('dialog', { name: 'Where are we?' })).toBeTruthy();
  });

  it('a spot’s own tables stand in a Tables card', async () => {
    const { trip, row } = await at('jetty');
    page(trip, row);
    const tables = await screen.findByRole('region', { name: 'Tables' });
    expect(await within(tables).findByText('What the tide left')).toBeTruthy();
  });

  // Purpose (#1675; 97-G34): a table under Tables opens the same rows as one in the book's words, and a row's tap there
  // is kept as rolled by hand.
  it('a table under Tables opens its rows, and a row’s tap is kept', async () => {
    const user = userEvent.setup();
    const { trip, row } = await at('jetty');
    page(trip, row);
    await user.click(await within(await screen.findByRole('region', { name: 'Tables' })).findByRole('button', { name: /What the tide left/ }));
    const rows = within(await screen.findByRole('dialog', { name: 'What the tide left' })).getAllByRole('radio');
    expect(rows).toHaveLength(TIDE.rows.length);
    await user.click(rows[0]!);
    await waitFor(() => expect(world.tables.table_reads.map((r) => r.table_id)).toEqual([TIDE.id]));
    expect(screen.queryByRole('dialog', { name: 'What the tide left' })).toBeNull();
  });

  // Purpose (notices-for-the-gm, "Move on", 92-1; SB7, 97-G13, #1679): while an encounter waits, the page draws no Waiting
  // for you, but its panel over the place's card, which is shrunk under it with nothing between; a tap on the shrunk
  // card brings the place back; Move on keeps the accent (⚑ 13, taken as drawn).
  it('while an encounter waits, draws its panel over the place’s shrunk card, no Waiting for you, and Move on keeps the accent', async () => {
    const user = userEvent.setup();
    const { trip, row } = await at('jetty');
    const { container } = page(trip, row, { waiting: 1 });
    await screen.findByRole('heading', { name: '1. The jetty', level: 2 });
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    const scenePage = container.querySelector('.scene-page') as HTMLElement;
    const encounter = await within(scenePage).findByRole('region', { name: 'Encounter waiting: Bog lurker' });
    // Straight over the place's card: nothing of the place's own between them.
    const under = encounter.closest('.encounter-stage__panel')!.nextElementSibling!;
    expect(under.className).toContain('encounter-stage__place--shrunk');
    expect(under.querySelector('.place-page__card')!.closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Move on' }).className).toContain('raised-tile--accent');
    await user.click(screen.getByRole('button', { name: 'Open 1. The jetty' }));
    expect(container.querySelector('.encounter-stage__place--shrunk')).toBeNull();
    expect(container.querySelector('.place-page__card')!.closest('[inert]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open the encounter: An encounter waits: Bog lurker' })).toBeTruthy();
  });

  // Purpose (F-059, 92-14): with no encounter waiting, the page draws the place's card alone, whole.
  it('draws no encounter panel with nothing waiting', async () => {
    const { trip, row } = await at('jetty');
    const { container } = page(trip, row);
    await screen.findByRole('heading', { name: '1. The jetty', level: 2 });
    expect(container.querySelector('.encounter-stage__panel, .encounter-stage__place--shrunk, .encounter-stage__bar')).toBeNull();
  });

  // Purpose (spec SB2, "phone ... order is fixed"; 97-H1, 97-H2; #1669): the page's parts stand in the phone's order, which
  // is also the Tab key's: the top tiles, the bottom tiles, the marching order, the place's card, the map.
  it('stands in the phone’s order: tiles, marching order, card, map', async () => {
    const { trip, row } = await at('jetty');
    const { container } = page(trip, row);
    await screen.findByText(FERRYMEN);
    expect([...container.querySelectorAll<HTMLElement>('.scene-page__area')].map((a) => a.dataset.area)).toEqual(['top', 'bottom', 'marching', 'card', 'map']);
    expect(within(container.querySelector('[data-area="marching"]') as HTMLElement).getByRole('region', { name: 'Marching order' })).toBeTruthy();
    expect(within(container.querySelector('[data-area="top"]') as HTMLElement).getAllByRole('button').map((b) => b.textContent)).toEqual(['No caller', 'Encounter']);
    expect(within(container.querySelector('[data-area="bottom"]') as HTMLElement).getAllByRole('button').map((b) => b.textContent)).toEqual(['Rules', 'Move on']);
  });
});

describe('the card is the book’s own words (#1671; srp-1)', () => {
  // Purpose: the card opens on the pack's own words for the GM, its paragraph, list and boxed aside, and on nothing the
  // app rewrote: no piece from the players' side of the pack, no edit, no book button and no Notes.
  it('shows the book’s words at once: no pieces, no book button, no Notes', async () => {
    const { trip, row } = await at('jetty');
    page(trip, row);
    const card = await screen.findByRole('region', { name: 'Where the party is' });
    expect(await within(card).findByText(FERRYMEN)).toBeTruthy();
    expect(within(card).getByText('The fourth mooring ring is new iron.').closest('li')).not.toBeNull();
    expect(within(card).getByText(/^If the party asks the ferrymen about the ring/)).toBeTruthy();
    expect(row.pieces.length).toBeGreaterThan(0);
    expect(screen.queryByText(JETTY_SAYS)).toBeNull();
    expect(screen.queryByText(/Green copper/)).toBeNull();
    for (const gone of [/^Edit piece/, 'From the book', 'Notes', '+ Piece', 'Hide all']) expect(screen.queryByRole('button', { name: gone })).toBeNull();
  });

  // Purpose: the words come from the pack, not from the place's pieces: a place with no pieces has the same words.
  it('a place with no pieces shows the book’s words too', async () => {
    const { trip, row } = await at('bare-jetty');
    page(trip, row);
    expect(row.pieces).toHaveLength(0);
    expect(await screen.findByText(FERRYMEN)).toBeTruthy();
  });

  // Purpose: a place whose pack gives no book text says so, never an empty card.
  it('a place without book text says so', async () => {
    const { trip, row } = await at('harbour');
    page(trip, row);
    expect(await screen.findByText(NO_BOOK_TEXT)).toBeTruthy();
  });

  // Purpose (story 24; round 2, ruling 2): no rule icon in the card's head, though the place's rule carries one.
  it('no rule icon beside the place’s name', async () => {
    withRuleButton();
    const { trip, row } = await at('jetty');
    const { container } = page(trip, row);
    await screen.findByText(FERRYMEN);
    await rulesRead();
    expect(screen.queryByRole('button', { name: /Someone fell in/ })).toBeNull();
    expect(within(container.querySelector('.place-page__title-row') as HTMLElement).queryAllByRole('button')).toHaveLength(0);
  });
});

describe('a piece’s label (cs-41; kw-1 (a), 2026-11-15)', () => {
  // Purpose: every label is one shared rule, `.book-label` in the book's faces stylesheet: the book label's colour and
  // regular weight from the shared tokens (so it switches in dark mode with them); creation keeps no copy of its own.
  it('is one rule in bookFaces.css, the label colour and weight tokens, and no copy elsewhere', async () => {
    const flat = (path: string) => readStyles(path).replace(/\s+/g, ' ');
    const rule = /(?:^|[}/])\s*\.book-label \{([^}]*)\}/.exec(flat('src/ui/bookFaces.css'))?.[1] ?? '';
    expect(rule).toContain('color: var(--book-label)');
    expect(rule).toContain('font-weight: var(--weight-book-label)');
    expect(flat('src/ui/creation.css')).not.toMatch(/(?:^|[}/])\s*\.book-label \{/);
    expect(flat('src/app/GmPlacePage.css')).not.toContain('.place-page__lead');
  });
});

describe('one accent (the #785 review)', () => {
  it('while the strip is paused, Move on is plain (Resume session keeps the accent)', async () => {
    const { trip, row } = await at('jetty');
    page(trip, row, { paused: true });
    await screen.findByRole('heading', { name: '1. The jetty', level: 2 });
    expect(screen.getByRole('button', { name: 'Move on' }).className).not.toContain('raised-tile--accent');
  });

  // Purpose: the page keeps one accent: the Move on tile, and nothing else on it.
  it('the page’s one accent is Move on', async () => {
    const { trip, row } = await at('jetty');
    page(trip, row);
    await screen.findByText(FERRYMEN);
    expect(document.querySelectorAll('.button-primary, .raised-tile--accent')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Move on' }).className).toContain('raised-tile--accent');
  });

  // Purpose (st-2, page 16): the accent is Start or Resume session while none runs; else the first thing waiting; else
  // Move on; else Start expedition between expeditions; else none (Next turn is never it).
  it('who holds it: the session button while none runs; else what waits; else Move on; else Start expedition; else none', () => {
    expect(accentOwner({ running: false, page: true, waiting: true })).toBe('session');
    expect(accentOwner({ running: false, page: false, waiting: false, between: true })).toBe('session');
    expect(accentOwner({ running: true, page: false, waiting: true })).toBe('waiting');
    expect(accentOwner({ running: true, page: true, waiting: true })).toBe('waiting');
    expect(accentOwner({ running: true, page: true, waiting: false })).toBe('move');
    expect(accentOwner({ running: true, page: false, waiting: false, between: true })).toBe('expedition');
    expect(accentOwner({ running: true, page: false, waiting: false })).toBe('none');
  });
});

describe('the strip’s cards in the page’s slot', () => {
  // Purpose (the #785 review): the cards move between the strip and the page's slot without being drawn again, so an
  // open choice (Which watch?) survives the page coming and going.
  it('keep their state when the page’s slot comes and goes', async () => {
    const user = userEvent.setup();
    function Card() {
      const [picked, setPicked] = useState(false);
      return (
        <button type="button" onClick={() => setPicked(true)}>
          {picked ? 'Picked' : 'Pick a watch'}
        </button>
      );
    }
    // S8a: the card is a source's item, and the page is the panel (one hosting it, as WaitingForYou does).
    function Page() {
      const hosting = useWaitingPanel()?.hosting;
      return <section aria-label="The page">{hosting && <WaitingPanel />}</section>;
    }
    const item: WaitingSourceItem = { id: 'encounter:1', kind: 'encounter', title: 'An encounter waits', actions: [], card: <Card /> };
    const view = (withPage: boolean) => (
      <SceneWaitingProvider>
        <section aria-label="The strip">
          <WaitingSource sourceKey="strip" items={[item]} />
        </section>
        {withPage && <Page />}
      </SceneWaitingProvider>
    );
    const { rerender } = render(view(false));
    await user.click(within(screen.getByRole('region', { name: 'The strip' })).getByRole('button', { name: 'Pick a watch' }));
    // The button keeps the focus the tap gave it as its node moves into the page.
    const picked = screen.getByRole('button', { name: 'Picked' });
    picked.focus();
    rerender(view(true));
    expect(within(screen.getByRole('region', { name: 'The page' })).getByRole('button', { name: 'Picked' })).toBeTruthy();
    expect(document.activeElement).toBe(picked);
    rerender(view(false));
    expect(within(screen.getByRole('region', { name: 'The strip' })).getByRole('button', { name: 'Picked' })).toBeTruthy();
  });
});

describe('Waiting for you, left out while empty', () => {
  // Purpose (the #785 re-review): where the page leaves the card out while empty, a slow read of its own list never
  // hides a waiting encounter card; with nothing in the strip it stays out while it reads (no "Opening…" that goes).
  it('shows while its own list loads when strip cards wait, and stays out when none do', () => {
    const campaignRow = { id: campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
    // S8a: the strip's card is a source's item in the same provider (it was the card's `lead` before).
    const card = (count: number) =>
      render(
        <SceneWaitingProvider>
          <WaitingSource sourceKey="strip" items={lurkers(count)} />
          <WaitingForYou db={world.db} user={gm()} campaign={campaignRow} onChanged={() => undefined} quiet />
        </SceneWaitingProvider>,
      ).container.querySelector('section.waiting-card')!;
    // Read at once, before its own list has loaded.
    expect(card(1).hasAttribute('hidden')).toBe(false);
    cleanup();
    expect(card(0).hasAttribute('hidden')).toBe(true);
  });
});

describe('the card outside a dungeon (LA7, #903; pp93-1; #1669)', () => {
  // Purpose (pp93-1; stories 15, 16; #1669): the card holds no Checks here and no turn tile (the turn is in the band's
  // title): the name, then the book's words (#1671); no tiles grid and no group of buttons in the card.
  it('no Checks here and no turn tile: the name, then the book’s words', async () => {
    const { trip, row } = await at('jetty');
    page(trip, row);
    const card = await screen.findByRole('region', { name: 'Where the party is' });
    await screen.findByText(FERRYMEN);
    expect(within(card).queryByText('Checks here')).toBeNull();
    expect(within(card).queryByText(/^Turn \d/)).toBeNull();
    expect(card.querySelector('.tile-grid')).toBeNull();
    const parts = [...card.querySelectorAll('.place-page__name, .book-rows, .place-page__pieces, .button-group, .place-page__notes')].map((n) => n.className);
    expect(parts).toEqual(['place-page__name', 'book-rows']);
  });

  // Purpose (pp93-1; story 15): a place typed by hand, with the setting's check alone, has no Checks here either: the
  // setting's line is not on the card.
  it('a place typed by hand: no Checks here, no setting’s line', async () => {
    const { trip, row } = await at('typed');
    page(trip, row);
    expect(await screen.findByRole('heading', { name: 'Fenwick Hole', level: 2 })).toBeTruthy();
    expect(screen.queryByText('Checks here')).toBeNull();
    expect(screen.queryByText(/Wandering encounters/)).toBeNull();
  });
});

describe('die glyphs (ds-3, mc-39b)', () => {
  // Purpose: each table's die carries the die glyph (the own check's line left the card with Checks here, pp93-1).
  it('each table’s die carries the die glyph', async () => {
    const { trip, row } = await at('jetty');
    page(trip, row);
    const tables = await screen.findByRole('region', { name: 'Tables' });
    await within(tables).findByText('What the tide left');
    // Loop 5b piece E (TW1): the place page's row gives the die on a line of its own, under the name.
    expect(tables.querySelector('.table-item__die .die-glyph--d6')).toBeTruthy();
  });
});

describe('the book’s faces (po-3)', () => {
  it('the page and its pop-ups take the faces alone; creation’s scope is not set', async () => {
    function Probe() {
      return <p>{useContext(BookTypeScope) ? 'creation scope' : 'not creation'}</p>;
    }
    render(
      <BookFaces>
        <Probe />
        <Dialog label="A pop-up" onClose={() => undefined}>
          <p>Inside</p>
        </Dialog>
      </BookFaces>,
    );
    expect(screen.getByText('not creation')).toBeTruthy();
    const dialog = await screen.findByRole('dialog', { name: 'A pop-up' });
    expect(dialog.closest('.book-faces')).toBeTruthy();
    expect(dialog.closest('.book-type')).toBeNull();
  });
});

// The map on the page (the whole Scene's S13; mc-58 with the lead's ruling (c): opened whole, as the party has no
// position on a map; page 11's frames 1a, 1b, 2c, 4a, 4b, 4d; the eye, 5m-3). In plain words:
//   * where the pack names a map the campaign hasn't added, the page asks for it in the map's place: the map's title, the
//     file's name and "+ Map";
//   * else the map tile (#1669; 97-G1), the place's own map or the one of the place a spot is in: the picture alone, with
//     no words, no zoom and no eye;
//   * a tap on it opens the map whole, the place's name over "The map", the zoom, and the eye beside the ✕;
//   * the eye shares the map at once with no toast; a second tap makes it the GM's alone again;
//   * a place made by hand with no map draws nothing of a map.
describe('the map on the GM’s place page (S13, 5m-3)', () => {
  const CHART = { id: 'harbour-chart', file: 'harbour-chart.png', title: 'The Drowned Harbour, the harbour chart', alt: 'A silted harbour and its five spots', locationIds: ['drowned-harbour'] };
  const mapEntry = () => world.tables.library_entries.push({ id: 'entry-chart', pack_id: 'pack-reed', kind: 'map', pack_entry_id: CHART.id, name: CHART.title, data: CHART });
  /** The campaign's copy, added and tied to the place the party is at (its file in the bucket). */
  async function added(row: GroupPlace) {
    world.tables.assets.push({ id: 'asset-chart', campaign_id: campaign, kind: 'map', name: CHART.title, visibility: 'gm' });
    await world.db.storage.from('campaign-files').upload(`${campaign}/asset-chart`, new Blob(['a chart'], { type: 'image/png' }));
    const tied = world.tables.places.find((p) => p.id === row.place!.id)!;
    tied.map_asset_id = 'asset-chart';
  }
  const mapTile = () => screen.findByRole('region', { name: 'The map' });
  /** The tile's picture come, then its pop-up opened with a tap. */
  async function openMap() {
    const tile = await mapTile();
    const img = await waitFor(() => {
      const found = tile.querySelector('img');
      if (!found) throw new Error('no picture yet');
      return found;
    });
    fireEvent.load(img);
    await userEvent.click(within(tile).getByRole('button'));
    return screen.findByRole('dialog', { name: /The map/ });
  }

  // Purpose (S13; #1669): a map the pack names and the campaign hasn't added is asked for where its tile will stand.
  it('a place that holds spots asks for its map in the map’s place: title, file and + Map', async () => {
    mapEntry();
    const { trip, row } = await at('harbour');
    page(trip, row);
    const title = await screen.findByText(CHART.title);
    const area = title.closest('.scene-page__area') as HTMLElement;
    expect(area.dataset.area).toBe('map');
    expect(within(area).getByText('harbour-chart.png')).toBeTruthy();
    expect(within(area).getByRole('button', { name: '+ Map' })).toBeTruthy();
  });

  // Purpose (spec SB5, "The map tile has no words and no zoom"; 97-G1): at a spot the tile is the picture alone, one tap,
  // named for the map it opens; the eye is not on it.
  it('at a spot, the place’s map is a tile: the picture alone, no words, no zoom, no eye', async () => {
    mapEntry();
    const { trip, row } = await at('jetty');
    await added(row);
    page(trip, row);
    const tile = await mapTile();
    expect((tile.closest('.scene-page__area') as HTMLElement).dataset.area).toBe('map');
    expect(within(tile).getAllByRole('button')).toHaveLength(1);
    expect(within(tile).getByRole('button', { name: `${CHART.alt}: show the map whole` })).toBeTruthy();
    expect(tile.textContent).toBe('');
    expect(screen.queryByRole('switch', { name: 'The map shown to the players' })).toBeNull();
  });

  it('a tap on the map opens it whole: no title, the eye beside the ✕', async () => {
    mapEntry();
    const { trip, row } = await at('jetty');
    await added(row);
    page(trip, row);
    const popup = await openMap();
    expect(popup.getAttribute('aria-label')).toBe('The Drowned Harbour: The map');
    expect(within(popup).queryAllByRole('heading')).toHaveLength(0);
    expect(within(popup).getByRole('switch', { name: 'The map shown to the players' })).toBeTruthy();
    expect(within(popup).getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  // Purpose (page 92 part 2, 92-6): the map's eye shares it at once with no toast (its wrapper glows); a second tap makes
  // it the GM's alone again.
  it('the eye shares the map at once with no toast; a second tap makes it the GM’s alone again', async () => {
    const user = userEvent.setup();
    mapEntry();
    const { trip, row } = await at('jetty');
    await added(row);
    page(trip, row);
    const popup = await openMap();
    await user.click(await within(popup).findByRole('switch', { name: 'The map shown to the players' }));
    await waitFor(() => expect(within(popup).getByRole('switch', { name: 'The map shown to the players' }).getAttribute('aria-checked')).toBe('true'));
    expect(world.tables.assets.find((a) => a.id === 'asset-chart')?.visibility).toBe('all');
    expect(screen.queryByText(`Shown to the players: ${CHART.title}`)).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(within(popup).getByRole('switch', { name: 'The map shown to the players' }));
    await waitFor(() => expect(world.tables.assets.find((a) => a.id === 'asset-chart')?.visibility).toBe('gm'));
  });

  // Purpose (#851's review): while whether the players see the map can't be read, no eye is drawn (never a closed one
  // the copy may not have); a retry stands in its place.
  it("the eye isn't drawn when the copy's share can't be read: a retry instead", async () => {
    mapEntry();
    const { trip, row } = await at('jetty');
    await added(row);
    // The copy's row can't be read (its file still comes): the share is unknown.
    world.tables.assets.splice(world.tables.assets.findIndex((a) => a.id === 'asset-chart'), 1);
    page(trip, row);
    const popup = await openMap();
    expect(await within(popup).findByRole('button', { name: /couldn't be read\. Try again/ })).toBeTruthy();
    expect(within(popup).queryByRole('switch', { name: 'The map shown to the players' })).toBeNull();
  });

  it('a place made by hand with no map draws nothing of a map', async () => {
    mapEntry();
    const { trip, row } = await at('typed');
    page(trip, row);
    expect(await screen.findByRole('heading', { name: 'Fenwick Hole', level: 2 })).toBeTruthy();
    // Let the map's read settle.
    await waitFor(() => expect(screen.queryByText(CHART.title)).toBeNull());
    expect(screen.queryByRole('region', { name: 'The map' })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Map' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'The map' })).toBeNull();
  });
});

describe('the page’s words', () => {
  // Purpose (p2p-3, 2026-11-18): a keyed Location reads "1. The jetty", the number with the app's full stop, and a name
  // that already starts with its key, with or without the stop, is not doubled; a name with no key is left as it is.
  it('numbers a name as "1. The jetty", once', () => {
    expect(numberedName('1', 'The jetty')).toBe('1. The jetty');
    expect(numberedName('1', '1 The jetty')).toBe('1. The jetty');
    expect(numberedName('1', '1. The jetty')).toBe('1. The jetty');
    expect(numberedName('12', '12 The sluice')).toBe('12. The sluice');
    expect(numberedName('1', '10 The mud')).toBe('1. 10 The mud');
    expect(numberedName('1', '1')).toBe('1');
    expect(numberedName(null, 'Fenwick Hole')).toBe('Fenwick Hole');
  });
});

// The trail, Areas and Locations, and reading ahead (scene-build SB5, #1676; page 97, 97-G35 to 97-G37; the driver's
// ruling "A", 2026-11-19: no working eyes while reading ahead, a pop-up instead). An invented cove typed as the rulings
// name the kinds: a Region, an Area in it, and Locations in the Area.
describe('the trail and reading ahead (SB5)', () => {
  const LONG = '9. The Harbourmaster’s Landing Stage below the Old Lantern Tower, Seaward Side';
  const LONG_LINE = 'Worn steps down into the water, a bell rope hanging, and a smell of tar that the wind does not shift.';
  const ISLE = { id: 'saltwick', name: 'Saltwick Island', type: 'region' };
  const COVE = {
    id: 'drowned-cove',
    name: 'The Drowned Cove',
    type: 'area',
    parentId: 'saltwick',
    identity: 'A silted cove: black water, a dry bar.',
    playerView: { text: 'Black water and a dry bar.' },
    encounterCheck: { name: 'Encounter check', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, note: 'Roll d6 for an encounter each time the party rows to a new Location.' },
    // The Area's Knowledge, which its eye shares while reading ahead (ppf-2).
    gm: { sections: [{ heading: 'What the cove knows', text: 'The bar dries at low water.' }] },
  };
  const ANCHORAGE = {
    id: 'anchorage',
    name: 'The Anchorage',
    type: 'location',
    parentId: 'drowned-cove',
    identity: 'Slack water in the lee of the bar.',
    playerView: { text: 'Slack water in the lee of the bar; the boat swings on a mooring buoy.', aspects: [{ lead: 'Mooring buoy', text: 'Tarred cork, with a turn of new rope.' }] },
    tableIds: ['tide-left'],
  };
  const BREAKWATER_SAYS = 'A drowned wall of fitted stone; a boat can thread the gap at its middle.';
  // The book's own text for the GM about the breakwater, which its card shows while reading it ahead.
  const BREAKWATER_BOOK = 'The gap silts a little more each winter; by spring only a skiff gets through.';
  const BREAKWATER = {
    id: 'breakwater',
    key: '3',
    name: 'The Breakwater',
    type: 'location',
    parentId: 'drowned-cove',
    identity: 'A drowned wall of fitted stone.',
    playerView: { text: BREAKWATER_SAYS, aspects: [{ lead: 'Gap', text: 'Two oars wide; the tide runs hard through it.' }] },
    gm: { notes: 'The fourth ring is new iron.', sections: [{ heading: 'The new ring', text: 'Set this month by someone in a hurry.' }], text: { blocks: [{ p: BREAKWATER_BOOK, id: 'silt' }, { box: [{ p: 'Something swims in the gap.' }], title: 'Danger', tap: { fight: ['gap-eel'] } }, { box: [{ p: 'Under the third stone.' }], title: 'Tin box', tap: { hoard: 'Tin box' } }] } },
    source: 'p. 41',
    rules: [{ id: 'cold-water', name: 'Cold water', text: 'A character in the water is cold at once.' }],
  };
  const JETTY_TOO = { id: 'jetty-too', key: '1', name: 'The Jetty', type: 'location', parentId: 'drowned-cove', identity: 'Black piles and a ladder.' };
  const LANDING = { id: 'landing', key: '9', name: LONG, type: 'location', parentId: 'drowned-cove', identity: LONG_LINE };

  beforeEach(() => {
    for (const data of [ISLE, COVE, ANCHORAGE, BREAKWATER, JETTY_TOO, LANDING]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    // A call given by a person at the breakwater (so its Calls line shows there, B19), and a rumours table.
    world.tables.library_entries.push({
      id: 'entry-bell-rope',
      pack_id: 'pack-reed',
      kind: 'adventureHook',
      pack_entry_id: 'bell-rope',
      name: 'The bell rope',
      data: { text: 'Someone rings the bell at low water.', pays: '', giverNpcId: 'oswy', giver: { name: 'Oswy the ferryman', role: 'ferryman', place: '3 The Breakwater' }, order: 0 },
    });
    world.tables.library_entries.push({ id: 'entry-cove-rumours', pack_id: 'pack-reed', kind: 'table', pack_entry_id: 'cove-rumours', name: 'What they say on the bar', data: { uses: ['world.rumours'], die: 'd4', rows: [{ min: 1, max: 4, result: 'The bell rings by itself.', truth: 'false' }] } });
  });

  /** The party moved to one of the cove's places in the expedition `trip` (one is started when none is given). */
  async function partyAt(data: { id: string; name: string }, trip?: string) {
    const id = trip ?? ((await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } }).data.id;
    const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
    if (!moved.ok) throw new Error(moved.message);
    return { trip: id, row: (await loadGroupPlaces(world.db, campaign, id))!.get(1)! };
  }

  /** Opens one of the trail's sheets by its place's name. */
  async function openSheet(user: ReturnType<typeof userEvent.setup>, place: string, title: 'Areas' | 'Locations') {
    await user.click(await within(await screen.findByRole('navigation', { name: 'Where it sits' })).findByRole('button', { name: place }));
    return screen.findByRole('dialog', { name: `${place}: ${title}` });
  }

  /** Reads `name` ahead from the cove's Locations. */
  async function readAheadAt(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
    const sheet = await openSheet(user, 'The Drowned Cove', 'Locations');
    await user.click(within(sheet).getByRole('button', { name }));
    return sheet;
  }

  /** A sheet's rows as a screen reader says them, top to bottom, its ✕ left out. */
  const rowsOf = (sheet: HTMLElement) => [...sheet.querySelectorAll('.place-row')].map((r) => r.textContent!.replace(/\s+/g, ' ').trim());

  // Purpose (SB5; #821): the Area in the trail opens its Locations, by map number as a number ("10" after "9"), then
  // those with none by name; the party's row says "Party here"; the Area has no row of its own, for nobody can stand at
  // it. Nothing moves the party.
  it('the Area in the trail opens its Locations by map number, then by name, the party’s marked; nobody moves', async () => {
    const SHOAL = { id: 'shoal', name: 'A Shoal', type: 'location', parentId: 'drowned-cove', identity: 'Sand under a hand of water.' };
    const SLUICE = { id: 'sluice', key: '10', name: 'The Sluice', type: 'location', parentId: 'drowned-cove', identity: 'A gate the sea forgot.' };
    for (const data of [SLUICE, SHOAL]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const visits = world.tables.group_places.length;
    const { onChanged } = page(trip, row);
    const sheet = await openSheet(user, 'The Drowned Cove', 'Locations');
    expect(rowsOf(sheet)).toEqual(['1 The Jetty', '3 The Breakwater', LONG.replace('9.', '9'), '10 The Sluice', 'A Shoal', 'The Anchorage Party here']);
    expect(world.tables.group_places.length).toBe(visits);
    expect(onChanged).not.toHaveBeenCalled();
    // The party's row is the way back to its own card: nothing is read ahead.
    await user.click(within(sheet).getByRole('button', { name: 'The Anchorage Party here' }));
    expect(screen.queryByRole('dialog', { name: 'The Drowned Cove: Locations' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to the Scene' })).toBeNull();
  });

  // Purpose (SB5): the Region in the trail opens its Areas; a tap on an Area opens its Locations under it, in the same
  // sheet, one Area at a time; a tap on a Location there reads it ahead. The Area the party is in says "Party here" too.
  it('the Region in the trail opens its Areas; an Area opens its Locations in the sheet, one at a time; a Location there reads ahead', async () => {
    const CLIFFS = { id: 'gull-cliffs', key: 'B', name: 'Gull Cliffs', type: 'area', parentId: 'saltwick' };
    const LEDGE = { id: 'the-ledge', key: '1', name: 'The Ledge', type: 'location', parentId: 'gull-cliffs' };
    for (const data of [CLIFFS, LEDGE]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    const sheet = await openSheet(user, 'Saltwick Island', 'Areas');
    expect(rowsOf(sheet)).toEqual(['B Gull Cliffs', 'The Drowned Cove Party here']);
    await user.click(within(sheet).getByRole('button', { name: /^The Drowned Cove/ }));
    expect(rowsOf(sheet)).toEqual(['B Gull Cliffs', 'The Drowned Cove Party here', '1 The Jetty', '3 The Breakwater', LONG.replace('9.', '9'), 'The Anchorage Party here']);
    await user.click(within(sheet).getByRole('button', { name: 'B Gull Cliffs' }));
    expect(rowsOf(sheet)).toEqual(['B Gull Cliffs', '1 The Ledge', 'The Drowned Cove Party here']);
    expect(within(sheet).getByRole('button', { name: 'B Gull Cliffs' }).getAttribute('aria-expanded')).toBe('true');
    await user.click(within(sheet).getByRole('button', { name: '1 The Ledge' }));
    expect(await screen.findByRole('region', { name: 'Reading ahead: 1. The Ledge' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Saltwick Island: Areas' })).toBeNull();
  });

  // Purpose (SB5): a place that holds places and where the party can stand itself (a floor with rooms) is the first row
  // of its own places, so it can be read ahead too.
  it('a floor with rooms is the first of its own places', async () => {
    const FLOOR = { id: 'cellar', key: '2', name: 'The Cellar', type: 'floor', parentId: 'drowned-cove' };
    const ROOM = { id: 'cistern', key: '7', name: 'The Cistern', type: 'room', parentId: 'cellar' };
    for (const data of [FLOOR, ROOM]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ROOM);
    page(trip, row);
    const sheet = await openSheet(user, 'The Cellar', 'Locations');
    expect(rowsOf(sheet)).toEqual(['2 The Cellar', '7 The Cistern Party here']);
    await user.click(within(sheet).getByRole('button', { name: '2 The Cellar' }));
    expect(await screen.findByRole('region', { name: 'Reading ahead: 2. The Cellar' })).toBeTruthy();
  });

  // Purpose (SB5; #1671): a Location opened from the sheet is read ahead: the card is its own (its name, its book's
  // words, not the party's place's, every eye closed), under "Back to the Scene" and "Relocate party", where the party is
  // said to a screen reader; the tiles and the Tables stay the party's, Move on with them (#1669), but Knowledge and
  // Rules read the place the card shows. Nothing is written: no place is made for it, no visit, no show.
  it('a Location from the sheet is read ahead: its own card under the two buttons, the rest the party’s', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const count = () => ({ places: world.tables.places.length, visits: world.tables.group_places.length, shows: (world.tables.place_row_shows ?? []).length });
    const before = count();
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    expect(await screen.findByRole('heading', { name: '3. The Breakwater', level: 2 })).toBeTruthy();
    const card = screen.getByRole('region', { name: 'Reading ahead: 3. The Breakwater' });
    expect(within(card).getByRole('status').textContent).toBe('Reading ahead. The party is at The Anchorage.');
    expect(within(card).getByRole('button', { name: 'Back to the Scene' })).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Relocate party' })).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'Move on' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Move on' })).toBeTruthy();
    expect(await within(card).findByText(BREAKWATER_BOOK)).toBeTruthy();
    // One shut eye, and no other switch: the check's is in Rules.
    expect(within(card).getAllByRole('switch').map((eye) => [eye.getAttribute('aria-label'), eye.getAttribute('aria-checked')])).toEqual([['Show players: The gap silts a little more…', 'false']]);
    // The trail is the read place's: the places up from it, each a link.
    const trail = within(card).getByRole('navigation', { name: 'Where it sits' });
    expect(within(trail).getAllByRole('button').map((b) => b.textContent)).toEqual(['Saltwick Island', 'The Drowned Cove']);
    // What stands under the card stays the party's: the Anchorage's table, which the Breakwater doesn't name.
    expect(await within(await screen.findByRole('region', { name: 'Tables' })).findByText('What the tide left')).toBeTruthy();
    // Region is the read place's: its own knowledge first, then its Area's; the island, with none, is left out (97-G68).
    const sheet = await openRegion();
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(['The Breakwater', 'The new ring', 'The Drowned Cove', 'What the cove knows']);
    expect(count()).toEqual(before);
  });

  // Purpose (#2388): reading ahead, the eye of a line opens at a tap and shuts at the next; the line waits for the party
  // and nothing is shown. The eyes are asked for once, for the place read ahead alone.
  it('reading ahead, a line’s eye opens and shuts, the line waits, and the eyes are read once', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const rpc = vi.spyOn(world.db, 'rpc');
    const reads = () => rpc.mock.calls.filter(([name]) => (name as string) === 'place_rows_ready').length;
    page(trip, row);
    await screen.findByRole('heading', { name: 'The Anchorage', level: 2 });
    expect(reads()).toBe(0);
    await readAheadAt(user, /^3 The Breakwater/);
    const card = await screen.findByRole('region', { name: 'Reading ahead: 3. The Breakwater' });
    const eye = () => within(card).findByRole('switch', { name: /^Show players: The gap silts/ });
    const waiting = () => world.tables.place_rows_ahead.map((r) => [r.pack_entry_id, r.group_number, r.row_id, r.waiting]);
    expect((await eye()).getAttribute('aria-checked')).toBe('false');
    await user.click(await eye());
    await waitFor(() => expect(waiting()).toEqual([['breakwater', 1, 'silt', true]]));
    expect((await eye()).getAttribute('aria-checked')).toBe('true');
    expect([world.tables.place_row_shows, screen.queryByRole('dialog')]).toEqual([[], null]);
    await user.click(await eye());
    await waitFor(() => expect(waiting()).toEqual([['breakwater', 1, 'silt', false]]));
    expect((await eye()).getAttribute('aria-checked')).toBe('false');
    expect(reads()).toBe(1);
  });

  // Purpose (review of #2751, finding 3): the first open eye ahead inside a town that cannot make the place says so, goes
  // back to shut, and leaves nothing waiting; the next tap tries again.
  it('reading ahead inside a town, an eye whose place cannot be made says why and stays shut', async () => {
    const town = { id: 'reed-town', name: 'Reed Town', type: 'location', parentId: 'saltwick', settlement: { size: 'Village' } };
    const inn = { id: 'eel-inn', key: '4', name: 'The Eel Inn', type: 'location', parentId: 'reed-town', gm: { text: { blocks: [{ p: 'A low room with a wet floor.', id: 'floor' }] } } };
    for (const data of [town, inn]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const user = userEvent.setup();
    const { trip, row } = await partyAt({ ...ANCHORAGE, id: 'anchorage' });
    page(trip, row);
    const areas = await openSheet(user, 'Saltwick Island', 'Areas');
    await user.click(within(areas).getByRole('button', { name: /Reed Town/ }));
    await user.click(await screen.findByRole('button', { name: /The Eel Inn/ }));
    const card = await screen.findByRole('region', { name: 'Reading ahead: 4. The Eel Inn' });
    const eye = () => within(card).findByRole('switch', { name: /A low room/ });
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    const made = vi.spyOn(world.db as unknown as { rpc: typeof rpc }, 'rpc').mockImplementation((name, args) => (name === 'make_place_from_pack' ? Promise.resolve({ data: null, error: { message: 'That place could not be made.', code: 'P0001' } }) : rpc(name, args)));
    await user.click(await eye());
    expect(await screen.findByText(/That place could not be made\./)).toBeTruthy();
    await waitFor(async () => expect((await eye()).getAttribute('aria-checked')).toBe('false'));
    expect(world.tables.place_rows_ahead).toEqual([]);
    made.mockRestore();
    await user.click(await eye());
    await waitFor(() => expect(world.tables.place_rows_ahead.map((r) => [r.row_id, r.waiting])).toEqual([['floor', true]]));
  });

  // Purpose (#2751, point 4): the first eye opened ahead at a place inside a town makes that place in the campaign, once,
  // so that the arrival in the town can open the line; the eye stands open on that page after it, and the line no longer
  // waits. At a place that is in no town nothing is made (the test above reads the places' count).
  it('reading ahead inside a town, the first open eye makes the place, and the arrival in the town opens the line', async () => {
    const town = { id: 'reed-town', name: 'Reed Town', type: 'location', parentId: 'saltwick', settlement: { size: 'Village' } };
    const inn = { id: 'eel-inn', key: '4', name: 'The Eel Inn', type: 'location', parentId: 'reed-town', gm: { text: { blocks: [{ p: 'A low room with a wet floor.', id: 'floor' }, { p: 'The stove smokes.', id: 'stove' }] } } };
    for (const data of [town, inn]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const user = userEvent.setup();
    const { trip, row } = await partyAt({ ...ANCHORAGE, id: 'anchorage' });
    page(trip, row);
    const areas = await openSheet(user, 'Saltwick Island', 'Areas');
    await user.click(within(areas).getByRole('button', { name: /Reed Town/ }));
    await user.click(await screen.findByRole('button', { name: /The Eel Inn/ }));
    const card = await screen.findByRole('region', { name: 'Reading ahead: 4. The Eel Inn' });
    const eye = (words: RegExp) => within(card).findByRole('switch', { name: words });
    const inns = () => world.tables.places.filter((p) => p.pack_entry_id === 'eel-inn');
    expect(inns()).toEqual([]);
    await user.click(await eye(/^Show players: A low room/));
    await user.click(await eye(/^Show players: The stove/));
    await waitFor(() => expect(world.tables.place_rows_ahead.map((r) => [r.row_id, r.waiting])).toEqual([['floor', true], ['stove', true]]));
    expect([inns().length, world.tables.place_row_shows]).toEqual([1, []]);
    await partyAt(town, trip);
    expect(world.tables.place_rows_ahead.some((r) => r.waiting)).toBe(false);
    expect(world.tables.place_row_shows.map((s) => [s.place_id, s.group_number, s.row_id, s.shown])).toEqual([[inns()[0]!.id, 0, 'floor', true], [inns()[0]!.id, 0, 'stove', true]]);
  });

  // Purpose (#1671, #2388): reading ahead, a tap on a danger box or on a treasure's opens a pop-up that says to do it once
  // the party arrives (never a disabled button). Nothing is written.
  it('reading ahead, a tap on a danger box or a treasure’s explains in a pop-up and writes nothing', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const count = () => ({ places: world.tables.places.length, shows: (world.tables.place_row_shows ?? []).length, lines: world.tables.events.length });
    const before = count();
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    const card = await screen.findByRole('region', { name: 'Reading ahead: 3. The Breakwater' });
    await within(card).findByRole('switch', { name: /^Show players: The gap silts/ });
    for (const tap of [within(card).getByRole('button', { name: 'Open the encounter: Danger' }), within(card).getByRole('button', { name: 'Open the treasure: Tin box' })]) {
      await user.click(tap);
      const why = await screen.findByRole('dialog', { name: "The party isn't here" });
      expect(within(why).getByText('Do this once the party arrives.')).toBeTruthy();
      await user.click(within(why).getByRole('button', { name: /Close/ }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: "The party isn't here" })).toBeNull());
    }
    expect(within(card).getByRole('switch', { name: /^Show players: The gap silts/ }).getAttribute('aria-checked')).toBe('false');
    expect(count()).toEqual(before);
  });

  // Purpose (#1675): a table in the words read ahead opens to be read, and a row's tap says that the party isn't there and
  // writes nothing; the party's own table, under Tables, still takes a tap.
  it('reading ahead, a table’s rows can be read, and only the party’s own table is applied', async () => {
    const there = world.tables.library_entries.find((e) => e.pack_entry_id === BREAKWATER.id)!;
    there.data = { ...BREAKWATER, gm: { ...BREAKWATER.gm, text: { blocks: [{ id: 'tide', tableRef: TIDE.id }] } } };
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: 'Open the table: What the tide left' }));
    const sheet = await screen.findByRole('dialog', { name: 'What the tide left' });
    await user.click(within(sheet).getAllByRole('radio')[0]!);
    const why = await screen.findByRole('dialog', { name: "The party isn't here" });
    await user.click(within(why).getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: "The party isn't here" })).toBeNull());
    expect(world.tables.table_reads).toEqual([]);
    await user.click(within(await screen.findByRole('dialog', { name: 'What the tide left' })).getByRole('button', { name: 'Close' }));
    await user.click(await within(await screen.findByRole('region', { name: 'Tables' })).findByRole('button', { name: /What the tide left/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'What the tide left' })).getAllByRole('radio')[0]!);
    await waitFor(() => expect(world.tables.table_reads).toHaveLength(1));
  });

  // Purpose (97-G68; spec scene-build, Region): at a Location with nothing of its own, Region has its Area's knowledge and
  // never an empty heading; and its Rules tab says so where no level has a rule, though the Area has a check.
  it('at a Location with nothing of its own, Region has its Area’s, and says when no level has a rule', async () => {
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    let sheet = await openRegion();
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(['What the cove knows']);
    sheet = await openRegion('Rules');
    expect(within(sheet).queryAllByRole('heading')).toHaveLength(0);
    expect(within(sheet).getByText('The book has no rules of its own for this region.')).toBeTruthy();
  });

  // Purpose (rgs-2; ppf-2, B2's pop-up): reading ahead another Location of the party's Area, the eye on the Area's section
  // shares it, for the party is in that Area; the eye on the Location's own section, and on its rule, explains and
  // writes nothing.
  it("reading ahead, Region's eyes work on the party's own Area and explain on the place read", async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    await screen.findByRole('region', { name: 'Reading ahead: 3. The Breakwater' });
    const refused = async () => {
      const why = await screen.findByRole('dialog', { name: "The party isn't here" });
      await user.click(within(why).getByRole('button', { name: /Close/ }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: "The party isn't here" })).toBeNull());
    };
    const sheet = within(await openRegion());
    await user.click(await sheet.findByRole('switch', { name: 'Shown to the players: The new ring' }));
    await refused();
    expect(world.tables.knowledge_shares).toEqual([]);
    await user.click(sheet.getByRole('switch', { name: 'Shown to the players: What the cove knows' }));
    await waitFor(() => expect(sheet.getByRole('switch', { name: 'Shown to the players: What the cove knows' }).getAttribute('aria-checked')).toBe('true'));
    expect(world.tables.knowledge_shares.map((k) => [k.group_number, k.entry_id, k.section_at, k.shared])).toEqual([[1, 'drowned-cove', 0, true]]);
    await user.click(sheet.getByRole('button', { name: 'Rules' }));
    await user.click(await sheet.findByRole('switch', { name: 'Shown to the players: Cold water' }));
    await refused();
    expect(world.tables.place_rule_switches).toEqual([]);
  });

  // Purpose (#465; hard rule 5): at a Location whose Area an Update renamed, Region still has the Area's knowledge, a
  // section shared before the rename reads as shared, and the GM's tap takes that same share back; the Location may still
  // name its Area by the old id.
  it("reads a renamed Area's knowledge in Region and takes back its section shared before the rename", async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const shared = await world.db.rpc('set_knowledge_share' as never, { campaign, group_no: 1, pack: 'pack-reed', entry_id: COVE.id, section_at: 0, share: true } as never);
    expect((shared as { error: unknown }).error).toBeNull();
    const entry = world.tables.library_entries.find((e) => e.pack_entry_id === COVE.id)!;
    Object.assign(entry, { pack_entry_id: 'the-cove-now', data: { ...COVE, id: 'the-cove-now', replaces: [COVE.id] } });
    forgetPackPlaces();
    page(trip, row);
    const sheet = await openRegion();
    expect(within(sheet).getByText('The bar dries at low water.')).toBeTruthy();
    const eye = await within(sheet).findByRole('switch', { name: 'Shown to the players: What the cove knows' });
    expect(eye.getAttribute('aria-checked')).toBe('true');
    await user.click(eye);
    await waitFor(() => expect(world.tables.knowledge_shares.map((k) => [k.entry_id, k.shared])).toEqual([[COVE.id, false]]));
  });

  // Purpose (B2; 97-G68): while reading ahead, Region's Rules tab has the read place's rules, whole.
  it('reading ahead, Region’s Rules tab reads the read place’s', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    await screen.findByRole('region', { name: 'Reading ahead: 3. The Breakwater' });
    const sheet = await openRegion('Rules');
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Cold water']);
    expect(within(sheet).getByText('A character in the water is cold at once.')).toBeTruthy();
  });

  // Purpose (SB8, 97-G24; #1680): Encounters and Resting stand on the Rules tab alone, on until the GM turns one off; a tap
  // is kept for the party's Area, not the Location, with no toast, and leaves the other switch as it is; a second tap
  // turns it on again, and the log's Undo takes the last tap back.
  it('Region’s switches: a tap turns encounters off for the party’s Area, and Undo in the log takes it back', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    let sheet = await openRegion();
    await within(sheet).findByRole('switch', { name: 'Shown to the players: What the cove knows' });
    expect(within(sheet).queryByRole('switch', { name: 'Encounters' })).toBeNull();
    sheet = await openRegion('Rules');
    const encounters = await within(sheet).findByRole('switch', { name: 'Encounters' });
    const state = () => ['Encounters', 'Resting'].map((name) => within(sheet).getByRole('switch', { name }).getAttribute('aria-checked'));
    const kept = () => world.tables.place_rule_switches.map((s) => [s.entry_id, s.which, s.value]);
    expect(state()).toEqual(['true', 'true']);
    expect(within(sheet).getAllByRole('group', { name: 'The Drowned Cove' })).toHaveLength(2);
    await user.click(encounters);
    await waitFor(() => expect(state()).toEqual(['false', 'true']));
    expect(kept()).toEqual([['drowned-cove', 'encounters', false]]);
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(encounters);
    await waitFor(() => expect(state()).toEqual(['true', 'true']));
    expect(kept()).toEqual([['drowned-cove', 'encounters', true]]);
    await user.click(within(sheet).getByRole('switch', { name: 'Resting' }));
    await waitFor(() => expect(state()).toEqual(['true', 'false']));
    expect(await logUndoOf('place_rule_switches', world.tables.place_rule_switches[0]!.id)).toMatchObject({ ok: true });
    expect(kept()[0]).toEqual(['drowned-cove', 'encounters', false]);
  });

  // Purpose (SB8; rgs-2's rule for reading ahead): reading a place of another Area ahead, a tap explains and keeps
  // nothing; at a place of the party's own Area it works; between expeditions it works too (a safe village stays calm).
  it('Region’s switches explain at an Area the party isn’t in, and work in its own and between expeditions', async () => {
    const CLIFFS = { id: 'gull-cliffs', key: 'B', name: 'Gull Cliffs', type: 'area', parentId: 'saltwick', facts: [{ lead: 'Wind', text: 'Always from the sea.' }] };
    const LEDGE = { id: 'the-ledge', key: '1', name: 'The Ledge', type: 'location', parentId: 'gull-cliffs' };
    for (const data of [CLIFFS, LEDGE]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    const areas = await openSheet(user, 'Saltwick Island', 'Areas');
    await user.click(within(areas).getByRole('button', { name: 'B Gull Cliffs' }));
    await user.click(within(areas).getByRole('button', { name: '1 The Ledge' }));
    await screen.findByRole('region', { name: 'Reading ahead: 1. The Ledge' });
    let sheet = within(await openRegion('Rules'));
    await user.click(await sheet.findByRole('switch', { name: 'Encounters' }));
    const why = await screen.findByRole('dialog', { name: "The party isn't here" });
    expect(world.tables.place_rule_switches).toEqual([]);
    await user.click(within(why).getByRole('button', { name: /Close/ }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await user.click(await screen.findByRole('button', { name: 'Back to the Scene' }));
    await readAheadAt(user, /^3 The Breakwater/);
    await screen.findByRole('region', { name: 'Reading ahead: 3. The Breakwater' });
    sheet = within(await openRegion('Rules'));
    await user.click(await sheet.findByRole('switch', { name: 'Resting' }));
    await waitFor(() => expect(world.tables.place_rule_switches.map((s) => [s.entry_id, s.which, s.value])).toEqual([['drowned-cove', 'resting', false]]));
    cleanup();
    render(<LivePage trip={trip} first={row} between />);
    sheet = within(await openRegion('Rules'));
    await user.click(await sheet.findByRole('switch', { name: 'Resting', checked: false }));
    await waitFor(() => expect(world.tables.place_rule_switches.map((s) => s.value)).toEqual([true]));
  });

  // Purpose (the local review of #1044, finding 1): while reading ahead the Calls sheet still reads, but sending a
  // call opens the pop-up and sends nothing.
  it('reading ahead, sending a call from the Calls sheet explains in the pop-up and sends nothing', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: /^Calls to adventure/ }));
    await user.click(await screen.findByRole('button', { name: /^The bell rope/ }));
    const hook = await screen.findByRole('dialog', { name: 'The bell rope' });
    expect(within(hook).getByText('Someone rings the bell at low water.')).toBeTruthy();
    await user.click(within(hook).getByRole('button', { name: 'Party' }));
    expect(await screen.findByRole('dialog', { name: "The party isn't here" })).toBeTruthy();
    expect(world.tables.hook_sends).toHaveLength(0);
  });

  // Purpose (the local review of #1044, finding 1): while reading ahead giving a rumour opens the pop-up and gives
  // nothing.
  it('reading ahead, giving a rumour explains in the pop-up and gives nothing', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: /^Calls to adventure/ }));
    await user.click(await screen.findByRole('button', { name: /^What they say on the bar/ }));
    const table = await screen.findByRole('dialog', { name: 'Rumours' });
    await user.click(within(table).getByRole('button', { name: /The bell rings by itself/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Who hears it?' })).getByRole('button', { name: 'Party' }));
    expect(await screen.findByRole('dialog', { name: "The party isn't here" })).toBeTruthy();
    expect(world.tables.hook_sends).toHaveLength(0);
  });

  // Purpose (SB5): "Back to the Scene" brings the party's own card back, with Move on.
  it('Back to the Scene returns to the party’s own card', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: 'Back to the Scene' }));
    expect(await screen.findByRole('heading', { name: 'The Anchorage', level: 2 })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Where the party is' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Move on' })).toBeTruthy();
  });

  // Purpose: a Location with no book text says so when it is read ahead.
  it('a Location with no book text says so, read ahead', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    page(trip, row);
    await readAheadAt(user, /^1 The Jetty/);
    expect(await screen.findByRole('heading', { name: '1. The Jetty', level: 2 })).toBeTruthy();
    expect(await screen.findByText(NO_BOOK_TEXT)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Reading ahead. The party is at The Anchorage.');
  });

  /** The cove's page as the Scene holds it: a move, or the log's Undo, reads the party's place again. */
  function LivePage({ trip, first, between = false, groupLabel = null, units = TEST_UNITS, panel = false }: { trip: string; first: GroupPlace; between?: boolean; groupLabel?: string | null; units?: typeof TEST_UNITS | null; panel?: boolean }) {
    const [row, setRow] = useState(first);
    const again = () => void loadGroupPlaces(world.db, campaign, trip).then((rows) => setRow(rows!.get(1)!));
    return (
      <ToastHost>
        <SceneWaitingProvider>
          <button type="button" onClick={again}>
            Read again
          </button>
          {panel && <WaitingPanel />}
          <GmPlacePage
            db={world.db}
            user={gm()}
            campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }}
            expeditionId={between ? null : trip}
            group={1}
            groupLabel={groupLabel}
            row={row}
            recent={[]}
            units={units}
            callerNow={noCaller}
            onChanged={again}
          />
        </SceneWaitingProvider>
      </ToastHost>
    );
  }

  // Purpose (SB5; #2387, mbm-3): Relocate asks the turns; at 0 (no way there gives a time) its button moves the party to the
  // place read ahead at once, in one move however fast each is tapped twice; no time passes; no toast (92-7). The log's Undo
  // puts the party back, and the place is not read ahead again.
  it('Relocate party with 0 turns moves the party there at once with no time passing; the log’s Undo takes it back', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const clock = () => [world.tables.campaign_clocks, world.tables.expeditions].map((t) => JSON.stringify(t));
    const before = clock();
    const visits = world.tables.group_places.length;
    vi.mocked(countTreasureOnArrival).mockClear();
    render(<LivePage trip={trip} first={row} />);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.dblClick(await screen.findByRole('button', { name: 'Relocate party' }));
    const turns = await screen.findByRole('dialog', { name: 'Turns of travel' });
    expect(within(turns).getByRole('group', { name: 'turns of travel' }).textContent).toBe('0');
    expect(world.tables.group_places).toHaveLength(visits);
    await user.dblClick(within(turns).getByRole('button', { name: 'Relocate party' }));
    const card = await screen.findByRole('region', { name: 'Where the party is' });
    expect(await within(card).findByRole('heading', { name: '3. The Breakwater', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back to the Scene' })).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits + 1);
    expect(clock()).toEqual(before);
    expect(document.querySelector('.toast')).toBeNull();
    const newest = world.tables.group_places.at(-1)!;
    // It counts as an arrival, once.
    expect(vi.mocked(countTreasureOnArrival).mock.calls.map(([, , , input]) => input)).toEqual([{ campaignId: campaign, placeId: newest.place_id, group: 1 }]);
    expect(await logUndoOf('group_places', newest.id)).toMatchObject({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Read again' }));
    expect(await screen.findByRole('heading', { name: 'The Anchorage', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back to the Scene' })).toBeNull();
  });

  // Purpose (#1681, SB10): a way the pack gives no time for moves the party in one tap on its Travel row, with no time.
  it('a way with no time given moves the party there in one tap, and no time passes', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    world.tables.library_entries.push({ id: 'entry-causeway', pack_id: 'pack-reed', kind: 'route', pack_entry_id: 'causeway', name: 'causeway', data: { id: 'causeway', name: 'causeway', from: ANCHORAGE.id, to: BREAKWATER.id } });
    const clock = () => [world.tables.campaign_clocks, world.tables.expeditions].map((t) => JSON.stringify(t));
    const before = clock();
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} />);
    await user.click(await screen.findByRole('button', { name: 'Move on' }));
    await user.dblClick(await screen.findByRole('button', { name: travelRow('3. The Breakwater', 'no time given') }));
    const card = await screen.findByRole('region', { name: 'Where the party is' });
    expect(await within(card).findByRole('heading', { name: '3. The Breakwater', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Move on' })).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits + 1);
    expect(clock()).toEqual(before);
  });

  // Purpose (#2808): a move with no time into another hex stores that hex's terrain in the same request, so the next checks
  // go by it and the log's one Undo gives the old terrain back; a move within one hex leaves the terrain the GM picked.
  it.each([
    ['into another hex', '0102', 'crag'],
    ['within one hex', null, 'bog'],
  ])('a move with no time, %s: the terrain stored for the party', async (_, hex, stored) => {
    const user = userEvent.setup();
    world.tables.library_entries.push({ id: 'entry-causeway', pack_id: 'pack-reed', kind: 'route', pack_entry_id: 'causeway', name: 'causeway', data: { id: 'causeway', name: 'causeway', from: ANCHORAGE.id, to: BREAKWATER.id } });
    const entry = (id: string) => world.tables.library_entries.find((e) => e.pack_entry_id === id)!;
    Object.assign(entry('drowned-cove'), { data: { ...(entry('drowned-cove').data as object), hex: '0101', terrain: 'mere' } });
    if (hex) Object.assign(entry(BREAKWATER.id), { data: { ...BREAKWATER, hex, terrain: 'crag' } });
    const { trip, row } = await partyAt(ANCHORAGE);
    world.tables.travel_groups.push({
      id: 'travel-1', campaign_id: campaign, expedition_id: trip, group_number: 1, day: 0, total: 12, gm_per_day: null, pace: 'foot', spent: 0, forced: 0, terrain_id: 'bog', route_id: null,
      pending_owed: null, pending_place_name: null, pending_place_id: null, pending_terrain_id: null, pending_route_id: null, created_by: gmId, undone: false, version: 1, created_at: '2026-11-14T00:00:00Z',
    });
    const ground = () => world.tables.travel_groups.find((r) => r.id === 'travel-1')!.terrain_id;
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} />);
    await user.click(await screen.findByRole('button', { name: 'Move on' }));
    await user.click(await screen.findByRole('button', { name: travelRow('3. The Breakwater', 'no time given') }));
    await waitFor(() => expect(world.tables.group_places).toHaveLength(visits + 1));
    await waitFor(() => expect(ground()).toBe(stored));
    expect(await logUndoOf('group_places', world.tables.group_places.at(-1)!.id)).toMatchObject({ ok: true });
    expect(ground()).toBe('bog');
  });

  // Purpose (#2288): the caller's ask for a way the pack gives no time for names the way on the GM's card, and Move takes the
  // party along it in one move, no time passing, and answers the ask Yes; it said the way was gone.
  it('Move on the caller’s ask for a way with no time moves the party there and answers the ask', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    world.tables.library_entries.push({ id: 'entry-causeway', pack_id: 'pack-reed', kind: 'route', pack_entry_id: 'causeway', name: 'causeway', data: { id: 'causeway', name: 'causeway', from: ANCHORAGE.id, to: BREAKWATER.id } });
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.requests.push({
      id: 'ask-1', campaign_id: campaign, expedition_id: trip, group_number: 1, requester_id: sam, actor_id: wren, kind: 'moveOn', direction: 'playerAsks', text: 'The Breakwater', cost_text: '',
      prompt: { to: BREAKWATER.id, place: 'The Breakwater', way: 'entry-causeway|', word: '', time: '', by: '' }, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null,
      created_at: '2026-12-27T10:00:00Z', version: 1, undone: false, created_by: sam,
    } as never);
    const clock = () => [world.tables.campaign_clocks, world.tables.expeditions].map((t) => JSON.stringify(t));
    const before = clock();
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} panel />);
    const ask = await screen.findByRole('region', { name: 'Wren, the caller: move on' });
    await user.dblClick(within(ask).getByRole('button', { name: 'Move' }));
    const card = await screen.findByRole('region', { name: 'Where the party is' });
    expect(await within(card).findByRole('heading', { name: '3. The Breakwater', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits + 1);
    expect(clock()).toEqual(before);
    expect(world.tables.requests.find((r) => r.id === 'ask-1')).toMatchObject({ status: 'answered', answer: { kind: 'yesNo', yes: true } });
  });

  // Purpose (#2177): at a pack's place with no ways on that sits in no other place, so with no trail to leave by, Move on's
  // Somewhere else closes the list and opens the picker, and the place picked there is the party's at once, with no time.
  it('no ways on and no trail: Somewhere else opens the picker, and the party moves with no time passing', async () => {
    const user = userEvent.setup();
    const tower = { id: 'tallow-tower', name: 'The Tallow Tower', type: 'location', identity: 'A candle in every window.' };
    world.tables.library_entries.push({ id: 'entry-tallow-tower', pack_id: 'pack-reed', kind: 'location', pack_entry_id: tower.id, name: tower.name, data: tower });
    const { trip, row } = await partyAt(tower);
    const clock = () => [world.tables.campaign_clocks, world.tables.expeditions].map((t) => JSON.stringify(t));
    const before = clock();
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} />);
    expect(await screen.findByRole('heading', { name: 'The Tallow Tower', level: 2 })).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Move on' }));
    expect(screen.queryByRole('navigation', { name: 'Where it sits' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Somewhere else – no time passes' }));
    await screen.findByRole('dialog', { name: 'Where now?' });
    expect(screen.queryByRole('dialog', { name: 'Move on' })).toBeNull();
    await pickInTree(user, 'Saltwick Island', 'The Drowned Cove', 'The Breakwater');
    expect(await screen.findByRole('heading', { name: '3. The Breakwater', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Where now?' })).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits + 1);
    expect(clock()).toEqual(before);
  });

  // Purpose (#1681, hard rule 10): a way with no time to a place this page's own list of the pack lacks moves nobody, and says why.
  it('a way with no time to a place the page’s list of the pack lacks says why, and nobody moves', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} />);
    // The page's own list is read (its card names the Area); then the pack gains a place, which only Travel's fresh read sees.
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: 'Back to the Scene' }));
    const weir = { id: 'reed-weir', key: '12', name: 'The Reed Weir', type: 'location', parentId: 'drowned-cove', identity: 'Wattle and mud.' };
    world.tables.library_entries.push(
      { id: 'entry-reed-weir', pack_id: 'pack-reed', kind: 'location', pack_entry_id: weir.id, name: weir.name, data: weir },
      { id: 'entry-weir-path', pack_id: 'pack-reed', kind: 'route', pack_entry_id: 'weir-path', name: 'weir-path', data: { id: 'weir-path', name: 'weir-path', from: ANCHORAGE.id, to: weir.id } },
    );
    await user.click(await screen.findByRole('button', { name: 'Move on' }));
    await user.dblClick(await screen.findByRole('button', { name: travelRow('12. The Reed Weir', 'no time given') }));
    expect(await screen.findByRole('dialog', { name: "That place isn't in an attached pack any more." })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Move on' })).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits);
  });

  // Purpose (hard rule 10): with the campaign's time units unread, a way's time can't be said; Move on says so.
  it('Move on says why when the time units can’t be read', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    render(<LivePage trip={trip} first={row} units={null} />);
    await user.click(await screen.findByRole('button', { name: 'Move on' }));
    expect(await screen.findByText(/The campaign's rules can't be read just now/)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Move on' })).toBeNull();
  });

  // Purpose (#2387; mbm-2): the page read ahead has one red button, Relocate party; on the Scene it is Move on again.
  it('reading ahead, Relocate party is the one red button, and Move on is not', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    render(<LivePage trip={trip} first={row} />);
    const red = () => [...document.querySelectorAll('.button-primary, .tile-surface--accent, [class*="--accent"]')].map((el) => el.textContent!.trim());
    await screen.findByRole('button', { name: 'Move on' });
    const onScene = red();
    expect(onScene).toHaveLength(1);
    expect(onScene[0]).toContain('Move on');
    await readAheadAt(user, /^3 The Breakwater/);
    await screen.findByRole('button', { name: 'Relocate party' });
    expect(red()).toEqual(['Relocate party']);
  });

  // Purpose (#2387; mbm-3): ✕ on "Turns of travel" moves nobody and leaves the place read ahead.
  it('✕ on Turns of travel moves nobody', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} />);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: 'Relocate party' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Turns of travel' })).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to the Scene' })).toBeTruthy();
    expect(world.tables.group_places).toHaveLength(visits);
  });

  // Purpose (#2387): with the campaign's lengths of time unread, Relocate says so and opens no pop-up of turns.
  it('Relocate says why when the time units can’t be read', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    render(<LivePage trip={trip} first={row} units={null} />);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: 'Relocate party' }));
    expect(await screen.findByText(/The campaign's rules can't be read just now/)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Turns of travel' })).toBeNull();
  });

  // Purpose (hard rule 10; #2387): with no expedition under way Relocate says why, before any pop-up of turns, and moves nobody.
  it('between expeditions Relocate explains and moves nobody', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} between />);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.click(await screen.findByRole('button', { name: 'Relocate party' }));
    expect(await screen.findByRole('dialog', { name: 'No expedition under way' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Turns of travel' })).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits);
  });

  // Purpose (97-G37; #2387): with the party split, the button names the group it moves, and moves it at once: no pop-up.
  it('a split party’s group is named, and goes at once with no pop-up', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const visits = world.tables.group_places.length;
    render(<LivePage trip={trip} first={row} groupLabel="Group 2" />);
    await readAheadAt(user, /^3 The Breakwater/);
    await user.dblClick(await screen.findByRole('button', { name: 'Relocate Group 2' }));
    await waitFor(() => expect(world.tables.group_places).toHaveLength(visits + 1));
    expect(await screen.findByRole('heading', { name: '3. The Breakwater', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.group_places).toHaveLength(visits + 1);
  });

  // Purpose (#2388): at a Location the party was at before, the eye of a line shown on that visit stands open while it is
  // read ahead, for players read the line still; a tap shuts it and hides the line at once.
  it('a Location visited before is read ahead with the eyes of its shown lines open, and a tap hides one', async () => {
    const user = userEvent.setup();
    const first = await partyAt(BREAKWATER);
    const shown = await runCommand(registry, world.db, gm(), showBookRow, { campaignId: campaign, placeId: first.row.placeId!, group: 1, rowId: 'silt' });
    if (!shown.ok) throw new Error(shown.message);
    const { trip, row } = await partyAt(ANCHORAGE, first.trip);
    page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    const eye = await screen.findByRole('switch', { name: /^Show players: The gap silts/ });
    expect(eye.getAttribute('aria-checked')).toBe('true');
    await user.click(eye);
    await waitFor(() => expect(world.tables.place_row_shows.map((s) => [s.row_id, s.shown])).toEqual([['silt', false]]));
    expect(eye.getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: reading ahead ends when the party moves (here, or on another device): the page is the party's again.
  it('the party moving ends reading ahead', async () => {
    const user = userEvent.setup();
    const { trip, row } = await partyAt(ANCHORAGE);
    const view = page(trip, row);
    await readAheadAt(user, /^3 The Breakwater/);
    await screen.findByRole('heading', { name: '3. The Breakwater', level: 2 });
    const moved = await partyAt(JETTY_TOO, trip);
    view.rerender(
      <ToastHost>
        <SceneWaitingProvider>
          <GmPlacePage
            db={world.db}
            user={gm()}
            campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }}
            expeditionId={trip}
            group={1}
            groupLabel={null}
            row={moved.row}
            recent={[]}
            units={TEST_UNITS}
            callerNow={noCaller}
            onChanged={vi.fn()}
          />
        </SceneWaitingProvider>
      </ToastHost>,
    );
    expect(await screen.findByRole('heading', { name: '1. The Jetty', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

// A place with no encounters (G-27, dg-3, dg-17; page 48, approved 2026-11-28 with findings 1, 2, 4 and 6).
describe('the GM’s place page at a place with no encounters (G-27)', () => {
  const QUAY = { id: 'the-quay', name: 'The Quay', key: '1', type: 'area', parentId: 'drowned-harbour', encounterCheck: { none: true, note: 'The harbour watch keeps the quay quiet.' } };

  async function atQuay() {
    world.tables.library_entries.push({ id: 'entry-the-quay', pack_id: 'pack-reed', kind: 'location', pack_entry_id: QUAY.id, name: QUAY.name, data: QUAY });
    const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } };
    const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: QUAY.id, name: QUAY.name, data: QUAY } });
    if (!moved.ok) throw new Error(moved.message);
    return { trip: started.data.id, row: (await loadGroupPlaces(world.db, campaign, started.data.id))!.get(1)! };
  }

  // Purpose (pp93-1; story 15; was dg-3, dg-17 finding 2 on the card): the card no longer says "No encounters here."
  // with its switch, and Region's Rules tab has the GM's two alone (#1680), on: the book's "none" is no switch of the GM's.
  it('no Checks here on the card, and only the Region’s two switches, both on', async () => {
    const { trip, row } = await atQuay();
    page(trip, row);
    await openRegion('Rules');
    await screen.findByRole('switch', { name: 'Resting' });
    expect(screen.getAllByRole('switch').map((s) => [s.textContent, s.getAttribute('aria-checked')])).toEqual([['Encounters', 'true'], ['Resting', 'true']]);
    expect(screen.queryByText('Checks here')).toBeNull();
  });
});
