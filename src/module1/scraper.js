/**
 * Module 1 Orchestrator — "The Hungry Capital Scraper" v2
 * 
 * Sources:
 *  1. CryptoRank (internal API - real fund data)
 *  2. OpenVC (investor directory)
 *  3. Messari (funding rounds)
 *  4. RootData (Web3 VC database)
 *  5. The Block + Blockworks + Crunchbase
 *  6. Curated Twitter/X VC List (60+ known funds + partners + ecosystem funds)
 *
 * Run: node src/module1/scraper.js
 */

const { launchBrowser, randomDelay } = require('../utils/stealth');
const { scrapeCryptoRank } = require('./cryptorank');
const { scrapeOpenVC } = require('./openvc');
const { scrapeMessari } = require('./messari');
const { scrapeRootData } = require('./rootdata');
const { scrapeTheBlock } = require('./theblock');
const { scrapeTwitterLists } = require('./twitter_lists');
const log = require('../utils/logger');
const config = require('../../config');
const fs = require('fs-extra');

async function runModule1() {
  log.divider();
  log.hunter('🚀 STRATEFAI FUNDRAISING ENGINE — MODULE 1 v2 INITIATED');
  log.hunter(`📅 Target window: last ${config.LOOKBACK_DAYS} days`);
  log.hunter(`🎯 Categories: ${config.TARGET_CATEGORIES.join(', ')}`);
  log.hunter(`📡 Sources: CryptoRank API + OpenVC + Messari + RootData + The Block + Twitter List`);
  log.divider();

  const startTime = Date.now();
  let allLeads = [];

  const browser = await launchBrowser();
  log.success('Stealth browser launched');

  // ── Source 1: CryptoRank (API-based, real fund data) ─────────────
  try {
    log.divider();
    log.info('[SOURCE 1/6] CryptoRank Internal API');
    const leads = await scrapeCryptoRank(browser);
    allLeads.push(...leads);
    log.success(`CryptoRank: +${leads.length} leads (total: ${allLeads.length})`);
    await randomDelay(2000, 4000);
  } catch (e) {
    log.error(`CryptoRank failed: ${e.message}`);
  }

  // ── Source 2: OpenVC ──────────────────────────────────────────────
  try {
    log.divider();
    log.info('[SOURCE 2/6] OpenVC Investor Directory');
    const leads = await scrapeOpenVC(browser);
    allLeads.push(...leads);
    log.success(`OpenVC: +${leads.length} leads (total: ${allLeads.length})`);
    await randomDelay(2000, 4000);
  } catch (e) {
    log.error(`OpenVC failed: ${e.message}`);
  }

  // ── Source 3: Messari ─────────────────────────────────────────────
  try {
    log.divider();
    log.info('[SOURCE 3/6] Messari Fundraising Rounds');
    const leads = await scrapeMessari(browser);
    allLeads.push(...leads);
    log.success(`Messari: +${leads.length} leads (total: ${allLeads.length})`);
    await randomDelay(2000, 4000);
  } catch (e) {
    log.error(`Messari failed: ${e.message}`);
  }

  // ── Source 4: RootData ────────────────────────────────────────────
  try {
    log.divider();
    log.info('[SOURCE 4/6] RootData Web3 VC Database');
    const leads = await scrapeRootData(browser);
    allLeads.push(...leads);
    log.success(`RootData: +${leads.length} leads (total: ${allLeads.length})`);
    await randomDelay(2000, 4000);
  } catch (e) {
    log.error(`RootData failed: ${e.message}`);
  }

  // ── Source 5: The Block + Blockworks + Crunchbase ─────────────────
  try {
    log.divider();
    log.info('[SOURCE 5/6] The Block + Blockworks + Crunchbase');
    const leads = await scrapeTheBlock(browser);
    allLeads.push(...leads);
    log.success(`The Block/Blockworks/Crunchbase: +${leads.length} leads (total: ${allLeads.length})`);
    await randomDelay(2000, 4000);
  } catch (e) {
    log.error(`The Block sources failed: ${e.message}`);
  }

  // ── Source 6: Curated Twitter/X VC List ──────────────────────────
  try {
    log.divider();
    log.info('[SOURCE 6/6] Curated Twitter/X VC List (60+ known funds + partners)');
    const leads = await scrapeTwitterLists(browser);
    allLeads.push(...leads);
    log.success(`Twitter List: +${leads.length} leads (total: ${allLeads.length})`);
  } catch (e) {
    log.error(`Twitter list failed: ${e.message}`);
  }

  await browser.close();
  log.info('Browser closed');

  // ── Deduplicate ───────────────────────────────────────────────────
  log.divider();
  const deduped = deduplicate(allLeads);
  log.success(`After deduplication: ${deduped.length} unique leads (removed ${allLeads.length - deduped.length} dupes)`);

  // ── Score + Sort ──────────────────────────────────────────────────
  const scored = deduped.map((lead, idx) => ({
    id: `VC-${String(idx + 1).padStart(4, '0')}`,
    ...lead,
    thesis_match_score: calcThesisScore(lead),
  }));
  scored.sort((a, b) => b.thesis_match_score - a.thesis_match_score);

  // ── Write raw_vcs.json ────────────────────────────────────────────
  await fs.ensureDir('./leads');
  const sourceBreakdown = {};
  allLeads.forEach(l => {
    const src = (l.source || 'unknown').split('_')[0];
    sourceBreakdown[src] = (sourceBreakdown[src] || 0) + 1;
  });

  await fs.writeJson(config.OUTPUT.rawVCs, {
    meta: {
      generated_at: new Date().toISOString(),
      total_leads: scored.length,
      sources: sourceBreakdown,
      target_categories: config.TARGET_CATEGORIES,
      lookback_days: config.LOOKBACK_DAYS,
      run_duration_seconds: ((Date.now() - startTime) / 1000).toFixed(1),
    },
    leads: scored,
  }, { spaces: 2 });

  // Also write master DB immediately (Module 2 will enrich it later)
  await fs.writeJson(config.OUTPUT.masterDB, {
    meta: { generated_at: new Date().toISOString(), total_leads: scored.length },
    leads: scored,
  }, { spaces: 2 });

  log.divider();
  log.success(`✅ Module 1 v2 Complete!`);
  log.success(`📁 Output: ${config.OUTPUT.rawVCs}`);
  log.success(`📊 Total qualified leads: ${scored.length}`);
  log.success(`📈 Source breakdown: ${JSON.stringify(sourceBreakdown)}`);
  log.success(`⏱  Duration: ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
  log.divider();

  log.hunter('🏆 TOP 15 LEADS BY THESIS MATCH:');
  scored.slice(0, 15).forEach((l, i) => {
    log.info(`${i + 1}. [${l.id}] ${l.fund_name} | X: ${l.x_handle || 'N/A'} | ${l.category_tags.slice(0, 2).join(', ')} | Score: ${l.thesis_match_score}`);
  });

  // ── Auto-push to Google Sheets ────────────────────────────────
  try {
    log.divider();
    log.hunter('📊 Auto-syncing to Google Sheets...');
    const { pushToGoogleSheets } = require('../utils/google_sheets_fn');
    await pushToGoogleSheets();
  } catch (e) {
    log.warn(`Google Sheets auto-push failed: ${e.message}. Run manually: node src/utils/google_sheets.js`);
  }

  return scored;
}

// ── Deduplication: merge entries with same fund name ──────────────
function deduplicate(leads) {
  const seen = new Map();
  for (const lead of leads) {
    const key = (lead.fund_name || '').toLowerCase().trim().replace(/\s+/g, ' ');
    if (!key || key === 'unknown' || key.length < 2) continue;
    if (!seen.has(key)) {
      seen.set(key, lead);
    } else {
      const existing = seen.get(key);
      // Merge: take the best data from both
      seen.set(key, {
        ...existing,
        ...lead,
        fund_name: existing.fund_name,
        x_handle: existing.x_handle || lead.x_handle,
        website: existing.website || lead.website,
        email: existing.email || lead.email,
        thesis_bias: existing.thesis_bias || lead.thesis_bias,
        conversation_starter: existing.conversation_starter || lead.conversation_starter,
        category_tags: [...new Set([...(existing.category_tags || []), ...(lead.category_tags || [])])],
        source: `${existing.source}+${lead.source}`,
      });
    }
  }
  return Array.from(seen.values());
}

// ── Thesis match score (0-10) ─────────────────────────────────────
function calcThesisScore(lead) {
  let score = 0;
  const tags = lead.category_tags || [];
  const thesis = (lead.thesis_bias || '').toLowerCase();
  const name = (lead.fund_name || '').toLowerCase();
  const archetype = (lead.archetype || '').toLowerCase();

  if (tags.includes('#AI_Finance')) score += 3;
  if (tags.includes('#DeFi_Infra')) score += 3;
  if (tags.includes('#Infra')) score += 1;
  if (tags.includes('#SeedRoundReady')) score += 1;
  if (archetype.includes('ecosystem')) score += 1; // Ecosystem funds are strategic
  if (archetype.includes('angel')) score += 1;     // Angels = founder intros

  // Top-tier firm bonus
  const topFirms = ['paradigm', 'framework', 'dwf', 'multicoin', 'polychain', 'pantera', 'a16z', 'andreessen', 'binance', 'coinbase', 'dragonfly', 'delphi', 'electric', 'variant', 'robot'];
  if (topFirms.some(f => name.includes(f))) score += 2;

  // Thesis keyword bonus
  if (thesis.includes('autonomous') || thesis.includes('agent')) score += 2;
  if (thesis.includes('liquidity') || thesis.includes('amm') || thesis.includes('defi')) score += 1;
  if (thesis.includes('fourier') || thesis.includes('quant') || thesis.includes('algo')) score += 2;

  // Has X handle (reachable)
  if (lead.x_handle) score += 1;

  return Math.min(score, 10);
}

runModule1().catch(err => {
  log.error(`Module 1 crashed: ${err.message}`);
  log.error(err.stack);
  process.exit(1);
});

module.exports = { runModule1 };
