// The stand-in's copy of a group number's record (#1924; …_reads_1924_new_eyes.sql): the visits of the group that has the
// number now, and the Knowledge shared with it. Whoever has a number next may be others, so its record is put aside when
// it is left or taken up, and given back by an Undo of the move. Number 1 is the party: gathered again, it keeps its
// record. Held to the database by src/testing/scenarios/placeReadsGroups.scenario.ts. The copies, checked by the
// function-lineage check:
// mirrors: private.group_visits from 20261223235000_reads_1924_new_eyes.sql
// mirrors: private.put_group_record_aside from 20261223235000_reads_1924_new_eyes.sql
// mirrors: private.regroup_record from 20261223235000_reads_1924_new_eyes.sql

type Row = Record<string, unknown>;

export interface GroupRecordTables {
  group_places: Row[];
  expeditions: Row[];
  knowledge_shares: Row[];
  events: Row[];
}

/** One character's move, once everyone who moves with them has. */
export interface GroupMove {
  campaign: unknown;
  from: number;
  to: number;
  /** Whether someone else played in the number they came to, and plays in the one they left. */
  met: boolean;
  left: boolean;
  /** Everyone in play is in number 1. */
  gathered: boolean;
  /** An Undo: the number of the log line it puts back. */
  backTo: number | null;
  /** The visit the number they came to stands on, when it is where they came from, or an Undo puts them there. */
  standsOn: unknown;
}

export function groupRecord(tables: GroupRecordTables, seq: () => number) {
  /** private.group_visits_aside: the visits an earlier group of the number made, and the moment they were put aside. */
  const aside = new Map<unknown, number>();
  const ofNumber = (rows: Row[], campaign: unknown, group: number) => rows.filter((r) => r.campaign_id === campaign && Number(r.group_number) === group);
  /** The log line that made a row; 0 for one a test put there. */
  const madeAt = (row: Row): number => Number(tables.events.find((e) => e.target_id === row.id && !e.before)?.seq ?? 0);

  /** private.put_group_record_aside. */
  const putAside = (campaign: unknown, group: number): void => {
    for (const v of ofNumber(tables.group_places, campaign, group)) if (!aside.has(v.id)) aside.set(v.id, seq());
    for (const s of ofNumber(tables.knowledge_shares, campaign, group)) if (!s.undone) Object.assign(s, { undone: true, replaced_at: seq() });
  };

  return {
    /** private.group_visits: the visits that stand, of an expedition that stands, of the group that has the number now. */
    visits: (campaign: unknown, group: number, place?: unknown): Row[] =>
      ofNumber(tables.group_places, campaign, group).filter(
        (v) => !v.undone && !aside.has(v.id) && (place === undefined || v.place_id === place) && !tables.expeditions.some((x) => x.id === v.expedition_id && x.undone),
      ),

    /** private.regroup_record. */
    moved({ campaign, from, to, met, left, gathered, backTo, standsOn }: GroupMove): void {
      if (!met && !(to === 1 && gathered && backTo === null)) {
        putAside(campaign, to);
        if (backTo !== null) {
          for (const v of ofNumber(tables.group_places, campaign, to)) if ((aside.get(v.id) ?? 0) >= backTo && madeAt(v) < backTo) aside.delete(v.id);
          for (const s of ofNumber(tables.knowledge_shares, campaign, to)) if (Number(s.replaced_at ?? 0) >= backTo && madeAt(s) < backTo) Object.assign(s, { undone: false, replaced_at: null });
        }
        aside.delete(standsOn);
      }
      if (!left && from !== 1) putAside(campaign, from);
    },
  };
}
