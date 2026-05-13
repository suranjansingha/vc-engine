/**
 * Module 1 — Source C: Messari Fundraising Scraper
 * Target: https://messari.io/fundraising/rounds
 * Also hits: https://messari.io/fundraising/organizations
 *
 * Messari has a public "Fundraising" section that shows recent rounds.
 * Strategy: Scrape the rounds table, extract investor names, filter by category.
 * Failover: Use Messari's public RSS/JSON endpoints if HTML fails.
 */

const { newStealthPage, randomDelay } = require('../utils/stealth');
const log = require('../utils/logger');
const config = require('../../config');
const axios = require('axios');
const dayjs = require('dayjs');

const MESSARI_ROUNDS_URL = 'https://messari.io/fundraising/rounds';
const MESSARI_ORGS_URL = 'https://messari.io/fundraising/organizations';

// Messari has a semi-public API (rate limited but no key for basic reads)
const MESSARI_API = {
  rounds: 'https://data.messari.io/api/v1/fundraising/rounds?limit=100&page=',
  orgs:   'https://data.messari.io/api/v1/fundraising/organizations?limit=100',
};

async function scrapeMessari(browser) {
  log.hunter('Starting Messari scrape...');
  const leads = [];

  // ── Try API first (faster + no bot detection) ──────────────────
  const apiLeads = await tryMessariAPI();
  if (apiLeads.length > 0) {
    log.success(`Messari API: ${apiLeads.length} leads via JSON`);
    leads.push(...apiLeads);
  } else {
    // ── Fallback: Browser scrape ────────────────────────────────
    log.warn('Messari API blocked — falling back to browser scrape');
    const browserLeads = await scrapeMessariBrowser(browser);
    leads.push(...browserLeads);
  }

  log.success(`Messari total: ${leads.length} leads`);
  return leads;
}

// ── Attempt Messari's data API (no key required for basic reads) ──
async function tryMessariAPI() {
  const leads = [];
  const cutoff = dayjs().subtract(config.LOOKBACK_DAYS, 'day');

  try {
    let page = 1;
    let hasMore = true;

    while (hasMore && page <= 5) { // Max 5 pages = 500 rounds
      log.info(`Messari API page ${page}...`);
      const resp = await axios.get(`${MESSARI_API.rounds}${page}`, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          'Origin': 'https://messari.io',
          'Referer': 'https://messari.io/fundraising/rounds',
        },
        timeout: 15000,
      });

      const rounds = resp.data?.data || resp.data?.result || [];
      if (!rounds || rounds.length === 0) {
        hasMore = false;
        break;
      }

      for (const round of rounds) {
        const date = dayjs(round.announced_at || round.date || round.created_at);
        if (date.isBefore(cutoff)) continue;

        const investors = round.investors || round.lead_investors || [];
        const tags = generateTags(round.tags || [], round.category || '');
        if (tags.length === 0) continue;

        const stageOk = !round.stage || config.TARGET_STAGES.some((s) =>
          (round.stage || '').toLowerCase().includes(s)
        );
        if (!stageOk) continue;

        for (const investor of (Array.isArray(investors) ? investors : [investors])) {
          const fundName = investor?.name || investor?.organization || investor || 'Unknown';
          if (!fundName || fundName === 'Unknown') continue;

          leads.push({
            fund_name: String(fundName),
            project_name: round.name || round.project || 'Unknown',
            lead_partner: investor?.partner || '',
            date_of_investment: date.format('YYYY-MM-DD'),
            round_amount: formatAmount(round.amount || round.raised),
            stage: round.stage || 'Unknown',
            category_tags: tags,
            source: 'messari_api',
            enriched: false,
            x_handle: '',
            farcaster_handle: '',
            wallet_address: '',
            thesis_bias: '',
            conversation_starter: '',
            scraped_at: new Date().toISOString(),
          });
        }
      }

      page++;
      await new Promise((r) => setTimeout(r, 1200)); // Respectful pacing
    }
  } catch (err) {
    log.warn(`Messari API failed: ${err.message}`);
  }

  return leads;
}

