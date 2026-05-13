/**
 * NEW SOURCE: The Block Research — Fundraising Data
 * 
 * The Block publishes weekly fundraising roundups and maintains a 
 * public database of crypto funding rounds.
 * 
 * Also targets:
 *  - Galaxy Research public data
 *  - Blockworks funding tracker
 *  - Crunchbase crypto funding (public pages, no API needed)
 */

const axios = require('axios');
const { newStealthPage, randomDelay } = require('../utils/stealth');
const log = require('../utils/logger');
const dayjs = require('dayjs');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/html, */*',
};

const CUTOFF = dayjs().subtract(180, 'day').toISOString();

async function scrapeTheBlock(browser) {
  log.hunter('The Block + Blockworks: Starting extraction...');
  const leads = [];

  // ── 1. The Block Research API ─────────────────────────────────
  try {
    // The Block has a public data API for research
    const resp = await axios.get('https://data.theblock.co/api/chart-data?chart=crypto-venture-capital-fundraising', 
      { headers: HEADERS, timeout: 10000 });
    const data = resp.data;
    log.info(`The Block API response: ${JSON.stringify(data).substring(0, 200)}`);
  } catch (e) {
    log.warn(`The Block API: ${e.message}`);
  }

  // ── 2. Blockworks Funding Tracker ─────────────────────────────
  try {
    const blockworksLeads = await scrapeBlockworks(browser);
    leads.push(...blockworksLeads);
  } catch (e) {
    log.warn(`Blockworks: ${e.message}`);
  }

  // ── 3. Crunchbase Public Crypto VC Pages ──────────────────────
  try {
    const crunchbaseLeads = await scrapeCrunchbasePublic(browser);
    leads.push(...crunchbaseLeads);
  } catch (e) {
    log.warn(`Crunchbase: ${e.message}`);
  }

  // ── 4. CV VC Public Database ─────────────────────────────────
  try {
    const cvvcLeads = await scrapeCVVC(browser);
    leads.push(...cvvcLeads);
  } catch (e) {
    log.warn(`CVVC: ${e.message}`);
  }

  log.success(`The Block/Blockworks/Crunchbase total: ${leads.length} leads`);
  return leads;
}

// ── Blockworks Funding Tracker ────────────────────────────────────
async function scrapeBlockworks(browser) {
  const leads = [];
  const { page } = await newStealthPage(browser);

  try {
    log.info('Scraping Blockworks funding tracker...');
    await page.goto('https://blockworks.co/tag/funding', { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 3000);

    const articles = await page.evaluate(() => {
      const results = [];
      // Blockworks article cards
      document.querySelectorAll('article, [class*="ArticleCard"], [class*="article-card"], [class*="PostCard"]').forEach(card => {
        const title = card.querySelector('h2, h3, a[class*="title"]')?.innerText?.trim();
        const href = card.querySelector('a')?.href;
        const date = card.querySelector('time, [class*="date"]')?.getAttribute('datetime') || 
                     card.querySelector('time, [class*="date"]')?.innerText?.trim();
        if (title) results.push({ title, href, date });
      });
      return results;
    });

    log.info(`Blockworks: ${articles.length} funding articles found`);

    // Extract investor/fund names from article titles (pattern: "X raises $Y from Fund")
    for (const article of articles.slice(0, 30)) {
      const investorMatch = extractInvestorFromTitle(article.title);
      if (investorMatch) {
        leads.push({
          fund_name: investorMatch,
          project_name: extractProjectFromTitle(article.title),
          lead_partner: '',
          date_of_investment: article.date || 'Recent',
          round_amount: extractAmountFromTitle(article.title),
          stage: extractStageFromTitle(article.title),
          website: article.href || '',
          x_handle: '', farcaster_handle: '', wallet_address: '', email: '',
          category_tags: ['#VCPartner', '#SeedRoundReady', '#Web3'],
          source: 'blockworks',
          enriched: false,
          thesis_bias: '', conversation_starter: '',
          scraped_at: new Date().toISOString(),
        });
      }
    }

    await page.screenshot({ path: `./leads/screenshots/blockworks_${Date.now()}.png` }).catch(() => {});
  } catch (e) {
    log.warn(`Blockworks scrape: ${e.message}`);
  } finally {
    await page.close();
  }

  return leads;
}

// ── Crunchbase Public Crypto VC Org Pages ─────────────────────────
async function scrapeCrunchbasePublic(browser) {
  const leads = [];
  const { page } = await newStealthPage(browser);

  // Known top crypto VCs — scrape their public Crunchbase org pages
  const topFirms = [
    'paradigm', 'framework-ventures', 'multicoin-capital', 'pantera-capital',
    'polychain-capital', 'andreessen-horowitz', 'coinbase-ventures', 'binance-labs',
    'animoca-brands', 'delphi-digital', 'dragonfly-capital-partners', 'hack-vc',
    'a16z-crypto', 'dwf-labs', 'galaxy-digital', 'spartan-group',
    'hashkey-capital', 'sequoia-capital', 'digital-currency-group', 'placeholder',
    'electric-capital', 'variant-fund', 'union-square-ventures', 'blockchain-capital',
  ];

  try {
    for (const firm of topFirms.slice(0, 15)) {
      try {
        const resp = await axios.get(`https://www.crunchbase.com/organization/${firm}`, {
          headers: { ...HEADERS, 'Accept': 'text/html' },
          timeout: 10000,
        });

        // Extract JSON-LD structured data from the page
        const jsonLdMatch = resp.data.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
        if (jsonLdMatch) {
          try {
            const structured = JSON.parse(jsonLdMatch[1]);
            leads.push({
              fund_name: structured.name || firm,
              website: structured.url || `https://www.crunchbase.com/organization/${firm}`,
              location: structured.address?.addressLocality || '',
              description: structured.description || '',
              x_handle: (structured.sameAs || []).find(u => u.includes('twitter') || u.includes('x.com'))?.match(/twitter\.com\/([^/]+)|x\.com\/([^/]+)/)?.[1] || '',
              farcaster_handle: '', wallet_address: '', email: '',
              lead_partner: '', project_name: '', date_of_investment: 'Active',
              round_amount: '', stage: 'Unknown',
              category_tags: ['#VCPartner', '#SeedRoundReady', '#Web3'],
              source: 'crunchbase_public',
              enriched: false,
              thesis_bias: structured.description || '',
              conversation_starter: '',
              scraped_at: new Date().toISOString(),
            });
          } catch (e) {}
        }
        await new Promise(r => setTimeout(r, 1000));
      } catch (e) {}
    }
    log.info(`Crunchbase public: ${leads.length} firms`);
  } catch (e) {
    log.warn(`Crunchbase: ${e.message}`);
  } finally {
    await page.close();
  }

  return leads;
}

// ── CV VC "State of Crypto VC" Database ───────────────────────────
async function scrapeCVVC(browser) {
  const leads = [];
  const { page } = await newStealthPage(browser);
  try {
    await page.goto('https://cvvc.com/portfolio/', { waitUntil: 'networkidle2', timeout: 20000 });
    await randomDelay(2000, 3000);
    const items = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('[class*="portfolio"], [class*="company"], article'))
        .slice(0, 30)
        .map(el => ({
          name: el.querySelector('h2,h3,h4,strong')?.innerText?.trim(),
          href: el.querySelector('a')?.href,
        }))
        .filter(i => i.name && i.name.length > 2);
    });
    for (const item of items) {
      leads.push({
        fund_name: item.name,
        website: item.href || '',
        category_tags: ['#VCPartner', '#SeedRoundReady', '#Web3'],
        source: 'cvvc',
        x_handle: '', farcaster_handle: '', wallet_address: '', email: '',
        lead_partner: '', project_name: '', date_of_investment: 'Active',
        round_amount: '', stage: 'Unknown', enriched: false,
        thesis_bias: '', conversation_starter: '',
        scraped_at: new Date().toISOString(),
      });
    }
  } catch (e) {} finally { await page.close(); }
  return leads;
}

// ── Text Parsing Helpers ──────────────────────────────────────────
function extractInvestorFromTitle(title) {
  if (!title) return null;
  const patterns = [
    /led by (.+?)(?:\s+and|\s+with|\s+in|\s*$)/i,
    /from (.+?)(?:\s+and|\s+with|\s*$)/i,
    /backed by (.+?)(?:\s+and|\s+with|\s*$)/i,
    /with participation from (.+?)(?:\s+and|\s*$)/i,
  ];
  for (const p of patterns) {
    const m = title.match(p);
    if (m) return m[1].trim().replace(/[.,]$/, '');
  }
  return null;
}

function extractProjectFromTitle(title) {
  if (!title) return '';
  const m = title.match(/^(.+?)\s+(?:raises|secures|closes|gets)/i);
  return m ? m[1].trim() : '';
}

function extractAmountFromTitle(title) {
  if (!title) return '';
  const m = title.match(/\$[\d,.]+[MBK]?/i);
  return m ? m[0] : '';
}

function extractStageFromTitle(title) {
  if (!title) return 'Unknown';
  const lower = title.toLowerCase();
  if (lower.includes('seed')) return 'Seed';
  if (lower.includes('series a')) return 'Series A';
  if (lower.includes('series b')) return 'Series B';
  if (lower.includes('pre-seed')) return 'Pre-Seed';
  if (lower.includes('strategic')) return 'Strategic';
  return 'Unknown';
}

module.exports = { scrapeTheBlock };
