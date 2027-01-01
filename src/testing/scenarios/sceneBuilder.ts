// The typed scene builder (spec docs/specs/shared-scenarios.md, SC-B; ap6-2): one way in for each kind of given row a
// scenario needs (a campaign, a character, an item, a place, a visit, a status, a file, a vote, a way of exploring the GM
// chose). A scenario gives only the values its rule needs; the defaults below fill the rest, once, one function per kind.
// Only the writing differs by side: the stand-in writer (`standInWriter`, here) fills the columns the database fills itself and pushes the rows; the real writer
// (supabase/tests/scenarios.test.ts) inserts them with the secret key and reads back the made rows, which proves the
// default rows are a shape the database takes.
//
// Items and statuses with hidden parts are not made here: the app's own command makes them in the scenario
// (`addItem`, `addStatus`), so the database's copy rule (private.copy_item_details, the secret condition's split) runs.
// Invented names only (hard rule 2).
import { assetPath } from '../../core/files.ts';
import type { Database } from '../../core/database.types.ts';
import type { FakeWorld } from '../fakeDb.ts';
import type { Who } from '../permissionCases.ts';

export type TableName = keyof Database['public']['Tables'];
export type Row = Record<string, unknown>;
type Values<T extends TableName> = Partial<Database['public']['Tables'][T]['Insert']>;

/** Where the builder's rows go: the stand-in's tables or the real database. */
export interface SceneWriter {
  /** Writes the rows and answers them as stored (with their ids and the columns the database fills), in order. */
  insert(table: TableName, rows: Row[]): Promise<Row[]>;
  /** Keeps a file's bytes at its path (<campaign id>/<asset id>) in the campaign files bucket. */
  storeFile(path: string, bytes: Blob): Promise<void>;
}

export interface CampaignHandle {
  id: string;
  name: string;
}
export interface CharacterHandle {
  id: string;
  campaignId: string;
  name: string;
  /** The player who plays it; null for the GM's own character. */
  ownerId: string | null;
}
export interface ItemHandle {
  id: string;
  campaignId: string;
  actorId: string;
  name: string;
}
export interface PlaceHandle {
  id: string;
  campaignId: string;
  name: string;
}
export interface VisitHandle {
  id: string;
  campaignId: string;
  placeId: string;
  group: number;
}
export interface StatusHandle {
  id: string;
  campaignId: string;
  actorId: string;
  name: string;
}
export interface FileHandle {
  id: string;
  campaignId: string;
  name: string;
  /** Where its bytes are kept: <campaign id>/<asset id>. */
  path: string;
  visibility: 'gm' | 'all' | 'users';
}

export interface FileValues {
  visibility: 'gm' | 'all' | 'users';
  /** With `users`: the people it is shown to. */
  shownTo?: Who[];
  kind?: 'handout' | 'map';
  name?: string;
}

export interface VoteHandle {
  id: string;
  campaignId: string;
}

export interface VoteValues {
  secondsLeft: number;
  /** Who votes in it, and what each has given; null: nothing yet. */
  ballots: Partial<Record<Who, 'yay' | 'nay' | 'abstain' | null>>;
}

