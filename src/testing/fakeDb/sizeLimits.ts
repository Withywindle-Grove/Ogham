// The stand-in's copy of the size limits on what a member can store (#1605): the constraints of
// supabase/migrations/20261225060000_db_1605_member_size_limits.sql, proved by
// supabase/tests/db-1605-member-size-limits.test.ts. A text column's limit is the database's own. A jsonb column's is
// measured here on its compact JSON text, so it can be a few characters or bytes off the database's: near the limit, the
// database test decides. A character's pins (#1824) are held here too, by their own rule. The marching order's limit has
// no copy: here its saved orders change through functions only.
type Row = Record<string, unknown>;

const NAME = 200;
const WORDS = 20_000;
const BYTES = 65_536;

const chars = (value: unknown) => (typeof value === 'string' ? [...value].length : 0);
const textChars = (value: unknown) => (value === null || value === undefined ? 0 : [...JSON.stringify(value)].length);
const bytesOf = (words: string) => new TextEncoder().encode(words).length;
const bytes = (value: unknown) => (value === null || value === undefined ? 0 : bytesOf(JSON.stringify(value)));

const isObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Like private.valid_pins (20261229000010_plt_1824_more_pins.sql); one case table proves both, src/testing/pinCases.ts. */
const validPins = (pins: unknown): boolean =>
  Array.isArray(pins) &&
  pins.length <= 24 &&
  pins.every((pin: unknown) => {
    if (!isObject(pin) || Object.keys(pin).some((field) => field !== 'kind' && field !== 'key')) return false;
    const { kind, key } = pin;
    const size = typeof key === 'string' ? bytesOf(key) : 0;
    // A missing key passes there: SQL's test of nothing is neither true nor false.
    return typeof kind === 'string' && ['spell', 'trait', 'skill', 'detail', 'reference'].includes(kind) && (key === undefined || (size >= 1 && size <= 320));
  });

type Limit = [constraint: string, over: (row: Row) => boolean];
const LIMITS: Record<string, Limit[]> = {
  actors: [
    ['actors_name_size', (row) => chars(row.name) > NAME],
    ['actors_notes_size', (row) => chars(row.notes) > WORDS],
    ['actors_backstory_size', (row) => chars(row.backstory) > WORDS],
    ['actors_fields_size', (row) => bytes(row.fields) > BYTES],
  ],
  profiles: [['profiles_display_name_size', (row) => chars(row.display_name) > NAME]],
  requests: [
    ['requests_prompt_size', (row) => textChars(row.prompt) > WORDS],
    ['requests_entry_size', (row) => textChars(row.entry) > WORDS],
  ],
  character_play: [['character_play_pins_check', (row) => row.pins !== undefined && !validPins(row.pins)]],
  character_layouts: [['character_layouts_sections_size', (row) => bytes(row.sections) > BYTES]],
  inventory_lines: [['inventory_lines_one_off_size', (row) => !row.library_entry_id && !row.source_pack_id && bytes(row.item_data) > BYTES]],
};

/** The refusal of the first of `rows` (each as it would be stored) that is over a limit of its table, or null. */
export function overSize(table: string, rows: readonly Row[]): { message: string; code: string } | null {
  for (const [constraint, over] of LIMITS[table] ?? []) {
    if (rows.some(over)) return { message: `new row for relation "${table}" violates check constraint "${constraint}"`, code: '23514' };
  }
  return null;
}
