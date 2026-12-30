// Which words of a text name one of a list of names (p2p-10, p2p-24): the older place card's pieces and the rows a player
// was shown (#1688). Pure.

/**
 * A description's words, cut where a word names another piece (p2p-10, plan scene-point-to-point B3): `named` marks the
 * words to set bold and underlined. A name is another piece's own lead word, as the pack writes it, found as whole words
 * whatever their case ("Mooring buoy" marks "mooring buoy"), every time it is written; the longer of two names that
 * overlap wins. A lead's closing stop is not part of the name. The words themselves are never changed.
 */
export function namedParts(text: string, names: readonly string[]): { text: string; named: boolean }[] {
  const wanted = [...new Set(names.map((n) => n.trim().replace(/[.:!?]+$/, '').trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (wanted.length === 0 || !text) return text ? [{ text, named: false }] : [];
  const escaped = wanted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
  // A whole word: no letter or digit just before or just after it (matched by hand, so no look-behind is needed).
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped.join('|')})(?=$|[^\\p{L}\\p{N}])`, 'giu');
  const parts: { text: string; named: boolean }[] = [];
  let at = 0;
  for (const found of text.matchAll(pattern)) {
    const start = (found.index ?? 0) + found[1]!.length;
    if (start > at) parts.push({ text: text.slice(at, start), named: false });
    parts.push({ text: found[2]!, named: true });
    at = start + found[2]!.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), named: false });
  return parts;
}
