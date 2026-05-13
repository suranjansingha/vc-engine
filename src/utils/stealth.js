/**
 * Stealth Browser Factory
 * Puppeteer-Extra + Stealth Plugin + UA Rotation
 * Goal: Look like a real human browsing Chrome on macOS
 */

const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const config = require('../../config');

puppeteer.use(StealthPlugin());

// ── User-Agent Pool (Desktop Chrome, Mac/Windows/Linux) ─────────
const USER_AGENTS = [
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4_1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15',
];

function randomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function randomDelay(min = config.RATE_LIMIT.minDelay, max = config.RATE_LIMIT.maxDelay) {
  return new Promise((res) =>
    setTimeout(res, Math.floor(Math.random() * (max - min) + min))
  );
}

async function launchBrowser() {
  const args = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-blink-features=AutomationControlled',
    '--disable-infobars',
    '--window-size=1440,900',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--lang=en-US,en',
  ];

  // Inject proxy if configured
  if (config.STEALTH.proxy) {
    args.push(`--proxy-server=${config.STEALTH.proxy}`);
  }

  const browser = await puppeteer.launch({
    headless: config.STEALTH.headless,
    slowMo: config.STEALTH.slowMo,
    args,
    ignoreHTTPSErrors: true,
  });

  return browser;
}

async function newStealthPage(browser) {
  const page = await browser.newPage();
  const ua = randomUA();

  await page.setUserAgent(ua);
  await page.setViewport(config.STEALTH.viewport);
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
  });

  // Mask WebDriver flag
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3] });
    Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
    window.chrome = { runtime: {} };
  });

  return { page, ua };
}

module.exports = { launchBrowser, newStealthPage, randomDelay, randomUA };
