// The level notice's words (the level-up loop, LU9, #831; docs/specs/level-up-loop.md, "The screens", LU9; page 75,
// frames 75-C1, C2, C3 and G4, approved 2026-12-08; rulings lu-13 to lu-15, lu-29). Pure: from the gate reader's
// answer (`levelGateOf`), the notice's bold words and its one action, and its pop-up: the heading, the lead, a row a
// need (ticked or not, with an open book where the gate has words), the rule's own words and page, and which accent ends it.
// LU10 (#832; 75-D5, lu-18): while a training runs, "Training · Week 1 of 3", its pop-up the mentor and the week, the
// weeks as segments, and that no XP comes meanwhile where the pack says so, in the pack's words.
import type { LevelGateRead, LevelNeed } from '../modules/characters/levelGate.ts';
import type { RequirementGate } from '../modules/library/levelUpRules.ts';

const figure = (n: number) => n.toLocaleString('en');

/** One need's row in the gate's pop-up (75-C1). */
export interface NeedRow {
  key: string;
  words: string;
  sub: string;
  met: boolean;
  /** The gate's own words and page, behind the open book; null: no book. */
  rules: { title: string; note: string; source: string | null } | null;
}

export interface LevelNotice {
  /** The notice's bold words: "Ready for level 4", "Level 4 waits", "Level 4". */
  title: string;
  /** Its one action, on the box after the words: "Level up", "Training", "From the GM". */
  action: string;
  popTitle: string;
  /** The GM's reason, in italics (75-G4); null otherwise. */
  quote: string | null;
  lead: string;
  needs: NeedRow[];
  /** The rule's own words and page under the needs (75-C1); null with none. */
  rule: { note: string; source: string | null } | null;
  /** The pop-up's last button: Level up (the accent), Plan training (the accent), or none. */
  accent: 'level-up' | 'plan-training' | 'none';
  /** A training under way (75-D5): the week it is in, of how many; null otherwise. */
  progress?: { week: number; of: number } | null;
  /** The line under the weeks (75-D5): "No XP while training. Level 4 opens when the weeks end." */
  after?: string | null;
  /** The experience's own row while a training runs, when the pop-up lists no needs (#1842); null or absent otherwise. */
  experience?: NeedRow | null;
  /** The training still to plan, for Plan training's sheet (LU10); null when none is. */
  plan?: RequirementGate | null;
}

/** The training under way, as the pop-up names it: its mentor and where to find them; none: alone. */
export interface RunningTraining {
  mentorName: string | null;
  place: string;
}

