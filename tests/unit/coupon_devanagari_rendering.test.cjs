const assert = require('assert');
const { generateServerCouponPdf } = require('../../src/server/couponPdfService');

async function runDevanagariTests() {
  console.log('================================================================');
  console.log('SERVER COUPON PDF DEVANAGARI RENDERING TEST SUITE');
  console.log('================================================================');

  const testCases = [
    {
      name: 'Case 1: English only',
      data: {
        couponNumber: 'TEST-EN-01',
        shopName: 'Balaji Mobile Shoppee, Pune (MH)',
        shopOwner: 'Deshmukh',
        territory: 'Pune'
      }
    },
    {
      name: 'Case 2: Marathi only',
      data: {
        couponNumber: 'TEST-MR-02',
        shopName: 'श्री गणेश ज्वेलर्स आणि भांडी भांडार',
        shopOwner: 'सचिन तांबडे',
        territory: 'महाराष्ट्र'
      }
    },
    {
      name: 'Case 3: Hindi only',
      data: {
        couponNumber: 'TEST-HI-03',
        shopName: 'महालक्ष्मी इलेक्ट्रॉनिक्स एवं मोबाइल',
        shopOwner: 'राजेश कुमार',
        territory: 'उत्तर प्रदेश'
      }
    },
    {
      name: 'Case 4: Marathi + English',
      data: {
        couponNumber: 'TEST-MRE-04',
        shopName: 'सोनवणे ट्रेडर्स (Sonawane Traders) Shop No 4',
        shopOwner: 'आनंद सोनवणे (Anand)',
        territory: 'Sangli (सांगली)'
      }
    },
    {
      name: 'Case 5: Hindi + English',
      data: {
        couponNumber: 'TEST-HIE-05',
        shopName: 'राजेश ऑटो गैराज (Rajesh Auto Garage) 9876543210',
        shopOwner: 'राजेश शर्मा',
        territory: 'Jaipur'
      }
    },
    {
      name: 'Case 6: Marathi + Hindi + English',
      data: {
        couponNumber: 'TEST-MIX-06',
        shopName: 'दुकान: आनंद सुपर मार्केट / सुपर स्टोर (Anand Super Market)',
        shopOwner: 'सुरेश पाटिल',
        territory: 'Solapur'
      }
    },
    {
      name: 'Case 7: Long Marathi shop name',
      data: {
        couponNumber: 'TEST-LONG-MR',
        shopName: 'छत्रपती शिवाजी महाराज कृषी सेवा केंद्र व खत बी-बियाणे विक्री केंद्र, सांगली',
        shopOwner: 'संभाजीराव गायकवाड',
        territory: 'सांगली पश्चिम'
      }
    },
    {
      name: 'Case 8: Long Hindi shop name',
      data: {
        couponNumber: 'TEST-LONG-HI',
        shopName: 'श्री खाटू श्याम जी कृपा वस्त्र भंडार एवं रेडीमेड गारमेंट्स, जयपुर रोड',
        shopOwner: 'मुरारी लाल अग्रवाल',
        territory: 'राजस्थान'
      }
    },
    {
      name: 'Case 9: Special Devanagari conjunct characters',
      data: {
        couponNumber: 'TEST-SPECIAL-09',
        shopName: 'ट्रॅक्टर, ड्रायव्हर, महाराष्ट्र, विद्या, श्री, राष्ट्रपती',
        shopOwner: 'उज्ज्वल कल्पवृक्ष',
        territory: 'ज्ञानेश्वर नगर'
      }
    },
    {
      name: 'Affected Production Coupon DM307PUHL',
      data: {
        couponNumber: 'DM307PUHL',
        customerName: 'Test Divya',
        shopName: 'बालाजी मोबाईल शॉपी',
        shopOwner: 'देशमुख',
        territory: 'Mahud Bk',
        loanNumber: '4568',
        eventDate: '2026-12-02',
        mobile: '7620022754',
        amount: '1233.76'
      }
    }
  ];

  for (const tc of testCases) {
    const pdfBuffer = await generateServerCouponPdf(tc.data);
    assert(Buffer.isBuffer(pdfBuffer), `${tc.name}: Output must be a Buffer`);
    assert(pdfBuffer.length > 5000, `${tc.name}: PDF buffer size must be > 5KB`);

    const pdfString = pdfBuffer.toString('binary');
    assert(pdfString.startsWith('%PDF-'), `${tc.name}: Must be a valid PDF document`);

    // Verify 2-page count
    const pageMatches = pdfString.match(/\/Type\s*\/Page\b/g) || [];
    assert.strictEqual(pageMatches.length, 2, `${tc.name}: PDF must contain exactly 2 pages`);

    // Verify embedded font is present
    assert(pdfString.includes('NotoSansDevanagari') || pdfString.includes('Identity-H'), `${tc.name}: Must embed Unicode Devanagari font`);

    // Verify NO Mojibake corrupted string in PDF stream
    assert(!pdfString.includes('’É>“)>‘É@'), `${tc.name}: Must NOT contain corrupted WinAnsi Mojibake`);

    console.log(`[PASS] ${tc.name}: 2-page A4 PDF generated (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);
  }

  console.log('\n================================================================');
  console.log(`ALL ${testCases.length} DEVANAGARI PDF RENDERING TESTS PASSED SUCCESSFULLY!`);
  console.log('================================================================');
}

runDevanagariTests().catch((err) => {
  console.error('[FAIL] Devanagari PDF test failed:', err);
  process.exit(1);
});
