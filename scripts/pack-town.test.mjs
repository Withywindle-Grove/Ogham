// Tests for the pack checker's notes on a town as the source lays one out (scripts/pack-town.mjs; ruling
// dec-pack-formats-2026-11-11, pf-3 and pf-5), and its checks of a shop's place and the places' map numbers (tsn-5,
// docs/design/rulings/town-shop-numbers-2026-11-29.md; docs/specs/town-rest.md, piece D). Invented packs only.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { shopPlaceErrors, townNotes } from './pack-town.mjs';
import { formatNotes } from './pack-format.mjs';

/** An invented port town written the way pf-3 and pf-5 say: no notes. */
const good = () => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'reed-port', name: 'Reed port', kind: 'adventure' },
  tables: [{ id: 'quay-rumours', name: 'Quay rumours', die: 'd6', rows: [{ min: 1, max: 6, result: 'Eels in the well' }] }],
  statBlocks: [{ id: 'heron-warden', name: 'Heron warden', fields: {} }],
  locations: [
    {
      id: 'reedmouth',
      name: 'Reedmouth',
      identity: 'A river town held by the [[npc:halewyn|Heron Wardens]].',
      facts: [{ lead: 'Rumours', text: '[[table:quay-rumours|Quay rumours]], d6.' }],
      playerView: { text: 'Tarred roofs on stilts.', aspects: [{ lead: 'Sign', text: 'A brass lantern.' }] },
      settlement: { size: 'town', watch: { text: 'Six wardens.', statBlockId: 'heron-warden' } },
    },
  ],
  npcs: [
    { id: 'halewyn', name: 'Halewyn', gm: { leads: [{ lead: 'Demeanour', text: 'Stern.' }, { lead: 'Desires', text: 'Order.' }] } },
    { id: 'marda', name: 'Marda', gm: { leads: [{ lead: 'Demeanour', text: 'Brisk.' }, { lead: 'Desires', text: 'Her son home.' }] } },
  ],
});

describe('a town as the source lays one out (pf-3, pf-5)', () => {
  it('has nothing to say about a pack written as the ruling says', () => {
    expect(townNotes(good())).toEqual([]);
  });

  it('warns on an aspect without a lead', () => {
    const pack = good();
    pack.locations[0].playerView.aspects.push({ text: 'Low beams.' });
    expect(townNotes(pack)).toEqual(['locations: "reedmouth": playerView.aspects 2 has no lead (pf-3: the bold words it starts with).']);
  });

  it("warns on a person whose leads are in another order than an earlier person's", () => {
    const pack = good();
    pack.npcs[1].gm.leads.reverse();
    expect(townNotes(pack)).toEqual(['npcs: "marda": its leads put "Desires" before "Demeanour", the other way round from an earlier person (pf-5: the same order for everyone in the pack).']);
  });

  it('warns on a link that resolves to nothing, and on a kind no link may name; another pack and a rule are left alone', () => {
    const pack = good();
    pack.locations[0].gm = { notes: 'See [[table:eel-weirs|the weirs]], [[shop:x|a stall]], [[table:other-pack:far|far]] and [[rule:buying|buying]].' };
    expect(townNotes(pack)).toEqual([
      'locations[0].gm.notes: the link to table "eel-weirs" resolves to nothing in this pack; the app shows "the weirs" as plain text.',
      'locations[0].gm.notes: the link [[shop:x|a stall]] names "shop", which isn\'t a kind a link may name (place, npc, item, table, statBlock, spell, rule, adventureHook).',
    ]);
  });

  it("warns on a link inside a player's piece", () => {
    const pack = good();
    pack.locations[0].playerView.aspects[0].text = 'A brass lantern, like [[place:reedmouth|the town]] wears.';
    expect(townNotes(pack)).toEqual(["locations[0].playerView.aspects[0].text: a link inside a player's piece; players read its label as plain text, never a tap (pf-5)."]);
  });

  it('reaches the checker through formatNotes', () => {
    const pack = good();
    pack.locations[0].playerView.aspects.push({ text: 'Low beams.' });
    expect(formatNotes(pack)).toContain('locations: "reedmouth": playerView.aspects 2 has no lead (pf-3: the bold words it starts with).');
  });
});

