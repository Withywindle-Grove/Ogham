// Types for scripts/bench-steps.mjs, so tests/layout/bench.spec.ts can use the bench's browser steps under the type check.
import type { Page } from '@playwright/test';

export interface BenchScreen {
  name: string;
  what: string;
}

export const SCREENS: BenchScreen[];

/** What a new bench account is called on the first-run screen. */
export const BENCH_NAME: string;

export function pickScreens(named?: string[]): string[];

export interface BenchInput {
  /** Where the app starts (its Your campaigns). */
  home: string;
  /** The file as Playwright takes a picked file. */
  file: { name: string; mimeType: string; buffer: unknown };
  packName: string;
  campaign: string;
  /** The folder the pictures are saved in. */
  out: string;
  screens?: string[];
  /** What a new account is called on the first-run screen (BENCH_NAME when left out). */
  displayName?: string;
}

export function runBenchSteps(page: Page, input: BenchInput): Promise<{ saved: string[]; notes: string[]; updated: boolean; namedAs: string | null }>;
