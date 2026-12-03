/**
 * Regression: in production, express.static serves dist/, which also contains the server
 * bundle. GET /server.cjs and /server.cjs.map used to download the full backend source.
 *
 * Run: npx tsx tests/server_bundle_not_served.test.ts
 */
import fs from 'fs';
import path from 'path';
import { isServerBundlePath } from '../src/server/staticGuard';

let passed = 0;
let failed = 0;
function assert(cond: boolean, msg: string) {
  if (cond) { console.log(`  ✅ [PASS] ${msg}`); passed++; } else { console.error(`  ❌ [FAIL] ${msg}`); failed++; }
}

console.log('--- isServerBundlePath blocks the bundle in every spelling ---');
for (const p of [
  '/server.cjs', '/server.cjs.map', '/SERVER.CJS', '/Server.Cjs.Map', '/server%2Ecjs', '/server.cjs%2emap',
  '/./server.cjs', '/assets/../server.cjs', '/server.cjs.', '/server.cjs%20', '//server.cjs', '/%73erver.cjs',
]) {
  assert(isServerBundlePath(p), `blocked: ${p}`);
}

console.log('--- normal frontend paths are still served ---');
for (const p of ['/', '/index.html', '/admin/draws', '/assets/index-DPQ4y-ZP.js', '/logo2.png', '/fonts/NotoSansDevanagari-Bold.ttf', '/myserver.cjs.html', '/server.cjs-guide', '/%E0%A4']) {
  assert(!isServerBundlePath(p), `allowed: ${p}`);
}

console.log('--- the guard is mounted before express.static(dist) ---');
const src = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
const guard = src.indexOf('if (isServerBundlePath(req.path)) return res.status(404)');
const staticDist = src.indexOf('app.use(express.static(distPath))');
assert(guard > 0 && staticDist > guard, 'guard registered before express.static(distPath)');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