/** An invented town with numbered places and a shop at one of them, as tsn-1 and tsn-5 say: nothing to say. */
const shopTown = () => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'reed-port', name: 'Reed port', kind: 'adventure' },
  locations: [
    { id: 'reedmouth', name: 'Reedmouth', type: 'site', settlement: { size: 'town' } },
    { id: 'lantern-chapel', name: 'The Lantern Chapel', type: 'building', key: '1', parentId: 'reedmouth' },
    { id: 'wardens-hall', name: "Wardens' Hall", type: 'building', key: '2', parentId: 'reedmouth' },
    { id: 'reed-market', name: 'The Reed Market', type: 'building', key: '3', parentId: 'reedmouth' },
    { id: 'chapel-crypt', name: 'The crypt', type: 'room', key: '1', parentId: 'lantern-chapel' },
  ],
  shops: [{ id: 'reed-market-stalls', name: 'The Reed Market', locationId: 'reed-market', stock: [] }],
});

/** Runs npm run pack:check on a pack, as the command does; returns what it printed and its exit code. */
const check = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-town-'));
  const path = join(dir, 'reed-port.pack.json');
  writeFileSync(path, JSON.stringify(file));
  const out = spawnSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { out: out.stdout, code: out.status };
};

describe("a shop's place and the places' map numbers (tsn-5)", () => {
  // Purpose: a town whose shop names its numbered place, and whose places each have their own number, passes with
  // nothing said (a place inside a place may reuse a number: it is another map).
  it('says nothing about a town written as tsn-1 says, and the check passes', () => {
    expect(shopPlaceErrors(shopTown())).toEqual([]);
    expect(townNotes(shopTown())).toEqual([]);
    const { out, code } = check(shopTown());
    expect(code).toBe(0);
    expect(out).not.toContain('Errors (');
  });

  // Purpose: a shop whose locationId names no location of its pack fails the check, and the message names the shop and
  // the id it names, so the writer finds it.
  it('fails the check on a shop naming no location of its pack, naming the shop', () => {
    const pack = shopTown();
    pack.shops.push({ id: 'eel-stall', name: 'The eel stall', locationId: 'reed-quay', stock: [] });
    const error = 'shops: "eel-stall" names the place "reed-quay", which isn\'t a location of this pack, so the app can\'t find the shop. Name one of its locations in locationId.';
    expect(shopPlaceErrors(pack)).toEqual([error]);
    const { out, code } = check(pack);
    expect(code).toBe(1);
    expect(out).toContain(`Errors (1):\n  - ${error}`);
  });

  // Purpose: a shop with no locationId at all names no location either, so it fails the check the same way.
  it('fails the check on a shop with no locationId', () => {
    const pack = shopTown();
    pack.shops.push({ id: 'eel-stall', name: 'The eel stall', stock: [] });
    expect(shopPlaceErrors(pack)).toEqual(['shops: "eel-stall" names no place (locationId), so the app can\'t find the shop. Name one of its locations in locationId.']);
    expect(check(pack).code).toBe(1);
  });

  // Purpose: a shop whose place has no key, while another place in the same town has one, is a note naming the shop,
  // its place and the town; the check still passes.
  it('notes a shop whose place has no key beside a numbered place, and the check still passes', () => {
    const pack = shopTown();
    pack.locations.push({ id: 'tanners-yard', name: "Hob Tanner's", type: 'building', parentId: 'reedmouth' });
    pack.shops.push({ id: 'hob-tanners', name: "Hob Tanner's", locationId: 'tanners-yard', stock: [] });
    const note = 'shops: "hob-tanners" is at "tanners-yard", which has no key, while other places in "reedmouth" have one; the app names the shop without a number.';
    expect(shopPlaceErrors(pack)).toEqual([]);
    expect(townNotes(pack)).toEqual([note]);
    const { out, code } = check(pack);
    expect(code).toBe(0);
    expect(out).toContain(`  - ${note}`);
  });

  // Purpose: a shop at a keyless place in a town where no place has a key is fine: a number is optional (tsn-3).
  it('says nothing of a keyless shop place in a town with no numbers at all', () => {
    const pack = shopTown();
    for (const place of pack.locations) delete place.key;
    expect(townNotes(pack)).toEqual([]);
  });

  // Purpose: two places in the same town with one key is a note naming both places, the town and the key; the check
  // still passes.
  it('notes two places in one town sharing a key, and the check still passes', () => {
    const pack = shopTown();
    pack.locations[2].key = '1';
    const note = 'locations: "lantern-chapel" and "wardens-hall" in "reedmouth" share the key "1". Give each its own key, so one number names one place.';
    expect(townNotes(pack)).toEqual([note]);
    const { out, code } = check(pack);
    expect(code).toBe(0);
    expect(out).toContain(`  - ${note}`);
  });

  // Purpose: three places sharing a key are one note naming all three; a number written as a number counts as its words.
  it('names every place that shares the key, in one note', () => {
    const pack = shopTown();
    pack.locations[2].key = 1;
    pack.locations[3].key = '1';
    expect(townNotes(pack)).toEqual(['locations: "lantern-chapel", "wardens-hall" and "reed-market" in "reedmouth" share the key "1". Give each its own key, so one number names one place.']);
  });

  // Purpose: places sharing a key under a place that isn't a town (a dungeon's floor) are not this check's business.
  it('leaves places outside a town alone', () => {
    const pack = shopTown();
    pack.locations.push(
      { id: 'abbey', name: 'The abbey', type: 'site' },
      { id: 'abbey-1', name: 'Cloister', type: 'room', key: '1', parentId: 'abbey' },
      { id: 'abbey-1b', name: 'Cellar', type: 'room', key: '1', parentId: 'abbey' },
    );
    expect(townNotes(pack)).toEqual([]);
  });
});

