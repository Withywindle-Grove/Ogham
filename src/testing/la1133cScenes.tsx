// The layout page's scenes for #1133 part C, group f (`?la1133c=<scene>`): five sheets no other scene opens, drawn
// alone so their icons and ⓘ can be pictured for Francis (tests/layout/la1133cF.spec.ts). Invented names only.
//   charges  the GM's charges roll (ChargesDialog: the roll prompt's Save and Cancel)
//   wear     the wear warning with a Stow and a Swap offer (EquipWarningCard)
//   sendto   the hoard's Send to with no character in play (WhichCharacter)
//   place    the place card with no pieces and no picture (+ Piece and + Picture with their ⓘ)
//   notices  the notices sheet with two notices (Next with its chevron)
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { GroupPlace } from '../modules/expedition/placePlay.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { ChargesDialog } from '../app/ChargesDialog.tsx';
import { EquipWarningCard, type EquipCheck } from '../app/EquipWarning.tsx';
import { WhichCharacter } from '../app/HoardSheet.tsx';
import { PlaceCard } from '../app/PlaceCard.tsx';
import { NoticesSheet } from '../app/player/NoticesSheet.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';

const nothing = () => undefined;

/** The page under a pop-up: a heading, so the page is never empty while the pop-up sits in its portal. */
export function La1133cScene({ scene, db, gm, campaignId }: { scene: string; db: Db; gm: string; campaignId: string }) {
  if (scene === 'place') return <SceneAlone scene={scene} db={db} gm={gm} campaignId={campaignId} />;
  return (
    <main>
      <h1>The Drowned Marches</h1>
      <SceneAlone scene={scene} db={db} gm={gm} campaignId={campaignId} />
    </main>
  );
}

function SceneAlone({ scene, db, gm, campaignId }: { scene: string; db: Db; gm: string; campaignId: string }) {
  const user: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  if (scene === 'charges') {
    const line = { id: 'line-wand', name: 'Wand of reed light', category: 'wand', details: { charges: { initial: '2d10' } }, chargesHidden: true } as unknown as InventoryLine;
    return (
      <ChargesDialog
        db={db}
        user={user}
        line={line}
        rules={{ hidden: true, dice: {}, rechargeable: null }}
        campaignId={campaignId}
        carrier={{ actorId: 'actor-wren', name: 'Wren' } as never}
        busy={false}
        run={async () => false}
        onDone={nothing}
      />
    );
  }
  if (scene === 'wear') {
    const check = {
      blocked: [],
      blocks: [],
      stopsCasting: null,
      skipped: [],
      warnings: [
        { id: 'hands', message: 'The pike needs both hands.', offer: 'stowOther', inTheWay: ['shield'] },
        { id: 'coat', message: 'One coat at a time.', offer: 'swap', inTheWay: ['armour'] },
      ],
      equipped: { shield: { name: 'Reed shield' }, armour: { name: 'Bog-iron coat' } },
    } as unknown as EquipCheck;
    return <EquipWarningCard itemName="Long pike" check={check} busy={false} onAnyway={nothing} onOffer={nothing} onKeep={nothing} />;
  }
  if (scene === 'sendto') return <WhichCharacter characters={[]} onBack={nothing} onPick={nothing} onClose={nothing} />;
  if (scene === 'place') {
    const row: GroupPlace = {
      id: 'gp-la1133c',
      campaignId,
      expeditionId: 'e-la1133c',
      group: 1,
      placeId: 'p-la1133c',
      shown: false,
      place: { id: 'p-la1133c', campaignId, name: 'The Moth Gallery', description: '', notes: { traps: '', puzzles: '', encounters: '', treasure: '', doors: '' }, version: 1, notesVersion: 1 },
      pieces: [],
    };
    return (
      <ToastHost>
        <main>
          <PlaceCard db={db} user={user} campaign={{ id: campaignId, name: 'The Drowned Marches', role: 'gm', line: null }} group={1} groupLabel={null} row={row} checks={[]} recent={[]} onChanged={nothing} />
        </main>
      </ToastHost>
    );
  }
  if (scene === 'notices') {
    return (
      <NoticesSheet
        notices={[
          { key: 'a', title: 'Your lantern burns low', body: 'One turn of oil left.' },
          { key: 'b', title: 'Wren waits for the GM', body: 'A change to the sheet.' },
        ]}
        onClose={nothing}
      />
    );
  }
  return <p>No such scene: {scene}</p>;
}
