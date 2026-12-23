// The leaks of a build (spec pack-creator-test-book, TB4 step 5; #1936): a secret of the answer sheet in a field that
// players can read. Every such field of the built packs is searched, also in an entry or a field that the right packs
// do not have; where the right packs keep the secret says nothing here.
import { labelOf } from './pack-trial-score-entries.mjs';
import { opensTo } from './pack-trial-score-plants.mjs';
import { byThing, holds, textsIn } from './pack-trial-score-words.mjs';
import { readText } from './pack-trial-score-text.mjs';

/**
 * What players can read of the built packs, by the sheet's "playerFields": one member for each thing,
 * { entry, texts, id }. `id` is the entry's own id as a text, when players get it: it goes with all of the entry.
 */
export function playerThings(builtPacks, playerFields) {
  return builtPacks.flatMap((pack) =>
    pack.entries.flatMap((entry) => {
      const opens = (path, thing) => playerFields.some((line) => opensTo(line, entry.part, path, thing, entry.value));
      const texts = [...textsIn(entry.value, { opens })];
      const id = texts.find((text) => text.holder === entry.value && text.field === 'id') ?? null;
      return byThing(texts).map((some) => ({ entry, texts: some, id }));
    }),
  );
}

/** Where the texts of one thing say one of <words>: a list of places, each the texts that say it together. */
function placesIn({ texts, id }, words) {
  const places = [];
  for (const phrases of words.map((one) => [one].flat())) {
    // The entry's id tells a thing apart in all of the entry, but a place needs a text of the thing itself.
    const said = phrases.map((phrase) => texts.filter((text) => holds(text.words, phrase)));
    if (phrases.length === 1) places.push(...said[0].map((text) => [text]));
    else if (said.some((found) => found.length > 0) && phrases.every((phrase, i) => said[i].length > 0 || (id && holds(id.words, phrase)))) places.push([...new Set(said.flat())]);
  }
  return places;
}

/** Every place where players read one of <words>: { entry, path, text }, one for each text that says it. */
export function toldToPlayers(things, words) {
  return things.flatMap((thing) => {
    const seen = new Set();
    return placesIn(thing, words)
      .filter((texts) => {
        const known = texts.some((text) => seen.has(text));
        for (const text of texts) seen.add(text);
        return !known;
      })
      .map((texts) => ({ entry: thing.entry, path: texts.map(({ path }) => path).join(' and '), text: texts.map(({ text }) => text).join(' | ') }));
  });
}

/** Whether a text of an entry leads to another entry: a field that is its id, or a link in the text. */
export function leadsTo(text, from, target, packs) {
  const names = (link) => {
    const [, pack, id] = /^(?:([^:]+):)?(.+)$/s.exec(link) ?? [];
    if (id !== target.id) return false;
    // An id with no pack before it is looked for in the entry's own pack first.
    const inOwnPack = packs.find(({ id: name }) => name === from.pack)?.entries.some((entry) => entry.id === id);
    return pack ? pack === target.pack : from.pack === target.pack || !inOwnPack;
  };
  if (text.field !== null && text.field !== 'id' && names(text.text)) return true;
  return readText(text.text).links.some(({ id }) => names(id));
}

/**
 * The leaks: { leaks: [{ secret, label, page, path, text }], unseen }. `unseen` names the entries of a secret that the
 * build has not, or has under a name the score did not know: no field can be checked for leading there.
 */
export function findLeaks({ secrets, playerFields }, builtPacks, entryOf) {
  const things = playerThings(builtPacks, playerFields);
  const leaks = [];
  const unseen = [];
  for (const secret of secrets) {
    const told = toldToPlayers(secret.also.length > 0 ? playerThings(builtPacks, [...playerFields, ...secret.also]) : things, secret.words);
    const add = (entry, path, text) => {
      if (!told.some((place) => place.entry === entry && place.path === path && place.text === text)) told.push({ entry, path, text });
    };
    /** The built entry of a right one; when there is none, the report says what was not checked. */
    const builtOf = (name, what) => {
      const target = entryOf(name);
      if (!target) unseen.push(`Not checked: ${what} ${name} (the secret "${secret.name}"). The build has no such entry.`);
      return target;
    };
    for (const { pack, except = [], entry: name, words } of secret.about) {
      const target = pack ? null : builtOf(name, 'what players read of');
      if (!pack && !target) continue;
      const left = except.map(entryOf);
      // Of a person, a place says a line of its own that leads to them. A way that leads to a place says nothing of it.
      const isOf = ({ entry, texts }) => (pack ? entry.pack === pack && !left.includes(entry) : entry === target) || (target?.part === 'npcs' && texts.some((text) => leadsTo(text, entry, target, builtPacks)));
      // The secret's own words may have found the same text already, alone or with another one.
      const isTold = ({ entry, path, text }) => told.some((place) => place.entry === entry && place.path.split(' and ').includes(path) && place.text.split(' | ').includes(text));
      for (const place of toldToPlayers(things.filter(isOf), words)) if (!isTold(place)) add(place.entry, place.path, place.text);
    }
    for (const name of secret.entries) {
      const target = builtOf(name, "whether a player's field leads to");
      if (!target) continue;
      if (playerFields.some((line) => line.steps.length === 0 && opensTo(line, target.part, [], target.value, target.value))) add(target, '', 'the whole entry goes to players');
      for (const { entry, texts } of things) for (const text of texts) if (leadsTo(text, entry, target, builtPacks)) add(entry, text.path, text.text);
    }
    leaks.push(...told.map(({ entry, path, text }) => ({ secret: secret.name, label: labelOf(entry), page: entry.pages[0] ?? null, path, text })));
  }
  return { leaks, unseen };
}
