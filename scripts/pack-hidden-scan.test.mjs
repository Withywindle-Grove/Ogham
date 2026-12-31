// Tests for the checker's scan of what a player's device gets of a hidden thing (scripts/pack-hidden-scan.mjs; spec
// setting-format A-D13 and A-D14, ticket #366). Every name is made up.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hiddenScanFindings } from './pack-hidden-scan.mjs';
import { ruledFieldNotes } from './pack-ruled-fields.mjs';

/** An invented setting: rings start unidentified; a magic-misc category does too; weapons and armour don't. */
const pack = (items, extra = {}) => ({
  meta: { id: 'fen-setting', name: 'Fen setting' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      itemCategories: [
        { id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true },
        { id: 'magic-misc', name: 'Magic things', unidentified: true },
        { id: 'weapon', name: 'Weapons' },
        { id: 'armour', name: 'Armour' },
      ],
    },
  ],
  items,
  ...extra,
});
const texts = (file) => hiddenScanFindings(file).map((f) => f.text);
const reedwife = (extra = {}) => ({ id: 'ring-07', name: 'Ring of the Reedwife', category: 'ring', ...extra });

describe('the neutral id (A-D13)', () => {
  // Purpose: a hidden ring with the neutral id "ring-07" is quiet; one with the id "ring-of-the-reedwife" warns on the
  // pattern, naming it, and, in the scan, on the word "reedwife" it shares with its true name, naming the id.
  it('is quiet for "ring-07" and warns twice, on the pattern and the shared word, for "ring-of-the-reedwife"', () => {
    expect(hiddenScanFindings(pack([reedwife()]))).toEqual([]);
    const found = hiddenScanFindings(pack([reedwife({ id: 'ring-of-the-reedwife' })]));
    expect(found.map((f) => f.level)).toEqual(['warning', 'warning']);
    expect(found[0].text).toContain('neutral id, "ring-<nn>" ("ring-07")');
    expect(found[1].text).toMatch(/^items: "ring-of-the-reedwife" starts unidentified or cursed, and its id shares "reedwife" with its truth;/);
  });

  // Purpose: the hidden-or-cursed test is the 22 Nov warning's: a category marked unidentified, `cursed`, or a weapon or
  // armour bonus below zero; a plain item, or one with a bonus above zero, may keep any id.
  it('applies to an unidentified category, a cursed item and a bonus below zero, and to nothing else', () => {
    const file = pack([
      { id: 'bronze-band', name: 'Bronze band', category: 'ring' },
      { id: 'sorrow-blade', name: 'Grey edge', category: 'weapon', cursed: true },
      { id: 'bent-spear', name: 'Spear', category: 'weapon', weapon: { magicBonus: -1 } },
      { id: 'rusted-coat', name: 'Coat', category: 'armour', armour: { magicBonus: -2 } },
      { id: 'fen-spear', name: 'Fen spear', category: 'weapon', weapon: { magicBonus: 1 } },
      { id: 'reed-cloak', name: 'Reed cloak', category: 'armour' },
    ]);
    const patterned = texts(file).map((t) => t.match(/^items: "([^"]+)": an item that starts unidentified or cursed takes/)?.[1]).filter(Boolean);
    expect(patterned).toEqual(['bronze-band', 'sorrow-blade', 'bent-spear', 'rusted-coat']);
  });

  // Purpose: a hidden item with no name is still scanned, its truth read from its id: its id warns on the pattern, and
  // a noticed that shares a word with the id warns too (review finding 6).
  it('scans a hidden item with no name, its truth from its id', () => {
    const found = texts(pack([{ id: 'reedwife-ring', category: 'ring', noticed: 'Cold; the reedwife sings in it.' }]));
    expect(found).toHaveLength(2);
    expect(found[0]).toContain('items: "reedwife-ring": an item that starts unidentified or cursed takes');
    expect(found[1]).toMatch(/^items: "reedwife-ring" starts unidentified or cursed, and its noticed shares "reedwife" with its truth;/);
  });

  // Purpose: a category whose id holds a leak word ("magic-misc") gives a neutral id the scan passes over, since the face
  // shows the category anyway.
  it('is quiet for "magic-misc-07"', () => {
    expect(hiddenScanFindings(pack([{ id: 'magic-misc-07', name: 'Lamp of the Reedwife', category: 'magic-misc', noticed: 'A magic glow, warm to the hand.' }]))).toEqual([]);
  });
});

