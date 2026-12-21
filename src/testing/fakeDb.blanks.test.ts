// Keep pack gaps (local review 4 of PR 1062, Important 1; hard rule 5): the stand-in trims an old id and a patch's
// own ids of the same blanks as the database (…_kpg_old_id_blanks.sql), and those are every blank the app's .trim()
// takes, so a padded id the app reads as a claim is one in the database and in the stand-in.
import { describe, expect, it } from 'vitest';
import { SQL_BLANKS, trimBlanks } from './fakeDb/library.ts';

/** The migration that sets the blanks, as text (none yet before it is written). */
const migrations = import.meta.glob<string>('../../supabase/migrations/*_kpg_old_id_blanks.sql', { query: '?raw', import: 'default', eager: true });

/** The code points a `btrim(…, E'…')` blank list names, read from its escapes and literal characters. */
function blanksIn(literal: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < literal.length; ) {
    if (literal.startsWith('\\u', i)) {
      out.push(parseInt(literal.slice(i + 2, i + 6), 16));
      i += 6;
    } else {
      out.push(literal.codePointAt(i)!);
      i += String.fromCodePoint(literal.codePointAt(i)!).length;
    }
  }
  return out;
}

describe('the blanks an id is trimmed of', () => {
  // Purpose: the stand-in's blanks are exactly the characters JavaScript's .trim() takes, no more and no fewer.
  it('are every character .trim() takes, and no other', () => {
    const taken: number[] = [];
    for (let c = 0; c <= 0xffff; c++) if (c < 0xd800 || c > 0xdfff) if (`${String.fromCodePoint(c)}a`.trim() === 'a') taken.push(c);
    expect([...SQL_BLANKS].sort((a, b) => a - b)).toEqual(taken);
    expect(trimBlanks('\t\u00a0bog-mist\u3000\ufeff')).toBe('bog-mist');
  });

  // Purpose: the database's two trims (private.replaces_of and private.patch_ids) name the same blanks as the stand-in.
  it('the database trims an old id and a patch’s ids of the same blanks', () => {
    const texts = Object.values(migrations);
    expect(texts).toHaveLength(1);
    const sql = texts[0]!;
    const lists = [...sql.matchAll(/btrim\([^,]+, E'([^']*)'\)/g)].map((m) => blanksIn(m[1]!).sort((a, b) => a - b));
    expect(lists).toHaveLength(2);
    for (const list of lists) expect(list).toEqual([...SQL_BLANKS].sort((a, b) => a - b));
  });
});
