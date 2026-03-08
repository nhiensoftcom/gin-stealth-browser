/**
 * Stealth Browser API
 * Clean REST API cho AI agents điều khiển browser
 * 
 * Opensource core: Playwright (microsoft/playwright)
 * 
 * Endpoints:
 *   POST /session/create      - Tạo session mới
 *   POST /session/:id/destroy - Đóng session
 *   GET  /sessions            - Liệt kê sessions
 * 
 *   POST /browser/navigate    - Điều hướng URL
 *   POST /browser/screenshot  - Chụp màn hình
 *   POST /browser/click       - Click element
 *   POST /browser/type        - Gõ text
 *   POST /browser/scroll      - Scroll trang
 *   POST /browser/hover       - Hover element
 *   POST /browser/select      - Select dropdown
 *   POST /browser/wait        - Đợi element
 *   POST /browser/evaluate    - Chạy JS
 *   POST /browser/extract     - Extract content (text/links/images)
 *   POST /browser/pdf         - Export PDF
 *   GET  /browser/tabs        - Liệt kê tabs
 *   POST /browser/tab/new     - Mở tab mới
 *   POST /browser/tab/switch  - Chuyển tab
 *   POST /browser/tab/close   - Đóng tab
 */

const http = require('http');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// ─── Config ───────────────────────────────────────────────────────────────────
const PORT = 3721;
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PROFILES_DIR = path.join(process.env.HOME, '.stealth-profiles');
const SCREENSHOTS_DIR = '/tmp/stealth-screenshots';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

// ─── Stealth Script ───────────────────────────────────────────────────────────
const STEALTH_SCRIPT = `(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true });
  if (!window.chrome) window.chrome = {
    runtime: {}, app: { isInstalled: false },
    loadTimes: () => ({ requestTime: Date.now()/1000, startLoadTime: Date.now()/1000, commitLoadTime: Date.now()/1000, finishDocumentLoadTime: Date.now()/1000, finishLoadTime: Date.now()/1000, firstPaintTime: Date.now()/1000, firstPaintAfterLoadTime: 0, navigationType: 'Other', wasFetchedViaSpdy: true, wasNpnNegotiated: true, npnNegotiatedProtocol: 'h2', wasAlternateProtocolAvailable: false, connectionInfo: 'h2' }),
    csi: () => ({ onloadT: Date.now(), pageT: 1000 + Math.random()*1000, startE: Date.now()-1000, tran: 15 }),
  };
  Object.defineProperty(navigator, 'plugins', { get: () => [{name:'PDF Viewer'},{name:'Chrome PDF Viewer'},{name:'Chromium PDF Viewer'},{name:'Microsoft Edge PDF Viewer'},{name:'WebKit built-in PDF'}], configurable: true });
  Object.defineProperty(navigator, 'languages', { get: () => ['vi-VN','vi','en-US','en'], configurable: true });
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8, configurable: true });
  Object.defineProperty(navigator, 'deviceMemory', { get: () => 8, configurable: true });
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 2, configurable: true });
  const nonce = Math.random() * 0.1;
  const _getImageData = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function(x,y,w,h) {
    const d = _getImageData.call(this,x,y,w,h);
    for (let i = 0; i < d.data.length; i += 100) d.data[i] ^= Math.floor(nonce * 10);
    return d;
  };
})();`;

// ─── Session Manager ──────────────────────────────────────────────────────────
class SessionManager {
  constructor() {
    this.sessions = new Map(); // id → { browser, context, pages, chromeProc, profile, createdAt }
  }

