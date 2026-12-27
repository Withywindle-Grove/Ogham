// The stand-in's copy of the skill points a player moves (PLT11, #1826, migration PM3), and of the rule that every other
// change of an approved character's owner only adds. The limits are the app's own reader's (expertise.ts), so the shared
// scenarios (src/testing/scenarios/movePoints.scenario.ts) hold the database's reading against it. The copies, checked by
// the function-lineage check:
// mirrors: private.points_problem from 20261230000050_ptb_1826_move_points.sql
// mirrors: private.guard_expertise from 20261230000120_ptb_2201_review_fixes.sql
// mirrors: public.move_skill_points from 20261230000120_ptb_2201_review_fixes.sql
import { STALE, STALE_CODE } from '../../core/commands.ts';
import { classSkillCodes, pointsAllowed, pointsRule, pointsSpent, pointsToBest, skillDirection, type Expertise } from '../../modules/characters/expertise.ts';

type Row = Record<string, unknown>;
type Tag = { type: string; level: string; requestId: string } | null;
type Answer = { data: unknown; error: { message: string; code?: string } | null };

export interface PointsHost {
  actors: () => Row[];
  me: () => string | null;
  repeated: (tag: Tag, id: unknown) => boolean;
  changeActor: (row: Row, patch: Row, tag: Tag) => void;
  /** private.entry_now of a class, its `skills` alone. */
  classNow: (campaign: unknown, ref: unknown) => { data: Row | null; sure: boolean };
  /** The campaign's rules sets, the top one last. */
  rulesSets: (campaign: unknown) => Row[];
}

const pointsOf = (row: Row) => (row.expertise ?? {}) as Expertise;
const same = (a: Expertise, b: Expertise) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((code) => (a[code] ?? 0) === (b[code] ?? 0));

/** private.guard_expertise for every change but a move: once approved, the owner keeps at least the points each skill had. */
export const takesPointsBack = (row: Row, points: unknown): boolean => row.approval === 'approved' && Object.entries(pointsOf(row)).some(([code, was]) => (((points ?? {}) as Expertise)[code] ?? 0) < was);

export function movePointsIn(host: PointsHost) {
  const pointsProblem = (hero: Row, points: Expertise): string | null => {
    const was = pointsOf(hero);
    const tooMany = 'That is more points than this character has.';
    const { data: klass, sure } = host.classNow(hero.campaign_id, (hero.classes as Row[] | undefined)?.[0]?.classRef);
    if (klass && !sure) return pointsSpent(points) > pointsSpent(was) ? tooMany : null;
    const rule = pointsRule(klass);
    const codes = classSkillCodes(klass);
    if (!rule || codes.length === 0) return 'This class has no points to move.';
    const more = Object.entries(points).filter(([code, n]) => n > (was[code] ?? 0));
    if (more.some(([code]) => !codes.includes(code))) return "Points go on the class's own skills.";
    const sets = host.rulesSets(hero.campaign_id);
    if (more.some(([code, n]) => n > pointsToBest(rule, skillDirection(klass, code, sets)))) return 'That puts more points on a skill than it can take.';
    return pointsSpent(points, codes) > Math.max(pointsAllowed(rule, Number(hero.level)), pointsSpent(was, codes)) ? tooMany : null;
  };
  const move_skill_points = (args: Row, tag: Tag): Answer => {
    const refused: Answer = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    const who = host.actors().find((a) => a.id === args.actor);
    if (!who || who.owner_type !== 'user' || who.owner_user_id !== host.me()) return refused;
    if (host.repeated(tag, who.id)) return { data: null, error: null };
    if (who.approval !== 'approved' || who.status === 'archived' || who.status === 'dead') return refused;
    if (!same(pointsOf(who), args.seen as Expertise)) return { data: null, error: { message: STALE, code: STALE_CODE } };
    const points = args.points as Expertise;
    if (same(pointsOf(who), points)) return { data: null, error: null };
    const problem = pointsProblem(who, points);
    if (problem) return { data: null, error: { message: problem, code: 'P0001' } };
    host.changeActor(who, { expertise: structuredClone(points) }, tag);
    return { data: null, error: null };
  };
  /** The points of public.take_back_added: a character's moves put back, all or none. */
  const putPointsBack = (hero: Row, moved: Record<string, number>, tag: Tag) => {
    const was = pointsOf(hero);
    const back = Object.entries(Object.fromEntries([...Object.keys(was), ...Object.keys(moved)].map((code) => [code, (was[code] ?? 0) - (moved[code] ?? 0)]))).filter(([, n]) => n !== 0);
    if (back.some(([, n]) => n < 0)) return;
    const points = Object.fromEntries(back);
    if (!pointsProblem(hero, points)) host.changeActor(hero, { expertise: points }, tag);
  };
  return { move_skill_points, putPointsBack };
}
