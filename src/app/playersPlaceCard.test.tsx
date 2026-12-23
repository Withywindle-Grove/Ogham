// @vitest-environment jsdom
// The players' place card (plan dec-9-the-players-scene, P4; p4s-1 to p4s-4, rp-7, rp-8, p2p-24; page 24 PL1b to PL1d,
// set 9's PR1 to PR5b). Drawn from what the players' reads give; the reads' own rule is the database's
// (supabase/tests/p4-players-place-card.test.ts). Invented words only.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { readPlaceCards, readSharedKnowledge, type PlayersPlaceCard } from '../modules/expedition/placeKnowledge.ts';
import type { PlayersRule } from '../modules/expedition/placeRules.ts';
import { areaCardShows, PlayersAreaCard, PlayersLocationCard } from './PlayersPlaceCard.tsx';

afterEach(cleanup);

const card = (rows: Record<string, unknown>[]): PlayersPlaceCard => readPlaceCards([{ group_number: 1, kind: 'here', at: 0, place_id: 'q1', key: '1', name: 'The Jetty' }, ...rows]).get(1)!;
const harbourCard = card([
  { group_number: 1, kind: 'trail', at: 1, name: 'Saltwick Island' },
  { group_number: 1, kind: 'trail', at: 2, name: 'The Drowned Harbour' },
  { group_number: 1, kind: 'area', at: 0, name: 'The Drowned Harbour' },
  { group_number: 1, kind: 'known', at: 1, place_id: 'q2', key: '2', name: 'The Wreck', line: 'A cog on her side on the bar; her ribs green with weed.' },
]);
const knowledge = readSharedKnowledge([{ group_number: 1, share_id: 's1', place_name: 'The Jetty', heading: 'What everyone knows', body: 'The harbour silted in a single winter.\nNobody crosses at slack water.', shared_clock: 0 }]);
const rule = (name: string, placeName = 'The Jetty'): PlayersRule => ({ group: 1, placeName, name, blocks: [{ kind: 'p', lead: '', text: `${name}: the book's words.` }], button: null });

/** A database that answers the known places' read with the Wreck's two shown pieces, seen on two visits. */
const db = {
  rpc: async () => ({
    data: [
      { current: true, place_id: 'q2', place_name: 'The Wreck', kind: 'clue', piece_id: 'w2', body: 'Her ribs stand clear at low water.', lead: 'Ribs' },
      { current: true, place_id: 'q2', place_name: 'The Wreck', kind: 'description', piece_id: 'w1', body: 'A cog on her side on the bar; her ribs green with weed.', lead: '' },
      { current: false, place_id: 'q2', place_name: 'The Wreck', kind: 'description', piece_id: 'w1', body: 'A cog on her side on the bar; her ribs green with weed.', lead: '' },
      { current: true, place_id: 'q9', place_name: 'Elsewhere', kind: 'description', piece_id: 'x1', body: 'Not the Wreck.', lead: '' },
    ],
    error: null,
  }),
} as unknown as Db;

function area(props: Partial<Parameters<typeof PlayersAreaCard>[0]> = {}) {
  render(<PlayersAreaCard db={db} campaignId="c1" card={harbourCard} {...props} />);
}

