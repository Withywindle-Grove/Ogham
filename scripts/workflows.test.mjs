// Guards the GitHub workflow files against a YAML slip that makes a whole file invalid (2026-11-02: preview.yml's
// one-line `run:` held "Preview (test database): <url>", so GitHub rejected the file and no preview ever ran).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const dir = '.github/workflows'
const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))

// A one-line value (not a | or > block, not quoted) that contains ": " is a YAML error.
export function badOneLiners(text) {
  const bad = []
  text.split('\n').forEach((line, i) => {
    const m = /^\s*(?:-\s+)?run:\s+(.*)$/.exec(line)
    if (!m) return
    const value = m[1].trim()
    if (/^[|>]/.test(value) || /^['"]/.test(value)) return
    if (/: /.test(value) || value.endsWith(':')) bad.push(i + 1)
  })
  return bad
}

// The jobs whose own `if:` (at the job's level, with any lines it continues on) reads `matrix.`.
export function jobIfsReadingMatrix(text) {
  const bad = []
  let job = null
  let inIf = false
  for (const line of text.split('\n')) {
    const jobMatch = /^ {2}([\w-]+):\s*$/.exec(line)
    if (jobMatch) {
      job = jobMatch[1]
      inIf = false
      continue
    }
    if (/^ {4}if:/.test(line)) inIf = true
    else if (/^ {0,4}\S/.test(line)) inIf = false
    if (inIf && job && line.includes('matrix.') && !bad.includes(job)) bad.push(job)
  }
  return bad
}

// The `uses:` lines not pinned to a full commit SHA with the release in a comment ("owner/action@<40 hex> # v1.2.3").
// Dependabot reads that comment and updates it with the SHA.
export function looseActions(text) {
  return text
    .split('\n')
    .flatMap((line) => /^\s*(?:-\s+)?uses:\s+(.*)$/.exec(line)?.[1] ?? [])
    .filter((value) => !/^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(value.trim()))
}

// The jobs, once for each of their checkouts that leaves the token in .git/config (no `persist-credentials: false`).
export function checkoutsKeepingToken(text) {
  const jobs = text.slice(text.indexOf('\njobs:\n')).split(/\n {2}(?=[\w-]+:\n)/).slice(1)
  return jobs.flatMap((job) =>
    job
      .split(/\n {6}- /)
      .filter((step) => /(^|\n)\s*uses: actions\/checkout@/.test(step) && !/\n {10}persist-credentials: false(\n|$)/.test(step))
      .map(() => job.slice(0, job.indexOf(':'))),
  )
}

const RESET_ORIGIN = 'git remote set-url origin "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git"'

// The jobs, once for each Claude step whose next step does not always put origin's address back without the token
// (#1620: anthropics/claude-code-action writes the job's token into it).
export function claudeStepsKeepingToken(text) {
  const jobs = text.slice(text.indexOf('\njobs:\n')).split(/\n {2}(?=[\w-]+:\n)/).slice(1)
  return jobs.flatMap((job) => {
    const steps = job.split(/\n {6}- /)
    return steps
      .filter((step, i) => {
        if (!/(^|\n)\s*uses: anthropics\/claude-code-action@/.test(step)) return false
        const next = steps[i + 1] ?? ''
        return !(next.includes('\n        if: always()\n') && next.includes(`\n        run: ${RESET_ORIGIN}`))
      })
      .map(() => job.slice(0, job.indexOf(':')))
  })
}

describe('the pipeline holds its secrets tightly (#1598)', () => {
  const read = (f) => readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n')
  const sha = 'a'.repeat(40)

  // Purpose: a tag can be moved to other code after we chose it, so an action named by tag or branch, or by a SHA with
  // no release beside it, is caught.
  it('an action not pinned to a commit with its release beside it is caught', () => {
    const uses = (value) => looseActions(`    steps:\n      - uses: ${value}\n`)
    expect(uses(`invented/lantern@${sha} # v1.2.3`)).toEqual([])
    expect(uses('invented/lantern@v1')).toEqual(['invented/lantern@v1'])
    expect(uses(`invented/lantern@${sha}`)).toHaveLength(1)
    expect(uses(`invented/lantern@${sha.slice(1)} # v1.2.3`)).toHaveLength(1)
    expect(looseActions('      - name: Light\n        uses: invented/lantern@main\n')).toEqual(['invented/lantern@main'])
  })

  // Purpose: no workflow runs an action whose code can change without a commit here.
  it.each(files)('%s pins every action to a full commit SHA, with its release in a comment', (f) => {
    expect(read(f)).toContain('uses: ')
    expect(looseActions(read(f))).toEqual([])
  })

  // Purpose: a job that names no permissions of its own gets a token that can only read the code.
  it.each(['check.yml', 'review.yml', 'changelog-draft.yml'])('%s gives its jobs a read-only token unless one asks for more', (f) => {
    const top = read(f).slice(0, read(f).indexOf('\njobs:\n') + 1)
    expect(top).toMatch(/\npermissions:\n {2}contents: read\n(?! )/)
  })

  // Purpose: a checkout that would leave the token where any later step can read it is caught, and the job is named.
  it('a checkout that keeps the token is caught', () => {
    const job = (name, rest) => `  ${name}:\n    steps:\n      - uses: actions/checkout@${sha} # v7.0.1\n${rest}`
    const off = '        with:\n          persist-credentials: false\n'
    expect(checkoutsKeepingToken(`on: push\njobs:\n${job('fen', off)}${job('bog', '      - run: npm ci\n')}`)).toEqual(['bog'])
    expect(checkoutsKeepingToken(`on: push\njobs:\n${job('fen', off + job('x', '').split('steps:\n')[1])}`)).toEqual(['fen'])
  })

  // Purpose: no checkout keeps the token, with no exception (#1620).
  it.each(files)('%s leaves the token in no checkout', (f) => {
    expect(checkoutsKeepingToken(read(f))).toEqual([])
  })

  // Purpose: the Claude action writes the token into origin's address, so a job whose very next step does not take it
  // out, whatever the action's result, is caught.
  it('a Claude step whose next step leaves the token in the address is caught', () => {
    const claude = `      - name: Read\n        uses: anthropics/claude-code-action@${sha} # v1.2.3\n        with:\n          prompt: x\n`
    const reset = `      - name: Reset\n        if: always()\n        run: ${RESET_ORIGIN}\n`
    const job = (steps) => claudeStepsKeepingToken(`on: push\njobs:\n  bog:\n    steps:\n${steps}`)
    expect(job(claude + reset)).toEqual([])
    expect(job(claude)).toEqual(['bog'])
    expect(job(`${claude}      - run: npm ci\n${reset}`)).toEqual(['bog'])
    expect(job(claude + reset.replace('        if: always()\n', ''))).toEqual(['bog'])
  })

  // Purpose: after Claude has run, no later step finds the token in .git/config.
  it.each(files)("%s takes the token out of origin's address right after each Claude step", (f) => {
    expect(claudeStepsKeepingToken(read(f))).toEqual([])
  })

  const pushLines = (text) => text.split('\n').filter((line) => !/^\s*#/.test(line) && /\bgit\b.*\spush(?:\s|$)/.test(line))
  // Purpose: `pushLines` sees every form of a push, a bare one included.
  it('a git push in any form is found, and a comment that names one is not', () => {
    expect(pushLines('  git push\n  # git push\n  git -c a=b push origin fen\n  git config push.default simple')).toHaveLength(2)
  })

  // Purpose: a push carries its token as a header on that one command, so nothing has to keep it.
  it.each(files)('%s pushes only with a one-off header', (f) => {
    const pushes = pushLines(read(f))
    expect(pushes.filter((line) => !line.includes('.extraheader=AUTHORIZATION: basic $auth" push origin '))).toEqual([])
    expect(pushes).toHaveLength(f === 'check.yml' || f === 'changelog-draft.yml' ? 1 : 0)
  })

  // Purpose: the live deploy alone runs in the `production` environment (its token reaches only that job, and only from
  // main once the environment is limited to main), and the preview's deploy alone runs in `preview` (its token waits for
  // Francis's approval of each build once he is that environment's reviewer).
  it('only deploy-production runs in the production environment, and only deploy-preview in the preview one', () => {
    const jobFrom = (f, name) => read(f).split(`\n  ${name}:\n`)[1].split(/\n {2}[\w-]+:\n/)[0]
    expect(jobFrom('check.yml', 'deploy-production')).toMatch(/\n {4}environment: production\n/)
    expect(jobFrom('preview.yml', 'deploy-preview')).toMatch(/\n {4}environment: preview\n/)
    const named = files.flatMap((f) => (read(f).match(/^ +environment:.*$/gm) ?? []).map((line) => `${f}: ${line.trim()}`))
    expect(named).toEqual(expect.arrayContaining(['check.yml: environment: production', 'preview.yml: environment: preview']))
    expect(named).toHaveLength(2)
  })
})

describe('workflow files', () => {
  it('a one-line run command with ": " in it is caught', () => {
    expect(badOneLiners('    steps:\n      - run: echo "a: b"\n')).toEqual([2])
    expect(badOneLiners('      - run: |\n          echo "a: b"\n')).toEqual([])
  })

  it.each(files)('%s has no one-line run command that breaks YAML', (f) => {
    expect(badOneLiners(readFileSync(join(dir, f), 'utf8'))).toEqual([])
  })

  // 2026-11-02: review.yml passed --json-schema and read structured_output; it never arrived, so no review was posted
  // and the real error stayed hidden. A workflow may use --json-schema only if it also reads structured_output.
  it.each(files)('%s uses --json-schema only together with structured_output', (f) => {
    const text = readFileSync(join(dir, f), 'utf8')
    if (text.includes('--json-schema')) expect(text).toContain('structured_output')
  })

  // retro-3 (2026-11-27): 6 of 196 database shards on GitHub's machines failed to bind 54322, most likely because an
  // outgoing download had been given it as its own port. The shards reserve the Supabase ports before anything
  // downloads, and retry the start only when the port is what failed.
  it("check.yml's database shards reserve the Supabase ports before any download, and retry only a held port", () => {
    const text = readFileSync(join(dir, 'check.yml'), 'utf8')
    const job = text.slice(text.indexOf('  database-shard:'), text.indexOf('\n  database:'))
    const reserve = job.indexOf('net.ipv4.ip_local_reserved_ports=54320-54329')
    expect(reserve).toBeGreaterThan(-1)
    expect(reserve).toBeLessThan(job.indexOf('actions/checkout'))
    expect(job).toContain("if: runner.environment == 'github-hosted'")
    expect(job).toContain("ss -Htan 'sport = :54322'")
    expect(job).toContain("grep -q 'address already in use'")
    expect(job).toContain('for attempt in 1 2 3')
  })

  // Purpose: a job-level `if:` that reads the matrix makes the whole workflow invalid, so GitHub starts no job at all
  // (ticket #722: run 47730192091 failed with 0 jobs). The matrix exists only inside a job's steps.
  it('a job-level if that reads the matrix is caught', () => {
    const yml = "jobs:\n  a:\n    if: >-\n      x == 'run'\n      && matrix.shard == 1\n    steps:\n      - if: matrix.shard == 1\n"
    expect(jobIfsReadingMatrix(yml)).toEqual(['a'])
    expect(jobIfsReadingMatrix("jobs:\n  a:\n    if: x == 'run'\n    steps:\n      - if: matrix.shard == 1\n")).toEqual([])
  })

  it.each(files)('%s has no job-level if that reads the matrix', (f) => {
    expect(jobIfsReadingMatrix(readFileSync(join(dir, f), 'utf8'))).toEqual([])
  })

  it('review.yml posts the plain-text result read from the execution file', () => {
    const text = readFileSync(join(dir, 'review.yml'), 'utf8')
    expect(text).not.toContain('--json-schema')
    expect(text).toContain('steps.review.outputs.execution_file')
    expect(text).toContain('result: ${{ steps.text.outputs.body }}')
  })

  // 2026-11-02: the review runs once per pull request, not on every push, so a busy day can't use up the $40 cap;
  // the "review" label asks for it again.
  it('review.yml runs once per pull request and again only on the review label', () => {
    const text = readFileSync(join(dir, 'review.yml'), 'utf8')
    const types = /types:\s*\[([^\]]*)\]/.exec(text)?.[1] ?? ''
    expect(types).not.toContain('synchronize')
    expect(types).toContain('labeled')
    expect(text).toContain("github.event.label.name == 'review'")
  })

  // Retro of the kindred abilities line, finding 3: the undraft or open of a pull request that carries the "ready"
  // label starts no paid review. Retro of fixes loop 2, finding 2 (choice B): adding "ready" starts one, drafts
  // included, so the spec's pull request is read once before sitting C. Both jobs that start it hold both rules.
  it('review.yml reviews once when ready is added, and not at the undraft of a ready pull request', () => {
    const text = readFileSync(join(dir, 'review.yml'), 'utf8')
    const onReady = "(github.event.action == 'labeled' && github.event.label.name == 'ready')"
    const skip = "github.event.action != 'labeled' && !contains(github.event.pull_request.labels.*.name, 'ready')"
    for (const job of ['pick', 'review']) {
      const block = (new RegExp(`\\n  ${job}:\\n[\\s\\S]*?\\n    runs-on:`).exec(text)?.[0] ?? '').replace(/\s+/g, ' ')
      expect(block).toContain(onReady)
      expect(block).toContain(skip)
      // The ready review needs no undraft: the spec's pull request stays a draft until its merge.
      expect(block).not.toMatch(/^[^(]*github\.event\.pull_request\.draft == false &&/)
    }
    expect(text).toContain("github.event.label.name == 'ready') && 'run' || 'skip'")
  })
})
