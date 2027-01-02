// The port of the layout checks' own server (playwright.config.ts). Locally Playwright reuses whatever server already
// answers on the port, so two worktrees on one computer sharing a port would test each other's code (retro of loop 7b,
// carrier-load). Each folder takes its own port from a hash of its path; LAYOUT_PORT overrides; CI keeps 5180.
// Two folders can still hash to the same port (about 1 in 500 for any two): if two worktrees' layout runs ever test
// each other's code, set LAYOUT_PORT in one of them to a free port. A LAYOUT_PORT that isn't a port (a whole number
// from 1 to 65535, e.g. a typo) is ignored, so the run takes the port it would have had without it (#434).

export const CI_PORT = 5180;
export const LOCAL_PORT_FIRST = 5200;
export const LOCAL_PORT_COUNT = 500; // 5200 to 5699

// FNV-1a, 32 bits: the same path always gives the same number, and nearby paths spread apart.
function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export function layoutPort(env: Record<string, string | undefined>, folder: string): number {
  const chosen = (env.LAYOUT_PORT ?? '').trim();
  if (/^\d{1,5}$/.test(chosen) && Number(chosen) >= 1 && Number(chosen) <= 65535) return Number(chosen);
  if (env.CI) return CI_PORT;
  return LOCAL_PORT_FIRST + (hashText(folder) % LOCAL_PORT_COUNT);
}

/** True where the layout pages are built once and served as a few files: in CI, or with LAYOUT_BUILT=1 (#2866). */
export const layoutBuilt = (env: Record<string, string | undefined>): boolean => !!env.CI || env.LAYOUT_BUILT === '1';

/** The port that serves each source file on its own: a server of its own beside the built pages, else the same one. */
export const sourcePort = (env: Record<string, string | undefined>, folder: string): number =>
  layoutPort(env, folder) + (layoutBuilt(env) ? 1000 : 0);
