/**
 * NEW SOURCE: RootData.com
 * 
 * RootData is a Web3 investment intelligence platform with a public-facing 
 * investor directory. It has real VC names, partner names, investment history,
 * and social links — all accessible without auth.
 * 
 * Endpoints:
 *  - https://www.rootdata.com/Investors (investor list)
 *  - https://www.rootdata.com/Investors/:id (investor detail)
 */

const axios = require('axios');
const { newStealthPage, randomDelay } = require('../utils/stealth');
const log = require('../utils/logger');

const ROOTDATA_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Referer': 'https://www.rootdata.com/',
  'Origin': 'https://www.rootdata.com',
};

async function scrapeRootData(browser) {
  log.hunter('RootData: Starting extraction...');
  const leads = [];

  // ── Try internal API first ────────────────────────────────────
  try {
    const apiLeads = await fetchRootDataAPI();
    if (apiLeads.length > 0) {
      log.success(`RootData API: ${apiLeads.length} investors`);
      leads.push(...apiLeads);
      return leads;
    }
  } catch (e) {
    log.warn(`RootData API failed: ${e.message}`);
  }

  // ── Browser fallback ──────────────────────────────────────────
  const browserLeads = await scrapeRootDataBrowser(browser);
  leads.push(...browserLeads);

  log.success(`RootData total: ${leads.length} leads`);
  return leads;
}

async function fetchRootDataAPI() {
  const leads = [];
  
  // RootData has a search API used by their frontend
  const searches = [
    { type: 'VC', query: 'DeFi' },
    { type: 'VC', query: 'AI' },
    { type: 'VC', query: 'Infrastructure' },
    { type: 'Angel', query: 'crypto' },
  ];

  for (const search of searches) {
    try {
      // Try RootData's investor search endpoint (discovered via network inspection)
      const resp = await axios.post('https://www.rootdata.com/api/ser_inv', {
        query: search.query,
        type: search.type,
        page: 1,
        pageSize: 50,
      }, { headers: ROOTDATA_HEADERS, timeout: 12000 });

      const investors = resp.data?.data?.items || resp.data?.items || resp.data?.data || [];
      log.info(`RootData (${search.query}): ${investors.length} investors`);

      for (const inv of (Array.isArray(investors) ? investors : [])) {
        leads.push(normalizeRootData(inv));
      }
      await new Promise(r => setTimeout(r, 800));
    } catch (e) {
      log.warn(`RootData search (${search.query}): ${e.message}`);
    }
  }

  return leads;
}

async function scrapeRootDataBrowser(browser) {
  const leads = [];
  const { page } = await newStealthPage(browser);

  try {
    log.info('RootData: Browser scraping investor list...');
    await page.goto('https://www.rootdata.com/Investors', { waitUntil: 'networkidle2', timeout: 45000 });
    await randomDelay(3000, 5000);

    // Intercept API calls made by the browser
    await page.setRequestInterception(true);
    const apiResponses = [];
    page.on('request', req => req.continue());
    page.on('response', async resp => {
      const url = resp.url();
      if (url.includes('/api/') && resp.status() === 200) {
        try {
          const json = await resp.json();
          apiResponses.push(json);
        } catch (e) {}
      }
    });

    // Scroll to trigger lazy loading
    await autoScroll(page);
    await randomDelay(2000, 3000);

    // Parse any intercepted API responses
    for (const data of apiResponses) {
      const items = data?.data?.items || data?.items || data?.data || [];
      if (Array.isArray(items)) {
        for (const item of items) leads.push(normalizeRootData(item));
      }
    }

    // Also parse visible DOM
    const domLeads = await page.evaluate(() => {
      const results = [];
      document.querySelectorAll('[class*="investor"], [class*="Investor"], [class*="fund"], [class*="Fund"]').forEach(el => {
        const name = el.querySelector('h2,h3,h4,strong,[class*="name"]')?.innerText?.trim();
        const href = el.querySelector('a')?.href || '';
        if (name && name.length > 2 && name.length < 100) {
          results.push({ name, href });
        }
      });
      return results;
    });

    log.info(`RootData DOM: ${domLeads.length} items`);
    for (const item of domLeads) {
      if (!item.name) continue;
      leads.push({
        fund_name: item.name,
        website: item.href,
        source: 'rootdata_browser',
        category_tags: ['#VCPartner', '#SeedRoundReady', '#Web3'],
        x_handle: '', farcaster_handle: '', wallet_address: '', email: '',
        lead_partner: '', project_name: '', date_of_investment: 'Recent',
        round_amount: '', stage: 'Unknown', enriched: false,
        thesis_bias: '', conversation_starter: '',
        scraped_at: new Date().toISOString(),
      });
    }

    // Screenshot
    try {
      const fs = require('fs-extra');
      await fs.ensureDir('./leads/screenshots');
      await page.screenshot({ path: `./leads/screenshots/rootdata_${Date.now()}.png` });
    } catch (e) {}

  } catch (e) {
    log.error(`RootData browser error: ${e.message}`);
  } finally {
    await page.close();
  }

  return leads;
}

function normalizeRootData(inv) {
  const tags = ['#VCPartner', '#SeedRoundReady'];
  const focus = (inv.focus || inv.tags || inv.category || inv.investmentFocus || '').toLowerCase();
  if (focus.includes('ai') || focus.includes('artificial')) tags.push('#AI_Finance');
  if (focus.includes('defi')) tags.push('#DeFi_Infra');
  if (focus.includes('infra')) tags.push('#Infra');
  if (focus.includes('crypto') || focus.includes('web3') || focus.includes('blockchain')) tags.push('#Web3');
  if (tags.length === 2) tags.push('#Web3');

  return {
    fund_name: inv.name || inv.orgName || inv.investorName || 'Unknown',
    lead_partner: inv.partnerName || inv.partner || '',
    project_name: '',
    date_of_investment: inv.lastInvestmentDate || inv.lastDealDate || 'Recent',
    round_amount: '',
    stage: inv.stage || inv.investmentStage || 'Unknown',
    website: inv.website || inv.url || '',
    x_handle: inv.twitter ? `@${inv.twitter.replace('@', '')}` : '',
    farcaster_handle: '',
    wallet_address: '',
    email: inv.email || '',
    description: inv.description || inv.bio || '',
    total_investments: inv.investCount || inv.totalDeals || '',
    location: inv.country || inv.location || '',
    category_tags: tags,
    source: 'rootdata_api',
    enriched: false,
    thesis_bias: inv.description || '',
    conversation_starter: '',
    scraped_at: new Date().toISOString(),
  };
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => {
      let total = 0;
      const timer = setInterval(() => {
        window.scrollBy(0, 400);
        total += 400;
        if (total >= Math.min(document.body.scrollHeight, 8000)) { clearInterval(timer); resolve(); }
      }, 250);
    });
  });
}

module.exports = { scrapeRootData };
