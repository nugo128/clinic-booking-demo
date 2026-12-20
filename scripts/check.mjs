// Static checks for src/: every file parses, import layering (ARCHITECTURE §3), no cycles, size and style limits.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const src = join(root, 'src');
const errors = [];
const fail = (msg) => errors.push(msg);

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const files = walk(src).filter((f) => f.endsWith('.js'));
const cssFiles = walk(join(root, 'styles')).filter((f) => f.endsWith('.css'));
const rel = (f) => relative(src, f).split(sep).join('/');

/** Remove comments and string contents so greps only see code. */
function stripCode(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, "''");
}

const LAYERS = ['core', 'domain', 'platform', 'state', 'ui', 'app'];
const layerOf = (r) => (r.includes('/') ? r.split('/')[0] : 'main');
const UI_RANK = (r) => {
  if (!r.startsWith('ui/')) return null;
  if (r === 'ui/dom.js' || r === 'ui/icons.js') return 0;
  if (r === 'ui/theme.js' || r.startsWith('ui/components/')) return 1;
  if (r.startsWith('ui/overlays/')) return 2;
  if (r.startsWith('ui/views/')) return 3;
  if (r === 'ui/render.js') return 4;
  return 9;
};
const ALLOWED = {
  core: ['core'],
  domain: ['core', 'domain'],
  platform: ['core', 'platform'],
  state: ['core', 'domain', 'platform', 'state'],
  ui: ['core', 'domain', 'platform', 'state', 'ui'],
  app: ['core', 'domain', 'platform', 'state', 'ui', 'app'],
  main: ['core', 'domain', 'platform', 'state', 'ui', 'app']
};
const FORBIDDEN_GLOBALS = /\b(document|window|location|localStorage|navigator|setTimeout)\b/;

const graph = new Map();
for (const file of files) {
  const r = rel(file);
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  if (lines > 350 && !(r === 'main.js' && process.argv.includes('--migrating'))) fail(`${r}: ${lines} lines (limit 350)`);
  if (r.endsWith('/index.js') || r === 'index.js') fail(`${r}: barrel index.js files are not allowed`);
  const parse = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (parse.status !== 0) fail(`${r}: does not parse\n${parse.stderr}`);
  const code = stripCode(text);
  if (/\bexport\s+default\b/.test(code)) fail(`${r}: default export (named exports only)`);
  if (/^\s*'use strict'/m.test(text)) fail(`${r}: 'use strict' is redundant in modules`);
  const layer = layerOf(r);
  if ((layer === 'core' || layer === 'domain') && FORBIDDEN_GLOBALS.test(code)) {
    fail(`${r}: ${layer} must not touch browser globals (${code.match(FORBIDDEN_GLOBALS)[0]})`);
  }
  const deps = [];
  for (const m of text.matchAll(/^\s*import\s[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
    const spec = m[1];
    if (!spec.startsWith('.')) { fail(`${r}: bare import "${spec}" (zero dependencies)`); continue; }
    if (!spec.endsWith('.js')) fail(`${r}: import "${spec}" must include the .js extension`);
    const target = resolve(dirname(file), spec);
    if (!existsSync(target)) { fail(`${r}: import "${spec}" not found`); continue; }
    deps.push(rel(target));
  }
  graph.set(r, deps);
  for (const d of deps) {
    const dl = layerOf(d);
    if (!ALLOWED[layer].includes(dl)) fail(`${r} (${layer}) must not import ${d} (${dl})`);
    if (dl === 'app' && layer !== 'app' && r !== 'main.js') fail(`${r}: only main.js and app/ may import app/ (${d})`);
    if (d === 'main.js') fail(`${r}: nothing may import main.js`);
    const ra = UI_RANK(r), rb = UI_RANK(d);
    if (ra != null && rb != null) {
      if (rb > ra) fail(`${r} must not import higher ui module ${d}`);
      if (r.startsWith('ui/views/') && d.startsWith('ui/overlays/') && d !== 'ui/overlays/booking-state.js') fail(`${r}: views may only import overlays/booking-state.js (${d})`);
    }
  }
}

// Cycle detection (DFS with colours).
const colour = new Map();
const stack = [];
function dfs(n) {
  colour.set(n, 1); stack.push(n);
  for (const d of graph.get(n) || []) {
    if (colour.get(d) === 1) fail(`import cycle: ${stack.slice(stack.indexOf(d)).concat(d).join(' → ')}`);
    else if (!colour.get(d)) dfs(d);
  }
  stack.pop(); colour.set(n, 2);
}
for (const n of graph.keys()) if (!colour.get(n)) dfs(n);

for (const f of cssFiles) {
  const n = readFileSync(f, 'utf8').split('\n').length - 1;
  if (n > 350) fail(`${relative(root, f)}: ${n} lines (limit 350)`);
}
const html = readFileSync(join(root, 'index.html'), 'utf8');
if (/<style[\s>]/i.test(html)) fail('index.html: inline <style> (use styles/*.css)');
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
if (inline.length > 1) fail(`index.html: ${inline.length} inline scripts (only the file:// hint is allowed)`);
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (Object.keys(pkg.dependencies || {}).length || Object.keys(pkg.devDependencies || {}).length) fail('package.json: dependencies are not allowed');

if (errors.length) {
  console.error(errors.map((e) => '✖ ' + e).join('\n'));
  console.error(`\ncheck failed: ${errors.length} problem(s) in ${files.length} modules`);
  process.exit(1);
}
const edges = [...graph.values()].reduce((a, d) => a + d.length, 0);
console.log(`✔ check passed: ${files.length} modules, ${edges} imports, ${cssFiles.length} stylesheets, no cycles, layers OK`);
