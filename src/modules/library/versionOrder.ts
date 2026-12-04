/**
 * The one order of pack versions (spec update-at-scale D3, ticket #383): "1.10" comes after "1.9". Every comparison of
 * two version strings goes through `compareVersions`: the changelog's lines between two versions now, and `meta.requires`'
 * `minVersion` when its check is built. Parts split on "."; a part's numbers compare as numbers, its words as words
 * ("1.2b" after "1.2a"); a missing part counts as 0, so "1" and "1.0" are the same version.
 */
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

const parts = (version: string) => version.trim().split('.');

/** Below 0 when `a` comes before `b`, above 0 when after, 0 when they are the same version. */
export function compareVersions(a: string, b: string): number {
  const left = parts(a);
  const right = parts(b);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const order = collator.compare(left[i] || '0', right[i] || '0');
    if (order !== 0) return order;
  }
  return 0;
}
