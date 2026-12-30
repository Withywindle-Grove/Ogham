// A new level in a town (#2683; twn-83, #1462): what the app's gate reader says at each moment of one story, by the table
// that the database's own rule is held to too (src/testing/levelTownCases.ts). Every name is invented.
import { expect } from 'vitest';
import { loadLevelFacts } from '../../modules/characters/levelFacts.ts';
import { levelGateOf } from '../../modules/characters/levelGate.ts';
import { LEVEL_RULES } from '../levelTownCases.ts';
import { playLevelMoments } from './levelMoments.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import type { Scenario, Who } from './scenario.ts';

const mirrors = { rule: 'private.level_phase, private.came_to_town_at in the migration of #2683 (…_town_2683_dawn_and_stayed.sql)', test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2683-dawn-and-stayed.test.ts' };

export const scenarios: Scenario[] = [
  {
    says: "a level that waits for downtime can be taken in a town after a dawn there, also by one who stayed; on the road it can't, and out of a town the time between two expeditions counts, as before",
    mirrors,
    async run(ctx) {
      await playLevelMoments(ctx, async (m, moment) => {
        const phaseOf = async (who: Who, c: CharacterHandle) => (await ctx.read(who, (db) => loadLevelFacts(db, m.h.campaign.id, c.id)))?.phase;
        expect(await phaseOf('playerA', m.h.wren), `Wren, ${moment.at} (${ctx.side})`).toBe(moment.wren);
        expect(await phaseOf('gm', m.h.wren), `Wren to the GM, ${moment.at} (${ctx.side})`).toBe(moment.wren);
        if ('ash' in moment) expect(await phaseOf('playerB', m.h.ash), `Ash, ${moment.at} (${ctx.side})`).toBe(moment.ash);
        // Another's character: no more than what every member reads, whether an expedition is under way.
        const open = (await ctx.stored('expeditions', { campaign_id: m.h.campaign.id, undone: false })).some((x) => x.ended_at === null);
        expect(await phaseOf('playerB', m.h.wren), `Wren to Player B, ${moment.at} (${ctx.side})`).toBe(open ? 'adventure' : 'downtime');
      });
      for (const rule of LEVEL_RULES) {
        for (const phase of ['adventure', 'downtime'] as const) {
          const gates = rule.timeGate ? [{ kind: 'time' as const, option: null, note: null, source: null }] : [];
          const read = levelGateOf({ level: 1, xp: 100, xpLevels: [{ level: 2, xp: 100 }], gates, choices: {}, levelUpWhen: rule.levelUpWhen, phase, trainings: [], given: [] });
          expect(read?.ready, `${rule.says}, ${phase}`).toBe(rule.ready[phase]);
        }
      }
    },
  },
];
