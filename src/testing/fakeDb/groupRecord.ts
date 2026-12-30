// The stand-in's copy of a group's visits as the players' reads of a place count them (#1924; …_reads_1924_new_eyes.sql).
// They go by the group's number: whoever has the number next reads the record it has (Francis, gk-1; "Keep all five",
// #1663). Held to the database by src/testing/scenarios/placeReadsGroups.scenario.ts. The copy, checked by the
// function-lineage check:
// mirrors: private.group_visits from 20270102000005_speed_2310_players_scene_plans.sql

type Row = Record<string, unknown>;

/** private.group_visits: the visits of the number that stand, of an expedition that stands; with a place, those there. */
export const groupVisits =
  (tables: { group_places: Row[]; expeditions: Row[] }) =>
  (campaign: unknown, group: number, place?: unknown): Row[] =>
    tables.group_places.filter(
      (v) =>
        v.campaign_id === campaign && Number(v.group_number) === group && !v.undone && (place === undefined || v.place_id === place) &&
        !tables.expeditions.some((x) => x.id === v.expedition_id && x.undone),
    );
