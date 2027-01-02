// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19): what a person carries, read from her pack's `holds` and the
// GM's log (dg-12: never stored). Seam 1, pure functions. Invented names only (Mother Sedge, Wren, The Customs Shed).
//   Purpose:
//   1. A `holds` line is read as written: its item (`itemId`, or `itemRef` with its pack dropped), `qty` 1 when left
//      out or not a whole number of 1 or more, and its note; an item no attached pack has is counted, never named.
//   2. The person is found by her id, her own pack first; an `itemId` in her pack only, an `itemRef` in her pack first,
//      then in the packs' order.
//   3. Held or sent, from the GM's log at every place: the latest send of a key wins, a send taken back marks nothing.
//   4. The words: her rows as her sheet names them, a sent row, "Sent before", the toast and the missing line.
//   5. Piece Q (#228; dgc-6, dgc-14, sb4-11 to sb4-13): the pack's capitals kept in her rows and Take it back's
//      toast (a name the pack writes in lower case stays so); her name, not "she", in the missing line (one and many)
//      and the failed-read line, a long name kept whole; a thing sent at another place says where on its own sheet.
import { describe, expect, it } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import { goneUnits, heldOfKey, liveSends, sentHeld } from './findSend.ts';
import { heldTreasureOf } from './heldTreasure.ts';
import { leftOf } from './hoardUnits.ts';
import { heldAllSentWords, heldCoinSentWords, heldCount, heldGivable, heldGiveTitle, heldSendAllWords, heldSendOf } from './personGive.ts';
import {
  carriesAnything,
  carriesUnreadWords,
  heldCoinWords,
  heldSentWords,
  heldStates,
  heldTakenBackWords,
  heldThingWords,
  heldWorthWords,
  missingWords,
  personHolds,
  personOf,
  sentBeforeWords,
  sentHereWords,
  sentThereWords,
  withPartSends,
  worthWords,
  type HeldState,
  type HoldsEntry,
} from './personHolds.ts';

const ADV = 'pack-adventure';
const RULES = 'pack-rules';
const item = (packId: string, id: string, name: string): HoldsEntry => ({ packId, kind: 'item', packEntryId: id, name, data: {}, entryId: `lib-${packId}-${id}` });
const sedge = (holds: unknown, packId = ADV): HoldsEntry => ({ packId, kind: 'npc', packEntryId: 'mother-sedge', name: 'Mother Sedge', data: { holds } });
const ENTRIES: HoldsEntry[] = [
  item(ADV, 'wardens-lantern', 'Warden’s lantern'),
  item(ADV, 'iron-key', 'Iron key'),
  item(RULES, 'oil-flask', 'Oil flask'),
  item(RULES, 'iron-key', 'Iron key (rules)'),
];
const ORDER = [ADV, RULES];
/** Her rows as her sheet words them: a thing she has by its name and count, a sent one with where it went. */
const rowWords = (states: readonly HeldState[], nameOf: (id: string) => string): string[] =>
  states.map((s) => (s.sent ? `${heldThingWords(s)}: ${sentHereWords(s.sent.to, nameOf)}` : heldThingWords(s)));
const nameOf = (id: string) => (id === 'actor-wren' ? 'Wren' : 'someone');

describe('1. reading a person’s holds (dg-10, dg-15)', () => {
  // Purpose: each line keeps its item, its count (1 when left out) and the book's note; an itemRef loses its pack.
  it('reads each line as written, an itemRef by its bare id and a left-out qty as 1', () => {
    const holds = personHolds(
      sedge([
        { itemId: 'wardens-lantern', note: 'A lantern on a pole' },
        { itemRef: 'river-rules:oil-flask', qty: 999, note: 'In a crate under the desk' },
      ]),
      ENTRIES,
      ORDER,
    );
    expect(holds).toEqual({
      personId: 'mother-sedge',
      things: [
        { key: 'held:mother-sedge:wardens-lantern', itemId: 'wardens-lantern', name: 'Warden’s lantern', qty: 1, note: 'A lantern on a pole', libraryEntryId: `lib-${ADV}-wardens-lantern` },
        { key: 'held:mother-sedge:oil-flask', itemId: 'oil-flask', name: 'Oil flask', qty: 999, note: 'In a crate under the desk', libraryEntryId: `lib-${RULES}-oil-flask` },
      ],
      treasure: [],
      missing: 0,
    });
  });

  // Purpose: a qty that isn't a whole number of 1 or more reads as 1 (the checker warns on it), never 0 or a fraction.
  it('reads a qty that is not a whole number of 1 or more as 1', () => {
    const holds = personHolds(sedge([{ itemId: 'iron-key', qty: 0 }, { itemId: 'wardens-lantern', qty: 2.5 }]), ENTRIES, ORDER);
    expect(holds?.things.map((t) => t.qty)).toEqual([1, 1]);
  });

  // Purpose: an item no attached pack has is counted, not named (finding 6), and so is a line with no usable id.
  it('counts an item no attached pack has, and a line with no item, without naming either', () => {
    const holds = personHolds(sedge([{ itemId: 'iron-key' }, { itemId: 'mf-moon-bell' }, { note: 'no item' }, 'a bare string']), ENTRIES, ORDER);
    expect(holds?.things.map((t) => t.itemId)).toEqual(['iron-key']);
    expect(holds?.missing).toBe(3);
    expect(JSON.stringify(holds)).not.toContain('mf-moon-bell');
  });

  // Purpose: a person with no holds, or an empty list, carries nothing: her piece stays as today.
  it('gives nothing for a person who holds nothing', () => {
    expect(personHolds(sedge(undefined), ENTRIES, ORDER)).toBeNull();
    expect(personHolds(sedge([]), ENTRIES, ORDER)).toBeNull();
    expect(personHolds(sedge('a lantern'), ENTRIES, ORDER)).toBeNull();
  });

  // Purpose: the same item listed twice on one person, with nothing of its own on either line but a note, is one thing
  // (one key), the first line kept.
  it('keeps one row for an item listed twice on her', () => {
    const holds = personHolds(sedge([{ itemId: 'iron-key', note: 'At her neck' }, { itemId: 'iron-key', note: 'Again' }]), ENTRIES, ORDER);
    expect(holds?.things.map((t) => t.note)).toEqual(['At her neck']);
  });

  // Purpose (#2097): two magic things on one listed item are two rows, each with its own words, magic item and count. The
  // first keeps the key an only line has, so what was given before still reads as given; the second's names its place.
  it('keeps both of two magic things on one listed item', () => {
    const green = { itemId: 'iron-key', text: 'Green glass key', qty: 2, magicItem: { name: 'Key of the Slate Mere', text: 'It opens water.' } };
    const bone = { itemId: 'iron-key', text: 'Bone key', magicItem: { name: 'Heron’s Bill', text: 'It opens reeds.' } };
    const holds = personHolds(sedge([{ itemId: 'wardens-lantern' }, green, bone]), ENTRIES, ORDER);
    expect(holds?.things.slice(1).map((t) => [t.key, t.name, t.bookName, t.qty, t.magic?.name])).toEqual([
      ['held:mother-sedge:iron-key', 'Green glass key', 'Green glass key', 2, 'Key of the Slate Mere'],
      ['held:mother-sedge:holds-3', 'Bone key', 'Bone key', 1, 'Heron’s Bill'],
    ]);
    expect(holds?.missing).toBe(0);
    expect(personHolds(sedge([bone]), ENTRIES, ORDER)?.things[0]?.key).toBe('held:mother-sedge:iron-key');
  });

  // Purpose (#2097): a plain line and a magic one on the same item are two things, whichever comes first, and so is each
  // line with words or a count of its own; a plain line that repeats a plain one is not, wherever it stands.
  it('drops only a plain line that repeats a plain one', () => {
    const plain = { itemId: 'iron-key' };
    const magic = { ...plain, magicItem: { name: 'Heron’s Bill', text: 'It opens reeds.' } };
    const keysOf = (...lines: unknown[]) => personHolds(sedge(lines), ENTRIES, ORDER)?.things.map((t) => heldOfKey(t.key)?.itemId);
    expect(keysOf(plain, magic)).toEqual(['iron-key', 'holds-2']);
    expect(keysOf(magic, plain)).toEqual(['iron-key', 'holds-2']);
    expect(keysOf(magic, plain, plain)).toEqual(['iron-key', 'holds-2']);
    // One is what a line without a count says.
    expect(keysOf(plain, { ...plain, qty: 1 }, { ...plain, qty: 1 })).toEqual(['iron-key']);
    expect(keysOf(plain, { ...plain, qty: 3 }, { ...plain, units: 5 }, { ...plain, text: 'A key on a string' })).toEqual(['iron-key', 'holds-2', 'holds-3', 'holds-4']);
  });
});

