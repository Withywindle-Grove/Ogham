// Prepare spells after a night in a town (#2274; docs/specs/town.md, TWN11; twn-51; mockup M146): Memorise or Pray of the
// Magic tab, as it is there. Each tap in it saves the choice for the next rest. Its ✕ ends the choosing: `onClose` hands
// back what makes the choice ready, and the waking tile sends it. Closed before it was read, it hands back null.
import { useState } from 'react';
import { loadCharacter } from '../core/myCharacters.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { castingKindOf } from '../modules/characters/magicTabView.ts';
import { magicChapter } from '../modules/characters/magicChapter.ts';
import { nextReady } from '../modules/characters/magicState.ts';
import { loadCharacterPlay } from '../modules/characters/playState.ts';
import type { TownSpells } from '../modules/requests/townHeal.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { playNow } from './choiceSaves.ts';
import { characterFigures } from './fromSetting.ts';
import { NextRestSheet } from './NextRestSheet.tsx';
import { loadRestCharacters } from './NightRest.tsx';
import { NotRead } from './NotRead.tsx';
import { glimmersOf } from './restChoice.tsx';
import { SpellcastingBook } from './SpellcastingBook.tsx';
import { useOpenRead } from './useOpenRead.tsx';

export function TownPrepareSpells({ db, user, campaignId, characterId, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  characterId: string;
  onClose: (spells: Omit<TownSpells, 'guest'> | null) => void;
}) {
  const { value: read, failed, again } = useOpenRead(`${campaignId}|${characterId}`, async () => {
    const [character, play, setting] = await Promise.all([loadCharacter(db, characterId), loadCharacterPlay(db, characterId), loadCampaignSetting(db, user.id, campaignId)]);
    if (!character || !play || !setting) return null;
    const [rester] = (await loadRestCharacters(db, setting, [characterId])) ?? [];
    return rester ? { character, play, setting, figures: characterFigures(setting, character, []), rest: rester.rest } : null;
  });
  /** The Magic rules, opened at a section. */
  const [rules, setRules] = useState<{ at: string | null } | null>(null);
  if (!read)
    return (
      <Dialog label="Prepare spells" onClose={() => onClose(null)}>
        {failed ? <NotRead what="the spells" onRetry={again} /> : <SkeletonRows rows={4} label="Reading the spells" />}
      </Dialog>
    );
  const { character, play, setting, figures, rest } = read;
  const chapter = magicChapter(setting.packs, setting.all);
  const sheet = { db, user, character, setting, figures, play, onChanged: again };
  const close = () => {
    const owner = { db, userId: user.id, campaignId, characterId };
    // A save that is still on its way goes with it; else the choice is ready as the database has it.
    const [now, saved] = [nextReady(playNow(owner, play)), nextReady(playNow(owner, play, false))];
    onClose({ chosen: JSON.stringify(now) === JSON.stringify(saved) ? null : now, slots: [...rest.slots], glimmers: glimmersOf(setting, figures, character), ...(rest.limits ? { limits: rest.limits } : {}) });
  };
  return (
    <>
      <NextRestSheet kind={castingKindOf(figures.klass)} chapter={chapter} onRulesAt={(at) => setRules({ at })} onSpellbook={() => undefined} {...sheet} onClose={close} />
      {rules && <SpellcastingBook {...sheet} chapter={chapter} ready={play.prepared.map((p) => p.spell)} at={rules.at} onClose={() => setRules(null)} />}
    </>
  );
}
