// Packages the built app (dist/) for Vercel, after checking it points at the expected Supabase project.
// Used by the deploy jobs in .github/workflows/check.yml: GitHub builds the app with the settings passed in
// directly, so nothing depends on Vercel handing settings to an outside build (it doesn't: that once shipped
// a build with no database address). Usage: node scripts/vercel-output.mjs <expected Supabase URL>
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const expected = (process.argv[2] ?? '').trim().replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(expected)) {
  console.error('Refusing to package: no Supabase address was given for this build (is the GitHub variable or secret set?).');
  process.exit(1);
}
if (!existsSync('dist/index.html')) {
  console.error('Refusing to package: dist/ has no built app. Run npm run build first.');
  process.exit(1);
}

// The guard: the app's code must contain the expected address and a publishable key.
const code = readdirSync('dist/assets')
  .filter((name) => name.endsWith('.js'))
  .map((name) => readFileSync(`dist/assets/${name}`, 'utf8'))
  .join('\n');
if (!code.includes(expected)) {
  console.error(`Refusing to package: the built app doesn't point at ${new URL(expected).hostname}.`);
  process.exit(1);
}
if (!/sb_publishable_[A-Za-z0-9_-]{8,}/.test(code)) {
  console.error('Refusing to package: the built app has no Supabase publishable key.');
  process.exit(1);
}

// The response headers vercel.json sets. A ready-made (--prebuilt) deploy never reads vercel.json, so they're carried
// across here, each as a route that adds its headers and lets routing go on (code audit of 2026-12-02, finding 4: no
// other site may show the app in a frame). Only the source "/(.*)" reads the same as a route's pattern, so any other
// is refused rather than shipped as a wrong route.
const headerEntries = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers ?? [];
for (const { source } of headerEntries) {
  if (source !== '/(.*)') {
    console.error(`Refusing to package: vercel.json's header source "${source}" can't be carried across; only "/(.*)" reads the same as a route.`);
    process.exit(1);
  }
}
const headerRoutes = headerEntries.map(
  ({ source, headers }) => ({ src: source, headers: Object.fromEntries(headers.map(({ key, value }) => [key, value])), continue: true }),
);

// Vercel's ready-made format (Build Output API v3): the headers, the files, and "any path → index.html" like vercel.json.
rmSync('.vercel/output', { recursive: true, force: true });
mkdirSync('.vercel/output', { recursive: true });
cpSync('dist', '.vercel/output/static', { recursive: true });
writeFileSync(
  '.vercel/output/config.json',
  JSON.stringify(
    { version: 3, routes: [...headerRoutes, { handle: 'filesystem' }, { src: '/(.*)', dest: '/index.html' }] },
    null,
    2,
  ),
);
console.log(`Packaged for Vercel, pointing at ${new URL(expected).hostname}.`);
