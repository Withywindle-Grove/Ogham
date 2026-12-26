// The minus of Load (#1885; pkb-21): drops one of a thing, with Undo in the toast, and the pop-up stays open.
import { useRef } from 'react';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { removeItem, type InventoryLine, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { countWords } from '../../modules/inventory/packView.ts';
import { useToast } from '../../ui/ToastHost.tsx';
import type { Run } from '../packHelpers.ts';
import { registry } from '../services.ts';
import { keepingRow, undoAnswered, undoRunResult } from '../undoWords.ts';

export function useDropOne({ db, user, campaignId, carrier, run }: { db: Db; user: CurrentUser; campaignId: string; carrier: NamedCarrier; run: Run }): (line: InventoryLine) => void {
  const toast = useToast();
  // The line as it stood when it was tapped: a second tap waits until the pack is read again.
  const dropping = useRef<InventoryLine | null>(null);
  const drop = async (line: InventoryLine) => {
    if (dropping.current === line) return;
    dropping.current = line;
    const left = keepingRow(() => runCommand(registry, db, user, removeItem, { line: { id: line.id, carrier, version: line.version }, qty: 1, of: line.qty }));
    if (!(await run(left.write))) {
      dropping.current = null;
      return;
    }
    const undo = () => void run(async () => undoRunResult(await undoAnswered((row) => undoLatest(registry, db, user, campaignId, removeItem.name, row), left.row())));
    toast({ text: `Dropped ${countWords(line, 1)}`, onUndo: undo });
  };
  return (line) => void drop(line);
}
