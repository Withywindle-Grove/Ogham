// The stand-in check's words on the GM's Rules sheet (rg-5; G-27, dg-3, dg-17): the "none" check's card and the
// sentence under a stand-in check's switch. Moved out of PlaceRules.tsx (cs-10) with gpp-7 (#1416).
import { possessive } from '../core/nameWords.ts';
import { noEncountersWords, type PlaceCheck } from '../modules/expedition/placeRules.ts';
import { Switch } from '../ui/parts.tsx';
import { REVEAL_GLOW } from './revealGlow.ts';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * A "none" check's card (G-27, dg-3, dg-17; page 48): its words and the switch, in the Rules sheet (the place page's
 * "Checks here" went in pp93-1). The same switch as any stand-in check (rg-5), at once, with Undo.
 */
export function NoEncountersCard({ standIn, setting, onChange, glow = false }: { standIn: Pick<PlaceCheck, 'owner' | 'inForce' | 'sentence'>; setting: string; onChange: (on: boolean) => void; /** After its switch's tap: the reveal glow, once (92-6). */ glow?: boolean }) {
  const words = noEncountersWords(standIn, setting);
  return (
    <div className={`place-rules__stand-in${glow ? ` ${REVEAL_GLOW}` : ''}`}>
      <Switch label={words.title} on={standIn.inForce} onChange={onChange} />
      <p className="place-rules__sentence">{words.line}</p>
    </div>
  );
}

/** The sentence under the stand-in check: whose rule it is and what it stands in for, or that it is not in force. */
export function StandInSentence({ standIn, setting }: { standIn: { owner: { name: string }; inForce: boolean }; setting: string }) {
  return (
    <p className="place-rules__sentence">
      {standIn.inForce ? (
        `${possessive(standIn.owner.name)} own rule. It stands in for ${setting} while the party is here.`
      ) : (
        <>
          <strong>Not in force.</strong>
          {` ${capital(setting)} applies here again, until you switch this back.`}
        </>
      )}
    </p>
  );
}