describe('1c. coin and a priced lump she carries (AS-T4, G-290; EB1, #798)', () => {
  // Purpose: a held line in the hoard's shape reads as coin (it gives `coins`) or a priced lump (a `value`, no `coins`),
  // each with a stable id from the pack (its place in her list) and a held key that names it; neither is counted
  // missing, and the things beside them read as before.
  it('reads coin and a priced lump, never as missing', () => {
    const holds = personHolds(
      sedge([
        { text: 'A purse of herons', coins: { heron: 240 }, note: 'In a purse at her belt' },
        { itemId: 'iron-key' },
        { text: 'A string of rings', value: { heron: 160 } },
        { text: 'A strongbox of herons and some rings', coins: { heron: 999_999 }, value: { heron: 400 }, valueOf: 'lot' },
      ]),
      ENTRIES,
      ORDER,
    );
    expect(holds?.missing).toBe(0);
    expect(holds?.things.map((t) => t.itemId)).toEqual(['iron-key']);
    expect(holds?.treasure).toEqual([
      { kind: 'coin', key: 'held:mother-sedge:holds-1', lineId: 'holds-1', text: 'A purse of herons', note: 'In a purse at her belt', coins: { heron: 240 }, worth: null },
      { kind: 'lump', key: 'held:mother-sedge:holds-3', lineId: 'holds-3', text: 'A string of rings', note: null, coins: null, worth: { heron: 160 } },
      { kind: 'coin', key: 'held:mother-sedge:holds-4', lineId: 'holds-4', text: 'A strongbox of herons and some rings', note: null, coins: { heron: 999_999 }, worth: { heron: 400 } },
    ]);
  });

  // Purpose: 0 herons is still coin; an amount that isn't a whole number is left out, never rounded (hard rule 8); a
  // line naming an item is a thing even with coins beside it; words alone, with no coins and no value, are a thing by
  // those words, with no worth.
  it('keeps 0, leaves out a broken amount, and reads words alone as a thing with no worth', () => {
    const holds = personHolds(
      sedge([{ coins: { heron: 0, gull: 2.5 } }, { itemId: 'iron-key', coins: { heron: 5 } }, { text: 'A lock of hair' }]),
      ENTRIES,
      ORDER,
    );
    expect(holds?.treasure).toEqual([
      { kind: 'coin', key: 'held:mother-sedge:holds-1', lineId: 'holds-1', text: '', note: null, coins: { heron: 0 }, worth: null },
      { kind: 'lump', key: 'held:mother-sedge:holds-3', lineId: 'holds-3', text: 'A lock of hair', note: null, coins: null, worth: null },
    ]);
    expect(holds?.things.map((t) => t.itemId)).toEqual(['iron-key']);
    expect(holds?.missing).toBe(0);
  });

  // Purpose: the held key names her coin the way the log names a held thing, so a send of it (EB4) marks that line.
  it('gives each coin line a held key the log can read', () => {
    expect(heldOfKey(heldTreasureOf({ coins: { heron: 1 } }, 6, 'mother-sedge')!.key)).toEqual({ personId: 'mother-sedge', itemId: 'holds-7' });
    expect(heldTreasureOf({ itemRef: 'fen-rules:oil-flask', value: { heron: 1 } }, 0, 'mother-sedge')).toBeNull();
  });
});

describe('1b. a held thing keeps its hidden part (F1’s rest, #308)', () => {
  // Purpose: a guard's held keys keep the treasure row's hidden part: the magic item's real name, what it does and what
  // the senses tell, as a place's treasure entry gives them; a line without one has none.
  it('keeps the magic item’s truth on a held thing, and none on a plain one', () => {
    const truth = { name: 'Keys of the Drowned Door', text: 'Made by the lock-witch of the quay; they open any door under water.', noticed: 'Cold, and they drip though they are dry.', source: 'p. 9' };
    const holds = personHolds(sedge([{ itemId: 'iron-key', qty: 2, note: 'On the guard’s belt', magicItem: truth }, { itemId: 'wardens-lantern' }]), ENTRIES, ORDER);
    expect(holds?.things[0]).toMatchObject({ itemId: 'iron-key', qty: 2, magic: { name: truth.name, text: truth.text, noticed: truth.noticed } });
    expect(JSON.stringify(holds)).not.toContain('p. 9');
    expect(holds?.things[1]).not.toHaveProperty('magic');
  });

  // Purpose: a magic item missing its name or its words makes no truth, as on a place's treasure entry (p2p-29).
  it('keeps no truth from a magic item missing its name or its words', () => {
    const holds = personHolds(sedge([{ itemId: 'iron-key', magicItem: { name: 'Keys of the Drowned Door' } }, { itemId: 'wardens-lantern', magicItem: 'cursed' }]), ENTRIES, ORDER);
    expect(holds?.things.map((t) => t.magic)).toEqual([undefined, undefined]);
  });
});

