// Tests for the layout seam's frame check (scripts/layout-frames.mjs; retro of Magic 9b, finding 4). Purposes, in plain words:
//   1. A frame on a spec's layout-suite seam line that no layout spec names fails, naming the spec and the id; one a
//      layout spec names (in a picture name or any string) passes.
//   2. The short forms a seam line writes after a full id ("84-R1, R2, R4b", "N1 to N3") are read as that page's frames.
//   3. Only the seam line that names the layout suite is read: other seams, the "Seams" agreement line and the status
//      line are not; a paragraph seam reads on to its blank line, a bullet seam is its bullet alone.
//   4. A `frames: no-layout <id> <reason>` line in the spec lets that frame pass; one with no reason does not.
//   5. An id whose page number has no mockup page is not a frame; a section's id passes when a frame under it is named.
//   6. check:quick reads the changed specs that exist, and the spec named after the branch (an integration branch).
//   7. check:quick lists the gaps of a changed spec and fails only on the branch's own spec (a spec is often changed
//      before its layout checks are written).
import { describe, expect, it } from 'vitest';
import { checkSpec, noLayoutIds, quickRun, run, seamFrameIds, seamText, specsFor } from './layout-frames.mjs';

const pages = new Set(['84', '57']);
const tests = [
  { path: 'tests/layout/magic-bento.spec.ts', text: "test('84-R1 bento', ...); shot(`test-results/layout-screens/84-R4b-lists-${scheme}.png`); // 84-N2" },
  { path: 'tests/layout/rules.spec.ts', text: "await page.goto('/'); test('57-1 the open chapter')" },
];

function check(text) {
  const errors = [];
  const code = run([{ label: 'docs/specs/magic.md', text }], { pages, tests, log: () => {}, error: (line) => errors.push(line), github: false });
  return { code, errors };
}

