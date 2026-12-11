// Party XP for the Player tab's level block (the level-up loop, LU3, #826; lu-1, lu-6; frames 75-A1, A2): the
// campaign's lines of party XP, read on their own (the campaign store holds no party XP), read again whenever the log
// moves; the buckets in the pack's order; the treasure carried and not counted yet; the pack's own words and page.
import { useEffect, useMemo, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { countedTreasure, loadPartyXpLines, loadTreasureXp, type PartyXpLine } from '../modules/characters/partyXp.ts';
import { partyXpOf, partyXpWords, treasureToCount, type PartyXpPart } from '../modules/characters/partyXpRead.ts';
import { loadInventory, type InventoryLine } from '../modules/inventory/inventory.ts';
import { xpSourcesOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';

/** The name of the pack whose rules set gives the place gate, else the top one that says anything about XP. */
function xpPackName(setting: CampaignSetting): string {
  const sets = setting.rulesSetsByPack ?? [];
  const says = (rules: Record<string, unknown>) => rules.xp !== undefined || rules.levelUp !== undefined;
  const top = [...sets].reverse().find((s) => says(s.rules));
  return top ? (setting.packs.find((p) => p.packId === top.packId)?.shortName ?? '') : '';
}

/**
 * The Party XP part, or null until read (or when the read failed: no row, never an error on the Player tab). `campaignId`
 * null: not read (the Player tab is not showing), so the other tabs send no request for it. `lines`: the campaign's
 * inventory from the store on a player's own screen; undefined off the store, where it is read here. The campaign's
 * Treasure gives XP setting is read once per campaign, not again when the log moves (the Scene's one read of the
 * campaign's row per tap, PR 908 fix D).
 */
export function usePartyXp(db: Db, campaignId: string | null, setting: CampaignSetting | null, lines: readonly InventoryLine[] | null | undefined, ...again: readonly unknown[]): PartyXpPart | null {
  const [read, setRead] = useState<{ xp: PartyXpLine[]; own: InventoryLine[] | null } | null>(null);
  const [treasureXp, setTreasureXp] = useState<boolean | null>(null);
  const offStore = lines === undefined;
  useEffect(() => {
    if (!campaignId) return;
    let current = true;
    void loadTreasureXp(db, campaignId).then(
      (said) => current && setTreasureXp(said),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, campaignId]);
  useEffect(() => {
    if (!campaignId) return;
    let current = true;
    void Promise.all([loadPartyXpLines(db, campaignId), offStore ? loadInventory(db, campaignId) : Promise.resolve(null)]).then(
      ([xp, inventory]) => current && setRead(xp ? { xp, own: inventory?.lines ?? null } : null),
      () => current && setRead(null),
    );
    return () => {
      current = false;
    };
    // `again`: the log's version and the screen's Try again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, campaignId, offStore, ...again]);
  return useMemo(() => {
    if (!read || !setting) return null;
    const carried = (offStore ? read.own : lines) ?? [];
    const carriers = new Set(carried.flatMap((l) => (l.actorId ? [l.actorId] : [])));
    const { notCounted } = treasureToCount({
      lines: carried,
      carriers,
      counted: countedTreasure(read.xp),
      rulesSets: setting.rulesSets,
      encumbrance: setting.encumbrance,
      treasureXp,
      choices: setting.choices ?? {},
    });
    const words = partyXpWords(setting.rulesSets);
    const pack = xpPackName(setting);
    const source = words.page ? packAndPage(pack, words.page) : null;
    return { view: partyXpOf(read.xp, xpSourcesOf(setting.rulesSets), notCounted), rule: words.rule, source };
  }, [read, treasureXp, setting, lines, offStore]);
}
