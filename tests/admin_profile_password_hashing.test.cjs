/**
 * Regression: PUT /api/admin/profile must store a new password / PIN as a bcrypt hash.
 *
 * /api/admin/login accepts bcrypt hashes only. Before this fix the profile handler wrote the
 * raw value, so an admin who changed their password in Profile was locked out at next login.
 *
 * Run: node tests/admin_profile_password_hashing.test.cjs
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✅ [PASS] ${msg}`); passed++; } else { console.error(`  ❌ [FAIL] ${msg}`); failed++; }
}

const src = fs.readFileSync(path.join(__dirname, '..', 'server.ts'), 'utf8');
const start = src.indexOf('app.put("/api/admin/profile"');
const end = src.indexOf('app.get("/api/admin/commission-settings"', start);
const handler = start >= 0 && end > start ? src.slice(start, end) : '';

console.log('--- PUT /api/admin/profile stores hashed credentials ---');
assert(handler.length > 0, 'profile handler found');
assert(/params\.push\(bcrypt\.hashSync\(String\(password\)\.trim\(\), 10\)\)/.test(handler), 'password is bcrypt-hashed (trimmed, cost 10)');
assert(/params\.push\(bcrypt\.hashSync\(String\(pin\)\.trim\(\), 10\)\)/.test(handler), 'PIN is bcrypt-hashed (trimmed, cost 10)');
assert(!/params\.push\(password\)/.test(handler) && !/params\.push\(pin\)/.test(handler), 'raw password / PIN is never written');

console.log('--- login side accepts what the profile handler stores ---');
const login = src.slice(src.indexOf('app.post("/api/admin/login"'), src.indexOf('app.post("/api/admin/login"') + 4000);
assert(/const inputSecret = String\(password \|\| pin \|\| ''\)\.trim\(\)/.test(login), 'login trims the submitted secret');
assert(/bcrypt\.compareSync\(inputSecret, admin\.password\)/.test(login), 'login compares with bcrypt');
const stored = bcrypt.hashSync(String('  New-Pass#2026 ').trim(), 10);
assert(stored.startsWith('$2') && bcrypt.compareSync('New-Pass#2026', stored), 'a hash produced the same way verifies at login');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
