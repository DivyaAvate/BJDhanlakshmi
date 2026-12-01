import {
  HIERARCHY_ROLE_DISPLAY,
  getHierarchyRoleLabel,
  getHierarchyManagerLabel,
  getHierarchyPortalLabel,
  getHierarchyDashboardLabel,
  getHierarchyTeamLabel,
  getHierarchyShortLabel,
  getHierarchyRolePlural,
  getHierarchyRoleDescription,
  getSubordinateRoles,
  getHierarchyDetailTabs
} from '../../src/config/hierarchyRoles.ts';

console.log('================================================================');
console.log('CENTRALIZED HIERARCHY ROLE DISPLAY MAPPER TESTS');
console.log('================================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`[PASS] ${message}`);
  } else {
    failed++;
    console.error(`[FAIL] ${message}`);
  }
}

// 1. ZSM Display Terminology
assert(getHierarchyRoleLabel('ZSM') === 'Diamond', 'ZSM -> Diamond');
assert(getHierarchyManagerLabel('ZSM') === 'Diamond Manager', 'ZSM Manager -> Diamond Manager');
assert(getHierarchyPortalLabel('ZSM') === 'Diamond Portal', 'ZSM Portal -> Diamond Portal');
assert(getHierarchyDashboardLabel('ZSM') === 'Diamond Dashboard', 'ZSM Dashboard -> Diamond Dashboard');
assert(getHierarchyTeamLabel('ZSM') === 'Diamond Team', 'ZSM Team -> Diamond Team');
assert(getHierarchyRolePlural('ZSM') === 'Diamond Managers', 'ZSM Plural -> Diamond Managers');
assert(getHierarchyShortLabel('ZSM') === 'D', 'ZSM Short -> D');

// 2. RSM Display Terminology
assert(getHierarchyRoleLabel('RSM') === 'Platinum', 'RSM -> Platinum');
assert(getHierarchyManagerLabel('RSM') === 'Platinum Manager', 'RSM Manager -> Platinum Manager');
assert(getHierarchyPortalLabel('RSM') === 'Platinum Portal', 'RSM Portal -> Platinum Portal');
assert(getHierarchyDashboardLabel('RSM') === 'Platinum Dashboard', 'RSM Dashboard -> Platinum Dashboard');
assert(getHierarchyTeamLabel('RSM') === 'Platinum Team', 'RSM Team -> Platinum Team');
assert(getHierarchyRolePlural('RSM') === 'Platinum Managers', 'RSM Plural -> Platinum Managers');
assert(getHierarchyShortLabel('RSM') === 'P', 'RSM Short -> P');

// 3. ASM Display Terminology
assert(getHierarchyRoleLabel('ASM') === 'Gold', 'ASM -> Gold');
assert(getHierarchyManagerLabel('ASM') === 'Gold Manager', 'ASM Manager -> Gold Manager');
assert(getHierarchyPortalLabel('ASM') === 'Gold Portal', 'ASM Portal -> Gold Portal');
assert(getHierarchyDashboardLabel('ASM') === 'Gold Dashboard', 'ASM Dashboard -> Gold Dashboard');
assert(getHierarchyTeamLabel('ASM') === 'Gold Team', 'ASM Team -> Gold Team');
assert(getHierarchyRolePlural('ASM') === 'Gold Managers', 'ASM Plural -> Gold Managers');
assert(getHierarchyShortLabel('ASM') === 'G', 'ASM Short -> G');

// 4. BSM Display Terminology
assert(getHierarchyRoleLabel('BSM') === 'Silver', 'BSM -> Silver');
assert(getHierarchyManagerLabel('BSM') === 'Silver Manager', 'BSM Manager -> Silver Manager');
assert(getHierarchyPortalLabel('BSM') === 'Silver Portal', 'BSM Portal -> Silver Portal');
assert(getHierarchyDashboardLabel('BSM') === 'Silver Dashboard', 'BSM Dashboard -> Silver Dashboard');
assert(getHierarchyTeamLabel('BSM') === 'Silver Team', 'BSM Team -> Silver Team');
assert(getHierarchyRolePlural('BSM') === 'Silver Managers', 'BSM Plural -> Silver Managers');
assert(getHierarchyShortLabel('BSM') === 'S', 'BSM Short -> S');

// 5. Case insensitivity
assert(getHierarchyRoleLabel('zsm') === 'Diamond', 'lowercase zsm -> Diamond');
assert(getHierarchyPortalLabel('rsm') === 'Platinum Portal', 'lowercase rsm -> Platinum Portal');
assert(getHierarchyManagerLabel('asm') === 'Gold Manager', 'lowercase asm -> Gold Manager');
assert(getHierarchyDashboardLabel('bsm') === 'Silver Dashboard', 'lowercase bsm -> Silver Dashboard');

// 6. Hierarchy detail tabs structure & labels
const zsmTabs = getHierarchyDetailTabs('ZSM', { rsm: 2, asm: 5, bsm: 10, shops: 20, customers: 150 });
assert(zsmTabs[0].label === 'Overview', 'ZSM Tab 0 is Overview');
assert(zsmTabs[1].label === 'Platinum Managers (2)', 'ZSM Tab 1 is Platinum Managers (2)');
assert(zsmTabs[2].label === 'Gold Managers (5)', 'ZSM Tab 2 is Gold Managers (5)');
assert(zsmTabs[3].label === 'Silver Managers (10)', 'ZSM Tab 3 is Silver Managers (10)');
assert(zsmTabs[4].label === 'Shops (20)', 'ZSM Tab 4 is Shops (20)');
assert(zsmTabs[5].label === 'Customers (150)', 'ZSM Tab 5 is Customers (150)');

// 7. Ensure no internal acronyms in generated user-facing tab labels
const allTabLabels = zsmTabs.map(t => t.label).join(' ');
assert(!/\b(ZSM|RSM|ASM|BSM)\b/.test(allTabLabels), 'Zero internal acronyms in tab labels');

console.log('\n----------------------------------------------------------------');
console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('✅ ALL HIERARCHY ROLE DISPLAY TESTS PASSED.');
  process.exit(0);
}
