// Add an item to a town's shop (#2260; docs/specs/town.md, TWN7): the Pack tab's list (`AddItemList`) with one plus a row,
// and its own item form (`CustomItem`), whose thing goes to the shop and to nobody's pack. One in the shop says so.
import { useState } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { shownName } from '../modules/inventory/packView.ts';
import type { ShopAddition } from '../modules/requests/townShops.ts';
import { Stepper } from '../ui/parts.tsx';
import { ThingRow } from '../ui/ThingRow.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { CustomItem } from './CustomItem.tsx';
import { GM_SHOP_WORDS } from './gmShopRows.ts';
import { AddItemList, itemIconOf } from './packPage/AddItemList.tsx';

export function GmShopAdd({ db, user, campaign, setting, mode, has, onAdd, onClose }: {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id' | 'name'>;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** The items in the shop now, in this trade and make. */
  has: ReadonlySet<string>;
  /** The answer: why not, or null when it is in the shop. The caller says a refusal of a row's plus. */
  onAdd: (add: ShopAddition, name: string, said: 'here' | 'byCaller') => Promise<string | null>;
  onClose: () => void;
}) {
  const [making, setMaking] = useState<string | null>(null);
  if (making !== null) {
    return (
      <CustomItem
        db={db}
        user={user}
        campaign={campaign}
        setting={setting}
        mode={mode}
        lines={[]}
        name={making}
        onClose={() => setMaking(null)}
        onMake={async ({ name, category, weightCoin, slots, stack, details = {} }) => {
          const why = await onAdd({ made: { name, category, weightCoin, slots, stack, details } }, name, 'here');
          if (why === null) onClose();
          return why;
        }}
      />
    );
  }
  return (
    <AddItemList
      label={GM_SHOP_WORDS.add}
      setting={setting}
      gm
      lines={[]}
      rowOf={(entry, _youHave, onOpen) => {
        const name = shownName(entry.name);
        const here = has.has(entry.packEntryId);
        return (
          <ThingRow
            key={`${entry.packId} ${entry.packEntryId}`}
            star={false}
            beside
            icon={itemIconOf(entry, setting.encumbrance)}
            name={name}
            line={here ? GM_SHOP_WORDS.has : ''}
            onOpen={() => onOpen(entry)}
            end={here ? null : <Stepper fromPlus label={name} value={0} min={0} max={1} onLimit={() => undefined} onChange={() => void onAdd({ itemId: entry.packEntryId }, name, 'byCaller')} />}
          />
        );
      }}
      onCustom={setMaking}
      onClose={onClose}
    />
  );
}
