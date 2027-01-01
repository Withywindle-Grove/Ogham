// The attacks of the character's body on the Player tab (#2601; frame situation-page, the row "Stone fists", approved
// 2026-12-30): a row each after the pinned weapons, with its rolls and no button, for it is always there. A tap opens a
// weapon's own pop-up: the rolls with their parts, the situations, the range, and the ability's words.
import { useState } from 'react';
import { asWeapon, bodyAttacksOf, type BodyAttack } from '../../modules/characters/bodyAttacks.ts';
import { blocksOfRead, tablesOf } from '../../modules/expedition/placeRules.ts';
import { attackRange } from '../../modules/inventory/weaponModes.ts';
import { readTraitNote } from '../../modules/library/ruleText.ts';
import { HandRow } from '../../ui/HandRow.tsx';
import { RuleText } from '../../ui/RuleText.tsx';
import type { WeaponRolls } from '../CarrierItems.tsx';
import { ItemPopUp } from '../ItemPopUp.tsx';
import type { PinnedSpellsInput } from '../player/PinnedSpells.tsx';
import { QuietLine, rollFace } from '../WeaponInHand.tsx';
import type { AbilitiesInput } from './LeftPins.tsx';

const ICON = 'fist';

export function BodyAttackRows({ of: { setting, figures, character }, abilities, weaponRolls }: { of: Pick<PinnedSpellsInput, 'setting' | 'figures' | 'character'>; abilities: AbilitiesInput; weaponRolls: WeaponRolls }) {
  const [open, setOpen] = useState<string | null>(null);
  const attacks = bodyAttacksOf({ race: figures.race, klass: figures.klass, level: character.level, picked: figures.pickedTraits });
  const rollsOf = (attack: BodyAttack) => weaponRolls(asWeapon(attack), 0) ?? [];
  const shown = attacks.find((a) => a.id === open);
  const giver = shown?.from === 'kindred' ? 'race' : shown?.from === 'class' ? 'class' : null;
  const note = readTraitNote(shown?.ability?.note || shown?.ability?.notes || shown?.ability?.blurb);
  const words = blocksOfRead(note.blocks ?? (note.words || null), tablesOf(setting.all, giver && abilities.packOf(giver)));
  return (
    <>
      {attacks.map((attack) => (
        <HandRow key={attack.id} icon={ICON} name={attack.name} line={<QuietLine faces={rollsOf(attack).map(rollFace)} />} onOpen={() => setOpen(attack.id)} />
      ))}
      {shown && (
        <ItemPopUp
          name={shown.name}
          part={{
            icon: ICON,
            inHand: false,
            left: null,
            act: null,
            weapon: { choice: null, rolls: rollsOf(shown), figure: null, range: attackRange(asWeapon(shown), null), qualities: [], inflicts: [] },
            rows: null,
          }}
          problem={null}
          words={words.length > 0 && <RuleText blocks={words} />}
          fields={{ lines: [], qualities: [] }}
          changed={[]}
          source={giver && abilities.source(giver, typeof shown.ability?.source === 'string' ? shown.ability.source : '')}
          onPutAway={null}
          onGive={null}
          onDrop={null}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