describe('the layout seam frame check', () => {
  // Purpose 1.
  it('fails on a seam frame no layout spec names, naming the spec and the id, and passes a named one', () => {
    const { code, errors } = check('- **Seam C, the layout suite** (WebKit): 84-R1 and 84-R3 at 1180 and 375 px.');
    expect(code).toBe(1);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/docs\/specs\/magic\.md: frame 84-R3 is on the layout suite's seam line/);
    expect(errors[0]).toMatch(/frames: no-layout 84-R3 <reason>/);
    expect(check('- **Seam C, the layout suite** (WebKit): 84-R1 and 84-R4b.').code).toBe(0);
  });

  it('does not take a longer id for a shorter one: 84-R4b does not name 84-R4', () => {
    expect(check('- **Seam C, the layout suite**: 84-R4.').code).toBe(1);
  });

  // Purpose 2.
  it('reads the short forms after a full id, and fills a range', () => {
    const line = '- **Seam C, the layout suite** (WebKit): 84-C1, C2, D1, N1 to N3 and P2; and 84-R1, R4b and RP1.';
    expect(seamFrameIds(line)).toEqual(['84-C1', '84-C2', '84-D1', '84-N1', '84-N2', '84-N3', '84-P2', '84-R1', '84-R4b', '84-RP1']);
    expect(seamFrameIds('74-C1 to 74-C3, 74-P7')).toEqual(['74-C1', '74-C2', '74-C3', '74-P7']);
  });

  it('reads no short form that stands alone or follows a plain word', () => {
    expect(seamFrameIds('At 1180 px, R2 and C3 are drawn, then 84-A1 with its 44 px targets, Cast 88 × 55')).toEqual(['84-A1']);
  });

  // Purpose 3.
  it('reads only the seam that names the layout suite', () => {
    const spec = [
      'status: written; the layout suite holds 84-Q9.',
      '- **Seam B, the drawn screens** (Testing Library): 84-Q8.',
      '- **Seam C, the layout suite** (WebKit): 84-R1.',
      '- **Seam B, the bento**: 84-Q7.',
      '**Seams** (agreed): A, B, C the real-browser layout suite; 84-Q6.',
    ].join('\n');
    expect(seamText(spec)).toBe('- **Seam C, the layout suite** (WebKit): 84-R1.');
    expect(check(spec).code).toBe(0);
  });

  it('reads a seam whose bold names the real browser and whose words name the layout suite', () => {
    expect(seamText('- **Seam C, the real browser** (WebKit layout suite): 84-H1.')).toMatch(/84-H1/);
  });

  it('reads a paragraph seam on to its blank line', () => {
    const spec = ['**Seam 3: the real-browser layout suite** (`tests/layout/`).', '- At 1180: 57-1 and 57-4.', '', '## Out of Scope', '- 57-9.'].join('\n');
    expect(seamFrameIds(seamText(spec))).toEqual(['57-1', '57-4']);
    expect(check(spec).errors.join('\n')).toMatch(/frame 57-4/);
    expect(check(spec).errors.join('\n')).not.toMatch(/57-9/);
  });

  // Review of PR 1482, finding 2: newer specs write "layout checks", and older ones a "Real browser" or "Layout checks" lead.
  it('reads a seam that names the layout checks, and a Real browser or Layout checks lead', () => {
    expect(seamText('- **Seam 3, layout checks** (Playwright, real browser): 84-H1.')).toMatch(/84-H1/);
    expect(seamText('**Real browser** (layout checks, WebKit): 84-H2.')).toMatch(/84-H2/);
    expect(seamText('**Layout checks** (tests/layout): 84-H3.')).toMatch(/84-H3/);
    expect(seamText('**Seams** (agreed): C the real-browser layout checks; 84-H4.')).toBe('');
  });

  it('passes a spec with no layout seam', () => {
    expect(check('# A tooling spec\n\n- **Seam A, the pure readers**: 84-R3.').code).toBe(0);
  });

  // Purpose 4.
  it('lets a frame on a no-layout line pass, but not one with no reason', () => {
    const seam = '- **Seam C, the layout suite**: 84-R1 and 84-R3.';
    expect(check(`${seam}\nframes: no-layout 84-R3 drawn only in the gallery`).code).toBe(0);
    expect(check(`${seam}\nframes: no-layout 84-R3`).code).toBe(1);
    // Review of PR 1482, finding 1: the next line's first word is not a reason.
    expect(check(`${seam}\nframes: no-layout 84-R3\n\n## Out of Scope`).code).toBe(1);
    expect(noLayoutIds('`frames: no-layout 84-R3 the gallery draws it`')).toEqual(new Set(['84-R3']));
  });

  // Purpose 6.
  it('reads the changed specs, and the spec named after the branch', () => {
    const exists = (path) => ['docs/specs/magic-9b.md', 'docs/specs/other.md'].includes(path);
    expect(specsFor(['docs/specs/other.md', 'docs/specs/gone.md', 'src/a.ts'], 'magic-9b', exists)).toEqual(['docs/specs/other.md', 'docs/specs/magic-9b.md']);
    expect(specsFor(['src/a.ts'], 'claude/fix-x', exists)).toEqual([]);
  });

  // Purpose 5.
  it('skips an id with no mockup page, and passes a section whose frame is named', () => {
    expect(checkSpec('- **Seam C, the layout suite**: 99-A1, 84-N and 84-Q.', { pages, tests })).toEqual(['84-Q']);
  });

  // Purpose 7 (review of PR 1482, finding 3).
  it('lists a changed spec\'s gaps without failing, and fails on the branch\'s own spec', () => {
    const text = '- **Seam C, the layout suite**: 84-R3.';
    const errors = [];
    const logs = [];
    const opts = { pages, tests, log: (line) => logs.push(line), error: (line) => errors.push(line), github: false };
    expect(quickRun([{ label: 'docs/specs/other.md', text }], 'docs/specs/magic-9b.md', opts)).toBe(0);
    expect(logs.join('\n')).toMatch(/docs\/specs\/other\.md: frame 84-R3/);
    expect(quickRun([{ label: 'docs/specs/magic-9b.md', text }], 'docs/specs/magic-9b.md', opts)).toBe(1);
    expect(errors.join('\n')).toMatch(/docs\/specs\/magic-9b\.md: frame 84-R3/);
  });

  it('says when a spec has no layout seam to read', () => {
    const logs = [];
    run([{ label: 'docs/specs/tooling.md', text: '# Tooling' }], { pages, tests, log: (line) => logs.push(line), error: () => {}, github: false });
    expect(logs.join('\n')).toMatch(/docs\/specs\/tooling\.md: no layout seam found/);
  });
});