describe('2. finding her and her things', () => {
  // Purpose: the person is found by her id in her own pack first; an item in her pack first, then in the packs' order.
  it('finds her in the place’s pack first, and an item in her pack before the others', () => {
    const other = { ...sedge([{ itemId: 'wardens-lantern' }], RULES), name: 'Another Sedge' };
    const found = personOf([other, sedge([{ itemId: 'iron-key' }]), ...ENTRIES], 'mother-sedge', ORDER, ADV);
    expect(found?.name).toBe('Mother Sedge');
    expect(personOf(ENTRIES, 'mother-sedge', ORDER, ADV)).toBeNull();
    // Her pack's iron key, not the rules pack's, though both are attached.
    expect(personHolds(found!, ENTRIES, ORDER)?.things[0]?.name).toBe('Iron key');
  });

  // Purpose (#2114): the order in which a person is looked for is the database's (private.magic_key). Each line here is a
  // case where one rule and the next one give different people.
  it('finds a person as the database does: the place’s own pack, then the id of now, then the packs’ order', () => {
    const named = (packId: string, id: string, ...old: string[]): HoldsEntry => ({ packId, kind: 'npc', packEntryId: id, name: `${id} of ${packId}`, data: { replaces: old } });
    const find = (people: HoldsEntry[], place: string | null) => personOf(people, 'old-sedge', ['fen', 'moss', 'reed'], place)?.name ?? null;
    const people = [named('fen', 'fen-sedge', 'old-sedge'), named('moss', 'old-sedge'), named('reed', 'reed-sedge', 'old-sedge')];
    // The place's own pack has them under an old id, another pack under the id of now.
    expect(find(people, 'reed')).toBe('reed-sedge of reed');
    // No place, or a place whose pack does not have them: the id of now, though a pack above has the old one.
    expect(find(people, null)).toBe('old-sedge of moss');
    expect(find(people, 'heron')).toBe('old-sedge of moss');
    // Two packs, two people, each by the old id: the pack on top, unless the place's own is the other.
    const byOld = [people[2]!, people[0]!];
    expect(find(byOld, null)).toBe('fen-sedge of fen');
    expect(find(byOld, 'reed')).toBe('reed-sedge of reed');
    // Two people of one pack claim the id: nobody's there, so the next pack's person is found.
    const twice = [named('fen', 'a-sedge', 'old-sedge'), named('fen', 'b-sedge', 'old-sedge')];
    expect(find(twice, 'fen')).toBeNull();
    expect(find([...twice, people[2]!], null)).toBe('reed-sedge of reed');
  });

  // Purpose (#197's review P5): an `itemId` names an item of her own pack only (piece F); one in another attached pack is
  // counted as not in her packs, while an `itemRef` still finds it there.
  it('finds an itemId in her own pack only, and an itemRef in the packs’ order', () => {
    const holds = personHolds(sedge([{ itemId: 'oil-flask' }, { itemRef: 'river-rules:oil-flask' }]), ENTRIES, ORDER);
    expect(holds?.things.map((t) => t.libraryEntryId)).toEqual([`lib-${RULES}-oil-flask`]);
    expect(holds?.missing).toBe(1);
  });
});

describe('3. held or sent, from the GM’s log (dg-12)', () => {
  const send = (id: string, to: string | null, placeId: string, key: string): LogEvent => ({
    id, seq: Number(id.replace(/\D/g, '')), type: 'find.give', level: 'simple', actorUserId: 'gm', targetTable: 'places', targetId: placeId, before: null, after: {}, fiat: false,
    reason: JSON.stringify({ find: { to, placeId, rows: [key] } }), revertsEventId: null, requestId: `r-${id}`, createdAt: '2026-11-28T10:00:00Z',
  });
  const undo = (id: string, of: string): LogEvent => ({ ...send(id, null, 'shed', 'x'), type: 'find.undo', reason: null, revertsEventId: of });
  const holds = personHolds(sedge([{ itemId: 'wardens-lantern' }, { itemId: 'iron-key' }]), ENTRIES, ORDER)!;

  // Purpose: a send at any place marks the thing sent; the latest send wins; a send taken back marks nothing.
  it('marks a thing sent wherever it was sent, the latest send winning, a taken-back send marking nothing', () => {
    const events = [
      send('e1', 'actor-wren', 'shed', 'held:mother-sedge:wardens-lantern'),
      send('e2', null, 'watch-house', 'held:mother-sedge:iron-key'),
      undo('e3', 'e2'),
      send('e4', 'actor-ash', 'watch-house', 'held:mother-sedge:wardens-lantern'),
    ];
    const states = heldStates(holds, sentHeld(events));
    expect(states.map((s) => [s.itemId, s.sent?.to ?? 'held', s.sent?.placeId ?? null])).toEqual([
      ['wardens-lantern', 'actor-ash', 'watch-house'],
      ['iron-key', 'held', null],
    ]);
  });

  // Purpose: another person's send of the same item doesn't mark hers (the key names the person).
  it('leaves her thing held when someone else gave the same item', () => {
    const states = heldStates(holds, sentHeld([send('e1', 'actor-wren', 'shed', 'held:old-harl:iron-key')]));
    expect(states.every((s) => s.sent === null)).toBe(true);
  });

  // Purpose (#2191): a stack sent in parts, its rest given away or destroyed, has a line for each part, each with its own
  // count and its own send to take back; one part sent and the rest gone says that part's count, not the whole stack's.
  // Sent whole, or by an older send with no count, it keeps its one line.
  it('gives each part sent its own line once the rest of the stack is gone', () => {
    const FLASK = 'held:mother-sedge:oil-flask';
    const flasks = personHolds(sedge([{ itemRef: 'river-rules:oil-flask', qty: 5 }]), ENTRIES, ORDER)!;
    const part = (id: string, to: string, qty: number): LogEvent => ({ ...send(id, to, 'shed', FLASK), after: { rows: [FLASK], units: [{ key: FLASK, qty, of: 5 }] } });
    const lines = (events: LogEvent[], gone: number) => {
      const units = gone > 0 ? [{ placeId: 'shed', key: FLASK, qty: gone, of: 5 }] : [];
      return withPartSends(heldStates(flasks, sentHeld(events), [], leftOf(goneUnits(events, units, 'shed'))), liveSends(events)).map((s) => [heldThingWords(s), s.sent?.to, s.sent?.eventId]);
    };
    expect(lines([part('e1', 'actor-wren', 2), part('e2', 'actor-ash', 1)], 2)).toEqual([['Oil flask ×2', 'actor-wren', 'e1'], ['Oil flask', 'actor-ash', 'e2']]);
    expect(lines([part('e1', 'actor-wren', 2)], 3)).toEqual([['Oil flask ×2', 'actor-wren', 'e1']]);
    expect(lines([part('e1', 'actor-wren', 5)], 0)).toEqual([['Oil flask ×5', 'actor-wren', 'e1']]);
    expect(lines([send('e1', 'actor-wren', 'shed', FLASK)], 0)).toEqual([['Oil flask ×5', 'actor-wren', 'e1']]);
  });
});

