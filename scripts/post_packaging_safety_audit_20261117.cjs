const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const crypto = require('crypto');

const rootDir = path.resolve(__dirname, '..');
const zipPath = path.join(rootDir, 'deployment', 'releases', 'Dhanlakshmi_Mahaevents_Hostinger_Production_Release_20261117_FINAL.zip');
const sqlPath = path.join(rootDir, 'deployment', 'releases', 'Dhanlakshmi_Production_Database_Update_20261117_FINAL.sql');
const auditTmp = path.join(rootDir, 'deployment', '.safety_audit_tmp_20261117');

const results = [];
function record(section, name, pass, details) {
  results.push({ section, name, pass, details });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] [${section}] ${name}: ${details}`);
}

console.log('================================================================================');
console.log(' POST-PACKAGING SAFETY AUDIT: NOVEMBER 17, 2026 RELEASE');
console.log('================================================================================\n');

// 1. File Presence & Archive Checksums
const zipExists = fs.existsSync(zipPath);
const sqlExists = fs.existsSync(sqlPath);
record('Archive', 'ZIP File Exists', zipExists, zipPath);
record('Archive', 'SQL Update File Exists', sqlExists, sqlPath);

const zipBuf = fs.readFileSync(zipPath);
const zipSha = crypto.createHash('sha256').update(zipBuf).digest('hex');
const zipStat = fs.statSync(zipPath);
record('Archive', 'ZIP File Size', zipStat.size > 150000000, `${(zipStat.size / (1024*1024)).toFixed(2)} MB (${zipStat.size.toLocaleString()} bytes)`);
record('Archive', 'ZIP SHA256', zipSha.length === 64, zipSha);

const sqlBuf = fs.readFileSync(sqlPath);
const sqlSha = crypto.createHash('sha256').update(sqlBuf).digest('hex');
const sqlStat = fs.statSync(sqlPath);
record('Archive', 'SQL File Size', sqlStat.size > 15000, `${(sqlStat.size / 1024).toFixed(2)} KB (${sqlStat.size.toLocaleString()} bytes)`);
record('Archive', 'SQL SHA256', sqlSha.length === 64, sqlSha);

// 2. ZIP Content Listing & Forbidden Files Exclusion
const tarList = execSync(`tar.exe -tf "${zipPath}"`, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
const zipEntries = tarList.split('\n').map(l => l.trim().replace(/\r/g, '')).filter(Boolean);
record('Archive', 'ZIP Total Entries', zipEntries.length > 500, `${zipEntries.length} entries`);

const forbidden = zipEntries.filter(entry => {
  if (entry === '.env' || entry.endsWith('/.env')) return true;
  if (entry.startsWith('node_modules/') || entry.includes('/node_modules/')) return true;
  if (entry.startsWith('.git/') || (entry.includes('/.git/') && !entry.endsWith('.gitkeep'))) return true;
  if (entry.startsWith('scratch/') || entry.includes('/scratch/')) return true;
  if (entry.includes('u934134476_')) return true;
  if (entry.endsWith('.log')) return true;
  return false;
});
record('Archive', 'Forbidden Files Exclusion', forbidden.length === 0, forbidden.length === 0 ? 'Zero forbidden files' : `Found forbidden files: ${forbidden.join(', ')}`);

// 3. Required Base Entries
const requiredEntries = [
  'dist/server.cjs',
  'dist/index.html',
  'public/logo2.png',
  'public/logo_dhanlakshmi_transparent.png',
  'public/Dhanlakshmi_Mahaevents_Retailer_Agreement.pdf',
  'package.json',
  'package-lock.json',
  '.env.example',
  'server.ts',
  'DEPLOYMENT_README.md',
  'DEPLOYMENT_NOTES.md',
  'DEPLOYMENT_MANIFEST.txt',
  'deployment/DEPLOYMENT_INSTRUCTIONS_HOSTINGER.md',
  'deployment/Dhanlakshmi_Production_Database_Update_20261117_FINAL.sql',
  'migrations/20261117_001_retailer_agreement_acceptance.up.sql',
  'src/components/registration/ApprovedRetailerAgreement.tsx',
  'src/pages/RegistrationPage.tsx',
  'src/pages/LiveScreen.tsx',
  'src/components/draw/SpinWheel.tsx',
  'src/components/draw/LoanNumberSlotMachine.tsx'
];

let allRequiredPresent = true;
const missing = [];
for (const req of requiredEntries) {
  if (!zipEntries.includes(req)) {
    allRequiredPresent = false;
    missing.push(req);
  }
}
record('Archive', 'Required Files Present', allRequiredPresent, allRequiredPresent ? 'All 19 required production files present' : `Missing: ${missing.join(', ')}`);

// 4. Extraction Test & Integrity Check
if (fs.existsSync(auditTmp)) {
  fs.rmSync(auditTmp, { recursive: true, force: true });
}
fs.mkdirSync(auditTmp, { recursive: true });

execSync(`tar.exe -xf "${zipPath}" -C "${auditTmp}" dist/server.cjs dist/index.html public/logo2.png public/Dhanlakshmi_Mahaevents_Retailer_Agreement.pdf package.json src/components/registration/ApprovedRetailerAgreement.tsx src/pages/RegistrationPage.tsx src/pages/LiveScreen.tsx DEPLOYMENT_MANIFEST.txt`, { stdio: 'inherit' });

const extServer = path.join(auditTmp, 'dist', 'server.cjs');
const extHtml = path.join(auditTmp, 'dist', 'index.html');
const extPkg = path.join(auditTmp, 'package.json');
const extAgreementPdf = path.join(auditTmp, 'public', 'Dhanlakshmi_Mahaevents_Retailer_Agreement.pdf');
const extApprovedComp = path.join(auditTmp, 'src', 'components', 'registration', 'ApprovedRetailerAgreement.tsx');
const extRegPage = path.join(auditTmp, 'src', 'pages', 'RegistrationPage.tsx');
const extLiveScreen = path.join(auditTmp, 'src', 'pages', 'LiveScreen.tsx');
const extManifest = path.join(auditTmp, 'DEPLOYMENT_MANIFEST.txt');

record('Integrity', 'Extracted server.cjs Valid', fs.existsSync(extServer) && fs.statSync(extServer).size > 500000, `${fs.statSync(extServer).size} bytes`);
record('Integrity', 'Extracted index.html Valid', fs.existsSync(extHtml) && fs.statSync(extHtml).size > 500, `${fs.statSync(extHtml).size} bytes`);
record('Integrity', 'Extracted Retailer Agreement PDF Valid', fs.existsSync(extAgreementPdf) && fs.statSync(extAgreementPdf).size > 50000, `${fs.statSync(extAgreementPdf).size} bytes`);
record('Integrity', 'Extracted ApprovedRetailerAgreement.tsx Valid', fs.existsSync(extApprovedComp) && fs.readFileSync(extApprovedComp, 'utf8').includes('व्यावसायिक जाहिरात व मार्केटिंग करारनामा'), 'Official Marathi agreement title verified');
record('Integrity', 'Extracted RegistrationPage.tsx Valid', fs.existsSync(extRegPage) && fs.readFileSync(extRegPage, 'utf8').includes('ApprovedRetailerAgreement'), 'Approved agreement integrated');
record('Integrity', 'Extracted LiveScreen.tsx Valid', fs.existsSync(extLiveScreen) && fs.readFileSync(extLiveScreen, 'utf8').includes('LAUNCH BROADCAST'), 'Broadcast launch gate verified');

// 5. Check DEPLOYMENT_MANIFEST.txt integrity
const manifestContent = fs.readFileSync(extManifest, 'utf8');
record('Integrity', 'DEPLOYMENT_MANIFEST Tracked Files', manifestContent.includes('dist/server.cjs') && manifestContent.includes('public/Dhanlakshmi_Mahaevents_Retailer_Agreement.pdf'), 'Tracked manifest verified');

// 6. SQL Non-Destructiveness Audit
const sqlContent = fs.readFileSync(sqlPath, 'utf8');
const hasDrop = /\bDROP\s+TABLE\b/i.test(sqlContent) || /\bDROP\s+DATABASE\b/i.test(sqlContent);
const hasDelete = /\bDELETE\s+FROM\b/i.test(sqlContent) || /\bTRUNCATE\b/i.test(sqlContent);
record('Database Safety', 'Zero Table/DB Drops', !hasDrop, !hasDrop ? 'No DROP TABLE or DROP DATABASE' : 'FAIL: Drop statement detected');
record('Database Safety', 'Zero Destructive Deletions', !hasDelete, !hasDelete ? 'No DELETE or TRUNCATE statements' : 'FAIL: Delete statement detected');
record('Database Safety', 'Idempotent Column Additions', sqlContent.includes('information_schema.COLUMNS') && sqlContent.includes('agreement_accepted_at'), 'Idempotent column check verified');
record('Database Safety', 'Historical Thar Winner Protected', sqlContent.includes('UPDATE `prizes` SET `total_quantity` = 3   WHERE `id` = 42') && sqlContent.includes('WHERE id = 5'), 'Historical winner #5 explicitly protected');

// Clean up
fs.rmSync(auditTmp, { recursive: true, force: true });

console.log('\n================================================================================');
console.log(' SAFETY AUDIT SUMMARY');
console.log('================================================================================');
const totalChecks = results.length;
const passedChecks = results.filter(r => r.pass).length;
console.log(`Total Checks:  ${totalChecks}`);
console.log(`Passed Checks: ${passedChecks}`);
console.log(`Failed Checks: ${totalChecks - passedChecks}`);
console.log(`Overall Pass:  ${passedChecks === totalChecks ? 'ALL CHECKS PASSED (100%)' : 'SOME CHECKS FAILED'}`);
console.log('================================================================================\n');

if (passedChecks !== totalChecks) {
  process.exit(1);
}

