/**
 * StrateFai — ONE SCRIPT TO RULE THEM ALL
 * 
 * Pulls 500 VC funds from CryptoRank Next.js API.
 * For each fund: extracts website, X handle, description, portfolio.
 * Merges with curated known-handles list.
 * Pushes directly to Google Sheets.
 * 
 * Run: node src/build_leads.js
 */

const axios = require('axios');
const { google } = require('googleapis');
const fs = require('fs-extra');
const path = require('path');

const BUILD_ID = '1778502913009';
const SPREADSHEET_ID = '1jmukZyr1zTtPeWfog2qJeuf044dYbQa8gY39-UXf0qc';
const CREDENTIALS_PATH = path.join(__dirname, '../credentials.json');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Referer': 'https://cryptorank.io/',
  'Accept': 'application/json',
};

// ── Curated known X handles (never blank for these) ───────────────
const KNOWN_HANDLES = {
  'paradigm':                    { x: '@paradigm',        email: 'info@paradigm.xyz',      website: 'https://www.paradigm.xyz' },
  'framework ventures':          { x: '@framework',       email: 'info@framework.ventures', website: 'https://framework.ventures' },
  'dwf labs':                    { x: '@DWFLabs',         email: 'contact@dwf-labs.com',    website: 'https://dwf-labs.com' },
  'multicoin capital':           { x: '@MulticoinCap',    email: 'info@multicoin.capital',  website: 'https://multicoin.capital' },
  'dragonfly capital':           { x: '@dragonfly_xyz',   email: 'hello@dragonfly.xyz',     website: 'https://www.dragonfly.xyz' },
  'pantera capital':             { x: '@panteracapital',  email: 'info@panteracapital.com', website: 'https://panteracapital.com' },
  'andreessen horowitz':         { x: '@a16zcrypto',      email: 'info@a16z.com',           website: 'https://a16z.com/crypto' },
  'coinbase ventures':           { x: '@cbventures',      email: 'ventures@coinbase.com',   website: 'https://coinbase.com/ventures' },
  'binance labs':                { x: '@BinanceLabs',     email: 'labs@binance.com',        website: 'https://labs.binance.com' },
  'yzi labs':                    { x: '@BinanceLabs',     email: 'labs@binance.com',        website: 'https://labs.binance.com' },
  'polychain capital':           { x: '@PolyChainCap',    email: 'info@polychain.capital',  website: 'https://polychain.capital' },
  'hack vc':                     { x: '@HackVC',          email: 'info@hack.vc',            website: 'https://hack.vc' },
  'delphi digital':              { x: '@DelphiDigital',   email: 'info@delphi.xyz',         website: 'https://delphi.xyz' },
  'electric capital':            { x: '@electriccapital', email: 'info@electric.capital',   website: 'https://electric.capital' },
  'variant fund':                { x: '@variantfund',     email: 'hello@variant.fund',      website: 'https://variant.fund' },
  'robot ventures':              { x: '@robot_ventures',  email: 'info@robot.ventures',     website: 'https://robot.ventures' },
  'spartan group':               { x: '@spartan_crypto',  email: 'info@spartangroup.io',    website: 'https://spartangroup.io' },
  'hashkey capital':             { x: '@hashkey_capital', email: 'capital@hashkey.com',     website: 'https://capital.hashkey.com' },
  'galaxy digital':              { x: '@GalaxyHQ',        email: 'info@galaxy.com',         website: 'https://galaxy.com' },
  'placeholder':                 { x: '@placeholder_vc',  email: 'hello@placeholder.vc',    website: 'https://placeholder.vc' },
  'blockchain capital':          { x: '@blockchaincap',   email: 'info@blockchain.capital', website: 'https://blockchain.capital' },
  'outlier ventures':            { x: '@outlierventures', email: 'info@outlierventures.io', website: 'https://outlierventures.io' },
  'sequoia capital':             { x: '@sequoia',         email: 'info@sequoiacap.com',     website: 'https://sequoiacap.com' },
  'digital currency group':      { x: '@DCGco',           email: 'info@dcg.co',             website: 'https://dcg.co' },
  'okx ventures':                { x: '@OKX_Ventures',   email: 'ventures@okx.com',        website: 'https://okx.com/ventures' },
  'animoca brands':              { x: '@animocabrands',   email: 'info@animocabrands.com',  website: 'https://animocabrands.com' },
  'a16z csx':                    { x: '@a16zcrypto',      email: 'info@a16z.com',           website: 'https://a16z.com' },
  'cms holdings':                { x: '@cmsFund',         email: 'info@cms.holdings',       website: 'https://cms.holdings' },
  'sevenx ventures':             { x: '@SevenXVentures',  email: 'info@7xvc.com',           website: 'https://7xvc.com' },
};

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Step 1: Fetch all VC fund slugs ───────────────────────────────
async function fetchAllFundSlugs() {
  console.log('📡 Fetching fund list from CryptoRank...');
  const all = [];
  let offset = 0;
  while (offset < 500) {
    try {
      const resp = await axios.get(`https://api.cryptorank.io/v0/funds?limit=50&offset=${offset}`, { headers: HEADERS, timeout: 10000 });
      const funds = resp.data?.data || [];
      if (!funds.length) break;
      all.push(...funds);
      console.log(`  Fetched ${all.length} funds...`);
      offset += 50;
      await sleep(400);
    } catch (e) { break; }
  }
  return all;
}