// ── Browser fallback scraper ──────────────────────────────────────
async function scrapeMessariBrowser(browser) {
  const leads = [];
  const { page } = await newStealthPage(browser);

  try {
    await page.goto(MESSARI_ROUNDS_URL, { waitUntil: 'networkidle2', timeout: 45000 });
    await randomDelay(2000, 4000);
    await autoScroll(page);
    await randomDelay(1500, 3000);

    // Screenshot
    try {
      const fs = require('fs-extra');
      await fs.ensureDir('./leads/screenshots');
      await page.screenshot({ path: `./leads/screenshots/messari_${Date.now()}.png` });
    } catch (e) {}

    const data = await page.evaluate(() => {
      const rows = [];

      // Table rows
      document.querySelectorAll('tr, [class*="row"], [class*="Row"]').forEach((row) => {
        const cells = Array.from(row.querySelectorAll('td, [class*="cell"]'));
        if (cells.length < 2) return;
        const texts = cells.map((c) => c.innerText?.trim()).filter((t) => t);
        if (texts.length > 0) rows.push({ cells: texts, type: 'table' });
      });

      // Cards
      document.querySelectorAll('[class*="Card"], [class*="card"]').forEach((card) => {
        const name = card.querySelector('h1,h2,h3,h4')?.innerText?.trim();
        const text = card.innerText?.trim();
        if (name) rows.push({ name, text, type: 'card' });
      });

      return rows;
    });

    log.info(`Messari browser: ${data.length} raw rows`);

    for (const item of data) {
      const combined = (item.cells || [item.text || '']).join(' ').toLowerCase();
      const tags = [];
      if (combined.includes('ai') || combined.includes('artificial')) tags.push('#AI_Finance');
      if (combined.includes('defi')) tags.push('#DeFi_Infra');
      if (combined.includes('infra')) tags.push('#Infra');
      if (combined.includes('web3') || combined.includes('crypto')) tags.push('#Web3');
      if (tags.length === 0) continue;
      tags.push('#SeedRoundReady');

      leads.push({
        fund_name: item.name || (item.cells?.[0] || 'Unknown'),
        project_name: item.cells?.[1] || 'Unknown',
        lead_partner: '',
        date_of_investment: item.cells?.find((c) => /\d{4}/.test(c)) || 'Unknown',
        round_amount: item.cells?.find((c) => /\$/.test(c)) || 'Unknown',
        stage: 'Unknown',
        category_tags: tags,
        source: 'messari_browser',
        enriched: false,
        x_handle: '',
        farcaster_handle: '',
        wallet_address: '',
        thesis_bias: '',
        conversation_starter: '',
        scraped_at: new Date().toISOString(),
      });
    }
  } catch (err) {
    log.error(`Messari browser error: ${err.message}`);
  } finally {
    await page.close();
  }

  return leads;
}

function generateTags(tags, category) {
  const combined = [...(Array.isArray(tags) ? tags : [tags]), category].join(' ').toLowerCase();
  const result = [];
  if (combined.includes('ai') || combined.includes('artificial')) result.push('#AI_Finance');
  if (combined.includes('defi')) result.push('#DeFi_Infra');
  if (combined.includes('infrastructure') || combined.includes('infra')) result.push('#Infra');
  if (combined.includes('web3') || combined.includes('crypto') || combined.includes('blockchain')) result.push('#Web3');
  if (result.length > 0) result.push('#SeedRoundReady');
  return result;
}

function formatAmount(val) {
  if (!val) return 'Unknown';
  if (typeof val === 'number') {
    if (val >= 1e9) return `$${(val / 1e9).toFixed(1)}B`;
    if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
    if (val >= 1e3) return `$${(val / 1e3).toFixed(0)}K`;
    return `$${val}`;
  }
  return String(val);
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 400;
      const timer = setInterval(() => {
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= document.body.scrollHeight - window.innerHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 250);
    });
  });
}

module.exports = { scrapeMessari };
