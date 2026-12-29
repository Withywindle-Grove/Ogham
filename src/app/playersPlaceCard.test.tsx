// @vitest-environment jsdom
// The players' place card (scene-build SB14, #1688; page 97, 97-P2, 97-P22, 97-Q10). Drawn from what the players' reads
// give; the reads' own rule is the database's (supabase/tests/). Invented words only. What it checks, in plain words:
//   * the shown rows alone, with no eye, no shaded box and nothing to tap; with nothing shown, the name and no empty box;
//   * the shared sections and the open rules under them, each its heading and its words whole, with no button to open them;
//   * a section shared of a place the group doesn't know names no place;
//   * browsing: the Areas and Locations hold the places visited alone, a place read again shows its own shown rows and the
//     way back, and moves nobody;
//   * the shown picture's small button, and its failure.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { ShownBookPlace } from '../modules/expedition/bookRowShows.ts';
import type { VisitedPlace } from '../modules/expedition/exploration.ts';
import { readSharedKnowledge } from '../modules/expedition/placeKnowledge.ts';
import type { PlayersRule } from '../modules/expedition/placeRules.ts';
import { PlayersPlaceCard, type PlayersPlaceCardProps } from './PlayersPlaceCard.tsx';

afterEach(cleanup);

const ISLAND = { at: 5, name: 'Saltwick Island', kind: 'region' };
const HARBOUR = { at: 6, name: 'The Drowned Harbour', kind: 'area' };
const CLIFFS = { at: 7, name: 'Gull Cliffs', kind: 'area' };
const visit = (at: number, placeId: string, name: string, area = HARBOUR): VisitedPlace => ({ group: 1, at, placeId, name, kind: 'location', above: [ISLAND, area] });
const VISITED = [visit(1, 'jetty', 'The jetty'), visit(2, 'wreck', 'The wreck'), visit(3, 'ledge', 'The ledge', CLIFFS)];

const place = (placeId: string, placeName: string, rows: ShownBookPlace['rows']): ShownBookPlace => ({ group: 1, placeId, placeName, rows });
const JETTY = place('jetty', 'The jetty', [
  { showId: 'a', aloud: true, block: { kind: 'p', text: 'Black piles lean into the tide by a sleeping ferryman. Something glints in the straw.' } },
  { showId: 'b', aloud: false, block: { kind: 'lead', lead: 'Ferryman', text: 'Drowsy.' } },
  { showId: 'c', aloud: false, block: { kind: 'box', title: 'Slick planks', blocks: [{ kind: 'p', text: 'Anyone who runs here slides.' }] } },
]);
const WRECK = place('wreck', 'The wreck', [{ showId: 'w', aloud: true, block: { kind: 'p', text: 'A cog on her side on the bar.' } }]);

const shared = (id: string, placeName: string, heading: string, body: unknown) => ({ group_number: 1, share_id: id, place_name: placeName, heading, body, shared_clock: 0 });
const rule = (name: string, placeName = 'The jetty'): PlayersRule => ({ group: 1, placeName, name, blocks: [{ kind: 'p', lead: '', text: `${name}: the book's words.` }], button: { icon: 'water-splash', words: 'Someone fell in' } });

const HERE = { placeId: 'jetty',name: 'The jetty' };
const cardOf = (props: Partial<PlayersPlaceCardProps> = {}) => <PlayersPlaceCard here={HERE} bookRows={[JETTY, WRECK]} visited={VISITED} knowledge={[]} rules={[]} {...props} />;
const theCard = () => screen.getByRole('region', { name: 'Where you are: The jetty' });

