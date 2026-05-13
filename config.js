/**
 * StrateFai Fundraising Engine — Global Config
 * God-Mode: Proxy-Ready, Stealth-First, $0 Spend
 */

module.exports = {
  // ── Target Categories ─────────────────────────────────────────
  TARGET_CATEGORIES: ['DeFi', 'AI', 'Infrastructure', 'Web3', 'Blockchain'],
  TARGET_STAGES: ['seed', 'pre-seed', 'strategic', 'series-a'],
  LOOKBACK_DAYS: 180, // 6 months

  // ── StrateFai Hook Data (AGM Performance) ─────────────────────
  STRATEFAI_HOOK: {
    agm_return: '279%',
    hodl_return: '-18%',
    edge: 'Fourier-based Asset Growth Model (AGM)',
    one_liner: 'StrateFai generated 279% returns via AGM vs -18% for HODL — without a single token sale.',
  },

  // ── Scrape Targets ────────────────────────────────────────────
  SOURCES: {
    cryptorank: 'https://cryptorank.io/funding-analytics',
    openvc: 'https://openvc.app/investors',
    messari: 'https://messari.io/fundraising/rounds',
  },

  // ── Stealth Config ────────────────────────────────────────────
  STEALTH: {
    headless: true,
    slowMo: 80,
    timeout: 60000,
    viewport: { width: 1440, height: 900 },
    // Residential proxy placeholder — swap in credentials when available
    proxy: process.env.PROXY_URL || null,
  },

  // ── Rate Limiting ─────────────────────────────────────────────
  RATE_LIMIT: {
    minDelay: 2500,   // ms between requests
    maxDelay: 6000,
    maxConcurrent: 1,
  },

  // ── Output Paths ──────────────────────────────────────────────
  OUTPUT: {
    rawVCs: './leads/raw_vcs.json',
    masterDB: './leads/vc_master.json',
    outreachDrafts: './outreach/drafts_v1.md',
    screenshots: './leads/screenshots/',
  },
};
