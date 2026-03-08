/**
 * Stealth Browser v2
 * Dùng Chrome thật launch bằng child_process, sau đó connect qua CDP
 * Tránh hoàn toàn Playwright automation markers
 */

const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Stealth init script - inject trước mọi thứ
const STEALTH_SCRIPT = `
(() => {
  // 1. webdriver
  Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true });

  // 2. chrome object đầy đủ
  window.chrome = {
    app: { isInstalled: false, InstallState: { DISABLED:'disabled', INSTALLED:'installed', NOT_INSTALLED:'not_installed' }, RunningState: { CANNOT_RUN:'cannot_run', READY_TO_RUN:'ready_to_run', RUNNING:'running' } },
    runtime: { OnInstalledReason: {}, OnRestartRequiredReason: {}, PlatformArch: {}, PlatformNaclArch: {}, PlatformOs: {}, RequestUpdateCheckStatus: {} },
    loadTimes: function() {
      return { commitLoadTime: Date.now()/1000, connectionInfo: 'h2', finishDocumentLoadTime: Date.now()/1000, finishLoadTime: Date.now()/1000, firstPaintAfterLoadTime: 0, firstPaintTime: Date.now()/1000, navigationType: 'Other', npnNegotiatedProtocol: 'h2', requestTime: Date.now()/1000, startLoadTime: Date.now()/1000, wasAlternateProtocolAvailable: false, wasFetchedViaSpdy: true, wasNpnNegotiated: true };
    },
    csi: function() { return { onloadT: Date.now(), pageT: 1000 + Math.random()*1000, startE: Date.now()-1000, tran: 15 }; },
  };

  // 3. Plugins thật
  const fakePlugins = [
    { name: 'PDF Viewer', description: 'Portable Document Format', filename: 'internal-pdf-viewer', mimeTypes: [{type:'application/pdf', suffixes:'pdf', description:''}] },
    { name: 'Chrome PDF Viewer', description: '', filename: 'internal-pdf-viewer', mimeTypes: [{type:'application/x-google-chrome-pdf', suffixes:'pdf', description:'Portable Document Format'}] },
    { name: 'Chromium PDF Viewer', description: '', filename: 'internal-pdf-viewer', mimeTypes: [{type:'application/pdf', suffixes:'pdf', description:''}] },
    { name: 'Microsoft Edge PDF Viewer', description: '', filename: 'internal-pdf-viewer', mimeTypes: [{type:'application/pdf', suffixes:'pdf', description:''}] },
    { name: 'WebKit built-in PDF', description: '', filename: 'internal-pdf-viewer', mimeTypes: [{type:'application/pdf', suffixes:'pdf', description:''}] },
  ];
  Object.defineProperty(navigator, 'plugins', { get: () => fakePlugins, configurable: true });
  Object.defineProperty(navigator, 'mimeTypes', { get: () => fakePlugins.flatMap(p => p.mimeTypes), configurable: true });

  // 4. Languages
  Object.defineProperty(navigator, 'languages', { get: () => ['vi-VN','vi','en-US','en'], configurable: true });

  // 5. Hardware
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8, configurable: true });
  Object.defineProperty(navigator, 'deviceMemory', { get: () => 8, configurable: true });

  // 6. devicePixelRatio (Retina = 2)
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 2, configurable: true });

  // 7. Permissions fix
  if (navigator.permissions && navigator.permissions.query) {
    const origQuery = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (params) => {
      if (params.name === 'notifications') return Promise.resolve({ state: 'prompt', onchange: null });
      return origQuery(params);
    };
  }

  // 8. Canvas noise
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  const toDataURL = HTMLCanvasElement.prototype.toDataURL;
  const getImageData = CanvasRenderingContext2D.prototype.getImageData;
  const nonce = Math.random() * 0.1;
  CanvasRenderingContext2D.prototype.getImageData = function(x, y, w, h) {
    const data = getImageData.call(this, x, y, w, h);
    for (let i = 0; i < data.data.length; i += 100) {
      data.data[i] ^= Math.floor(nonce * 10);
    }
    return data;
  };

  // 9. WebGL vendor/renderer spoof
  const origGetParam = WebGLRenderingContext.prototype.getParameter;
  WebGLRenderingContext.prototype.getParameter = function(param) {
    if (param === 37445) return 'Intel Inc.'; // UNMASKED_VENDOR
    if (param === 37446) return 'Intel Iris OpenGL Engine'; // UNMASKED_RENDERER
    return origGetParam.call(this, param);
  };
  const origGetParam2 = WebGL2RenderingContext.prototype.getParameter;
  WebGL2RenderingContext.prototype.getParameter = function(param) {
    if (param === 37445) return 'Intel Inc.';
    if (param === 37446) return 'Intel Iris OpenGL Engine';
    return origGetParam2.call(this, param);
  };

  // 10. Hairline fix
  const origCreateElement = document.createElement.bind(document);
  document.createElement = function(tag, ...args) {
    const el = origCreateElement(tag, ...args);
    if (tag === 'canvas') {
      const origGetCtx = el.getContext.bind(el);
      el.getContext = function(type, ...ctxArgs) {
        const ctx = origGetCtx(type, ...ctxArgs);
        return ctx;
      };
    }
    return el;
  };

  console.log('[Stealth v2] All patches applied ✅');
})();
`;

