/**
 * The website files the app shares ('@/lib/…', through every import of theirs) load no npm package: Metro loads those
 * only from the app's own node_modules for them, so a package there (clsx, date-fns…) crashes the app at start, and tsc
 * cannot tell. Type-only imports are erased and fine. Walks every '@/' import of the app's own files.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

const APP_SRC = join(__dirname, '..');
const WEB_SRC = resolve(APP_SRC, '..', '..', 'src');

/** Value imports and re-exports: `import x from 'm'`, `import { a } from 'm'`, `export … from 'm'`, `import 'm'` (not `import type`). */
const FROM = /^\s*(?:import|export)\s+(?!type\b)[^;'"]*?\bfrom\s+['"]([^'"]+)['"]/gm;
const BARE = /^\s*import\s+['"]([^'"]+)['"]/gm;

function specifiers(source: string): string[] {
  return [...source.matchAll(FROM), ...source.matchAll(BARE)].map((m) => m[1]);
}

function resolveFile(base: string): string | null {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function appFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== '__tests__') appFiles(path, out);
    } else if (/\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

describe('shared website files', () => {
  it('reach no npm package from the app', () => {
    const seen = new Set<string>();
    const queue: Array<{ file: string; via: string }> = [];
    for (const file of appFiles(APP_SRC)) {
      for (const spec of specifiers(readFileSync(file, 'utf8'))) {
        if (!spec.startsWith('@/')) continue;
        const target = resolveFile(join(WEB_SRC, spec.slice(2)));
        if (target && !seen.has(target)) {
          seen.add(target);
          queue.push({ file: target, via: relative(APP_SRC, file) });
        }
      }
    }
    const packages: string[] = [];
    while (queue.length > 0) {
      const { file, via } = queue.shift()!;
      const here = relative(WEB_SRC, file);
      for (const spec of specifiers(readFileSync(file, 'utf8'))) {
        let target: string | null = null;
        if (spec.startsWith('@/')) target = resolveFile(join(WEB_SRC, spec.slice(2)));
        else if (spec.startsWith('.')) target = resolveFile(resolve(dirname(file), spec));
        else {
          packages.push(`src/${here} imports '${spec}' (reached from mobile/src/${via})`);
          continue;
        }
        if (target && !seen.has(target)) {
          seen.add(target);
          queue.push({ file: target, via });
        }
      }
    }
    expect(seen.size).toBeGreaterThan(10);
    expect(packages).toEqual([]);
  });
});
