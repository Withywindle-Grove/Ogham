// A test's campaign setting, built the way the app builds one (#969, #905's left-over lines; cs-12): one pack holding
// the fixture's entries, read by `settingInPlay`, so its settled choices, attached packs and rule sources are the
// setting's own and no test hands a screen a setting the module never makes. Holds no game content.
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import type { EntryKind } from '../modules/library/packFile.ts';
import { settingInPlay, type SettingInPlay } from '../modules/library/settingInPlay.ts';

/** One entry of the fixture: its kind, id and fields; its name is the fields' `name`, else its id. */
export interface FixtureEntry {
  kind: EntryKind | string;
  packEntryId: string;
  name?: string;
  data: Record<string, unknown>;
}

/** An entry whose id is its fields' `id`. */
export const entryOf = (kind: FixtureEntry['kind'], data: Record<string, unknown>): FixtureEntry => ({ kind, packEntryId: String(data.id), data });

/** The fixture's one pack, as a campaign attaches it. */
export const FIXTURE_PACK_ID = 'pack-fixture';

/**
 * The setting of a campaign with one pack holding these entries: the pack's name is `packName`, its stored choices
 * `choices`, the campaign's settings `settings`.
 */
export function settingOfEntries(
  entries: readonly FixtureEntry[],
  { choices = {}, settings = null, packName = 'Fixture pack' }: { choices?: Record<string, string>; settings?: Record<string, unknown> | null; packName?: string } = {},
): SettingInPlay {
  const link: CampaignPack = {
    id: 'link-fixture',
    campaignId: 'campaign-fixture',
    packId: FIXTURE_PACK_ID,
    name: packName,
    shortName: packName,
    version: '1',
    kind: 'setting',
    optionChoices: choices,
    priority: 1,
    overrides: {},
    campaignHomebrew: false,
  };
  const rows = entries.map(
    (e): CampaignEntry => ({ kind: e.kind as EntryKind, packEntryId: e.packEntryId, name: e.name ?? (typeof e.data.name === 'string' ? e.data.name : e.packEntryId), data: e.data, packId: FIXTURE_PACK_ID }),
  );
  return settingInPlay([link], rows, settings);
}
