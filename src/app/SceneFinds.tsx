// The find card on the Scene (K18d of docs/plans/dec-6-the-whole-pack-tab.md; page 45's FD1c C, approved 2026-11-26;
// p45-3 and p45-23): what another person put in the player's character's pack or purse, in the prompt slot and nowhere
// else on that tab, at every width. It takes the calls' one place (CallsInPromptSlot's `find`), so it comes after the
// rest and light prompts and before a call card, one of the two at a time. It is K18b's `FindCard`, given K20a's
// entries (`usePlayerFinds`, as the Player screen's other tabs read them), drawn with `live={false}` inside the slot's
// one live region.
import { useMemo, type ReactNode } from 'react';
import { isGm, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { FindCard } from './FindCard.tsx';
import { useFindsGotIt } from './FindCardHost.tsx';
import { usePlayerFinds } from './packFinds.ts';
import { usePlayersScene } from './useCampaignStore.ts';

/**
 * The Scene's find card for `characterId` (the player's active character; null draws none), or null when nothing is new.
 * "Got it" writes the mark once, with no toast; the Pack's tags and the count follow through the log's reload
 * (`useFindsGotIt`). Offline it writes nothing and shows FD9's box; a refusal keeps the card, and says why from Got it.
 * A player's own Scene (perf P3c, #733) takes the store half of what is new from the campaign store, as the Player
 * screen's count does (P3b), and reads its log half again with each answer of the store, not each log version nor a
 * tap's prediction (#809).
 */
export function useSceneFinds({ db, user, campaignId, characterId, onOpenPack }: { db: Db; user: CurrentUser; campaignId: string; characterId: string | null; /** "and N more": the Pack at the new rows, when the host can open it. */ onOpenPack?: () => void }): ReactNode {
  const onStore = !isGm(user, campaignId);
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaignId);
  const shared = fromStore.value?.shared ?? null;
  const storeTime = fromStore.value?.time ?? null;
  // Undefined: off the store; null: its first answer is still out, so nothing is read yet.
  const stored = useMemo(() => (!onStore ? undefined : shared && storeTime ? { shared, now: storeTime.scene.clock?.seconds ?? 0 } : null), [onStore, shared, storeTime]);
  const [loaded, emptyLoaded] = usePlayerFinds(db, user, campaignId, characterId, stored);
  const { gotIt, offlineBox, tip } = useFindsGotIt(db, user, emptyLoaded);
  if (!loaded || loaded.entries.length === 0) return tip;
  return (
    <>
    {tip}
    <FindCard
      entries={loaded.entries}
      words={{ names: loaded.names, coinWords: loaded.coinWords, when: loaded.when, now: loaded.readAt }}
      onGotIt={() => gotIt(loaded)}
      onMore={() => onOpenPack?.()}
      offlineBox={offlineBox}
      live={false}
    />
    </>
  );
}