export interface SceneBuilder {
  /** The campaign, run by the GM, with Player A and Player B as players; the outsider is not a member. */
  campaign(values?: Values<'campaigns'>): Promise<CampaignHandle>;
  /** An approved character played by `owner` (the GM: the GM's own). */
  character(campaign: CampaignHandle, values: { owner: Who } & Values<'actors'>): Promise<CharacterHandle>;
  /** A plain inventory line on a character (no pack entry). */
  item(carrier: CharacterHandle, values?: Values<'inventory_lines'>): Promise<ItemHandle>;
  /** A plain place. */
  place(campaign: CampaignHandle, values?: Values<'places'>): Promise<PlaceHandle>;
  /** A group's visit to a place (group 1 unless said), on the campaign's expedition (made if none is under way). */
  visit(place: PlaceHandle, values?: Values<'group_places'>): Promise<VisitHandle>;
  /** A plain status (no secret condition). */
  status(character: CharacterHandle, values?: Values<'character_statuses'>): Promise<StatusHandle>;
  /** A file: its asset row and its stored bytes. */
  file(campaign: CampaignHandle, values: FileValues): Promise<FileHandle>;
  /**
   * A vote already called, with its ballots: for a rule on its clock, as no test waits (the app's own command gives it 3
   * minutes). `secondsLeft` under 0: its time is over and nobody has asked for its end yet.
   */
  vote(caller: CharacterHandle, values: VoteValues): Promise<VoteHandle>;
  /**
   * The GM's way of exploring for a place as it was kept when they chose, over a mark or not: for a rule on a mark that
   * came or went since (the app's own command reads the marks there are now).
   */
  wayChoice(place: PlaceHandle, values: Pick<Values<'exploration_choices'>, 'way' | 'over_mark'>): Promise<void>;
}

/** The rows each kind writes: its invented defaults, then the scenario's values. One function per kind. */
export const sceneRows = {
  campaign: (gmId: string, values: Values<'campaigns'> = {}): Row => ({ name: 'The Reedmouth Delve', created_by: gmId, ...values }),
  members: (campaignId: string, gmId: string, players: string[]): Row[] => [
    { campaign_id: campaignId, user_id: gmId, base_role: 'gm' },
    ...players.map((userId) => ({ campaign_id: campaignId, user_id: userId, base_role: 'player' })),
  ],
  character: (campaignId: string, ownerId: string | null, values: Values<'actors'> = {}): Row => ({
    campaign_id: campaignId,
    kind: 'pc',
    name: 'Tamsin Reedwalker',
    owner_type: ownerId ? 'user' : 'gm',
    owner_user_id: ownerId,
    approval: 'approved',
    hp_current: 6,
    hp_max: 6,
    ...values,
  }),
  item: (carrier: CharacterHandle, values: Values<'inventory_lines'> = {}): Row => ({
    campaign_id: carrier.campaignId,
    actor_id: carrier.id,
    name: 'Coil of reed rope',
    category: 'gear',
    qty: 1,
    how_got: 'found',
    ...values,
  }),
  place: (campaignId: string, values: Values<'places'> = {}): Row => ({ campaign_id: campaignId, name: 'The Moth Gallery', ...values }),
  expedition: (campaignId: string, values: Values<'expeditions'> = {}): Row => ({ campaign_id: campaignId, mode: 'dungeon', ...values }),
  visit: (place: PlaceHandle, expeditionId: string, values: Values<'group_places'> = {}): Row => ({ campaign_id: place.campaignId, place_id: place.id, expedition_id: expeditionId, group_number: 1, ...values }),
  status: (character: CharacterHandle, values: Values<'character_statuses'> = {}): Row => ({ campaign_id: character.campaignId, actor_id: character.id, name: 'Muddy boots', ...values }),
  file: (campaignId: string, shownTo: string[], values: FileValues): Row => ({
    campaign_id: campaignId,
    kind: values.kind ?? 'handout',
    name: values.name ?? 'Ferry timetable',
    visibility: values.visibility,
    visible_to: values.visibility === 'users' ? shownTo : [],
  }),
  vote: (caller: CharacterHandle, secondsLeft: number): Row => ({ campaign_id: caller.campaignId, called_by: caller.ownerId, ends_at: new Date(Date.now() + secondsLeft * 1000).toISOString() }),
  ballot: (vote: VoteHandle, playerId: string, choice: string | null): Row => ({ vote_id: vote.id, campaign_id: vote.campaignId, player_user_id: playerId, choice }),
};

/** An invented file's bytes (the bucket takes pictures). */
const FILE_BYTES = () => new Blob(['invented file'], { type: 'image/png' });

const one = async (writer: SceneWriter, table: TableName, row: Row): Promise<Row> => {
  const [made] = await writer.insert(table, [row]);
  if (!made) throw new Error(`The builder made no ${table} row`);
  return made;
};

