/**
 * Stealth Browser v3
 * Chiến lược thông minh:
 * 1. Ưu tiên kết nối vào Chrome THẬT đang chạy (có cookies, history, fingerprint thật)
 * 2. Fallback: mở Chrome với profile đã có sẵn (đã từng dùng)
 * 3. Last resort: mở Chrome fresh với stealth injection
 */

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Các port CDP thường gặp
const KNOWN_CDP_PORTS = [18800, 9222, 9223, 9224, 9225, 9226];

const STEALTH_SCRIPT = `
(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true });
  if (!window.chrome) {
    window.chrome = {
      app: { isInstalled: false },
      runtime: {},
      loadTimes: function() { return { requestTime: Date.now()/1000, startLoadTime: Date.now()/1000, commitLoadTime: Date.now()/1000, finishDocumentLoadTime: Date.now()/1000, finishLoadTime: Date.now()/1000, firstPaintTime: Date.now()/1000, firstPaintAfterLoadTime: 0, navigationType: 'Other', wasFetchedViaSpdy: true, wasNpnNegotiated: true, npnNegotiatedProtocol: 'h2', wasAlternateProtocolAvailable: false, connectionInfo: 'h2' }; },
      csi: function() { return { onloadT: Date.now(), pageT: 1000+Math.random()*1000, startE: Date.now()-1000, tran: 15 }; },
    };
  }
  const nonce = Math.random() * 0.1;
  const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function(x,y,w,h) {
    const d = origGetImageData.call(this,x,y,w,h);
    for (let i = 0; i < d.data.length; i+=100) d.data[i] ^= Math.floor(nonce*10);
    return d;
  };
})();
`;

/**
 * Tìm Chrome thật đang chạy với CDP
 */
async function findRunningChrome() {
  for (const port of KNOWN_CDP_PORTS) {
    try {
      const http = require('http');
      const info = await new Promise((resolve, reject) => {
        const req = http.get(`http://localhost:${port}/json/version`, { timeout: 1000 }, res => {
          let data = '';
          res.on('data', d => data += d);
          res.on('end', () => { try { resolve(JSON.parse(data)); } catch { reject(); } });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(); });
      });
      if (info.Browser?.includes('Chrome')) {
        return { port, info };
      }
    } catch { continue; }
  }
  return null;
}

/**
 * Lấy danh sách tất cả tabs từ Chrome thật
 */
async function getChromeTabs(port) {
  const http = require('http');
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${port}/json/list`, { timeout: 2000 }, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve([]); }
      });
    }).on('error', () => resolve([]));
  });
}

/**
 * Kết nối vào Chrome thật, trả về browser + context
 * Mode "real": dùng Chrome đang chạy với cookies/session thật
 * Mode "stealth": mở Chrome mới với stealth patches
 */
async function connect({ 
  mode = 'auto',      // 'auto' | 'real' | 'stealth'
  profileName = 'default',
  proxy = null,
  headless = false,
  cdpPort = 9226,
} = {}) {
  
  // AUTO: thử kết nối Chrome thật trước
  if (mode === 'auto' || mode === 'real') {
    const running = await findRunningChrome();
    if (running) {
      console.log(`🔗 Kết nối Chrome thật (port ${running.port}) — ${running.info.Browser}`);
      const browser = await chromium.connectOverCDP(`http://localhost:${running.port}`);
      const contexts = browser.contexts();
      const ctx = contexts[0] || await browser.newContext();
      
      // Inject stealth vào các page hiện tại (không làm mất cookies)
      for (const page of ctx.pages()) {
        await page.addInitScript(STEALTH_SCRIPT).catch(() => {});
      }
      
      return { 
        browser, 
        context: ctx, 
        mode: 'real',
        port: running.port,
        browserInfo: running.info.Browser,
      };
    }
    
    if (mode === 'real') {
      throw new Error('Không tìm thấy Chrome đang chạy');
    }
    console.log('⚠️  Không tìm thấy Chrome thật, dùng stealth mode...');
  }

  // STEALTH: mở Chrome mới với profile đã có
  const profileDir = path.join(process.env.HOME, '.stealth-profiles', profileName);
  fs.mkdirSync(profileDir, { recursive: true });

  // Kill port cũ nếu có
  try {
    const { execSync } = require('child_process');
    execSync(`kill $(ps aux | grep "remote-debugging-port=${cdpPort}" | grep -v grep | awk '{print $2}') 2>/dev/null || true`);
    await new Promise(r => setTimeout(r, 500));
  } catch {}

  const args = [
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    '--disable-blink-features=AutomationControlled',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-infobars',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--webrtc-ip-handling-policy=disable_non_proxied_udp',
    '--lang=vi-VN',
    '--window-size=1440,900',
  ];
  if (proxy) args.push(`--proxy-server=${proxy}`);
  if (headless) args.push('--headless=new');

  console.log(`🚀 Mở Chrome stealth (port ${cdpPort}, profile: ${profileName})`);
  spawn(CHROME_PATH, args, { detached: false, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 2000));

  const browser = await chromium.connectOverCDP(`http://localhost:${cdpPort}`);
  let ctx = browser.contexts()[0] || await browser.newContext();
  await ctx.addInitScript(STEALTH_SCRIPT);
  const pages = ctx.pages();
  const page = pages[0] || await ctx.newPage();
  await page.addInitScript(STEALTH_SCRIPT);

  return {
    browser,
    context: ctx,
    mode: 'stealth',
    port: cdpPort,
  };
}

