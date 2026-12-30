// The stand-in's copy of the weather step that is due, on the road and in a town (#2421; …_town_2421_weather.sql). The
// count is the app's own (`weatherNow`, `townWeatherNow`), so only the database holds a second copy of it, under the case
// table src/testing/weatherDayCases.ts. Held to the database by src/testing/scenarios/townWeather.scenario.ts. The copies,
// checked by the function-lineage check:
// mirrors: private.weather_now from 20270102001500_town_2421_weather.sql
// mirrors: private.weather_roll_rules from 20270102001500_town_2421_weather.sql
// mirrors: private.scene_part_weather_rolls from 20270102001500_town_2421_weather.sql
import { readBetweenAdventures } from '../../modules/expedition/betweenAdventures.ts';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { dawnAndDusk } from '../../modules/expedition/dawnAndDusk.ts';
import { firstWay, readGroupSkies } from '../../modules/expedition/exploration.ts';
import { FALLBACK_MODES, modeById, readExploration } from '../../modules/expedition/modes.ts';
import { townWeatherNow, weatherNow, type WeatherNow } from '../../modules/expedition/procedure.ts';
import { wayOfExploring } from '../../modules/expedition/wayOfExploring.ts';

type Row = Record<string, unknown>;

export interface WeatherParts {
  me(): string | null;
  isGm(campaign: unknown): boolean;
  rulesSets(campaign: unknown): Row[];
  units(campaign: unknown): TimeUnits;
  clock(campaign: unknown): number;
  /** public.group_exploration, as the person asking reads it. */
  ways(campaign: unknown): Row[];
}

export function weatherStepsIn(tables: Record<'campaigns' | 'campaign_packs' | 'expeditions' | 'weather_rolls', Row[]>, parts: WeatherParts) {
  const live = (campaign: unknown) => tables.weather_rolls.filter((w) => w.campaign_id === campaign && !w.undone);

  /** private.weather_now; `trip` null: in a town. */
  const due = (campaign: unknown, trip: unknown): WeatherNow | null => {
    const sets = parts.rulesSets(campaign);
    const rules = readExploration(sets);
    const units = parts.units(campaign);
    const settings = (tables.campaigns.find((c) => c.id === campaign)?.settings ?? null) as Row | null;
    const choices = Object.assign({}, ...tables.campaign_packs.filter((cp) => cp.campaign_id === campaign).map((cp) => cp.option_choices ?? {})) as Record<string, string>;
    const here = { rules, units, hours: dawnAndDusk(settings, readBetweenAdventures(sets, choices).time, units), now: parts.clock(campaign), situation: { choices } };
    if (trip === null) return townWeatherNow(here);
    const expedition = tables.expeditions.find((x) => x.id === trip && x.campaign_id === campaign);
    if (!expedition) return null;
    const mode = modeById(rules.modes, String(expedition.mode)) ?? modeById(FALLBACK_MODES, String(expedition.mode)) ?? FALLBACK_MODES[0]!;
    const way = wayOfExploring({ chain: [], known: firstWay(readGroupSkies(parts.ways(campaign))), method: mode });
    return weatherNow({ ...here, mode, way, startedAt: Number(expedition.started_at ?? 0) });
  };

  /** Why the entry is not taken; null: it is. On the road an entry with no step due is not refused here, only by the database. */
  const refusal = (campaign: unknown, trip: unknown, period: number, step: WeatherNow | null): string | null => {
    const notDue = "That isn't the weather that's due. Enter today's.";
    const gm = parts.isGm(campaign);
    if (trip === null) {
      if (tables.expeditions.some((x) => x.campaign_id === campaign && (x.ended_at ?? null) === null && !x.undone && due(campaign, x.id))) return notDue;
      if (!step) return "The weather isn't rolled in a town here.";
    }
    if (!step) return null;
    if (period !== step.period) return gm && trip !== null ? null : notDue;
    const inStep = (w: Row) => w.campaign_id === campaign && Number(w.starts_at) >= step.from && Number(w.starts_at) < step.endsAt;
    if (live(campaign).some(inStep)) return "Someone entered the weather first. It's on the card now.";
    if (!gm && tables.weather_rolls.some((w) => w.undone && w.entered_by === parts.me() && inStep(w))) return 'You undid the weather for this step. The GM enters it now.';
    return null;
  };

  /** The number that the row takes: the step's, or the next free one where another day's weather holds it. */
  const number = (campaign: unknown, trip: unknown, period: number, onTime: boolean): number => {
    const numbers = live(campaign).filter((w) => (w.expedition_id ?? null) === trip).map((w) => Number(w.period));
    return onTime && numbers.includes(period) ? Math.max(...numbers) + 1 : period;
  };

  /** private.scene_part_weather_rolls, of the campaign's live rows. */
  const inScene = (rows: Row[], trip: Row | null): Row[] => {
    const at = Math.max(parts.clock(rows[0]?.campaign_id), Number(trip?.started_at ?? 0));
    const inOrder = [...rows].sort((a, b) => Number(a.starts_at) - Number(b.starts_at));
    const begun = inOrder.filter((w) => Number(w.starts_at) <= at).length;
    const near = new Set(inOrder.slice(Math.max(begun - 10, 0), begun + 5));
    return rows.filter((w) => near.has(w) || (trip !== null && w.expedition_id === trip.id));
  };

  return { due, refusal, number, inScene };
}