/** The builder, on a writer; `userId` names the people (the GM, Player A, Player B). */
export function sceneBuilder(writer: SceneWriter, userId: (who: Who) => string): SceneBuilder {
  /** Each campaign's expedition under way, made with its first visit. */
  const underWay = new Map<string, string>();
  return {
    async campaign(values) {
      const made = await one(writer, 'campaigns', sceneRows.campaign(userId('gm'), values));
      const id = String(made.id);
      await writer.insert('members', sceneRows.members(id, userId('gm'), [userId('playerA'), userId('playerB')]));
      return { id, name: String(made.name) };
    },
    async character(campaign, { owner, ...values }) {
      const ownerId = owner === 'gm' ? null : userId(owner);
      const made = await one(writer, 'actors', sceneRows.character(campaign.id, ownerId, values));
      return { id: String(made.id), campaignId: campaign.id, name: String(made.name), ownerId };
    },
    async item(carrier, values) {
      const made = await one(writer, 'inventory_lines', sceneRows.item(carrier, values));
      return { id: String(made.id), campaignId: carrier.campaignId, actorId: carrier.id, name: String(made.name) };
    },
    async place(campaign, values) {
      const made = await one(writer, 'places', sceneRows.place(campaign.id, values));
      return { id: String(made.id), campaignId: campaign.id, name: String(made.name) };
    },
    async visit(place, values) {
      const expedition = underWay.get(place.campaignId) ?? String((await one(writer, 'expeditions', sceneRows.expedition(place.campaignId))).id);
      underWay.set(place.campaignId, expedition);
      const made = await one(writer, 'group_places', sceneRows.visit(place, expedition, values));
      return { id: String(made.id), campaignId: place.campaignId, placeId: place.id, group: Number(made.group_number) };
    },
    async status(character, values) {
      const made = await one(writer, 'character_statuses', sceneRows.status(character, values));
      return { id: String(made.id), campaignId: character.campaignId, actorId: character.id, name: String(made.name) };
    },
    async wayChoice(place, values) {
      await one(writer, 'exploration_choices', { campaign_id: place.campaignId, place_id: place.id, ...values });
    },
    async vote(caller, { secondsLeft, ballots }) {
      const made = await one(writer, 'scene_votes', sceneRows.vote(caller, secondsLeft));
      const vote: VoteHandle = { id: String(made.id), campaignId: caller.campaignId };
      await writer.insert('scene_ballots', (Object.keys(ballots) as Who[]).map((who) => sceneRows.ballot(vote, userId(who), ballots[who] ?? null)));
      return vote;
    },
    async file(campaign, values) {
      const made = await one(writer, 'assets', sceneRows.file(campaign.id, (values.shownTo ?? []).map(userId), values));
      const id = String(made.id);
      const path = assetPath(campaign.id, id);
      await writer.storeFile(path, FILE_BYTES());
      return { id, campaignId: campaign.id, name: String(made.name), path, visibility: values.visibility };
    },
  };
}

/**
 * The columns the database fills itself on the builder's tables (their defaults in supabase/migrations/, as the stand-in
 * keeps them: `addCampaign`, `characterDefaults` in fakeDb.ts), and the prefix of the stand-in's ids.
 */
