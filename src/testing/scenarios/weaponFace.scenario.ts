// A hidden magic weapon filed under another kind reads as a weapon before its magic is told (#2669; K22a, MG-4 ⚑ 1, #1034;
// hard rule 5), and the GM still reads the true category of a hidden magic item whose entry is gone or has another category
// now (#1550). Both directions: the player's device draws the same kind of thing before and after the tell, and a plain
// flask that can be thrown stays gear. The items are made with the app's commands, so the database's own copy rule runs.
// Invented names only.
import { expect } from 'vitest';
import { loadLog, loadLogNames } from '../../core/events.ts';
import { addItem, loadInventory, tellItem, untellItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { isWeaponByKind } from '../../modules/inventory/packView.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../modules/library/homebrew.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.face_category, private.line_true_category (supabase/migrations/20270102001380_batch1_2669_1636_unidentified_items.sql)',
  test: 'supabase/tests/batch1-2669-face-weapon.test.ts',
};

const PLAYERS: Who[] = ['playerA', 'playerB'];
const PIKE = { id: 'reed-pike', name: 'Pike of the ninth heron', category: 'magic-misc', appearsAs: 'Reed pike', startsUnidentified: true, weapon: { damage: '1d8' } };
const FLASK = { id: 'mire-flask', name: 'Mire flask', category: 'misc', weapon: { damage: '1d8' } };
type Item = typeof PIKE | typeof FLASK;
type Campaign = Awaited<ReturnType<ScenarioContext['build']['campaign']>>;

/** The GM's add of this item, from its entry in the pack, to Player A's new character. */
async function toWren(ctx: ScenarioContext, campaign: Campaign, packId: string, item: Item) {
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item.id });
  if (!entry) throw new Error(`No entry ${item.id} (${ctx.side})`);
  const carrier: CarrierRef = { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false };
  const line = await ctx.as('gm', addItem, {
    carrier,
    item: { libraryEntryId: String(entry.id), name: item.name, category: item.category, weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
  return { id: line.id, carrier };
}

/** A campaign that uses a pack with the item, and the item among a character's things. */
async function fromPack(ctx: ScenarioContext, item: Item) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Heronmere Arms', version: '1.0.0' }, items: [item] }));
  if (!read.ok) throw new Error(read.message);
  const campaign = await ctx.build.campaign();
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  return { campaignId: campaign.id, line: await toWren(ctx, campaign, packId, item) };
}

/** A campaign whose homebrew has the item, the item among a character's things, and the GM's save of that entry. */
async function fromHomebrew(ctx: ScenarioContext, item: Item) {
  const campaign = await ctx.build.campaign();
  const save = (data: Record<string, unknown>) => ctx.as('gm', saveHomebrewEntry, { campaignId: campaign.id, campaignName: 'The Reedmouth Delve', kind: 'item', data });
  await save(item);
  const [home] = await ctx.stored('packs', { campaign_id: campaign.id });
  return { campaignId: campaign.id, line: await toWren(ctx, campaign, String(home!.id), item), save };
}

/** The line as this person's device holds it: its category, its copy's, and whether it is drawn as a weapon. */
async function lineRead(ctx: ScenarioContext, who: Who, campaignId: string, id: string) {
  const line = (await ctx.read(who, (db) => loadInventory(db, campaignId)))!.lines.find((l) => l.id === id)!;
  return { category: line.category, copy: line.details.category, weapon: isWeaponByKind(line) };
}

export const scenarios: Scenario[] = [
  {
    says: 'a hidden magic weapon filed under another kind is a weapon to its players before and after its magic is told, and again once it is hidden; nothing they read says "magic" while it is',
    mirrors,
    async run(ctx) {
      const { campaignId, line } = await fromPack(ctx, PIKE);
      const hidden = async (when: string) => {
        for (const who of PLAYERS) {
          expect(await lineRead(ctx, who, campaignId, line.id), `${who} reads a weapon ${when} (${ctx.side})`).toEqual({ category: 'weapon', copy: 'weapon', weapon: true });
        }
      };
      await hidden('at its making');
      for (const who of PLAYERS) {
        const read = await ctx.read(who, async (db, user) => [await loadInventory(db, campaignId), await loadLog(db, campaignId, { verbose: true }), await loadLogNames(db, campaignId, user.id)]);
        expect(readText(read), `${who} reads no magic (${ctx.side})`).not.toMatch(/magic-misc|ninth heron/);
      }
      expect((await lineRead(ctx, 'gm', campaignId, line.id)).category, `the GM reads the true category (${ctx.side})`).toBe('magic-misc');
      await ctx.as('gm', tellItem, { line, fact: 'magic' });
      for (const who of PLAYERS) {
        expect(await lineRead(ctx, who, campaignId, line.id), `${who} reads the magic told (${ctx.side})`).toEqual({ category: 'magic-misc', copy: 'magic-misc', weapon: true });
      }
      await ctx.as('gm', untellItem, { line, fact: 'magic' });
      await hidden('hidden again');
    },
  },
  {
    says: 'a plain flask with attack numbers stays gear for its players',
    mirrors,
    async run(ctx) {
      const { campaignId, line } = await fromPack(ctx, FLASK);
      for (const who of PLAYERS) expect(await lineRead(ctx, who, campaignId, line.id), `${who} (${ctx.side})`).toEqual({ category: 'misc', copy: 'misc', weapon: false });
    },
  },
  {
    says: 'the GM still reads the true category of a hidden magic item once its entry has another category, and once it is deleted; its players read the face all along',
    mirrors: { ...mirrors, rule: 'private.kept_true_categories, private.line_true_category (supabase/migrations/20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql)' },
    async run(ctx) {
      const { campaignId, line, save } = await fromHomebrew(ctx, PIKE);
      const reads = async (when: string) => {
        expect((await lineRead(ctx, 'gm', campaignId, line.id)).category, `the GM, ${when} (${ctx.side})`).toBe('magic-misc');
        for (const who of PLAYERS) expect((await lineRead(ctx, who, campaignId, line.id)).category, `${who}, ${when} (${ctx.side})`).toBe('weapon');
      };
      await save({ ...PIKE, category: 'curio' });
      await reads('its entry in another category');
      await ctx.as('gm', deleteHomebrewEntry, { campaignId, kind: 'item', packEntryId: PIKE.id });
      await reads('its entry deleted');
    },
  },
];
