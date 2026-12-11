// The level notice's words (the level-up loop, LU9, #831; docs/specs/level-up-loop.md, "The screens", LU9; page 75,
// frames 75-C1, C2, C3 and G4, approved 2026-12-08; rulings lu-13 to lu-15, lu-29). Pure: from the gate reader's
// answer (`levelGateOf`), the notice's bold words and its one action, and its pop-up: the heading, the lead, a row a
// need (ticked or not, with Rules › where the gate has words), the rule's own words and page, and which accent ends it.
import type { LevelGateRead, LevelNeed } from '../modules/characters/levelGate.ts';

const figure = (n: number) => n.toLocaleString('en');

/** One need's row in the gate's pop-up (75-C1). */
export interface NeedRow {
  key: string;
  words: string;
  sub: string;
  met: boolean;
  /** The gate's own words and page for Rules ›; null: no Rules ›. */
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
  /** The pop-up's last button: Level up (the accent), Plan training (the accent), or Got it. */
  accent: 'level-up' | 'plan-training' | 'got-it';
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

/** The notice and its pop-up for a character (`name`) whose next level the reader has answered for. */
export function levelNoticeOf(read: LevelGateRead, name: string): LevelNotice {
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
  // The notice names what the level waits on: a requirement still unmet (training) first, else downtime.
  const waiting = gates.find((n) => !n.met && n.kind === 'requirement') ?? gates.find((n) => !n.met)!;
  const withWords = [...gates].reverse().find((n) => n.gate?.note);
  const planning = gates.some((n) => n.kind === 'requirement' && !n.met && n.training === null);
  return {
    title: `Level ${level} waits`,
    action: needName(waiting),
    popTitle: `Level ${level} waits`,
    quote: null,
    lead: `${name} has the XP for level ${level}. In this campaign a level also needs ${joined(gates.map((n) => lowerFirst(needName(n))))}.`,
    needs: read.needs.map((n, i) => needRow(n, i, read, name)),
    rule: withWords?.gate?.note ? { note: withWords.gate.note, source: withWords.gate.source } : null,
    // Plan training only in downtime (lu-17: training is asked for in downtime), and only while none is asked.
    accent: planning && read.phase === 'downtime' ? 'plan-training' : 'got-it',
  };
}
