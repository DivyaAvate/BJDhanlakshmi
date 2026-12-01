import { sanitizeMobileInput, isValidIndianMobile } from '../../src/utils/mobileValidation.ts';

console.log('================================================================');
console.log('STRICT 10-DIGIT MOBILE VALIDATION UNIT TESTS');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function assertEqual(testNum, desc, actual, expected) {
  if (actual === expected) {
    console.log(`[PASS] Test ${testNum}: ${desc}`);
    console.log(`       Result: ${JSON.stringify(actual)} === ${JSON.stringify(expected)}`);
    passCount++;
  } else {
    console.error(`[FAIL] Test ${testNum}: ${desc}`);
    console.error(`       Expected: ${JSON.stringify(expected)}, Got: ${JSON.stringify(actual)}`);
    failCount++;
  }
}

// 1. Maximum 10 digits
assertEqual(1, '15 digits truncated to exactly 10 digits', sanitizeMobileInput('987654321012345'), '9876543210');

// 2. 11th digit cannot survive sanitization
assertEqual(2, '11th digit is dropped', sanitizeMobileInput('98765432101'), '9876543210');

// 3. Letters removed
assertEqual(3, 'Alphabets removed cleanly', sanitizeMobileInput('98765abc10'), '9876510');

// 4. Special characters removed
assertEqual(4, 'Hyphens and symbols removed', sanitizeMobileInput('98765-43210'), '9876543210');

// 5. Spaces removed
assertEqual(5, 'Internal and surrounding spaces removed', sanitizeMobileInput(' 98765 43210 '), '9876543210');

// 6. Empty value invalid
assertEqual(6, 'Empty string is invalid', isValidIndianMobile(''), false);

// 7. Nine digits invalid
assertEqual(7, '9 digits is invalid', isValidIndianMobile('987654321'), false);

// 8. Ten valid digits
assertEqual(8, '10 valid digits starting with 9 is valid', isValidIndianMobile('9876543210'), true);

// 9. Invalid starting digit
assertEqual(9, 'Starting with 5 is invalid', isValidIndianMobile('5876543210'), false);
assertEqual('9b', 'Starting with 0 is invalid', isValidIndianMobile('0987654321'), false);
assertEqual('9c', 'Starting with 1 is invalid', isValidIndianMobile('1234567890'), false);

// 10. Valid starting digits (6, 7, 8, 9)
assertEqual('10a', 'Starting with 6 is valid', isValidIndianMobile('6876543210'), true);
assertEqual('10b', 'Starting with 7 is valid', isValidIndianMobile('7876543210'), true);
assertEqual('10c', 'Starting with 8 is valid', isValidIndianMobile('8876543210'), true);
assertEqual('10d', 'Starting with 9 is valid', isValidIndianMobile('9876543210'), true);

// 11. +91 input MUST NOT incorrectly become a valid 10-digit number
assertEqual('11a', '+91 9876543210 yields genuine 10-digit number (not 9198765432)', sanitizeMobileInput('+91 9876543210'), '9876543210');
assertEqual('11b', '+919876543210 yields genuine 10-digit number', sanitizeMobileInput('+919876543210'), '9876543210');
assertEqual('11c', '+91 98765432 (incomplete) does not become 10 digits', sanitizeMobileInput('+91 98765432'), '98765432');
assertEqual('11d', '+91 98765432 is invalid', isValidIndianMobile(sanitizeMobileInput('+91 98765432')), false);
assertEqual('11e', 'Just "+91" yields empty string and is invalid', isValidIndianMobile(sanitizeMobileInput('+91')), false);

// 12. Boundary checks
assertEqual(12, 'Null/undefined safe', sanitizeMobileInput(null), '');
assertEqual(13, 'Null/undefined validation safe', isValidIndianMobile(null), false);

console.log('\n================================================================');
console.log(`TOTAL: ${passCount + failCount} | PASSED: ${passCount} | FAILED: ${failCount}`);
console.log('================================================================');

if (failCount > 0) {
  process.exit(1);
} else {
  console.log('\nALL UNIT TESTS PASSED SUCCESSFULLY.');
}