  async create({ profile = 'default', proxy = null, cdpPort = null, connectReal = true } = {}) {
    const id = `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    let browser, context;

    // Thử kết nối Chrome thật trước
    if (connectReal) {
      const realPort = await this._findRealChrome();
      if (realPort) {
        browser = await chromium.connectOverCDP(`http://localhost:${realPort}`);
        context = browser.contexts()[0] || await browser.newContext();
        await context.addInitScript(STEALTH_SCRIPT);
        this.sessions.set(id, { browser, context, pages: new Map(), profile: 'real:' + realPort, createdAt: Date.now(), mode: 'real' });
        console.log(`[Session] Created ${id} → real Chrome :${realPort}`);
        return { id, mode: 'real', port: realPort };
      }
    }

    // Fallback: launch stealth Chrome với profile
    const port = cdpPort || (9240 + this.sessions.size);
    const profileDir = path.join(PROFILES_DIR, profile);
    fs.mkdirSync(profileDir, { recursive: true });

    const args = [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      '--disable-blink-features=AutomationControlled',
      '--no-first-run', '--no-default-browser-check', '--disable-infobars',
      '--no-sandbox', '--disable-dev-shm-usage',
      '--webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--lang=vi-VN', '--window-size=1440,900',
    ];
    if (proxy) args.push(`--proxy-server=${proxy}`);

    const proc = spawn(CHROME_PATH, args, { detached: false, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 2000));

    browser = await chromium.connectOverCDP(`http://localhost:${port}`);
    context = browser.contexts()[0] || await browser.newContext();
    await context.addInitScript(STEALTH_SCRIPT);

    this.sessions.set(id, { browser, context, pages: new Map(), chromeProc: proc, profile, createdAt: Date.now(), mode: 'stealth', port });
    console.log(`[Session] Created ${id} → stealth Chrome :${port} (profile: ${profile})`);
    return { id, mode: 'stealth', port, profile };
  }

  async destroy(id) {
    const session = this.sessions.get(id);
    if (!session) throw new Error(`Session not found: ${id}`);
    await session.browser.close().catch(() => {});
    if (session.chromeProc) session.chromeProc.kill();
    this.sessions.delete(id);
    console.log(`[Session] Destroyed ${id}`);
  }

  get(id) {
    const s = this.sessions.get(id);
    if (!s) throw new Error(`Session not found: ${id}`);
    return s;
  }

  list() {
    return [...this.sessions.entries()].map(([id, s]) => ({
      id, mode: s.mode, profile: s.profile,
      port: s.port || null,
      createdAt: new Date(s.createdAt).toISOString(),
      uptime: Math.floor((Date.now() - s.createdAt) / 1000) + 's',
    }));
  }

  async getPage(sessionId, tabId = null) {
    const s = this.get(sessionId);
    if (tabId) {
      const page = s.pages.get(tabId);
      if (!page) throw new Error(`Tab not found: ${tabId}`);
      return page;
    }
    // Default: active tab
    const pages = s.context.pages();
    return pages[pages.length - 1] || await s.context.newPage();
  }

  async _findRealChrome() {
    for (const port of [18800, 9222, 9223, 9224, 9225]) {
      try {
        const info = await this._cdpInfo(port);
        if (info?.Browser?.includes('Chrome')) return port;
      } catch {}
    }
    return null;
  }

  _cdpInfo(port) {
    return new Promise((resolve, reject) => {
      const req = http.get(`http://localhost:${port}/json/version`, { timeout: 800 }, res => {
        let d = '';
        res.on('data', c => d += c);
        res.on('end', () => { try { resolve(JSON.parse(d)); } catch { reject(); } });
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(); });
    });
  }
}

// ─── Browser Actions ──────────────────────────────────────────────────────────
class BrowserActions {
  constructor(sessions) {
    this.sessions = sessions;
  }

  async navigate({ session, url, waitUntil = 'domcontentloaded', timeout = 30000, tabId = null }) {
    const page = await this.sessions.getPage(session, tabId);
    await page.addInitScript(STEALTH_SCRIPT);
    const resp = await page.goto(url, { waitUntil, timeout });
    const title = await page.title();
    return { url: page.url(), title, status: resp?.status() };
  }

  async screenshot({ session, tabId = null, fullPage = false, selector = null, format = 'png', quality = 85 }) {
    const page = await this.sessions.getPage(session, tabId);
    const filename = `${Date.now()}.${format}`;
    const filepath = path.join(SCREENSHOTS_DIR, filename);

    const opts = { path: filepath, type: format };
    if (format === 'jpeg') opts.quality = quality;
    if (fullPage) opts.fullPage = true;

    if (selector) {
      const el = await page.$(selector);
      if (!el) throw new Error(`Element not found: ${selector}`);
      await el.screenshot(opts);
    } else {
      await page.screenshot(opts);
    }

    const buffer = fs.readFileSync(filepath);
    return {
      path: filepath,
      base64: buffer.toString('base64'),
      mimeType: `image/${format}`,
      size: buffer.length,
    };
  }

  async click({ session, selector, tabId = null, button = 'left', clickCount = 1, delay = 0, position = null }) {
    const page = await this.sessions.getPage(session, tabId);
    const opts = { button, clickCount, delay };
    if (position) opts.position = position;

    if (selector.startsWith('//') || selector.startsWith('(//')) {
      await page.locator(`xpath=${selector}`).click(opts);
    } else {
      await page.click(selector, opts);
    }
    return { clicked: selector };
  }