describe("a shop's stock lines (#2063)", () => {
  // Purpose: a stock line naming the pack's own item, by itemId or by an itemRef to this pack, earns no note, nor does an
  // itemRef to another pack (one file can't show it), nor a shop with no stock (it may sell services only).
  // A line naming an item this pack hasn't, and one naming none, are each noted with the shop and the line; the check
  // still passes.
  it.fails('notes a line whose own item is not in the pack, and a line that names none', () => {
    const pack = { ...shopTown(), items: [{ id: 'eel-pie', name: 'Eel pie', replaces: ['eel-tart'] }] };
    // "eel-tart" is the pie's old id, which the app follows (`replaces`), so it is no fault.
    const good = [{ itemId: 'eel-tart' }, { itemRef: 'reed-port:eel-pie' }, { itemRef: 'river-rules:rope' }];
    pack.shops = [{ id: 'stalls', name: 'Stalls', locationId: 'reed-market', stock: [...good, { itemId: 'eel-pye' }, { itemRef: 'reed-port:reed-hat' }, { price: { cp: 1 } }, 'reeds'] }, { id: 'letters', name: 'Letters', locationId: 'reed-market' }];
    const notes = [
      'shops: "stalls": stock line 4 names "eel-pye", which isn\'t an item in this pack; the GM sees "eel-pye" in place of a name, unless another attached pack has that item.',
      'shops: "stalls": stock line 5 names "reed-port:reed-hat", which isn\'t an item in this pack; the GM sees "reed-hat" in place of a name, unless another attached pack has that item.',
      'shops: "stalls": stock line 6 names no item, so the app leaves it out; give its itemId (this pack) or itemRef ("<pack>:<item id>").',
      'shops: "stalls": stock line 7 names no item, so the app leaves it out; give its itemId (this pack) or itemRef ("<pack>:<item id>").',
    ];
    expect(townNotes(pack)).toEqual(notes);
    const { out, code } = check(pack);
    expect(code).toBe(0);
    for (const note of notes) expect(out).toContain(`  - ${note}`);
  });

  // Purpose: a stock that is no list sells nothing in the app, so it is noted.
  it.fails('notes a stock that is not a list', () => {
    const pack = shopTown();
    pack.shops[0].stock = { itemId: 'eel-pie' };
    expect(townNotes(pack)).toEqual(['shops: "reed-market-stalls": stock should be a list of lines ({ "itemId": … }); the app reads none.']);
  });
});

describe("hiding one field of an item (G-70), as pack:check prints it", () => {
  /** An invented item hiding the named facts. */
  const hiding = (gmOnly) => ({ ...shopTown(), items: [{ id: 'grumbling-blade', name: 'Grumbling blade', fields: { Curse: 'Hums at night' }, gmOnly }] });

  // Purpose: an item hiding one of its own labelled fields ("fields.Curse") is built now, so the checker no longer
  // warns on it.
  it('says nothing about an item hiding "fields.Curse"', () => {
    const { out, code } = check(hiding(['fields.Curse']));
    expect(out).not.toContain('fields.Curse');
    expect(code).toBe(0);
  });

  // Purpose: a label the item's fields don't have hides nothing, so the checker says so (the 2026-11-02 ruling).
  it('warns on a label the item does not have', () => {
    const { out } = check(hiding(['fields.Where']));
    expect(out).toContain('  - items: "Grumbling blade" hides "fields.Where", but it has no field labelled "Where", so nothing is hidden. Name one of its own fields\' labels, like "fields.Curse".');
  });

  // Purpose: an item hiding a name that isn't one of its fields keeps the old words.
  it('keeps the old words for an unknown name', () => {
    const { out } = check(hiding(['cursd']));
    expect(out).toContain('  - items: "Grumbling blade" hides "cursd", which isn\'t one of its own fields, so nothing is hidden. Name a field of the entry itself, like "fields".');
    expect(out).not.toContain('Hiding one field');
  });
});
