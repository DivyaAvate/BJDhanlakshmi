const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

const artifactDir = path.resolve('C:/Users/Hp/.gemini/antigravity/brain/3c251d02-0a23-4aa8-8a0c-059917530ffd');
if (!fs.existsSync(artifactDir)) {
  fs.mkdirSync(artifactDir, { recursive: true });
}

(async () => {
  console.log('================================================================================');
  console.log(' TESTING COUPON RENDERING WITH TRANSPARENT LOGO');
  console.log('================================================================================');

  // 1. Direct SVG & PNG Generation Test
  console.log('\n[Step 1] Testing server-side coupon image generation...');
  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'admin',
    database: process.env.DB_NAME || 'dhanlakshmi_local_test'
  });

  const { getOrGenerateCouponImage, generateCouponSvg } = require('../src/server/couponImageService.ts');
  const { generateServerCouponPdf } = require('../src/server/couponPdfService.ts');

  const testData = {
    couponNumber: 'DMZYEL1FU',
    customerName: 'राहुल पाटील',
    shopName: 'श्री गणेश ट्रेडर्स',
    shopOwner: 'सचिन कदम',
    territory: 'अंबड, जालना',
    loanNumber: 'BR188183250',
    eventDate: '2026-12-16',
    customerMobile: '9876543210',
    amount: 15000,
    issuedDate: '2026-10-15'
  };

  const svg = generateCouponSvg(testData);
  const svgPath = path.join(artifactDir, 'coupon_after_transparent_logo.svg');
  fs.writeFileSync(svgPath, svg, 'utf8');
  console.log('  ✓ SVG generated and saved:', svgPath);

  // Check SVG content
  if (svg.includes('emblemCircleClip')) {
    console.log('  ✓ SVG includes circular clip path: emblemCircleClip');
  } else {
    console.warn('  ! SVG missing emblemCircleClip');
  }

  // Generate PNG
  const pngBuf = await getOrGenerateCouponImage('DMZYEL1FU', pool, 'http://localhost:5002');
  const pngPath = path.join(artifactDir, 'coupon_after_transparent_logo.png');
  fs.writeFileSync(pngPath, pngBuf);
  console.log('  ✓ PNG generated and saved:', pngPath, `(${pngBuf.length} bytes)`);

  // Generate PDF
  const pdfBuf = await generateServerCouponPdf({
    ...testData,
    mobile: testData.customerMobile,
    qrValue: 'http://localhost:5002/verify?id=DMZYEL1FU'
  });
  const pdfPath = path.join(artifactDir, 'coupon_after_transparent_logo.pdf');
  fs.writeFileSync(pdfPath, pdfBuf);
  console.log('  ✓ PDF generated and saved:', pdfPath, `(${pdfBuf.length} bytes)`);

  await pool.end();

  // 2. Browser Verification (Desktop + Mobile Chrome)
  console.log('\n[Step 2] Launching Chrome Headless for Desktop & Mobile Screenshots...');
  const userDataDir = path.resolve('scratch/chrome_qa_coupon_transparent');
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  const chromeProc = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--remote-debugging-port=9222',
    `--user-data-dir=${userDataDir}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,1200',
    'about:blank'
  ]);

  let webSocketDebuggerUrl = null;
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 500));
    try {
      const res = await fetch('http://127.0.0.1:9222/json/version');
      if (res.ok) {
        const data = await res.json();
        webSocketDebuggerUrl = data.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
  }

  if (!webSocketDebuggerUrl) {
    chromeProc.kill();
    throw new Error('Could not connect to Chrome port 9222');
  }

  const newTabRes = await fetch('http://127.0.0.1:9222/json/new', { method: 'PUT' });
  const { webSocketDebuggerUrl: pageWsUrl } = await newTabRes.json();

  const ws = new WebSocket(pageWsUrl);
  await new Promise(r => ws.onopen = r);

  let msgId = 1;
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = msgId++;
    const handler = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id === id) {
        ws.removeEventListener('message', handler);
        resolve(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('DOM.enable');

  // --- A. Desktop Capture ---
  console.log('\n[Step 2A] Capturing Desktop Viewport (1280x900)...');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });

  await send('Page.navigate', { url: 'http://localhost:5002/verify?id=DMZYEL1FU' });

  // Wait for #coupon-page-2
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 1000));
    const check = await send('Runtime.evaluate', {
      expression: '!!document.getElementById("coupon-page-2")',
      returnByValue: true
    });
    if (check?.result?.value) {
      console.log(`  Found #coupon-page-2 after ${i + 1}s`);
      break;
    }
  }

  // Ensure Page 2 tab active
  await send('Runtime.evaluate', {
    expression: `
      const buttons = Array.from(document.querySelectorAll('button'));
      const p2Btn = buttons.find(b => b.textContent.includes('Page 2'));
      if (p2Btn) p2Btn.click();
    `
  });
  await new Promise(r => setTimeout(r, 1200));

  // Desktop Card Clip
  const desktopEval = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const el = document.getElementById('coupon-page-2');
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
      })()
    `,
    returnByValue: true
  });

  const desktopClip = desktopEval?.result?.value;
  if (desktopClip) {
    const shot = await send('Page.captureScreenshot', {
      format: 'png',
      clip: {
        x: Math.max(0, desktopClip.x - 10),
        y: Math.max(0, desktopClip.y - 10),
        width: desktopClip.width + 20,
        height: desktopClip.height + 20,
        scale: 1
      }
    });
    const desktopPath = path.join(artifactDir, 'coupon_desktop_after_fix.png');
    fs.writeFileSync(desktopPath, Buffer.from(shot.data, 'base64'));
    console.log('  ✓ Desktop coupon card screenshot saved:', desktopPath);
  }

  // --- B. Mobile Chrome Capture ---
  console.log('\n[Step 2B] Capturing Mobile Chrome Viewport (390x844, iPhone / Android)...');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true
  });
  await send('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
  });

  await send('Page.navigate', { url: 'http://localhost:5002/verify?id=DMZYEL1FU' });
  await new Promise(r => setTimeout(r, 2000));

  // Ensure Page 2
  await send('Runtime.evaluate', {
    expression: `
      const buttons = Array.from(document.querySelectorAll('button'));
      const p2Btn = buttons.find(b => b.textContent.includes('Page 2'));
      if (p2Btn) p2Btn.click();
    `
  });
  await new Promise(r => setTimeout(r, 1200));

  const mobileEval = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const el = document.getElementById('coupon-page-2');
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
      })()
    `,
    returnByValue: true
  });

  const mobileClip = mobileEval?.result?.value;
  if (mobileClip) {
    const shot = await send('Page.captureScreenshot', {
      format: 'png',
      clip: {
        x: Math.max(0, mobileClip.x - 5),
        y: Math.max(0, mobileClip.y - 5),
        width: mobileClip.width + 10,
        height: mobileClip.height + 10,
        scale: 1
      }
    });
    const mobilePath = path.join(artifactDir, 'coupon_mobile_after_fix.png');
    fs.writeFileSync(mobilePath, Buffer.from(shot.data, 'base64'));
    console.log('  ✓ Mobile Chrome coupon screenshot saved:', mobilePath);
  }

  // Also capture full mobile screen
  const mobileFull = await send('Page.captureScreenshot', { format: 'png' });
  const mobileFullPath = path.join(artifactDir, 'coupon_mobile_full_screen.png');
  fs.writeFileSync(mobileFullPath, Buffer.from(mobileFull.data, 'base64'));
  console.log('  ✓ Mobile full screen screenshot saved:', mobileFullPath);

  ws.close();
  chromeProc.kill();
  console.log('\n================================================================================');
  console.log(' ALL ARTIFACTS CAPTURED SUCCESSFULLY!');
  console.log('================================================================================');
})();

