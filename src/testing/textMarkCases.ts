// What a player is sent of a text with the book's marks (#2367; hard rule 5): one case table for the stand-in
// (src/testing/fakeDb/playerLinks.test.ts) and the real database (supabase/tests/text-2367-marks-for-players.test.ts).
// Every example is invented. OLD_TOM is the id of a link: no answer may hold it with its dash.
export const OLD_TOM = 'old-tom';

/** A text as a pack writes it, and as a player reads it (private.marked_text). */
export const TEXT_CASES: { says: string; text: string; read: string }[] = [
  { says: 'keeps bold, italic and underline, alone and together', text: '[[mark:b|Low hall]] is [[mark:i|cold]], [[mark:u|wet]] and [[mark:biu|old]].', read: '[[mark:b|Low hall]] is [[mark:i|cold]], [[mark:u|wet]] and [[mark:biu|old]].' },
  { says: 'makes a link inside a mark its label', text: `[[mark:bu|[[npc:${OLD_TOM}|the old man]]]] waits`, read: '[[mark:bu|the old man]] waits' },
  { says: 'makes a link with no label, that names a pack, words inside a mark', text: `[[mark:b|by [[npc:fen: ${OLD_TOM}]] now]]`, read: '[[mark:b|by old tom now]]' },
  { says: 'makes a link round a mark its label in plain words', text: `[[npc:${OLD_TOM}|the [[mark:i|old]] man]] [[mark:b|waits]]`, read: 'the old man [[mark:b|waits]]' },
  { says: "drops an id that a mark cuts", text: `[[npc:old-[[mark:b|tom]]|a man]] and [[npc:old-[[mark:b|tom]]]]`, read: 'a man and old tom' },
  { says: 'makes a mark with other letters its words', text: '[[mark:x|odd]] [[mark:ub|two]] [[mark:bb|three]] [[MARK:b|four]]', read: 'odd two three four' },
  { says: 'makes a mark that names an id its words', text: `[[mark:npc:${OLD_TOM}|a man]] and [[mark:${OLD_TOM}]].`, read: 'a man and .' },
  { says: 'gives the words of a mark that nobody closed', text: '[[mark:b|She waits by the door', read: 'She waits by the door' },
  { says: 'keeps a mark after one that nobody closed', text: '[[mark:b|She waits. [[mark:i|Now]] go', read: 'She waits. [[mark:i|Now]] go' },
  { says: 'drops the id of a link that nobody closed, in a mark that nobody closed', text: `[[mark:b|[[npc:${OLD_TOM}|Old Tom`, read: ' Tom' },
  { says: 'drops the id of a link that nobody closed, before a mark', text: `[[npc:${OLD_TOM}|Old [[mark:b|Tom]]`, read: ' [[mark:b|Tom]]' },
  { says: 'drops an id after a blank, beside a mark', text: `[[mark:b|Low]] [[npc: ${OLD_TOM}|x`, read: '[[mark:b|Low]] ' },
  { says: 'leaves no link where a mark is taken out of brackets', text: `[[[mark:b|[npc:${OLD_TOM}|a man]]`, read: ' man' },
  { says: 'keeps the outer of two marks', text: '[[mark:i|by [[mark:b|day]] only]]', read: '[[mark:i|by day only]]' },
  { says: 'keeps the outer of two marks, a link in the inner one its label', text: `[[mark:i|by [[mark:b|[[npc:${OLD_TOM}|a man]]]] only]]`, read: '[[mark:i|by a man only]]' },
  { says: 'makes a mark with a bracket or a bar in it its words', text: '[[mark:b|a ] b]] [[mark:b|a|b]]', read: 'a ] b a|b' },
  { says: 'leaves nothing of a mark with no words', text: 'a[[mark:b|]]b[[mark:i| ]]c', read: 'ab c' },
  { says: 'reads a text with no mark as before', text: `[[npc:${OLD_TOM}|Old Tom]] is [[place:low-hall]].`, read: 'Old Tom is low hall.' },
];

const TREE = 'Red Tree';
/** A stored text, a magic thing's true name, and the text with the name masked by MASK_FACE (private.words_masked). */
export const MASK_CASES: { says: string; text: string; name: string; read: string }[] = [
  { says: 'a mark round the whole name', text: 'the [[mark:i|Red Tree]] [[mark:b|hums]]', name: TREE, read: 'the a stick hums' },
  { says: 'a mark on half of the name', text: 'the [[mark:b|Red]] Tree', name: TREE, read: 'the a stick' },
  { says: 'a mark that ends inside a word of the name', text: 'the [[mark:b|R]]ed tree', name: TREE, read: 'the a stick' },
  { says: 'a mark that covers more words than the name', text: '[[mark:b|under the RED  tree now]]', name: TREE, read: 'under the a stick now' },
  { says: 'a mark that starts before the name and ends inside it', text: '[[mark:b|under the Red]] Tree', name: TREE, read: 'under the a stick' },
  { says: 'two marks, each on a part of the name', text: '[[mark:b|Red]][[mark:i| Tree]]', name: TREE, read: 'a stick' },
  { says: 'a mark round the name with a letter against it', text: 'two [[mark:i|Red Tree]]s', name: TREE, read: 'two a sticks' },
  { says: 'the name beside a mark', text: 'the Red Tree is [[mark:b|old]]', name: TREE, read: 'the a stick is old' },
  { says: 'no name: the marks stay', text: '[[mark:b|Red]] house, [[mark:i|tree]]', name: TREE, read: '[[mark:b|Red]] house, [[mark:i|tree]]' },
  { says: "a name like a mark's letter: the mark is no find", text: '[[mark:b|Low hall]]', name: 'B', read: '[[mark:b|Low hall]]' },
  { says: "a name like the mark's own word: the mark is no find", text: '[[mark:b|Low hall]]', name: 'Mark', read: '[[mark:b|Low hall]]' },
  { says: 'a text with no mark, as before', text: 'the red tree', name: TREE, read: 'the a stick' },
];
export const MASK_FACE = 'a stick';
