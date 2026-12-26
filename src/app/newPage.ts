// The switch that opens a page being rebuilt beside today's: "?new=pack" in the address. Without it, today's page opens.
// The Pack tab uses it (#1873).

/** Whether the address asks for the new page of this tab. */
export function newPageOn(page: 'pack'): boolean {
  return new URLSearchParams(window.location.search).getAll('new').includes(page);
}
