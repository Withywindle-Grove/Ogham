// Characters module: plugs its commands into the registry (core never imports this module).
import type { CommandRegistry } from '../../core/commands.ts';
import {
  archiveCharacter,
  assignCompany,
  createCharacter,
  deleteCharacter,
  editCharacter,
  reassignCharacter,
  restoreCharacter,
  resubmitCharacter,
  reviewCharacter,
  sendCharacter,
} from './commands.ts';
import { characterDies } from './dies.ts';
import { createField, deleteField, reorderFields, updateField, applySheetLayout } from './fields.ts';
import { grantBonusHp, setHp } from './hp.ts';
import { movePoints } from './movePoints.ts';
import { arrangeScreen } from './screenLayout.ts';
import { movePin, pinToAtHand } from './pins.ts';
import { prepareSpells, setAc, setForm, useAbility } from './playState.ts';
import { MAGIC_STATE_COMMANDS } from './magicState.ts';
import { clearPortrait, setPortrait } from './portraits.ts';
import { SPELL_BOOK_COMMANDS } from './spellBook.ts';
import { redoCreation } from './redo.ts';
import { pickPatron, undoPickPatron } from './patronPick.ts';
import { pickOwed } from './pickOwed.ts';
import { setSpellList } from './spellListSet.ts';
import { SHEET_CHANGE_COMMANDS } from './sheetChanges.ts';
import { CHARACTER_SWITCH_COMMANDS } from './characterSwitch.ts';
import { FINDS_SEEN_COMMANDS } from './findsSeen.ts';
import { PARTY_XP_COMMANDS } from './partyXp.ts';
import { rollEarlier } from './earlierRoll.ts';
import { LEVEL_UP_DATA_COMMANDS } from './levelUpData.ts';
import { PATRON_STANDING_COMMANDS } from './patronStanding.ts';

export function registerCharacters(registry: CommandRegistry): void {
  for (const command of [
    createCharacter,
    editCharacter,
    reviewCharacter,
    resubmitCharacter,
    sendCharacter,
    assignCompany,
    deleteCharacter,
    archiveCharacter,
    restoreCharacter,
    reassignCharacter,
    characterDies,
    movePoints,
    createField,
    applySheetLayout,
    updateField,
    reorderFields,
    deleteField,
    setPortrait,
    clearPortrait,
    setHp,
    grantBonusHp,
    ...SPELL_BOOK_COMMANDS,
    redoCreation,
    setSpellList,
    pickPatron,
    undoPickPatron,
    pickOwed,
    arrangeScreen,
    prepareSpells,
    setAc,
    setForm,
    useAbility,
    ...MAGIC_STATE_COMMANDS,
    pinToAtHand,
    movePin,
    ...SHEET_CHANGE_COMMANDS,
    ...CHARACTER_SWITCH_COMMANDS,
    ...FINDS_SEEN_COMMANDS,
    ...PARTY_XP_COMMANDS,
    ...LEVEL_UP_DATA_COMMANDS,
    rollEarlier,
    ...PATRON_STANDING_COMMANDS,
  ]) {
    registry.register(command);
  }
}
