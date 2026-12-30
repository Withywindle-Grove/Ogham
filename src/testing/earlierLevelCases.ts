// Which levels still owe the class's roll, by the character's level and its classes' own (#2569): one table for the app's
// reader (src/modules/characters/earlierLevels.test.ts) and the real database (supabase/tests/earlier-rolls-2569.test.ts).
const warden = (level?: unknown) => ({ classRef: 'lantern-warden', xp: 0, ...(level === undefined ? {} : { level }) });
const walker = { classRef: 'reed-walker', xp: 0, level: 2 };

export const EARLIER_LEVEL_CASES: { what: string; level: number; classes: object[]; owed: number[] }[] = [
  { what: 'one class, both levels alike', level: 3, classes: [warden(3)], owed: [2, 3] },
  { what: 'one class, the GM lowered the character', level: 2, classes: [warden(5)], owed: [2] },
  { what: 'one class, the GM raised the character', level: 5, classes: [warden(3)], owed: [2, 3, 4, 5] },
  { what: 'one class with no level of its own', level: 3, classes: [warden()], owed: [2, 3] },
  { what: 'two classes, the first at its own level', level: 5, classes: [warden(3), walker], owed: [2, 3] },
  { what: 'two classes, the first with no level', level: 4, classes: [warden(), walker], owed: [2, 3, 4] },
  { what: 'the first level', level: 1, classes: [warden(1)], owed: [] },
];
