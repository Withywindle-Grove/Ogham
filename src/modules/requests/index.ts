// Requests module: plugs its commands into the registry (core never imports this module).
import type { CommandRegistry } from '../../core/commands.ts';
import { MONEY_CHANGER_COMMANDS } from './moneyChanger.ts';
import { REQUEST_COMMANDS } from './requests.ts';
import { SHOP_STOCK_COMMANDS } from './shopStock.ts';
import { TOWN_REQUEST_COMMANDS } from './townRequests.ts';
import { TOWN_INN_COMMANDS } from './townInn.ts';
import { LIFESTYLE_COMMANDS, LIVING_DAY, daySentence } from './townLifestyle.ts';
import { STORED_COIN_COMMANDS } from './storedCoins.ts';
import { TOWN_LEFT_ITEM_COMMANDS } from './townLeftItems.ts';
import { giveUpRoom, NIGHT, nightSentence, payNight } from './townNights.ts';
import { answerLeaving, LEFT_TOWN, leftSentence } from './townLeaving.ts';
import { SHOP_ASK_COMMANDS } from './townOrders.ts';
import { WAKING_COMMANDS } from './townHeal.ts';
import { REST_COMMANDS, REST_NIGHT, restSentence } from './townRest.ts';
import { SHOP_SELL_COMMANDS } from './townSell.ts';
import { SERVICE_ASK_COMMANDS } from './townServiceAsks.ts';
import { TOWN_SERVICE_COMMANDS } from './townServices.ts';
import { buyInShop } from './townShopBuy.ts';
import { TOWN_SHOP_COMMANDS } from './townShops.ts';

export function registerRequests(registry: CommandRegistry): void {
  for (const command of REQUEST_COMMANDS) registry.register(command);
  for (const command of TOWN_REQUEST_COMMANDS) registry.register(command);
  for (const command of SHOP_STOCK_COMMANDS) registry.register(command);
  for (const command of TOWN_SHOP_COMMANDS) registry.register(command);
  registry.register(buyInShop);
  for (const command of SHOP_ASK_COMMANDS) registry.register(command);
  for (const command of SHOP_SELL_COMMANDS) registry.register(command);
  for (const command of MONEY_CHANGER_COMMANDS) registry.register(command);
  for (const command of TOWN_INN_COMMANDS) registry.register(command);
  registry.register(payNight);
  registry.register(giveUpRoom);
  for (const command of LIFESTYLE_COMMANDS) registry.register(command);
  for (const command of REST_COMMANDS) registry.register(command);
  for (const command of WAKING_COMMANDS) registry.register(command);
  registry.register(answerLeaving);
  // What dawn or dusk did to a room, written by the database as the clock moves (#2271).
  registry.registerKind(NIGHT, { describe: nightSentence });
  registry.registerKind(LIVING_DAY, { describe: daySentence });
  registry.registerKind(REST_NIGHT, { describe: restSentence });
  registry.registerKind(LEFT_TOWN, { describe: leftSentence });
  for (const command of TOWN_SERVICE_COMMANDS) registry.register(command);
  for (const command of SERVICE_ASK_COMMANDS) registry.register(command);
  for (const command of STORED_COIN_COMMANDS) registry.register(command);
  for (const command of TOWN_LEFT_ITEM_COMMANDS) registry.register(command);
}
