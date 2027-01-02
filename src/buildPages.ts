/**
 * The pages `vite build` makes (vite.config.ts): the app, plus the component gallery (docs/06 "Gallery and screenshot
 * tests") and the print trial (docs/specs/print-sheets.md, PRS1) only when the build asks for them with BUILD_GALLERY=1,
 * as the preview deploy does. The live site's build doesn't ask, so the gallery and its stand-in database never ship
 * there (code audit of 2026-12-02, finding 14). The layout checks' page comes only with BUILD_LAYOUT=1, which
 * playwright.config.ts alone sets (#2866). The dev server (`npm run dev`) serves every page whatever this returns.
 */
export function buildPages(env: Record<string, string | undefined>): Record<string, string> {
  return {
    main: 'index.html',
    ...(env.BUILD_GALLERY === '1' ? { gallery: 'gallery.html', printTrial: 'gallery-print.html' } : {}),
    ...(env.BUILD_LAYOUT === '1' ? { layout: 'layout.html' } : {}),
  };
}
