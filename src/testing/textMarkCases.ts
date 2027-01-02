// What a player is sent of a text with the book's marks (#2367; hard rule 5): one case table for the stand-in
// (src/testing/fakeDb/playerLinks.test.ts) and the real database (supabase/tests/text-2367-marks-for-players.test.ts).
// Every example is invented. OLD_TOM is the id of a link: no answer may hold it with its dash.
export const OLD_TOM = 'old-tom';

/** Texts that a pack wrote wrong, as each read gives them that strips links: private.plain_link_text itself too. */
export const BROKEN_CASES: { says: string; text: string; read: string }[] = [
  { says: 'drops an id after a blank where a broken link is taken out of brackets', text: `[[[x:]][npc: ${OLD_TOM}|a man]]`, read: ' man]]' },
  { says: 'drops an id after a blank in a link one bracket short', text: `[[npc: ${OLD_TOM}|a man] waits`, read: ' man] waits' },
  { says: 'drops an id after a broken link inside a broken link', text: `[[npc:[[x:]] ${OLD_TOM}|a man] waits`, read: ' man] waits' },
  { says: 'drops an id after a pack and a blank in a link one bracket short', text: `[[npc:fen: ${OLD_TOM}|a man] waits`, read: ' man] waits' },
  { says: 'drops an id after a pack and a blank where a broken link is taken out of brackets', text: `[[[x:]][npc:fen: ${OLD_TOM}|a man]]`, read: ' man]]' },
  { says: 'drops an id after a pack and a blank in a link with no bar', text: `[[npc:fen: ${OLD_TOM} waits`, read: ' waits' },
  { says: 'drops an id after a pack with a blank on each side of its colon', text: `[[npc:fen : ${OLD_TOM}] waits`, read: '] waits' },
  { says: 'drops an id after a pack with blanks where a broken link is taken out of brackets', text: `[[[x:]][npc:fen : ${OLD_TOM}]]`, read: '' },
  { says: 'drops an id after a pack and a bracket that stands alone', text: `[[npc:]fen: ${OLD_TOM}|a man]]`, read: ' man]]' },
  { says: 'drops an id after a bracket that stands alone', text: `[[npc:]${OLD_TOM}|a man]]`, read: ' man]]' },
  { says: 'drops the ids of two broken links, one straight after the other', text: `[[npc:${OLD_TOM}|[[npc: ${OLD_TOM}|a man] waits`, read: '] waits' },
  { says: 'drops an id before a bracket that ends a link early', text: `[[npc:fen:]${OLD_TOM}|a man]] waits`, read: '|a man]] waits' },
  { says: 'keeps words with a colon after a link nobody closed', text: `[[npc:${OLD_TOM} Remember: bring] rope`, read: ' Remember: bring] rope' },
  { says: 'cuts a text with 300 starts one inside the other', text: `Low ${'[[npc:'.repeat(300)}${OLD_TOM}|a man`, read: 'Low ' },
];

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
  { says: 'leaves no link where a broken one is taken out of brackets', text: `[[[x:]][npc:${OLD_TOM}|a man]]`, read: ' man]]' },
  ...BROKEN_CASES,
  { says: 'makes a mark with a blank before its letters its words', text: '[[mark: b|Low]] [[mark:i|hall]]', read: 'Low [[mark:i|hall]]' },
  { says: 'reads a text with no mark as before', text: `[[npc:${OLD_TOM}|Old Tom]] is [[place:low-hall]].`, read: 'Old Tom is low hall.' },
];

