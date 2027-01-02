// "1 thing still to do" (18-C1; words batch 1, §8): Send on a character that isn't finished says what is left, and can
// send it all the same. Fix, on the first that can be changed, is the accent (sb-5).
import { Dialog } from '../ui/Dialog.tsx';

export function StillToDoPopUp({
  items,
  line,
  sendWords,
  fix,
  onSend,
  onClose,
}: {
  items: readonly string[];
  line: string;
  sendWords: string;
  fix: { words: string; onFix: () => void } | null;
  onSend: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog label={`${items.length} ${items.length === 1 ? 'thing' : 'things'} still to do`} onClose={onClose}>
      <ul className="reading">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="reading">{line}</p>
      <div className="dialog__actions">
        <button type="button" className={fix ? 'button-secondary' : 'button-primary'} onClick={onSend}>
          {sendWords}
        </button>
        {fix && (
          <button type="button" className="button-primary" onClick={fix.onFix}>
            {fix.words}
          </button>
        )}
      </div>
    </Dialog>
  );
}
