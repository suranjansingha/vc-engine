/**
 * StrateFai Fundraising Engine — Master Runner
 * Chains Module 1 → 2 → 3 in sequence
 *
 * Usage:
 *   npm run scrape          # Full pipeline
 *   npm run module1         # Module 1 only (data collection)
 *   npm run module2         # Module 2 only (enrichment)
 *   npm run module3         # Module 3 only (DM drafting)
 */

const log = require('./utils/logger');
const chalk = require('chalk');

console.log(chalk.magenta.bold(`
╔══════════════════════════════════════════════════════════╗
║       STRATEFAI FUNDRAISING ENGINE — GOD MODE            ║
║       Target: 500+ VC Leads in < 24 Hours               ║
║       AGM Performance Hook: 279% vs -18% HODL           ║
╚══════════════════════════════════════════════════════════╝
`));

// Parse CLI flags
const args = process.argv.slice(2);
const runAll = args.length === 0 || args.includes('--all');
const skipModule1 = args.includes('--skip-scrape');
const skipModule2 = args.includes('--skip-enrich');
const skipModule3 = args.includes('--skip-draft');

async function main() {
  try {
    // ── Module 1: Hungry Capital Scraper ─────────────────────────
    if (runAll || args.includes('--scrape')) {
      const { runModule1 } = require('./module1/scraper');
      await runModule1();
    }

    // ── Module 2: Partner-Level De-anonymizer ─────────────────────
    if (runAll || args.includes('--enrich')) {
      const { runModule2 } = require('./module2/enricher');
      await runModule2();
    }

    // ── Module 3: Founder-to-Founder Bridge ──────────────────────
    // Uncomment when module3/drafter.js is ready:
    // if (runAll || args.includes('--draft')) {
    //   const { runModule3 } = require('./module3/drafter');
    //   await runModule3();
    // }

    log.success('🏁 All active modules complete. Check /leads/ and /outreach/ for outputs.');
  } catch (err) {
    log.error(`Master runner failed: ${err.message}`);
    process.exit(1);
  }
}

main();
