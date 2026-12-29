// The pack checker's rules for what a town sells (#2242; docs/specs/town.md, TWN1; 07 §2 and §6, Settlements, Between
// adventures): what a place offers, an inn's quality, a town's own prices and its arrival picture; a merchant's trades,
// makes, `buys` and service lines; an item on an inn's list; the `group` mark; and what a full day of rest gives.
//
// Errors (the checker exits 1), each where the app would charge a wrong sum or lack the picture it is told to show: a
// factor or a share that isn't a whole percentage; an arrival picture that isn't art the players may see. Everything
// else is a note, with what the app does instead. A price is read by the app's own reader; its coins are checked only in
// a pack that names coins itself (`currency`), since an adventure's coins are its setting's.
//
// Used by scripts/pack-between-adventures.mjs; tested in scripts/pack-town-trade.test.mjs with invented packs.
import { INN_QUALITIES } from '../src/modules/expedition/townFields.ts';
import { denominationsOf } from '../src/modules/inventory/coinWords.ts';
import { readArrivalArt } from '../src/modules/library/packArt.ts';
import { readTownPrice, stockItemId, stockItemOf } from '../src/modules/library/packShops.ts';
import { SET_ICON_NAMES } from '../src/ui/iconSet.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry, fallback = '?') => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : fallback);
const isWhole = (value) => Number.isInteger(value) && value >= 0;
const isTexts = (value) => Array.isArray(value) && value.every(isText);

const OFFERS = ['shop', 'service', 'lodging'];
const QUALITIES = INN_QUALITIES.join(', ');

/** The file's coins, or null when it names none (then a price's coins aren't checked). */
function coinsOf(file) {
  const coins = new Set(entriesOf(file, 'rulesSets').flatMap((rules) => denominationsOf([rules]).map((coin) => coin.key)));
  return coins.size > 0 ? coins : null;
}

/** A price written in no shape the app reads, or with a coin the pack's own list lacks. Words and a range are fine. */
function priceNotes(at, price, coins, notes) {
  if (isText(price)) return;
  if (!isObject(price) || Object.keys(price).length === 0) {
    notes.push(`${at} should be coins ({ "<coin>": 3 }), { from, to } or words; the row shows Ask.`);
    return;
  }
  const ends = ['from', 'to'].filter((end) => price[end] !== undefined);
  if (ends.length > 0) {
    for (const end of ends) priceNotes(`${at}.${end}`, price[end], coins, notes);
    return;
  }
  // With no list of coins here, any key counts as a coin, so only the numbers are checked.
  const known = coins ?? new Set(Object.keys(price));
  if ('ask' in readTownPrice(price, known)) notes.push(`${at} should be whole numbers of the setting's coins${coins ? ` (${[...coins].join(', ')})` : ''}; the row shows Ask.`);
}

/** A service line's terms: a merchant's, or a common service of the setting. */
function termsNotes(at, line, coins, notes) {
  if (line.price !== undefined) priceNotes(`${at}: price`, line.price, coins, notes);
  if (line.per !== undefined && !isText(line.per)) notes.push(`${at}: per should be words, the unit of the price ("night").`);
  for (const mark of ['onItem', 'special']) if (line[mark] !== undefined && typeof line[mark] !== 'boolean') notes.push(`${at}: ${mark} should be true or false; it reads as false.`);
}

/** A merchant's line at an inn (#2269): whether it is a room, and the room's beds. */
function innLineNotes(at, line, offersLodging, notes) {
  if (line.innList !== undefined && line.innList !== 'lodging' && line.innList !== 'food') notes.push(`${at}: innList should be "lodging" or "food"; it reads as food.`);
  if (line.sleeps !== undefined && !(isWhole(line.sleeps) && line.sleeps > 0)) notes.push(`${at}: sleeps should be a whole number above 0, the room's beds; it is left out.`);
  else if (line.sleeps !== undefined && line.innList !== 'lodging') notes.push(`${at}: it has beds (sleeps) and isn't a room; write innList "lodging".`);
  if (line.innList === 'lodging' && !offersLodging) notes.push(`${at}: it is a room, and the merchant's place doesn't offer "lodging"; nobody can take it.`);
}

