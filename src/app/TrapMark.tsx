// A trap's icon by its kind (trp-1; #1697): a pit, a chest, or a plain trap where the pack marks no kind (reading 2 of
// SB24, docs/specs/scene-build.md). On the trap's pop-up and before the title of "Who is caught?".
import type { HazardKind } from '../modules/expedition/hazards.ts';
import { Icon } from '../ui/icons.tsx';

export const TrapMark = ({ kind, size = 26 }: { kind: HazardKind | null; size?: number }) => <Icon name={kind === 'room' ? 'pit-trap' : kind === 'treasure' ? 'locked-chest' : 'jaw-trap'} size={size} />;
