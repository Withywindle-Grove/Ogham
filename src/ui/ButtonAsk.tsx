// The question from the button (docs/specs/pack-tab.md, PKT5; #1876; page 100, 100-P7, Q7, approved 2026-12-22): the
// Pop-up from the button (ButtonTip.tsx) with answers to tap. It points at the tapped button in the same way; the reason in
// bold, the question after it, a ✕, and one small raised button for each answer. The ✕, Escape and a tap outside close
// it, and that tap does nothing else. It goes when its button leaves the page.
import { useContext, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BookFacesScope, BookTypeScope, giveFocusBack } from './Dialog.tsx';
import { CloseButton } from './parts.tsx';
import { useAnchored } from './useAnchored.ts';
import './bookFaces.css';
import './ButtonTip.css';
import './ButtonAsk.css';

export interface Answer {
  id: string;
  label: string;
}

export function ButtonAsk({ title, question, answers, anchor, onPick, onClose }: {
  title: string;
  question: string;
  answers: readonly Answer[];
  anchor: Element;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const words = useId();
  // It is drawn at the page's end, so it takes its screen's face from the scope, as a pop-up does.
  const bookType = useContext(BookTypeScope);
  const faces = useContext(BookFacesScope) || bookType ? ' book-faces' : '';
  const { side, style } = useAnchored(card, anchor, onClose, answers.map((a) => a.label).join());

  useEffect(() => {
    const el = card.current;
    el?.focus({ preventScroll: true });
    // It is over any pop-up it was opened from, so it takes the keys first: Escape closes it alone, and Tab stays in it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      } else if (event.key === 'Tab' && el) {
        const stops = [...el.querySelectorAll('button')];
        const at = document.activeElement;
        const end = event.shiftKey ? stops[0] : stops.at(-1);
        if (at !== end && el.contains(at) && !(event.shiftKey && at === el)) return;
        event.preventDefault();
        (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      queueMicrotask(() => giveFocusBack(anchor instanceof HTMLElement ? [anchor] : []));
    };
  }, [anchor, onClose]);

  return createPortal(
    <div className="button-ask__outside" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={card} className={`button-tip button-ask${faces}`} role="dialog" aria-modal="true" aria-labelledby={words} tabIndex={-1} data-side={side} style={style}>
        <div className="button-ask__head">
          <p id={words} className="button-ask__words">
            <strong>{title}</strong> {question}
          </p>
          <CloseButton onClose={onClose} className="button-ask__close" />
        </div>
        <div className="button-ask__answers">
          {answers.map((answer) => (
            <button key={answer.id} type="button" className="tile-surface button-ask__answer" onClick={() => onPick(answer.id)}>
              {answer.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
