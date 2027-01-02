// No light (M5 step 10; docs/05 "Expeditions, time and light"; ruled 2026-10-30, DG7, S2-7; the screen dim was
// removed at the M5 gate, R3 audit item 8, 2026-11-01). On the Player screen (on its Player tab inside the notices box,
// row C1, tfn-2; on Pack and Magic above the tab; on Scene in the prompt slot): when the player's group
// has no light in a Dungeon (SB1), the reminder "No light" with its one-tap "Light a torch (N left)" while the dark
// lasts. The screen itself never darkens.
import { useEffect, useState } from 'react';
import { groupOf, type GroupOf } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import { groupInDark, lightButtonWords, lightQuickWords } from '../modules/expedition/darkness.ts';
import { loadGroupMembers } from '../modules/expedition/groupPlay.ts';
import { lightable, loadLights, secondsLeft, type CharacterLight, type LightOption } from '../modules/expedition/lightPlay.ts';
import { FALLBACK_MODES, modeById, readExploration } from '../modules/expedition/modes.ts';
import { loadScene, type SceneState } from '../modules/expedition/play.ts';
import { loadGroupSkies, loadGroupWays, type GroupWays } from '../modules/expedition/exploration.ts';
import { wayInTheOpen, wayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { CharacterLightView } from './LightSection.tsx';
import './Darkness.css';

/**
 * The dark's reads as the campaign store holds them (a player's own screen, perf P3b, #727): the scene, the campaign's
 * lights and the group members.
 */
export interface StoredDark {
  scene: SceneState;
  lights: readonly CharacterLight[];
  members: GroupOf;
  /** Each of the player's groups' way of exploring, and the way as the weather goes by it, as the database worked them out. */
  exploring?: GroupWays;
  skies?: GroupWays;
}

/**
 * Whether the character's group is in the dark now (null until known), read again whenever `refresh` changes, or
 * (`stored`, from the campaign store; null until its first read) with each of its answers.
 */
function useInDarkness(db: Db, campaignId: string, characterId: string, setting: CampaignSetting | null, refresh: number, stored?: StoredDark | null): boolean | null {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    // The modes come from the setting rules: until they're read, nothing is decided (no reminder on a guess).
    if (!setting || stored === null) return;
    let current = true;
    void Promise.all([
      stored ? stored.scene : loadScene(db, campaignId),
      stored ? stored.lights : loadLights(db, campaignId),
      stored ? stored.members : loadGroupMembers(db, campaignId),
      stored ? stored.exploring : loadGroupWays(db, campaignId),
      stored ? stored.skies : loadGroupSkies(db, campaignId),
    ]).then(
      ([scene, lights, members, ways, skies]) => {
        if (!current) return;
        // Anything unreadable: no darkness (never remind on a guess).
        if (!scene || !lights || !members) return setDark(false);
        const expedition = scene.expedition;
        const exploration = readExploration(setting.rulesSets);
        const mode = expedition ? (modeById(exploration.modes, expedition.mode) ?? modeById(FALLBACK_MODES, expedition.mode) ?? FALLBACK_MODES[0]!) : null;
        const now = scene.clock?.seconds ?? 0;
        const mine = groupOf(members, characterId);
        const group = [characterId, ...[...members.entries()].filter(([id, n]) => n === mine && id !== characterId).map(([id]) => id)];
        const litBy = lights.filter((l) => l.litAt !== null && (secondsLeft(l, now) ?? 1) > 0).map((l) => l.actorId);
        const next = groupInDark({
          underWay: expedition !== null,
          // A player's device can't read its place's mark or Area (they are the GM's): the database gives the way.
          way: mode && wayOfExploring({ chain: [], known: wayInTheOpen(ways?.get(mine) ?? null, skies?.get(mine) ?? null), method: mode }),
          group,
          litBy,
        });
        setDark(next);
      },
      () => current && setDark(false),
    );
    return () => {
      current = false;
    };
  }, [db, campaignId, characterId, setting, refresh, stored]);
  return dark;
}

type DarknessProps = {
  db: Db;
  campaignId: string;
  characterId: string;
  /** Null: nothing is read (the rules not in yet, or a tab that shows its own reminder). */
  setting: CampaignSetting | null;
  light: CharacterLightView;
  /** From the campaign store (perf P3b): the scene, lights and members are not read here; null until its first read. */
  stored?: StoredDark | null;
  /** Changes when something may have changed (the log's live updates: the GM's Next turn, a light lit). */
  refresh: number;
};

/** "No light" now: the first light this character's pack can light (null for none), and the act that lights it. */
export type NoLightView = {
  option: LightOption | null;
  words: string | null;
  /** The notices box's words for the light (fx2-9): "Light a torch", heard "Light a torch, 3 left". */
  quick?: { words: string; heard: string } | null;
  lightIt: () => void;
};

/**
 * Whether "No light" stands for this character, and its one-tap light: null while the group has light or it isn't
 * known. The Player tab puts it in the notices box (row C1, tfn-2); the Scene draws it as `NoLight` in its prompt slot
 * (through `Darkness`). The Pack and Magic tabs show nothing (d5-20, ruled 2026-11-20).
 */
export function useNoLight({ db, campaignId, characterId, setting, light, refresh, stored }: DarknessProps): NoLightView | null {
  const dark = useInDarkness(db, campaignId, characterId, setting, refresh, stored);
  if (dark !== true) return null;
  const option = lightable(light.options)[0] ?? null;
  return { option, words: lightButtonWords(option), quick: lightQuickWords(option), lightIt: () => void (option && light.lightIt(option)) };
}

export function Darkness(props: DarknessProps) {
  const view = useNoLight(props);
  return view && <NoLight view={view} />;
}

/** "No light", with the one-tap light from this character's pack when there is one. */
export function NoLight({ view }: { view: NoLightView }) {
  const { option, words } = view;
  return (
    <section className="no-light" role="status" aria-label="No light">
      <p className="no-light__words">
        <span className="no-light__mark" aria-hidden="true">
          ●
        </span>
        {option ? 'No light' : 'No light, Nothing to light in your pack'}
      </p>
      {option && words && (
        <button type="button" className="button-secondary" onClick={view.lightIt}>
          {words}
        </button>
      )}
    </section>
  );
}
