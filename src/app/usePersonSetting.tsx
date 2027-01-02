// What the people of a place carry, and who can take it, for the person sheet (`PersonSheet.tsx`; #192, #1673).
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { ReadFrom } from '../modules/expedition/findSend.ts';
import { carriesAnything, personHolds, personOf, type PersonHolds } from '../modules/expedition/personHolds.ts';
import { denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import { loadCarriers, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { itemFields, type ItemFields } from '../modules/library/itemFields.ts';
import { rulesSetsLowestFirst } from '../modules/library/categoryWord.ts';
import { withRulesSetsInForce } from '../modules/library/settingInPlay.ts';
import { loadAcStyle, loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { treasureIcon } from './HoardSheet.tsx';
import { itemRowParts } from './placeLinesAtHand.ts';
import type { HeldInfo } from './PersonSheetView.tsx';

export interface PersonSetting {
  /** Each person who carries something: by their id, or the one whose sheet is open by `openedKey`. */
  holds: Map<string, { name: string; holds: PersonHolds; from: ReadFrom | null }>;
  carriers: NamedCarrier[];
  coins: Denomination[];
  /** What each thing does and its icon, by the library entry it is. */
  info: Map<string, HeldInfo>;
  /** What a magic thing's own sheet says of the item it is, and the pack that item is from (97-G31). */
  items: Map<string, { home: string; fields: ItemFields }>;
  /** Whose things these are: what was asked when it was read. */
  asked: string;
}

/**
 * `here`: the ids of the people the place's pieces name, found in the place's pack first; `opened`: whose sheet is open,
 * found in the pack it was opened from; `readerId`: whose kept setting gives the armour class style. One of `here` opened from that pack is read already, so nothing is read again.
 */
export function usePersonSetting({ db, userId, readerId, campaignId, here, opened, placePack, version }: { db: Db; userId: string | null; readerId: string; campaignId: string; here: readonly string[]; opened: { packId: string; entryId: string } | null; placePack: string | null; version: number }) {
  const [setting, setSetting] = useState<PersonSetting | null>(null);
  // What was asked by the last read that failed: her sheet says so, with Try again, until her things were read once.
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const extra = opened && !(here.includes(opened.entryId) && opened.packId === placePack) ? opened : null;
  const openedId = extra?.entryId ?? null;
  const openedPack = extra?.packId ?? null;
  // Another pack's person may have the id of one named here, so the pack is in their key.
  const extraKey = extra ? `${extra.packId}|${extra.entryId}` : null;
  const named = [...new Set(here)].sort().join(' ');
  const wanted = named !== '' || extraKey !== null;
  const asked = `${named}|${extraKey ?? ''}`;

  // Her entry and the items, read on this device as the pieces' names are (the kept copy, so offline too), and who can
  // take a thing. Only where a piece names a person, or her sheet is open.
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    // A failed read of her entry keeps what was last read (no Carries line before a first good one); a failed read of
    // who can take a thing keeps the last list.
    const settle = (rows: Awaited<ReturnType<typeof loadCampaignPacksAndEntries>>, carriers: NamedCarrier[] | null, acStyle: string | null) => {
      if (!live) return;
      setFailed(rows ? null : asked);
      if (!rows) return;
      const entries = rows.entries;
      const order = rows.packs.map((p) => p.packId);
      const holds = new Map<string, { name: string; holds: PersonHolds; from: ReadFrom | null }>();
      const those = named.split(' ').filter(Boolean).map((id) => ({ key: id, id, pack: placePack }));
      if (openedId && extraKey) those.push({ key: extraKey, id: openedId, pack: openedPack });
      for (const { key, id, pack } of those) {
        const person = personOf(entries, id, order, pack);
        const found = person ? personHolds(person, entries, order) : null;
        const rev = rows.packs.find((p) => p.packId === person?.packId)?.contentRev;
        // Her coin and priced lumps count as carried (EB4): a person who carries only coin opens her sheet too.
        if (person && found && carriesAnything(found)) holds.set(key, { name: person.name.trim() || 'Someone', holds: found, from: rev === undefined ? null : { pack: person.packId, rev } });
      }
      // The setting's coins, for coin's words and what a send may hand out: of the rules sets in force, in the
      // order of the stack (#2048).
      const rulesSets = rulesSetsLowestFirst(rows.packs, withRulesSetsInForce(rows.packs, entries));
      const coins = denominationsOf(rulesSets);
      // What each thing does and its icon, by the library entry a held line names.
      const carried = new Set([...holds.values()].flatMap(({ holds: h }) => h.things.flatMap((t) => t.libraryEntryId ?? [])));
      const info = new Map(entries.flatMap((e): [string, HeldInfo][] => (e.entryId && carried.has(e.entryId) ? [[e.entryId, { icon: treasureIcon({ kind: 'thing' }, e), about: plainLinks(itemRowParts(e.data).rule ?? '') }]] : [])));
      const magic = new Set([...holds.values()].flatMap(({ holds: h }) => h.things.flatMap((t) => (t.magic?.sheet.rows && t.libraryEntryId) || [])));
      const items = new Map(entries.flatMap((e) => (e.entryId && magic.has(e.entryId) ? [[e.entryId, { home: e.packId, fields: itemFields(e, { rulesSets, acStyle }) }] as const] : [])));
      setSetting((was) => ({ holds, carriers: carriers ?? was?.carriers ?? [], coins, info, items, asked }));
    };
    void Promise.all([loadCampaignPacksAndEntries(db, userId, campaignId), loadCarriers(db, campaignId), loadAcStyle(db, readerId, campaignId)]).then(
      ([rows, carriers, acStyle]) => settle(rows, carriers, acStyle),
      () => settle(null, null, null),
    );
    return () => {
      live = false;
    };
  }, [db, userId, readerId, campaignId, wanted, named, asked, placePack, openedId, openedPack, extraKey, version, tries]);

  // With no one to read for, what an earlier sheet read is not used, so nothing goes on being read for it.
  return { setting: wanted ? setting : null, openedKey: extraKey ?? opened?.entryId ?? null, known: setting?.asked === asked, failed: failed === asked, retry: () => setTries((n) => n + 1) };
}