/** The links a player may open in OPEN_CASES, as private.links_open_to_players gives them. */
export const OPEN_LINKS = ['item:silver-key', 'spell:lull'];
/** A text of the setting as a pack writes it, and as a player who may open OPEN_LINKS reads it (private.player_marked_text; #2505). */
export const OPEN_CASES: { says: string; text: string; read: string }[] = [
  { says: 'keeps an open link beside a mark', text: '[[mark:b|Low]] by [[item:silver-key|the key]]', read: '[[mark:b|Low]] by [[item:silver-key|the key]]' },
  { says: 'keeps an open link inside a mark, and makes a closed one its label', text: `[[mark:bi|See [[item:silver-key|the key]] and [[npc:${OLD_TOM}|a man]]]] now`, read: '[[mark:bi|See [[item:silver-key|the key]] and a man]] now' },
  { says: 'keeps an open link round a mark, its label plain', text: '[[item:silver-key|the [[mark:i|old]] key]] [[mark:b|waits]]', read: '[[item:silver-key|the old key]] [[mark:b|waits]]' },
  { says: 'makes a closed link round a mark its label', text: `[[npc:${OLD_TOM}|the [[mark:i|old]] man]] and [[item:silver-key]]`, read: 'the old man and [[item:silver-key]]' },
  { says: 'keeps an open link in a mark of a wrong form', text: '[[mark:x|by [[spell:lull|the lull]]]] [[mark:b|now]]', read: 'by [[spell:lull|the lull]] [[mark:b|now]]' },
  { says: 'keeps two open links, one written twice', text: '[[item:silver-key|a key]], [[spell:lull|a lull]], [[item:silver-key|a key]] [[mark:u|x]]', read: '[[item:silver-key|a key]], [[spell:lull|a lull]], [[item:silver-key|a key]] [[mark:u|x]]' },
  { says: 'reads an open link with blanks as before', text: '[[item: silver-key |the key]] [[mark:u|x]]', read: '[[item:silver-key |the key]] [[mark:u|x]]' },
  { says: 'makes a link that names a pack its label', text: '[[item:fen:silver-key|the key]] [[mark:u|x]]', read: 'the key [[mark:u|x]]' },
  { says: 'drops the id of a link that nobody closed, before an open one', text: `[[mark:b|Not]] [[npc:${OLD_TOM} nor [[item:silver-key|the key]]`, read: '[[mark:b|Not]]  nor [[item:silver-key|the key]]' },
  { says: 'drops an id that a mark with no words hides in an open link', text: `[[item:silver-key|a [[[mark:b|]][npc:${OLD_TOM}|b]] [[mark:b|now]]`, read: ' b [[mark:b|now]]' },
  { says: 'drops an id after an open link in a broken one', text: `[[npc:[[item:silver-key|k]]${OLD_TOM}|a man] waits`, read: '[[item:silver-key|k]]|a man] waits' },
  { says: 'keeps a word after an open link in a broken one, where no bar follows it', text: '[[npc:[[item:silver-key|k]] opens] the door', read: '[[item:silver-key|k]] opens] the door' },
  { says: 'drops the id of a link in an open link', text: `[[item:silver-key|see [[npc:${OLD_TOM}|him]]]] [[mark:b|now]]`, read: 'see him [[mark:b|now]]' },
  { says: 'leaves no link where a broken one is taken out of brackets, beside an open one', text: `[[item:silver-key|k]] [[[x:|]][npc:${OLD_TOM}|a man]]`, read: '[[item:silver-key|k]]  man]]' },
  { says: 'makes a mark with a blank before its letters its words, beside an open link', text: '[[mark: b|Low]] [[item:silver-key|k]] [[mark:i|x]]', read: 'Low [[item:silver-key|k]] [[mark:i|x]]' },
  { says: 'takes out the signs it sets links aside with', text: `[[mark:b|a]] \u00061\u0007 [[item:silver-key|k]] \u0001npc:${OLD_TOM.replace('-', ' ')}\u0002`, read: `[[mark:b|a]] 1 [[item:silver-key|k]] npc:old tom` },
  { says: 'reads a text with no mark as before', text: `[[npc:${OLD_TOM}|Old Tom]] has [[item:silver-key|the key]].`, read: 'Old Tom has [[item:silver-key|the key]].' },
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
