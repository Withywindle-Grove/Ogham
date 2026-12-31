// The way in to what is for sale in a town (#2256; docs/specs/town.md, TWN7): one line for each kind of shop or service and
// its pop-up, for a player and for the GM. A kind with no line has no pop-up yet: its common row is not drawn, and a place
// that offers it has no tile. A ticket that builds a pop-up adds its line here, and nothing else.
import type { ReactNode } from 'react';
import type { CommandResult, CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlaceOffer } from '../modules/expedition/townFields.ts';
import type { CommonOne, CounterKind } from '../modules/expedition/townLists.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import type { SetIconName } from '../ui/iconSet.ts';
import { GmInnPopUp } from './GmInnPopUp.tsx';
import { GmLifestylePopUp } from './GmLifestylePopUp.tsx';
import { GmMoneyChangerPopUp } from './GmMoneyChangerPopUp.tsx';
import { GmTownServices, type GmServicesPlace } from './GmTownServices.tsx';
import { GmTownShopPopUp } from './GmTownShopPopUp.tsx';
import { InnPopUp } from './InnPopUp.tsx';
import { LifestylePopUp } from './LifestylePopUp.tsx';
import { MoneyChangerPopUp } from './MoneyChangerPopUp.tsx';
import { TownServices } from './TownServices.tsx';
import { TownShopPopUp } from './TownShopPopUp.tsx';

interface CounterAt {
  db: Db;
  user: CurrentUser;
  campaign: { id: string; name: string };
  /** The town's place in the campaign. For a player on an expedition '': the pop-up then takes its title from its own read. */
  townId: string;
  /** Its key in the names of the town (`TownName.key`), and its name. */
  key: string;
  name: string;
  onClose: () => void;
}
export interface PlayersCounterAt extends CounterAt {
  /** The reader's character, who stands there and pays. */
  character: Buyer & { name: string };
  /** In the GM's view as a player: that player's id. */
  asPlayer?: string | undefined;
}
export interface GmsCounterAt extends CounterAt {
  /** The place in the pack; null for a common one of the setting. */
  place: GmServicesPlace | null;
  /** Makes that place in the campaign: the first eye needs it. */
  makePlace: () => Promise<CommandResult<{ id: string }>>;
}

export const PLAYERS_COUNTERS: Partial<Record<CounterKind, (at: PlayersCounterAt) => ReactNode>> = {
  shop: ({ campaign, key, asPlayer, ...at }) => <TownShopPopUp {...at} campaignId={campaign.id} shopKey={key} {...(asPlayer ? { asPlayer } : {})} />,
  service: ({ campaign, key, asPlayer, ...at }) => <TownServices {...at} campaignId={campaign.id} placeKey={key} {...(asPlayer ? { player: asPlayer } : {})} />,
  change: ({ db, user, key, name, character, asPlayer, onClose }) => <MoneyChangerPopUp db={db} user={user} who={character} changerKey={key} name={name} {...(asPlayer ? { asPlayer } : {})} onClose={onClose} />,
  lodging: ({ db, user, campaign, key, character, onClose }) => <InnPopUp db={db} user={user} campaignId={campaign.id} placeKey={key} character={character} onClose={onClose} />,
  lifestyle: ({ db, user, campaign, character, asPlayer, onClose }) => <LifestylePopUp db={db} user={user} campaignId={campaign.id} character={character} {...(asPlayer ? { player: asPlayer } : {})} onClose={onClose} />,
};

export const GMS_COUNTERS: Partial<Record<CounterKind, (at: GmsCounterAt) => ReactNode>> = {
  shop: ({ db, user, campaign, townId, key, name, onClose }) => <GmTownShopPopUp db={db} user={user} campaign={campaign} townId={townId} shopKey={key} name={name} onClose={onClose} />,
  service: ({ db, user, campaign, townId, key, name, place, makePlace, onClose }) => <GmTownServices db={db} user={user} campaignId={campaign.id} townId={townId} at={{ key, name, place }} makePlace={makePlace} onClose={onClose} />,
  change: ({ db, user, campaign, townId, key, name, onClose }) => <GmMoneyChangerPopUp db={db} user={user} at={{ campaignId: campaign.id, townId, shop: key }} name={name} onClose={onClose} />,
  lodging: ({ db, user, campaign, townId, key, place, makePlace, onClose }) => <GmInnPopUp db={db} user={user} campaignId={campaign.id} townId={townId} place={{ key, placeId: place?.id ?? null, make: makePlace }} onClose={onClose} />,
  lifestyle: ({ db, user, campaign, onClose }) => <GmLifestylePopUp db={db} user={user} campaignId={campaign.id} onClose={onClose} />,
};

/** The action tile on the page of a place that offers each. */
export const OFFER_TILES: Record<PlaceOffer, { word: string; icon: SetIconName }> = {
  shop: { word: 'Shop', icon: 'barrel' },
  service: { word: 'Services', icon: 'sewing-needle' },
  lodging: { word: 'Lodgings and food', icon: 'beer-stein' },
};

/** The icon of a common one, in the place of a number. */
export const COMMON_ICONS: Record<CommonOne['kind'], SetIconName> = { buy: 'barrel', sell: 'cut-diamond', identify: 'crystal-ball', store: 'locked-chest', loan: 'scroll-quill', change: 'two-coins', other: 'sewing-needle', lifestyle: 'family-house' };
