// The stand-in's copy of a town's encounter checks (#2277; …_town_2277_encounter_checks.sql). Held to the database by
// townChecksHidden.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.town_check_stays_gm from 20270102001340_town_2277_encounter_checks.sql
// mirrors: private.gm_scene_town_encounters from 20270102001340_town_2277_encounter_checks.sql
// mirrors: private.between_adventures_for_players from 20270102001340_town_2277_encounter_checks.sql
type Row = Record<string, unknown>;

const isObject = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);

/** Whether a check's key is a town's: `town:<the town's place>:<the check's id>`. Such a roll never opens to players by itself. */
export const isTownCheck = (checkKey: unknown): boolean => String(checkKey).startsWith('town:');

/** private.gm_scene_town_encounters: the newest rolls that stand, the newest first. */
export const gmTownEncounters = (results: readonly Row[], campaign: unknown): Row[] =>
  results
    .filter((r) => r.campaign_id === campaign && isTownCheck(r.check_key) && !r.undone)
    .sort((a, b) => (String(a.created_at) < String(b.created_at) ? 1 : -1))
    .slice(0, 40)
    .map((r) => {
      const [, townId, ...check] = String(r.check_key).split(':');
      return { town_id: townId, check_id: check.join(':'), at_seconds: r.at_seconds };
    });

const withoutChecks = (part: Row): Row => Object.fromEntries(Object.entries(part).filter(([key]) => key !== 'checks'));
/** private.between_adventures_for_players: the section without its checks, on it or in an override of its own. */
export const betweenAdventuresForPlayers = (section: Row): Row => ({
  ...withoutChecks(section),
  ...(isObject(section.byOption) ? { byOption: Object.fromEntries(Object.entries(section.byOption).map(([spec, part]) => [spec, isObject(part) ? withoutChecks(part) : part])) } : {}),
});
/** Whether a `betweenAdventures` section holds something of the GM's. */
export const checksLeak = (section: unknown): section is Row => isObject(section) && JSON.stringify(betweenAdventuresForPlayers(section)) !== JSON.stringify(section);