/** A town's own rule on prices. */
function priceRuleFindings(at, rule, errors, notes) {
  if (!isObject(rule)) {
    notes.push(`${at} should be { text, factor, factors, notSold, onlySold }; the app reads no rule.`);
    return;
  }
  const percent = 'should be a whole percentage (150 is half as much again)';
  if (rule.factor !== undefined && !isWhole(rule.factor)) errors.push(`${at}.factor ${percent}.`);
  if (rule.factors !== undefined && !isObject(rule.factors)) errors.push(`${at}.factors should be { "<item category>": 150 }, each a whole percentage.`);
  for (const [kind, factor] of Object.entries(isObject(rule.factors) ? rule.factors : {})) if (!isWhole(factor)) errors.push(`${at}.factors.${kind} ${percent}.`);
  if (rule.notSold !== undefined && !isTexts(rule.notSold)) notes.push(`${at}.notSold should be a list of item categories.`);
  if (rule.onlySold !== undefined && !(isObject(rule.onlySold) && Object.values(rule.onlySold).every(isTexts))) notes.push(`${at}.onlySold should be { "<item category>": [item ids] }.`);
  if (!isText(rule.text)) notes.push(`${at} has no text; a shop then changes its prices and doesn't say why.`);
}

/** A place: what it offers, how good it is; a settlement: its prices. */
function placeFindings(place, errors, notes) {
  const at = `locations: "${label(place)}"`;
  const offers = place.offers === undefined ? [] : Array.isArray(place.offers) ? place.offers : [place.offers];
  for (const offer of offers) if (!OFFERS.includes(offer)) notes.push(`${at}: offers "${String(offer)}" isn't one the app knows (${OFFERS.join(', ')}); it is left out.`);
  if (place.quality !== undefined) {
    const parts = isObject(place.quality) ? ['lodging', 'food'].filter((part) => place.quality[part] !== undefined).map((part) => [`quality.${part}`, place.quality[part]]) : [['quality', place.quality]];
    if (parts.length === 0) notes.push(`${at}: quality should be one of ${QUALITIES}, or { lodging, food }.`);
    for (const [field, word] of parts) if (!INN_QUALITIES.includes(word)) notes.push(`${at}: ${field} "${String(word)}" isn't one the app knows (${QUALITIES}); it is left out.`);
    if (!offers.includes('lodging')) notes.push(`${at}: it has a quality and doesn't offer "lodging"; write "lodging" in offers.`);
  }
  if (isObject(place.settlement) && place.settlement.prices !== undefined) priceRuleFindings(`${at}: settlement.prices`, place.settlement.prices, errors, notes);
}

/** An entry of a list with no name (left out by the app), or with an id an earlier one has. */
function listNotes(at, list, notes) {
  const seen = new Set();
  list.forEach((entry, i) => {
    if (!isText(entry.name)) {
      notes.push(`${at}: entry ${i + 1} has no name; the app leaves it out.`);
      return;
    }
    const id = isText(entry.id) ? entry.id.trim() : entry.name.trim().toLowerCase();
    if (seen.has(id)) notes.push(`${at}: two entries have the id "${id}"; each needs its own.`);
    seen.add(id);
  });
}

/** One make of a trade; `sold` holds the ids of the trade's goods. */
function makeFindings(at, make, sold, coins, errors, notes) {
  if (make.factor !== undefined && !isWhole(make.factor)) errors.push(`${at}: factor should be a whole percentage of the item's price (200 is twice the price).`);
  if (make.price !== undefined) priceNotes(`${at}: price`, make.price, coins, notes);
  if (make.price !== undefined && make.factor !== undefined) notes.push(`${at}: it has a price and a factor; the price is read.`);
  for (const field of ['items', 'inStock']) {
    const list = make[field];
    if (list === undefined || (field === 'inStock' && typeof list === 'boolean')) continue;
    if (!isTexts(list)) notes.push(`${at}: ${field} should be ${field === 'inStock' ? 'true, false or ' : ''}a list of item ids; it is left out.`);
    else for (const id of list) if (!sold.has(stockItemId(id))) notes.push(`${at}: ${field} names "${id}", which isn't one of the trade's goods.`);
  }
}

