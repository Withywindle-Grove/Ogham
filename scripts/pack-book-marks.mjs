// The pack checker's notes on the marks in a place's book text (PF1 of spec pack-format-for-the-scene, G-304; 07 §2,
// "Marks in a place's book text"): a block's `id` (a row the GM can show), `aloud` (read-aloud) and `tap` (what one tap
// does), and the `statLine` block inside a danger box. The app's reader is bookRowsOf (src/modules/expedition/
// bookRows.ts), which reads past a mark it can't use; each note here names one, and what the app does instead. Also the
// notes on a place's groups of one creature (#2096: the `id` of a `contents` line, and the danger boxes that name them),
// on a creature met only by chance (#2446: `ifMet` on a `contents` line),
// the one note for an adventure not yet ready for the new Scene (no marked block in any place's book text), and, with
// `--previous <file>`, a row id the earlier version had and this one lacks (a shown row would be lost). Notes only:
// nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-book-marks.test.mjs with the invented test pack
// scripts/fixtures/pack-format-for-the-scene.fixture.json.
import { isRuleTextBlocks, PICTURE_MARKER } from '../src/modules/library/ruleText.ts';
import { ALOUD_ON, MARK_KEYS, ROW_ID, fightIds, isDangerTap, readTap, tapsOn } from '../src/modules/expedition/bookRows.ts';
import { creaturesOf, MARK_ID } from '../src/modules/expedition/placeCreatures.ts';
import { contentsHpOf, settingRefOf } from '../src/modules/expedition/settingEntries.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
const idsOf = (file, part) => new Set(listOf(file?.[part]).filter((e) => isObject(e) && isText(e.id)).map((e) => e.id.trim()));

/** The block's kind by its marker, as the rule text reader reads it ('' for none or two). */
const MARKERS = ['p', 'h', 'lead', 'list', 'table', 'tableRef', 'box', 'source', 'statLine'];
const kindOf = (block) => {
  const found = MARKERS.filter((m) => m in block);
  return found.length === 1 ? found[0] : '';
};
/** A picture block (#2046): it carries no mark, and scripts/pack-level-pictures.mjs says so. */
const isPicture = (block) => isObject(block) && PICTURE_MARKER in block && kindOf(block) === '';
const hasMark = (block) => isObject(block) && (MARK_KEYS.some((k) => k in block) || 'statLine' in block || (Array.isArray(block.box) && block.box.some(hasMark)));

/** What the pack's own parts hold that a tap or a stat line may name. */
const packNames = (file) => ({ statBlock: idsOf(file, 'statBlocks'), npc: idsOf(file, 'npcs'), item: idsOf(file, 'items') });
const WORD = { statBlock: 'stat block', npc: 'person', item: 'item' };

/** Every place with book text in blocks, as [where, place, blocks]. */
const bookTexts = (file) =>
  listOf(file?.locations)
    .filter((p) => isObject(p) && isObject(p.gm) && isRuleTextBlocks(p.gm.text))
    .map((p) => [`locations: "${label(p)}": gm.text`, p, p.gm.text.blocks]);

/** The pack's own `meta.id`: a ref that names it is a plain id (#2052). */
const ownPackOf = (file) => (isText(file?.meta?.id) ? file.meta.id.trim() : null);

/** The groups a place's `contents` marks with an `id` (#2096), by it, as the app reads them. */
const groupsOf = (place, own) => new Map(creaturesOf(place.contents, own).filter((c) => c.group !== null).map((c) => [c.group, c]));

/**
 * The names a place's taps and stat lines give, as [where, kind, id]: what the pack (or its stack) must hold. A danger
 * box's name of a group of its own place is none of them.
 */
function namesIn(file) {
  const out = [];
  const own = ownPackOf(file);
  for (const [where, place, blocks] of bookTexts(file)) {
    const groups = groupsOf(place, own);
    blocks.forEach((block, i) => {
      if (!isObject(block)) return;
      const at = `${where} block ${i + 1}`;
      const tap = 'tap' in block ? readTap(block.tap, kindOf(block) === 'list' ? tapsOn('list') : undefined) : null;
      if (tap?.ok && tap.kind === 'fight') for (const id of fightIds(tap.value).filter((name) => !groups.has(name))) out.push([at, 'statBlock', id, 'tap fight']);
      if (tap?.ok && (tap.kind === 'npc' || tap.kind === 'item') && isText(tap.value)) out.push([at, tap.kind, tap.value.trim(), `tap ${tap.kind}`]);
      const lines = [block, ...listOf(block.box)].filter((b) => isObject(b) && isText(b.statLine) && isText(b.statBlockId));
      for (const line of lines) out.push([at, 'statBlock', line.statBlockId.trim(), 'statLine']);
    });
  }
  return out;
}