describe('4. the words (page 50)', () => {
  const holds = personHolds(sedge([{ itemId: 'wardens-lantern' }, { itemId: 'iron-key' }]), ENTRIES, ORDER)!;
  const sentTo = (to: string | null) => ({ to, placeId: 'shed', eventId: 'e1', seq: 1 });

  // Purpose: her rows list what she holds, in the pack's order; a thing sent says where it went; so do all when all went.
  it('says her rows with nothing sent, one sent and all sent', () => {
    expect(rowWords(heldStates(holds, new Map()), nameOf)).toEqual(['Warden’s lantern', 'Iron key']);
    expect(rowWords(heldStates(holds, new Map([['held:mother-sedge:wardens-lantern', sentTo('actor-wren')]])), nameOf)).toEqual(['Warden’s lantern: Sent to Wren.', 'Iron key']);
    const all = new Map([
      ['held:mother-sedge:wardens-lantern', sentTo('actor-wren')],
      ['held:mother-sedge:iron-key', sentTo(null)],
    ]);
    expect(rowWords(heldStates(holds, all), nameOf)).toEqual(['Warden’s lantern: Sent to Wren.', 'Iron key: Sent to the party stash.']);
  });

  // Purpose: a count reads "×999" on its row, as the pack counts it and as it stands now.
  it('names a count with ×', () => {
    const many = personHolds(sedge([{ itemRef: 'river-rules:oil-flask', qty: 999 }]), ENTRIES, ORDER)!;
    expect(heldThingWords(many.things[0]!)).toBe('Oil flask ×999');
    expect(rowWords(heldStates(many, new Map()), nameOf)).toEqual(['Oil flask ×999']);
  });

  // Purpose: a sent row says where it went; a send at another place says where and to whom under "Sent before".
  it('says where a thing went, here and at another place', () => {
    expect(sentHereWords('actor-wren', nameOf)).toBe('Sent to Wren.');
    expect(sentHereWords(null, nameOf)).toBe('Sent to the party stash.');
    expect(sentBeforeWords(holds.things[0]!, 'actor-wren', nameOf, '4. The Customs Shed')).toBe('Sent before: Warden’s lantern, to Wren, at 4. The Customs Shed.');
    expect(sentBeforeWords(holds.things[1]!, null, nameOf, null)).toBe('Sent before: Iron key, to the party stash.');
  });

  // Purpose: the toast after a send, and after Take it back, name the thing and who has it.
  it('says the send’s toast and Take it back’s toast', () => {
    expect(heldSentWords(holds.things[0]!, 'actor-wren', nameOf)).toBe('Warden’s lantern sent to Wren.');
    expect(heldSentWords(holds.things[1]!, null, nameOf)).toBe('Iron key sent to the party stash.');
    expect(heldTakenBackWords(holds.things[0]!, 'actor-wren', nameOf)).toBe('Taken back from Wren: Warden’s lantern.');
  });

  // Purpose: a thing not in the packs is a quiet line with no id (finding 6); two or more are counted.
  it('says how many things are not in the packs, with no id', () => {
    expect(missingWords(1, 'Mother Sedge')).toBe('One thing Mother Sedge carries isn’t in your packs.');
    expect(missingWords(3, 'Mother Sedge')).toBe('3 things Mother Sedge carries aren’t in your packs.');
    expect(missingWords(0, 'Mother Sedge')).toBeNull();
  });
});

describe('5. piece Q: capitals, her name, where it went (#228)', () => {
  const LONG = 'Mother Sedge, Keeper of the Nine Drowned Lanterns of Saltwick Quay';
  const lower: HoldsEntry[] = [...ENTRIES, item(ADV, 'reed-pipe', 'reed pipe')];
  const holds = personHolds(sedge([{ itemId: 'wardens-lantern' }, { itemId: 'reed-pipe' }, { itemId: 'iron-key', qty: 999 }]), lower, ORDER)!;

  // Purpose (dgc-6): her rows keep each name as the pack writes it: a capital stays a capital, and a name the pack writes
  // in lower case stays in lower case, a count ×999 with it.
  it('keeps the pack’s capitals in her rows, and a lower-case name as written', () => {
    expect(rowWords(heldStates(holds, new Map()), nameOf)).toEqual(['Warden’s lantern', 'reed pipe', 'Iron key ×999']);
  });

  // Purpose (sb4-12): Take it back's toast keeps the pack's capitals, and a lower-case name stays so.
  it('keeps the pack’s capitals in Take it back’s toast', () => {
    expect(heldTakenBackWords(holds.things[0]!, 'actor-wren', nameOf)).toBe('Taken back from Wren: Warden’s lantern.');
    expect(heldTakenBackWords(holds.things[1]!, null, nameOf)).toBe('Taken back from the party stash: reed pipe.');
    expect(heldTakenBackWords(holds.things[2]!, 'actor-wren', nameOf)).toBe('Taken back from Wren: Iron key ×999.');
  });

  // Purpose (dgc-14, sb4-11): the missing line and the failed-read line name her, a long name whole, never "she".
  it('names her in the missing line and the failed-read line', () => {
    expect(carriesUnreadWords('Mother Sedge')).toBe("Couldn't read what Mother Sedge carries. Check your connection and try again.");
    expect(carriesUnreadWords(LONG)).toBe(`Couldn't read what ${LONG} carries. Check your connection and try again.`);
    expect(missingWords(1, LONG)).toBe(`One thing ${LONG} carries isn’t in your packs.`);
    expect(missingWords(999, LONG)).toBe(`999 things ${LONG} carries aren’t in your packs.`);
    for (const line of [carriesUnreadWords(LONG), missingWords(1, LONG), missingWords(2, LONG)]) expect(line).not.toMatch(/\bshe\b/);
  });

  // Purpose (sb4-13): a thing sent at another place says on its own sheet where it went, the place and the turn; with no
  // turn to name, or a place that couldn't be read, the line keeps what it has.
  it('says where a thing sent at another place went, on its own sheet', () => {
    expect(sentThereWords('actor-wren', nameOf, '4. The Customs Shed', 'turn 3')).toBe('Sent to Wren at 4. The Customs Shed, turn 3.');
    expect(sentThereWords('actor-wren', nameOf, '4. The Customs Shed', null)).toBe('Sent to Wren at 4. The Customs Shed.');
    expect(sentThereWords('actor-wren', nameOf, null, 'turn 3')).toBe('Sent to Wren, turn 3.');
    expect(sentThereWords(null, nameOf, '4. The Customs Shed', 'turn 3')).toBe('Sent to the party stash at 4. The Customs Shed, turn 3.');
  });
});