  async type({ session, selector, text, tabId = null, delay = 50, clear = false }) {
    const page = await this.sessions.getPage(session, tabId);
    if (clear) await page.fill(selector, '');
    await page.type(selector, text, { delay });
    return { typed: text.length + ' chars' };
  }

  async fill({ session, selector, value, tabId = null }) {
    const page = await this.sessions.getPage(session, tabId);
    await page.fill(selector, value);
    return { filled: selector };
  }

  async scroll({ session, tabId = null, x = 0, y = 300, selector = null, behavior = 'smooth' }) {
    const page = await this.sessions.getPage(session, tabId);
    if (selector) {
      await page.$eval(selector, (el, b) => el.scrollBy({ top: b, behavior: 'smooth' }), y);
    } else {
      await page.evaluate(({ x, y, behavior }) => window.scrollBy({ left: x, top: y, behavior }), { x, y, behavior });
    }
    return { scrolled: { x, y } };
  }

  async scrollTo({ session, tabId = null, x = 0, y = 0 }) {
    const page = await this.sessions.getPage(session, tabId);
    await page.evaluate(({ x, y }) => window.scrollTo({ left: x, top: y, behavior: 'smooth' }), { x, y });
    return { scrolledTo: { x, y } };
  }

  async hover({ session, selector, tabId = null }) {
    const page = await this.sessions.getPage(session, tabId);
    await page.hover(selector);
    return { hovered: selector };
  }

  async select({ session, selector, value, tabId = null }) {
    const page = await this.sessions.getPage(session, tabId);
    const selected = await page.selectOption(selector, value);
    return { selected };
  }

  async drag({ session, tabId = null, startX, startY, endX, endY, steps = 40, delayMs = 10 }) {
    const page = await this.sessions.getPage(session, tabId);
    // Human-like drag using Playwright mouse API
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    // Move in steps with slight random jitter
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      // easeInOut
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      const x = startX + (endX - startX) * ease + (Math.random() - 0.5) * 2;
      const y = startY + (endY - startY) * ease + (Math.random() - 0.5) * 1;
      await page.mouse.move(x, y);
      await page.waitForTimeout(delayMs + Math.random() * 5);
    }
    await page.mouse.move(endX, endY);
    await page.mouse.up();
    return { dragged: { from: { x: startX, y: startY }, to: { x: endX, y: endY }, steps } };
  }

  async mouseMove({ session, tabId = null, x, y }) {
    const page = await this.sessions.getPage(session, tabId);
    await page.mouse.move(x, y);
    return { moved: { x, y } };
  }

  async mouseDown({ session, tabId = null, x, y, button = 'left' }) {
    const page = await this.sessions.getPage(session, tabId);
    if (x !== undefined) await page.mouse.move(x, y);
    await page.mouse.down({ button });
    return { down: { x, y, button } };
  }

  async mouseUp({ session, tabId = null, x, y, button = 'left' }) {
    const page = await this.sessions.getPage(session, tabId);
    if (x !== undefined) await page.mouse.move(x, y);
    await page.mouse.up({ button });
    return { up: { x, y, button } };
  }

  async press({ session, key, tabId = null, selector = null }) {
    const page = await this.sessions.getPage(session, tabId);
    if (selector) await page.press(selector, key);
    else await page.keyboard.press(key);
    return { pressed: key };
  }

  async wait({ session, tabId = null, selector = null, state = 'visible', timeout = 10000, ms = null }) {
    const page = await this.sessions.getPage(session, tabId);
    if (ms) {
      await page.waitForTimeout(ms);
      return { waited: ms + 'ms' };
    }
    if (selector) {
      await page.waitForSelector(selector, { state, timeout });
      return { found: selector };
    }
    await page.waitForLoadState('networkidle', { timeout });
    return { waited: 'networkidle' };
  }

  async evaluate({ session, script, tabId = null, args = [] }) {
    const page = await this.sessions.getPage(session, tabId);
    const result = await page.evaluate(new Function('...args', script), ...args);
    return { result };
  }

  async extract({ session, tabId = null, mode = 'auto' }) {
    const page = await this.sessions.getPage(session, tabId);

    const data = await page.evaluate((extractMode) => {
      const meta = {
        title: document.title,
        url: location.href,
        description: document.querySelector('meta[name="description"]')?.content || document.querySelector('meta[property="og:description"]')?.content || '',
        ogImage: document.querySelector('meta[property="og:image"]')?.content || '',
        author: document.querySelector('meta[name="author"]')?.content || '',
        publishedTime: document.querySelector('meta[property="article:published_time"]')?.content || '',
      };

      // Text content
      const contentEl = ['article','main','[role="main"]','.article-content','.post-content','.content','#content']
        .map(s => document.querySelector(s))
        .find(el => el?.innerText?.length > 200);
      const text = (contentEl || document.body).innerText?.trim() || '';

      // Links
      const links = [...document.querySelectorAll('a[href]')]
        .map(a => ({ text: a.innerText?.trim().substring(0,100), href: a.href }))
        .filter(l => l.href.startsWith('http') && l.text)
        .slice(0, 50);

      // Images
      const images = [...document.querySelectorAll('img[src]')]
        .filter(img => img.naturalWidth > 100 && img.src.startsWith('http'))
        .map(img => ({ src: img.src, alt: img.alt || '', width: img.naturalWidth, height: img.naturalHeight }))
        .slice(0, 20);

      // Headings structure
      const headings = [...document.querySelectorAll('h1,h2,h3')]
        .map(h => ({ level: h.tagName, text: h.innerText?.trim().substring(0, 200) }))
        .filter(h => h.text)
        .slice(0, 20);

      return { meta, text: text.substring(0, 10000), links, images, headings };
    }, mode);

    return data;
  }

  async pdf({ session, tabId = null, format = 'A4', printBackground = true }) {
    const page = await this.sessions.getPage(session, tabId);
    const filename = `${Date.now()}.pdf`;
    const filepath = path.join(SCREENSHOTS_DIR, filename);
    await page.pdf({ path: filepath, format, printBackground });
    const buffer = fs.readFileSync(filepath);
    return { path: filepath, base64: buffer.toString('base64'), size: buffer.length };
  }

  // ─── Tab Management ────────────────────────────────────────────────────────
  async tabs({ session }) {
    const s = this.sessions.get(session);
    const pages = s.context.pages();
    return pages.map((p, i) => ({
      index: i,
      url: p.url(),
      title: p.title(),
    }));
  }

  async newTab({ session, url = null }) {
    const s = this.sessions.get(session);
    const page = await s.context.newPage();
    await page.addInitScript(STEALTH_SCRIPT);
    const tabId = `t_${Date.now()}`;
    s.pages.set(tabId, page);
    if (url) await page.goto(url, { waitUntil: 'domcontentloaded' });
    return { tabId, url: page.url() };
  }

  async switchTab({ session, index }) {
    const s = this.sessions.get(session);
    const pages = s.context.pages();
    if (index >= pages.length) throw new Error(`Tab index out of range: ${index}`);
    await pages[index].bringToFront();
    return { switched: index, url: pages[index].url() };
  }

  async closeTab({ session, index = null, tabId = null }) {
    const s = this.sessions.get(session);
    if (tabId) {
      const page = s.pages.get(tabId);
      if (page) { await page.close(); s.pages.delete(tabId); }
    } else {
      const pages = s.context.pages();
      if (index !== null && pages[index]) await pages[index].close();
    }
    return { closed: tabId || index };
  }
}

