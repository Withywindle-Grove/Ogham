import type { ChangelogEntry } from './keptParts.ts';
import { compareVersions } from './versionOrder.ts';

/**
 * The pack's changelog lines for the versions after the library's and up to the new file's, newest first (A-F7; spec
 * update-at-scale D3, ticket #383). None when the pack has no changelog, or the library's version is the file's or newer.
 * A line with no version belongs to no version in between and is left out; lines of one version keep the file's order.
 */
export function changelogBetween(changelog: readonly ChangelogEntry[] | undefined, libraryVersion: string, fileVersion: string): ChangelogEntry[] {
  return (changelog ?? [])
    .filter((entry) => entry.version.trim() !== '' && compareVersions(entry.version, libraryVersion) > 0 && compareVersions(entry.version, fileVersion) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version));
}