/**
 * Crawl URL — tự động dùng Chrome thật hoặc stealth
 */
async function crawl(url, options = {}) {
  const {
    waitMs = 2000,
    screenshot = false,
    screenshotPath = null,
    newTab = true,    // Mở tab mới thay vì dùng tab hiện tại
    mode = 'auto',
  } = options;

  const { browser, context, mode: connMode, port } = await connect({ mode });
  
  let page;
  if (newTab) {
    page = await context.newPage();
    await page.addInitScript(STEALTH_SCRIPT);
  } else {
    const pages = context.pages();
    page = pages[0] || await context.newPage();
  }

  console.log(`📡 [${connMode.toUpperCase()}] Fetching: ${url}`);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(waitMs);

  // Extract content
  const result = await page.evaluate(() => {
    const { Readability } = window; // Nếu có
    
    const meta = {
      title: document.title,
      url: location.href,
      description: document.querySelector('meta[name="description"]')?.content || 
                   document.querySelector('meta[property="og:description"]')?.content || '',
      ogImage: document.querySelector('meta[property="og:image"]')?.content || '',
      author: document.querySelector('meta[name="author"]')?.content || '',
      publishedTime: document.querySelector('meta[property="article:published_time"]')?.content || '',
    };

    // Main content — thử nhiều selectors
    const contentSelectors = [
      'article', 'main', '[role="main"]',
      '.article-content', '.post-content', '.entry-content',
      '.content', '#content', '.story-body',
    ];
    let contentEl = null;
    for (const sel of contentSelectors) {
      const el = document.querySelector(sel);
      if (el && el.innerText?.length > 200) { contentEl = el; break; }
    }
    const bodyText = (contentEl || document.body).innerText?.trim() || '';

    // Images
    const images = [];
    document.querySelectorAll('img[src]').forEach(img => {
      const src = img.src || '';
      if (src.startsWith('http') && img.naturalWidth > 150 &&
          !src.includes('icon') && !src.includes('logo') &&
          !src.includes('avatar') && !src.includes('emoji')) {
        images.push({ src, alt: img.alt || '', width: img.naturalWidth, height: img.naturalHeight });
      }
    });

    return { meta, bodyText: bodyText.substring(0, 5000), images: [...new Map(images.map(i => [i.src, i])).values()].slice(0, 10) };
  });

  if (screenshot) {
    const p = screenshotPath || `/tmp/crawl-${Date.now()}.png`;
    await page.screenshot({ path: p, fullPage: false });
    result.screenshotPath = p;
    console.log('📸 Screenshot:', p);
  }

  if (newTab) await page.close();
  await browser.close();

  return result;
}

/**
 * Đọc content từ tab đang mở trong Chrome thật (không navigate)
 */
