/**
 * Module 1 REBUILT — Source A: CryptoRank Internal API
 * 
 * Uses the Next.js & internal /v0/ APIs discovered via network inspection.
 * Zero auth required. Returns real VC fund names with portfolio companies.
 * 
 * Endpoints:
 *  - /v0/funds?limit=N&offset=N  → VC fund list (Tier 1 → Tier N)
 *  - /v0/funds/:slug              → Fund detail (website, social links)
 *  - /_next/data/.../funding-rounds.json → Recent rounds list
 *  - /v0/coins/:key/funding-rounds → Investors for a specific project round
 */

const axios = require('axios');
const log = require('../utils/logger');
const config = require('../../config');
const { newStealthPage, randomDelay } = require('../utils/stealth');

const BUILD_ID = '1778502913009'; // Extracted from CryptoRank HTML header

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Referer': 'https://cryptorank.io/',
  'Accept': 'application/json',
};

async function scrapeCryptoRank(browser) {
  log.hunter('CryptoRank: Starting API-based extraction...');
  const leads = [];

  // ── Step 1: Pull all major VC funds ──────────────────────────
  const funds = await fetchAllFunds();
  log.success(`CryptoRank: Fetched ${funds.length} funds`);

  // ── Step 2: For each relevant fund, get their detail page (website, X handle) ──
  for (let i = 0; i < Math.min(funds.length, 200); i++) {
    const fund = funds[i];
    try {
      const detail = await fetchFundDetail(fund.slug);
      await randomDelay(800, 1500);

      const tags = generateTags(fund.type, detail?.categories || []);
      
      leads.push({
        fund_name: fund.name,
        fund_slug: fund.slug,
        fund_logo: fund.logo,
        project_name: '',
        lead_partner: '',
        date_of_investment: 'Recent',
        round_amount: '',
        stage: 'Unknown',
        total_investments: fund.totalInvestments,
        lead_investments: fund.leadInvestments,
        location: fund.location,
        fund_tier: fund.tier,
        fund_type: fund.type,
        website: detail?.website || '',
        x_handle: detail?.twitter ? `@${detail.twitter}` : '',
        farcaster_handle: '',
        wallet_address: '',
        email: detail?.email || '',
        telegram: detail?.telegram || '',
        category_tags: tags,
        portfolio_preview: (fund.coins || []).slice(0, 3).map(c => c.name).join(', '),
        source: 'cryptorank_api',
        enriched: false,
        thesis_bias: '',
        conversation_starter: '',
        scraped_at: new Date().toISOString(),
      });

      if (i % 10 === 0) log.info(`CryptoRank: Processed ${i + 1}/${Math.min(funds.length, 200)} funds`);
    } catch (e) {
      log.warn(`CryptoRank: Detail fetch failed for ${fund.slug}: ${e.message}`);
      // Still add the basic fund data
      leads.push(basicLead(fund));
    }
  }

  // ── Step 3: Pull recent funding rounds with their investors ──
  const recentRounds = await fetchRecentRounds(browser);
  log.success(`CryptoRank: Fetched ${recentRounds.length} recent rounds`);
  leads.push(...recentRounds);

  log.success(`CryptoRank total: ${leads.length} leads`);
  return leads;
}

// ── Fetch paginated fund list ──────────────────────────────────────
async function fetchAllFunds() {
  const allFunds = [];
  let offset = 0;
  const limit = 50;
  let hasMore = true;

  while (hasMore && offset < 500) {
    try {
      const resp = await axios.get(`https://api.cryptorank.io/v0/funds?limit=${limit}&offset=${offset}`, { headers: HEADERS, timeout: 10000 });
      const funds = resp.data?.data || resp.data || [];
      if (!Array.isArray(funds) || funds.length === 0) { hasMore = false; break; }
      allFunds.push(...funds);
      offset += limit;
      await new Promise(r => setTimeout(r, 600));
    } catch (e) {
      log.warn(`CryptoRank funds page ${offset}: ${e.message}`);
      hasMore = false;
    }
  }
  return allFunds;
}