/** One trade of a merchant. */
function tradeFindings(at, trade, coins, errors, notes) {
  if (trade.icon !== undefined && !SET_ICON_NAMES.includes(trade.icon)) notes.push(`${at}: icon "${String(trade.icon)}" isn't in the app's icon set.`);
  if (trade.specialWork !== undefined && !isText(trade.specialWork)) notes.push(`${at}: specialWork should be words, the book's line on the time for special work.`);
  if (!Array.isArray(trade.goods)) notes.push(`${at}: goods should be a list of lines ({ "itemId": … }); the trade sells nothing.`);
  const goods = Array.isArray(trade.goods) ? trade.goods : [];
  goods.forEach((line, i) => {
    const row = `${at}: goods line ${i + 1}`;
    if (!stockItemOf(line)) {
      notes.push(`${row} names no item, so the app leaves it out; give its itemId (this pack) or itemRef ("<pack>:<item id>").`);
      return;
    }
    if (line.price !== undefined) priceNotes(`${row}: price`, line.price, coins, notes);
    if (line.inStock !== undefined && typeof line.inStock !== 'boolean') notes.push(`${row}: inStock should be true or false; it is left out.`);
  });
  if (trade.makes !== undefined && !Array.isArray(trade.makes)) notes.push(`${at}: makes should be a list; the app reads none.`);
  const sold = new Set(goods.flatMap((line) => stockItemOf(line)?.id ?? []));
  const makes = entriesOf(trade, 'makes');
  listNotes(`${at}: makes`, makes, notes);
  for (const make of makes) makeFindings(`${at}: make "${label(make)}"`, make, sold, coins, errors, notes);
}

/** What a merchant buys. */
function buysFindings(at, buys, errors, notes) {
  if (buys === false) return;
  if (isText(buys)) notes.push(`${at} is words alone, which limit nothing: the merchant buys anything with a price. Write { kinds, items, share, text }, or false for nothing.`);
  else if (!isObject(buys)) notes.push(`${at} should be { kinds, items, share, text }, or false for nothing; the merchant buys anything with a price.`);
  else {
    if (buys.share !== undefined && !isWhole(buys.share)) errors.push(`${at}.share should be a whole percentage of the price (50 is half).`);
    for (const field of ['kinds', 'items']) if (buys[field] !== undefined && !isTexts(buys[field])) notes.push(`${at}.${field} should be a list of ${field === 'kinds' ? 'item categories' : 'item ids'}.`);
  }
}

/** A merchant: its trades with their goods and makes, what it buys, its service lines. */
function shopFindings(shop, coins, inns, errors, notes) {
  const at = `shops: "${label(shop)}"`;
  if (shop.trades !== undefined && !Array.isArray(shop.trades)) notes.push(`${at}: trades should be a list; the app reads the stock as one trade, "Goods".`);
  const trades = entriesOf(shop, 'trades');
  listNotes(`${at}: trades`, trades, notes);
  for (const trade of trades) tradeFindings(`${at}: trade "${label(trade)}"`, trade, coins, errors, notes);
  if (trades.length > 0 && Array.isArray(shop.stock) && shop.stock.length > 0) notes.push(`${at}: it has trades, so its stock lines are no trade of their own; put them in a trade's goods.`);
  if (shop.buys !== undefined) buysFindings(`${at}: buys`, shop.buys, errors, notes);
  const services = entriesOf(shop, 'services');
  listNotes(`${at}: services`, services, notes);
  for (const line of services) {
    termsNotes(`${at}: service "${label(line)}"`, line, coins, notes);
    innLineNotes(`${at}: service "${label(line)}"`, line, inns.has(shop.locationId), notes);
  }
}

