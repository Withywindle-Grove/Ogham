// Types for scripts/bench-uploads.mjs, so tests/layout/bench.spec.ts can use the bench's record under the type check.
import type { BrowserContext, Page } from '@playwright/test';

/** A picture the pack names: its id, whether it is a map's, and whether the bundle holds it. */
export interface NamedPicture {
  id: string;
  map: boolean;
  inBundle: boolean;
}

export function safeWords(text: unknown): string;

export function watchUploads(context: BrowserContext | Page, now?: () => number): { lines(named: NamedPicture[]): Promise<string[]> };
