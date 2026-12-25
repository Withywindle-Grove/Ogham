// The foot of the GM's Reduced spellcasting (loop 9b, MP-3 #991; page 84, `redraw-17-dec`): "Rules: … ›" at the left, then
// the buttons, two or more one group (56 px, mt-18). Memorise and Pray had it until page 104 (MGT8, #2138: SpellLevelsSheet.tsx).
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import type { IconName } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { StackedButton } from '../ui/parts.tsx';
import './RestSheet.css';

/** A foot button: its words, its icon (left of the words), and its tap. */
export interface RestButton {
  label: string;
  icon: IconName | SetIconName;
  onClick: () => void;
  /** The sheet's accent; else the plain button. */
  primary?: boolean;
}

/** The foot: "Rules: … ›" at the left where there is a rule, the buttons at the right, two or more one group. */
export function RestSheetFoot({ rules, buttons }: { rules: { label: string; onOpen: () => void } | null; buttons: readonly RestButton[] }) {
  const drawn = buttons.map((b) => <StackedButton key={b.label} icon={b.icon} label={b.label} variant={b.primary ? 'primary' : 'secondary'} onClick={b.onClick} />);
  return (
    // The dialog's foot (`.dialog__actions`), so it stays in view at the sheet's bottom while the levels scroll (FX2-7).
    <div className="rest-sheet__foot dialog__actions">
      {rules && (
        <button type="button" className="button-quiet rest-sheet__rules" onClick={rules.onOpen}>
          {`Rules: ${rules.label} ›`}
        </button>
      )}
      <div className="rest-sheet__buttons">{drawn.length > 1 ? <ButtonGroup>{drawn}</ButtonGroup> : drawn}</div>
    </div>
  );
}
