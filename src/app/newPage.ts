// The switch that opens a page being rebuilt beside today's: "?new=player" in the address, or "?new=player&new=pack" for
// two. Without it, today's page opens. The Player tab uses it (#1833, until #1850 removes it), then the Pack tab (#1873).
// "?new=divide" opens the new Divide from today's stash (#1882), until #1881's stash opens it.

/** Whether the address asks for the new page of this tab. */
export function newPageOn(page: 'player' | 'pack' | 'divide'): boolean {
  return new URLSearchParams(window.location.search).getAll('new').includes(page);
}
