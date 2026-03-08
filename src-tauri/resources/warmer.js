/**
 * Profile Warmer
 * Tạo "warm profile" — simulate người dùng thật:
 * - Duyệt web tự nhiên (Google, news, youtube...)
 * - Tạo lịch sử, cookies, localStorage
 * - Mouse movement, scroll tự nhiên
 * - Timing ngẫu nhiên như người thật
 */

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PROFILES_DIR = path.join(process.env.HOME, '.stealth-profiles');

// Danh sách trang để "warm up" — như người bình thường duyệt web
const WARM_URLS = [
  // Search engines
  'https://www.google.com',
  'https://www.google.com/search?q=weather+ho+chi+minh',
  'https://www.google.com/search?q=tin+tuc+viet+nam+hom+nay',
  
  // News sites VN
  'https://vnexpress.net',
  'https://tuoitre.vn',
  'https://dantri.com.vn',
  'https://thanhnien.vn',
  
  // International
  'https://www.youtube.com',
  'https://github.com',
  'https://stackoverflow.com',
  
  // Social (build cookies)
  'https://www.facebook.com',
  'https://twitter.com',
  'https://www.reddit.com',
];

// Random delay giống người thật
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randFloat = (min, max) => Math.random() * (max - min) + min;

/**
 * Simulate human mouse movement
 */
async function humanMouseMove(page) {
  const moves = rand(3, 8);
  for (let i = 0; i < moves; i++) {
    await page.mouse.move(
      rand(100, 1300),
      rand(100, 800),
      { steps: rand(10, 30) }
    );
    await sleep(rand(50, 200));
  }
}

/**
 * Simulate human scroll
 */
async function humanScroll(page) {
  const scrolls = rand(2, 6);
  for (let i = 0; i < scrolls; i++) {
    const direction = Math.random() > 0.2 ? 1 : -1; // Mostly scroll down
    const amount = rand(200, 800) * direction;
    await page.evaluate((y) => window.scrollBy({ top: y, behavior: 'smooth' }), amount);
    await sleep(rand(500, 2000));
    
    // Đôi khi hover vào link
    if (Math.random() > 0.6) {
      await humanMouseMove(page);
    }
  }
}

/**
 * Visit một trang như người thật
 */
async function visitPage(page, url, options = {}) {
  const {
    minTime = 3000,
    maxTime = 12000,
    scroll = true,
    mouseMove = true,
    clickLinks = false,
  } = options;

  try {
    console.log(`   🌐 Visiting: ${url}`);
    await page.goto(url, { 
      waitUntil: 'domcontentloaded',
      timeout: 20000 
    });
    
    // Đợi page render
    await sleep(rand(1000, 2000));

    if (mouseMove) await humanMouseMove(page);
    if (scroll) await humanScroll(page);

    // Đọc nội dung (simulate reading time)
    const readTime = rand(minTime, maxTime);
    await sleep(readTime);

    // Đôi khi click vào link internal
    if (clickLinks && Math.random() > 0.5) {
      try {
        const links = await page.$$eval('a[href]', els => 
          els
            .filter(a => {
              const href = a.href;
              return href && href.startsWith(location.origin) && 
                     !href.includes('logout') && !href.includes('login') &&
                     !href.includes('signup') && !href.includes('register');
            })
            .slice(0, 5)
            .map(a => a.href)
        );
        
        if (links.length > 0) {
          const link = links[rand(0, links.length - 1)];
          console.log(`   → Click: ${link.substring(0, 60)}`);
          await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await sleep(rand(2000, 6000));
          await humanScroll(page);
        }
      } catch {}
    }

    return true;
  } catch (err) {
    console.log(`   ⚠️  Skip ${url}: ${err.message.substring(0, 50)}`);
    return false;
  }
}

/**
 * Warm up một profile
 * Tạo lịch sử, cookies, làm cho profile trông như người thật
 */
