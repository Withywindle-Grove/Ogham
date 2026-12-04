// The changelog lines between the library's version of a pack and the new file's (A-F7; spec update-at-scale D3,
// ticket #383), and the one version order they are picked by. Invented packs only.
import { describe, expect, it } from 'vitest';
import { changelogBetween } from './changelogBetween.ts';
import { compareVersions } from './versionOrder.ts';
import type { ChangelogEntry } from './keptParts.ts';

const line = (version: string): ChangelogEntry => ({ version, date: '2026-12-01', text: `The Sunken Mill ${version}.` });
/** The Sunken Mill's changelog from 1.0 to 1.5, oldest first, as its Pack Creator keeps it. */
const millLog = ['1.0', '1.1', '1.2', '1.3', '1.4', '1.5'].map(line);

describe('the version order', () => {
  it('puts a later version after an earlier one, reading each part as a number, so "1.10" comes after "1.9"', () => {
    expect(compareVersions('1.10', '1.9')).toBeGreaterThan(0);
    expect(compareVersions('1.9', '1.10')).toBeLessThan(0);
    expect(compareVersions('2', '1.99')).toBeGreaterThan(0);
  });

  it('counts a missing part as 0, so "1" and "1.0" are the same version', () => {
    expect(compareVersions('1', '1.0')).toBe(0);
    expect(compareVersions('1.2.0', '1.2')).toBe(0);
    expect(compareVersions('1.2.1', '1.2')).toBeGreaterThan(0);
  });

  it('reads the same version written with spaces round it as the same', () => {
    expect(compareVersions(' 1.4 ', '1.4')).toBe(0);
  });

  it('orders a part with words by its numbers first, so "1.2b" comes after "1.2a" and before "1.10"', () => {
    expect(compareVersions('1.2b', '1.2a')).toBeGreaterThan(0);
    expect(compareVersions('1.2b', '1.10')).toBeLessThan(0);
  });
});

describe('changelogBetween', () => {
  it('gives the lines after the library version up to the file version, newest first', () => {
    expect(changelogBetween(millLog, '1.2', '1.5').map((l) => l.version)).toEqual(['1.5', '1.4', '1.3']);
  });

  it('gives them newest first whether the Pack Creator wrote the log newest or oldest first', () => {
    expect(changelogBetween([...millLog].reverse(), '1.2', '1.5').map((l) => l.version)).toEqual(['1.5', '1.4', '1.3']);
  });

  it('gives the whole line, its date and words included', () => {
    expect(changelogBetween(millLog, '1.4', '1.5')).toEqual([{ version: '1.5', date: '2026-12-01', text: 'The Sunken Mill 1.5.' }]);
  });

  it('gives none when the pack has no changelog', () => {
    expect(changelogBetween(undefined, '1.2', '1.5')).toEqual([]);
    expect(changelogBetween([], '1.2', '1.5')).toEqual([]);
  });

  it('gives none when the library version is newer than the file', () => {
    expect(changelogBetween(millLog, '1.5', '1.2')).toEqual([]);
  });

  it('gives none when the library and the file are the same version', () => {
    expect(changelogBetween(millLog, '1.3', '1.3')).toEqual([]);
  });

  it('places "1.10" after "1.9" when picking the lines in between', () => {
    const log = ['1.8', '1.9', '1.10', '1.11'].map(line);
    expect(changelogBetween(log, '1.8', '1.10').map((l) => l.version)).toEqual(['1.10', '1.9']);
  });

  it('leaves out a line with no version, since it belongs to no version in between', () => {
    expect(changelogBetween([...millLog, { version: '', date: '', text: 'Tidied the map.' }], '1.4', '1.5').map((l) => l.version)).toEqual(['1.5']);
  });

  it('keeps two lines of the same version in the order the Pack Creator wrote them', () => {
    const log = [line('1.1'), { version: '1.1', date: '2026-12-02', text: 'Wren the miller renamed.' }];
    expect(changelogBetween(log, '1.0', '1.1').map((l) => l.text)).toEqual(['The Sunken Mill 1.1.', 'Wren the miller renamed.']);
  });
});
