// The invented pack, campaign and reads of the picture scenarios (M3 of the Scene build, #1664): pictureShows.scenario.ts
// (what is shown, and to whom), picturesPutAway.scenario.ts (groups, and a player's ✕) and placePictures.scenario.ts (the
// pictures of a place's text, #2043). Invented names only.
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { showEntryPicture } from '../../app/showEntryPicture.ts';
import { runCommand, type Command, type CommandResult } from '../../core/commands.ts';
import { fileLinks, FILES_BUCKET, PACK_FILES_BUCKET } from '../../core/files.ts';
import { loadShownPictures, type PicturedEntry, type PictureInput } from '../../modules/expedition/pictureShows.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { addPackPicture, type PackPictureType } from '../../modules/library/packPictures.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { logRead, newestLine, readText, type ScenarioContext, type Who } from './scenario.ts';

const registry = createAppRegistry();

export const LURKER_ALT = 'A hunched shape under duckweed, one pale eye open.';
export const OSK_ALT = 'A thin man with an eel trap on his back.';
/** What no player may read, shown or not: whose picture it is, the image's id and its title. */
export const NEVER = ['Bog lurker', 'bog-lurker', 'fen-art-lurker', 'What waits in the weed', 'Osk the Eeler', '"osk"', 'fen-art-osk'];

const IMAGES: Row[] = [
  { id: 'fen-art-lurker', file: 'art/lurker.webp', type: 'art', title: 'What waits in the weed', alt: LURKER_ALT, visibility: 'revealable' },
  { id: 'fen-art-osk', file: 'art/osk.webp', type: 'art', alt: OSK_ALT, visibility: 'revealable' },
  { id: 'fen-art-face', file: 'art/face.webp', type: 'art', title: 'The true face', alt: 'A face with no mouth.', visibility: 'gm' },
];
/** Another person, whose imageId names GM-only art, with the words for it written into the pack by hand. */
const MOTT: Row = { id: 'mott', name: 'Mott of the Reeds', imageId: 'fen-art-face', imageAlt: 'Written by hand.', imageTitle: 'By hand' };

/** The invented pack: a creature and a person with a picture each, a creature with none, and Mott. */
export function fenPack(change: { version?: string; images?: Row[]; more?: Row } = {}): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'black-fen', name: 'The Black Fen', version: change.version ?? '1.0.0', kind: 'adventure' },
      statBlocks: [
        { id: 'bog-lurker', name: 'Bog lurker', imageId: 'fen-art-lurker' },
        { id: 'reed-hag', name: 'Reed hag' },
      ],
      npcs: [{ id: 'osk', name: 'Osk the Eeler', imageId: 'fen-art-osk' }, MOTT],
      images: change.images ?? IMAGES,
      ...change.more,
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
/** The pack's images with the lurker's words changed. */
export const lurkerImages = (alt: string): Row[] => IMAGES.map((image) => (image.id === 'fen-art-lurker' ? { ...image, alt } : image));

export interface Fen {
  campaign: CampaignHandle;
  packId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
  /** What the GM's eye sends: the lurker to the party unless said. */
  picture(entryId?: string, group?: number): PictureInput;
}

export const PNG = (bytes: string) => new Blob([bytes], { type: 'image/png' });
/** A file kept with the pack as the import does it; sent as art unless said, so what refuses a map or a diagram is its entry. */
export const keepPicture = (ctx: ScenarioContext, packId: string, imageId: string, bytes: string, type: PackPictureType = 'art') =>
  ctx.as('gm', addPackPicture, { packId, ownerUserId: ctx.who('gm').userId, mapId: imageId, type, image: PNG(bytes) });

/** A campaign with the pack, its two pictures kept, Wren (Player A's) and Ash (Player B's), both in the party. */
export async function inTheFen(ctx: ScenarioContext, pack: ReadPack = fenPack()): Promise<Fen> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  await keepPicture(ctx, packId, 'fen-art-lurker', 'the lurker');
  await keepPicture(ctx, packId, 'fen-art-osk', 'osk');
  await keepPicture(ctx, packId, 'fen-art-face', 'the true face');
  const kind = (id: string): PicturedEntry['kind'] => (['osk', 'mott'].includes(id) ? 'npc' : 'statBlock');
  return { campaign, packId, wren, ash, picture: (entryId = 'bog-lurker', group = 1) => ({ campaignId: campaign.id, group, entry: { packId, kind: kind(entryId), entryId } }) };
}

