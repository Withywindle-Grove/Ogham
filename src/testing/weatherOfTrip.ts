import type { Db } from '../core/supabase.ts';
import { toWeatherRoll, type WeatherRoll } from '../modules/expedition/weatherPlay.ts';

/** For tests: the live row of one expedition's step, by its number, as a person reads it; null when none is there. */
export async function weatherOfTrip(db: Db, expeditionId: string, period: number): Promise<WeatherRoll | null | undefined> {
  const { data, error } = await db.from('weather_rolls').select('*').eq('expedition_id', expeditionId).eq('period', period).eq('undone', false).maybeSingle();
  if (error) return undefined;
  return data ? toWeatherRoll(data as Record<string, unknown>) : null;
}