// ── Step 2: Get website + X handle for each fund via Next.js API ──
async function enrichFundDetail(slug) {
  try {
    const url = `https://cryptorank.io/_next/data/${BUILD_ID}/en/funds/${slug}.json`;
    const resp = await axios.get(url, { headers: HEADERS, timeout: 8000 });
    const fund = resp.data?.pageProps?.fund || {};
    const links = fund.links || [];

    const website = links.find(l => l.type === 'web')?.value || '';
    const twitter = links.find(l => l.type === 'twitter')?.value || '';
    const linkedin = links.find(l => l.type === 'linkedin')?.value || '';
    const xHandle = twitter ? '@' + twitter.replace(/.*twitter\.com\/|.*x\.com\//, '').split('?')[0].replace(/\/$/, '') : '';
    const categories = (fund.categoriesDistribution || []).slice(0, 3).map(c => c.name);

    return { website, x_handle: xHandle, linkedin, categories, description: fund.shortDescription || '' };
  } catch (e) {
    return { website: '', x_handle: '', linkedin: '', categories: [], description: '' };
  }
}

// ── Step 3: Build complete lead object ────────────────────────────
function buildLead(fund, detail, idx) {
  const name = fund.name || '';
  const nameLower = name.toLowerCase();
  const known = Object.entries(KNOWN_HANDLES).find(([k]) => nameLower.includes(k))?.[1] || {};

  const website = detail.website || known.website || '';
  const x_handle = detail.x_handle || known.x || '';
  const email = known.email || guessEmail(name, website);

  const cats = detail.categories;
  const tags = ['#VCPartner', '#SeedRoundReady'];
  if (cats.some(c => /defi|decentralized/i.test(c))) tags.push('#DeFi_Infra');
  if (cats.some(c => /ai|artificial|machine/i.test(c))) tags.push('#AI_Finance');
  if (cats.some(c => /infra|infrastructure|blockchain service/i.test(c))) tags.push('#Infra');
  tags.push('#Web3');

  const starter = x_handle
    ? `${x_handle}, StrateFai's AGM generated 279% returns vs -18% HODL — Fourier-based liquidity optimization on Hyperliquid/Solana. Worth a conversation?`
    : `StrateFai's AGM generated 279% returns vs -18% HODL — built on Fourier-based on-chain liquidity analysis. Would love your take.`;

  return {
    id: `VC-${String(idx + 1).padStart(4, '0')}`,
    fund_name: name,
    fund_tier: fund.tier || '',
    fund_type: fund.type || '',
    location: fund.location || '',
    website,
    x_handle,
    email,
    linkedin: detail.linkedin || '',
    lead_partner: '',
    portfolio_preview: (fund.coins || []).slice(0, 3).map(c => c.name).join(', '),
    total_investments: fund.totalInvestments || '',
    lead_investments: fund.leadInvestments || '',
    category_tags: tags.join(', '),
    description: detail.description || '',
    thesis_bias: cats.length ? `Active in: ${cats.join(', ')}` : 'Crypto/Web3 VC',
    conversation_starter: starter,
    thesis_match_score: calcScore(name, tags, x_handle),
    source: 'cryptorank',
    scraped_at: new Date().toISOString(),
  };
}

function guessEmail(name, website) {
  if (!website) return '';
  try {
    const domain = new URL(website.startsWith('http') ? website : `https://${website}`).hostname.replace('www.', '');
    return `hello@${domain}`;
  } catch { return ''; }
}

function calcScore(name, tags, x_handle) {
  let s = 0;
  if (tags.includes('#AI_Finance')) s += 3;
  if (tags.includes('#DeFi_Infra')) s += 3;
  if (tags.includes('#Infra')) s += 1;
  if (x_handle) s += 1;
  const top = ['paradigm','framework','dwf','multicoin','polychain','pantera','a16z','binance','coinbase','dragonfly','delphi','electric','hack','robot'];
  if (top.some(f => name.toLowerCase().includes(f))) s += 2;
  return Math.min(s, 10);
}

// ── Step 4: Push to Google Sheets ─────────────────────────────────
async function pushToSheets(leads) {
  console.log('\n📊 Pushing to Google Sheets...');
  const auth = new google.auth.GoogleAuth({ keyFile: CREDENTIALS_PATH, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  const sheets = google.sheets({ version: 'v4', auth: await auth.getClient() });

  const headers = [
    'ID', 'Fund Name', 'Tier', 'Type', 'Location', 'Website',
    'X (Twitter)', 'Email', 'LinkedIn', 'Lead Partner',
    'Portfolio (Recent)', 'Total Investments', 'Lead Investments',
    'Category Tags', 'Thesis Bias', 'Conversation Starter (AGM Hook)',
    'Thesis Score', 'Source', 'Scraped At'
  ];
  const rows = leads.map(l => [
    l.id, l.fund_name, l.fund_tier, l.fund_type, l.location, l.website,
    l.x_handle, l.email, l.linkedin, l.lead_partner,
    l.portfolio_preview, l.total_investments, l.lead_investments,
    l.category_tags, l.thesis_bias, l.conversation_starter,
    l.thesis_match_score, l.source, l.scraped_at
  ]);

  const tabName = `VC Leads - ${new Date().toISOString().split('T')[0]}`;
  const existing = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const exists = existing.data.sheets.some(s => s.properties.title === tabName);

  if (!exists) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: SPREADSHEET_ID, resource: { requests: [{ addSheet: { properties: { title: tabName } } }] } });
  } else {
    await sheets.spreadsheets.values.clear({ spreadsheetId: SPREADSHEET_ID, range: `'${tabName}'!A1:Z` });
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${tabName}'!A1`,
    valueInputOption: 'USER_ENTERED',
    resource: { values: [headers, ...rows] },
  });

  // Bold header row
  const sheetId = (await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID })).data.sheets.find(s => s.properties.title === tabName)?.properties?.sheetId;
  if (sheetId !== undefined) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: SPREADSHEET_ID, resource: { requests: [
      { repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.07, green: 0.07, blue: 0.12 } } }, fields: 'userEnteredFormat(textFormat,backgroundColor)' } },
      { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } }
    ] } });
  }

  console.log(`✅ Pushed ${leads.length} leads to tab "${tabName}"`);
  console.log(`🔗 https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}`);
}

