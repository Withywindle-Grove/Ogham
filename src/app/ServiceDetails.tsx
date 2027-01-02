// A service, opened from its name (#2264; docs/specs/town.md, TWN9): the unit, the book's words on the line, and the words
// of the item that it names, as this reader's setting holds them; then the button that pays, or Ask. An ask of the
// reader's own opens here too (#2680): its state, and what lets it go.
import type { ReactNode } from 'react';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { ServiceRow } from '../modules/requests/townServices.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { acStyleOf } from './fromSetting.ts';
import { ItemFieldLines } from './ItemFields.tsx';
import { LinkedNote } from './LinkedNote.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';
import { askShown, perWords, unbroken } from './serviceWords.ts';

/** What of a line its words are drawn from; an ask in a player's own words has its name alone. */
export type ServiceWords = Pick<ServiceRow, 'name' | 'per' | 'ask' | 'note' | 'item'>;

export function ServiceDetails({ row, setting, links, children, foot, onClose }: { row: ServiceWords; setting: CampaignSetting; links: LinkDetails | null; /** After the line's words: an ask's own, and its state. */ children?: ReactNode; /** The buttons; left out for the GM. */ foot?: ReactNode; onClose: () => void }) {
  const item = entryByRef(setting.items, 'item', row.item);
  // The price stands on the button (std-18), so the book's own cost of the item is left out.
  const fields = item && itemFields(item, { rulesSets: setting.rulesSets, acStyle: acStyleOf(setting), cost: '' });
  const price = unbroken([perWords(row.per), askShown(denominationsOf(setting.rulesSets), row.ask)].filter(Boolean).join(', '));
  return (
    <Dialog label={row.name} onClose={onClose}>
      <div className="service-details">
        {price && <p className="service-details__quiet">{price}</p>}
        {row.note && (
          <p>
            <LinkedNote text={row.note} home={null} links={links} />
          </p>
        )}
        {fields?.paragraphs.map((paragraph, n) => (
          <p key={n}>
            <LinkedNote text={paragraph} home={item?.packId ?? null} links={links} />
          </p>
        ))}
        {fields && <ItemFieldLines fields={fields} />}
        {children}
      </div>
      {foot && <div className="dialog__actions">{foot}</div>}
    </Dialog>
  );
}
