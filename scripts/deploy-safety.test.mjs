// Guards what reaches the live site (code audit of 2026-12-02, findings 3, 4 and 14): the Vercel token never sits on
// a command line, every path carries the safety headers (no other site can show the app inside a frame, and the app
// loads only its own files and its own Supabase project, #1597 and #1645), and the component gallery is left out of a live build.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const dir = '.github/workflows'
const workflows = readdirSync(dir)
  .filter((f) => /\.ya?ml$/.test(f))
  .map((f) => [f, readFileSync(join(dir, f), 'utf8')])

// The headers every path is served with (#1597). The policy that names what the app may load is enforced (#1645): the
// browser blocks anything else. `ref` is the Supabase project's own name.
const everyPathHeaders = (ref) => ({
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    `img-src 'self' blob: https://${ref}.supabase.co`,
    "font-src 'self'",
    `connect-src 'self' https://${ref}.supabase.co wss://${ref}.supabase.co`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=63072000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
})

describe('the Vercel token', () => {
  // Purpose: the token is never on a command line (any process on a shared machine can read one while the deploy
  // runs); each Vercel deploy step gets it as VERCEL_TOKEN in its own environment, which the Vercel tool reads.
  it('reaches every Vercel deploy as VERCEL_TOKEN in the step’s own environment, never as --token', () => {
    let deploys = 0
    for (const [file, text] of workflows) {
      expect(text, file).not.toContain('--token')
      for (const step of text.split(/\n {6}- /).filter((s) => /vercel@[^\n]* deploy/.test(s))) {
        deploys += 1
        expect(step, file).not.toMatch(/vercel@[^\n]*\s-t[\s=]/)
        expect(step, file).toMatch(/^ {8}env:$/m)
        expect(step, file).toMatch(/^ {10}VERCEL_TOKEN: \$\{\{ secrets\.VERCEL_TOKEN \}\}$/m)
      }
    }
    // The preview (preview.yml) and the live site (check.yml).
    expect(deploys, 'fewer than two Vercel deploy steps found: has a workflow been re-indented? Steps are split on a newline and six spaces').toBeGreaterThanOrEqual(2)
  })
})

