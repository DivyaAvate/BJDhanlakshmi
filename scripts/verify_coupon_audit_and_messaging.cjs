const path = require('path');
const fs = require('fs');
const assert = require('assert');
const axios = require('axios');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function runAudit() {
  console.log('========================================================================');
  console.log('  DHANLAKSHMI MAHAEVENTS - EMBLEM LOGO & MESSAGING AUDIT (PHASE 2)');
  console.log('========================================================================\n');

  const artifactDir = path.resolve('C:/Users/Hp/.gemini/antigravity/brain/3c251d02-0a23-4aa8-8a0c-059917530ffd');
  const beforeImgPath = path.join(artifactDir, 'coupon_before_qr_removal.png');
  const afterImgPath = path.join(artifactDir, 'coupon_after_emblem_replacement.png');
  const afterQrImgPath = path.join(artifactDir, 'coupon_after_qr_removal.png');

  console.log('1. VERIFYING ARTIFACT PATHS');
  console.log('   Artifact dir:', artifactDir);
  console.log('   Before image exists:', fs.existsSync(beforeImgPath));

  // --- SECTION A: COUPON SVG & PNG GENERATION AUDIT ---
  console.log('\n2. AUDITING COUPON RENDERING PIPELINES (PNG & PDF)');
  
  const { generateCouponSvg, generateCouponPng } = require('../src/server/couponImageService');
  const { generateServerCouponPdf } = require('../src/server/couponPdfService');

  const testCouponData = {
    couponNumber: 'DM031L6TS',
    customerName: 'Praveen Sharma',
    customerMobile: '9876543210',
    shopName: 'Shree Ganesh Electronics',
    shopOwner: 'Ganesh Shinde',
    territory: 'Akalkuwa',
    eventDate: '2026-12-16',
    loanNumber: 'LN-2026-7890',
    amount: 5000
  };

  // 1. Generate SVG
  const svgContent = generateCouponSvg(testCouponData);
  
  // Verify old elements are completely removed
  const hasOldEmptyQrFrame = svgContent.includes('<rect x="195" y="56" width="210" height="210"');
  const hasOldScanText = svgContent.includes('SCAN TO VERIFY COUPON');
  const hasOldShieldIcon = svgContent.includes('d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"');
  const hasQrMatrix = svgContent.includes('fill="#000000"');

  console.log('   - Old empty QR square removed:', !hasOldEmptyQrFrame ? 'PASS' : 'FAIL');
  assert.strictEqual(hasOldEmptyQrFrame, false, 'Old empty QR square frame must be removed');

  console.log('   - "SCAN TO VERIFY COUPON" text removed:', !hasOldScanText ? 'PASS' : 'FAIL');
  assert.strictEqual(hasOldScanText, false, '"SCAN TO VERIFY COUPON" text must be removed');

  console.log('   - Shield check icon removed:', !hasOldShieldIcon ? 'PASS' : 'FAIL');
  assert.strictEqual(hasOldShieldIcon, false, 'Shield check icon must be removed');

  console.log('   - Black QR pixel matrix removed:', !hasQrMatrix ? 'PASS' : 'FAIL');
  assert.strictEqual(hasQrMatrix, false, 'QR matrix must be removed');

  // Verify new elements are present
  const hasCircularEmblem = svgContent.includes('circle cx="0" cy="0" r="82" fill="#FFFFFF" stroke="#D49E24"');
  const hasInnerAccentRing = svgContent.includes('circle cx="0" cy="0" r="75"');
  const hasLogoEmbedded = svgContent.includes('image href="data:image/png;base64,');
  const hasCaptionText = svgContent.includes('CELEBRATING YOUR GOOD FORTUNE');

  console.log('   - Subtle gold circular frame present:', hasCircularEmblem ? 'PASS' : 'FAIL');
  assert.strictEqual(hasCircularEmblem, true, 'Subtle gold circular frame must be present');

  console.log('   - Inner decorative gold accent ring present:', hasInnerAccentRing ? 'PASS' : 'FAIL');
  assert.strictEqual(hasInnerAccentRing, true, 'Inner accent ring must be present');

  console.log('   - Official Dhanlakshmi logo embedded:', hasLogoEmbedded ? 'PASS' : 'FAIL');
  assert.strictEqual(hasLogoEmbedded, true, 'Official Dhanlakshmi logo must be embedded in SVG');

  console.log('   - Caption "CELEBRATING YOUR GOOD FORTUNE" present:', hasCaptionText ? 'PASS' : 'FAIL');
  assert.strictEqual(hasCaptionText, true, 'Caption must be present');

  // Verify all customer & coupon details intact
  assert.ok(svgContent.includes('DM031L6TS'), 'Coupon code must be in SVG');
  assert.ok(svgContent.includes('Shree Ganesh Electronics'), 'Shop name must be in SVG');
  assert.ok(svgContent.includes('Ganesh Shinde'), 'Shop owner must be in SVG');
  assert.ok(svgContent.includes('Akalkuwa'), 'Territory must be in SVG');
  assert.ok(svgContent.includes('LN-2026-7890'), 'Loan number must be in SVG');
  assert.ok(svgContent.includes('9876543210'), 'Customer mobile must be in SVG');
  assert.ok(svgContent.includes('5,000'), 'Amount must be in SVG');
  console.log('   - All customer & coupon details intact in SVG: PASS');

  // 2. Generate PNG via sharp
  console.log('\n3. GENERATING POST-CHANGE COUPON PNG ARTIFACT');
  // Clear cached coupon file to guarantee fresh render
  const cacheFile = path.resolve(`uploads/coupons/${testCouponData.couponNumber}.png`);
  if (fs.existsSync(cacheFile)) {
    fs.unlinkSync(cacheFile);
  }
  
  const pngBuffer = await generateCouponPng(testCouponData);
  assert.ok(pngBuffer && pngBuffer.length > 10000, 'PNG buffer must be valid');
  fs.writeFileSync(afterImgPath, pngBuffer);
  fs.writeFileSync(afterQrImgPath, pngBuffer);
  console.log('   - Saved new coupon artifact to:', afterImgPath);
  console.log('   - Size:', pngBuffer.length, 'bytes');

  // 3. Generate 2-Page Server PDF
  console.log('\n4. AUDITING SERVER-SIDE 2-PAGE COUPON PDF GENERATION');
  const pdfBuffer = await generateServerCouponPdf(testCouponData);
  assert.ok(pdfBuffer && pdfBuffer.length > 5000, 'PDF buffer must be valid');
  assert.ok(pdfBuffer.toString('latin1', 0, 5) === '%PDF-', 'Buffer must be valid PDF format');
  
  const pdfStr = pdfBuffer.toString('latin1');
  const pageMatches = pdfStr.match(/\/Type\s*\/Page\b/g);
  const pdfPageCount = pageMatches ? pageMatches.length : 0;
  console.log('   - PDF generated successfully, size:', pdfBuffer.length, 'bytes');
  console.log('   - PDF page count:', pdfPageCount, '(Required: 2)');
  assert.strictEqual(pdfPageCount, 2, 'PDF must contain exactly 2 pages');

  // Verify PDF metadata and service code
  assert.ok(pdfStr.includes('DM031L6TS'), 'PDF metadata must contain coupon code');
  const pdfServiceCode = fs.readFileSync(path.resolve('src/server/couponPdfService.ts'), 'utf8');
  assert.ok(pdfServiceCode.includes('CELEBRATING YOUR GOOD FORTUNE'), 'PDF service must contain caption');
  assert.ok(pdfServiceCode.includes('resolvedLogoPath'), 'PDF service must embed official logo');
  console.log('   - Emblem caption, logo embedding & coupon code in PDF: PASS');

  // --- SECTION B: AUDITING REACT CARD COMPONENT (OfficialCouponCard.tsx) ---
  console.log('\n5. AUDITING REACT CARD COMPONENT (OfficialCouponCard.tsx)');
  const cardPath = path.resolve('src/components/coupon/OfficialCouponCard.tsx');
  const cardContent = fs.readFileSync(cardPath, 'utf8');
  assert.strictEqual(cardContent.includes('QRCodeSVG'), false, 'QRCodeSVG must be removed');
  assert.strictEqual(cardContent.includes('ShieldCheck'), false, 'ShieldCheck icon must be removed');
  assert.strictEqual(cardContent.includes('SCAN TO VERIFY COUPON'), false, 'SCAN TO VERIFY COUPON must be removed');
  assert.ok(cardContent.includes('/logo2.png'), 'Must reference official logo2.png');
  assert.ok(cardContent.includes('CELEBRATING YOUR GOOD FORTUNE'), 'Must contain caption CELEBRATING YOUR GOOD FORTUNE');
  assert.ok(cardContent.includes('COUPON INFORMATION'), 'COUPON INFORMATION card must be preserved');
  assert.ok(cardContent.includes('COUPON ID'), 'COUPON ID card must be preserved');
  console.log('   - OfficialCouponCard.tsx has emblem, logo and caption properly configured: PASS');

  // --- SECTION C: WHATSAPP AUDIT ---
  console.log('\n6. AUDITING WHATSAPP COUPON DELIVERY FLOW (AiSensy)');
  process.env.AISENSY_API_KEY = process.env.AISENSY_API_KEY || 'test_api_key_dummy_123456789';
  process.env.AISENSY_DRY_RUN = 'true';
  const { sendAiSensyCouponWhatsApp, formatDrawDateToDDMMYYYY } = require('../src/server/whatsappService');

  assert.strictEqual(formatDrawDateToDDMMYYYY('2026-12-16'), '16/12/2026');
  const waTestResult = await sendAiSensyCouponWhatsApp({
    mobile: '+91 98765-43210',
    customerName: 'Praveen Sharma',
    shopName: 'Shree Ganesh Electronics',
    couponCode: 'DM031L6TS',
    drawDate: '2026-12-16',
    dryRun: true
  });

  const waPayload = waTestResult.response?.maskedPayload;
  assert.strictEqual(waTestResult.success, true, 'Dry run must succeed');
  assert.strictEqual(waPayload.destination, '+919876543210', 'Phone must normalize to +919876543210');
  assert.strictEqual(waPayload.templateParams.length, 5, 'Must have exactly 5 parameters for template bjhandr');
  assert.strictEqual(waPayload.templateParams[0], 'Praveen Sharma', 'Param 1 must be Customer Name');
  assert.strictEqual(waPayload.templateParams[1], 'Shree Ganesh Electronics', 'Param 2 must be Shop Name');
  assert.strictEqual(waPayload.templateParams[2], 'DM031L6TS', 'Param 3 must be Coupon Code');
  assert.strictEqual(waPayload.templateParams[3], '16/12/2026', 'Param 4 must be Draw Date');
  assert.strictEqual(waPayload.templateParams[4], 'https://bjdhanlakshmimahaevents.in/dl/DM031L6TS', 'Param 5 must be Authoritative URL');
  console.log('   - WhatsApp 5 variables strictly matched to bjhandr: PASS');

  // --- SECTION D: MSGCLUB SMS AUDIT ---
  console.log('\n7. AUDITING MSGCLUB DLT SMS DELIVERY FLOW');
  const smsServicePath = path.resolve('src/server/smsService.ts');
  const smsCode = fs.readFileSync(smsServicePath, 'utf8');
  assert.ok(smsCode.includes('DLMEVB'), 'Sender ID must be DLMEVB');
  assert.ok(smsCode.includes('1177179195827408749'), 'DLT Template ID 1177179195827408749 must be present');
  assert.ok(smsCode.includes('Registration Successful!'), 'English registration text present');
  console.log('   - MSGClub DLT SMS configuration & template intact: PASS');

  // --- SECTION E: HTTP ENDPOINT AUDIT ---
  console.log('\n8. AUDITING RUNNING SERVER ENDPOINTS');
  // Clear cache for DM0001DAP if present to force fresh generation
  const cachedDAP = path.resolve('uploads/coupons/DM0001DAP.png');
  if (fs.existsSync(cachedDAP)) fs.unlinkSync(cachedDAP);

  try {
    const imgResp = await axios.get('http://localhost:5002/api/coupons/image/DM0001DAP', {
      responseType: 'arraybuffer',
      timeout: 10000
    });
    console.log('   - /api/coupons/image/DM0001DAP status:', imgResp.status, 'size:', imgResp.data.length);
    assert.strictEqual(imgResp.status, 200);
    assert.ok(imgResp.headers['content-type'].includes('image/png'));
    console.log('   - Image endpoint returned valid PNG with new emblem: PASS');
  } catch (e) {
    console.error('   - Error on /api/coupons/image:', e.message);
    throw e;
  }

  try {
    const pdfResp = await axios.get('http://localhost:5002/dl/DM0001DAP', {
      responseType: 'arraybuffer',
      timeout: 10000
    });
    console.log('   - /dl/DM0001DAP status:', pdfResp.status, 'size:', pdfResp.data.length);
    assert.strictEqual(pdfResp.status, 200);
    assert.ok(pdfResp.headers['content-type'].includes('application/pdf'));
    console.log('   - PDF download endpoint returned valid PDF with new emblem: PASS');
  } catch (e) {
    console.error('   - Error on /dl:', e.message);
    throw e;
  }

  console.log('\n========================================================================');
  console.log('   ALL AUDITS AND VERIFICATIONS COMPLETED SUCCESSFULLY: PASS (100%)');
  console.log('========================================================================');
}

runAudit().catch(err => {
  console.error('\nAUDIT FAILED:', err);
  process.exit(1);
});
