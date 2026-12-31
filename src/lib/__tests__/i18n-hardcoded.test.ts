/**
 * No English written straight into a page of the factory's own app: everything a person reads goes through t(), or it stays
 * English in Hindi and Gujarati. (31 December 2026: whole parts of Configuration, a line's machine settings and the WiFi
 * page's rescue boxes had been: i18n-coverage.test.ts only sees what is in t() already.)
 *
 * Read from the code itself: text between tags, and the words given to what shows them (title, label, placeholder, ...).
 * The staff console (/internal, components/internal, components/admin) is English only and is not looked at.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');
const SKIP = new Set(['__tests__', 'internal', 'admin', 'i18n', 'api']);
/** What shows the words it is given. */
const WORDS = new Set(['title', 'label', 'placeholder', 'description', 'subtitle', 'hint', 'detail', 'aria-label', 'alt', 'sub', 'centerLabel', 'emptyMessage', 'valueHint']);

/** The same in every language: names, units, addresses. */
const SAME = [/^FloorBeat( \w+)?$/, /^(CSV|PDF|PIN|SKU|QR|OEE|PPM|ROM|WiFi|GHz|kWh|rpm|mm|cm)$/, /^\S+@\S+$/, /^floorbeat\.in\S*( →)?$/];

/** Not for a factory's people to read, or said in all three languages at once. */
const LEFT_OUT = [
  /^app\/dashboard-app\/(alerts|factories)\//,                                 // our staff's: a factory's own people never get there
  /^components\/layout\/(internal-shell|sidebar)\.tsx$/,                        // the staff console's frame
  /^components\/recovery-screen\.tsx$/,                                         // it cannot know the language: it says it in each
  /^components\/factory\/configuration-(form|panel)\.tsx$/,                     // on no page (the test below keeps it so)
];

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { if (!SKIP.has(name)) files(path, out); } else if (/\.tsx$/.test(name) && !/\.test\./.test(name)) out.push(path);
  }
  return out;
}

/** English words written into a file's markup: [line, the words]. */
export function hardcoded(source: string, name = 'page.tsx'): [number, string][] {
  const tree = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: [number, string][] = [];
  const see = (node: ts.Node, text: string) => {
    const words = text.replace(/\s+/g, ' ').trim();
    if (!/[A-Za-z]{3,}/.test(words) || SAME.some((one) => one.test(words))) return;
    found.push([tree.getLineAndCharacterOfPosition(node.getStart()).line + 1, words]);
  };
  /** The words an expression can turn out to be: 'a', cond ? 'a' : 'b', `a ${n}`; not what a call of t() is given. */
  const says = (node: ts.Expression): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) see(node, node.text);
    else if (ts.isTemplateExpression(node)) see(node, [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(' '));
    else if (ts.isConditionalExpression(node)) { says(node.whenTrue); says(node.whenFalse); } else if (ts.isParenthesizedExpression(node)) says(node.expression);
    else if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(node.operatorToken.kind)) says(node.right);
  };
  const walk = (node: ts.Node) => {
    if (ts.isJsxText(node)) see(node, node.text);
    else if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) says(node.expression);
    else if (ts.isJsxAttribute(node) && WORDS.has(node.name.getText()) && node.initializer) {
      if (ts.isStringLiteral(node.initializer)) see(node, node.initializer.text);
      else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) says(node.initializer.expression);
    }
    ts.forEachChild(node, walk);
  };
  walk(tree);
  return found;
}

describe('no page of the factory\'s app has English written straight into it', () => {
  it('finds it where there is some', () => {
    expect(hardcoded(`const a = <p title="Saved settings">{t('Machine')} is <b>stopped</b> {open ? 'Hide it' : t('Show')}{n > 0 && \`\${n} saved\`}</p>;`).map(([, w]) => w)).toEqual(['Saved settings', 'stopped', 'Hide it', 'saved']);
    expect(hardcoded(`const a = <p className="text-sm font-medium" title={t('Saved settings')}>{t('Machine')} · 28 m/s — {name} FloorBeat</p>;`).map(([, w]) => w)).toEqual([]);
  });

  it('in none of them', () => {
    const all = files(SRC).filter((path) => !LEFT_OUT.some((one) => one.test(relative(SRC, path)))).flatMap((path) => hardcoded(readFileSync(path, 'utf8'), path).map(([line, words]) => `${relative(SRC, path)}:${line} "${words.slice(0, 90)}"`));
    expect(all, all.join('\n')).toEqual([]);
  });

  it('what is left out as shown nowhere is on no page', () => {
    const users = files(SRC).filter((path) => /from '@\/components\/factory\/configuration-panel'/.test(readFileSync(path, 'utf8')));
    expect(users.map((path) => relative(SRC, path))).toEqual([]);
  });
});