const namesNothing = (names, known, alone, requires) =>
  names
    .filter(([, kind, id]) => !known[kind].has(id))
    .map(([at, kind, id, mark]) => `${at}: ${mark} names ${WORD[kind]} "${id}", which isn't in this ${alone ? 'pack' : 'stack'}${alone && requires && kind === 'item' ? ' (fine if a pack it requires has it)' : ''}; ${mark === 'tap fight' ? 'the fight starts without it' : 'a tap opens nothing'}.`);

/** The notes on one block of a place's book text, `top` for the text's own blocks (a box's are inside). */
function blockNotes(block, at, top, place, seen) {
  const notes = [];
  if (!isObject(block) || isPicture(block)) return notes;
  const kind = kindOf(block);
  if (!top && kind === 'statLine' && 'id' in block) notes.push(`${at}: a statLine block is never a row; its id is not read.`);
  const inner = MARK_KEYS.filter((k) => k in block && !(k === 'id' && kind === 'statLine'));
  if (!top && inner.length > 0) notes.push(`${at}: a mark (${inner.join(', ')}) inside a box is not read; put it on the box.`);
  const taps = tapsOn(kind);
  const tap = top && 'tap' in block ? readTap(block.tap, taps) : null;
  if (top && 'id' in block) {
    const id = isText(block.id) ? block.id.trim() : '';
    if (kind === 'source' || kind === 'statLine') notes.push(`${at}: a ${kind} block is never a row; its id is not read.`);
    else if (isDangerTap(block.tap)) notes.push(`${at}: a danger box (tap fight) is never shown to the players; its id is not read.`);
    else if (!ROW_ID.test(id)) notes.push(`${at}: id ${JSON.stringify(block.id)} should be lower-case letters, digits and dashes; the block is not a row.`);
    else if (seen.has(id)) notes.push(`${at}: id "${id}" is also an earlier block's in this place; each row's id is once in its place, and this block is not a row.`);
    if (isText(block.id)) seen.add(block.id.trim());
  }
  if (top && 'aloud' in block && !ALOUD_ON.includes(kind)) notes.push(`${at}: aloud is read on a p or a box only; it is not read here.`);
  if (top && 'tap' in block) {
    if (taps.length === 0) notes.push(`${at}: tap is read on a box, a lead, a p or a list only; it is not read here.`);
    else if (!tap.ok) {
      const has = tap.why === 'no key' ? 'it has none' : tap.why === 'two keys' ? `it has ${tap.keys.length} (${tap.keys.join(', ')})` : `"${tap.keys[0]}" isn't one of them`;
      notes.push(`${at}: tap ${kind === 'list' ? 'on a list ' : ''}should have one key (${taps.join(', ')}); ${has}. The tap is not read.`);
    } else if (tap.kind === 'fight' && fightIds(tap.value).length === 0) notes.push(`${at}: tap fight should list stat block ids; the tap starts no fight.`);
    else if (tap.kind !== 'fight' && !isText(tap.value)) notes.push(`${at}: tap ${tap.kind} should name one id; the tap is not read.`);
    else if (tap.kind === 'rule' && !idsOf(place, 'rules').has(tap.value.trim())) notes.push(`${at}: tap rule names "${tap.value.trim()}", which isn't a rule of this place; a tap applies nothing.`);
    else if (tap.kind === 'hoard' && !listOf(place.treasure).some((t) => isObject(t) && isText(t.hoard) && t.hoard.trim() === tap.value.trim()))
      notes.push(`${at}: tap hoard names "${tap.value.trim()}", which no treasure line of this place names; a tap opens no hoard.`);
  }
  if ('statLine' in block) {
    if (top) notes.push(`${at}: a statLine stands only inside a box; here it reads as its words and opens nothing.`);
    if (!isText(block.statBlockId)) notes.push(`${at}: the statLine has no statBlockId; a tap opens no creature sheet.`);
  }
  if (top && Array.isArray(block.box)) block.box.forEach((inner, j) => notes.push(...blockNotes(inner, `${at} (box) block ${j + 1}`, false, place, seen)));
  return notes;
}

