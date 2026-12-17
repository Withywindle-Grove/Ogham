// One table of cases for a foe's state word (mdc-15; MT-2, #578), shared by the app's rule (foeStateWord,
// encounterFoes.test.ts) and the database's (private.foe_state_word through public.foes_for_players,
// supabase/tests/mt2-578-foes-storage.test.ts), so the two can never drift apart.
import type { FoeStateWord } from './encounterFoes.ts';

export interface FoeWordCase {
  /** What the case pins, in words. */
  says: string;
  hp: number | null;
  hpMax: number | null;
  word: FoeStateWord | null;
}

export const FOE_WORD_CASES: readonly FoeWordCase[] = [
  { says: 'all its hit points: Unhurt', hp: 8, hpMax: 8, word: 'Unhurt' },
  { says: 'past its maximum: Unhurt', hp: 12, hpMax: 8, word: 'Unhurt' },
  { says: 'one short of its maximum: Hurt', hp: 7, hpMax: 8, word: 'Hurt' },
  { says: 'just more than half: Hurt', hp: 5, hpMax: 8, word: 'Hurt' },
  { says: 'exactly half: Badly hurt', hp: 4, hpMax: 8, word: 'Badly hurt' },
  { says: 'half of an odd maximum, rounded up, is more than half: Hurt', hp: 5, hpMax: 9, word: 'Hurt' },
  { says: 'half of an odd maximum, rounded down, is less than half: Badly hurt', hp: 4, hpMax: 9, word: 'Badly hurt' },
  { says: 'one left: Badly hurt', hp: 1, hpMax: 8, word: 'Badly hurt' },
  { says: 'none left: Down', hp: 0, hpMax: 8, word: 'Down' },
  { says: 'a maximum of 0 and none left: Down', hp: 0, hpMax: 0, word: 'Down' },
  { says: 'one hit point of one: Unhurt', hp: 1, hpMax: 1, word: 'Unhurt' },
  { says: 'a big foe at 640 of 999: Hurt', hp: 640, hpMax: 999, word: 'Hurt' },
  { says: 'no maximum: no word', hp: 5, hpMax: null, word: null },
  { says: 'no maximum and no current hit points: no word', hp: null, hpMax: null, word: null },
];