/** The `group` mark, on a person or on a box of a place's book text. */
function groupNotes(file, notes) {
  for (const person of entriesOf(file, 'npcs')) if (person.group !== undefined && typeof person.group !== 'boolean') notes.push(`npcs: "${label(person)}": group should be true or false; it reads as false.`);
  for (const place of entriesOf(file, 'locations')) {
    const blocks = isObject(place.gm) && isObject(place.gm.text) && Array.isArray(place.gm.text.blocks) ? place.gm.text.blocks : [];
    blocks.forEach((block, i) => {
      if (!isObject(block) || block.group === undefined) return;
      const at = `locations: "${label(place)}": gm.text block ${i + 1}`;
      if (!('box' in block)) notes.push(`${at}: group is read on a box only; it is not read here.`);
      else if (typeof block.group !== 'boolean') notes.push(`${at}: group should be true or false; it reads as false.`);
    });
  }
}

/** An item on an inn's list: both words, or neither. */
function innRowNotes(item, notes) {
  if (item.establishment === undefined && item.innList === undefined) return;
  const at = `items: "${label(item)}"`;
  if (item.establishment === undefined || item.innList === undefined) notes.push(`${at}: it has ${item.innList === undefined ? 'an establishment and no innList' : 'an innList and no establishment'}; an inn lists it only with both.`);
  if (item.establishment !== undefined && !INN_QUALITIES.includes(item.establishment)) notes.push(`${at}: establishment "${String(item.establishment)}" isn't one the app knows (${QUALITIES}); no inn lists it.`);
  if (item.innList !== undefined && item.innList !== 'lodging' && item.innList !== 'food') notes.push(`${at}: innList should be "lodging" or "food"; no inn lists it.`);
}

/** What a full day of rest gives, in a rules set's `betweenAdventures`. */
function restNotes(at, rest, notes) {
  if (!isObject(rest)) {
    notes.push(`${at} should be { heal, text }; the app offers no full day of rest.`);
    return;
  }
  const dice = isText(rest.heal) && /^\d*d\d+([+-]\d+)?$/i.test(rest.heal.trim());
  if (rest.heal !== undefined && !dice && !(isWhole(rest.heal) && rest.heal > 0)) notes.push(`${at}.heal should be a whole number above 0, or dice ("1d4").`);
  if (!isText(rest.text)) notes.push(`${at} has no text, the rule in the book's words.`);
}

/** Everything this file says about the fields above, added to `errors` and `notes`. */
export function townTradeFindings(file, errors, notes) {
  const coins = coinsOf(file);
  for (const place of entriesOf(file, 'locations')) placeFindings(place, errors, notes);
  errors.push(...readArrivalArt(file).problems);
  const inns = new Set(entriesOf(file, 'locations').filter((place) => [place.offers].flat().includes('lodging')).map((place) => place.id));
  for (const shop of entriesOf(file, 'shops')) shopFindings(shop, coins, inns, errors, notes);
  groupNotes(file, notes);
  for (const item of entriesOf(file, 'items')) innRowNotes(item, notes);
  entriesOf(file, 'rulesSets').forEach((rules, i) => {
    const at = `rulesSets: "${label(rules, `#${i + 1}`)}"`;
    const section = rules.betweenAdventures;
    if (isObject(section) && section.fullDayRest !== undefined) restNotes(`${at}: betweenAdventures.fullDayRest`, section.fullDayRest, notes);
    // The rules set is on every device before a player knows the inn, so a room there would tell of it (#2269).
    for (const room of isObject(rules.downtime) ? entriesOf(rules.downtime, 'lodgings') : []) {
      if (room.placeId !== undefined) notes.push(`${at}: downtime.lodgings "${label(room)}" has a placeId; players never read such a room. Write it as a line of the inn's merchant (shops, services) with innList "lodging".`);
    }
    for (const service of isObject(rules.settlement) ? entriesOf(rules.settlement, 'services') : []) termsNotes(`${at}: settlement.services "${label(service)}"`, service, coins, notes);
  });
}