/**
 * The notes on a place's groups of one creature (#2096): an `id` on a `contents` line that marks no group or is a stat
 * block's too, a danger box that meets every group of a creature, and one that meets together lines the pack may mean to
 * stand apart.
 */
function groupNotes(place, statBlocks, own) {
  const at = `locations: "${label(place)}"`;
  const notes = [];
  const seen = new Set();
  listOf(place.contents).forEach((line, i) => {
    // The app reads the mark on a creature's line only.
    if (!isObject(line) || !('id' in line) || !settingRefOf(line, 'statBlock')) return;
    const id = isText(line.id) ? line.id.trim() : '';
    const which = `${at}: contents line ${i + 1}: id`;
    if (!MARK_ID.test(id)) notes.push(`${which} ${JSON.stringify(line.id)} should be lower-case letters, digits and dashes; the line marks no group.`);
    else if (seen.has(id)) notes.push(`${which} "${id}" is also an earlier line's in this place; the line marks no group.`);
    else if (statBlocks.has(id)) notes.push(`${which} "${id}" is also a stat block's; a tap fight that names it in this place meets this group.`);
    seen.add(id);
  });
  const creatures = creaturesOf(place.contents, own);
  const groups = groupsOf(place, own);
  const named = new Set();
  listOf(isRuleTextBlocks(place.gm?.text) ? place.gm.text.blocks : []).forEach((block, i) => {
    const tap = isObject(block) && 'tap' in block ? readTap(block.tap) : null;
    if (!tap?.ok || tap.kind !== 'fight') return;
    for (const name of fightIds(tap.value).filter((n) => !groups.has(n))) {
      named.add(name);
      const apart = [...groups.values()].filter((c) => c.id === name).map((c) => `"${c.group}"`);
      if (apart.length > 0) notes.push(`${at}: gm.text block ${i + 1}: tap fight names stat block "${name}", which has groups with an id in this place (${apart.join(', ')}); the box meets every group. Name the group it means.`);
    }
  });
  for (const name of named) {
    const here = creatures.filter((c) => c.id === name);
    // As `creaturesNamed` reads it: the adventure's own creature before a required pack's with the same id.
    const pack = here.some((c) => c.pack === null) ? null : (here[0]?.pack ?? null);
    const alike = here.filter((c) => c.pack === pack && c.group === null).flatMap((c) => c.lines).filter((n) => contentsHpOf(place.contents[n]) === null).sort((a, b) => a - b).map((n) => n + 1);
    if (alike.length > 1) notes.push(`${at}: contents lines ${alike.slice(0, -1).join(', ')} and ${alike.at(-1)} name stat block "${name}" with no id and no hp, and a danger box names it; they are met together. If they are never there together, give each an id.`);
  }
  return notes;
}

/**
 * The notes on a place's creatures met only by chance (#2446): an `ifMet` that is not true or false, and a marked creature
 * that no danger box of the place meets.
 */
function chanceNotes(place, own) {
  const at = `locations: "${label(place)}"`;
  const lines = listOf(place.contents);
  const notes = lines.flatMap((line, i) =>
    isObject(line) && 'ifMet' in line && typeof line.ifMet !== 'boolean' ? [`${at}: contents line ${i + 1}: ifMet ${JSON.stringify(line.ifMet)} should be true or false; the creature counts as there now.`] : [],
  );
  const blocks = isRuleTextBlocks(place.gm?.text) ? place.gm.text.blocks : [];
  const names = blocks.flatMap((block) => {
    const tap = isObject(block) && 'tap' in block ? readTap(block.tap, tapsOn(kindOf(block))) : null;
    return tap?.ok && tap.kind === 'fight' ? fightIds(tap.value) : [];
  });
  const creatures = creaturesOf(lines, own);
  const groups = groupsOf(place, own);
  for (const c of creatures.filter((one) => one.ifMet)) {
    // As `creaturesNamed` reads a name: a group's id first, and the adventure's own creature before a required pack's, else the first line's pack.
    const here = creatures.filter((other) => other.id === c.id);
    const pack = here.some((other) => other.pack === null) ? null : here[0].pack;
    const met = names.some((name) => (groups.has(name) ? name === c.group : name === c.id && c.pack === pack));
    if (!met) notes.push(`${at}: contents ${c.lines.length === 1 ? 'line' : 'lines'} ${c.lines.map((n) => n + 1).join(', ')}: "${c.group ?? c.id}" is met only by chance (ifMet), and no danger box of the place names it; the GM starts that fight only from the creature's own sheet.`);
  }
  return notes;
}