describe("the players' place card", () => {
  // Purpose (97-P2; hard rule 5): the trail, the name and the rows shown of this place, a name of a shown row bold; no
  // eye, no shaded box, and no button but the trail's.
  it('draws the shown rows with no eye, no shaded box and nothing to tap', () => {
    render(cardOf());
    const card = theCard();
    expect(within(card).getByRole('heading', { name: 'The jetty' })).toBeTruthy();
    expect(card.querySelector('.book-rows__aloud')!.textContent).toContain('Black piles lean');
    expect(card.textContent).toContain('Slick planks. Anyone who runs here slides.');
    expect([...card.querySelectorAll('.book-rows__name')].map((n) => n.textContent)).toEqual(['ferryman']);
    expect(card.textContent).not.toContain('A cog on her side');
    expect(card.querySelector('.book-rows__box, .book-rows__eye, .eye-toggle, .book-rows__tap')).toBeNull();
    expect(within(card).queryByRole('switch')).toBeNull();
    expect(within(card).getAllByRole('button').map((b) => b.textContent)).toEqual(['Saltwick Island', 'The Drowned Harbour']);
  });

  // Purpose (SB4): a magic item's box has the spark before its title, with the word for a screen reader; no other row has.
  it('draws the spark before a magic item’s title', () => {
    const hook: ShownBookPlace['rows'][number] = { showId: 'h', aloud: false, block: { kind: 'box', title: 'Boathook', blocks: [{ kind: 'p', text: 'It hums.' }] }, spark: true };
    render(cardOf({ bookRows: [{ ...JETTY, rows: [...JETTY.rows, hook] }] }));
    const [spark, ...more] = theCard().querySelectorAll('.spark');
    expect(more).toEqual([]);
    expect(spark!.parentElement!.textContent).toBe('Magic: Boathook. It hums.');
  });

  // Purpose (97-P2, #2081): a person's, an item's or a creature's box sets its title as an entry's name, a dash and its
  // words in italics, and a name left alone reads as the name; a rule's and a trap's box keep the bold title, both alike.
  it('sets the name of a person, an item and a creature as an entry’s', () => {
    const box = (showId: string, title: string, text: string): ShownBookPlace['rows'][number] => ({ showId, aloud: false, block: { kind: 'box', title, blocks: [{ kind: 'p', text }] } });
    const rows = [{ ...box('o', 'Odo Marsh', 'A tired smuggler.'), named: true as const }, { showId: 'k', aloud: false, block: { kind: 'h' as const, text: 'Tide crab' }, named: true as const }, box('t', 'Rotten board', 'It gives way.')];
    render(cardOf({ bookRows: [{ ...JETTY, rows: [...JETTY.rows, ...rows] }] }));
    const card = theCard();
    expect([...card.querySelectorAll('.book-rows__entry')].map((name) => name.parentElement!.textContent)).toEqual(['Odo Marsh – A tired smuggler.', 'Tide crab']);
    expect(card.querySelector('.book-rows__descriptor')!.textContent).toBe(' – A tired smuggler.');
    expect([...card.querySelectorAll('strong:not(.book-rows__name)')].map((title) => title.textContent)).toEqual(['Ferryman.', 'Slick planks.', 'Rotten board.']);
    expect(within(card).queryByRole('heading', { name: 'Tide crab' })).toBeNull();
  });

  // Purpose (sfm-1 is the GM's; #1688): a heading shown to players folds nothing, so what the GM shows under it is read at
  // once; it is no button, and nothing counts the rows shown.
  it('never folds a heading', () => {
    const shown: ShownBookPlace['rows'] = [
      { showId: 'h', aloud: false, block: { kind: 'h', text: 'Under the deck' } },
      { showId: 'u', aloud: false, block: { kind: 'p', text: 'A skiff rocks in the dark.' } },
    ];
    render(cardOf({ bookRows: [{ ...JETTY, rows: [...JETTY.rows, ...shown] }] }));
    const card = theCard();
    expect(within(card).getByRole('heading', { name: 'Under the deck' })).toBeTruthy();
    expect(card.querySelector('.book-rows')!.lastElementChild!.textContent).toBe('A skiff rocks in the dark.');
    expect(card.querySelector('[aria-expanded], .book-rows__fold, .book-rows__shown')).toBeNull();
  });

  // Purpose: a place with nothing shown reads its name and nothing else: no empty box, no words that say more exists.
  it('reads its name alone with nothing shown', () => {
    render(cardOf({ here: { placeId: 'stair',name: 'The cellar stair' }, bookRows: [], visited: [{ group: 1, at: 1, placeId: 'stair', name: 'The cellar stair',kind: null, above: [] }] }));
    const card = screen.getByRole('region', { name: 'Where you are: The cellar stair' });
    expect(card.textContent).toBe('The cellar stair');
    expect(card.querySelector('.book-rows')).toBeNull();
    expect(within(card).queryByRole('button')).toBeNull();
  });

  // Purpose: a group at no place the reads name keeps "Somewhere new", and what is shared with it stands under it.
  it('says Somewhere new at no place, with what is shared', () => {
    render(cardOf({ here: null, knowledge: readSharedKnowledge([shared('k', '', 'The drowned bell', 'It rings for the lost.')]) }));
    const card = screen.getByRole('region', { name: 'Where you are' });
    expect(within(card).getByRole('heading', { name: 'Somewhere new' })).toBeTruthy();
    expect(card.textContent).toContain('It rings for the lost.');
  });
});