// Spec setting-format A-D12, ticket #365: a `holds` line naming an item's old id (the item's `replaces`) carries the
// renamed item, resolved through `resolveReplaced` after the line's own lookup fails. An `itemId` stays in her own pack
// (piece F); an `itemRef` searches her pack, then the packs' order. The held key keeps the line's id as written, so a
// send logged before the rename still marks the thing.
describe('a holds line naming an old id', () => {
  const lantern = (packId: string): HoldsEntry => ({ packId, kind: 'item', packEntryId: 'lantern-07', name: 'Drowned lantern', data: { replaces: ['lantern-of-the-drowned'] }, entryId: `lib-${packId}-lantern-07` });

  // Purpose: Mother Sedge's itemRef naming the setting's old "lantern-of-the-drowned" carries "lantern-07", and the
  // GM's missing line no longer counts it.
  it('an itemRef carries the renamed item', () => {
    const held = personHolds(sedge([{ itemRef: 'pack-rules:lantern-of-the-drowned' }]), [...ENTRIES, lantern(RULES)], [ADV, RULES])!;
    expect(held.things.map((t) => [t.name, t.libraryEntryId, t.key])).toEqual([['Drowned lantern', 'lib-pack-rules-lantern-07', 'held:mother-sedge:lantern-of-the-drowned']]);
    expect(held.missing).toBe(0);
    expect(missingWords(held.missing, 'Mother Sedge')).toBeNull();
  });

  // Purpose: an itemId naming an old id carries the renamed item of her own pack.
  it('an itemId carries the renamed item of her own pack', () => {
    const held = personHolds(sedge([{ itemId: 'lantern-of-the-drowned' }]), [...ENTRIES, lantern(ADV)], [ADV, RULES])!;
    expect(held.things.map((t) => t.name)).toEqual(['Drowned lantern']);
    expect(held.missing).toBe(0);
  });

  // Purpose: an itemId stays in her own pack (piece F): another pack's renamed item is not hers, so it is still missing.
  it('an itemId never reaches another pack', () => {
    const held = personHolds(sedge([{ itemId: 'lantern-of-the-drowned' }]), [...ENTRIES, lantern(RULES)], [ADV, RULES])!;
    expect(held.things).toEqual([]);
    expect(held.missing).toBe(1);
  });

  // Purpose: a line whose id an item still has finds that item, never the renamed one.
  it('the item with the id itself wins', () => {
    const old: HoldsEntry = { packId: RULES, kind: 'item', packEntryId: 'lantern-of-the-drowned', name: 'Old lantern', data: {}, entryId: 'lib-old' };
    const held = personHolds(sedge([{ itemRef: 'lantern-of-the-drowned' }]), [...ENTRIES, lantern(RULES), old], [ADV, RULES])!;
    expect(held.things.map((t) => t.name)).toEqual(['Old lantern']);
  });
});

