// The inventory's commands and the shop's stock, each with the row it answers (FX3-15, #866; answeredRows.ts).
import { putAddedAway } from '../../modules/inventory/addedNotes.ts';
import { recharge, useCharge } from '../../modules/inventory/charges.ts';
import {
  addItem,
  editItemLook,
  emptyContainer,
  equipAnyway,
  equipItem,
  approveItem,
  declineItem,
  giveAway,
  moveItem,
  pinItem,
  removeItem,
  setBaseArmour,
  setWeaponMode,
  takeBackItem,
  tellItem,
  untellItem,
  useItem,
} from '../../modules/inventory/inventory.ts';
import { endCondition, markCondition } from '../../modules/inventory/markCondition.ts';
import { setCarryingTreasure } from '../../modules/inventory/treasureSwitch.ts';
import { resetStock, setStock } from '../../modules/requests/shopStock.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

const rope = { libraryEntryId: null, name: 'Coil of rope', category: 'gear', weightCoin: 1, slots: 1, stack: 1 };

/** A stock row at the stall on day 1, as set_shop_stock leaves it. */
const stockRow = (w: RowWorld, itemId: string, answer: 'in' | 'out' | 'undecided') => {
  const id = `stock-${itemId}`;
  w.fake.tables.shop_stock.push({ id, campaign_id: w.campaignId, service_id: 'stall', item_id: itemId, day: 1, answer, undone: false, version: 1 });
  return id;
};

