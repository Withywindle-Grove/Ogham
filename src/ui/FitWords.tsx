// A button's words where the names in them may not fit (scene-build SB24, on a phone; #1697): the words on one line where
// they fit, else the shorter ones ("Apply to Ash and Wren", "Apply to 2 people"). A copy that nobody sees or hears, always
// of the long words, is what is measured, so the two never flip each other.
import { useLayoutEffect, useRef, useState } from 'react';
import './FitWords.css';

export function FitWords({ words, shorter }: { words: string; shorter: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    let open = true;
    // A word overflows by a whole pixel or more: WebKit rounds the two widths apart by one where it fits.
    const measure = () => open && box.current && ruler.current && setFits(ruler.current.scrollWidth <= box.current.clientWidth + 1);
    measure();
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (box.current) size?.observe(box.current);
    void document.fonts?.ready.then(measure);
    return () => {
      open = false;
      size?.disconnect();
    };
  }, [words]);
  return (
    <span ref={box} className="fit-words">
      <span ref={ruler} className="fit-words__ruler" aria-hidden="true">
        {words}
      </span>
      {fits ? words : shorter}
    </span>
  );
}
