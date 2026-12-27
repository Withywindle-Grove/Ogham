// Memorise (specs/magic-tab.md, MGT8; page 104, 104-C1, C3 to C5 and Q6, approved 2026-12-23, the phone 2026-12-24): an arcane
// caster's spells for the next rest, from the books at hand. The choice and its saves are `useRestChoice`'s, the drawing
// `SpellLevelsSheet`'s; Pray shares both.
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { characterFigures } from './fromSetting.ts';
import { useRestChoice } from './restChoice.tsx';
import { SpellLevelsSheet } from './SpellLevelsSheet.tsx';

export function MemoriseScreen({
  onClose,
  onRules,
  ...rest
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: ReturnType<typeof characterFigures>;
  play: CharacterPlay;
  onClose: () => void;
  onChanged: () => void;
  /** Magic rules at the memorising section; null with no magic chapter (no icon). */
  onRules: ((topic: 'memorising') => void) | null;
}) {
  const { sheet } = useRestChoice(rest);
  return <SpellLevelsSheet label="Memorise" kind="arcane" rules={onRules && { label: 'Memorising rules', onOpen: () => onRules('memorising') }} onClose={onClose} {...sheet} />;
}