describe('Knowledge and rules in the card (rgs-2)', () => {
  // Purpose: each shared section and each open rule stands under the rows, its heading then its words whole, the place's
  // own sections before its Area's; no button opens them and no rule's icon stands at the head.
  it('stands under the rows, heading and words whole, with no button', () => {
    render(
      cardOf({
        knowledge: readSharedKnowledge([shared('k2', 'The Drowned Harbour', 'The silting', { blocks: [{ p: 'It silted in a winter.' }, { list: ['Nobody dredged it.'] }] }), shared('k1', 'The jetty', 'What everyone knows', 'Nobody crosses at slack water.')]),
        rules: [rule('The tide'), rule('Weather', 'Saltwick Island')],
      }),
    );
    const card = theCard();
    expect([...card.querySelectorAll('.headed-piece')].map((piece) => piece.textContent)).toEqual([
      'What everyone knowsNobody crosses at slack water.',
      'The siltingIt silted in a winter.Nobody dredged it.',
      "The tideThe tide: the book's words.",
      "WeatherWeather: the book's words.",
    ]);
    const rows = card.querySelector('.book-rows')!;
    expect(rows.compareDocumentPosition(card.querySelector('.headed-piece')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(card).queryByRole('button', { name: /Knowledge|Rules|Someone fell in/ })).toBeNull();
  });

  // Purpose (#2361): a rule's name is read once: its only lead-in goes when it says the name again.
  it('says a rule’s name once', () => {
    render(cardOf({ rules: [{ ...rule('Bell fog'), blocks: [{ kind: 'p', lead: 'Bell fog', text: 'Sounds carry.' }] }] }));
    expect(theCard().querySelector('.headed-piece')!.textContent).toBe('Bell fogSounds carry.');
  });

  // Purpose (sl-11): a section the book gives no heading is headed "Knowledge".
  it('heads a section with no heading "Knowledge"', () => {
    render(cardOf({ knowledge: readSharedKnowledge([shared('k', 'The jetty', '', 'Nobody crosses at slack water.')]) }));
    expect(within(theCard()).getByRole('heading', { name: 'Knowledge' })).toBeTruthy();
  });

  // Purpose (#1924; hard rule 5): a section of a place the group knows stands under that place's name; one of a place it
  // doesn't know stands with no place's name, and nothing says that a name is missing.
  it('names no place for a section of a place the group does not know', () => {
    render(cardOf({ bookRows: [], knowledge: readSharedKnowledge([shared('u', '', 'The drowned bell', 'It rings for the lost.'), shared('m', 'The Sunken Mill', 'The miller', 'He never came back.')]) }));
    const [mill, unknown] = [...theCard().querySelectorAll('.players-place__elsewhere')];
    expect(mill!.textContent).toBe('The Sunken MillThe millerHe never came back.');
    expect(unknown!.textContent).toBe('The drowned bellIt rings for the lost.');
    expect(unknown!.getAttribute('aria-label')).toBeNull();
  });
});

describe('browsing (97-P22, 97-Q10)', () => {
  const user = userEvent.setup();
  const rowsOf = (sheet: HTMLElement) => [...sheet.querySelectorAll('.place-row__name')].map((n) => n.textContent);

  // Purpose: the Locations are those visited; a tap reads the place again: its own shown rows under "Back to the Scene",
  // with nothing to move the party, no Knowledge, no rule and nothing of the place the party is at; Back brings it back.
  it('reads a place visited again, and goes back', async () => {
    render(cardOf({ rules: [rule('The tide')], children: <p>Places you know</p> }));
    await user.click(screen.getByRole('button', { name: 'The Drowned Harbour' }));
    const sheet = screen.getByRole('dialog', { name: /Locations/ });
    expect(rowsOf(sheet)).toEqual(['The jetty', 'The wreck']);
    await user.click(within(sheet).getByRole('button', { name: /The wreck/ }));
    const card = screen.getByRole('region', { name: 'Reading again: The wreck' });
    expect(card.textContent).toContain('A cog on her side on the bar.');
    expect(card.textContent).not.toMatch(/Black piles|the book's words|Places you know/);
    expect(within(card).getAllByRole('button').map((b) => b.textContent)).toEqual(['Back to the Scene', 'Saltwick Island', 'The Drowned Harbour']);
    expect(within(card).getByRole('status').textContent).toBe('Reading again. The party is at The jetty.');
    await user.click(within(card).getByRole('button', { name: 'Back to the Scene' }));
    expect(theCard().textContent).toContain('Black piles');
  });

  // Purpose: the Areas are those with a place visited in them; one opens its places under it, and has no row of its own to
  // read, since the party never stood in it.
  it('opens an Area’s visited places, never the Area itself', async () => {
    render(cardOf());
    await user.click(screen.getByRole('button', { name: 'Saltwick Island' }));
    const sheet = screen.getByRole('dialog', { name: /Areas/ });
    expect(rowsOf(sheet)).toEqual(['Gull Cliffs', 'The Drowned Harbour']);
    await user.click(within(sheet).getByRole('button', { name: /Gull Cliffs/ }));
    expect(rowsOf(sheet)).toEqual(['Gull Cliffs', 'The ledge', 'The Drowned Harbour']);
    await user.click(within(sheet).getByRole('button', { name: /The ledge/ }));
    // Nothing shown there: its name alone.
    const card = screen.getByRole('region', { name: 'Reading again: The ledge' });
    expect(card.querySelector('.book-rows')).toBeNull();
  });

  // Purpose: a floor with rooms that nobody visited holds a visited room: it is opened, never read as a place of its own.
  it('offers no words of a floor the party never stood on', async () => {
    const floor = { at: 8, name: 'The cellars', kind: 'floor' };
    const room: VisitedPlace = { group: 1, at: 1, placeId: 'vault', name: 'The vault',kind: 'room', above: [floor] };
    render(cardOf({ here: { placeId: 'vault',name: 'The vault' }, visited: [room] }));
    await user.click(screen.getByRole('button', { name: 'The cellars' }));
    expect(rowsOf(screen.getByRole('dialog', { name: /Locations/ }))).toEqual(['The vault']);
  });

  // Purpose: the answer numbers its places anew with each place visited; an open sheet and the Area opened in it keep to the
  // same places when the party moves to a new one, which joins them.
  it('keeps an open sheet on its place when the party reaches a new one', async () => {
    const { rerender } = render(cardOf());
    await user.click(screen.getByRole('button', { name: 'Saltwick Island' }));
    await user.click(within(screen.getByRole('dialog', { name: /Areas/ })).getByRole('button', { name: /Gull Cliffs/ }));
    const [island, harbour, cliffs] = [ISLAND, HARBOUR, CLIFFS].map((p) => ({ ...p, at: p.at + 1 }));
    const moved = [...VISITED.map((v) => ({ ...v, above: [island!, v.placeId === 'ledge' ? cliffs! : harbour!] })), { ...visit(5, 'nest', 'The nest'), above: [island!, cliffs!] }];
    rerender(cardOf({ here: { placeId: 'nest',name: 'The nest' }, visited: moved }));
    expect(rowsOf(screen.getByRole('dialog', { name: /Areas/ }))).toEqual(['Gull Cliffs', 'The ledge', 'The nest', 'The Drowned Harbour']);
  });

  // Purpose: a place with no place above it that the group knows (one the GM typed, say) has its name and no trail.
  it('has no trail where the group knows no place above', () => {
    render(cardOf({ here: { placeId: 'camp',name: 'The camp' }, visited: [{ group: 1, at: 1, placeId: 'camp', name: 'The camp',kind: null, above: [] }] }));
    expect(within(screen.getByRole('region', { name: 'Where you are: The camp' })).queryAllByRole('button')).toEqual([]);
  });

  // Purpose: the party's own row brings the Scene's card back, and a move of the party ends the reading, as on the GM's.
  it('ends on the party’s own row and when the party moves', async () => {
    const { rerender } = render(cardOf());
    const readWreck = async () => {
      await user.click(screen.getByRole('button', { name: 'The Drowned Harbour' }));
      await user.click(within(screen.getByRole('dialog', { name: /Locations/ })).getByRole('button', { name: /The wreck/ }));
    };
    await readWreck();
    await user.click(screen.getByRole('button', { name: 'The Drowned Harbour' }));
    await user.click(within(screen.getByRole('dialog', { name: /Locations/ })).getByRole('button', { name: /The jetty/ }));
    expect(theCard()).toBeTruthy();
    await readWreck();
    rerender(cardOf({ here: { placeId: 'ledge',name: 'The ledge' } }));
    expect(screen.getByRole('region', { name: 'Where you are: The ledge' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back to the Scene' })).toBeNull();
  });
});

describe("the shown picture on the card's head (ppf-6 c)", () => {
  // Purpose (ppf-6 c, PL1b): once the place's picture is shown, it is a small button at the head's right, beside the
  // name, and a tap opens it whole; with no picture shown there is no such button.
  it("puts the shown picture as a small button at the head's right, which opens it whole", async () => {
    const user = userEvent.setup();
    const files = {
      storage: { from: () => ({ createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://files.example/${path}`, error: null })), error: null }) }) },
    } as unknown as Db;
    const { rerender } = render(cardOf());
    expect(screen.queryByRole('button', { name: /picture/ })).toBeNull();
    rerender(cardOf({ picture: { db: files, campaignId: 'c1', assetId: 'asset-jetty' } }));
    const button = await screen.findByRole('button', { name: 'Open the picture of The jetty' });
    expect(button.classList.contains('place-picture--small')).toBe(true);
    expect(button.closest('.players-place__head')).toBeTruthy();
    await user.click(button);
    expect(within(screen.getByRole('dialog', { name: 'The picture of The jetty' })).getByRole('img').getAttribute('src')).toBe('https://files.example/c1/asset-jetty');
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
    render(cardOf({ picture: { db: files, campaignId: 'c1', assetId: 'asset-jetty' } }));
    const card = theCard();
    const line = await within(card).findByText('The picture couldn’t load.');
    expect(line.closest('.players-place__head')).toBeNull();
    expect(card.querySelector('.place-picture--small')).toBeNull();
    expect(card.textContent).not.toContain("couldn't be opened");
    const again = within(card).getByRole('button', { name: 'Try again' });
    expect(again.classList.contains('button-primary')).toBe(false);
    store.give = true;
    await user.click(again);
    expect(await within(card).findByRole('button', { name: 'Open the picture of The jetty' })).toBeTruthy();
    expect(within(card).queryByText('The picture couldn’t load.')).toBeNull();
  });

  // Purpose (52-3; TC8): a picture whose file fails (the image's own error) is never drawn broken: the same line and
  // Try again; while Try again asks, the still block alone; a second failure brings the line back.
  it('a file that fails shows the line; Try again shows the still block while it asks; a second failure says so again', async () => {
    forgetFileLinks();
    const user = userEvent.setup();
    const { store, files } = pictureStore();
    store.give = true;
    render(cardOf({ picture: { db: files, campaignId: 'c1', assetId: 'asset-jetty' } }));
    const card = theCard();
    const button = await within(card).findByRole('button', { name: 'Open the picture of The jetty' });
    fireEvent.error(button.querySelector('img')!);
    expect(await within(card).findByText('The picture couldn’t load.')).toBeTruthy();
    expect(card.querySelector('img')).toBeNull();

    let answer = () => {};
    store.held = new Promise<void>((resolve) => (answer = resolve));
    await user.click(within(card).getByRole('button', { name: 'Try again' }));
    expect(within(card).queryByText('The picture couldn’t load.')).toBeNull();
    expect(within(card).getByRole('img', { name: 'The picture of The jetty, loading' })).toBeTruthy();
    answer();
    store.held = null;
    const back = await within(card).findByRole('button', { name: 'Open the picture of The jetty' });
    fireEvent.error(back.querySelector('img')!);
    expect(await within(card).findByText('The picture couldn’t load.')).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
