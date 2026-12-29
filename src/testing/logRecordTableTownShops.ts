// The log's record, the rows of a town's shop (#2257; src/modules/requests/townShops.ts), added after the record's base.
// Never edited to pass. The other values each command can leave are townShops.test.ts's. Invented names (hard rule 2).
import { event, gmReads, type LogRecordRow } from './logRecordParts.ts';

const row = (label: string, sentence: string, value: unknown): LogRecordRow => ({
  label, names: gmReads, sentence, events: [event(label, 'town_shop_marks', 'mark-1', null, { value })],
});

export const LOG_RECORD: LogRecordRow[] = [
  row('shop.setStock', 'You took an item out of stock at a shop.', false),
  row('shop.setPrice', 'You set a price at a shop.', { heron: 2 }),
  row('shop.showMake', 'You showed players a make at a shop.', true),
  row('shop.setBuying', 'You stopped a shop buying used items.', false),
  row('shop.addItem', 'You added Bent hook to a shop.', { name: 'Bent hook' }),
  // #2259: a purchase, its sum and its count from the line's own record.
  {
    label: 'shop.buy', names: gmReads, sentence: 'You bought Tarred twine ×2 for Wren (4 heron).',
    events: [
      event('shop.buy', 'inventory_lines', 'line-twine', null, { name: 'Tarred twine', qty: 2, actor_id: 'actor-wren' }, { reason: JSON.stringify({ bought: { who: 'actor-wren', count: 2, name: 'Tarred twine', sum: { heron: 4 } } }) }),
    ],
  },
];
