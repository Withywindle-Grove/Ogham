// The port of the layout checks' own server (playwright.config.ts). Locally Playwright reuses whatever server already
// answers on the port, so two worktrees on one computer sharing a port would test each other's code (retro of loop 7b,
// carrier-load). Each folder takes its own port from a hash of its path; LAYOUT_PORT overrides; CI keeps 5180.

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
  if (env.LAYOUT_PORT) return Number(env.LAYOUT_PORT);
  if (env.CI) return CI_PORT;
  return LOCAL_PORT_FIRST + (hashText(folder) % LOCAL_PORT_COUNT);
}