export const INVENTORY_ROW_CASES: RowCase[] = [
  // The GM's note on what a player added (#1825): the event is on its mark.
  rowCase('the GM puts away the note on what a player added', putAddedAway, 'gm', (w) => {
    const line = w.line(w.wren);
    const whole = { ...w.fake.tables.inventory_lines.find((l) => l.id === line.id), how_got: 'found', approval: 'approved' };
    w.fake.tables.events.push({ id: 'event-add', seq: 1, campaign_id: w.campaignId, type: 'inventory.add', level: 'simple', actor_user_id: w.player.id, target_table: 'inventory_lines', target_id: line.id, before: null, after: whole, reverts_event_id: null, audience: 'all', reveal_at: 'now', created_at: '2026-12-25T12:00:00Z' });
    return { campaignId: w.campaignId, playerUserId: w.player.id, through: 1 };
  }, { table: 'added_note_marks' }),
  // Making a line can't be undone (hard rule 4: inventory.add names no undo kind); its row still holds the event.
  rowCase('a player adds a thing to their pack', addItem, 'player', (w) => ({ carrier: w.wren, item: rope, qty: 2, howGot: 'found' as const }), { noUndo: true }),
  // A thing that joins a same-name stack (Q2, sw-4): the stack holds the event, and Undo takes the added count back off.
  rowCase('a player adds a thing that joins a stack in their pack', addItem, 'player', (w) => {
    w.fake.tables.packs.push({ id: 'pack-fen', owner_user_id: w.gm.id, campaign_id: null, name: 'Fen kit', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-11-21T12:00:00Z', extra_meta: {} });
    w.fake.tables.library_entries.push({ id: 'entry-reeds', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'reeds', name: 'Reed dart', data: { category: 'gear', stack: 20 } });
    w.fake.tables.campaign_packs.push({ id: 'link-fen', campaign_id: w.campaignId, pack_id: 'pack-fen', pack_name: 'Fen kit', option_choices: {}, overrides: {}, priority: 1 });
    w.line(w.wren, { name: 'Reed dart', stack: 20, library_entry_id: 'entry-reeds', qty: 4 });
    return { carrier: w.wren, item: { ...rope, libraryEntryId: 'entry-reeds', name: 'Reed dart', stack: 20 }, qty: 2, howGot: 'found' as const };
  }),
  rowCase('a player drops some of a stack', removeItem, 'player', (w) => ({ line: w.line(w.wren), qty: 1, of: 3 })),
  rowCase('a player drops all of a stack (the line goes)', removeItem, 'player', (w) => ({ line: w.line(w.wren), qty: 3, of: 3 })),
  rowCase('a player takes back some of what they added', takeBackItem, 'player', (w) => ({ line: w.line(w.wren), qty: 1, of: 3 })),
  rowCase('a player takes back all of it (the line goes)', takeBackItem, 'player', (w) => ({ line: w.line(w.wren), qty: 3, of: 3 })),
  rowCase('a player uses one of a stack up', useItem, 'player', (w) => ({ line: w.line(w.wren), of: 3, verb: 'Use' as const })),
  rowCase('a player uses up the last one', useItem, 'player', (w) => ({ line: w.line(w.wren, { qty: 1 }), of: 1, verb: 'Drink' as const })),
  rowCase('a player pins a thing to At hand', pinItem, 'player', (w) => ({ line: w.line(w.wren, { qty: 1 }), pinned: true })),
  rowCase("a player picks a weapon's mode", setWeaponMode, 'player', (w) => ({ line: w.line(w.wren, { category: 'weapon', qty: 1 }), modeId: 'reed-darts' })),
  rowCase('a player puts a thing in hand', equipItem, 'player', (w) => ({ line: w.line(w.wren, { qty: 1 }), equipped: true })),
  rowCase('a player puts a thing in hand despite a warning (sc-3)', equipAnyway, 'player', (w) => ({ line: w.line(w.wren, { qty: 1 }) })),
  rowCase('a player puts a whole stack in the Party stash', moveItem, 'player', (w) => ({ line: w.line(w.wren), to: w.stash, qty: 3, of: 3 })),
  rowCase('a player puts part of a stack in the Party stash (it splits)', moveItem, 'player', (w) => ({ line: w.line(w.wren), to: w.stash, qty: 1, of: 3 })),
  rowCase('a player gives a whole stack away', giveAway, 'player', (w) => ({ line: w.line(w.wren), qty: 3, of: 3, to: 'The ferryman' })),
  rowCase('a player gives part of a stack away', giveAway, 'player', (w) => ({ line: w.line(w.wren), qty: 1, of: 3, to: 'The ferryman' })),
  rowCase("the GM approves a player's made thing (MG-3)", approveItem, 'gm', (w) => ({ line: w.line(w.wren, { qty: 1, approval: 'pending' }) })),
  rowCase("the GM approves a made thing with Edit's changes (MG-3)", approveItem, 'gm', (w) => ({
    line: w.line(w.wren, { qty: 1, approval: 'pending' }),
    edits: { name: 'Bone whistle of the fen', weightCoin: 2, slots: null, category: 'gear', qty: 2, details: { description: 'Shrill.' } },
  })),
  rowCase("the GM sends a player's made thing back (MG-3; the line goes)", declineItem, 'gm', (w) => ({ line: w.line(w.wren, { qty: 1, approval: 'pending' }) })),
  rowCase("a player empties a bag's things out (dropped)", emptyContainer, 'player', (w) => {
    const bag = w.line(w.wren, { name: 'Sack', qty: 1 });
    w.line(w.wren, { container_line_id: bag.id });
    w.line(w.wren, { container_line_id: bag.id, name: 'Eel trap' });
    return { line: bag, to: 'drop' as const };
  }),
  rowCase("the GM picks a magic armour's base", setBaseArmour, 'gm', (w) => ({
    line: { ...w.line(w.wren, { category: 'armour', qty: 1, item_data: { armour: { baseArmour: { choose: ['reed-mail', 'eel-hide'] } } } }), baseArmourId: null },
    baseArmourId: 'reed-mail',
  })),
  rowCase('the GM tells the players how many charges a thing has', tellItem, 'gm', (w) => {
    const line = w.line(w.wren, { category: 'wand', qty: 1, charges_hidden: true });
    w.fake.tables.inventory_line_secrets.push({ id: line.id, campaign_id: w.campaignId, charges_total: 4, spent: false } as never);
    return { line, fact: 'charges' as const };
  }),
  // MG-1 (B3): the line whose told curse the GM hides again; Undo tells it again.
  rowCase('the GM hides a told curse again', untellItem, 'gm', (w) => {
    w.fake.tables.packs.push({ id: 'pack-weir', owner_user_id: w.gm.id, campaign_id: null, name: 'Weir finds', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-12-10T12:00:00Z', extra_meta: {} });
    w.fake.tables.library_entries.push({ id: 'entry-eel-ring', pack_id: 'pack-weir', kind: 'item', pack_entry_id: 'eel-ring', name: 'Ring of the eel', data: { category: 'ring' } });
    const line = w.line(w.wren, { category: 'ring', qty: 1, source_pack_id: 'pack-weir', source_entry_id: 'eel-ring', revealed_fields: ['magic', 'cursed'], item_data: { cursed: true } });
    return { line, fact: 'cursed' as const };
  }),
  rowCase('the GM changes what the players see of a thing', editItemLook, 'gm', (w) => ({ line: w.line(w.wren, { qty: 1 }), appearsAs: 'A knotted cord', noticed: 'It smells of the river.' })),
  rowCase('a player marks a whole stack with a condition', markCondition, 'player', (w) => ({ line: w.line(w.wren), qty: 3, condition: { name: 'Damp', words: '' } })),
  rowCase('a player marks part of a stack with a condition (it splits)', markCondition, 'player', (w) => ({ line: w.line(w.wren), qty: 1, condition: { name: 'Damp', words: '' } })),
  rowCase('a player ends a condition', endCondition, 'player', (w) => ({ line: w.line(w.wren, { conditions: [{ id: 'bent', name: 'Bent' }] }), conditionId: 'bent' })),
  rowCase('a player spends a charge', useCharge, 'player', (w) => ({ line: w.line(w.wren, { category: 'wand', qty: 1, charges_left: 2 }), hidden: false })),
  rowCase('the GM recharges a thing whose charges show', recharge, 'gm', (w) => ({ line: w.line(w.wren, { category: 'wand', qty: 1, charges_left: 1 }), amount: 2, hidden: false }), { table: 'inventory_lines' }),
  // Review of #784, finding 2: the line shows as not spent already, so only its secret row changes and holds the event.
  rowCase(
    'the GM recharges a thing whose charges are hidden',
    recharge,
    'gm',
    (w) => {
      const line = w.line(w.wren, { category: 'wand', qty: 1, charges_hidden: true, spent_shown: false });
      w.fake.tables.inventory_line_secrets.push({ id: line.id, campaign_id: w.campaignId, charges_total: 3, spent: false, last_roll: null } as never);
      return { line, amount: 2, hidden: true };
    },
    { table: 'inventory_line_secrets' },
  ),
  rowCase('the GM switches Carrying treasure on for a character', setCarryingTreasure, 'gm', (w) => ({ carrier: w.wren, on: true })),
  rowCase('the GM sets a thing in stock for the day', setStock, 'gm', (w) => ({ campaignId: w.campaignId, serviceId: 'stall', itemId: 'eel-trap', day: 1, answer: 'in' as const })),
  // Review of #784, finding 1: a row already on "?" comes first and holds no event of this Reset.
  rowCase("the GM resets the day's stock, one row already on “?”", resetStock, 'gm', (w) => {
    stockRow(w, 'cord', 'undecided');
    stockRow(w, 'lamp', 'in');
    return { campaignId: w.campaignId, serviceId: 'stall', day: 1, itemIds: ['cord', 'lamp'] };
  }),
];
