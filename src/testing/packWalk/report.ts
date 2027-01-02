// The words of a pack walk's report (`npm run pack:walk`, #2867): numbers and words of this file, nothing else. A fault
// holds no text of a pack by its type: a kind from the list below, and the place of an entry in its file. Pure, and with
// no import from the app, for the script reads it too.

/** An entry by its place: the first class of the second file given is `{ pack: 2, at: 1 }`. */
export interface Place {
  pack: number;
  at: number;
}

const SAID = {
  'not made': 'could not be made on the screens: it stopped at',
  'not taken': 'could not take the level on the page: it stopped at',
  'not asked': 'was not asked for',
  'put off': 'could not be answered, only put off:',
  'not on the character': 'picked, but not on the character:',
  'starting coin': 'the starting coin left after the gear is not in the purse',
  attack: 'the attack is not the one in the class’s table',
  'hit dice': 'the Hit Dice are not those in the class’s table',
  save: 'a save is not the one in the class’s table',
  'spells a day': 'the spells a day are not those in the class’s table',
  'to finish': 'is left under To finish:',
  'never asked': 'is asked of no character walked:',
} as const;
export type FaultKind = keyof typeof SAID;

export interface Fault {
  kind: FaultKind;
  /** What it is about: one of the walk's own words ("language"), never a pack's. */
  about?: About;
  /** The trait list it is about. */
  list?: Place;
  klass?: Place;
  kindred?: Place;
  level?: number;
}

export const ABOUT = [
  'creation', 'scores', 'class', 'a later step','send', 'approval', 'pop-up', 'sheet', 'level', 'level choice', 'import', 'attach', 'options', 'setting',
  'spell', 'minor spell', 'roll', 'skill points', 'language', 'growth', 'weapon skill', 'patron', 'details', 'gear', 'power', 'spell list', 'a pick of a list', 'another choice',
] as const;
export type About = (typeof ABOUT)[number];

export interface Report {
  faults: Fault[];
  counts: { characters: number; classes: number; kindreds: number; levels: number; picks: number; unread: number };
  /** Classes and kindreds that no character was made of. */
  notWalked: { kind: 'class' | 'kindred'; at: Place }[];
}

const place = (kind: string, at: Place | undefined) => (at ? `${kind} ${at.pack}.${at.at}` : '');
const levels = (list: number[]) => {
  const sorted = [...new Set(list)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const level of sorted) {
    const last = runs.at(-1);
    if (last && last[1] === level - 1) last[1] = level;
    else runs.push([level, level]);
  }
  return `${sorted.length === 1 ? 'level' : 'levels'} ${runs.map(([a, b]) => (a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a} to ${b}`)).join(', ')}`;
};

/** One line for each fault of a character, its levels together. */
export function faultLines(faults: readonly Fault[]): string[] {
  const groups = new Map<string, { fault: Fault; levels: number[] }>();
  for (const fault of faults) {
    const key = JSON.stringify([fault.klass, fault.kindred, fault.kind, fault.about, fault.list]);
    const group = groups.get(key) ?? { fault, levels: [] };
    if (fault.level) group.levels.push(fault.level);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ fault, levels: at }) => {
    const who = [place('class', fault.klass), place('kindred', fault.kindred)].filter(Boolean).join(', ');
    const what = [fault.about, place('trait list', fault.list)].filter(Boolean).join(', ');
    const where = [who, at.length > 0 ? levels(at) : ''].filter(Boolean).join(', ');
    const said = fault.kind === 'not asked' || fault.kind === 'to finish' ? `${what} ${SAID[fault.kind].replace(/:$/, '')}` : [SAID[fault.kind], what].filter(Boolean).join(' ');
    return `${where ? `${where}: ` : ''}${said}`;
  });
}

export function reportLines(report: Report): string[] {
  const { characters, classes, kindreds, levels: taken, picks, unread } = report.counts;
  const lines = faultLines(report.faults);
  return [
    `Walked ${characters} characters: ${classes} classes, ${kindreds} kindreds, ${taken} levels taken, ${picks} picks looked for on the character.`,
    ...(unread > 0 ? [`${unread} picks have no entry of their own (a name, a look, a row of a table): not looked for.`] : []),
    ...report.notWalked.map(({ kind, at }) => `Not walked: ${place(kind, at)} (no way to a character of it with these options).`),
    ...(lines.length > 0 ? [`Faults: ${lines.length}`, ...lines.map((line) => `  ${line}`)] : ['No faults found.']),
  ];
}