describe('6. her coin and priced lumps as rows of her sheet (EB4, #801; sdq-1, sdq-4)', () => {
  const HERONS = [{ key: 'heron', label: 'herons' }];
  const holds = () =>
    personHolds(
      sedge([
        { itemId: 'wardens-lantern', note: 'A lantern on a pole' },
        { itemId: 'iron-key', note: 'On a cord at her neck' },
        { text: '240 herons', coins: { heron: 240 }, note: 'In a purse at her belt' },
        { text: 'A string of rings', value: { heron: 160 }, note: 'Wound round her wrist' },
      ]),
      ENTRIES,
      ORDER,
    )!;
  const sentTo = (to: string | null, seq = 1) => ({ to, placeId: 'shed', eventId: `e${seq}`, seq });

  // Purpose: her things first, then her coin and her lump, each a row: coin named in the setting's coin words, the lump
  // by its words with its worth kept for the GM; only the setting's coins are sent.
  it('lists her coin and her lump as rows after her things', () => {
    const rows = heldStates(holds(), new Map(), HERONS);
    expect(rows.map((r) => [r.name, r.treasure ?? 'thing', r.note])).toEqual([
      ['Warden’s lantern', 'thing', 'A lantern on a pole'],
      ['Iron key', 'thing', 'On a cord at her neck'],
      ['240 herons', 'coin', 'In a purse at her belt'],
      ['A string of rings', 'lump', 'Wound round her wrist'],
    ]);
    expect(rows[2]).toMatchObject({ key: 'held:mother-sedge:holds-3', qty: 1, libraryEntryId: null, coins: { heron: 240 }, sent: null });
    expect(rows[3]).toMatchObject({ key: 'held:mother-sedge:holds-4', worth: { heron: 160 }, sent: null });
    expect(carriesAnything(holds())).toBe(true);
  });

  // Purpose (sdq-1): sent coin leaves her list, here and from "Sent before"; a sent lump stays, marked where it went.
  it('drops coin once sent and keeps a sent lump', () => {
    const sent = new Map([
      ['held:mother-sedge:holds-3', sentTo(null, 1)],
      ['held:mother-sedge:holds-4', sentTo('actor-wren', 2)],
    ]);
    const rows = heldStates(holds(), sent, HERONS);
    expect(rows.map((r) => r.name)).toEqual(['Warden’s lantern', 'Iron key', 'A string of rings']);
    expect(rows[2]!.sent).toEqual(sentTo('actor-wren', 2));
  });

  // Purpose (74-C3): her rows name the coin until it is sent, then have no row for it, while a sent lump stays as sent;
  // coin that was all she carried, once sent, leaves no row.
  it('names coin in her rows until it is sent', () => {
    expect(rowWords(heldStates(holds(), new Map(), HERONS), nameOf)).toEqual(['Warden’s lantern', 'Iron key', '240 herons', 'A string of rings']);
    const sent = new Map([['held:mother-sedge:holds-3', sentTo(null)]]);
    expect(rowWords(heldStates(holds(), sent, HERONS), nameOf)).toEqual(['Warden’s lantern', 'Iron key', 'A string of rings']);
    const lumpSent = new Map([['held:mother-sedge:holds-4', sentTo('actor-wren')]]);
    expect(rowWords(heldStates(holds(), lumpSent, HERONS), nameOf)).toEqual(['Warden’s lantern', 'Iron key', '240 herons', 'A string of rings: Sent to Wren.']);
    const onlyCoin = personHolds(sedge([{ coins: { heron: 240 } }]), ENTRIES, ORDER)!;
    const gone = new Map([['held:mother-sedge:holds-1', sentTo(null)]]);
    expect(heldStates(onlyCoin, gone, HERONS)).toEqual([]);
  });

  // Purpose (#1672): with part of a row gone, her row counts what is left and stays hers to give; the last of it given
  // outside the party (no send names it), the row leaves her list; the last of it sent, the row says where it went.
  it('counts what is left of a row, and drops one that left the party’s hands', () => {
    const rows = (gone: Record<string, number>, sent = new Map<string, ReturnType<typeof sentTo>>()) =>
      heldStates(holds(), sent, HERONS, leftOf({ units: new Map(Object.entries(gone)), whole: new Set() }));
    const coin = rows({ 'held:mother-sedge:holds-3:heron': 40 })[2]!;
    expect([coin.name, heldCount(coin), heldGiveTitle(coin, 12, HERONS), heldGiveTitle(coin, 200, HERONS)]).toEqual(['200 herons', 200, 'Give 12 herons', 'Give 200 herons']);
    expect(rows({ 'held:mother-sedge:iron-key': 1 }).map((r) => r.name)).toEqual(['Warden’s lantern', '240 herons', 'A string of rings']);
    const key = rows({ 'held:mother-sedge:iron-key': 1 }, new Map([['held:mother-sedge:iron-key', sentTo('actor-wren')]]))[1]!;
    expect([key.name, key.sent?.to]).toEqual(['Iron key', 'actor-wren']);
    expect(heldStates(holds(), new Map(), HERONS).map((r) => heldGiveTitle(r, 1, HERONS)).filter((_, n) => n !== 2)).toEqual(['Give the Warden’s lantern', 'Give the Iron key', 'Give a string of rings']);
  });

  const lineOf = (line: Record<string, unknown>, gone = 0) =>
    heldStates(personHolds(sedge([line]), ENTRIES, ORDER)!, new Map(), HERONS, leftOf({ units: new Map([['held:mother-sedge:holds-1', gone]]), whole: new Set() }))[0]!;

  // Purpose: a line of words with a `qty` is that many things: her row counts them, the Give sheet asks how many, a send
  // carries them all or a part, and what is left stays hers; a `qty` that isn't a whole number of 1 or more is one, and
  // `units` are the single pieces, over `qty`, as in a hoard.
  it('hands out as many of a thing in words as the line says', () => {
    const stones = { text: 'Moon stone', qty: 20, value: { heron: 50 }, valueOf: 'each' };
    const row = lineOf(stones);
    expect([heldThingWords(row), heldCount(row)]).toEqual(['Moon stone ×20', 20]);
    expect(heldSendOf([row])).toEqual({ things: [{ name: 'Moon stone', qty: 20 }], coins: {}, rows: [{ key: row.key, qty: 20, of: 20 }] });
    expect(heldSendOf([row], () => 3).things).toEqual([{ name: 'Moon stone', qty: 3 }]);
    expect(heldThingWords(lineOf(stones, 3))).toBe('Moon stone ×17');
    for (const qty of [0, 2.5, '4']) expect(heldThingWords(lineOf({ ...stones, qty }))).toBe('Moon stone');
    for (const qty of [undefined, 3]) expect(heldSendOf([lineOf({ text: 'A fan of darts', qty, units: 12 })]).things).toEqual([{ name: 'A fan of darts', qty: 12 }]);
  });

  // Purpose: `valueOf` says whether the worth is each one's or the lot's (the lot when left out): "each" is worth its
  // value times how many she still has; a lot its value while she has all of it, its share once part of it went, and no
  // worth where the price does not divide (#2360).
  it('reads the worth as each one’s or the lot’s, for what she still has', () => {
    const stones = { text: 'Moon stone', qty: 20, value: { heron: 50 } };
    expect(heldWorthWords(lineOf({ ...stones, valueOf: 'each' }), HERONS)).toBe('Worth about 1,000 herons');
    expect(heldWorthWords(lineOf({ ...stones, valueOf: 'each' }, 3), HERONS)).toBe('Worth about 850 herons');
    for (const valueOf of ['lot', undefined, 'some']) expect(heldWorthWords(lineOf({ ...stones, valueOf }), HERONS)).toBe('Worth about 50 herons');
    expect(heldWorthWords(lineOf(stones, 3), HERONS)).toBeNull();
    expect(heldWorthWords(lineOf({ ...stones, value: { heron: 40 } }, 5), HERONS)).toBe('Worth about 30 herons');
    expect(heldWorthWords(lineOf({ text: 'A lock of hair' }), HERONS)).toBeNull();
    // `units` are the pieces of one thing, which "each" does not count: part of it gone, the rest's worth isn't known.
    const fan = { text: 'A fan of darts', units: 12, value: { heron: 6 }, valueOf: 'each' };
    expect([heldWorthWords(lineOf(fan), HERONS), heldWorthWords(lineOf(fan, 5), HERONS)]).toEqual(['Worth about 6 herons', null]);
  });

  // Purpose: a line of words alone, or words with a `magicItem` and no `itemId`, is a row she can give, never "isn't in
  // your packs"; a send names the line's own words, never the magic item's real name or its truth (hard rule 5).
  it('gives a thing in words alone, and a magic one by its plain words', () => {
    const magicItem = { name: 'Fang of the Reedwife', text: 'It never rusts in water.', noticed: 'The blade is wet to the touch.' };
    const holds = personHolds(sedge([{ text: 'A lock of hair' }, { text: 'A curved [[item:green-dagger|green dagger]]', magicItem }]), ENTRIES, ORDER)!;
    expect(holds.missing).toBe(0);
    const [hair, dagger] = heldStates(holds, new Map(), HERONS);
    expect([hair!.name, heldGivable(hair!)]).toEqual(['A lock of hair', true]);
    const sheet = { does: magicItem.text, rows: null, words: magicItem.text };
    expect([dagger!.name, dagger!.magic]).toEqual(['A curved green dagger', { ...magicItem, sheet }]);
    expect(JSON.stringify(heldSendOf([hair!, dagger!]))).not.toMatch(/Reedwife|rusts|wet to the touch/);
    expect(heldSendOf([dagger!]).things).toEqual([{ name: 'A curved green dagger', qty: 1 }]);
  });

  // Purpose: a magic thing with no words of its own can't be given without telling its name, its note or its worth, all the
  // GM's (hard rule 5), so it stays counted, with a `value` beside it too; coin with a `magicItem` is coin.
  it('still counts a magic line that has no words of its own', () => {
    const magicItem = { name: 'Fang of the Reedwife', text: 'It never rusts in water.' };
    const note = 'The Fang of the Reedwife, stolen from the shrine';
    for (const line of [{ magicItem }, { magicItem, note }, { magicItem, value: { heron: 300 } }, { magicItem, note, value: { heron: 300 } }]) {
      const holds = personHolds(sedge([line]), ENTRIES, ORDER)!;
      expect([holds.treasure, holds.missing]).toEqual([[], 1]);
    }
    expect(personHolds(sedge([{ magicItem, coins: { heron: 3 } }]), ENTRIES, ORDER)!.treasure).toHaveLength(1);
  });

  // Purpose: messy coin: 999,999 with its comma, 0 kept as written, a coin the setting doesn't list named as written and
  // never sent, a line of words with no amount read by its words; a lump with no words named by its note, then its worth.
  it('says messy coin and wordless lumps plainly', () => {
    expect(heldCoinWords({ heron: 999_999 }, HERONS)).toBe('999,999 herons');
    expect(heldCoinWords({ heron: 0 }, HERONS)).toBe('0 herons');
    expect(heldCoinWords({ heron: 2, zz: 7 }, HERONS)).toBe('2 herons, 7 zz');
    const odd = personHolds(
      sedge([{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }, { coins: { heron: 1.5 }, text: 'A purse of odd coin' }, { value: { heron: 40 }, note: 'A bronze ring' }, { value: { heron: 40 } }]),
      ENTRIES,
      ORDER,
    )!;
    const rows = heldStates(odd, new Map(), HERONS);
    expect(rows.map((r) => [r.name, r.note])).toEqual([
      ['2 herons, 7 zz', 'A strongbox of herons and some rings'],
      ['A purse of odd coin', null],
      ['A bronze ring', null],
      ['40 herons', null],
    ]);
    expect(rows[0]!.coins).toEqual({ heron: 2 });
  });

  // Purpose: the words: coin's toast as a find's (74-C1, 74-C2), and a lump's worth on its row (69-13 B).
  it('says coin’s toast and a lump’s worth', () => {
    expect(heldCoinSentWords({ name: '240 herons' }, 'actor-wren', nameOf)).toBe('Sent to Wren: 240 herons.');
    expect(heldCoinSentWords({ name: '240 herons' }, null, nameOf)).toBe('Put in the party stash: 240 herons.');
    expect(worthWords({ heron: 160 }, HERONS)).toBe('Worth about 160 herons');
    expect(worthWords(null, HERONS)).toBeNull();
    expect(worthWords({}, HERONS)).toBeNull();
  });

  // Purpose (review of encounter-loop-b, finding 4): coin's toast names only what the send carries, the setting's coins:
  // a purse of 2 herons and 7 of a coin the setting doesn't list toasts "2 herons", never "7 zz" it did not send.
  it('names in coin’s toast only the coin that is sent', () => {
    const odd = personHolds(sedge([{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }]), ENTRIES, ORDER)!;
    const [purse] = heldStates(odd, new Map(), HERONS);
    expect(purse!.coins).toEqual({ heron: 2 });
    expect(heldCoinSentWords(purse!, 'actor-wren', nameOf)).toBe('Sent to Wren: 2 herons.');
    expect(heldCoinSentWords(purse!, null, nameOf)).toBe('Put in the party stash: 2 herons.');
  });

  // Purpose (#805 review finding 4's ⚑, ruled (a), 9 Dec 2026): after a send of a purse of 2 herons and 7 of a coin the
  // setting doesn't list, her row stays and reads what is left, "7 zz", with no "Sent to" line; a purse of the setting's coins alone still leaves her list.
  it('keeps the coin a send could not carry as her row, reading what is left', () => {
    const odd = personHolds(sedge([{ text: 'A strongbox of herons and some rings', coins: { heron: 2, zz: 7 } }, { coins: { heron: 240 } }]), ENTRIES, ORDER)!;
    expect(heldStates(odd, new Map(), HERONS)[0]).toMatchObject({ name: '2 herons, 7 zz', left: '7 zz' });
    const sent = new Map([
      ['held:mother-sedge:holds-1', sentTo('actor-wren', 1)],
      ['held:mother-sedge:holds-2', sentTo('actor-wren', 2)],
    ]);
    const rows = heldStates(odd, sent, HERONS);
    expect(rows.map((r) => [r.name, r.sent])).toEqual([['7 zz', null]]);
    expect(rows[0]).toMatchObject({ key: 'held:mother-sedge:holds-1', treasure: 'coin', coins: {}, note: 'A strongbox of herons and some rings' });
    expect(rowWords(rows, nameOf)).toEqual(['7 zz']);
  });
});

