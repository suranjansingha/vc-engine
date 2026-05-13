/**
 * NEW SOURCE: Crypto Twitter / X VC Lists + LinkedIn
 * 
 * Strategy:
 * 1. Scrape known public "Crypto VC" Twitter lists (public lists don't require auth)
 *    - e.g. https://nitter.net/elonmusk/lists (find crypto VC lists)
 *    - Known public VC twitter list pages
 * 2. Scrape LinkedIn public company pages for crypto VC firms
 * 3. Scrape Farcaster channels (/~/channel/vc, /~/channel/defi) for active investors
 */

const axios = require('axios');
const { newStealthPage, randomDelay } = require('../utils/stealth');
const log = require('../utils/logger');

// Known crypto VC Twitter/X handles — seeded from public knowledge
// These are the most active DeFi/AI investors on X
const KNOWN_VC_HANDLES = [
  { handle: '@paradigm', name: 'Paradigm', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@framework', name: 'Framework Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@DWFLabs', name: 'DWF Labs', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@MulticoinCap', name: 'Multicoin Capital', tags: ['#AI_Finance', '#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@dragonfly_xyz', name: 'Dragonfly Capital', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@panteracapital', name: 'Pantera Capital', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@a16zcrypto', name: 'a16z Crypto', tags: ['#AI_Finance', '#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@coinbase_vc', name: 'Coinbase Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@BinanceLabs', name: 'Binance Labs', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@HackVC', name: 'Hack VC', tags: ['#AI_Finance', '#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@DelphiDigital', name: 'Delphi Digital', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@spartan_crypto', name: 'Spartan Group', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@electriccapital', name: 'Electric Capital', tags: ['#AI_Finance', '#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@variantfund', name: 'Variant Fund', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@PolyChainCap', name: 'Polychain Capital', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@hashkey_capital', name: 'HashKey Capital', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@GalaxyHQ', name: 'Galaxy Digital', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@placeholder_vc', name: 'Placeholder VC', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@robot_ventures', name: 'Robot Ventures', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@cmsFund', name: 'CMS Holdings', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@stributed', name: 'Distributed Global', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@crypto_bankers', name: 'Crypto Bankers', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@hypersphere_vc', name: 'Hypersphere Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@outlierventures', name: 'Outlier Ventures', tags: ['#AI_Finance', '#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@morningstar_vc', name: 'Morningstar Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@blockchaincap', name: 'Blockchain Capital', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@OKX_Ventures', name: 'OKX Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@KuCoin_Ventures', name: 'KuCoin Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@SevenXVentures', name: 'SevenX Ventures', tags: ['#AI_Finance', '#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
  { handle: '@folius_ventures', name: 'Folius Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'] },
];

// Known crypto VC Partners (individuals) — key decision makers
const KNOWN_VC_PARTNERS = [
  { handle: '@hasufl', name: 'Hasu', fund: 'Flashbots / Strategic Lead', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner'] },
  { handle: '@mikeyjwang', name: 'Mike Wang', fund: 'Framework Ventures', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@hosseeb', name: 'Haseeb Qureshi', fund: 'Dragonfly Capital', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner'] },
  { handle: '@twobitidiot', name: 'Ryan Selkis', fund: 'Messari', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@VentureCoinist', name: 'Luke Martin', fund: 'Angel/Independent', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@ljin18', name: 'Li Jin', fund: 'Variant Fund', tags: ['#AI_Finance', '#VCPartner'] },
  { handle: '@jessewldn', name: 'Jesse Walden', fund: 'Variant Fund', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner'] },
  { handle: '@adamscochran', name: 'Adam Cochran', fund: 'Cinneamhain Ventures', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@KyleSamani', name: 'Kyle Samani', fund: 'Multicoin Capital', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner'] },
  { handle: '@tttadam', name: 'Adam Goldberg', fund: 'Framework Ventures', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@tomschmidt', name: 'Tom Schmidt', fund: 'Dragonfly Capital', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@RyanWatkins_', name: 'Ryan Watkins', fund: 'Syncracy Capital', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner'] },
  { handle: '@Melt_Dem', name: 'Meltem Demirors', fund: 'CoinShares', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@nikitabier', name: 'Nikita Bier', fund: 'Founding Investor / Angel', tags: ['#AI_Finance', '#VCPartner'] },
  { handle: '@notboring', name: 'Packy McCormick', fund: 'Not Boring Capital', tags: ['#AI_Finance', '#VCPartner'] },
  { handle: '@TuscanyinJapan', name: 'Anatoly Yakovenko', fund: 'Solana/Angel', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@pseudotheos', name: 'Pseudotheos', fund: 'Delphi Ventures', tags: ['#DeFi_Infra', '#AI_Finance', '#VCPartner'] },
  { handle: '@gauntlet_xyz', name: 'Gauntlet', fund: 'Risk Protocol', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@zcstarr', name: 'ZC Starr', fund: 'Angel / Hyperliquid', tags: ['#DeFi_Infra', '#VCPartner'] },
  { handle: '@DeFi_Dad', name: 'DeFi Dad', fund: 'Angel', tags: ['#DeFi_Infra', '#VCPartner'] },
];

// Ecosystem Funds (PRD requirement: Hyperliquid, Base, Solana)
const ECOSYSTEM_FUNDS = [
  { handle: '@HyperliquidX', name: 'Hyperliquid Foundation', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Hyperliquid' },
  { handle: '@Base', name: 'Base Ecosystem Fund', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Base' },
  { handle: '@Uniswap', name: 'Uniswap Foundation', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Ethereum' },
  { handle: '@solana', name: 'Solana Foundation', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Solana' },
  { handle: '@aave', name: 'Aave Grants', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Aave' },
  { handle: '@arbitrum', name: 'Arbitrum Foundation', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Arbitrum' },
  { handle: '@0xPolygon', name: 'Polygon Ventures', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Polygon' },
  { handle: '@Starknet', name: 'Starknet Foundation', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Starknet' },
  { handle: '@NEARProtocol', name: 'NEAR Foundation', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'NEAR' },
  { handle: '@avax', name: 'Avalanche Foundation', tags: ['#DeFi_Infra', '#VCPartner', '#SeedRoundReady'], ecosystem: 'Avalanche' },
];

async function scrapeTwitterLists(browser) {
  log.hunter('Twitter/X Known VC List: Seeding curated list...');
  const leads = [];

  // ── Combine all known VCs into leads ─────────────────────────
  const allKnown = [
    ...KNOWN_VC_HANDLES.map(v => ({ ...v, archetype: 'Lead VC Fund' })),
    ...KNOWN_VC_PARTNERS.map(v => ({ ...v, archetype: 'Strategic Angel / Partner', fund_name: v.fund })),
    ...ECOSYSTEM_FUNDS.map(v => ({ ...v, archetype: 'Ecosystem Fund' })),
  ];

  // ── For each, try to get thesis from Nitter ───────────────────
  for (const vc of allKnown) {
    const cleanHandle = (vc.handle || '').replace('@', '');
    let thesis = '';
    let website = '';
    let email = '';

    // Try to get website from Twitter bio via Nitter
    try {
      const resp = await axios.get(`https://nitter.poast.org/${cleanHandle}`, {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html' },
        timeout: 6000,
      });
      const html = resp.data;
      // Extract bio/pinned tweet
      const bioMatch = html.match(/<div class="profile-bio"[^>]*>([\s\S]*?)<\/div>/i);
      if (bioMatch) thesis = bioMatch[1].replace(/<[^>]+>/g, '').trim().substring(0, 200);
      // Extract website
      const websiteMatch = html.match(/href="(https?:\/\/[^"]+)"[^>]*>[\s\S]*?website/i) ||
                           html.match(/class="profile-website"[^>]*>[\s\S]*?href="(https?:\/\/[^"]+)"/i);
      if (websiteMatch) website = websiteMatch[1];
    } catch (e) {}

    leads.push({
      fund_name: vc.name || cleanHandle,
      lead_partner: vc.archetype === 'Strategic Angel / Partner' ? vc.name : '',
      project_name: '',
      date_of_investment: 'Active',
      round_amount: '',
      stage: 'Unknown',
      website,
      x_handle: vc.handle,
      farcaster_handle: '',
      wallet_address: '',
      email,
      category_tags: vc.tags || ['#VCPartner', '#SeedRoundReady'],
      ecosystem: vc.ecosystem || '',
      archetype: vc.archetype || 'Lead VC Fund',
      source: 'twitter_curated_list',
      enriched: false,
      thesis_bias: thesis || `${vc.archetype} focused on crypto/Web3 investments.`,
      conversation_starter: generateStarter(vc.handle, thesis, vc.tags),
      scraped_at: new Date().toISOString(),
    });

    await new Promise(r => setTimeout(r, 300)); // Light pacing for Nitter
  }

  log.success(`Twitter curated list: ${leads.length} leads seeded`);
  return leads;
}

function generateStarter(handle, thesis, tags) {
  const combined = (tags || []).join(' ') + ' ' + thesis;
  if (combined.includes('AI_Finance') || combined.toLowerCase().includes('ai')) {
    return `${handle}, StrateFai's Fourier-based AGM generated 279% returns while HODL lost 18% — exactly the autonomous DeFi/AI alpha you've been tracking.`;
  }
  if (combined.includes('DeFi_Infra') || combined.toLowerCase().includes('defi')) {
    return `${handle}, StrateFai's Asset Growth Model (AGM) optimized liquidity deployment across Hyperliquid & Solana — 279% vs -18% HODL. Would love your take.`;
  }
  return `${handle}, StrateFai's AGM engine generated 279% returns vs -18% HODL — built on Fourier analysis of on-chain liquidity flows. Worth a conversation?`;
}

module.exports = { scrapeTwitterLists, KNOWN_VC_HANDLES, KNOWN_VC_PARTNERS, ECOSYSTEM_FUNDS };
