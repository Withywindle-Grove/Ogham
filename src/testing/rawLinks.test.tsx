// @vitest-environment jsdom
// The raw link finder's own parts (rawLinks.ts; `npm run links:raw`): a finder that sees nothing would pass every screen,
// so these hold it to seeing. Invented names and words.
// Purposes:
//   1. A link goes into each text of an entry, and into no name, id, figure or short word.
//   2. What the stand-in answers holds links in the packs' words, through a function and through a table.
//   3. A raw mark on the page is found in a text, a spoken name and a field, with its place; a mark's words are not.
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { createFakeDb } from './fakeDb.ts';
import { NO_SUCH_ENTRY, linkedWorld, watchRawLinks, withLinks, type RawLink } from './rawLinks.ts';

afterEach(cleanup);

const mark = (word: string) => `[[item:${NO_SUCH_ENTRY}|${word}]]`;

describe('the raw link finder', () => {
  it('puts a link at each end of a text, and in no name, id, figure or short word', () => {
    const data = { name: 'Marsh lamp oil jar', itemId: 'marsh lamp oil', price: 5, blurb: 'Burns slowly in fog.', cost: 'Two coins', notes: ['Smells of old reeds.'], gm: { note: 'Kept under the stair.' } };
    const linked = withLinks(data);
    expect(linked).toEqual({
      ...data,
      blurb: `${mark('Burns')} slowly in ${mark('fog')}.`,
      notes: [`${mark('Smells')} of old ${mark('reeds')}.`],
      gm: { note: `${mark('Kept')} under the ${mark('stair')}.` },
    });
    // The words read as before where a screen draws them.
    expect(plainLinks((linked as typeof data).blurb)).toBe(data.blurb);
  });

  it('answers the packs’ words with links, from a table', async () => {
    const world = createFakeDb();
    const row = { id: 'e1', kind: 'item', pack_entry_id: 'lamp', name: 'Lamp', data: { blurb: 'Burns slowly in fog.' } };
    const plain = { data: [row], error: null };
    // The table's answer is given here, so the test holds the wrapping alone, not the stand-in's rules on who reads.
    const db = world.db as unknown as { from: unknown; rpc: unknown };
    db.from = () => ({ then: (done: (answer: unknown) => unknown) => Promise.resolve(plain).then(done) });
    db.rpc = () => ({ then: (done: (answer: unknown) => unknown) => Promise.resolve({ data: { entries: [row] }, error: null }).then(done) });
    linkedWorld(world);
    const read = (await world.db.from('library_entries' as never)) as unknown as typeof plain;
    expect(read.data[0]!.data.blurb).toContain('[[');
    const rules = (await world.db.rpc('campaign_rules' as never)) as unknown as { data: { entries: (typeof row)[] } };
    expect(rules.data.entries[0]!.data.blurb).toContain('[[');
    expect(row.data.blurb).not.toContain('[[');
  });

  it('finds a raw mark in a text, a spoken name and a field, and not a mark’s words', async () => {
    const found: RawLink[] = [];
    const stop = watchRawLinks((raw) => found.push(raw));
    const raw = `A ${mark('lamp')}`;
    render(
      <div className="sheet">
        <p className="sheet__note">{raw}</p>
        <p className="sheet__plain">{plainLinks(raw)}</p>
        <button type="button" className="sheet__open" aria-label={raw} />
        <input className="sheet__field" defaultValue={raw} />
      </div>,
    );
    await waitFor(() => expect(new Set(found.map((f) => f.place))).toEqual(new Set(['.sheet .sheet__note', '.sheet .sheet__open aria-label', '.sheet .sheet__field field'])));
    stop();
  });
});
