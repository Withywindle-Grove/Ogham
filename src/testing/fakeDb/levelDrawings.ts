// The stand-in's copy of the players' drawings of a level (#1863; …_maps_1590_1619_1863.sql): one for each level and group,
// emptied by a take-back, and never beside a picture. Held to the database by
// src/testing/scenarios/levelDrawings.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.has_picture from 20270102001070_maps_1590_1619_1863.sql
// mirrors: private.picture_for_drawing from 20270102001070_maps_1590_1619_1863.sql
// mirrors: public.send_level_drawing from 20270102001070_maps_1590_1619_1863.sql
type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

export interface DrawingTables {
  level_grids: Row[];
  level_grid_views: Row[];
  level_drawings: Row[];
  party_groups: Row[];
}

const PARTS = ['floor', 'walls', 'caves', 'rounds', 'ends', 'stairs', 'features'];
/** The table's size check; the database counts its own spelling of the JSON, with a space after each comma and colon. */
const MOST = 262_144;
const changed: Result = { data: null, error: { message: 'That map has changed since.', code: 'GR409' } };
const raised = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });

export function levelDrawings(tables: DrawingTables, parts: { isGm(campaign: unknown): boolean; paintedBefore(grid: unknown, asOf: unknown): boolean; holdCopy(asset: unknown): void; replaced(asset: string): void }) {
  const picturesOf = (grid: unknown, group: number) => tables.level_grid_views.filter((v) => v.grid_id === grid && Number(v.group_number) === group && !v.undone && v.asset_id);
  /** A level's drawings emptied: one group's, or every group's (null). */
  const empty = (grid: unknown, group: number | null) => {
    for (const d of tables.level_drawings) if (d.grid_id === grid && (group === null || d.group_number === group)) d.drawing = null;
  };
  /** A picture tied to a group, by whatever ties one, empties its drawing. */
  const pictureTied = (view: Row) => {
    if (view.asset_id && view.undone !== true) empty(view.grid_id, Number(view.group_number));
  };
  /** The drawings of these groups, as the players' read of the level sends them. */
  const copies = (grid: unknown, groups: readonly number[], unsafe: boolean) =>
    tables.level_drawings
      .filter((d) => d.grid_id === grid && groups.includes(Number(d.group_number)) && picturesOf(grid, Number(d.group_number)).length === 0)
      .map((d) => ({ group: Number(d.group_number), view: null, held: d.drawing === null || unsafe, drawing: unsafe ? null : structuredClone(d.drawing) }));

  const send = ({ grid, party_group, drawing, as_of }: Row): Result => {
    const level = tables.level_grids.find((g) => g.id === grid);
    if (!level || !parts.isGm(level.campaign_id)) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    if (level.replaced || level.undone) return changed;
    const group = Number(party_group);
    if (group !== 1 && !tables.party_groups.some((g) => g.campaign_id === level.campaign_id && Number(g.number) === group)) return raised("That group isn't in this campaign.");
    const given = typeof drawing === 'object' && drawing !== null && !Array.isArray(drawing) ? Object.entries(drawing) : [];
    const whole = given.length === PARTS.length && given.every(([part, value]) => PARTS.includes(part) && Array.isArray(value));
    if (!whole || JSON.stringify(drawing, null, 1).replace(/\n */g, ' ').length > MOST) return raised("That drawing can't be read.");
    if (parts.paintedBefore(level.id, as_of)) return changed;
    for (const view of picturesOf(level.id, group)) {
      parts.replaced(String(view.asset_id));
      parts.holdCopy(view.asset_id);
      view.asset_id = null;
    }
    const next = { drawing: structuredClone(drawing), updated_at: new Date().toISOString() };
    const kept = tables.level_drawings.find((d) => d.grid_id === level.id && d.group_number === group);
    if (kept) Object.assign(kept, next);
    else tables.level_drawings.push({ grid_id: level.id, group_number: group, campaign_id: level.campaign_id, ...next });
    return { data: null, error: null };
  };

  return { empty, pictureTied, copies, send };
}
