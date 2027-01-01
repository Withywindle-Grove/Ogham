// A thing of a town's shop, opened from its row (#2259; M42, M122, M123): what this reader may read of it, by the Pack
// tab's own parts, then the stock, the count and the button that pays, or Ask (#2261). A thing known by its face alone has its name and
// nothing more: the pack's words of it are not looked up (L7).
import type { ReactNode } from 'react';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import { PriceButton } from '../ui/PriceButton.tsx';
import { ThingPopUp } from '../ui/ThingPopUp.tsx';
import { WarningLine } from '../ui/parts.tsx';
import { acStyleOf } from './fromSetting.ts';
import { ItemFieldLines } from './ItemFields.tsx';
import { itemKindIcon } from './itemKindIcon.ts';
import { LinkedNote } from './LinkedNote.tsx';
import type { ShopRow } from './shopRows.ts';
import { ASK_WORDS } from './askWords.ts';
import { BuyCount, priceOf, RowAct, StockWords } from './ShopTable.tsx';

export function ShopItemPopUp({ row, setting, coins, count, onCount, said, paying, onBuy, onAsk, onClose }: {
  row: ShopRow;
  setting: CampaignSetting | null;
  coins: readonly Denomination[];
  count: number;
  onCount: (count: number) => void;
  /** Why the last tap on the button bought nothing. */
  said: string | null;
  paying: boolean;
  onBuy: () => void;
  onAsk: () => void;
  onClose: () => void;
}) {
  return (
    <ShopThing
      row={row}
      setting={setting}
      places={
        <div role="status">{said && <WarningLine>{said}</WarningLine>}</div>
      }
      foot={
        <div className="shop-item__foot">
          <StockWords row={row} coins={coins} />
          {row.inStock && row.price !== null ? (
            <>
              <BuyCount name={row.name} value={count} onChange={onCount} />
              <PriceButton variant="primary" name={row.name} count={count} price={priceOf(coins, row, count)} busy={paying} onClick={onBuy} />
            </>
          ) : (
            <RowAct main icon="pointing" word={ASK_WORDS.ask} label={`Ask for ${row.name}`} busy={paying} onClick={onAsk} />
          )}
        </div>
      }
      onClose={onClose}
    />
  );
}

/** A thing for sale to read: the item's own words and figures, the row's note and what its make does; `more`: lines after its own;
    `iconOf`: the item whose icon stands in the title, where the pop-up leaves its words out. */
export function ShopThing({ row, iconOf = row.item, setting, more = [], places, foot, onClose }: {
  row: Pick<ShopRow, 'name' | 'note' | 'item' | 'makeLine'>;
  iconOf?: ShopRow['item'];
  setting: CampaignSetting | null;
  more?: readonly { label: string; value: string }[];
  places?: ReactNode;
  foot?: ReactNode;
  onClose: () => void;
}) {
  // The price stands on the button or beside the stock, so the book's own cost is left out.
  const item = row.item;
  const fields = item && itemFields(item, { rulesSets: setting?.rulesSets ?? [], acStyle: setting && acStyleOf(setting), cost: '' });
  // The name stands in the title: a line that only says it again is left out.
  const lines = fields?.lines.filter((line) => line.value !== row.name) ?? [];
  const data = iconOf?.data ?? {};
  const others = [...(row.makeLine?.value ? [row.makeLine] : []), ...more];
  return (
    <ThingPopUp
      name={row.name}
      icon={itemKindIcon({ name: row.name, category: typeof data.category === 'string' ? data.category : '', details: data, stack: 1, qty: 1, equipped: false })}
      look="item"
      source={fields?.source}
      places={places}
      foot={foot}
      onClose={onClose}
    >
      {fields?.paragraphs.map((paragraph, n) => (
        <p key={n} className="shop-item__words">
          <LinkedNote text={paragraph} home={item?.packId ?? null} links={null} />
        </p>
      ))}
      {row.note && <p className="shop-item__words">{row.note}</p>}
      {fields && <ItemFieldLines fields={{ ...fields, lines }} />}
      {others.length > 0 && <ItemFieldLines fields={{ kind: 'gear', paragraphs: [], lines: others, qualities: [], ammunition: null, figures: [], source: '' }} />}
    </ThingPopUp>
  );
}
