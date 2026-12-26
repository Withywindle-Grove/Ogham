// An item's fields drawn from the one reader (FX2-8, #749; fx2-6, fx2-7; frames 72-B4, B5, B5b, B5c, P2): the kind's
// lines as the book's labelled lines, "Qualities" as a sub-heading with every quality written out, the ammunition's
// line, then Cost (or Value) and Weight side by side. The Pack's pop-up (ItemSheet) and the item's entry (ItemEntry: Add
// item, the stock table, the weapon skills step) both draw it, so the four screens read alike. The description and the
// source stay with each caller, which knows how to write them.
import type { Line } from '../modules/library/describe.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { ItemFields } from '../modules/library/itemFields.ts';
import './ItemFields.css';

function BookLine({ line }: { line: Line }) {
  return (
    <p className="book-line item-fields__line">
      <span className="book-label">{line.label}</span>
      {line.value ? ` ${plainLinks(line.value)}` : ''}
    </p>
  );
}

/** The reader's lines, qualities, ammunition and figures; nothing when it has none. */
export function ItemFieldLines({ fields }: { fields: ItemFields }) {
  const { lines, qualities, ammunition, figures } = fields;
  if (lines.length + qualities.length + figures.length === 0 && !ammunition) return null;
  return (
    <div className="item-fields">
      {lines.map((line, n) => (
        <BookLine key={`l${n}`} line={line} />
      ))}
      {qualities.length > 0 && (
        <>
          <h3 className="book-subhead item-fields__subhead">Qualities</h3>
          {qualities.map((line, n) => (
            <BookLine key={`q${n}`} line={line} />
          ))}
        </>
      )}
      {ammunition && <BookLine line={ammunition} />}
      {figures.length > 0 && (
        <div className="item-fields__figures">
          {figures.map((line) => (
            <BookLine key={line.label} line={line} />
          ))}
        </div>
      )}
    </div>
  );
}
