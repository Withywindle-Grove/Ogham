// What waits for the GM, as a test reaches it. On the GM's place page it is behind the Menu bar's two doors
// (notices-for-the-gm; page 92): the urgent items (an encounter card, a rest, a light) in the Urgent pop-up opened by
// the "!", every other item in the Notices pop-up opened by Notices, each item drawn whole under its source line. Where
// a "Waiting for you" panel still stands (the Players tab, a test that draws the panel alone), it draws one item whole
// and the others as one-line rows, past four holding the rest in "N more" (S8a, S8b; st-1, wy-1): a test that acts on
// an item there opens it first, as the GM taps its row's title (or "N more"). Nothing happens when it is already open.
import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

const matches = (title: string | RegExp, text: string) => (typeof title === 'string' ? text === title : title.test(text));

/** The open pop-up's items' titles, in its order (none while both pop-ups are closed). */
function popUpTitles(): string[] {
  return [...document.querySelectorAll<HTMLElement>('.waiting-pop__item')].map((el) => el.dataset.title ?? '');
}

/**
 * The titles drawn now, top to bottom: in a "Waiting for you" panel, the open item's and each row's ("N more" left
 * out); then the open pop-up's items.
 */
export function waitingTitles(): string[] {
  const panel = [...document.querySelectorAll<HTMLElement>('.waiting-card .waiting-open, .waiting-card .waiting-row:not(.waiting-row--more)')].map((el) =>
    el.classList.contains('waiting-open') ? (el.dataset.title ?? '') : (el.querySelector('.waiting-row__title')?.textContent ?? ''),
  );
  return [...panel, ...popUpTitles()];
}

/** The Menu bar's door to a pop-up: the "!" ("Urgent, N waiting") or Notices ("Notices, N waiting"); null when quiet. */
function door(which: 'Urgent' | 'Notices'): HTMLElement | null {
  return screen.queryAllByRole('button', { name: new RegExp(`^${which}, \\d+ waiting$`) })[0] ?? null;
}

/** Closes the open pop-up, Notices or Urgent (its ✕), if one is open: the page behind is tapped next. */
export async function closePopUp(user: UserEvent): Promise<void> {
  const open = screen.queryByRole('dialog', { name: /^(Urgent|Notices)$/ });
  if (open) await user.click(within(open).getByRole('button', { name: /^Close/ }));
}

/**
 * Opens the item titled `title`. In a "Waiting for you" panel: a tap on its row's title, or on "N more" until it
 * shows; it is then drawn whole. Else the pop-up that holds it: the one open, then the "!"'s, then Notices'. Throws
 * when nothing waiting has that title.
 */
export async function openWaiting(user: UserEvent, title: string | RegExp): Promise<void> {
  const region = screen.queryByRole('region', { name: 'Waiting for you' });
  if (region) return openInPanel(user, within(region), title);
  if (popUpTitles().some((t) => matches(title, t))) return;
  const seen: string[] = [];
  for (const which of ['Urgent', 'Notices'] as const) {
    const button = door(which);
    if (!button) continue;
    await closePopUp(user);
    await user.click(button);
    await screen.findByRole('dialog', { name: which });
    if (popUpTitles().some((t) => matches(title, t))) return;
    seen.push(...popUpTitles());
  }
  await closePopUp(user);
  throw new Error(`Nothing waiting is titled ${String(title)} (waiting: ${seen.join('; ') || 'nothing'})`);
}

async function openInPanel(user: UserEvent, panel: ReturnType<typeof within>, title: string | RegExp): Promise<void> {
  for (let i = 0; i < 12; i++) {
    const open = document.querySelector<HTMLElement>('.waiting-card .waiting-open');
    if (open && matches(title, open.dataset.title ?? '')) return;
    const row = panel.queryAllByRole('button', { name: /^Open: / }).find((b: HTMLElement) => matches(title, (b.getAttribute('aria-label') ?? '').slice('Open: '.length)));
    if (row) return void (await user.click(row));
    const more = panel.queryByRole('button', { name: /^\d+ more$/ });
    if (!more) break;
    await user.click(more);
  }
  throw new Error(`Nothing waiting is titled ${String(title)}`);
}

/**
 * True when nothing waiting is titled `title`, what "N more" and both pop-ups hold included (walked as `openWaiting`
 * walks them); any other failure is thrown, never read as "not waiting".
 */
export async function notWaiting(user: UserEvent, title: string | RegExp): Promise<boolean> {
  try {
    await openWaiting(user, title);
    return false;
  } catch (error) {
    if (error instanceof Error && /^Nothing waiting is titled/.test(error.message)) return true;
    throw error;
  }
}

/**
 * Opens a reminder card's line (S8b: each line its own item) and gives its card, the region named "Due": in a pop-up,
 * the one under that item's source line (a pop-up draws every item whole). Where nothing holds what waits (no place
 * page: the strip draws today's card), the strip's card.
 */
export async function openDue(user: UserEvent, title: string | RegExp) {
  const strip = screen.queryAllByRole('region', { name: 'Due' }).find((r) => !r.closest('.waiting-pop, .waiting-card'));
  if (strip) return within(strip);
  await openWaiting(user, title);
  const item = [...document.querySelectorAll<HTMLElement>('.waiting-pop__item')].find((el) => matches(title, el.dataset.title ?? ''));
  return within(item ? await within(item).findByRole('region', { name: 'Due' }) : await screen.findByRole('region', { name: 'Due' }));
}
