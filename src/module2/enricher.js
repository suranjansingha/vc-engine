/**
 * Module 2 Orchestrator REBUILT — Partner-Level De-anonymizer
 * Uses the enrichLead() function from x_scraper.js
 */

const { launchBrowser, randomDelay } = require('../utils/stealth');
const { enrichLead } = require('./x_scraper');
const log = require('../utils/logger');
const config = require('../../config');
const fs = require('fs-extra');

async function runModule2() {
  log.divider();
  log.hunter('🔍 MODULE 2: Partner-Level De-anonymizer');
  log.divider();

  let rawData;
  try {
    rawData = await fs.readJson(config.OUTPUT.rawVCs);
  } catch (e) {
    log.error(`Could not read ${config.OUTPUT.rawVCs}. Run Module 1 first.`);
    process.exit(1);
  }

  const leads = rawData.leads || [];
  if (leads.length === 0) { log.warn('No leads to enrich.'); return; }
  log.info(`Enriching ${leads.length} leads...`);

  const browser = await launchBrowser();
  const enriched = [];

  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    log.info(`[${i + 1}/${leads.length}] ${lead.fund_name}`);

    const enrichData = await enrichLead(browser, lead);
    await randomDelay(1500, 3000);

    enriched.push({
      ...lead,
      ...enrichData,
      enriched: true,
      enriched_at: new Date().toISOString(),
    });

    // Progressive save every 10 leads
    if ((i + 1) % 10 === 0 || i === leads.length - 1) {
      await fs.writeJson(config.OUTPUT.masterDB, {
        meta: { ...rawData.meta, enriched_at: new Date().toISOString(), total_enriched: enriched.length },
        leads: enriched,
      }, { spaces: 2 });
      log.success(`Saved progress: ${enriched.length} leads enriched`);
    }
  }

  await browser.close();
  log.divider();
  log.success(`✅ Module 2 Complete — ${enriched.length} leads enriched`);
  log.success(`📁 Output: ${config.OUTPUT.masterDB}`);

  // Quick preview of best enriched lead
  const best = enriched.find(l => l.x_handle) || enriched[0];
  if (best) {
    log.hunter('SAMPLE ENRICHED PROFILE:');
    log.data({
      fund: best.fund_name,
      x: best.x_handle,
      email: best.email,
      farcaster: best.farcaster_handle,
      thesis: (best.thesis_bias || '').substring(0, 80),
      starter: (best.conversation_starter || '').substring(0, 100),
    });
  }
}

if (require.main === module) {
  runModule2().catch(err => { log.error(err.message); process.exit(1); });
}

module.exports = { runModule2 };