describe("the Area's card (the right column)", () => {
  // Purpose: the card is headed with the Area's name once the group was shown it and lists the other known Locations
  // with their numbers (PL1b); "What everyone knows" and "Rules" left it for the place's own card (sf-10, PS1).
  it("shows the Area's name and the known Locations, and no longer the shared sections or Rules", () => {
    area();
    const section = screen.getByRole('region', { name: 'The Drowned Harbour' });
    expect(within(section).getByRole('heading', { name: 'The Drowned Harbour' })).toBeTruthy();
    expect(within(section).getByRole('button', { name: /2\. The Wreck/ })).toBeTruthy();
    expect(within(section).queryByRole('button', { name: /What everyone knows|Rules/ })).toBeNull();
  });

  // Purpose: an Area the group was never shown gives no heading and no stand-in words ("This place" is never drawn).
  it('has no heading when the Area was never shown', () => {
    area({ card: card([{ group_number: 1, kind: 'known', at: 1, place_id: 'q2', key: '2', name: 'The Wreck' }]) });
    expect(screen.queryByRole('heading')).toBeNull();
    expect(document.body.textContent).not.toContain('This place');
  });

  // Purpose (ppf-4, PL1b): a known Location's row carries its first shown piece as its second line, cut to one line by
  // the card's own style; a row the read gives no piece for has no second line.
  it("gives a known Location's row its first shown piece as a second line", () => {
    const { container } = render(
      <PlayersAreaCard
        db={db}
        campaignId="c1"
        card={card([
          { group_number: 1, kind: 'known', at: 1, place_id: 'q2', key: '2', name: 'The Wreck', line: 'A cog on her side on the bar.' },
          { group_number: 1, kind: 'known', at: 2, place_id: 'q3', key: '3', name: 'The Breakwater', line: '' },
        ])}
      />,
    );
    const rows = [...container.querySelectorAll('.players-area .list-row')];
    expect(rows.map((r) => [r.querySelector('.list-row__title')?.textContent, r.querySelector('.list-row__sub')?.textContent ?? null])).toEqual([
      ['2. The Wreck', 'A cog on her side on the bar.'],
      ['3. The Breakwater', null],
    ]);
  });

  // Purpose: no other known Location and no Area shown: no card at all, whatever is shared or ruled (those stand on the
  // place's own card now, sf-10).
  it('draws nothing with nothing to show', () => {
    const bare = card([]);
    expect(areaCardShows(bare)).toBe(false);
    const { container } = render(<PlayersAreaCard db={db} campaignId="c1" card={bare} />);
    expect(container.textContent).toBe('');
  });

  // Purpose (fx3-5, F-006; 77-B1): the Area shown but no other Location known yet: no card under the map, not even
  // its heading, which only repeats the map's title.
  it('draws nothing while the card has no row, even with the Area shown', () => {
    const headed = card([
      { group_number: 1, kind: 'trail', at: 1, name: 'Saltwick Island' },
      { group_number: 1, kind: 'area', at: 0, name: 'Saltwick Island' },
    ]);
    expect(areaCardShows(headed)).toBe(false);
    const { container } = render(<PlayersAreaCard db={db} campaignId="c1" card={headed} />);
    expect(container.textContent).toBe('');
    expect(screen.queryByRole('region')).toBeNull();
  });

  // Purpose (fx3-5; 77-B1): from its first row the card shows as today, headed by the Area's name, the row under it.
  it('shows the card, heading and row, from its first row', () => {
    const one = card([
      { group_number: 1, kind: 'area', at: 0, name: 'Saltwick Island' },
      { group_number: 1, kind: 'known', at: 1, place_id: 'q2', key: '2', name: 'The Wreck', line: '' },
    ]);
    expect(areaCardShows(one)).toBe(true);
    render(<PlayersAreaCard db={db} campaignId="c1" card={one} />);
    const section = screen.getByRole('region', { name: 'Saltwick Island' });
    expect(within(section).getByRole('heading', { name: 'Saltwick Island' })).toBeTruthy();
    expect(within(section).getAllByRole('button').map((b) => b.textContent)).toEqual(['2. The Wreck']);
  });

  // Purpose (p4s-4): a tap on a known Location opens the standard sheet titled with its numbered name, holding only its
  // shown pieces, each once, the description first with the shown piece's word marked, and nothing of another place.
  it("opens a known Location's shown pieces in the book's format", async () => {
    const user = userEvent.setup();
    area();
    await user.click(screen.getByRole('button', { name: /2\. The Wreck/ }));
    const sheet = await screen.findByRole('dialog', { name: '2. The Wreck' });
    await within(sheet).findByText(/A cog on her side/);
    const paragraphs = [...sheet.querySelectorAll('.players-place__piece')].map((p) => p.textContent);
    expect(paragraphs).toEqual(['A cog on her side on the bar; her ribs green with weed.', 'Ribs. Her ribs stand clear at low water.']);
    expect([...sheet.querySelectorAll('.players-place__named')].map((n) => n.textContent)).toEqual(['ribs']);
    expect(sheet.textContent).not.toContain('Not the Wreck');
  });
});

