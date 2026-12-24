/**
 * The pages `vite build` makes (vite.config.ts): the app, plus the component gallery (docs/06 "Gallery and screenshot
 * tests") and the print trial (docs/specs/print-sheets.md, PRS1) only when the build asks for them with BUILD_GALLERY=1,
 * as the preview deploy does. The live site's build doesn't ask, so the gallery and its stand-in database never ship
 * there (code audit of 2026-12-02, finding 14). The dev server (`npm run dev`, and the layout checks, which run on it)
 * serves both pages whatever this returns.
 */
export function buildPages(env: Record<string, string | undefined>): Record<string, string> {
  return env.BUILD_GALLERY === '1' ? { main: 'index.html', gallery: 'gallery.html', printTrial: 'gallery-print.html' } : { main: 'index.html' };
}