async function warmProfile(profileName, options = {}) {
  const {
    intensity = 'medium',  // 'light' | 'medium' | 'heavy'
    customUrls = [],
    cdpPort = 9230,
    headless = false,
  } = options;

  const profileDir = path.join(PROFILES_DIR, profileName);
  fs.mkdirSync(profileDir, { recursive: true });

  // Số trang duyệt theo intensity
  const pageCounts = { light: 5, medium: 12, heavy: 25 };
  const pageCount = pageCounts[intensity] || 12;

  // Mix custom URLs + warm URLs
  const urls = [...customUrls];
  const warmPool = [...WARM_URLS];
  
  // Shuffle và lấy đủ số trang
  while (urls.length < pageCount) {
    const idx = rand(0, warmPool.length - 1);
    urls.push(warmPool[idx]);
  }

  console.log(`\n🔥 Warming profile: "${profileName}"`);
  console.log(`   Intensity: ${intensity} (${pageCount} pages)`);
  console.log(`   Profile: ${profileDir}\n`);

  // Launch Chrome với profile này
  const args = [
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    '--disable-blink-features=AutomationControlled',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-infobars',
    '--no-sandbox',
    '--lang=vi-VN',
    '--window-size=1440,900',
  ];
  if (headless) args.push('--headless=new');

  const proc = spawn(CHROME_PATH, args, { detached: false, stdio: 'ignore' });
  await sleep(2000);

  try {
    const browser = await chromium.connectOverCDP(`http://localhost:${cdpPort}`);
    let ctx = browser.contexts()[0] || await browser.newContext();

    // Inject stealth
    await ctx.addInitScript(`
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      window.chrome = window.chrome || { runtime: {}, loadTimes: function(){}, csi: function(){}, app: {} };
    `);

    const page = ctx.pages()[0] || await ctx.newPage();
    await page.addInitScript(`
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
    `);

    let visited = 0;
    const startTime = Date.now();

    for (const url of urls.slice(0, pageCount)) {
      const success = await visitPage(page, url, {
        minTime: intensity === 'light' ? 2000 : 4000,
        maxTime: intensity === 'heavy' ? 15000 : 8000,
        scroll: true,
        mouseMove: true,
        clickLinks: intensity !== 'light',
      });
      
      if (success) visited++;
      
      // Random pause giữa các trang
      const pause = rand(1000, 4000);
      console.log(`   ⏱️  Pause ${(pause/1000).toFixed(1)}s...`);
      await sleep(pause);
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
    
    // Lưu warm status
    const statusFile = path.join(profileDir, 'warm-status.json');
    const status = {
      profileName,
      lastWarmed: new Date().toISOString(),
      pagesVisited: visited,
      intensity,
      elapsedSeconds: parseInt(elapsed),
    };
    fs.writeFileSync(statusFile, JSON.stringify(status, null, 2));

    console.log(`\n✅ Warm complete!`);
    console.log(`   Pages visited: ${visited}/${pageCount}`);
    console.log(`   Time: ${elapsed}s`);
    console.log(`   Status saved: ${statusFile}`);

    await browser.close();
    proc.kill();

    return status;

  } catch (err) {
    proc.kill();
    throw err;
  }
}

/**
 * Xem trạng thái warm của profile
 */
function getWarmStatus(profileName) {
  const statusFile = path.join(PROFILES_DIR, profileName, 'warm-status.json');
  if (!fs.existsSync(statusFile)) return null;
  return JSON.parse(fs.readFileSync(statusFile, 'utf8'));
}

/**
 * Kiểm tra profile có đủ "ấm" chưa
 */
function isProfileWarm(profileName, maxAgeHours = 24) {
  const status = getWarmStatus(profileName);
  if (!status) return false;
  const age = (Date.now() - new Date(status.lastWarmed)) / (1000 * 60 * 60);
  return age < maxAgeHours && status.pagesVisited >= 5;
}

// ============ CLI ============
async function main() {
  const [,, cmd, profileName, ...args] = process.argv;

  switch(cmd) {
    case 'warm': {
      if (!profileName) { console.log('Usage: warm <profile-name> [light|medium|heavy]'); break; }
      const intensity = args[0] || 'medium';
      await warmProfile(profileName, { intensity });
      break;
    }

    case 'status': {
      if (!profileName) {
        // List tất cả profiles
        const dirs = fs.existsSync(PROFILES_DIR) ? fs.readdirSync(PROFILES_DIR) : [];
        console.log('\n📋 All profiles:');
        dirs.forEach(d => {
          const status = getWarmStatus(d);
          if (status) {
            const age = ((Date.now() - new Date(status.lastWarmed)) / (1000*60)).toFixed(0);
            const warm = isProfileWarm(d) ? '🔥 Warm' : '❄️  Cold';
            console.log(`  ${warm} | ${d} | ${status.pagesVisited} pages | ${age}min ago`);
          } else {
            console.log(`  ❄️  Cold | ${d} | Never warmed`);
          }
        });
        break;
      }
      const status = getWarmStatus(profileName);
      if (!status) { console.log(`Profile "${profileName}" chưa được warm`); break; }
      console.log(JSON.stringify(status, null, 2));
      console.log('Is warm:', isProfileWarm(profileName) ? '✅ Yes' : '❌ No (too old)');
      break;
    }

    default:
      console.log(`
🔥 Profile Warmer — Tạo profile "người thật"

Commands:
  node warmer.js warm <name> [intensity]    Warm một profile
  node warmer.js status [name]              Xem trạng thái

Intensity:
  light   ~5 trang,  ~2 phút
  medium  ~12 trang, ~5 phút  (default)
  heavy   ~25 trang, ~15 phút

Ví dụ:
  node warmer.js warm facebook-1 medium
  node warmer.js warm tiktok-2 heavy
  node warmer.js status
      `);
  }
}

module.exports = { warmProfile, getWarmStatus, isProfileWarm };
if (require.main === module) main().catch(console.error);