// ── Fetch fund detail (social links, website, email) ──────────────
async function fetchFundDetail(slug) {
  try {
    const resp = await axios.get(`https://api.cryptorank.io/v0/funds/${slug}`, { headers: HEADERS, timeout: 10000 });
    return resp.data?.data || resp.data || null;
  } catch (e) {
    return null;
  }
}

// ── Fetch recent funding rounds via Next.js data API ─────────────
async function fetchRecentRounds(browser) {
  const roundLeads = [];
  try {
    const resp = await axios.get(`https://cryptorank.io/_next/data/${BUILD_ID}/en/funding-rounds.json`, { headers: HEADERS, timeout: 15000 });
    const rounds = resp.data?.pageProps?.fallbackRounds?.data || [];
    log.info(`CryptoRank rounds list: ${rounds.length} entries found`);

    // Get investor details for top recent rounds
    for (const round of rounds.slice(0, 50)) {
      if (!round.key || round.isHidden || round.isAuthProtected) continue;
      try {
        const detail = await axios.get(`https://api.cryptorank.io/v0/coins/${round.key}/funding-rounds`, { headers: HEADERS, timeout: 8000 });
        const roundData = detail.data?.data || detail.data || [];
        
        for (const r of (Array.isArray(roundData) ? roundData : [roundData])) {
          const investors = r.investors || r.funds || [];
          for (const inv of investors) {
            roundLeads.push({
              fund_name: inv.name || inv.fund || 'Unknown',
              fund_slug: inv.slug || '',
              project_name: round.name,
              lead_partner: r.leadInvestor || '',
              date_of_investment: round.date?.split('T')[0] || '',
              round_amount: r.amount ? `$${r.amount}` : '',
              stage: r.type || r.stage || 'Unknown',
              category_tags: generateTags('Venture', []),
              source: 'cryptorank_rounds',
              x_handle: '',
              farcaster_handle: '',
              wallet_address: '',
              email: '',
              enriched: false,
              thesis_bias: '',
              conversation_starter: '',
              scraped_at: new Date().toISOString(),
            });
          }
        }
        await new Promise(r => setTimeout(r, 400));
      } catch (e) {}
    }
  } catch (e) {
    log.warn(`CryptoRank rounds fetch failed: ${e.message}`);
  }
  return roundLeads;
}

function generateTags(type, categories) {
  const tags = ['#VCPartner', '#SeedRoundReady'];
  const combined = [type, ...categories].join(' ').toLowerCase();
  if (combined.includes('ai') || combined.includes('artificial')) tags.push('#AI_Finance');
  if (combined.includes('defi') || combined.includes('decentralized')) tags.push('#DeFi_Infra');
  if (combined.includes('infrastructure') || combined.includes('infra')) tags.push('#Infra');
  if (combined.includes('web3') || combined.includes('crypto') || combined.includes('blockchain') || combined.includes('venture')) tags.push('#Web3');
  return tags;
}

function basicLead(fund) {
  return {
    fund_name: fund.name,
    fund_slug: fund.slug,
    project_name: '',
    lead_partner: '',
    date_of_investment: 'Recent',
    round_amount: '',
    stage: 'Unknown',
    total_investments: fund.totalInvestments,
    lead_investments: fund.leadInvestments,
    location: fund.location,
    fund_tier: fund.tier,
    website: '',
    x_handle: '',
    farcaster_handle: '',
    wallet_address: '',
    email: '',
    category_tags: ['#VCPartner', '#SeedRoundReady', '#Web3'],
    portfolio_preview: (fund.coins || []).slice(0, 3).map(c => c.name).join(', '),
    source: 'cryptorank_api',
    enriched: false,
    thesis_bias: '',
    conversation_starter: '',
    scraped_at: new Date().toISOString(),
  };
}

module.exports = { scrapeCryptoRank };
