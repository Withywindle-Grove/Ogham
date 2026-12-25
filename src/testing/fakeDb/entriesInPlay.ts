// Like private.entry_in_play (…_ways_2086_switched_off.sql): whether a pack's entry is on in a campaign. The stand-in asks the
// app's own gate (`bookView`), which the database copies: its part allowed, its option on, no patch that takes it out, and
// still in the pack.
import { packsOf, type CampaignEntry } from '../../modules/library/campaignPacks.ts';
import type { EntryKind } from '../../modules/library/packFile.ts';
import { bookView } from '../../modules/library/settingInPlay.ts';
import { replacesOf } from './library.ts';

// mirrors: private.entry_in_play from 20261226021631_ways_2086_switched_off.sql

type Row = Record<string, unknown>;

/** `anyPart`: leave the entry's part out of it. */
export function entryInPlay(tables: Record<string, Row[]>, campaign: unknown, entry: Row, anyPart = false): boolean {
  const links = tables.campaign_packs!.filter((cp) => cp.campaign_id === campaign);
  const packs = packsOf(
    links.map((cp) => ({ ...cp, option_choices: cp.option_choices ?? {}, packs: tables.packs!.find((p) => p.id === cp.pack_id) ?? null })) as unknown as Parameters<typeof packsOf>[0],
    new Map(links.map((cp) => [String(cp.id), (cp.overrides ?? {}) as Record<string, string>])),
  );
  const asEntry = (e: Row): CampaignEntry => ({
    kind: e.kind as EntryKind, packId: String(e.pack_id), packEntryId: String(e.pack_entry_id), name: String(e.name ?? ''),
    data: { ...((e.data ?? {}) as Row), ...((tables.library_entry_secrets!.find((s) => s.id === e.id)?.data ?? {}) as Row) },
    ...(e.removed ? { removed: true as const } : {}),
  });
  const asked = asEntry(entry);
  if (anyPart) asked.data = { ...asked.data, part: undefined };
  // A patch by an old id of the entry's is about the entry that still has that id, and about none that share it: so those are
  // handed in too.
  const claims = (e: Row) => replacesOf({ library_entry_secrets: tables.library_entry_secrets! }, e);
  const oldIds = claims(entry);
  const sharesId = (e: Row) => oldIds.length > 0 && e.kind === entry.kind && e.id !== entry.id && oldIds.some((id) => id === e.pack_entry_id || claims(e).includes(id));
  const others = tables.library_entries!.filter((e) => links.some((cp) => cp.pack_id === e.pack_id) && (e.kind === 'option' || e.kind === 'patch' || sharesId(e)));
  return bookView(packs, [...others.map(asEntry), asked]).includes(asked);
}
