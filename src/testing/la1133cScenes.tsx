// The layout page's scenes for #1133 part C, group f (`?la1133c=<scene>`): sheets no other scene opens, drawn alone so
// their icons and ⓘ can be pictured for Francis (tests/layout/la1133cF.spec.ts). Invented names only. The old place card
// is not drawn here: the GM's place page (`?placePage=spot`) is the screen that shows its parts.
//   charges  the GM's charges roll (ChargesDialog: the roll prompt's Save and Cancel)
//   wear     the wear warning with a Stow and a Swap offer (EquipWarningCard)
//   sendto   the Give sheet with no character in play (GiveSheet)
//   moveon-none  Move on with no ways on from here (C-60: one sentence, "Somewhere else" its own row)
//   notices  the notices sheet with two notices (Next with its chevron)
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { ChargesDialog } from '../app/ChargesDialog.tsx';
import { EquipWarningCard, type EquipCheck } from '../app/EquipWarning.tsx';
import { GiveSheet } from '../app/GiveSheet.tsx';
import { NoticesSheet } from '../app/player/NoticesSheet.tsx';
import { MoveOnSheet } from '../ui/MoveOnParts.tsx';

const nothing = () => undefined;

/** The page under a pop-up: a heading, so the page is never empty while the pop-up sits in its portal. */
export function La1133cScene({ scene, db, gm, campaignId }: { scene: string; db: Db; gm: string; campaignId: string }) {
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
  if (scene === 'sendto') {
    return <GiveSheet db={db} campaignId={campaignId} titleOf={() => 'Give the silver ring'} remember="treasure" people={[]} busy={false} onGive={nothing} onStash={nothing} onSomeoneElse={null} onClose={nothing} />;
  }
  if (scene === 'moveon-none') {
    const none = () => {
      throw new Error('No way to move by: the sheet lists none.');
    };
    return <MoveOnSheet here="the jetty" destinations={[]} moveOf={none} onMove={nothing} onAnswer={nothing} onElsewhere={nothing} onClose={nothing} />;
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