/** A need's name: "Downtime"; a requirement's own ("Training"). */
const needName = (n: LevelNeed) => (n.kind === 'time' ? 'Downtime' : n.gate?.kind === 'requirement' ? n.gate.name || 'Training' : 'XP');

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const joined = (words: readonly string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

function needRow(n: LevelNeed, i: number, read: LevelGateRead, name: string): NeedRow {
  const rules = n.gate?.note ? { title: needName(n), note: n.gate.note, source: n.gate.source } : null;
  if (n.kind === 'xp') return { key: 'xp', words: `${figure(read.xpFor)} XP`, sub: `${name} has ${figure(read.xp)}`, met: n.met, rules: null };
  if (n.kind === 'time') return { key: `time-${i}`, words: 'Downtime', sub: n.met ? 'Now: downtime' : 'Now: an adventure. The GM starts downtime', met: n.met, rules };
  const gate = n.gate?.kind === 'requirement' ? n.gate : null;
  const words = `${needName(n)}${gate?.alone ? ', alone or with a mentor' : ''}`;
  const t = n.training;
  let sub = '';
  if (t?.state === 'done') sub = 'Done';
  else if (t?.state === 'asked') sub = 'Asked of the GM';
  else if (t?.state === 'allowed') sub = t.week !== null ? `Week ${Math.min(t.week, t.of)} of ${t.of}` : 'Under way';
  else if (gate?.weeks && 'set' in gate.weeks) sub = gate.weeks.set === 1 ? '1 week' : `${gate.weeks.set} weeks`;
  else if (gate?.weeks && 'roll' in gate.weeks) sub = `${gate.weeks.roll} weeks, rolled`;
  return { key: `requirement-${i}`, words, sub, met: n.met, rules };
}

/** The training under way among the needs: its need and the week it is in, never past its last; null when none runs. */
function runningOf(needs: readonly LevelNeed[]): { need: LevelNeed; week: number; of: number } | null {
  for (const need of needs) {
    const t = need.training;
    if (need.kind === 'requirement' && !need.met && t?.state === 'allowed' && t.week !== null) return { need, week: Math.min(t.week, t.of), of: t.of };
  }
  return null;
}

/** The Player tab's level tile while a level waits (#1842; ptb-26; 99-P25, 99-P26). */
export interface WaitingLevel {
  /** Blue while something is still needed, gold once the level can be taken. */
  look: 'waits' | 'ready';
  /** "Level 4 waits", "Level up". */
  figure: string;
  /** "Still needed: training", "Training, week 1 of 3"; null once ready: the tile says the experience. */
  line: string | null;
}

export function waitingLevelOf(read: LevelGateRead): WaitingLevel {
  if (read.ready) return { look: 'ready', figure: 'Level up', line: null };
  const running = runningOf(read.needs);
  return {
    look: 'waits',
    figure: `Level ${read.level} waits`,
    line: running ? `${needName(running.need)}, week ${running.week} of ${running.of}` : `Still needed: ${joined(read.needs.filter((n) => !n.met).map((n) => lowerFirst(needName(n))))}`,
  };
}

/** "With Dame Orrin, at the Fenwatch keep. " (75-D5); "Alone. " */
function withWhom(running: RunningTraining | null): string {
  if (!running?.mentorName) return 'Alone. ';
  const place = running.place.trim().replace(/^The\s/, 'the ');
  return `With ${running.mentorName}${place ? `, at ${place}` : ''}. `;
}

/** The notice and its pop-up for a character (`name`) whose next level the reader has answered for. */
export function levelNoticeOf(read: LevelGateRead, name: string, running: RunningTraining | null = null): LevelNotice {
  const level = read.level;
  if (read.given) {
    const reason = read.given.reason.trim();
    return {
      title: `Level ${level}`,
      action: 'From the GM',
      popTitle: `Level ${level}, from the GM`,
      quote: /[.!?…]$/.test(reason) ? reason : `${reason}.`,
      lead: `${read.xp === read.xpFor ? `Your XP rises to ${figure(read.xpFor)}, the start of level ${level}. ` : ''}No training needed for this one.`,
      needs: [],
      rule: null,
      accent: 'level-up',
    };
  }
  const gates = read.needs.filter((n) => n.kind !== 'xp');
  if (read.ready) {
    return {
      title: `Ready for level ${level}`,
      action: 'Level up',
      popTitle: `Ready for level ${level}`,
      quote: null,
      lead: `${name} has the XP for level ${level}: ${figure(read.xp)} of ${figure(read.xpFor)}. ${gates.length === 0 ? 'Nothing else is needed in this campaign.' : 'Everything else this campaign asks is done.'}`,
      needs: [],
      rule: null,
      accent: 'level-up',
    };
  }
  // A training under way (75-D5): the week, and what training costs in XP where the pack says so (lu-18).
  const underWay = runningOf(gates);
  const runs = underWay?.need;
  if (underWay && runs?.gate?.kind === 'requirement') {
    const { week, of } = underWay;
    const at = `Week ${week} of ${of}`;
    return {
      title: 'Training',
      action: at,
      popTitle: `Training for level ${level}`,
      quote: null,
      lead: `${withWhom(running)}${at}.`,
      needs: [],
      rule: runs.gate.note ? { note: runs.gate.note, source: runs.gate.source } : null,
      accent: 'none',
      progress: { week, of },
      after: `${runs.gate.xpWhile === 'lost' ? 'No XP while training. ' : ''}Level ${level} opens when the weeks end.`,
      plan: null,
      experience: read.needs.filter((n) => n.kind === 'xp').map((n) => needRow(n, 0, read, name))[0] ?? null,
    };
  }
  // The notice names what the level waits on: a requirement still unmet (training) first, else downtime.
  const waiting = gates.find((n) => !n.met && n.kind === 'requirement') ?? gates.find((n) => !n.met)!;
  const withWords = [...gates].reverse().find((n) => n.gate?.note);
  const toPlan = gates.find((n) => n.kind === 'requirement' && !n.met && n.training === null);
  const planning = toPlan !== undefined;
  return {
    title: `Level ${level} waits`,
    action: needName(waiting),
    popTitle: `Level ${level} waits`,
    quote: null,
    lead: `${name} has the XP for level ${level}. In this campaign a level also needs ${joined(gates.map((n) => lowerFirst(needName(n))))}.`,
    needs: read.needs.map((n, i) => needRow(n, i, read, name)),
    rule: withWords?.gate?.note ? { note: withWords.gate.note, source: withWords.gate.source } : null,
    // Plan training only in downtime (lu-17: training is asked for in downtime), and only while none is asked.
    accent: planning && read.phase === 'downtime' ? 'plan-training' : 'none',
    plan: toPlan?.gate?.kind === 'requirement' ? toPlan.gate : null,
  };
}