const STAND_IN_FILLS: Partial<Record<TableName, { prefix: string; fill: (at: string) => Row }>> = {
  campaigns: { prefix: 'campaign', fill: (at) => ({ sigil_asset_id: null, out_day: false, active_night: false, retired_at: null, created_at: at }) },
  members: { prefix: 'member', fill: (at) => ({ active_actor_id: null, joined_at: at }) },
  actors: {
    prefix: 'actor',
    fill: (at) => ({
      status: 'active',
      fields: {},
      portrait_asset_id: null,
      company_id: null,
      level: 1,
      review_note: '',
      hp_max: null,
      hp_current: null,
      classes: [],
      race_ref: null,
      creation: {},
      weapon_skills: [],
      backstory: '',
      notes: '',
      created_at: at,
    }),
  },
  inventory_lines: {
    prefix: 'line',
    fill: (at) => ({
      location_id: null,
      library_entry_id: null,
      source_entry_id: null,
      container_line_id: null,
      category: '',
      weight_coin: null,
      slots: null,
      stack: 1,
      qty: 1,
      equipped: false,
      cost: '',
      notes: '',
      item_data: {},
      conditions: [],
      approval: 'approved',
      pinned: false,
      identified: true,
      appears_as: '',
      version: 1,
      created_at: at,
      updated_at: at,
    }),
  },
  places: { prefix: 'place', fill: (at) => ({ description: '', town: {}, key_shown: false, common_shut: false, undone: false, version: 1, created_at: at, updated_at: at }) },
  expeditions: { prefix: 'expedition', fill: (at) => ({ session_id: null, started_at: 0, ended_at: null, who_went: [], summary: null, started_by: null, undone: false, version: 1, created_at: at, updated_at: at }) },
  group_places: { prefix: 'visit', fill: (at) => ({ shown: false, moved_on: false, undone: false, created_by: null, created_at: at, updated_at: at }) },
  character_statuses: {
    prefix: 'status',
    fill: (at) => ({
      condition_id: null,
      icon: null,
      stacks: 1,
      stacking: false,
      levels: null,
      level: null,
      source: 'typed',
      note: null,
      started_at: 0,
      ends_at: null,
      total_seconds: null,
      unit: null,
      secret: false,
      ended_at: null,
      end_reason: null,
      until_rest: false,
      undone: false,
      version: 1,
      created_at: at,
      updated_at: at,
    }),
  },
  scene_votes: { prefix: 'scene-vote', fill: (at) => ({ group_number: 1, called_by: null, paused_seconds: null, length_seconds: 180, state: 'open', result: null, undone: false, created_at: at, updated_at: at }) },
  exploration_choices: { prefix: 'exploration-choice', fill: (at) => ({ way: null, over_mark: false, outdoors: null, undone: false, created_by: null, created_at: at, updated_at: at }) },
  scene_ballots: { prefix: 'scene-ballot', fill: (at) => ({ choice: null, created_at: at, updated_at: at }) },
  assets: { prefix: 'asset', fill: (at) => ({ name: '', visibility: 'gm', visible_to: [], revealed_at: null, uploaded_by: null, created_by: null, created_at: at }) },
};

/** The stand-in writer: fills what the database fills and pushes the rows into the world's tables. */
export function standInWriter(world: FakeWorld): SceneWriter {
  const tables = world.tables as unknown as Record<string, Row[]>;
  return {
    async insert(table, rows) {
      const fills = STAND_IN_FILLS[table];
      if (!fills || !tables[table]) throw new Error(`The stand-in writer doesn't write ${table}`);
      const at = new Date().toISOString();
      const made: Row[] = rows.map((row) => ({ id: `${fills.prefix}-${crypto.randomUUID()}`, ...fills.fill(at), ...row }));
      for (const row of made) {
        // Like the database (storage_path is generated: <campaign id>/<asset id>).
        if (table === 'assets') row.storage_path = assetPath(String(row.campaign_id), String(row.id));
        tables[table].push(row);
        if (table === 'campaigns') {
          // Like the database, as `addCampaign` (fakeDb.ts): every campaign has its Party stash and its clock, at 0.
          world.tables.locations.push({ id: `location-stash-${String(row.id)}`, campaign_id: row.id, kind: 'stash', name: 'Party stash' });
          world.tables.campaign_clocks.push({ id: `clock-${String(row.id)}`, campaign_id: row.id, seconds: 0, version: 1 });
        }
      }
      return made.map((row) => ({ ...row }));
    },
    async storeFile(path, bytes) {
      world.files.set(path, bytes);
    },
  };
}
