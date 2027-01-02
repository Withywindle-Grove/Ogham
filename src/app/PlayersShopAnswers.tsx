// The answers of a town's shops to the reader's own character, on their Scene (#2261 to #2263; docs/specs/town.md, TWN8;
// picture M45): a tile for each among the notices, and what its tap opens. They come from the campaign store, which holds
// this character's asks alone (L8): a tile comes when the GM has answered, and goes when the player has.
import { useMemo, useState, type ReactNode } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { coinLine, denominationsOf } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { ShopAsk } from '../modules/requests/townOrders.ts';
import type { SaleAsk } from '../modules/requests/townSell.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ASK_WORDS, askName } from './askWords.ts';
import { useLogChanged } from './campaignLog.tsx';
import { PlayersAnswersContext, type ShopAnswerTile } from './playersAnswers.ts';
import { SaleAnswerPopUp } from './SaleAnswerPopUp.tsx';
import { ShopAskPopUp } from './ShopAskPopUp.tsx';
import { usePack, usePlayersScene } from './useCampaignStore.ts';
import { useOpenRead } from './useOpenRead.tsx';
import { useSaleAsks } from './useSaleAsks.tsx';
import { useShopAsks } from './useShopAsks.tsx';

const NONE: readonly never[] = [];
/** Its answer came, and the player has not answered it. */
const answered = (ask: ShopAsk | SaleAsk) => ask.state === 'offer' || ask.state === 'notAvailable';

/** An open answer, with what its pop-up reads when it opens: the purse, and the clock's units for the day. */
function OpenAnswer({ db, user, character, setting, ask, sale, onClose }: { db: Db; user: CurrentUser; character: Buyer; setting: CampaignSetting | null; ask: ShopAsk | undefined; sale: SaleAsk | undefined; onClose: () => void }) {
  const { campaignId } = character;
  const { sheet, explain } = useBlockedSheet();
  const logChanged = useLogChanged();
  const purse = usePack(db, user.id, campaignId).value?.purses.get(character.id) ?? null;
  const { value: read } = useOpenRead(campaignId, async () => ({ settings: await loadCampaignSettings(db, campaignId) }));
  const coins = useMemo(() => denominationsOf(setting?.rulesSets ?? []), [setting]);
  const units = read && setting ? campaignUnits(read.settings, setting.rulesSets) : null;
  const asks = useShopAsks({ db, user, character, coins, explain, onDone: onClose });
  const sales = useSaleAsks({
    db,
    user,
    seller: character,
    explain,
    onDone: () => {
      logChanged();
      onClose();
    },
  });
  return (
    <>
      {ask && <ShopAskPopUp ask={ask} setting={setting} coins={coins} units={units} purse={purse && coinLine(coins, purse)} acts={asks} onClose={onClose} />}
      {sale && <SaleAnswerPopUp ask={sale} coins={coins} acts={sales} onClose={onClose} />}
      {sheet}
    </>
  );
}

/** `active`: the Scene shows. */
export function PlayersShopAnswers({ db, user, character, setting, active, children }: { db: Db; user: CurrentUser; character: Buyer; setting: CampaignSetting | null; active: boolean; children: ReactNode }) {
  const town = usePlayersScene(db, user.id, character.campaignId).value?.town;
  /** The answer that is open; null: closed again, while what a refusal said still stands. */
  const [opened, setOpened] = useState<string | null | undefined>(undefined);
  const [away, setAway] = useState<ReadonlySet<string>>(new Set());
  const mine = ({ actorId }: ShopAsk | SaleAsk) => actorId === character.id;
  const orders = town?.orders.filter(mine) ?? NONE;
  const sales = town?.sales.filter(mine) ?? NONE;
  const tiles = [...orders, ...sales].filter(answered).flatMap((ask): ShopAnswerTile[] => {
    const key = `${ask.id} ${ask.version}`;
    if (away.has(key)) return [];
    const name = 'words' in ask ? askName(ask) : ask.name;
    return [{ key, words: ASK_WORDS.answers(ask.at?.shop || 'The shop', name), open: () => setOpened(ask.id), putAway: () => setAway((was) => new Set([...was, key])) }];
  });
  const ask = orders.find((one) => one.id === opened);
  const sale = sales.find((one) => one.id === opened);
  return (
    <PlayersAnswersContext.Provider value={active ? tiles : null}>
      {children}
      {active && opened !== undefined && <OpenAnswer db={db} user={user} character={character} setting={setting} ask={ask} sale={sale} onClose={() => setOpened(null)} />}
    </PlayersAnswersContext.Provider>
  );
}
