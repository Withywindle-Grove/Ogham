// Guards what reaches the live site (code audit of 2026-12-02, findings 3, 4 and 14): the Vercel token never sits on
// a command line, no other site can show the app inside a frame, and the component gallery is left out of a live build.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const dir = '.github/workflows'
const workflows = readdirSync(dir)
  .filter((f) => /\.ya?ml$/.test(f))
  .map((f) => [f, readFileSync(join(dir, f), 'utf8')])

// The two headers that stop another site framing the app, and nothing else (a wider policy is its own decision).
const NO_FRAMING = { 'Content-Security-Policy': "frame-ancestors 'none'", 'X-Frame-Options': 'DENY' }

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

describe('framing by another site', () => {
  // Purpose: vercel.json tells every path to refuse being shown inside another site's frame, with both headers.
  it('vercel.json sends both no-framing headers on every path', () => {
    const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
    const everyPath = (config.headers ?? []).filter((entry) => entry.source === '/(.*)')
    expect(everyPath).toHaveLength(1)
    expect(Object.fromEntries(everyPath[0].headers.map(({ key, value }) => [key, value]))).toEqual(NO_FRAMING)
  })

  // Purpose: a --prebuilt deploy reads the packaged config, not vercel.json, so the packaging script carries the same
  // two headers onto every path, ahead of the files and the app's fallback.
  it('the packaged deploy sends them on every path, before the files and the app’s fallback', () => {
    const work = mkdtempSync(join(tmpdir(), 'vercel-output-'))
    try {
      mkdirSync(join(work, 'dist', 'assets'), { recursive: true })
      writeFileSync(join(work, 'dist', 'index.html'), '<!doctype html>')
      writeFileSync(join(work, 'dist', 'assets', 'app.js'), 'const u = "https://inventedproject.supabase.co"; const k = "sb_publishable_invented123";')
      execFileSync(process.execPath, [resolve('scripts/vercel-output.mjs'), 'https://inventedproject.supabase.co'], { cwd: work, stdio: 'pipe' })
      const { routes } = JSON.parse(readFileSync(join(work, '.vercel', 'output', 'config.json'), 'utf8'))
      expect(routes).toEqual([
        { src: '/(.*)', headers: NO_FRAMING, continue: true },
        { handle: 'filesystem' },
        { src: '/(.*)', dest: '/index.html' },
      ])
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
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
  // Purpose: a build makes the gallery page only when BUILD_GALLERY=1 asks for it, so a build that doesn't ask (the
  // live site's) leaves it out.
  it('is built only when BUILD_GALLERY=1 asks for it', async () => {
    const { buildPages } = await import('../src/buildPages.ts')
    expect(buildPages({})).toEqual({ main: 'index.html' })
    expect(buildPages({ BUILD_GALLERY: '0' })).toEqual({ main: 'index.html' })
    expect(buildPages({ BUILD_GALLERY: '1' })).toEqual({ main: 'index.html', gallery: 'gallery.html' })
  })

  // Purpose: vite.config.ts builds the pages that choice names, not a fixed list with the gallery in it.
  it('vite.config.ts builds the pages that choice names', () => {
    const text = readFileSync('vite.config.ts', 'utf8')
    expect(text).toContain('input: buildPages(process.env)')
    expect(text).not.toContain("gallery: 'gallery.html'")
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
