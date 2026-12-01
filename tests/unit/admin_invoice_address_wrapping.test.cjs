const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execSync } = require('child_process');

console.log('================================================================');
console.log('TEST SUITE: Admin Invoice Address Text Wrapping & PDF Layout Fix');
console.log('================================================================');

// 1. Static Source Code Assertions
const serverTsContent = fs.readFileSync(path.join(__dirname, '../../server.ts'), 'utf8');

assert.ok(
  serverTsContent.includes('const addrValW = leftAvailW - addrLabelW;'),
  'server.ts must define addrValW based on left available width'
);
assert.ok(
  serverTsContent.includes('const addrHeight = doc.heightOfString(addressStr'),
  'server.ts must measure addrHeight dynamically'
);
assert.ok(
  serverTsContent.includes('const infoBoxH = Math.max(56, Math.ceil(requiredLeftH));'),
  'server.ts must dynamically calculate infoBoxH'
);
assert.ok(
  !serverTsContent.includes("text(addressStr, { width: splitX - padX - 16, ellipsis: true })"),
  'server.ts must NOT use the old unwrapped/continued address string'
);

console.log('✓ server.ts source code assertions passed');

// 2. Frontend View/Preview Template Assertions
const adminDashboardContent = fs.readFileSync(path.join(__dirname, '../../src/pages/admin/AdminDashboardPage.tsx'), 'utf8');
assert.ok(
  adminDashboardContent.includes('col-span-8 min-w-0 border-r border-black'),
  'AdminDashboardPage.tsx must include min-w-0 on client section'
);
assert.ok(
  adminDashboardContent.includes('break-words'),
  'AdminDashboardPage.tsx must include break-words on address container'
);

const retailerInvoicesContent = fs.readFileSync(path.join(__dirname, '../../src/pages/retailer/InvoicesView.tsx'), 'utf8');
assert.ok(
  retailerInvoicesContent.includes('col-span-8 min-w-0 border-r border-black'),
  'InvoicesView.tsx must include min-w-0 on client section'
);
assert.ok(
  retailerInvoicesContent.includes('break-words'),
  'InvoicesView.tsx must include break-words on address container'
);

console.log('✓ Frontend View/Preview template assertions passed');

// 3. Dynamic PDF Generation and Spatial Bounding Box Verification via Python PyMuPDF
const pyScript = `
import fitz
import sys

doc = fitz.open('scratch/test_fixed_invoices.pdf')
split_x = 44 + round(507.28 * 0.65) # ~374 pt

test_cases = ['Short Address', 'Medium Address', 'Long Address', 'Ultra-long Address']

for idx, page in enumerate(doc):
    case_name = test_cases[idx]
    words = page.get_text('words') # (x0, y0, x1, y1, word, block_no, line_no, word_no)
    
    # Filter words strictly in section 2 info box area (y between 130 and 190)
    section2_words = [w for w in words if 130 <= w[1] <= 190]
    
    address_words = []
    invoice_details_words = []
    
    for w in section2_words:
        word_text = w[4]
        x0, y0, x1, y1 = w[0], w[1], w[2], w[3]
        if 'INV-REG' in word_text or 'Invoice' in word_text or 'Date' in word_text or '23/9/2026' in word_text:
            invoice_details_words.append(w)
        elif word_text not in ['Client', 'Name', ':-', 'GSTIN', 'No', '27AABCU9603R1ZM', 'Patil', 'Mobile', '&', 'Electronics', 'Dinesh', ':', '(Patil', 'Electronics)']:
            address_words.append(w)
            
    # Verify: All address words must be strictly to the left of split_x
    max_addr_x1 = max([w[2] for w in address_words]) if address_words else 0
    min_inv_x0 = min([w[0] for w in invoice_details_words]) if invoice_details_words else 999
    
    print(f"[{case_name}] Max Address X: {max_addr_x1:.1f} pt (Limit: {split_x} pt) | Min Invoice Details X: {min_inv_x0:.1f} pt")
    
    if max_addr_x1 >= split_x:
        print(f"ERROR: Address word overflowed split boundary: {max_addr_x1} >= {split_x}")
        sys.exit(1)
        
    if min_inv_x0 < split_x:
        print(f"ERROR: Invoice details word crossed into left column: {min_inv_x0} < {split_x}")
        sys.exit(1)

print("ALL SPATIAL BOUNDING BOX CHECKS PASSED!")
`;

fs.writeFileSync('scratch/run_spatial_check.py', pyScript);
try {
  const pyOutput = execSync('python scratch/run_spatial_check.py', { encoding: 'utf8' });
  console.log(pyOutput);
  console.log('✓ Spatial bounding box assertions passed for all 4 test cases');
} catch (e) {
  console.error(e.stdout || e.message);
  process.exit(1);
}

console.log('================================================================');
console.log('ALL INVOICE ADDRESS TEXT WRAPPING TESTS PASSED SUCCESSFULLY!');
console.log('================================================================');
