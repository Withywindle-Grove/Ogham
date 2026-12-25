// Party XP for the Player tab's level block (the level-up loop, LU3, #826; lu-1, lu-6; frames 75-A1, A2): the
// campaign's lines of party XP, read on their own (the campaign store holds no party XP), read again only when a log
// line about them comes (an xp.* command, a treasure counted, an Undo of one: `usePartyXpVersion`), when the treasure
// carried changes (a split or a merge moves its counted units, LU7b) or on Try again, so a tap on the Player tab that
// moves the log adds no read (the read-count gate, scripts/perf-count.mjs); the buckets in the pack's order; the
// treasure carried and not counted yet; the pack's own words and page.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { countedTreasure, loadPartyXpLines, loadTreasureXp, type PartyXpLine } from '../modules/characters/partyXp.ts';
import { partyXpOf, partyXpWords, treasureToCount, type PartyXpPart } from '../modules/characters/partyXpRead.ts';
import { isTreasure } from '../modules/inventory/encumbrance.ts';
import { loadInventory, type InventoryLine } from '../modules/inventory/inventory.ts';
import { xpSourcesOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';

/** The name of the pack whose rules set gives the place gate, else the top one that says anything about XP; one an option switches off is left out (#936). */
export function xpPackName(setting: CampaignSetting): string {
  const sets = (setting.rulesSetsByPack ?? []).filter((s) => !s.optionOff);
  const says = (rules: Record<string, unknown>) => rules.xp !== undefined || rules.levelUp !== undefined;
  const top = [...sets].reverse().find((s) => says(s.rules));
  return top ? (setting.packs.find((p) => p.packId === top.packId)?.shortName ?? '') : '';
}

/**
 * The Party XP part, or null until read (or when the read failed: no row, never an error on the Player tab). `campaignId`
 * null: not read (the Player tab is not showing), so the other tabs send no request for it. `lines`: the campaign's
 * inventory from the store on a player's own screen; undefined off the store, where it is read here. The campaign's
 * Treasure gives XP setting is read once per campaign, not again when the log moves (the Scene's one read of the
 * campaign's row per tap, PR 908 fix D). `xpVersion`: goes up after a log line about party XP; `logVersion`: after any
 * (off the store only, for the inventory); `readAgain`: the screen's Try again.
 */
export function usePartyXp(
  db: Db,
  campaignId: string | null,
  setting: CampaignSetting | null,
  lines: readonly InventoryLine[] | null | undefined,
  { xpVersion, logVersion, readAgain }: { xpVersion: number; logVersion: number; readAgain: number },
): PartyXpPart | null {
  const [xp, setXp] = useState<PartyXpLine[] | null>(null);
  // Off the store: the inventory read here; undefined until its first answer, so the row waits for both reads, as before.
  const [own, setOwn] = useState<InventoryLine[] | null | undefined>(undefined);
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
    void loadPartyXpLines(db, campaignId).then(
      (read) => current && setXp(read),
      () => current && setXp(null),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, xpVersion, readAgain]);
  // Off the store the inventory is read here, again whenever the log moves (any line can move a treasure).
  useEffect(() => {
    if (!campaignId || !offStore) return;
    let current = true;
    void loadInventory(db, campaignId).then(
      (inventory) => current && setOwn(inventory?.lines ?? null),
      () => current && setOwn(null),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, offStore, logVersion, readAgain]);
  // The treasure carried, each line with how many: once it changes, where the counted units are is read again.
  const carriedLines = offStore ? own : lines;
  const treasure = campaignId && setting && carriedLines ? `${campaignId} ${carriedLines.filter((l) => isTreasure(l, setting.encumbrance)).map((l) => `${l.id}:${l.qty}`).sort().join(' ')}` : null;
  const treasureSeen = useRef<string | null>(null);
  useEffect(() => {
    if (!campaignId || treasure === null) return;
    const before = treasureSeen.current;
    treasureSeen.current = treasure;
    if (before === null || before === treasure || !before.startsWith(`${campaignId} `)) return;
    let current = true;
    void loadPartyXpLines(db, campaignId).then(
      (read) => current && setXp(read),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, treasure]);
  return useMemo(() => {
    if (!xp || !setting || (offStore && own === undefined)) return null;
    const carried = (offStore ? own : lines) ?? [];
    const carriers = new Set(carried.flatMap((l) => (l.actorId ? [l.actorId] : [])));
    const { notCounted } = treasureToCount({
      lines: carried,
      carriers,
      counted: countedTreasure(xp),
      rulesSets: setting.rulesSets,
      encumbrance: setting.encumbrance,
      treasureXp,
      choices: setting.choices ?? {},
    });
    const words = partyXpWords(setting.rulesSets);
    const pack = xpPackName(setting);
    const source = words.page ? packAndPage(pack, words.page) : null;
    return { view: partyXpOf(xp, xpSourcesOf(setting.rulesSets), notCounted), rule: words.rule, source };
  }, [xp, own, treasureXp, setting, lines, offStore]);
}
