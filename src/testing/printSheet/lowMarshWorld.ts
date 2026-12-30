// A stand-in database for the Print pop-up's tests (#1979; the layout page's src/testing/printLayout.tsx, and the page
// making's unit tests): the fen fixture with the invented Low Marsh sheet, and the invented Brannoch of page 101 as Sam's
// character, whose GM is Priya.
import fen from '../../../scripts/fixtures/m5b-creation.fixture.json';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { createCompany } from '../../core/campaignCommands.ts';
import { type Command, runCommand } from '../../core/commands.ts';
import { loadCurrentUser } from '../../core/currentUser.ts';
import { assignCompany } from '../../modules/characters/commands.ts';
import { applySheetLayout } from '../../modules/characters/fields.ts';
import type { PrintedCharacter } from '../../modules/characters/filledPages.ts';
import { addCoin, loadPurse } from '../../modules/inventory/purse.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../fakeDb.ts';
import { sceneBuilder, standInWriter } from '../scenarios/sceneBuilder.ts';
import lowMarsh from './low-marsh.json';

/** The Low Marsh sheet's keys that the fen setting writes in another way. */
const FEN_KEYS: Record<string, string> = {
  'scores.GRI': 'scores.GRT',
  'abilityModifiers.GRI': 'abilityModifiers.GRT',
  'scores.LOR': 'scores.LORE',
  'abilityModifiers.LOR': 'abilityModifiers.LORE',
  'scores.CHA': 'scores.CHARM',
  'abilityModifiers.CHA': 'abilityModifiers.CHARM',
};
/** A trait of the bog folk that the pack keeps for the GM: it must be on nobody's paper (hard rule 5). */
export const GM_TRAIT = 'Heron blood';
const FIELDS = [...fen.fieldTemplates[0]!.fields, { key: 'outlook', label: 'Outlook', type: 'text' }];

/** The fen setting with the Low Marsh sheet, its coins and saves, and a Lantern Warden who has this character's traits. */
function lowMarshPack(traits: PrintedCharacter['traits']): ReadPack {
  const [rules] = fen.rulesSets;
  const [layout] = fen.fieldTemplates;
  const boxes = lowMarsh.printed.boxes.map((box) => ({ ...box, show: typeof box.show === 'string' ? (FEN_KEYS[box.show] ?? box.show) : box.show }));
  const read = readPackJson(
    JSON.stringify({
      ...fen,
      rulesSets: [
        {
          ...rules!,
          attack: { style: 'ascending', unarmouredAC: 10 },
          currency: [
            { key: 'crown', label: 'Crowns', valueInBase: 100 },
            { key: 'silver', label: 'Silver', valueInBase: 10 },
            { key: 'bit', label: 'Bits', valueInBase: 1 },
          ],
          movement: { default: 18, round: 'speed * 1', watch: 'speed * 3', day: 'speed / 5' },
        },
      ],
      items: fen.items.map((item) => ({ ...item, value: { silver: 1 } })),
      races: fen.races.map((race) => (race.id === 'bog-folk' ? { ...race, abilities: [{ name: GM_TRAIT, note: 'The herons know this one.' }], gmOnly: ['abilities'] } : { ...race, abilities: [] })),
      classes: fen.classes.map((klass) =>
        klass.id === 'lantern-warden'
          ? { ...klass, progression: [{ level: 1, hitDice: '1d8', attack: 1, saves: { mire: 11, drowning: 12, fever: 13, wisps: 14, barrow: 15 } }], abilities: traits.map(({ name, text }) => ({ name, note: text })) }
          : klass,
      ),
      xpTables: [{ id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }, { level: 3, xp: 3000 }, { level: 4, xp: 6000 }] }],
      images: lowMarsh.printed.pages.map(({ imageId }) => ({ id: imageId, name: imageId, type: 'sheet', file: `images/${imageId}.png` })),
      fieldTemplates: [{ ...layout!, fields: FIELDS, printed: { ...lowMarsh.printed, boxes } }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

export interface LowMarshWorld {
  world: FakeWorld;
  gm: string;
  /** The character's player, signed in. */
  sam: string;
  packId: string;
  character: { id: string; campaignId: string };
}

/** The campaign with this character in it; `pages` are the sheet's empty pages in the store, by their image's id. */
export async function lowMarshWorld(who: PrintedCharacter, pages: Record<string, Blob>): Promise<LowMarshWorld> {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  // The campaign's other player, with no character.
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const { db } = world;
  const registry = createAppRegistry();
  const run = async <I, T, O>(command: Command<I, T, O>, input: I): Promise<O> => {
    const done = await runCommand(registry, db, (await loadCurrentUser(db))!, command, input);
    if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
    return done.value;
  };
  const build = sceneBuilder(standInWriter(world), (person) => ({ gm, playerB: jo })[person as string] ?? sam);
  const figure = (key: string) => Number(who.figures[key]!.replace(',', ''));

  world.signInAs(gm);
  const campaign = await build.campaign({ name: 'The Low Marsh', settings: { encumbrance: { mode: 'coin' } } });
  const campaignId = campaign.id;
  const packId = await run(importPack, { pack: lowMarshPack(who.traits) });
  await run(attachPack, { campaignId, packId });
  await run(applySheetLayout, { campaignId, fields: FIELDS });
  for (const [imageId, picture] of Object.entries(pages)) world.files.set(`pack-files/${packId}/sheet!${imageId}`, picture);

  // Its signed link is at https://files.example, which a layout check answers with low-marsh-portrait.png.
  const portrait = await build.file(campaign, { visibility: 'all', name: 'Brannoch' });
  const { id } = await build.character(campaign, {
    owner: 'playerA',
    name: who.name,
    portrait_asset_id: portrait.id,
    level: 3,
    hp_current: figure('hp'),
    hp_max: figure('hpMax'),
    classes: [{ classRef: 'lantern-warden', level: 3, xp: figure('xp') }],
    race_ref: 'bog-folk',
    fields: { mus: 15, nim: 12, grt: 13, wit: 10, lore: 9, charm: 11, outlook: 'Neutral', languages: who.languages.join(', ') },
    notes: who.notes.join(' '),
  });
  // Sam plays Brannoch: the campaign opens on this character.
  world.tables.members.find((m) => m.user_id === sam)!.active_actor_id = id;
  for (const { name, weight, place } of who.things) {
    const [, plain, times] = /^(.*?)(?:, in hand|, lit)?(?: × (\d+))?$/.exec(name)!;
    const qty = Number(times ?? 1);
    const kind = /coat/i.test(name) ? { slot: 'armour', armour: { base: 11 } } : /shield/i.test(name) ? { slot: 'shield', armour: { acBonus: 1 } } : { slot: 'hand' };
    await build.item(
      { id, campaignId, name: who.name, ownerId: sam },
      {
        name: plain!,
        qty,
        weight_coin: weight === '' ? null : Math.round(Number(weight) / qty),
        equipped: place === 'worn',
        per_units: 1,
        item_data: weight === '' ? { unencumbering: true } : place === 'worn' ? kind : {},
      },
    );
  }
  // As the app does, the purse is read before a change to it.
  await loadPurse(db, campaignId, id);
  await run(addCoin, { to: { campaignId, actorId: id, locationId: null, ownerUserId: sam, archived: false }, coins: { crown: 19, silver: 12, bit: 3 } });
  const company = await run(createCompany, { campaignId, name: 'The Wardens of Low Marsh' });
  await run(assignCompany, { character: { id, campaignId, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false }, companyId: company.id });
  world.signInAs(sam);
  return { world, gm, sam, packId, character: { id, campaignId } };
}