describe('Send all (FX3-11; fx3-12, fx3-14, elb-8)', () => {
  const thing = (key: string, name: string, extra: Record<string, unknown> = {}) => ({ key, itemId: key, name, qty: 1, note: null, libraryEntryId: null, sent: null, ...extra }) as HeldState;
  const wren = (id: string) => (id === 'actor-wren' ? 'Wren' : 'someone');
  const lantern = thing('held:mother-sedge:wardens-lantern', 'Warden’s lantern', { libraryEntryId: 'entry-lantern' });
  const oil = thing('held:mother-sedge:oil-flask', 'Oil flask', { qty: 999 });
  const purse = thing('held:mother-sedge:holds-3', '240 herons', { treasure: 'coin', coins: { heron: 240 }, sends: '240 herons' });
  const more = thing('held:mother-sedge:holds-4', '2 herons', { treasure: 'coin', coins: { heron: 2 }, sends: '2 herons' });
  const rings = thing('held:mother-sedge:holds-5', 'A string of rings', { treasure: 'lump', worth: { heron: 160 } });

  // Purpose: a row can be given while she holds it and it is not coin a send can't carry; a sent row, and "7 zz", can't.
  it('tells which rows can be given', () => {
    expect(heldGivable(lantern)).toBe(true);
    expect(heldGivable(purse)).toBe(true);
    expect(heldGivable({ ...lantern, sent: { to: null, placeId: 'shed', eventId: 'e1', seq: 1 } })).toBe(false);
    expect(heldGivable(thing('k', '7 zz', { treasure: 'coin', coins: {} }))).toBe(false);
  });

  // Purpose: one send carries each thing (by its library entry, else its words) with its count, her coin added up by
  // coin (whole numbers), a lump as a thing by its words (its worth never sent), and every row's key with its units for
  // the log; a part of a row (#1659) sends that many of it, and a row none of which goes is left out.
  it('makes one send of all her rows, or of a part of them', () => {
    expect(heldSendOf([lantern, oil, purse, more, rings])).toEqual({
      things: [{ libraryEntryId: 'entry-lantern', qty: 1 }, { name: 'Oil flask', qty: 999 }, { name: 'A string of rings', qty: 1 }],
      coins: { heron: 242 },
      rows: [
        { key: lantern.key, qty: 1, of: 1 }, { key: oil.key, qty: 999, of: 999 }, { key: purse.key, coin: 'heron', qty: 240, of: 240 },
        { key: more.key, coin: 'heron', qty: 2, of: 2 }, { key: rings.key, qty: 1, of: 1 },
      ],
    });
    expect(heldSendOf([lantern, oil], (units) => (units.of > 1 ? 4 : 0))).toEqual({ things: [{ name: 'Oil flask', qty: 4 }], coins: {}, rows: [{ key: oil.key, qty: 4, of: 999 }] });
    expect(heldSendOf([])).toEqual({ things: [], coins: {}, rows: [] });
  });

  // Purpose: the Send step names what goes as her rows name it, and the toast says where, as a find's does.
  it('words the Send step and the toast', () => {
    expect(heldSendAllWords([lantern, oil, purse])).toBe('Warden’s lantern, Oil flask ×999, 240 herons');
    expect(heldAllSentWords([lantern, purse], 'actor-wren', wren)).toBe('Sent to Wren: Warden’s lantern, 240 herons.');
    expect(heldAllSentWords([lantern], null, wren)).toBe('Put in the party stash: Warden’s lantern.');
  });
});

