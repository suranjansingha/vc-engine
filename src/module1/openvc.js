/**
 * Module 1 REBUILT — Source B: OpenVC Scraper
 * 
 * Correct strategy: OpenVC loads investor cards dynamically but
 * their Next.js data API is accessible without auth.
 * 
 * API endpoints discovered via devtools:
 *  - https://openvc.app/api/investors?q=&categories[]=Crypto&stage=Seed
 *  - Fallback: navigate to each investor profile page directly
 */

const { newStealthPage, randomDelay } = require('../utils/stealth');
const axios = require('axios');
const log = require('../utils/logger');

const OPENVC_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Referer': 'https://openvc.app/',
  'Accept': 'application/json, */*',
};

// Known relevant VC list — OpenVC public directory
const SEARCH_QUERIES = ['crypto', 'web3', 'defi', 'blockchain', 'DeFi', 'AI+crypto'];

async function scrapeOpenVC(browser) {
  log.hunter('OpenVC: Starting scrape...');
  const leads = [];

  // ── Try Next.js / API endpoints first ────────────────────────
  for (const q of SEARCH_QUERIES) {
    try {
      const resp = await axios.get(`https://openvc.app/api/investors?q=${q}&limit=50`, { headers: OPENVC_HEADERS, timeout: 10000 });
      const investors = resp.data?.investors || resp.data?.data || resp.data || [];
      if (Array.isArray(investors) && investors.length > 0) {
        log.success(`OpenVC API (q=${q}): ${investors.length} investors`);
        for (const inv of investors) {
          leads.push(normalizeOpenVCInvestor(inv));
        }
        await randomDelay(1000, 2000);
        continue;
      }
    } catch (e) {}

    // ── Fallback: Browser-based scrape with correct selectors ──
    try {
      const pageleads = await scrapeOpenVCBrowser(browser, q);
      leads.push(...pageleads);
    } catch (e) {
      log.warn(`OpenVC browser scrape failed for ${q}: ${e.message}`);
    }
    await randomDelay(2000, 4000);
  }

  // ── Deduplicate ──────────────────────────────────────────────
  const seen = new Set();
  const unique = leads.filter(l => {
    const k = (l.fund_name || '').toLowerCase().trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  log.success(`OpenVC: ${unique.length} unique investors`);
  return unique;
}

async function scrapeOpenVCBrowser(browser, query) {
  const { page } = await newStealthPage(browser);
  const results = [];

  try {
    const url = `https://openvc.app/investors?q=${encodeURIComponent(query)}`;
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
    await randomDelay(2000, 3000);
    await autoScroll(page);

    // Intercept XHR/fetch responses for API calls
    const data = await page.evaluate(() => {
      const results = [];
      // OpenVC uses data-* attributes or specific element structure
      // Look for fund/investor links and profile elements
      
      // Method 1: Look for profile links
      document.querySelectorAll('a[href*="/investors/"], a[href*="/fund/"]').forEach(a => {
        const name = a.querySelector('h2, h3, h4, strong, [class*="name"]')?.innerText?.trim()
          || a.innerText?.trim();
        const href = a.href;
        if (name && name.length > 2 && name.length < 100) {
          results.push({ name, href, source: 'link' });
        }
      });

      // Method 2: Look for data attributes
      document.querySelectorAll('[data-investor], [data-fund], [data-vc]').forEach(el => {
        const name = el.innerText?.trim().split('\n')[0];
        if (name && name.length > 2) results.push({ name, source: 'data-attr' });
      });

      return results;
    });

    log.info(`OpenVC browser (${query}): found ${data.length} items`);
    
    for (const item of data) {
      if (!item.name || item.name.length < 3) continue;
      results.push({
        fund_name: item.name,
        project_name: '',
        lead_partner: '',
        date_of_investment: 'Recent',
        round_amount: '',
        stage: 'Unknown',
        website: item.href || '',
        x_handle: '',
        farcaster_handle: '',
        wallet_address: '',
        email: '',
        category_tags: ['#VCPartner', '#SeedRoundReady', '#Web3'],
        source: 'openvc_browser',
        enriched: false,
        thesis_bias: '',
        conversation_starter: '',
        scraped_at: new Date().toISOString(),
      });
    }
  } catch (e) {
    log.error(`OpenVC browser error: ${e.message}`);
  } finally {
    await page.close();
  }

  return results;
}

function normalizeOpenVCInvestor(inv) {
  return {
    fund_name: inv.name || inv.firm || inv.organization || 'Unknown',
    lead_partner: inv.partnerName || inv.partner || '',
    project_name: '',
    date_of_investment: 'Recent',
    round_amount: inv.checkSize || inv.ticketSize || '',
    stage: (inv.stages || []).join(', ') || 'Unknown',
    website: inv.website || inv.url || '',
    x_handle: inv.twitter ? `@${inv.twitter.replace('@', '')}` : '',
    farcaster_handle: '',
    wallet_address: '',
    email: inv.email || '',
    category_tags: generateTags(inv.focuses || inv.categories || []),
    description: inv.description || inv.bio || '',
    source: 'openvc_api',
    enriched: false,
    thesis_bias: inv.description || '',
    conversation_starter: '',
    scraped_at: new Date().toISOString(),
  };
}

function generateTags(focuses) {
  const combined = (Array.isArray(focuses) ? focuses : []).join(' ').toLowerCase();
  const tags = ['#VCPartner', '#SeedRoundReady'];
  if (combined.includes('ai') || combined.includes('artificial')) tags.push('#AI_Finance');
  if (combined.includes('defi')) tags.push('#DeFi_Infra');
  if (combined.includes('crypto') || combined.includes('web3') || combined.includes('blockchain')) tags.push('#Web3');
  if (tags.length === 2) tags.push('#Web3'); // Default
  return tags;
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => {
      let total = 0;
      const timer = setInterval(() => {
        window.scrollBy(0, 300);
        total += 300;
        if (total >= document.body.scrollHeight - window.innerHeight) { clearInterval(timer); resolve(); }
      }, 200);
    });
  });
}

module.exports = { scrapeOpenVC };
