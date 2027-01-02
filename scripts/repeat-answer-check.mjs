// A repeated request gets the same access check as the first (#2487). A database function that runs with its owner's
// rights and looks whether the same request came before (private.made_by_request, request_targets, repeated_request or
// request_join_done, or the log's own request ids) must ask who calls before it gives an earlier answer back.
// It reads the newest version of each function in supabase/migrations/, and passes a function when:
//   - the branch that gives back the row the request made (`if made is not null then …`, `if cardinality(done) > 0
//     then …`) holds a refusal of its own (42501), and that branch or a refusal before it asks who calls (WHO); or it
//     gives back what a function in ASKS answers;
//   - or, where it only asks whether this row was changed by the request (repeated_request), a refusal or a function in
//     ASKS stands before that question;
//   - or ANSWERS names it, with the reason why its repeat is safe.
// It reads text only: whether the check is the same as the first one is the reviewer's to read. So is a function with
// two versions under one name (it reads the last), and one that hands the id it found to another function.
// Run by scripts/repeat-answer-check.test.mjs, so by `npm test`.
import { withoutComments } from './migration-btrim.mjs';

/** Functions that refuse whoever may not have what they answer. */
export const ASKS = ['private.camp_entry_again', 'private.gm_timer', 'private.hold_spell_book', 'private.left_item_for', 'private.scene_suggestion_for_me', 'private.service_ask_for', 'private.service_ask_to_pay', 'private.shop_ask_for', 'private.shop_sale_for'];

const GM_ONLY = 'only the GM calls it, and it asks for the GM first';
const OWN_CAMPAIGN = 'asks first, and looks for the row in the campaign asked about';
const ID_ONLY = 'gives back only an id, no row';
const OWN_CHARACTER = 'private.inn_guest asks for the character first, and the repeat gives back only an id';
const OWN_REQUEST = 'private.stored_ask_for asks for the request first, and the repeat gives back only the id that the caller named';
const NO_ROW = 'asks first, and the repeat gives back no row the request made';

/** Functions whose repeat is safe another way: why. */
export const ANSWERS = {
  'public.destroy_treasure': GM_ONLY,
  'public.end_hook': GM_ONLY,
  'public.give_treasure_outside': GM_ONLY,
  'public.end_town_rest': GM_ONLY,
  'public.set_town_rest_end': GM_ONLY,
  'public.ready_place_row': GM_ONLY,
  'public.show_magic_row': GM_ONLY,
  'public.show_picture': GM_ONLY,
  'public.show_place_row': GM_ONLY,
  'public.take_back_added': GM_ONLY,
  'public.add_spell_book': 'private.hold_spell_books_of asks first, and the row is looked for among that character\'s books',
  'private.pay_price': 'only the database\'s own functions call it, after they ask, and the repeat gives back no row',
  'public.add_to_town_shop': OWN_CAMPAIGN,
  'public.answer_town_leaving': 'private.inn_guest asks for the character first, and the repeat gives back only the id of an answer to the same question',
  'public.ask_in_town_shop': 'asks for the character first, and the repeat gives back only an id',
  'public.ask_stored_coins': OWN_CHARACTER,
  'public.ask_town_service': OWN_CHARACTER,
  'public.ask_town_shop_in_words': OWN_CHARACTER,
  'public.ask_town_shop_to_buy': OWN_CHARACTER,
  'public.buy_at_town_inn': OWN_CHARACTER,
  'public.buy_in_town_shop': 'asks for the character first, and the repeat gives back only an id',
  'public.buy_service_ask': 'private.service_ask_to_pay asks for the ask first, and the repeat gives back only an id',
  'public.buy_service_thing': OWN_CHARACTER,
  'public.buy_shop_ask': 'private.shop_ask_for asks for the ask first, and the repeat gives back only an id',
  'public.cancel_stored_coins': OWN_REQUEST,
  'public.give_up_town_room': OWN_CHARACTER,
  'public.give_stored_coins': OWN_REQUEST,
  'public.leave_at_town_service': OWN_CHARACTER,
  'public.leave_for_service_ask': 'private.service_ask_to_pay asks for the ask first, and the repeat gives back only an id',
  'public.leave_town_room': OWN_CHARACTER,
  'public.move_in_town': 'asks for each character first, and gives back only their rows in the campaign asked about',
  'public.pay_lifestyle_day': OWN_CHARACTER,
  'public.pay_town_night': OWN_CHARACTER,
  'public.pay_town_service': OWN_CHARACTER,
  'public.pick_lifestyle': OWN_CHARACTER,
  'public.heal_in_town': OWN_CHARACTER,
  'public.prepare_in_town': OWN_CHARACTER,
  'public.rest_in_town': OWN_CHARACTER,
  'public.sell_in_town_shop': OWN_CHARACTER,
  'public.sell_shop_offer': 'private.shop_sale_for asks for the ask first, and the repeat gives back only an id',
  'public.set_in_town_shop': OWN_CAMPAIGN,
  'public.share_town_room': OWN_CHARACTER,
  'public.store_coins_in_town': OWN_CHARACTER,
  'public.take_stored_coins': OWN_CHARACTER,
  'public.take_town_room': OWN_CHARACTER,
  'public.clear_group_plan': OWN_CAMPAIGN,
  'public.put_added_away': OWN_CAMPAIGN,
  'public.set_group_plan': OWN_CAMPAIGN,
  'public.start_night': OWN_CAMPAIGN,
  'public.share_out_party_xp': 'gives back only the shares whose campaign the caller is the GM of',
  'public.create_campaign': ID_ONLY,
  'public.end_condition': ID_ONLY,
  'public.join_added_line': ID_ONLY,
  'public.mark_condition': ID_ONLY,
  'public.move_into_stack': ID_ONLY,
  'public.remove_player': ID_ONLY,
  'public.give_find': 'asks first, looks for its line in the campaign asked about, and gives back only that line\'s id',
  'public.cast_spell': NO_ROW,
  'public.copy_spell': NO_ROW,
  'public.give_xp': NO_ROW,
  'public.undo_find': NO_ROW,
  'public.put_away_scene_suggestion': 'private.scene_suggestion_for_me asks first, and its answer is what the repeat gives back',
  'private.log_audience_travel_groups': 'tells the log who reads a line, and gives back no row',
  'public.not_yet_training': 'the same condition asks for the GM of the training\'s campaign, before it looks for the request',
};