describe('the scan of every field a player gets (A-D14)', () => {
  // Purpose: the scan reads the id, appearsAs, noticed, looks, and each fields label and value the item doesn't keep from
  // players, naming the field; a field kept from players (in gmOnly, by its label or as the whole fields block, or a
  // top-level one) is not scanned, nor a field labelled for a fact (Bonus), which is off the face until told.
  it('reads every shown field and passes over the hidden ones', () => {
    const found = texts(
      pack([
        reedwife({
          appearsAs: 'Bronze ring',
          noticed: 'Smells of the Reedwife’s pond.',
          looks: 'Reeds twist round it, like the Reedwife’s hair.',
          fields: { Maker: 'The Reedwife', Lore: 'Reedwife lore', Bonus: '+1' },
          gmOnly: ['fields.Lore'],
          properties: [{ name: 'Water-breathing' }],
        }),
      ]),
    );
    expect(found.map((t) => t.match(/and its (.+?) (?:shares|says)/)?.[1])).toEqual(['noticed', 'looks', 'field "Maker"']);
    expect(texts(pack([reedwife({ looks: 'The Reedwife’s band.', noticed: 'Reedwife.', fields: { Maker: 'The Reedwife' }, gmOnly: ['looks', 'noticed', 'fields'] })]))).toEqual([]);
  });

  // Purpose: the scan also reads every field of words the face keeps (#409): `blurb` (or its older `summary`), `tags`,
  // `weaponTags`, `charges.note` and `availability.note`, naming each; one the item keeps from players (gmOnly) is not
  // scanned.
  it('reads the blurb, summary, tags, weaponTags, charges note and availability note, and passes over a hidden one', () => {
    const found = texts(
      pack([
        reedwife({
          blurb: 'Breathe as the Reedwife does.',
          summary: 'Reedwife gift.',
          tags: ['Reedwife'],
          weaponTags: ['Enchanted'],
          charges: { initial: 3, note: 'One Reedwife wish each.' },
          availability: { note: 'Magical, and rare.' },
        }),
      ]),
    );
    expect(found.map((t) => t.match(/and its (.+?) (?:shares|says)/)?.[1])).toEqual(['blurb', 'summary', 'tags', 'weaponTags', 'charges.note', 'availability.note']);
    expect(texts(pack([reedwife({ blurb: 'Reedwife.', tags: ['Reedwife'], charges: { note: 'Reedwife.' }, gmOnly: ['blurb', 'tags', 'charges'] })]))).toEqual([]);
  });

  // Purpose: a hidden item's `replaces` is not scanned: the database keeps it off a player's copy while the item is hidden
  // (lb-28, #409), so an old id that names the truth draws no warning.
  it('passes over replaces, which never reaches a player while the item is hidden', () => {
    expect(texts(pack([reedwife({ replaces: ['ring-of-the-reedwife'] })]))).toEqual([]);
  });

  // Purpose: the truth is every fact the app keeps hidden on the item, not its name alone: a power's words reach the scan.
  it('reads the truth from every hidden fact, a power included', () => {
    const found = texts(pack([reedwife({ name: 'Fen ring', noticed: 'It hums under water.', properties: [{ name: 'Hums under water', note: 'warns of eels' }] })]));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('its noticed shares "hums", "under", "water" with its truth');
  });

  // Purpose: appearsAs is what the face is, so a word it shares with the truth is no leak, but a leak word in it is,
  // unless the category shows it anyway.
  it('warns on a leak word in appearsAs, and passes over its shared words', () => {
    expect(texts(pack([reedwife({ appearsAs: 'Reedwife ring' })]))).toEqual([]);
    const found = texts(pack([reedwife({ appearsAs: 'Cursed ring' })]));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('its appearsAs says "cursed", a conclusion');
  });

  // Purpose: a noticed holding "magical" warns, on the item and on a table row's, a hoard's and a held thing's
  // magicItem.noticed, each naming where it is; a word the face shows anyway (its appearsAs) is passed over.
  it('warns on "magical" in every noticed, and passes over a word the face shows', () => {
    const magicItem = { name: 'Fang of the Reedwife', text: 'It never rusts.', noticed: 'It feels magical.' };
    const file = pack([reedwife({ noticed: 'It feels magical.' }), { id: 'eel-hook', name: 'Eel hook', category: 'weapon' }], {
      locations: [{ id: 'reed-ford', name: 'Reed ford', treasure: [{ text: 'A green dagger', magicItem }] }],
      tables: [{ id: 'fen-finds', name: 'Fen finds', rows: [{ min: 1, max: 2, result: 'A dagger', treasure: [{ text: 'A green dagger', magicItem }] }] }],
      npcs: [{ id: 'old-harl', name: 'Old Harl', holds: [{ itemId: 'eel-hook', magicItem }] }],
    });
    expect(texts(file)).toEqual([
      'items: "ring-07" starts unidentified or cursed, and its noticed says "magical", a conclusion; players read it before a reveal, so say only what the senses tell (07 noticed).',
      'npcs: "old-harl": holds line 1: magicItem\'s noticed says "magical", a conclusion; players read it before a reveal, so say only what the senses tell (07 noticed).',
      'locations: "reed-ford": treasure 1: magicItem\'s noticed says "magical", a conclusion; players read it before a reveal, so say only what the senses tell (07 noticed).',
      'tables: "fen-finds", row 1: treasure 1: magicItem\'s noticed says "magical", a conclusion; players read it before a reveal, so say only what the senses tell (07 noticed).',
    ]);
    expect(texts(pack([{ id: 'magic-misc-03', name: 'Lamp', category: 'magic-misc', noticed: 'It feels magical.' }]))).toEqual([]);
    expect(texts(pack([reedwife({ appearsAs: 'Reedwife ring', noticed: 'The Reedwife ring is wet.' })]))).toEqual([]);
  });

  // Purpose: a held line naming a hidden item is read in that item's one scan (found by the one walk), with the item's
  // truth and the line's magic item's name, and named by its line; a held thing's plain name is its face.
  it('reads a held line naming a hidden item in that item’s scan, against the item’s truth', () => {
    const file = pack([reedwife(), { id: 'iron-key', name: 'Iron key' }], {
      npcs: [
        {
          id: 'mother-sedge',
          name: 'Mother Sedge',
          holds: [
            { itemId: 'ring-07', magicItem: { name: 'Ring of the Reedwife', text: 'Breathes water.', noticed: 'The Reedwife’s mark is on it.' } },
            { itemRef: 'fen-setting:iron-key', magicItem: { name: 'Key of the Drowned Door', text: 'Opens any door.', noticed: 'An iron key, cold and wet.' } },
          ],
        },
      ],
    });
    expect(texts(file)).toEqual(['npcs: "mother-sedge": holds line 1: magicItem\'s noticed shares "reedwife" with its truth; players read it before a reveal, so say only what the senses tell (07 noticed).']);
  });
});