describe('the headers on every path', () => {
  // Purpose: the app's own connection asks only the addresses that the policy lets through: sign-in, the database, live
  // updates and the links to stored pictures. A new version of the Supabase library that moves one of them to another
  // address goes red here, before the browser blocks it.
  it('the policy lets through every address the Supabase connection uses', async () => {
    const { createDb } = await import('../src/core/supabase.ts')
    const asked = []
    const realFetch = globalThis.fetch
    globalThis.fetch = async (input) => {
      const url = String(input?.url ?? input)
      asked.push(url)
      const links = url.includes('/storage/') ? [{ path: 'heron', signedURL: '/object/sign/pictures/heron?token=invented', error: null }] : []
      return new Response(JSON.stringify(links), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    try {
      const db = createDb({ supabaseUrl: 'https://inventedproject.supabase.co', supabasePublishableKey: 'sb_publishable_invented123' })
      await db.from('campaigns').select('id')
      await db.auth.signInWithOtp({ email: 'wren@lantern.example' })
      const { data } = await db.storage.from('pictures').createSignedUrls(['heron'], 60)
      expect(asked.map((url) => new URL(url).pathname.split('/')[1]).sort()).toEqual(['auth', 'rest', 'storage'])
      const policy = everyPathHeaders('inventedproject')['Content-Security-Policy']
      const allowed = (directive) => policy.split('; ').find((part) => part.startsWith(`${directive} `)).split(' ')
      for (const url of [...asked, db.realtime.endpointURL()]) expect(allowed('connect-src')).toContain(new URL(url).origin)
      expect(new URL(db.realtime.endpointURL()).protocol).toBe('wss:')
      expect(allowed('img-src')).toContain(new URL(data[0].signedUrl).origin)
    } finally {
      globalThis.fetch = realFetch
    }
  })

  // Purpose: vercel.json holds the enforced policy, its ban on framing included, with "<ref>" where the Supabase
  // project's name goes, and the smaller safety headers, all on every path, and no report-only policy beside them.
  it('vercel.json sends the enforced policy and the safety headers on every path', () => {
    const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
    const everyPath = (config.headers ?? []).filter((entry) => entry.source === '/(.*)')
    expect(everyPath).toHaveLength(1)
    expect(Object.fromEntries(everyPath[0].headers.map(({ key, value }) => [key, value]))).toEqual(everyPathHeaders('<ref>'))
  })

  // Purpose: a --prebuilt deploy reads the packaged config, not vercel.json, so the packaging script carries the same
  // headers onto every path, with this build's own Supabase project in the policy, ahead of the files and the app's
  // fallback. A missing file under /assets/ ends at a 404 before that fallback, and only a found one is kept for good.
  it('the packaged deploy sends them on every path with its own project, and answers 404 for a missing asset', () => {
    const work = mkdtempSync(join(tmpdir(), 'vercel-output-'))
    try {
      mkdirSync(join(work, 'dist', 'assets'), { recursive: true })
      writeFileSync(join(work, 'dist', 'index.html'), '<!doctype html>')
      writeFileSync(join(work, 'dist', 'assets', 'app.js'), 'const u = "https://inventedproject.supabase.co"; const k = "sb_publishable_invented123";')
      execFileSync(process.execPath, [resolve('scripts/vercel-output.mjs'), 'https://inventedproject.supabase.co'], { cwd: work, stdio: 'pipe' })
      const { routes } = JSON.parse(readFileSync(join(work, '.vercel', 'output', 'config.json'), 'utf8'))
      expect(routes).toEqual([
        { src: '/(.*)', headers: everyPathHeaders('inventedproject'), continue: true },
        { handle: 'filesystem' },
        { src: '^/assets/(.*)$', status: 404 },
        { src: '/(.*)', dest: '/index.html' },
        { handle: 'hit' },
        { src: '^/assets/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
      ])
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  })

  // Purpose: a change of the policy, or of how a deploy is packaged, runs the picture check, which holds the check of
  // the packaged app under the policy; a script that no screen needs still skips it.
  it('a change of the policy alone runs the picture check', () => {
    const check = workflows.find(([file]) => file === 'check.yml')[1]
    const screens = new RegExp(/echo "\$screen_files" \| grep -qE '([^']+)'/.exec(check)[1])
    for (const file of ['vercel.json', 'scripts/vercel-output.mjs', 'scripts/packaged-app.mjs']) expect(file).toMatch(screens)
    expect('scripts/check-names.mjs').not.toMatch(screens)
  })

  // Purpose: the packaging script copies a header source straight into a route's pattern, which reads the same only
  // for "/(.*)", so it refuses any other source with a plain reason instead of shipping a wrong route.
  it('the packaging script refuses a header source other than "/(.*)"', () => {
    const work = mkdtempSync(join(tmpdir(), 'vercel-output-'))
    try {
      mkdirSync(join(work, 'dist', 'assets'), { recursive: true })
      mkdirSync(join(work, 'scripts'))
      writeFileSync(join(work, 'scripts', 'vercel-output.mjs'), readFileSync('scripts/vercel-output.mjs', 'utf8'))
      writeFileSync(
        join(work, 'vercel.json'),
        JSON.stringify({ headers: [{ source: '/lantern/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] }] }),
      )
      writeFileSync(join(work, 'dist', 'index.html'), '<!doctype html>')
      writeFileSync(join(work, 'dist', 'assets', 'app.js'), 'const u = "https://inventedproject.supabase.co"; const k = "sb_publishable_invented123";')
      let failure = ''
      try {
        execFileSync(process.execPath, [join(work, 'scripts', 'vercel-output.mjs'), 'https://inventedproject.supabase.co'], { cwd: work, stdio: 'pipe' })
      } catch (error) {
        failure = String(error.stderr)
      }
      expect(failure).toContain('/lantern/:path*')
      expect(failure).toContain('/(.*)')
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  })
})

describe('the component gallery', () => {
  // Purpose: a build makes the gallery page and the print trial only when BUILD_GALLERY=1 asks for them, so a build that
  // doesn't ask (the live site's) leaves both out.
  it('is built, with the print trial, only when BUILD_GALLERY=1 asks for it', async () => {
    const { buildPages } = await import('../src/buildPages.ts')
    expect(buildPages({})).toEqual({ main: 'index.html' })
    expect(buildPages({ BUILD_GALLERY: '0' })).toEqual({ main: 'index.html' })
    expect(buildPages({ BUILD_GALLERY: '1' })).toEqual({ main: 'index.html', gallery: 'gallery.html', printTrial: 'gallery-print.html' })
  })

  // Purpose: vite.config.ts builds the pages that choice names, not a fixed list with the gallery in it.
  it('vite.config.ts builds the pages that choice names', () => {
    const text = readFileSync('vite.config.ts', 'utf8')
    expect(text).toContain('input: buildPages(process.env)')
    expect(text).not.toContain("gallery: 'gallery.html'")
  })

  // Purpose: the preview's offline copy leaves out the gallery, the print trial and the trial's pictures, by the names
  // that the build gives them.
  it('stays out of the offline copy, with the print trial', () => {
    const text = readFileSync('vite.config.ts', 'utf8')
    expect(text).toContain("globIgnores: ['**/gallery*.html', '**/printTrial-*', '**/low-marsh-*']")
    expect(text).toContain('navigateFallbackDenylist: [/^\\/gallery/]')
  })

  // Purpose: the preview (on the test database) still asks for the gallery, and no other workflow does, so the live
  // site's build never has it.
  it('the preview build asks for it and no other workflow does', () => {
    for (const [file, text] of workflows) {
      if (file === 'preview.yml') expect(text).toMatch(/^ {10}BUILD_GALLERY: '1'\r?\n {8}run: npm run build$/m)
      else expect(text, file).not.toContain('BUILD_GALLERY')
    }
  })
})
