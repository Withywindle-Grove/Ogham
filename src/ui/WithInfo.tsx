// Words and the ⓘ that explains them (std-21; #2456; Francis, 29 Dec 2026: "the "i" should be immediately next to what
// it explains"). The one way to place an ⓘ after words: 7 px after the last word, on that word's line where the words
// wrap, and never higher than the line. Its 44 px target reaches over what is around it; a field or a button after the
// words keeps its own tap.
import type { ReactNode } from 'react';
import './WithInfo.css';

export function WithInfo({ info, className, children }: {
  /** The ⓘ (`InfoWords`, `InfoButton`); with nothing here the words are drawn alone. */
  info: ReactNode;
  /** The words' own type where they are a label ("label"), so the line is as high as the label alone. */
  className?: string;
  /** The words, or the `<label>` that holds them: the ⓘ stands beside a label, never inside it. */
  children: ReactNode;
}) {
  if (!info) return <>{children}</>;
  return (
    <span className={className ? `with-info ${className}` : 'with-info'}>
      <span className="with-info__words">{children}</span>
      {info}
    </span>
  );
}
