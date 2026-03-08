/**
 * Stealth Profile Manager v2
 * Tích hợp: profile management + warm up + launch
 */

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const { warmProfile, getWarmStatus, isProfileWarm } = require('./warmer');
const path = require('path');
const fs = require('fs');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PROFILES_DIR = path.join(process.env.HOME, '.stealth-profiles');

const STEALTH_SCRIPT = `
(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true });
  if (!window.chrome) window.chrome = { runtime: {}, loadTimes: function(){return{requestTime:Date.now()/1000,startLoadTime:Date.now()/1000,commitLoadTime:Date.now()/1000,finishDocumentLoadTime:Date.now()/1000,finishLoadTime:Date.now()/1000,firstPaintTime:Date.now()/1000,firstPaintAfterLoadTime:0,navigationType:'Other',wasFetchedViaSpdy:true,wasNpnNegotiated:true,npnNegotiatedProtocol:'h2',wasAlternateProtocolAvailable:false,connectionInfo:'h2'};}, csi: function(){return{onloadT:Date.now(),pageT:1000,startE:Date.now()-1000,tran:15};}, app:{isInstalled:false} };
  Object.defineProperty(navigator, 'plugins', { get: () => [{name:'PDF Viewer'},{name:'Chrome PDF Viewer'},{name:'Chromium PDF Viewer'},{name:'Microsoft Edge PDF Viewer'},{name:'WebKit built-in PDF'}], configurable: true });
  Object.defineProperty(navigator, 'languages', { get: () => ['vi-VN','vi','en-US','en'], configurable: true });
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8, configurable: true });
  Object.defineProperty(navigator, 'deviceMemory', { get: () => 8, configurable: true });
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 2, configurable: true });
  if (navigator.permissions?.query) {
    const orig = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (p) => p.name === 'notifications' ? Promise.resolve({state:'prompt'}) : orig(p);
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

function loadConfig() {
  const f = path.join(PROFILES_DIR, 'profiles.json');
  if (!fs.existsSync(f)) return {};
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

function saveConfig(profiles) {
  fs.mkdirSync(PROFILES_DIR, { recursive: true });
  fs.writeFileSync(path.join(PROFILES_DIR, 'profiles.json'), JSON.stringify(profiles, null, 2));
}

function listProfiles() {
  const configs = loadConfig();
  const dirs = fs.existsSync(PROFILES_DIR) 
    ? fs.readdirSync(PROFILES_DIR).filter(d => fs.statSync(path.join(PROFILES_DIR, d)).isDirectory())
    : [];

  const profiles = {};
  dirs.forEach(id => {
    profiles[id] = {
      id,
      name: configs[id]?.name || id,
      proxy: configs[id]?.proxy || null,
      notes: configs[id]?.notes || '',
      warmStatus: getWarmStatus(id),
      isWarm: isProfileWarm(id),
    };
  });
  return profiles;
}

async function launchProfile(profileId, { cdpPort = 9230, headless = false, proxy = null } = {}) {
  const profileDir = path.join(PROFILES_DIR, profileId);
  fs.mkdirSync(profileDir, { recursive: true });

  const configs = loadConfig();
  const config = configs[profileId] || {};
  const effectiveProxy = proxy || config.proxy;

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
  if (effectiveProxy) args.push(`--proxy-server=${effectiveProxy}`);
  if (headless) args.push('--headless=new');

  console.log(`🚀 Launching profile: ${config.name || profileId}`);
  if (isProfileWarm(profileId)) {
    console.log(`🔥 Profile is WARM — có cookies & history`);
  } else {
    console.log(`❄️  Profile is COLD — nên warm trước: node manager.js warm ${profileId}`);
  }

  const proc = spawn(CHROME_PATH, args, { detached: false, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 2000));

  const browser = await chromium.connectOverCDP(`http://localhost:${cdpPort}`);
  let ctx = browser.contexts()[0] || await browser.newContext();
  await ctx.addInitScript(STEALTH_SCRIPT);

  const pages = ctx.pages();
  const page = pages[0] || await ctx.newPage();
  await page.addInitScript(STEALTH_SCRIPT);

  console.log(`✅ Profile ready!`);
  console.log(`   CDP: ws://localhost:${cdpPort}`);
  console.log(`   Profile dir: ${profileDir}`);

  return { browser, context: ctx, page, proc };
}

// ============ CLI ============
async function main() {
  const [,, cmd, arg1, arg2] = process.argv;

  switch(cmd) {
    case 'create': {
      const name = arg1 || 'New Profile';
      const id = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      const proxy = arg2 || null;
      const configs = loadConfig();
      const profileDir = path.join(PROFILES_DIR, id);
      fs.mkdirSync(profileDir, { recursive: true });
      configs[id] = { id, name, proxy, createdAt: new Date().toISOString() };
      saveConfig(configs);
      console.log(`✅ Profile created: ${name} (${id})`);
      console.log(`💡 Tip: warm it first → node manager.js warm ${id}`);
      break;
    }

    case 'list': {
      const profiles = listProfiles();
      const list = Object.values(profiles);
      if (!list.length) { console.log('Chưa có profile nào. Tạo: node manager.js create <name>'); break; }
      console.log('\n📋 Profiles:\n');
      list.forEach(p => {
        const warmIcon = p.isWarm ? '🔥' : '❄️ ';
        const warmInfo = p.warmStatus 
          ? `${p.warmStatus.pagesVisited} pages, ${new Date(p.warmStatus.lastWarmed).toLocaleDateString('vi-VN')}`
          : 'Never warmed';
        console.log(`  ${warmIcon} [${p.id}]`);
        console.log(`     Name: ${p.name}`);
        console.log(`     Proxy: ${p.proxy || 'none'}`);
        console.log(`     Warm: ${warmInfo}`);
        if (p.notes) console.log(`     Notes: ${p.notes}`);
        console.log();
      });
      break;
    }

    case 'warm': {
      if (!arg1) { console.log('Usage: warm <profile-id> [light|medium|heavy]'); break; }
      const intensity = arg2 || 'medium';
      await warmProfile(arg1, { intensity, cdpPort: 9231 });
      break;
    }

    case 'launch': {
      if (!arg1) { console.log('Usage: launch <profile-id> [port]'); break; }
      const port = parseInt(arg2) || 9230;
      const { browser } = await launchProfile(arg1, { cdpPort: port });
      console.log('\nPress Ctrl+C to close');
      process.on('SIGINT', async () => { await browser.close(); process.exit(0); });
      await new Promise(() => {}); // Keep alive
      break;
    }

    default:
      console.log(`
🛡️  Stealth Profile Manager v2

Commands:
  node manager.js create <name> [proxy]    Tạo profile mới
  node manager.js list                     Xem tất cả profiles
  node manager.js warm <id> [intensity]    Warm up profile (tạo history/cookies)
  node manager.js launch <id> [port]       Mở browser với profile đó

Workflow đúng:
  1. create   → Tạo profile
  2. warm     → Cho duyệt web tự nhiên ~5-15 phút
  3. launch   → Dùng profile (có cookies, history → không bị detect)
  4. Re-warm  → Mỗi 24h warm lại để giữ "freshness"
      `);
  }
}

module.exports = { launchProfile, listProfiles };
if (require.main === module) main().catch(console.error);
