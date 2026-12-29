// Requests module: plugs its commands into the registry (core never imports this module).
import type { CommandRegistry } from '../../core/commands.ts';
import { MONEY_CHANGER_COMMANDS } from './moneyChanger.ts';
import { REQUEST_COMMANDS } from './requests.ts';
import { SHOP_STOCK_COMMANDS } from './shopStock.ts';
import { TOWN_REQUEST_COMMANDS } from './townRequests.ts';
import { TOWN_INN_COMMANDS } from './townInn.ts';
import { TOWN_SERVICE_COMMANDS } from './townServices.ts';
import { buyInShop } from './townShopBuy.ts';
import { TOWN_SHOP_COMMANDS } from './townShops.ts';

export function registerRequests(registry: CommandRegistry): void {
  for (const command of REQUEST_COMMANDS) registry.register(command);
  for (const command of TOWN_REQUEST_COMMANDS) registry.register(command);
  for (const command of SHOP_STOCK_COMMANDS) registry.register(command);
  for (const command of TOWN_SHOP_COMMANDS) registry.register(command);
  registry.register(buyInShop);
  for (const command of MONEY_CHANGER_COMMANDS) registry.register(command);
  for (const command of TOWN_INN_COMMANDS) registry.register(command);
  for (const command of TOWN_SERVICE_COMMANDS) registry.register(command);
}
