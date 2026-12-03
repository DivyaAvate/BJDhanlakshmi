/**
 * Regression: the production bundle (dist/server.cjs) must start after `npm ci --omit=dev`.
 *
 * package-lock.json marks some packages dev-only (e.g. vite, which is also listed in
 * devDependencies). A top-level `import ... from "vite"` in server.ts made the production
 * server crash at startup with "Cannot find module 'vite'". vite is loaded lazily in the
 * development branch instead.
 *
 * Checks every top-level static import of server.ts and src/server/** against the lockfile:
 * none may resolve to a package that is dev-only.
 *
 * Run: node tests/production_runtime_dependencies.test.cjs
 */
const fs = require('fs');
const path = require('path');

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✅ [PASS] ${msg}`); passed++; } else { console.error(`  ❌ [FAIL] ${msg}`); failed++; }
}

const root = path.join(__dirname, '..');
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const pkgName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
const isDevOnly = (name) => {
  const entry = lock.packages && lock.packages[`node_modules/${name}`];
  return Boolean(entry && entry.dev);
};

const files = [path.join(root, 'server.ts')];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.ts$/.test(e.name)) files.push(p);
  }
})(path.join(root, 'src', 'server'));

console.log('--- static imports used by the server bundle are runtime dependencies ---');
const offenders = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/^\s*import\s+(?!type\b)[^;]*?from\s+["']([^"'.][^"']*)["']/gm)) {
    const spec = m[1];
    if (spec.startsWith('node:')) continue;
    if (isDevOnly(pkgName(spec))) offenders.push(`${path.relative(root, f)} -> ${spec}`);
  }
}
assert(offenders.length === 0, `no top-level import of a dev-only package (${offenders.join(', ') || 'none'})`);

const server = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
assert(!/^\s*import\s[^;]*from\s+["']vite["']/m.test(server), 'server.ts has no static import from "vite"');
assert(/await import\(["']vite["']\)/.test(server), 'vite is loaded lazily (dynamic import) for the dev server');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