const LOOKS = /private\.(made_by_request|request_targets|repeated_request|request_join_done)\s*\(/i;
const REFUSES = /errcode\s*=\s*'42501'/i;
const WHO = /private\.(?:is_gm|is_member|in_my_group|may_play|owns_actor_of|owns_purse)\s*\(|\b(?:from|join)\s+public\.members\b/i;

/** The lookups themselves, which give nothing to a person. */
const LOOKUPS = ['private.made_by_request', 'private.request_targets', 'private.repeated_request', 'private.request_join_done'];

/** The newest version of each function: name -> { file, text }, comments blanked. */
export function newestFunctions(migrations) {
  const newest = new Map();
  for (const { name, sql } of [...migrations].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const plain = withoutComments(sql);
    for (const made of plain.matchAll(/\bcreate\s+(?:or\s+replace\s+)?function\s+([a-z_]\w*\.[a-z_]\w*)\s*\(/gi)) {
      const rest = plain.slice(made.index);
      const quote = /\bas\s+(\$\w*\$)/i.exec(rest);
      if (!quote) continue;
      const from = quote.index + quote[0].length;
      const end = rest.indexOf(quote[1], from);
      // Up to the statement's end: `security definer` may stand after the body too.
      const close = end < 0 ? -1 : rest.indexOf(';', end);
      newest.set(made[1].toLowerCase(), { file: name, text: rest.slice(0, close < 0 ? undefined : close) });
    }
  }
  return newest;
}

/** The text of the `if` that starts at `from`, up to its own `end if` or its first `else`. */
function branchAt(text, from) {
  let depth = 0;
  // An `if` in a quoted string is a word, not a step.
  const steps = text.slice(from).replace(/'(?:[^']|'')*'/g, (said) => ' '.repeat(said.length));
  for (const word of steps.matchAll(/\bend\s+if\b|\bif\b(?!\s+(?:not\s+)?exists\s*\w+\.)|\bels(?:e|if)\b/gi)) {
    const said = word[0].toLowerCase();
    if (/^end/.test(said)) depth -= 1;
    else if (said === 'if') depth += 1;
    if (depth === 0 || (depth === 1 && said.startsWith('els'))) return text.slice(from, from + word.index);
  }
  return text.slice(from);
}

/** Why one function's repeat is not safe as far as its text shows; null when it is, or when it looks for no repeat. */
export function problemOf(text) {
  const ownRead = /private\.request_tag\s*\(/i.test(text) && /\bfrom\s+public\.events\b/i.test(text);
  // A function without its owner's rights reads the row by the table's own read rule; a trigger answers nobody.
  if (!/\bsecurity\s+definer\b/i.test(text) || /\breturns\s+trigger\b/i.test(text) || !(LOOKS.test(text) || ownRead)) return null;
  const asks = (part, before = '') => (REFUSES.test(part) && (WHO.test(part) || (REFUSES.test(before) && WHO.test(before)))) || ASKS.some((name) => part.includes(`${name}(`));
  // The names that hold what the request made.
  const finders = [...text.matchAll(/\b(\w+)\s+(?:uuid(?:\[\])?\s*)?:=\s*private\.(?:made_by_request|request_targets)\s*\(/gi)].map((m) => m[1]);
  let branches = 0;
  for (const name of new Set(finders)) {
    for (const start of text.matchAll(new RegExp(`\\bif\\s+(?:${name}\\s+is\\s+not\\s+null|cardinality\\(${name}\\)\\s*>\\s*0)\\s+then\\b`, 'gi'))) {
      branches += 1;
      if (!asks(branchAt(text, start.index), text.slice(0, start.index))) return 'gives back the row its request made with no check of who calls in that branch';
    }
  }
  const asked = /private\.repeated_request\s*\(/i.exec(text);
  if (asked && !asks(text.slice(0, asked.index))) return 'looks whether the request changed a row before it asks who calls';
  const inline = /private\.(?:made_by_request|request_targets|request_join_done)\s*\(/i.test(text) || ownRead;
  return branches > 0 || (asked && !inline) ? null : 'finds what its request made in a way this check cannot read';
}

/** One line per function whose repeat is not safe, and per name in ANSWERS that no longer needs to be there. */
export function repeatProblems(migrations, answers = ANSWERS) {
  const newest = newestFunctions(migrations);
  const problems = [];
  for (const [name, { file, text }] of newest) {
    const why = LOOKUPS.includes(name) ? null : problemOf(text);
    if (why && !(name in answers)) problems.push(`${name} (${file}) ${why}. Ask of the row before it is given back, as public.ask_training does, or name it in ANSWERS with the reason.`);
  }
  for (const name of Object.keys(answers)) {
    if (!newest.has(name)) problems.push(`ANSWERS names ${name}, which no migration makes.`);
    else if (!problemOf(newest.get(name).text)) problems.push(`ANSWERS names ${name}, which asks by itself now. Take it out.`);
  }
  return problems;
}