// ─── HTTP Router ──────────────────────────────────────────────────────────────
const sessions = new SessionManager();
const actions = new BrowserActions(sessions);

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(new Error('Invalid JSON')); }
    });
  });
}

function respond(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify({ ok: status < 400, ...data }));
}

function err(res, message, status = 400) {
  respond(res, { error: message }, status);
}

const server = http.createServer(async (req, res) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,DELETE', 'Access-Control-Allow-Headers': 'Content-Type' });
    res.end(); return;
  }

  const url = req.url.split('?')[0];
  const method = req.method;

  try {
    let body = {};
    if (method === 'POST') body = await parseBody(req);

    // ── Session Routes ──
    if (method === 'GET' && url === '/sessions') {
      return respond(res, { sessions: sessions.list() });
    }
    if (method === 'POST' && url === '/session/create') {
      const result = await sessions.create(body);
      return respond(res, result, 201);
    }
    const destroyMatch = url.match(/^\/session\/(.+)\/destroy$/);
    if (method === 'POST' && destroyMatch) {
      await sessions.destroy(destroyMatch[1]);
      return respond(res, { destroyed: destroyMatch[1] });
    }

    // ── Browser Routes ──
    if (method === 'POST' && url === '/browser/navigate') {
      return respond(res, await actions.navigate(body));
    }
    if (method === 'POST' && url === '/browser/screenshot') {
      return respond(res, await actions.screenshot(body));
    }
    if (method === 'POST' && url === '/browser/click') {
      return respond(res, await actions.click(body));
    }
    if (method === 'POST' && url === '/browser/type') {
      return respond(res, await actions.type(body));
    }
    if (method === 'POST' && url === '/browser/fill') {
      return respond(res, await actions.fill(body));
    }
    if (method === 'POST' && url === '/browser/scroll') {
      return respond(res, await actions.scroll(body));
    }
    if (method === 'POST' && url === '/browser/scroll-to') {
      return respond(res, await actions.scrollTo(body));
    }
    if (method === 'POST' && url === '/browser/hover') {
      return respond(res, await actions.hover(body));
    }
    if (method === 'POST' && url === '/browser/drag') {
      return respond(res, await actions.drag(body));
    }
    if (method === 'POST' && url === '/browser/mouse/move') {
      return respond(res, await actions.mouseMove(body));
    }
    if (method === 'POST' && url === '/browser/mouse/down') {
      return respond(res, await actions.mouseDown(body));
    }
    if (method === 'POST' && url === '/browser/mouse/up') {
      return respond(res, await actions.mouseUp(body));
    }
    if (method === 'POST' && url === '/browser/select') {
      return respond(res, await actions.select(body));
    }
    if (method === 'POST' && url === '/browser/press') {
      return respond(res, await actions.press(body));
    }
    if (method === 'POST' && url === '/browser/wait') {
      return respond(res, await actions.wait(body));
    }
    if (method === 'POST' && url === '/browser/evaluate') {
      return respond(res, await actions.evaluate(body));
    }
    if (method === 'POST' && url === '/browser/extract') {
      return respond(res, await actions.extract(body));
    }
    if (method === 'POST' && url === '/browser/pdf') {
      return respond(res, await actions.pdf(body));
    }

    // ── Tab Routes ──
    if (method === 'GET' && url.startsWith('/browser/tabs')) {
      const session = new URL('http://x' + req.url).searchParams.get('session');
      return respond(res, { tabs: await actions.tabs({ session }) });
    }
    if (method === 'POST' && url === '/browser/tab/new') {
      return respond(res, await actions.newTab(body));
    }
    if (method === 'POST' && url === '/browser/tab/switch') {
      return respond(res, await actions.switchTab(body));
    }
    if (method === 'POST' && url === '/browser/tab/close') {
      return respond(res, await actions.closeTab(body));
    }

    // ── Health ──
    if (url === '/health') {
      return respond(res, { status: 'ok', sessions: sessions.sessions.size, uptime: process.uptime() });
    }

    // ── Docs ──
    if (url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(DOCS);
      return;
    }

    err(res, `Not found: ${method} ${url}`, 404);

  } catch (e) {
    console.error('[Error]', e.message);
    err(res, e.message, 500);
  }
});