/** Every rule text a pack holds outside a place's book text, as [path, blocks] (where a mark means nothing). */
function otherTexts(value, path, out = []) {
  if (Array.isArray(value)) value.forEach((v, i) => otherTexts(v, `${path}[${i}]`, out));
  else if (isObject(value)) {
    if (isRuleTextBlocks(value) && !/^locations\[\d+\]\.gm\.text$/.test(path)) out.push([path, value.blocks]);
    for (const [k, v] of Object.entries(value)) otherTexts(v, path ? `${path}.${k}` : k, out);
  }
  return out;
}

/**
 * The notes on one file's book-text marks (PF1). `stacked`: the file is one of a stack (`--stack`), so a name another
 * pack may hold is the stack's check (bookMarkStackNotes), not this one's. `previous`: the pack's earlier version, read
 * as JSON, whose row ids this one must keep.
 */
export function bookMarkNotes(file, { stacked = false, previous = null } = {}) {
  if (!isObject(file)) return [];
  const notes = [];
  for (const [where, place, blocks] of bookTexts(file)) {
    const seen = new Set();
    blocks.forEach((block, i) => notes.push(...blockNotes(block, `${where} block ${i + 1}`, true, place, seen)));
  }
  const statBlocks = packNames(file).statBlock;
  for (const place of listOf(file.locations).filter(isObject)) notes.push(...groupNotes(place, statBlocks, ownPackOf(file)), ...chanceNotes(place, ownPackOf(file)));
  if (!stacked) notes.push(...namesNothing(namesIn(file), packNames(file), true, listOf(file.meta?.requires).length > 0));
  for (const [path, blocks] of otherTexts(file, '')) {
    blocks.forEach((block, i) => {
      if (isPicture(block)) notes.push(`${path}.blocks[${i}]: a picture is read in a place's book text (gm.text) only; here it shows nothing.`);
      else if (hasMark(block)) notes.push(`${path}.blocks[${i}]: a mark (id, aloud, tap, statLine) is read in a place's book text (gm.text) only; here an id, aloud or tap means nothing, and a statLine reads as its words.`);
    });
  }
  if (isObject(previous)) notes.push(...lostRowNotes(file, previous));
  if (file.meta?.kind === 'adventure') notes.push(...notReadyNotes(file));
  return notes;
}

/** The row ids of each place (its book text's own blocks), by place id. */
const rowIds = (file) => new Map(bookTexts(file).map(([, place, blocks]) => [label(place), new Set(blocks.filter((b) => isObject(b) && isText(b.id)).map((b) => b.id.trim()))]));

/** A row id the earlier version had and this one lacks: a row the GM showed would be lost (PF1). */
function lostRowNotes(file, previous) {
  const now = rowIds(file);
  const notes = [];
  for (const [place, ids] of rowIds(previous)) {
    const gone = [...ids].filter((id) => !now.get(place)?.has(id));
    if (gone.length > 0) notes.push(`locations: "${place}": gm.text: the previous version has row ${gone.length === 1 ? 'id' : 'ids'} ${gone.map((id) => `"${id}"`).join(', ')}, which this one lacks; a row the GM showed would be lost.`);
  }
  return notes;
}

/** The one note for an adventure none of whose places marks its book text (PF1): it lists the places with book text. */
function notReadyNotes(file) {
  const places = listOf(file.locations).filter((p) => isObject(p) && isObject(p.gm) && p.gm.text !== undefined && p.gm.text !== null);
  if (places.some((p) => isRuleTextBlocks(p.gm.text) && p.gm.text.blocks.some(hasMark))) return [];
  const names = places.map(label);
  return [`Not ready for the new Scene: no place's book text (gm.text) carries a mark (id, aloud, tap or statLine).${names.length > 0 ? ` Places with book text and no mark (${names.length}): ${names.join(', ')}.` : ''}`];
}

/** With `--stack`: the names each pack's taps and stat lines give, against every pack of the stack (PF1). */
export function bookMarkStackNotes(files) {
  const known = { statBlock: new Set(), npc: new Set(), item: new Set() };
  for (const file of files) for (const [kind, ids] of Object.entries(packNames(file))) for (const id of ids) known[kind].add(id);
  return files.flatMap((file) => namesNothing(namesIn(file), known, false, false).map((n) => `${isText(file?.meta?.id) ? file.meta.id : '(no id)'}: ${n}`));
}

