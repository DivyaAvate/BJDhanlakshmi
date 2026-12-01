const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  console.log('Capturing detailed browser screenshot of Coupon Card...');
  const userDataDir = path.resolve('scratch/chrome_qa_coupon_card');
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  const chromeProc = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--remote-debugging-port=9222',
    `--user-data-dir=${userDataDir}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1200,1600',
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

  console.log('Navigating to http://localhost:5002/verify?id=DM0001DAP ...');
  await send('Page.navigate', { url: 'http://localhost:5002/verify?id=DM0001DAP' });

  // Poll for #coupon-page-2 to mount
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 1000));
    const check = await send('Runtime.evaluate', {
      expression: '!!document.getElementById("coupon-page-2")',
      returnByValue: true
    });
    if (check?.result?.value) {
      console.log(`Found #coupon-page-2 after ${i + 1}s`);
      break;
    }
  }

  // Switch to Page 2 tab in OfficialCouponCard to spotlight Page 2
  await send('Runtime.evaluate', {
    expression: `
      const buttons = Array.from(document.querySelectorAll('button'));
      const p2Btn = buttons.find(b => b.textContent.includes('Page 2'));
      if (p2Btn) p2Btn.click();
    `
  });
  await new Promise(r => setTimeout(r, 1000));

  // Capture full page
  const pageScreenshot = await send('Page.captureScreenshot', { format: 'png' });
  const fullPagePath = path.resolve('C:/Users/Hp/.gemini/antigravity/brain/3c251d02-0a23-4aa8-8a0c-059917530ffd/coupon_verify_page_browser.png');
  fs.writeFileSync(fullPagePath, Buffer.from(pageScreenshot.data, 'base64'));
  console.log('Saved full page screenshot to:', fullPagePath);

  // Capture element clip of #coupon-page-2
  const evalResult = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const el = document.getElementById('coupon-page-2');
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      })()
    `,
    returnByValue: true
  });

  console.log('evalResult:', JSON.stringify(evalResult));
  if (evalResult && evalResult.result && evalResult.result.value) {
    const box = evalResult.result.value;
    console.log('Bounding box:', box);
    try {
      const clipScreenshot = await send('Page.captureScreenshot', {
        format: 'png',
        clip: {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
          scale: 1
        }
      });
      const clipPath = path.resolve('C:/Users/Hp/.gemini/antigravity/brain/3c251d02-0a23-4aa8-8a0c-059917530ffd/coupon_card_react_after.png');
      fs.writeFileSync(clipPath, Buffer.from(clipScreenshot.data, 'base64'));
      console.log('Saved coupon card element screenshot to:', clipPath);
    } catch (e) {
      console.error('Clip capture failed:', e.message);
    }
  } else {
    console.warn('evalResult had no value');
  }

  chromeProc.kill();
  process.exit(0);
})().catch(err => {
  console.error('Browser capture failed:', err);
  process.exit(1);
});
