// The kinds of request that a town has (private.is_town_request). Each has its own reads and commands, and the lists of
// requests.ts leave them out.

/** An ask at a shop, for a thing of the shop (#2261) or in the player's own words (#2262): townOrders.ts. */
export const [SHOP_ASK, SHOP_ASK_WORDS] = ['shopAsk', 'shopAskWords'] as const;
export const isShopAsk = (kind: unknown): boolean => kind === SHOP_ASK || kind === SHOP_ASK_WORDS;
/** A thing offered to a shop (#2263): townSell.ts. */
export const SHOP_SELL = 'shopSell';
/** A service that a player asks for (#2680): townServiceAsks.ts. */
export const SERVICE_ASK = 'serviceAsk';
export const isTownRequest = (kind: unknown): boolean => isShopAsk(kind) || kind === SHOP_SELL || kind === SERVICE_ASK;
