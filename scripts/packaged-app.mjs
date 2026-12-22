// The app as it is deployed, on this computer, for tests/layout/securityPolicy.spec.ts (#1597): it builds the app with
// an invented Supabase address, packages it with scripts/vercel-output.mjs (the script the deploys run), and serves the
// package by its own config.json, so the check meets the headers, the 404s and the caching the package asks for.
// Two differences from a deploy, both on purpose:
//   * the Content-Security-Policy-Report-Only header is sent as Content-Security-Policy, so a refused load really fails;
//   * layout.html (the real screens on the stand-in database) is built beside the app, so signed-in screens can open.
// Everything is written to a temporary folder, removed by close().
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const SUPABASE = 'https://inventedproject.supabase.co';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

/**
 * What Vercel's routing answers for a path, for the few route fields the package uses (src, headers, continue, status,
 * dest, and the phases "filesystem" and "hit"). `isFile` says whether the package holds a path.
 */
export function answerFor(routes, path, isFile) {
  const phases = { start: [] };
  let phase = 'start';
  for (const route of routes) {
    if (route.handle) phases[(phase = route.handle)] = [];
    else phases[phase].push(route);
  }
  const headers = {};
  const walk = (name) => {
    for (const route of phases[name] ?? []) {
      if (!new RegExp(`^${route.src}$`).test(path)) continue;
      Object.assign(headers, route.headers);
      if (!route.continue) return route;
    }
    return undefined;
  };
  let end = walk('start');
  if (!end && !isFile(path)) end = walk('filesystem') ?? { status: 404 };
  if (end && !end.dest) return { status: end.status ?? 404, file: null, headers };
  const file = end?.dest ?? path;
  path = file;
  walk('hit');
  return { status: end?.status ?? 200, file, headers };
}

/** Builds, packages and serves the app; `url` is its address. */
export async function startPackagedApp() {
  const work = mkdtempSync(join(tmpdir(), 'packaged-app-'));
  try {
    // A process of its own: Playwright sets NODE_ENV to "test", which would build React's development version.
    const vite = pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href;
    const build = `const { build } = await import(${JSON.stringify(vite)});
      await build({ logLevel: 'error', build: { outDir: ${JSON.stringify(join(work, 'dist'))}, emptyOutDir: true, rollupOptions: { input: { layout: 'layout.html' } } } });`;
    const env = { ...process.env, NODE_ENV: 'production', VITE_SUPABASE_URL: SUPABASE, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_invented123' };
    await run(process.execPath, ['--input-type=module', '-e', build], { cwd: ROOT, env });
    await run(process.execPath, [join(ROOT, 'scripts/vercel-output.mjs'), SUPABASE], { cwd: work });
  } catch (error) {
    rmSync(work, { recursive: true, force: true });
    throw error;
  }

  const output = join(work, '.vercel/output');
  const { routes } = JSON.parse(readFileSync(join(output, 'config.json'), 'utf8'));
  const fileAt = (path) => join(output, 'static', path);
  const isFile = (path) => existsSync(fileAt(path)) && statSync(fileAt(path)).isFile();
  const server = createServer((request, response) => {
    // new URL() resolves any "..", so a path never leaves the package.
    const { pathname } = new URL(request.url, 'http://localhost');
    const { status, file, headers } = answerFor(routes, pathname, isFile);
    const { 'Content-Security-Policy': enforced, 'Content-Security-Policy-Report-Only': reported, ...others } = headers;
    const policies = [enforced, reported].filter(Boolean);
    if (policies.length) response.setHeader('Content-Security-Policy', policies);
    for (const [name, value] of Object.entries(others)) response.setHeader(name, value);
    if (file) response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    response.writeHead(status);
    response.end(file ? readFileSync(fileAt(file)) : 'Not found');
  });
  await new Promise((done) => server.listen(0, 'localhost', done));
  return {
    url: `http://localhost:${server.address().port}`,
    async close() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      rmSync(work, { recursive: true, force: true });
    },
  };
}