const jettyPieces = [{ id: 'p1', kind: 'description', text: 'Past the mooring ring, a skiff rocks under the ladder.', lead: '' }];

/** The Location's card at the Jetty with what is shared and ruled there (sf-10, sc-2: the pair under the place's words). */
function location(props: Partial<Parameters<typeof PlayersLocationCard>[0]> = {}) {
  return render(<PlayersLocationCard card={harbourCard} pieces={jettyPieces} rules={[rule('The tide')]} knowledge={knowledge} turns={null} {...props} />);
}

/** The pair's buttons, by their words, in the order they stand. */
const pairWords = () => [...document.querySelectorAll('.players-place__pair button')].map((b) => b.textContent);

describe('Knowledge and Area Rules under the place\'s words (sf-10, sb4-5, sl-10, sl-11, sc-2; page 44, PS1, PS3 A; page 81, 81-1, 81-6)', () => {
  // Purpose (sc-2; 81-1, 81-P1): with something shared and a rule, the two stand side by side after the place's name
  // and its words.
  it('stands under the place’s words with both, Knowledge first', () => {
    location();
    expect(pairWords()).toEqual(['Knowledge', 'Area Rules']);
    const cardEl = screen.getByRole('region', { name: 'Where you are: 1. The Jetty' });
    const pair = cardEl.querySelector('.players-place__pair')!;
    const pieces = cardEl.querySelector('.players-place__pieces')!;
    expect(cardEl.querySelector('.players-place__head')!.compareDocumentPosition(pieces) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pieces.compareDocumentPosition(pair) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose (54-1, kept by sc-2): a town's card keeps Knowledge and Area Rules above its words, as its frame draws.
  it('stands above the words on a town’s card', () => {
    location({ pairFirst: true });
    const cardEl = screen.getByRole('region', { name: 'Where you are: 1. The Jetty' });
    const pair = cardEl.querySelector('.players-place__pair')!;
    expect(cardEl.querySelector('.players-place__head')!.compareDocumentPosition(pair) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pair.compareDocumentPosition(cardEl.querySelector('.players-place__pieces')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose (sl-11): Knowledge always stands, shared or not; Area Rules only with a rule here, Knowledge then alone in
  // the row's first half (sb4-5).
  it('always shows Knowledge, and Area Rules only with a rule', () => {
    const { rerender } = location({ rules: [] });
    expect(pairWords()).toEqual(['Knowledge']);
    expect(document.querySelector('.players-place__pair--one')).toBeTruthy();
    rerender(<PlayersLocationCard card={harbourCard} pieces={jettyPieces} rules={[rule('The tide')]} knowledge={[]} turns={null} />);
    expect(pairWords()).toEqual(['Knowledge', 'Area Rules']);
    rerender(<PlayersLocationCard card={harbourCard} pieces={jettyPieces} rules={[]} knowledge={[]} turns={null} />);
    expect(pairWords()).toEqual(['Knowledge']);
  });

  // Purpose (sl-11; 81-6 A): Knowledge with nothing shared opens the sheet titled with the place, "Knowledge" over it,
  // and says nothing is shared yet and who shares it.
  it('says so when nothing is shared', async () => {
    const user = userEvent.setup();
    location({ knowledge: [] });
    await user.click(screen.getByRole('button', { name: 'Knowledge' }));
    const sheet = screen.getByRole('dialog', { name: /The Drowned Harbour/ });
    expect(sheet.textContent).toContain('Knowledge');
    expect(sheet.textContent).toContain('Nothing shared with you here yet. The GM shares what you learn.');
  });

  // Purpose (sl-11): the old words "What everyone knows" are nowhere a player reads them on the card.
  it('never says "What everyone knows"', () => {
    location({ knowledge: readSharedKnowledge([{ group_number: 1, share_id: 's1', place_name: 'The Jetty', heading: '', body: 'Nobody crosses at slack water.', shared_clock: 0 }]) });
    expect(document.body.textContent).not.toContain('What everyone knows');
  });

  // Purpose: one shared section opens its full words at once, in the standard sheet titled with its heading.
  it('opens a lone shared section at once', async () => {
    const user = userEvent.setup();
    location();
    await user.click(screen.getByRole('button', { name: 'Knowledge' }));
    const sheet = screen.getByRole('dialog', { name: /What everyone knows/ });
    expect(sheet.textContent).toContain('Nobody crosses at slack water.');
  });

  // Purpose (sl-11): a shared section with no heading of its own is headed "Knowledge".
  it('heads a section with no heading "Knowledge"', async () => {
    const user = userEvent.setup();
    location({ knowledge: readSharedKnowledge([{ group_number: 1, share_id: 's1', place_name: 'The Jetty', heading: '', body: 'Nobody crosses at slack water.', shared_clock: 0 }]) });
    await user.click(screen.getByRole('button', { name: 'Knowledge' }));
    const sheet = screen.getByRole('dialog', { name: /Knowledge/ });
    expect(sheet.querySelector('h2, h3')?.textContent ?? sheet.textContent).toContain('Knowledge');
    expect(sheet.textContent).toContain('Nobody crosses at slack water.');
  });

  // Purpose: several shared sections open their list, a row each with "Shared." (no turn known), as the Rules list;
  // a row opens that section's words over it.
  it('lists several shared sections, and opens one', async () => {
    const user = userEvent.setup();
    const two = readSharedKnowledge([
      { group_number: 1, share_id: 's1', place_name: 'The Jetty', heading: 'What everyone knows', body: 'Nobody crosses at slack water.', shared_clock: 0 },
      { group_number: 1, share_id: 's2', place_name: 'The Drowned Harbour', heading: 'The silting', body: 'The harbour silted in a single winter.', shared_clock: 0 },
    ]);
    location({ knowledge: two });
    await user.click(screen.getByRole('button', { name: 'Knowledge' }));
    const list = screen.getByRole('dialog', { name: /The Drowned Harbour/ });
    expect(within(list).getByRole('button', { name: 'What everyone knows: Shared.' })).toBeTruthy();
    await user.click(within(list).getByRole('button', { name: 'The silting: Shared.' }));
    expect(screen.getByRole('dialog', { name: /The silting/ }).textContent).toContain('The harbour silted in a single winter.');
  });

  // Purpose (#1924): a shared section of a place the group does not know comes with no place name: it opens under its
  // heading alone, with its words whole, and nothing stands in the name's place.
  it('opens a section with no place named under its heading alone', async () => {
    const user = userEvent.setup();
    location({ knowledge: readSharedKnowledge([{ group_number: 1, share_id: 's1', place_name: '', heading: 'The silting', body: 'The harbour silted in a single winter.', shared_clock: 0 }]) });
    await user.click(screen.getByRole('button', { name: 'Knowledge' }));
    const opened = screen.getByRole('dialog', { name: 'The silting' });
    expect(opened.textContent).toContain('The harbour silted in a single winter.');
    expect(opened.textContent).not.toMatch(/undefined|null|The Jetty/);
  });
});

describe('the Area Rules button (rp-7, under the place since sf-10, "Area Rules" since sl-10)', () => {
  // Purpose: one rule opens at once (no list of one); its words show.
  it('opens a lone rule at once', async () => {
    const user = userEvent.setup();
    location();
    await user.click(screen.getByRole('button', { name: 'Area Rules' }));
    expect(screen.getByRole('dialog', { name: 'The tide' }).textContent).toContain("The tide: the book's words.");
  });

  // Purpose: several rules open the list, under each place's name only when two shown places have rules, the place the
  // party is at first; a rule from the list opens over it.
  it('lists several under their places, and opens one', async () => {
    const user = userEvent.setup();
    location({ rules: [rule('Weather on the island', 'Saltwick Island'), rule('The tide'), rule('Rowing and swimming')] });
    await user.click(screen.getByRole('button', { name: 'Area Rules' }));
    const list = screen.getByRole('dialog', { name: /Rules/ });
    expect([...list.querySelectorAll('.players-rules__heading')].map((h) => h.textContent)).toEqual(['The Jetty', 'Saltwick Island']);
    await user.click(within(list).getByRole('button', { name: 'Rowing and swimming' }));
    expect(screen.getByRole('dialog', { name: 'Rowing and swimming' })).toBeTruthy();
  });

  // Purpose (rp-8): a rule the GM closes while its sheet is open loses its words at once and says so.
  it('says a rule is closed when it leaves the read while open', async () => {
    const user = userEvent.setup();
    const { rerender } = location({ knowledge: [] });
    await user.click(screen.getByRole('button', { name: 'Area Rules' }));
    rerender(<PlayersLocationCard card={harbourCard} pieces={jettyPieces} rules={[]} knowledge={[]} turns={null} />);
    const sheet = screen.getByRole('dialog', { name: 'The tide' });
    expect(sheet.textContent).toContain('Your GM has closed this rule.');
    expect(sheet.textContent).not.toContain("the book's words");
  });
});

describe("the Location's card (the left column; on the players' Scene since ppf-6)", () => {
  const pieces = [
    { id: 'p1', kind: 'description', text: 'Past the mooring ring, a skiff rocks under the ladder.', lead: '' },
    { id: 'p2', kind: 'clue', text: 'Fresh rope: someone tied up here this week.', lead: 'Mooring ring' },
  ];
  // Purpose (PL1b): the trail of shown names, "1. The Jetty", then the description with only the shown piece's word
  // marked ("ladder" names a piece still hidden, so it stays plain), then the shown piece led by its own word.
  it("draws the trail, the numbered name and the shown pieces in the book's format", () => {
    render(<PlayersLocationCard card={harbourCard} pieces={pieces} rules={[]} />);
    const cardEl = screen.getByRole('region', { name: 'Where you are: 1. The Jetty' });
    expect(within(cardEl).getByRole('navigation', { name: 'Where this is' }).textContent).toBe('Saltwick IslandThe Drowned Harbour');
    expect(within(cardEl).getByRole('heading', { name: '1. The Jetty' })).toBeTruthy();
    expect([...cardEl.querySelectorAll('.players-place__named')].map((n) => n.textContent)).toEqual(['mooring ring']);
    expect(cardEl.textContent).toContain('Mooring ring. Fresh rope');
  });

  // Purpose (PL1c): with only the description shown, no word in it is marked.
  it('marks nothing when only the description is shown', () => {
    render(<PlayersLocationCard card={harbourCard} pieces={pieces.slice(0, 1)} rules={[]} />);
    expect(document.querySelectorAll('.players-place__named')).toHaveLength(0);
  });

  // Purpose (ppf-6 c, PL1b): once the place's picture is shown, it is a small button at the head's right, beside the
  // name, and a tap opens it whole; with no picture shown there is no such button.
  it("puts the shown picture as a small button at the head's right, which opens it whole", async () => {
    const user = userEvent.setup();
    const files = {
      storage: { from: () => ({ createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://files.example/${path}`, error: null })), error: null }) }) },
    } as unknown as Db;
    const { rerender } = render(<PlayersLocationCard card={harbourCard} pieces={pieces} rules={[]} />);
    expect(screen.queryByRole('button', { name: /picture/ })).toBeNull();
    rerender(<PlayersLocationCard card={harbourCard} pieces={pieces} rules={[]} picture={{ db: files, campaignId: 'c1', assetId: 'asset-jetty' }} />);
    const button = await screen.findByRole('button', { name: 'Open the picture of 1. The Jetty' });
    expect(button.classList.contains('place-picture--small')).toBe(true);
    expect(button.closest('.players-place__head')).toBeTruthy();
    await user.click(button);
    expect(within(screen.getByRole('dialog', { name: 'The picture of 1. The Jetty' })).getByRole('img').getAttribute('src')).toBe('https://files.example/c1/asset-jetty');
  });

  /** A file store whose link the test gives or refuses, and whose answer it can hold back (52-3's asking again). */
  function pictureStore() {
    const store = { give: false, held: null as Promise<void> | null };
    const files = {
      storage: {
        from: () => ({
          createSignedUrls: async (paths: string[]) => {
            if (store.held) await store.held;
            return { data: paths.map((path) => (store.give ? { path, signedUrl: `https://files.example/${path}`, error: null } : { path, signedUrl: '', error: 'Object not found' })), error: null };
          },
        }),
      },
    } as unknown as Db;
    return { store, files };
  }

  // Purpose (52-3, l5-5; TC8): a shown picture whose link fails leaves the small square out and puts "The picture
  // couldn’t load." with Try again under the head, never the old words; Try again asks once more and the small square
  // comes once the link does.
  it('a failed link leaves the square out, says so under the head, and Try again brings the picture', async () => {
    forgetFileLinks();
    const user = userEvent.setup();
    const { store, files } = pictureStore();
    render(<PlayersLocationCard card={harbourCard} pieces={pieces} rules={[]} picture={{ db: files, campaignId: 'c1', assetId: 'asset-jetty' }} />);
    const cardEl = screen.getByRole('region', { name: 'Where you are: 1. The Jetty' });
    const line = await within(cardEl).findByText('The picture couldn’t load.');
    expect(line.closest('.players-place__head')).toBeNull();
    expect(cardEl.querySelector('.place-picture--small')).toBeNull();
    expect(cardEl.textContent).not.toContain("couldn't be opened");
    const again = within(cardEl).getByRole('button', { name: 'Try again' });
    expect(again.classList.contains('button-primary')).toBe(false);
    store.give = true;
    await user.click(again);
    expect(await within(cardEl).findByRole('button', { name: 'Open the picture of 1. The Jetty' })).toBeTruthy();
    expect(within(cardEl).queryByText('The picture couldn’t load.')).toBeNull();
  });

  // Purpose (52-3; TC8): a picture whose file fails (the image's own error) is never drawn broken: the same line and
  // Try again; while Try again asks, the still block alone; a second failure brings the line back.
  it("a file that fails shows the line; Try again shows the still block while it asks; a second failure says so again", async () => {
    forgetFileLinks();
    const user = userEvent.setup();
    const { store, files } = pictureStore();
    store.give = true;
    render(<PlayersLocationCard card={harbourCard} pieces={pieces} rules={[]} picture={{ db: files, campaignId: 'c1', assetId: 'asset-jetty' }} />);
    const cardEl = screen.getByRole('region', { name: 'Where you are: 1. The Jetty' });
    const button = await within(cardEl).findByRole('button', { name: 'Open the picture of 1. The Jetty' });
    fireEvent.error(button.querySelector('img')!);
    expect(await within(cardEl).findByText('The picture couldn’t load.')).toBeTruthy();
    expect(cardEl.querySelector('img')).toBeNull();

    let answer = () => {};
    store.held = new Promise<void>((resolve) => (answer = resolve));
    await user.click(within(cardEl).getByRole('button', { name: 'Try again' }));
    expect(within(cardEl).queryByText('The picture couldn’t load.')).toBeNull();
    expect(within(cardEl).getByRole('img', { name: 'The picture of 1. The Jetty, loading' })).toBeTruthy();
    answer();
    store.held = null;
    const back = await within(cardEl).findByRole('button', { name: 'Open the picture of 1. The Jetty' });
    fireEvent.error(back.querySelector('img')!);
    expect(await within(cardEl).findByText('The picture couldn’t load.')).toBeTruthy();
    expect(within(cardEl).getByRole('button', { name: 'Try again' })).toBeTruthy();
  });});
