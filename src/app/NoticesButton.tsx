import { Icon } from '../ui/icons.tsx';
import '../ui/SectionNav.css';
import './NoticesButton.css';

/**
 * Notices in the Menu bar's left group (mpd-3; frames 89-D1, 89-D3, 89-D5): the banner with its trumpet, 44 px, with
 * the tab badge's look for what is new (none at 0, "99+" past 99). Its name says the count: "Notices, 2 new". The GM's
 * counts what waits for the GM ("Notices, 1 waiting", `countWord`) and opens Players, Scene with only a caller's ask
 * waiting (sc-1), or with nothing waiting the pop-up "Nothing waits for you." (#1257): what it opens is the owner's.
 */
export function NoticesButton({ count, onOpen, countWord = 'new' }: { count: number; onOpen: () => void; countWord?: string }) {
  const shown = count > 0;
  return (
    <button type="button" className="notices-button" aria-label={shown ? `Notices, ${count} ${countWord}` : 'Notices'} onClick={onOpen}>
      <Icon name="trumpet-flag" size={28} />
      {shown && (
        <span className="section-nav__badge notices-button__badge" aria-hidden="true">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </button>
  );
}
