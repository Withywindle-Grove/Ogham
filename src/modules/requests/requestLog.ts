// The requests module's log lines (LW11, #1526; spec log-words-rest, "LW6 to LW11"): a request sent, taken back,
// answered, replied to and entered, escape rolls asked for, a purchase undone, a lodging picked and an Ask for….
// Moved word for word from core's describeEntry. Who did it and the names' maps are LogWords'.
import type { LogSentence } from '../../core/events.ts';
import { possessive } from '../../core/nameWords.ts';

// Requests (M5 step 12): a player asks, the GM answers; the requester reads their own lines, the GM every one.
export const requestSendSentence: LogSentence = (entry, { by, named, names }) => {
  const made = entry.events.find((e) => e.targetTable === 'requests' && e.before === null)?.after ?? entry.main.after ?? {};
  return by(`asked the GM for ${named(names.characters, made.actor_id, 'a character')}: “${String(made.text ?? '')}”`);
};

export const requestWithdrawSentence: LogSentence = (_entry, { by }) => by('took back a request');

// M5b step 6e: a lodging picked from the town's list.
export const townStaySentence: LogSentence = (entry, { by, named, names }) => {
  const made = entry.events.find((e) => e.targetTable === 'requests' && e.before === null)?.after ?? entry.main.after ?? {};
  const cost = typeof made.cost_text === 'string' && made.cost_text ? `, ${made.cost_text}` : '';
  return by(`${String(made.text ?? 'chose a lodging').replace(/^Staying at/, 'chose to stay at')} for ${named(names.characters, made.actor_id, 'a character')}${cost}`);
};

// TC12 (tn-7, tn-8): Ask for…, answered at once from the day's stock, or sent on to the GM when not decided.
export const townAskForSentence: LogSentence = (entry, { by, named, names }) => {
  const made = entry.events.find((e) => e.targetTable === 'requests' && e.before === null)?.after ?? entry.main.after ?? {};
  const answer = made.answer && typeof made.answer === 'object' ? (made.answer as Record<string, unknown>) : {};
  const whose = named(names.characters, made.actor_id, 'a character');
  const asked = `asked for ${whose}: “${String(made.text ?? '')}”`;
  if (made.status === 'answered' && answer.kind === 'buy') return by(`${asked}, ${answer.result === 'inStock' ? `In stock: ${String(answer.price ?? '')}` : 'Not here'} (today's stock)`);
  return by(`${asked}, sent to the GM`);
};

// M5b step 6e: a reply to a priced answer (buy it or leave it, an offer).
export const requestReplySentence: LogSentence = (entry, { by }) => {
  const reply = entry.events.find((e) => e.targetTable === 'requests' && e.before && e.after)?.after ?? entry.main.after ?? {};
  const answer = reply.answer && typeof reply.answer === 'object' ? (reply.answer as Record<string, unknown>) : {};
  const price = typeof answer.price === 'string' && answer.price ? ` for ${answer.price}` : '';
  const yes = reply.reply === 'accept';
  const what = reply.kind === 'sell' ? (yes ? `accepted the offer${price}` : 'declined the offer') : yes ? `bought it${price}` : 'left it';
  return by(`${what}: “${String(reply.text ?? '')}”`);
};

// W11b (bu-1): a purchase undone by its buyer: the bought item out of the pack (the line kept in the log).
export const requestUndoBuySentence: LogSentence = (entry, { by }) => {
  const gone = entry.events.find((e) => e.targetTable === 'inventory_lines')?.before ?? {};
  return by(`undid buying ${String(gone.name ?? 'an item')}`);
};

export const requestEnterSentence: LogSentence = (entry, { by, named, names }) =>
  by(`entered ${possessive(named(names.characters, (entry.main.after ?? {}).actor_id, 'the party'))} escape roll`);

export const requestAnswerSentence: LogSentence = (entry, { by, named, names }) => {
  const after = entry.main.after ?? {};
  const answer = after.answer && typeof after.answer === 'object' ? (after.answer as Record<string, unknown>) : {};
  const whose = named(names.characters, after.actor_id, 'the party');
  if (answer.kind === 'escape') return by(`sent ${whose} the way out: ${answer.out === true ? 'out safely' : 'lost below'}`);
  // M5b step 6e: buying (In stock, Not here, Price…) and selling (an offer), the price in words.
  if (answer.kind === 'buy') {
    const said = answer.result === 'notHere' ? 'Not here' : `${answer.result === 'inStock' ? 'In stock' : 'Priced'}, ${String(answer.price ?? '')}`;
    return by(`answered ${whose} “${String(after.text ?? '')}”: ${said}`);
  }
  if (answer.kind === 'offer') return by(`offered ${whose} ${String(answer.price ?? '')} for “${String(after.text ?? '')}”`);
  const turns = typeof answer.turns === 'number' && answer.turns > 0 ? `, ${answer.turns} ${answer.turns === 1 ? 'turn' : 'turns'}` : '';
  const note = typeof answer.note === 'string' && answer.note.trim() ? `, ${answer.note.trim()}` : '';
  // A secret activity accepted (M5b step 3, S4-3): its cost came off the group's budget in the same answer.
  const travel = entry.events.find((e) => e.targetTable === 'travel_groups' && e.before && e.after);
  const points = travel ? Number((travel.after as Record<string, unknown>).spent ?? 0) - Number((travel.before as Record<string, unknown>).spent ?? 0) : 0;
  const cost = points > 0 ? `, ${points} ${points === 1 ? 'point' : 'points'}` : '';
  const what = after.kind === 'secretActivity' && typeof after.text === 'string' && after.text ? ` ${after.text}` : '';
  return by(`answered ${whose}${what}: ${answer.yes === true ? `Yes${turns}${cost}` : 'No'}${note}`);
};

export const requestAskSentence: LogSentence = (entry, { by }) => {
  const count = entry.events.filter((e) => e.targetTable === 'requests' && e.before === null).length;
  return by(count === 1 ? 'asked for an escape roll' : `asked for ${count} escape rolls`);
};
