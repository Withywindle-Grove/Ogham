// Expedition module: plugs its commands into the registry (core never imports this module). The engine beside it
// (clock, modes, procedure…) is pure and writes nothing; play.ts and reminderPlay.ts hold what the campaign keeps.
import type { CommandRegistry } from '../../core/commands.ts';
import { GROUP_COMMANDS } from './groupPlay.ts';
import { LIGHT_COMMANDS } from './lightPlay.ts';
import { MARCHING_COMMANDS } from './marchingPlay.ts';
import { PLACE_COMMANDS } from './placePlay.ts';
import { ENCOUNTER_COMMANDS } from './encounterPlay.ts';
import { EXPEDITION_COMMANDS } from './play.ts';
import { setDawnAndDusk } from './dawnAndDusk.ts';
import { REMINDER_COMMANDS } from './reminderPlay.ts';
import { STATUS_COMMANDS } from './statusPlay.ts';
import { REST_COMMANDS } from './restFlow.ts';
import { TABLE_COMMANDS } from './tablePins.ts';
import { TRAVEL_COMMANDS } from './travelPlay.ts';
import { ACTIVITY_COMMANDS } from './activityPlay.ts';
import { CAMP_COMMANDS } from './campPlay.ts';
import { WEATHER_COMMANDS } from './weatherPlay.ts';
import { TOWN_COMMANDS } from './townPlay.ts';
import { PLACE_SAFETY_COMMANDS } from './placeSafety.ts';
import { showTownKey } from './townNames.ts';
import { moveInTown } from './townWhere.ts';
import { ARRIVAL_COMMANDS } from './townArrival.ts';
import { TOWN_PLACE_COMMANDS } from './townPlaces.ts';
import { PACK_PLACE_COMMANDS } from './placeFromPack.ts';
import { PLACE_RULE_COMMANDS } from './placeRules.ts';
import { PLACE_KNOWLEDGE_COMMANDS } from './placeKnowledge.ts';
import { PLACE_MOVE_COMMANDS } from './placeMove.ts';
import { PLACE_MAP_COMMANDS } from './placeMap.ts';
import { FIND_COMMANDS } from './findSend.ts';
import { ITEM_TRUTH_COMMANDS } from './itemTruth.ts';
import { TOWN_PART_COMMANDS } from './townParts.ts';
import { BOOK_ROW_COMMANDS } from './bookRowShows.ts';
import { ROW_AHEAD_COMMANDS } from './rowsAhead.ts';
import { MAGIC_ROW_COMMANDS } from './magicItemRows.ts';
import { PICTURE_COMMANDS } from './pictureShows.ts';
import { PLAYER_MARK_COMMANDS } from './playerMarks.ts';
import { PLAYER_NOTE_COMMANDS } from './playerNotes.ts';
import { SCENE_VOTE_COMMANDS } from './sceneVotes.ts';
import { TIMER_COMMANDS } from './timers.ts';
import { SCENE_SUGGESTION_COMMANDS } from './sceneSuggestions.ts';
import { EXPLORATION_COMMANDS } from './exploration.ts';
import { drawLevelGrid, sendLevelDrawing } from './drawnGrid.ts';
import { DUNGEON_MAP_COMMANDS } from './dungeonMaps.ts';
import { GROUP_PLAN_COMMANDS } from './groupPlans.ts';
import { GROUP_NIGHT_COMMANDS, morningSentence } from './groupNights.ts';
import { RULE_HIT_COMMANDS } from './ruleHits.ts';
import { TRAP_COMMANDS } from './trapState.ts';
import { HARMED, harmedSentence } from './harmLog.ts';
import { sendDoors, sendDoorsOfLevels } from './levelDoors.ts';
import { setGridFeet } from './setGridFeet.ts';
import { DUNGEON_TURN_COMMANDS } from './dungeonTurn.ts';
import { burnOutSentence, restAppliedSentence, restTakenSentence, timerEndSentence } from './clockLog.ts';
import { groupKnowledgeSentence, hidePlaceSentence, showPlaceSentence } from './placeLog.ts';

export function registerExpedition(registry: CommandRegistry): void {
  for (const command of [...EXPEDITION_COMMANDS, setDawnAndDusk, ...REMINDER_COMMANDS, ...LIGHT_COMMANDS, ...MARCHING_COMMANDS, ...GROUP_COMMANDS, ...PLACE_COMMANDS, ...WEATHER_COMMANDS, ...STATUS_COMMANDS, ...REST_COMMANDS, ...TABLE_COMMANDS, ...ENCOUNTER_COMMANDS, ...TRAVEL_COMMANDS, ...ACTIVITY_COMMANDS, ...CAMP_COMMANDS, ...TOWN_COMMANDS, ...PLACE_SAFETY_COMMANDS, ...TOWN_PLACE_COMMANDS, showTownKey, moveInTown, ...ARRIVAL_COMMANDS, ...PACK_PLACE_COMMANDS, ...PLACE_RULE_COMMANDS, ...PLACE_KNOWLEDGE_COMMANDS, ...PLACE_MOVE_COMMANDS, ...PLACE_MAP_COMMANDS, ...FIND_COMMANDS, ...TOWN_PART_COMMANDS, ...BOOK_ROW_COMMANDS, ...ROW_AHEAD_COMMANDS, ...PLAYER_MARK_COMMANDS, ...PLAYER_NOTE_COMMANDS, ...SCENE_VOTE_COMMANDS, ...TIMER_COMMANDS, ...SCENE_SUGGESTION_COMMANDS, ...EXPLORATION_COMMANDS, ...ITEM_TRUTH_COMMANDS, ...MAGIC_ROW_COMMANDS, ...PICTURE_COMMANDS, ...DUNGEON_TURN_COMMANDS, ...DUNGEON_MAP_COMMANDS, drawLevelGrid, sendLevelDrawing, ...GROUP_PLAN_COMMANDS, ...GROUP_NIGHT_COMMANDS, ...RULE_HIT_COMMANDS, ...TRAP_COMMANDS, sendDoors, sendDoorsOfLevels, setGridFeet]) registry.register(command);
  // The kinds a clock move writes under no command's name (LW6): a light burnt out, a status's timer ended, a rest
  // applied or taken. A burnout is a deletion Undo puts back with the move (M5 step 7, ruled M5-9); the database lists it
  // in public.undoable_deletions.
  registry.registerKind('light.burnOut', { describe: burnOutSentence, undo: ['deletion'] });
  registry.registerKind('status.timerEnd', { describe: timerEndSentence });
  registry.registerKind('rest.applied', { describe: restAppliedSentence });
  registry.registerKind('rest.taken', { describe: restTakenSentence });
  // Inside a night's end (M13 of the Scene build): everyone's rest, and what one character got.
  registry.registerKind('night.rested', { describe: morningSentence });
  registry.registerKind('night.slept', { describe: morningSentence });
  // Inside a rule's hit (M14, #1911), and a sprung trap (#1796): what happened to people. Undo takes back the whole request.
  registry.registerKind(HARMED, { describe: harmedSentence, undo: ['making'] });
  // Retired in M5b g2b (gp-6; LW7): no command writes these any more; their earlier lines still read as before.
  registry.registerKind('place.show', { describe: showPlaceSentence });
  registry.registerKind('place.hide', { describe: hidePlaceSentence });
  // Retired by #1924 for placeKnowledge.share, which reaches every player: a line of before says the group it was for, and
  // still offers its Undo.
  registry.registerKind('placeKnowledge.eye', { describe: groupKnowledgeSentence, undo: ['making'] });
}
