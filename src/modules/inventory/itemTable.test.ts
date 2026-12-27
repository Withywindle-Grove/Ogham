// The loaders of the read behind Draw (#1871). Who may read what is in the shared scenarios (itemTable.scenario.ts);
// here, what a loader makes of the answer. Invented names only.
//   Purpose:
//   1. An answer that tells nothing is `none`; one that couldn't be loaded is null, never an empty table.
//   2. A row whose name the database keeps back has none; words in the rule-text shape are passed on whole.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { loadItemTable, loadItemTableRow } from './itemTable.ts';

const answering = (data: unknown, error: unknown = null) => ({ rpc: () => Promise.resolve({ data, error }) }) as unknown as Db;

describe('the loaders of a thing\'s own table', () => {
  it('tell nothing to draw from apart from a read that failed', async () => {
    expect([await loadItemTable(answering(null), 'deck'), await loadItemTableRow(answering(null), 'deck', 0)]).toEqual(['none', 'none']);
    const failed = answering(null, { code: '', message: 'Failed to fetch' });
    expect([await loadItemTable(failed, 'deck'), await loadItemTableRow(failed, 'deck', 0)]).toEqual([null, null]);
  });

  it('keep a row whose name is kept back, and rule text whole', async () => {
    expect(await loadItemTable(answering({ rows: [{ at: 0, roll: '1' }] }), 'deck')).toEqual({ die: null, rows: [{ at: 0, roll: '1', name: null }] });
    const text = { blocks: [{ type: 'p', text: 'The heron bows.' }] };
    expect(await loadItemTableRow(answering({ at: 0, name: 'Heron', words: [{ text }] }), 'deck', 0)).toEqual({ at: 0, roll: null, name: 'Heron', words: [{ lead: null, text }], source: null });
  });
});
