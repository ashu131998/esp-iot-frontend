/**
 * The website files the app shares ('@/lib/…', the repo's src/) are loaded by the app's bundler, which can only load
 * packages installed in the app (mobile/node_modules). A shared file that imports another package (directly or through
 * the files it imports) typechecks but breaks the app at start ("Unable to resolve module clsx"), so this walks every
 * import from the app's own files into the website's and fails on such a package, or on browser and server code.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

const APP = resolve(__dirname, '..', '..');
const WEB_SRC = resolve(APP, '..', 'src');

/** Packages the website and the app both have; a shared file may import these. */
const ALLOWED_PACKAGES = new Set(['react', 'react-native', '@tanstack/react-query']);
/** Never in a shared file the app loads (browser/server code). */
const FORBIDDEN = /^(next(\/|$)|server-only|@\/lib\/(auth-context|csrf|api|server\/))/;

function appFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== '__tests__' && name !== 'node_modules') appFiles(path, out);
    } else if (/\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

/** The value imports of a file (type-only imports are dropped by the bundler). */
function imports(source: string): string[] {
  const out: string[] = [];
  const stripped = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of stripped.matchAll(/^\s*(import|export)\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    const clause = m[2].trim();
    if (/^type\s/.test(clause)) continue;
    // `import { type A, type B } from` is type-only too
    const named = /^\{([^}]*)\}$/.exec(clause);
    if (named && named[1].split(',').map((s) => s.trim()).filter(Boolean).every((s) => s.startsWith('type '))) continue;
    out.push(m[3]);
  }
  for (const m of stripped.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)) out.push(m[1]);
  return out;
}

function resolveWeb(spec: string, from: string): string | null {
  const base = spec.startsWith('@/') ? join(WEB_SRC, spec.slice(2)) : resolve(dirname(from), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

describe('the website files the app shares', () => {
  it('import no package the app lacks, and no browser or server code', () => {
    const problems: string[] = [];
    const seen = new Set<string>();
    const queue: Array<{ file: string; via: string }> = [];
    for (const file of appFiles(join(APP, 'src'))) {
      for (const spec of imports(readFileSync(file, 'utf8'))) {
        if (!spec.startsWith('@/')) continue;
        if (FORBIDDEN.test(spec)) problems.push(`${relative(APP, file)} imports ${spec}`);
        const target = resolveWeb(spec, file);
        if (!target) problems.push(`${relative(APP, file)}: cannot find ${spec}`);
        else queue.push({ file: target, via: relative(APP, file) });
      }
    }
    while (queue.length) {
      const { file, via } = queue.shift()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const rel = relative(WEB_SRC, file);
      for (const spec of imports(readFileSync(file, 'utf8'))) {
        if (spec.startsWith('@/') || spec.startsWith('.')) {
          if (FORBIDDEN.test(spec)) problems.push(`src/${rel} (from ${via}) imports ${spec}`);
          const target = resolveWeb(spec, file);
          if (target) queue.push({ file: target, via });
          continue;
        }
        const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        if (!ALLOWED_PACKAGES.has(pkg) && !existsSync(join(APP, 'node_modules', pkg))) {
          problems.push(`src/${rel} (from ${via}) imports the package ${pkg}, which the app does not have`);
        } else if (pkg === 'react' || pkg === 'react-native') {
          problems.push(`src/${rel} (from ${via}) imports ${pkg}: a shared file must be pure`);
        }
      }
    }
    expect(seen.size).toBeGreaterThan(5);
    expect(problems).toEqual([]);
  });
});
