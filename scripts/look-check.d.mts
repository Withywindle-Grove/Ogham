// Types for scripts/look-check.mjs, so tests/layout/lookCheck.spec.ts can use it under the type check.
import type { Page } from '@playwright/test';

export interface LookFault {
  rule: string;
  /** False for a "look at": the rule guesses wrong too often to fail a page. */
  sure: boolean;
  what: string;
}

/** Null when `root` is not on the page or holds no words. */
export function lookFaults(page: Page, root?: string): Promise<LookFault[] | null>;
