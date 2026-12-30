// What a tap on a row of a place's book text is called, and whether the row begins with a name (BookRows.tsx).
import type { BookTap } from '../modules/expedition/bookRows.ts';
import { linkParts, plainLinks } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';

/** An entry a box names, as its button says it. */
export interface NamedEntry {
  name: string;
  /** The entry as the pack has it: a person's `statBlockId` is read here. */
  data?: unknown;
}

/** What a box's tap does, in its button's spoken name; `title` the box's own title. */
export function tapWords(tap: BookTap<NamedEntry>, title: string): string {
  switch (tap.kind) {
    case 'fight': {
      const names = [...new Set(tap.foes.flatMap((foe) => (foe.entry ? [foe.entry.name] : [])))];
      return `Open the encounter: ${names.length > 0 ? names.join(', ') : title}`;
    }
    case 'npc':
    case 'item':
      return `Open ${tap.entry?.name ?? title}`;
    case 'rule':
      return `Open the rule: ${tap.rule?.name ?? title}`;
    case 'hoard':
      return `Open the treasure: ${plainLinks(tap.name)}`;
  }
}

/** Whether a row begins with a name in bold: its term, a box's title, or a name the pack marks. */
export function beginsWithName(block: RuleBlock): boolean {
  switch (block.kind) {
    case 'lead':
      return true;
    case 'box':
      return !!block.title;
    case 'p':
      return !!linkParts(block.text)[0]?.link;
    default:
      return false;
  }
}
