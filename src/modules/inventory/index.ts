// The inventory module: items on characters and in the Party stash (M4).
import type { CommandRegistry } from '../../core/commands.ts';
import { recharge, revealCharges, revealSpent, setCharges, useCharge } from './charges.ts';
import { endCondition, markCondition } from './markCondition.ts';
import { setCarryingTreasure } from './treasureSwitch.ts';
import { addCoin, giveCoin, removeCoin, spendCoin, takeCoin } from './purse.ts';
import { putAddedAway, takeBackAdded } from './addedNotes.ts';
import { divideStash } from './stashDivide.ts';
import { loadTierSentence, showAllSentence } from './itemLog.ts';
import { startingCoinSentence } from './purseLog.ts';
import { addItem, approveItem, declineItem, editItemLook, emptyContainer, equipAnyway, equipItem, giveAway, hideFromAtHand, moveItem, noteRuleSkipped, pinItem, removeItem, revealItemField, setBaseArmour, setItemQty, setWeaponMode, takeBackItem, tellItem, untellItem, useItem } from './inventory.ts';

export function registerInventory(registry: CommandRegistry): void {
  registry.register(addItem);
  registry.register(removeItem);
  registry.register(takeBackItem);
  registry.register(setItemQty);
  registry.register(useItem);
  registry.register(setWeaponMode);
  registry.register(equipItem);
  registry.register(equipAnyway);
  registry.register(noteRuleSkipped);
  registry.register(moveItem);
  registry.register(revealItemField);
  // K22b: the GM tells a hidden fact, and edits what players see of an item.
  registry.register(tellItem);
  registry.register(editItemLook);
  registry.register(pinItem);
  registry.register(setBaseArmour);
  registry.register(hideFromAtHand);
  registry.register(approveItem);
  registry.register(giveAway);
  registry.register(declineItem);
  registry.register(setCharges);
  registry.register(useCharge);
  registry.register(recharge);
  registry.register(revealSpent);
  registry.register(revealCharges);
  registry.register(emptyContainer);
  registry.register(setCarryingTreasure);
  // December step 6b: the purse commands.
  registry.register(addCoin);
  registry.register(removeCoin);
  registry.register(spendCoin);
  registry.register(giveCoin);
  registry.register(takeCoin);
  // PM2 (#1825): the GM's note on what a player added.
  registry.register(putAddedAway);
  registry.register(takeBackAdded);
  // MG-1 (#1031): divide the stash in one step, and the GM hides a told fact again.
  registry.register(divideStash);
  registry.register(untellItem);
  // KM1 (#1869): conditions on things.
  registry.register(markCondition);
  registry.register(endCondition);
  // LW8: the kinds no command is named for: a load's tier and the starting coin (the database writes them), and who sees every item in Add item
  // (retired in M4, kept for the lines already logged).
  registry.registerKind('load.tier', { describe: loadTierSentence });
  registry.registerKind('character.startingCoin', { describe: startingCoinSentence });
  registry.registerKind('inventory.showAll', { describe: showAllSentence });
}