// KG-6 (spec keep-pack-gaps, P-7; 07 items, `bundle`: "A `qty` counts bundles"): a person's held thing counts as a hoard's
// row does. Invented items only: reed arrows ten to a bundle, a coil of rope one to a bundle.
describe('her held bundles (KG-6, P-7)', () => {
  // Purpose: a held line's `qty` of a bundled item sends `qty × bundle` single pieces, its `units` that many (units wins
  // over qty), a bundle of 1 its `qty`, and a `qty` of 0 one bundle; her row keeps the pack's words, with no "×10".
  it('sends a held bundle as its single pieces', () => {
    const arrows: HoldsEntry = { packId: ADV, kind: 'item', packEntryId: 'reed-arrow', name: 'Reed arrows', data: { bundle: 10 }, entryId: 'lib-reed-arrow' };
    const rope: HoldsEntry = { packId: ADV, kind: 'item', packEntryId: 'rope', name: 'Rope', data: { bundle: 1 }, entryId: 'lib-rope' };
    const sent = (line: Record<string, unknown>) => {
      const holds = personHolds(sedge([line]), [arrows, rope], ORDER);
      return heldSendOf(holds!.things).things;
    };
    expect(sent({ itemId: 'reed-arrow' })).toEqual([{ libraryEntryId: 'lib-reed-arrow', qty: 10 }]);
    expect(sent({ itemId: 'reed-arrow', qty: 2 })).toEqual([{ libraryEntryId: 'lib-reed-arrow', qty: 20 }]);
    expect(sent({ itemId: 'reed-arrow', units: 3 })).toEqual([{ libraryEntryId: 'lib-reed-arrow', qty: 3 }]);
    expect(sent({ itemId: 'reed-arrow', qty: 2, units: 3 })).toEqual([{ libraryEntryId: 'lib-reed-arrow', qty: 3 }]);
    expect(sent({ itemId: 'reed-arrow', qty: 0 })).toEqual([{ libraryEntryId: 'lib-reed-arrow', qty: 10 }]);
    expect(sent({ itemId: 'rope', qty: 4 })).toEqual([{ libraryEntryId: 'lib-rope', qty: 4 }]);
    const holds = personHolds(sedge([{ itemId: 'reed-arrow' }]), [arrows], ORDER)!;
    expect(heldThingWords(holds.things[0]!)).toBe('Reed arrows');
  });

  // Purpose (#2075): a magic item she holds is sent under the line's own words where it has some; with none, or on a line
  // that is no magic item, by its item, whose name the database puts on; her row then says the item's name, and the line's
  // own words go beside it as its look, links read as words (#2285).
  it('sends a held magic item under the book’s plain name, and any other with its look', () => {
    const rope: HoldsEntry = { packId: ADV, kind: 'item', packEntryId: 'rope', name: 'Rope', data: {}, entryId: 'lib-rope' };
    const heldOf = (line: Record<string, unknown>) => personHolds(sedge([{ itemId: 'rope', ...line }]), [rope], ORDER)!.things;
    const sent = (line: Record<string, unknown>) => heldSendOf(heldOf(line)).things;
    const magicItem = { name: 'Leash of the Low Tide', text: 'It never frays.' };
    expect([{ text: 'A wet cord', magicItem }, { magicItem }, { text: 'A wet cord' }].map((line) => heldThingWords(heldOf(line)[0]!))).toEqual(['A wet cord', 'Rope', 'Rope']);
    expect(sent({ text: 'A wet cord', magicItem })).toEqual([{ libraryEntryId: 'lib-rope', name: 'A wet cord', qty: 1 }]);
    expect(sent({ magicItem })).toEqual([{ libraryEntryId: 'lib-rope', qty: 1 }]);
    expect(sent({ text: 'A wet [[item:rope|cord]]', note: 'It hums.' })).toEqual([{ libraryEntryId: 'lib-rope', look: 'A wet cord', qty: 1 }]);
    expect(sent({ note: 'It hums.' })).toEqual([{ libraryEntryId: 'lib-rope', qty: 1 }]);
  });

  // Purpose (messy data): beside her coin in a key the setting doesn't list ("7 zz"), her bundle still sends ten and no
  // coin goes; a holding with nothing to carry (no lines, or only an item no pack has) sends nothing.
  it('reads her messy holdings: a coin the setting lacks, nothing to carry', () => {
    const arrows: HoldsEntry = { packId: ADV, kind: 'item', packEntryId: 'reed-arrow', name: 'Reed arrows', data: { bundle: 10 }, entryId: 'lib-reed-arrow' };
    const herons = [{ key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons' }];
    const holds = personHolds(sedge([{ itemId: 'reed-arrow' }, { text: 'A pouch of odd coin', coins: { zz: 7 } }]), [arrows], ORDER)!;
    const rows = heldStates(holds, new Map(), herons);
    expect(heldSendOf(rows)).toEqual({ things: [{ libraryEntryId: 'lib-reed-arrow', qty: 10 }], coins: {}, rows: [{ key: rows[0]!.key, qty: 10, of: 10 }, rows[1]!.key] });
    expect(personHolds(sedge([]), [arrows], ORDER)).toBeNull();
    const nothing = personHolds(sedge([{ itemId: 'lost-oar' }]), [arrows], ORDER)!;
    expect(carriesAnything(nothing)).toBe(false);
    expect(heldSendOf(nothing.things).things).toEqual([]);
  });
});