/** A command run as that person, its answer or its refusal as the app gives it. */
export const run = <I, T, O>(ctx: ScenarioContext, who: Who, command: Command<I, T, O>, input: I): Promise<CommandResult<O>> => ctx.read(who, (db, user) => runCommand(registry, db, user, command, input));
/** The words of a refusal; '' when it was done. */
export const refusal = (done: CommandResult<unknown>): string => (done.ok ? '' : done.message);

/** The GM's eye tapped open, as the app does it: the copy made on the GM's device, then shown. */
export const tapShow = (ctx: ScenarioContext, input: PictureInput): Promise<CommandResult<string | null>> => ctx.read('gm', (db, user) => showEntryPicture(registry, db, user, input));
/** The same, which must have shown it: the show's id. */
export async function show(ctx: ScenarioContext, input: PictureInput): Promise<string> {
  const done = await tapShow(ctx, input);
  if (!done.ok || !done.value) throw new Error(`The picture was not shown (${ctx.side}): ${refusal(done) || 'shown already'}`);
  return done.value;
}

/** The pictures a player's tiles have: the words of each, in order, over their groups. */
export const alts = async (ctx: ScenarioContext, who: Who, f: Fen, asPlayer?: Who): Promise<string[]> =>
  [...((await ctx.read(who, (db) => loadShownPictures(db, f.campaign.id, asPlayer && ctx.who(asPlayer).userId))) ?? new Map<number, { alt: string }[]>()).values()].flat().map((p) => p.alt);
/** The copy a show has now. */
export const copyOf = async (ctx: ScenarioContext, showId: string): Promise<string> => String((await ctx.stored('picture_shows', { id: showId }))[0]!.asset_id);
/** Whether that person gets a link to a file of the campaign. */
export const hasLink = async (ctx: ScenarioContext, who: Who, f: Fen, copyId: string): Promise<boolean> =>
  (await ctx.read(who, (db) => fileLinks(db, [`${f.campaign.id}/${copyId}`]))).size > 0;
export const undoShow = async (ctx: ScenarioContext, f: Fen, showId: string, type: 'picture.show' | 'picture.hide') =>
  ctx.undo('gm', { campaignId: f.campaign.id, eventId: await newestLine(ctx, { campaignId: f.campaign.id, table: 'picture_shows', id: showId }, type) });

/**
 * Every way a person's device could get a picture: the reads, the stores and the files asked directly, and the whole log.
 * `images`: the pictures kept with the pack, by their ids.
 */
export async function everything(ctx: ScenarioContext, who: Who, f: Fen, images = ['fen-art-lurker', 'fen-art-osk', 'fen-art-face']): Promise<{ read: unknown; stores: unknown[]; files: unknown[]; all: string }> {
  const at = f.campaign.id;
  const assets = (await ctx.stored('assets', { campaign_id: at })).map((a) => `${at}/${String(a.id)}`);
  const kept = images.map((id) => `${f.packId}/${id}`);
  const raw = await ctx.read(who, async (db) => {
    const links = async (bucket: string, paths: string[]) =>
      paths.length === 0 ? [] : ((await db.storage.from(bucket).createSignedUrls(paths, 60)).data ?? []).filter((l) => l.signedUrl).map((l) => l.path);
    const downloads = async (bucket: string, paths: string[]) => {
      const got: string[] = [];
      for (const path of paths) if ((await db.storage.from(bucket).download(path)).data) got.push(path);
      return got;
    };
    const list = async (bucket: string, folder: string) => ((await db.storage.from(bucket).list(folder)).data ?? []).map((file) => file.name);
    return {
      read: (await db.rpc('shown_pictures', { campaign: at })).data,
      eye: (await db.rpc('picture_eye', { campaign: at, party_group: 1, pack: f.packId, the_kind: 'statBlock', the_entry: 'bog-lurker' })).data,
      stores: [
        (await db.from('assets').select('*').eq('campaign_id', at)).data,
        (await db.from('picture_shows').select('*').eq('campaign_id', at)).data,
        (await db.from('picture_put_aways').select('*').eq('campaign_id', at)).data,
      ],
      library: await readEntries(db, { packIds: [f.packId], hidden: true }),
      files: [
        await list(FILES_BUCKET, at),
        await links(FILES_BUCKET, assets),
        await downloads(FILES_BUCKET, assets),
        await list(PACK_FILES_BUCKET, f.packId),
        await links(PACK_FILES_BUCKET, kept),
        await downloads(PACK_FILES_BUCKET, kept),
      ],
    };
  });
  return { read: raw.read, stores: raw.stores, files: raw.files, all: readText(raw) + (await logRead(ctx, who, at)).all };
}