async function readCurrentTab(urlPattern = null) {
  const running = await findRunningChrome();
  if (!running) throw new Error('Chrome chưa chạy');

  const browser = await chromium.connectOverCDP(`http://localhost:${running.port}`);
  const contexts = browser.contexts();
  
  let targetPage = null;
  for (const ctx of contexts) {
    for (const page of ctx.pages()) {
      if (!urlPattern || page.url().includes(urlPattern)) {
        targetPage = page;
        break;
      }
    }
    if (targetPage) break;
  }

  if (!targetPage) {
    await browser.close();
    throw new Error(`Không tìm thấy tab${urlPattern ? ' với URL: ' + urlPattern : ''}`);
  }

  console.log(`✅ Đọc tab: ${targetPage.url()}`);
  
  const result = await targetPage.evaluate(() => ({
    title: document.title,
    url: location.href,
    text: document.body.innerText?.substring(0, 8000),
    html: document.documentElement.outerHTML?.substring(0, 50000),
    images: [...document.querySelectorAll('img[src]')]
      .filter(i => i.naturalWidth > 100 && i.src.startsWith('http'))
      .map(i => ({ src: i.src, alt: i.alt }))
      .slice(0, 20),
  }));

  await browser.close();
  return result;
}

/**
 * Liệt kê tất cả tabs đang mở
 */
async function listTabs() {
  const running = await findRunningChrome();
  if (!running) { console.log('Chrome chưa chạy'); return []; }
  
  const tabs = await getChromeTabs(running.port);
  const pages = tabs.filter(t => t.type === 'page');
  
  console.log(`\n📋 ${pages.length} tabs đang mở (Chrome port ${running.port}):`);
  pages.forEach((t, i) => {
    console.log(`  [${i+1}] ${t.title?.substring(0,50)} | ${t.url?.substring(0,70)}`);
  });
  return pages;
}

// ============ CLI / TEST ============
async function main() {
  const [,, cmd, ...args] = process.argv;

  switch(cmd) {
    case 'status': {
      const running = await findRunningChrome();
      if (running) {
        console.log(`✅ Chrome đang chạy (port ${running.port}): ${running.info.Browser}`);
        await listTabs();
      } else {
        console.log('❌ Chrome chưa chạy với CDP');
      }
      break;
    }
    
    case 'tabs': {
      await listTabs();
      break;
    }
    
    case 'read': {
      const pattern = args[0];
      const result = await readCurrentTab(pattern);
      console.log('\n' + '='.repeat(60));
      console.log('📰 TITLE:', result.title);
      console.log('🔗 URL:', result.url);
      console.log('🖼️  Images:', result.images.length);
      result.images.slice(0,3).forEach((img,i) => console.log(`  [${i+1}]`, img.src.substring(0,80)));
      console.log('\n📄 TEXT (first 1000 chars):');
      console.log(result.text.substring(0, 1000));
      console.log('='.repeat(60));
      break;
    }
    
    case 'crawl': {
      const url = args[0];
      if (!url) { console.log('Usage: crawl <url>'); break; }
      const result = await crawl(url, { screenshot: true, mode: 'auto' });
      console.log('\n' + '='.repeat(60));
      console.log('📰 TITLE:', result.meta.title);
      console.log('🔗 URL:', result.meta.url);
      console.log('📝 DESC:', result.meta.description?.substring(0,150));
      console.log('🖼️  Images:', result.images.length);
      result.images.slice(0,3).forEach((img,i) => console.log(`  [${i+1}]`, img.src.substring(0,80)));
      console.log('\n📄 TEXT:');
      console.log(result.bodyText.substring(0, 1500));
      console.log('='.repeat(60));
      break;
    }

    case 'test': {
      console.log('🧪 Test mode...\n');
      const running = await findRunningChrome();
      console.log(running 
        ? `✅ Chrome thật: ${running.info.Browser} (port ${running.port})`
        : '⚠️  Chrome thật không chạy, sẽ dùng stealth mode');
      break;
    }
    
    default:
      console.log(`
🛡️  Stealth Browser v3 — Smart CDP Controller

Commands:
  node stealth-v3.js status              Kiểm tra Chrome đang chạy
  node stealth-v3.js tabs                Liệt kê tất cả tabs
  node stealth-v3.js read [url-pattern]  Đọc tab đang mở
  node stealth-v3.js crawl <url>         Crawl URL mới (dùng Chrome thật nếu có)
  node stealth-v3.js test                Test kết nối

Modes:
  auto    → Dùng Chrome thật nếu có, fallback stealth
  real    → Chỉ dùng Chrome thật (lỗi nếu không có)
  stealth → Luôn mở Chrome mới với stealth patches
      `);
  }
  process.exit(0);
}

module.exports = { connect, crawl, readCurrentTab, listTabs, findRunningChrome };
if (require.main === module) main().catch(console.error);