const DOCS = `
🛡️  Stealth Browser API — v1.0
Port: ${PORT}

SESSION
  GET  /sessions                     List all sessions
  POST /session/create               Create session
       { profile, proxy, connectReal }
  POST /session/:id/destroy          Destroy session

NAVIGATION
  POST /browser/navigate             Go to URL
       { session, url, waitUntil, timeout }

INTERACTION
  POST /browser/click                Click element
       { session, selector, button, clickCount }
  POST /browser/type                 Type text (human-like)
       { session, selector, text, delay, clear }
  POST /browser/fill                 Fill input instantly
       { session, selector, value }
  POST /browser/scroll               Scroll by amount
       { session, x, y, selector }
  POST /browser/scroll-to            Scroll to position
       { session, x, y }
  POST /browser/hover                Hover element
       { session, selector }
  POST /browser/select               Select dropdown
       { session, selector, value }
  POST /browser/press                Press keyboard key
       { session, key, selector }
  POST /browser/wait                 Wait for element/state
       { session, selector, state, timeout, ms }

CAPTURE
  POST /browser/screenshot           Take screenshot
       { session, fullPage, selector, format, quality }
  POST /browser/pdf                  Export as PDF
       { session, format }

EXTRACT
  POST /browser/extract              Extract page content
       { session }
       → { meta, text, links, images, headings }

JAVASCRIPT
  POST /browser/evaluate             Run JS in page
       { session, script, args }

TABS
  GET  /browser/tabs?session=:id     List tabs
  POST /browser/tab/new              Open new tab
       { session, url }
  POST /browser/tab/switch           Switch tab
       { session, index }
  POST /browser/tab/close            Close tab
       { session, index }

HEALTH
  GET  /health
`;

server.listen(PORT, () => {
  console.log(`\n🛡️  Stealth Browser API`);
  console.log(`📡 Listening: http://localhost:${PORT}`);
  console.log(`📖 Docs: http://localhost:${PORT}/`);
  console.log(`\nReady for AI agents!\n`);
});

module.exports = { sessions, actions };
