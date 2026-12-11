// The scene reading (spec clock-step-plan CS3, ap5-5): what the Scene reads at one moment, worked out once. Each lit
// light with its steps left, the minute of day, and two days named apart: the campaign's day (from clock 0, the number
// the Scene shows) and the expedition's day index (from its start, only compared with travel rows and camps). Pure.
import { elapsedSteps, type TimeUnits } from './clock.ts';
import { leftIn, lightNow, type Lit } from './light.ts';

/** A lit light's steps left at `at`, rounded up; null for a permanent light or without a step. Out: 0. */
export function stepsLeft(light: Lit, at: number, perStep: number | null): number | null {
  const left = lightNow(light, at).left;
  return left === null || !perStep ? null : leftIn(left, perStep);
}

/** The minute of the day at `at` (0 to a day's minutes less one), also before clock 0; 0 without a day unit. */
export function minuteOfDay(at: number, units: TimeUnits): number {
  return units.day ? Math.floor((((at % units.day) + units.day) % units.day) / 60) : 0;
}

/** The campaign's day at `at`, counted from clock 0, from 1 (the day number the Scene shows); 1 without a day unit. */
export function campaignDay(at: number, units: TimeUnits): number {
  return units.day ? Math.floor(at / units.day) + 1 : 1;
}

/**
 * The expedition's day index at `at`, counted from its start, from 0 (what travel rows and camps are compared with);
 * null when the expedition does not step by days (`daySeconds` null).
 */
export function expeditionDay(at: number, startedAt: number, daySeconds: number | null): number | null {
  return daySeconds ? Math.max(0, elapsedSteps(at, startedAt, daySeconds) - 1) : null;
}

export interface SceneReading<L extends Lit> {
  /** The lights still lit at the moment, in their order, each with its steps left (null: permanent, or no step). */
  lights: { light: L; stepsLeft: number | null }[];
  minuteOfDay: number;
  campaignDay: number;
  expeditionDay: number | null;
}

/** The scene at one moment: its lit lights with their steps left, the minute of day and both days. */
export function sceneReading<L extends Lit>(input: { at: number; lights: readonly L[]; units: TimeUnits; perStep: number | null; startedAt: number | null; daySeconds: number | null }): SceneReading<L> {
  const { at, units, perStep } = input;
  return {
    lights: input.lights.filter((light) => !lightNow(light, at).out).map((light) => ({ light, stepsLeft: stepsLeft(light, at, perStep) })),
    minuteOfDay: minuteOfDay(at, units),
    campaignDay: campaignDay(at, units),
    expeditionDay: input.startedAt === null ? null : expeditionDay(at, input.startedAt, input.daySeconds),
  };
}
