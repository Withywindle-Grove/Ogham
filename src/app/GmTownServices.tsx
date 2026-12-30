// The services at a place of a town as the GM reads them (#2264; docs/specs/town.md, TWN9; twn-58, twn-60): every line of
// the pack, in the look of the players' table (M77), with no button that pays.
//   * A line that the book keeps from players has an eye where it names an item. Its first tap on a place that is not in
//     the campaign yet makes the place, as an eye on the town's page does. A second tap shuts it; the log has the Undo.
//   * Such a line with no item has neither an eye nor a button: it is the GM's alone.
//   * Where the pack gives no price the row has the book's words: the GM's own price (twn-60) has no command yet.
//   * The lines of a place that is a shop alone stand in the shop's pop-up (#2260), so none are drawn here.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { hideBookRow, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand } from '../modules/expedition/placePlay.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { loadGmServices, type GmServiceRow } from '../modules/requests/townServices.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTypeScope, Dialog } from '../ui/Dialog.tsx';
import { EyeToggle, SkeletonRows } from '../ui/parts.tsx';
import { CounterTable } from '../ui/TownCounter.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { useEyeTaps } from './eyeTaps.tsx';
import { ServiceDetails } from './ServiceDetails.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import { NotRead } from './NotRead.tsx';
import { priceShown, SERVICE_WORDS } from './serviceWords.ts';
import { registry } from './services.ts';
import { useOpenRead } from './useOpenRead.tsx';
import './TownServices.css';

/** The place in the pack, and its row in the campaign: null while the GM has opened no eye there. */
export interface GmServicesPlace {
  id: string | null;
  packId: string;
  entryId: string;
}

export function GmTownServices({ db, user, campaignId, townId, at, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The settlement's places row. */
  townId: string;
  /** `place`: null for a service of the setting, whose lines are never hidden. */
  at: { key: string; name: string; place: GmServicesPlace | null };
  onClose: () => void;
}) {
  const { sheet, explain } = useBlockedSheet();
  const eyes = useEyeTaps(explain);
  const { value: read, failed, again } = useOpenRead(`${campaignId}|${townId}|${at.key}`, async () => {
    const [lines, setting] = await Promise.all([loadGmServices(db, { campaignId, townId, key: at.key }), loadCampaignSetting(db, user.id, campaignId)]);
    return lines && setting ? { rows: lines.services?.own ? lines.services.rows : [], setting } : null;
  });
  const links = useLinkDetails(db, campaignId);
  const [opened, setOpened] = useState<GmServiceRow | null>(null);
  const coins = denominationsOf(read?.setting.rulesSets ?? []);

  /** The place's row, made by its first eye. */
  const placeRow = async ({ id, packId, entryId }: GmServicesPlace) => {
    if (id) return { ok: true as const, value: { id } };
    const entry = await readableEntryAtHand(db, { userId: user.id, campaignId }, packId, entryId);
    if (!entry) return { ok: false as const, reason: 'failed' as const, message: `Couldn’t read ${at.name} from its pack. Check your connection and try again.` };
    return runCommand(registry, db, user, placeFromPack, { campaignId, entry });
  };
  const tapEye = (row: GmServiceRow, place: GmServicesPlace) =>
    void eyes.tap(
      row.ref,
      row.shown,
      async (show) => {
        const made = await placeRow(place);
        return made.ok ? runCommand(registry, db, user, show ? showBookRow : hideBookRow, { campaignId, placeId: made.value.id, group: 1, rowId: row.ref }) : made;
      },
      again,
    );

  const rows = read?.rows ?? [];
  return (
    <BookTypeScope.Provider value>
      <Dialog label={at.name} onClose={onClose} wide>
        {!read && !failed && <SkeletonRows rows={4} label={SERVICE_WORDS.reading} />}
        {failed && <NotRead what="the services" onRetry={again} />}
        {read && rows.length === 0 && <p className="town-services__none">{SERVICE_WORDS.none}</p>}
        {rows.length > 0 && (
          <div className="gm-services">
            <CounterTable
              title={SERVICE_WORDS.title}
              head={['Service', 'Price']}
              rows={rows.map((row) => ({
                key: row.ref,
                name: row.name,
                under: row.per,
                onOpen: () => setOpened(row),
                beside: row.price ? <strong>{priceShown(coins, row.price)}</strong> : <span className="town-services__ask">{row.ask}</span>,
                act: row.eye && at.place && (
                  <span className={eyes.glowClass('town-services__eye', row.ref)}>
                    <EyeToggle label={`Show players: ${row.name}`} shown={eyes.asked.get(row.ref) ?? row.shown} onChange={() => tapEye(row, at.place!)} />
                  </span>
                ),
              }))}
            />
          </div>
        )}
        {opened && read && <ServiceDetails row={opened} setting={read.setting} links={links} onClose={() => setOpened(null)} />}
        {sheet}
      </Dialog>
    </BookTypeScope.Provider>
  );
}