async function launchStealthBrowser({
  profileName = 'default',
  proxy = null,
  headless = false,
  cdpPort = 9222,
} = {}) {

  const profileDir = path.join('/tmp/stealth-profiles', profileName);
  fs.mkdirSync(profileDir, { recursive: true });

  // Kill port nếu đang dùng
  try { execSync(`lsof -ti:${cdpPort} | xargs kill -9 2>/dev/null || true`); } catch(e) {}
  await new Promise(r => setTimeout(r, 500));

  const args = [
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    '--disable-blink-features=AutomationControlled',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-infobars',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-web-security',
    '--allow-running-insecure-content',
    '--webrtc-ip-handling-policy=disable_non_proxied_udp',
    '--lang=vi-VN',
    '--window-size=1440,900',
  ];

  if (proxy) args.push(`--proxy-server=${proxy}`);
  if (headless) args.push('--headless=new');

  // Launch Chrome process trực tiếp (không qua Playwright launcher)
  console.log('🚀 Launching Chrome process...');
  const chromeProc = spawn(CHROME_PATH, args, {
    detached: false,
    stdio: 'ignore',
  });

  // Đợi CDP ready
  await new Promise(r => setTimeout(r, 2000));

  // Connect qua CDP
  console.log(`🔗 Connecting via CDP to port ${cdpPort}...`);
  const browser = await chromium.connectOverCDP(`http://localhost:${cdpPort}`);
  
  let context = browser.contexts()[0];
  if (!context) context = await browser.newContext();

  // Inject stealth vào mọi page mới
  await context.addInitScript(STEALTH_SCRIPT);

  const pages = context.pages();
  const page = pages.length > 0 ? pages[0] : await context.newPage();

  // Inject vào page hiện tại luôn
  await page.addInitScript(STEALTH_SCRIPT);

  console.log(`✅ Stealth browser ready!`);
  console.log(`📁 Profile: ${profileDir}`);
  console.log(`🌐 CDP: ws://localhost:${cdpPort}`);
  console.log(`🛡️  Stealth: ON (Chrome native, no Playwright markers)`);

  return { browser, context, page, chromeProc };
}

// ============ TEST ============
async function test() {
  const { browser, page } = await launchStealthBrowser({
    profileName: 'test-v2',
    headless: false,
    cdpPort: 9223,
  });

  console.log('\n🔍 Test 1: bot.sannysoft.com');
  await page.goto('https://bot.sannysoft.com/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: '/tmp/test-sannysoft-v2.png', fullPage: true });
  console.log('📸 Saved: /tmp/test-sannysoft-v2.png');

  console.log('\n🔍 Test 2: Check webdriver value');
  const webdriver = await page.evaluate(() => navigator.webdriver);
  const plugins = await page.evaluate(() => navigator.plugins.length);
  const languages = await page.evaluate(() => navigator.languages.join(', '));
  console.log(`  navigator.webdriver = ${webdriver}`);
  console.log(`  navigator.plugins.length = ${plugins}`);
  console.log(`  navigator.languages = ${languages}`);

  await page.waitForTimeout(5000);
  await browser.close();
  console.log('\n✅ Done!');
  process.exit(0);
}

module.exports = { launchStealthBrowser };
if (require.main === module) test().catch(console.error);
