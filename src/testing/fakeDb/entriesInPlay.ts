// Like private.entry_in_play (…_ways_2086_switched_off.sql): whether a pack's entry is on in a campaign. The stand-in asks the
// app's own gate (`bookView`), which the database copies: its part allowed, its option on, no patch that takes it out, and
// still in the pack.
import { packsOf, type CampaignEntry } from '../../modules/library/campaignPacks.ts';
import type { EntryKind } from '../../modules/library/packFile.ts';
import { byOptionKeyOn, specOptions } from '../../modules/library/optionGate.ts';
import { bookView, entryByRef, settingInPlay } from '../../modules/library/settingInPlay.ts';

// mirrors: private.choices_in_play from 20261226021631_ways_2086_switched_off.sql
// mirrors: private.spec_in_play from 20270102001760_town_2458_quick_names.sql
// mirrors: private.entry_in_play from 20270102001390_batch3_old_ids_and_camps.sql
// mirrors: private.claimant_of from 20270102001390_batch3_old_ids_and_camps.sql

type Row = Record<string, unknown>;

/** The campaign's links to its packs, those packs as the app reads them, and a row of an entry as the app has it. */
function appView(tables: Record<string, Row[]>, campaign: unknown) {
  const links = tables.campaign_packs!.filter((cp) => cp.campaign_id === campaign);
  const packs = packsOf(
    links.map((cp) => ({ ...cp, option_choices: cp.option_choices ?? {}, packs: tables.packs!.find((p) => p.id === cp.pack_id) ?? null })) as unknown as Parameters<typeof packsOf>[0],
    new Map(links.map((cp) => [String(cp.id), (tables.campaign_pack_secrets?.find((s) => s.id === cp.id)?.overrides ?? {}) as Record<string, string>])),
  );
  const asEntry = (e: Row): CampaignEntry => ({
    kind: e.kind as EntryKind, packId: String(e.pack_id), packEntryId: String(e.pack_entry_id), name: String(e.name ?? ''),
    data: { ...((e.data ?? {}) as Row), ...((tables.library_entry_secrets!.find((s) => s.id === e.id)?.data ?? {}) as Row) },
    ...(e.removed ? { removed: true as const } : {}),
  });
  return { links, packs, asEntry };
}

/**
 * Like private.choices_in_play with private.spec_in_play: whether a `byOption` key is on by the campaign's settled choices,
 * other packs' options and options in a part too. Null where attached packs have an option of one id that it names.
 */
export function settledKeyOn(tables: Record<string, Row[]>, campaign: unknown, key: string): boolean | null {
  const { links, packs, asEntry } = appView(tables, campaign);
  const all = tables.library_entries!.filter((e) => e.kind === 'option' && !e.removed && links.some((cp) => cp.pack_id === e.pack_id)).map(asEntry);
  const ids = all.map((o) => o.packEntryId);
  if (specOptions(key).some((id) => ids.indexOf(id) !== ids.lastIndexOf(id))) return null;
  return byOptionKeyOn(key, settingInPlay(packs, all, null).choices);
}

/** The campaign's settled choices, as the app reads them. */
export function campaignChoices(tables: Record<string, Row[]>, campaign: unknown) {
  const { links, packs, asEntry } = appView(tables, campaign);
  return settingInPlay(packs, tables.library_entries!.filter((e) => e.kind === 'option' && !e.removed && links.some((cp) => cp.pack_id === e.pack_id)).map(asEntry), null).choices;
}

/** Like private.claimant_of: the id of the entry that has this id now, or that alone claims it as an old one, by the copies on top of the stack. */
export function entryByOldId(tables: Record<string, Row[]>, campaign: unknown, kind: string, id: string): string | undefined {
  const { links, packs, asEntry } = appView(tables, campaign);
  const live = tables.library_entries!.filter((e) => e.kind === kind && !e.removed && links.some((cp) => cp.pack_id === e.pack_id));
  return entryByRef(settingInPlay(packs, live.map(asEntry), null).all, kind, id)?.packEntryId;
}

/** The campaign's setting in play, as the app reads it from every entry of its attached packs. */
export function settingOfCampaign(tables: Record<string, Row[]>, campaign: unknown) {
  const { links, packs, asEntry } = appView(tables, campaign);
  const sent = tables.library_entries!.filter((e) => !e.removed && links.some((cp) => cp.pack_id === e.pack_id)).map(asEntry);
  return settingInPlay(packs, sent, (tables.campaigns?.find((c) => c.id === campaign)?.settings ?? null) as Record<string, unknown> | null);
}

/** `anyPart`: leave the entry's part out of it. */
export function entryInPlay(tables: Record<string, Row[]>, campaign: unknown, entry: Row, anyPart = false): boolean {
  const { links, packs, asEntry } = appView(tables, campaign);
  const asked = asEntry(entry);
  if (anyPart) asked.data = { ...asked.data, part: undefined };
  // A patch by an old id is about the entry that still has it, else the one whose copy on top of the stack claims it, and
  // about none where two do: so every entry of the kind is handed in too.
  const others = tables.library_entries!.filter((e) => links.some((cp) => cp.pack_id === e.pack_id) && (e.kind === 'option' || e.kind === 'patch' || (e.kind === entry.kind && e.id !== entry.id)));
  return bookView(packs, [...others.map(asEntry), asked]).includes(asked);
}