describe('a face that is the true name (#2094, point 4)', () => {
  // Purpose: players read `appearsAs` before a reveal, so a face with the true name in it warns, in any case and among
  // other words, when that name says what the thing is ("Ring of the Reedwife", "Ring -1"); it is the only line.
  it('warns when the face gives the name away', () => {
    for (const [name, face] of [['Ring -1', 'Ring -1'], ['Ring −1', 'Ring −1'], ['Ring of reeds', 'ring of  reeds'], ['Ring of reeds', 'A dull Ring of reeds']]) {
      expect(texts(pack([{ id: 'ring-07', name, category: 'ring', appearsAs: face }]))).toEqual([
        `items: "ring-07" starts unidentified or cursed, and its appearsAs has its true name, "${name}"; players read it before a reveal, so say only what the senses tell (07 noticed).`,
      ]);
    }
  });

  // Purpose: a face with the name's "+1" is said by the older scan alone, not a second time.
  it('says a "+1" on the face once', () => {
    expect(texts(pack([{ id: 'ring-07', name: 'Ring +1', category: 'ring', appearsAs: 'Ring +1' }]))).toHaveLength(1);
  });

  // Purpose: a plain name that only says what one sees may be the face, and another face is quiet.
  it('is quiet for a plain name and for another face', () => {
    for (const [name, face] of [['Black iron ring', 'Black iron ring'], ['Ring of reeds', 'A green band']]) {
      expect(texts(pack([{ id: 'ring-07', name, category: 'ring', appearsAs: face }])).filter((t) => t.includes('true name'))).toEqual([]);
    }
  });
});

describe('said once, and never an error', () => {
  // Purpose: through `npm run pack:check`, each scan warning is printed once (the old id-only warning and the additions'
  // leak note are gone), and warnings alone leave the exit code at 0.
  it('prints each warning once and exits 0', () => {
    const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'g07-format.fixture.json'), 'utf8'));
    const magicItem = { name: 'Fang of the Reedwife', text: 'It never rusts.', noticed: 'It feels magical.' };
    const file = {
      format: fixture.format,
      formatVersion: fixture.formatVersion,
      ...pack([reedwife({ id: 'ring-of-the-reedwife', noticed: 'It feels magical.' })], {
        locations: [{ id: 'reed-ford', name: 'Reed ford', treasure: [{ text: 'A green dagger', magicItem }] }],
      }),
      meta: { ...fixture.meta, name: 'Fen sample' },
    };
    expect(ruledFieldNotes(file).filter((n) => /reedwife|magical/i.test(n))).toHaveLength(4);
    const dir = mkdtempSync(join(tmpdir(), 'pack-hidden-'));
    try {
      const path = join(dir, 'fen.pack.json');
      writeFileSync(path, JSON.stringify(file));
      const run = spawnSync(process.execPath, [join(import.meta.dirname, 'check-pack.mjs'), path], { encoding: 'utf8' });
      const lines = run.stdout.split('\n');
      const count = (pattern) => lines.filter((line) => pattern.test(line)).length;
      expect(count(/neutral id, "ring-<nn>"/)).toBe(1);
      expect(count(/its id shares "reedwife"/)).toBe(1);
      expect(count(/its noticed says "magical"/)).toBe(1);
      expect(count(/treasure 1: magicItem's noticed says "magical"/)).toBe(1);
      expect(count(/leak:/)).toBe(0);
      expect(run.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30000);
});
