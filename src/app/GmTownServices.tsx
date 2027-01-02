// The services at a place of a town as the GM reads them (#2264; docs/specs/town.md, TWN9; twn-58, twn-60): every line of
// the pack, in the look of the players' table (M77), with no button that pays.
//   * A line that the book keeps from players has an eye where it names an item. Its first tap on a place that is not in
//     the campaign yet makes the place, as an eye on the town's page does. A second tap shuts it; the log has the Undo.
//   * Such a line with no item has neither an eye nor a button: it is the GM's alone.
//   * Where the pack gives no price the row has the book's words: the GM names it in the answer to an ask (GmServiceAnswer.tsx).
//   * What players left here stands first (#2265, M134): a tap opens it, to set its day and write the answer, also later.
//   * The lines of a place that is a shop alone stand in the shop's pop-up (#2260), so none are drawn here.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { loadParty } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { hideBookRow, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { loadGmLeftItems } from '../modules/requests/townLeftItems.ts';
import { loadGmServices, type GmServiceRow } from '../modules/requests/townServices.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTable } from '../ui/BookTable.tsx';
import { BookTypeScope, Dialog } from '../ui/Dialog.tsx';
import { EyeToggle, SkeletonRows } from '../ui/parts.tsx';
import { CounterTable } from '../ui/TownCounter.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { useEyeTaps } from './eyeTaps.tsx';
import { GmLeftItem, someone } from './GmLeftItem.tsx';
import { LEFT_WORDS, readyWords } from './leftItemWords.ts';
import { ServiceDetails } from './ServiceDetails.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import { NotRead } from './NotRead.tsx';
import { askShown, perWords, priceShown, SERVICE_WORDS, unbroken } from './serviceWords.ts';
import { registry } from './services.ts';
import type { GmsCounterAt } from './townCounters.tsx';
import { useOpenRead } from './useOpenRead.tsx';
import './TownServices.css';

/** The place in the pack, and its row in the campaign: null while the GM has opened no eye there. */
export interface GmServicesPlace {
  id: string | null;
  packId: string;
  entryId: string;
}

export function GmTownServices({ db, user, campaignId, townId, at, makePlace, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The settlement's places row. */
  townId: string;
  /** `place`: null for a service of the setting, whose lines are never hidden. */
  at: { key: string; name: string; place: GmServicesPlace | null };
  /** Makes the place in the campaign, for its first eye. */
  makePlace: GmsCounterAt['makePlace'];
  onClose: () => void;
}) {
  const { sheet, explain } = useBlockedSheet();
  const eyes = useEyeTaps(explain);
  const { value: read, failed, again } = useOpenRead(`${campaignId}|${townId}|${at.key}`, async () => {
    const [lines, left, party, setting, settings] = await Promise.all([
      loadGmServices(db, { campaignId, townId, key: at.key }),
      loadGmLeftItems(db, campaignId),
      loadParty(db, campaignId),
      loadCampaignSetting(db, user.id, campaignId),
      loadCampaignSettings(db, campaignId),
    ]);
    if (!lines || !left || !party || !setting || !settings) return null;
    return { rows: lines.services?.own ? lines.services.rows : [], left: left.filter((item) => item.townId === townId && item.key === at.key), party, setting, units: campaignUnits(settings, setting.rulesSets) };
  });
  const links = useLinkDetails(db, campaignId);
  const [opened, setOpened] = useState<GmServiceRow | null>(null);
  const [answering, setAnswering] = useState<string | null>(null);
  const coins = denominationsOf(read?.setting.rulesSets ?? []);

  const tapEye = (row: GmServiceRow, place: GmServicesPlace) =>
    void eyes.tap(
      row.ref,
      row.shown,
      async (show) => {
        const made = place.id ? { ok: true as const, value: { id: place.id } } : await makePlace();
        return made.ok ? runCommand(registry, db, user, show ? showBookRow : hideBookRow, { campaignId, placeId: made.value.id, group: 1, rowId: row.ref }) : made;
      },
      again,
    );

  const rows = read?.rows ?? [];
  const left = read?.left ?? [];
  const answered = left.find((item) => item.id === answering);
  const whoOf = (actorId: string) => someone(read?.party ?? [], actorId);
  return (
    <BookTypeScope.Provider value>
      <Dialog label={at.name} onClose={onClose} wide>
        {!read && !failed && <SkeletonRows rows={4} label={SERVICE_WORDS.reading} />}
        {failed && <NotRead what="the services" onRetry={again} />}
        {read && rows.length + left.length === 0 && <BookTable title={SERVICE_WORDS.title} head={['']} wordsColumn={0} rows={[[<span key="none" className="town-services__none">{SERVICE_WORDS.none}</span>]]} />}
        {read && rows.length + left.length > 0 && (
          <div className="gm-services">
            <CounterTable
              title={SERVICE_WORDS.title}
              head={['Service', '']}
              rows={[
                ...left.map((item) => ({
                  key: item.id,
                  name: item.item,
                  under: `${item.service}, ${whoOf(item.actorId).name}`,
                  onOpen: () => setAnswering(item.id),
                  beside: <strong className="town-services__state">{readyWords(item, read.units) ?? LEFT_WORDS.waitingForYou}</strong>,
                })),
                ...rows.map((row) => ({
                  key: row.ref,
                  name: row.name,
                  under: perWords(row.per),
                  onOpen: () => setOpened(row),
                  beside: row.price ? <strong>{unbroken(priceShown(coins, row.price))}</strong> : <span className="town-services__ask">{askShown(coins, row.ask)}</span>,
                  act: row.eye && at.place && (
                    <span className={eyes.glowClass('town-services__eye', row.ref)}>
                      <EyeToggle label={`Show players: ${row.name}`} shown={eyes.asked.get(row.ref) ?? row.shown} onChange={() => tapEye(row, at.place!)} />
                    </span>
                  ),
                })),
              ]}
            />
          </div>
        )}
        {opened && read && <ServiceDetails row={opened} setting={read.setting} links={links} onClose={() => setOpened(null)} />}
        {answered && <GmLeftItem key={answered.id} db={db} user={user} campaignId={campaignId} item={answered} who={whoOf(answered.actorId)} coins={coins} onClose={() => setAnswering(null)} />}
        {sheet}
      </Dialog>
    </BookTypeScope.Provider>
  );
}
