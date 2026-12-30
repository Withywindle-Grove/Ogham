// "Which item": what a service on an item asks before it is paid (#2265; docs/specs/town.md, TWN9 and L7; mockup M78,
// approved 2026-12-26). The rows are the things that this character carries, each by the name that its players read; none
// says that more is known of a thing, or hidden about it. The price is the button (twn-64); with nothing picked it says so.
import { useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { loadInventoryAsShown } from '../modules/expedition/magicItemRows.ts';
import { shownName, stackable } from '../modules/inventory/packView.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows } from '../ui/parts.tsx';
import { PersonRow, PersonRows } from '../ui/PersonRows.tsx';
import { PriceButton } from '../ui/PriceButton.tsx';
import { LEFT_WORDS } from './leftItemWords.ts';
import { NotRead } from './NotRead.tsx';
import { useOpenRead } from './useOpenRead.tsx';
import './TownServices.css';

export function TownLeaveItem({ db, campaignId, characterId, service, price, busy, onPay, onClose }: {
  db: Db;
  campaignId: string;
  characterId: string;
  service: string;
  /** In the setting's coins. */
  price: string;
  busy: boolean;
  onPay: (line: { id: string; version: number; name: string }) => void;
  onClose: () => void;
}) {
  const { sheet, explain } = useBlockedSheet();
  const { value: lines, failed, again } = useOpenRead(`${campaignId}|${characterId}`, async (): Promise<InventoryLine[] | null> => {
    const read = await loadInventoryAsShown(db, campaignId);
    return read && read.lines.filter((line) => line.actorId === characterId && line.approval === 'approved' && line.qty > 0);
  });
  const [picked, setPicked] = useState<string | null>(null);
  const line = lines?.find((l) => l.id === picked);

  return (
    <Dialog label={service} onClose={onClose}>
      {!lines && !failed && <SkeletonRows label="Reading your items" />}
      {failed && <NotRead what="your items" onRetry={again} />}
      {lines?.length === 0 && <p className="town-services__none">{LEFT_WORDS.nothing}</p>}
      {lines && lines.length > 0 && (
        <>
          <PersonRows label="Which item">
            {lines.map((l) => (
              // Of a stack, one is left.
              <PersonRow key={l.id} name={shownName(l.name)} line={stackable(l) ? `One of ${l.qty}` : undefined} checked={l.id === picked} onPick={() => setPicked(l.id)} />
            ))}
          </PersonRows>
          <div className="dialog__actions">
            <PriceButton verb="Pay" name={service} price={price} variant="primary" busy={busy} onClick={() => (line ? onPay({ id: line.id, version: line.version, name: shownName(line.name) }) : explain(LEFT_WORDS.pick, '', tappedButton()))} />
          </div>
        </>
      )}
      {sheet}
    </Dialog>
  );
}
