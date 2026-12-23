// Source text and diffs with their comments left out, line for line, for scripts/layout-affected.mjs (#1576): words in
// a comment are on no screen. Tests: scripts/layout-affected.test.mjs.
import ts from 'typescript';

/** `text` with the characters of `ranges` made spaces, line ends kept, so line numbers stay true. */
function blank(text, ranges) {
  let out = '';
  let at = 0;
  for (const [from, to] of ranges) {
    if (from < at) continue;
    out += text.slice(at, from) + text.slice(from, to).replace(/[^\r\n]/g, ' ');
    at = to;
  }
  return out + text.slice(at);
}

/**
 * A source file's text with its comments made spaces, line for line. A TypeScript file is parsed, so `//` inside a
 * string or JSX text is not taken for a comment; a CSS file has only one comment form; any other file is left as is.
 */
export function withoutComments(text, file) {
  if (file.endsWith('.css')) return blank(text, [...text.matchAll(/\/\*[\s\S]*?\*\//g)].map((m) => [m.index, m.index + m[0].length]));
  if (!/\.[cm]?[jt]sx?$/.test(file)) return text;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const ranges = [];
  // What stands between two tokens is space or a comment; JSX text is a token, so its words stay.
  const visit = (node) => {
    if (ts.isJSDoc(node)) return;
    const children = node.getChildren(source);
    if (children.length > 0) children.forEach(visit);
    else if (node.kind !== ts.SyntaxKind.JsxText && node.getStart(source) > node.getFullStart()) ranges.push([node.getFullStart(), node.getStart(source)]);
  };
  visit(source);
  return blank(text, ranges);
}

/**
 * A `--unified=0` diff with the comments on its lines made spaces. A line alone does not say whether it stands inside
 * a comment, so each line is taken from its whole file: `read('old' | 'new', path)` gives that file's text.
 */
export function diffWithoutComments(diff, read) {
  const out = [];
  let paths = {};
  let texts = {};
  let left = { '-': 0, '+': 0 };
  let next = { '-': 0, '+': 0 };
  const lineOf = (sign) => {
    const side = sign === '-' ? 'old' : 'new';
    texts[side] ??= withoutComments(read(side, paths[side]), paths[side]).split('\n');
    return texts[side][next[sign]++ - 1] ?? '';
  };
  for (const raw of diff.split('\n')) {
    // git ends a header's path with a tab when the path holds a space; a line of code is replaced below.
    const line = /^(?:---|\+\+\+) /.test(raw) ? raw.replace(/\t$/, '') : raw;
    const sign = line[0];
    if (left[sign] > 0) {
      left[sign]--;
      out.push(sign + lineOf(sign));
      continue;
    }
    const hunk = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (hunk) {
      next = { '-': Number(hunk[1]), '+': Number(hunk[3]) };
      left = { '-': Number(hunk[2] ?? 1), '+': Number(hunk[4] ?? 1) };
    } else if (line.startsWith('diff --git ')) {
      paths = {};
      texts = {};
    } else if (line.startsWith('--- ')) paths.old = line.slice(4).replace(/^a\//, '');
    else if (line.startsWith('+++ ')) paths.new = line.slice(4).replace(/^b\//, '');
    out.push(line);
  }
  return out.join('\n');
}