// ── MAIN ──────────────────────────────────────────────────────────
async function main() {
  console.log('🚀 StrateFai Lead Builder — Starting...\n');

  const funds = await fetchAllFundSlugs();
  console.log(`\n✅ Got ${funds.length} funds. Enriching with social data...\n`);

  const leads = [];
  for (let i = 0; i < funds.length; i++) {
    const fund = funds[i];
    process.stdout.write(`\r  Enriching [${i + 1}/${funds.length}] ${fund.name.substring(0, 40).padEnd(40)}`);
    const detail = await enrichFundDetail(fund.slug);
    leads.push(buildLead(fund, detail, i));
    await sleep(300); // Polite pacing
  }

  console.log(`\n\n✅ Enriched ${leads.length} leads`);
  leads.sort((a, b) => b.thesis_match_score - a.thesis_match_score);

  // Save locally
  await fs.ensureDir('./leads');
  await fs.writeJson('./leads/vc_master.json', { meta: { total: leads.length, generated_at: new Date().toISOString() }, leads }, { spaces: 2 });

  // Push to Sheets
  await pushToSheets(leads);

  // Print top 10
  console.log('\n🏆 TOP 10 LEADS:');
  leads.slice(0, 10).forEach((l, i) => {
    console.log(`${i + 1}. ${l.fund_name} | ${l.x_handle || 'no X'} | ${l.email || 'no email'} | Score: ${l.thesis_match_score}`);
  });
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
