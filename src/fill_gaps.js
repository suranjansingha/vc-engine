/**
 * StrateFai — Gap Filler
 * 
 * For every lead missing X handle / website / email:
 *   1. Search DuckDuckGo HTML: "[Fund Name] crypto site:twitter.com"
 *   2. Extract X handle from results
 *   3. If website missing, also search for it
 *   4. Guess email from domain
 *   5. Save + push to Sheets
 *
 * Run: node src/fill_gaps.js
 */

const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const { google } = require('googleapis');
const fs = require('fs-extra');
const path = require('path');

puppeteer.use(StealthPlugin());

const SPREADSHEET_ID = '1jmukZyr1zTtPeWfog2qJeuf044dYbQa8gY39-UXf0qc';
const CREDENTIALS_PATH = path.join(__dirname, '../credentials.json');

// ── Extended curated map (fills gaps first before searching) ──────
const CURATED = {
  'paradigm':                { x: '@paradigm',          email: 'info@paradigm.xyz',              website: 'https://paradigm.xyz' },
  'framework ventures':      { x: '@framework',          email: 'info@framework.ventures',         website: 'https://framework.ventures' },
  'dwf labs':                { x: '@DWFLabs',            email: 'contact@dwf-labs.com',            website: 'https://dwf-labs.com' },
  'multicoin capital':       { x: '@MulticoinCap',       email: 'info@multicoin.capital',           website: 'https://multicoin.capital' },
  'dragonfly':               { x: '@dragonfly_xyz',      email: 'hello@dragonfly.xyz',             website: 'https://dragonfly.xyz' },
  'pantera capital':         { x: '@PanteraCapital',     email: 'info@panteracapital.com',         website: 'https://panteracapital.com' },
  'andreessen horowitz':     { x: '@a16zcrypto',         email: 'info@a16z.com',                   website: 'https://a16z.com/crypto' },
  'coinbase ventures':       { x: '@cbventures',         email: 'ventures@coinbase.com',           website: 'https://coinbase.com/ventures' },
  'yzi labs':                { x: '@yzilabs',            email: 'labs@binance.com',                website: 'https://yzilabs.com' },
  'binance labs':            { x: '@BinanceLabs',        email: 'labs@binance.com',                website: 'https://labs.binance.com' },
  'polychain capital':       { x: '@PolyChainCap',       email: 'info@polychain.capital',          website: 'https://polychain.capital' },
  'hack vc':                 { x: '@HackVC',             email: 'info@hack.vc',                    website: 'https://hack.vc' },
  'delphi digital':          { x: '@Delphi_Digital',     email: 'info@delphi.xyz',                 website: 'https://delphi.xyz' },
  'delphi ventures':         { x: '@Delphi_Ventures',    email: 'hello@delphiventures.io',         website: 'https://delphiventures.io' },
  'electric capital':        { x: '@electriccapital',    email: 'info@electric.capital',           website: 'https://electric.capital' },
  'variant fund':            { x: '@variantfund',        email: 'hello@variant.fund',              website: 'https://variant.fund' },
  'variant':                 { x: '@variantfund',        email: 'hello@variant.fund',              website: 'https://variant.fund' },
  'robot ventures':          { x: '@robotventures',      email: 'info@robot.ventures',             website: 'https://robot.ventures' },
  'spartan group':           { x: '@spartan_crypto',     email: 'info@spartangroup.io',            website: 'https://spartangroup.io' },
  'the spartan group':       { x: '@spartan_crypto',     email: 'info@spartangroup.io',            website: 'https://spartangroup.io' },
  'hashkey capital':         { x: '@HashKeyGroup',       email: 'capital@hashkey.com',             website: 'https://capital.hashkey.com' },
  'hashkey':                 { x: '@HashKeyGroup',       email: 'capital@hashkey.com',             website: 'https://capital.hashkey.com' },
  'galaxy':                  { x: '@GalaxyHQ',           email: 'info@galaxy.com',                 website: 'https://galaxy.com' },
  'galaxy digital':          { x: '@GalaxyHQ',           email: 'info@galaxy.com',                 website: 'https://galaxy.com' },
  'placeholder':             { x: '@placeholder_vc',     email: 'hello@placeholder.vc',            website: 'https://placeholder.vc' },
  'placeholder ventures':    { x: '@placeholder_vc',     email: 'hello@placeholder.vc',            website: 'https://placeholder.vc' },
  'blockchain capital':      { x: '@blockchaincap',      email: 'info@blockchain.capital',         website: 'https://blockchain.capital' },
  'outlier ventures':        { x: '@outlierventures',    email: 'info@outlierventures.io',         website: 'https://outlierventures.io' },
  'sequoia capital':         { x: '@sequoia',            email: 'info@sequoiacap.com',             website: 'https://sequoiacap.com' },
  'sequoia':                 { x: '@sequoia',            email: 'info@sequoiacap.com',             website: 'https://sequoiacap.com' },
  'digital currency group':  { x: '@DCGco',              email: 'info@dcg.co',                     website: 'https://dcg.co' },
  'dcg':                     { x: '@DCGco',              email: 'info@dcg.co',                     website: 'https://dcg.co' },
  'okx ventures':            { x: '@OKX_Ventures',      email: 'ventures@okx.com',                website: 'https://okx.com/ventures' },
  'animoca brands':          { x: '@animocabrands',      email: 'info@animocabrands.com',          website: 'https://animocabrands.com' },
  'a16z csx':                { x: '@a16zcrypto',         email: 'info@a16z.com',                   website: 'https://a16z.com' },
  'cms holdings':            { x: '@CMSHoldings',        email: 'info@cms.holdings',               website: 'https://cms.holdings' },
  'sevenx ventures':         { x: '@SevenXVentures',    email: 'info@7xvc.com',                   website: 'https://7xvc.com' },
  'folius ventures':         { x: '@folius_ventures',   email: 'info@folius.ventures',            website: 'https://folius.ventures' },
  'y combinator':            { x: '@ycombinator',        email: 'info@ycombinator.com',            website: 'https://ycombinator.com' },
  'general catalyst':        { x: '@gcvp',               email: 'info@generalcatalyst.com',        website: 'https://generalcatalyst.com' },
  'circle':                  { x: '@circle',             email: 'info@circle.com',                 website: 'https://circle.com' },
  'vaneck':                  { x: '@vaneck_us',          email: 'info@vaneck.com',                 website: 'https://vaneck.com' },
  'arthur hayes':            { x: '@CryptoHayes',        email: 'arthur@maelstrom.fund',           website: 'https://maelstrom.fund' },
  'maelstrom':               { x: '@CryptoHayes',        email: 'arthur@maelstrom.fund',           website: 'https://maelstrom.fund' },
  'balaji srinivasan':       { x: '@balajis',            email: 'balaji@balajis.com',              website: 'https://balajis.com' },
  'stani kulechov':          { x: '@StaniKulechov',      email: 'stani@aave.com',                  website: 'https://aave.com' },
  'anatoly yakovenko':       { x: '@aeyakovenko',        email: 'anatoly@solana.com',              website: 'https://solana.com' },
  'sandeep nailwal':         { x: '@sandeepnailwal',     email: 'sandeep@polygon.technology',      website: 'https://polygon.technology' },
  'raj gokal':               { x: '@rajgokal',           email: 'raj@solana.com',                  website: 'https://solana.com' },
  'alex svanevik':           { x: '@alexsvanevik',       email: 'alex@nansen.ai',                  website: 'https://nansen.ai' },
  'santiago roel santos':    { x: '@santiagoroel',       email: 'santiago@iosg.vc',                website: 'https://iosg.vc' },
  'bankless ventures':       { x: '@banklesshq',         email: 'info@bankless.com',               website: 'https://bankless.com' },
  'franklin templeton':      { x: '@FTI_US',             email: 'info@franklintempleton.com',      website: 'https://franklintempleton.com' },
  'kucoin ventures':         { x: '@KuCoin_Ventures',   email: 'ventures@kucoin.com',             website: 'https://kucoin.com/ventures' },
  'gate.io ventures':        { x: '@gate_io',            email: 'ventures@gate.io',               website: 'https://gate.io' },
  'huobi ventures':          { x: '@HuobiGlobal',        email: 'ventures@huobi.com',              website: 'https://www.htx.com' },
  'brevan howard digital':   { x: '@BrevanHoward',       email: 'digital@brevanhoward.com',        website: 'https://brevanhoward.com' },
  'chapter one':             { x: '@chapterone',         email: 'info@chapterone.com',             website: 'https://chapterone.com' },
  'abcde':                   { x: '@ABCDELabs',          email: 'info@abcde.vc',                   website: 'https://abcde.vc' },
  'jinglan wang':            { x: '@jinglanW',           email: 'jinglan@optimism.io',             website: 'https://optimism.io' },
  'libertus capital':        { x: '@LibertusCapital',    email: 'info@libertuscapital.com',        website: 'https://libertuscapital.com' },
  'a_capital':               { x: '@acapital',           email: 'info@acapital.com',               website: 'https://acapital.com' },
  'fifth era':               { x: '@FifthEra',           email: 'info@fifthera.com',               website: 'https://fifthera.com' },
  'sv angel':                { x: '@SVAngel',            email: 'info@svangel.com',                website: 'https://svangel.com' },
  'archetype ventures':      { x: '@archetype_vc',       email: 'info@archetype.vc',               website: 'https://archetype.vc' },
  'bankless capital':        { x: '@banklesshq',         email: 'info@bankless.com',               website: 'https://bankless.com' },
  'multicoin':               { x: '@MulticoinCap',       email: 'info@multicoin.capital',          website: 'https://multicoin.capital' },
  'spartan':                 { x: '@spartan_crypto',     email: 'info@spartangroup.io',            website: 'https://spartangroup.io' },
  '500 global':              { x: '@500Global',          email: 'info@500.co',                     website: 'https://500.co' },
  'volt capital':            { x: '@voltcapital',        email: 'info@voltcapital.co',             website: 'https://voltcapital.co' },
  'woodstock fund':          { x: '@WoodstockFund',      email: 'info@woodstockfund.com',          website: 'https://woodstockfund.com' },
  'kyros ventures':          { x: '@KyrosVentures',      email: 'info@kyros.ventures',             website: 'https://kyros.ventures' },
  'rarestone capital':       { x: '@RareStoneCap',       email: 'info@rarestone.capital',          website: 'https://rarestone.capital' },
  'dao maker':               { x: '@DAOMaker',           email: 'info@daomaker.com',               website: 'https://daomaker.com' },
  'near foundation':         { x: '@nearprotocol',       email: 'grants@near.foundation',          website: 'https://near.foundation' },
  'polygon ventures':        { x: '@0xPolygon',          email: 'ventures@polygon.technology',     website: 'https://polygon.technology' },
  'solana foundation':       { x: '@solana',             email: 'grants@solana.foundation',        website: 'https://solana.foundation' },
  'avalanche foundation':    { x: '@avalancheavax',      email: 'info@avax.network',               website: 'https://avax.network' },
  'arbitrum foundation':     { x: '@arbitrum',           email: 'info@arbitrum.foundation',        website: 'https://arbitrum.foundation' },
  'dialectic capital':       { x: '@dialectic_ch',       email: 'info@dialectic.ch',               website: 'https://dialectic.ch' },
  'blizzard fund':           { x: '@avax',               email: 'blizzard@avax.network',           website: 'https://blizzard.avax.network' },
  'iosg ventures':           { x: '@IOSGVC',             email: 'info@iosg.vc',                    website: 'https://iosg.vc' },
  'sfermion':                { x: '@sfermion_io',        email: 'info@sfermion.io',                website: 'https://sfermion.io' },
  'hyperliquid':             { x: '@HyperliquidX',       email: 'info@hyperliquid.xyz',            website: 'https://hyperliquid.xyz' },
  'ledgerprime':             { x: '@LedgerPrime',        email: 'info@ledgerprime.com',            website: 'https://ledgerprime.com' },
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Try DuckDuckGo search for X handle ────────────────────────────
async function searchForHandle(page, fundName) {
  try {
    const q = encodeURIComponent(`"${fundName}" crypto VC twitter.com OR x.com`);
    await page.goto(`https://html.duckduckgo.com/html/?q=${q}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await sleep(800);

    const handle = await page.evaluate(() => {
      const text = document.body.innerText + ' ' + Array.from(document.querySelectorAll('a')).map(a => a.href).join(' ');
      const matches = text.match(/(?:twitter|x)\.com\/([a-zA-Z0-9_]{2,50})(?:\/|\s|$)/gi) || [];
      const found = new Set();
      for (const m of matches) {
        const h = m.replace(/.*(?:twitter|x)\.com\//i, '').replace(/[/\s].*/, '');
        if (h && !['search', 'hashtag', 'home', 'explore', 'i', 'intent', 'share', 'login', 'signup'].includes(h.toLowerCase())) {
          found.add(h);
        }
      }
      return found.size > 0 ? '@' + [...found][0] : '';
    });

    return handle;
  } catch { return ''; }
}

// ── Try DuckDuckGo search for website ─────────────────────────────
async function searchForWebsite(page, fundName) {
  try {
    const q = encodeURIComponent(`"${fundName}" crypto VC official website`);
    await page.goto(`https://html.duckduckgo.com/html/?q=${q}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await sleep(600);

    const website = await page.evaluate((name) => {
      const links = Array.from(document.querySelectorAll('.result__url, a.result__a'));
      for (const a of links) {
        const href = a.href || '';
        if (href && !href.includes('duckduckgo') && !href.includes('twitter') && !href.includes('linkedin')) {
          try { new URL(href); return href; } catch {}
        }
      }
      return '';
    }, fundName);

    return website;
  } catch { return ''; }
}

function guessEmail(name, website) {
  if (!website) return '';
  try {
    const domain = new URL(website.startsWith('http') ? website : `https://${website}`).hostname.replace('www.', '');
    return `hello@${domain}`;
  } catch { return ''; }
}

// ── Main gap-filler ───────────────────────────────────────────────
async function main() {
  console.log('🔍 StrateFai Gap Filler — Starting...\n');
  const data = await fs.readJson('./leads/vc_master.json');
  const leads = data.leads;

  // Find leads with missing critical fields
  const missing = leads.filter(l => !l.x_handle || !l.email || !l.website);
  console.log(`Found ${missing.length} leads with gaps. Filling now...\n`);

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled'],
  });
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124 Safari/537.36');

  let filled = 0;
  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    if (lead.x_handle && lead.email && lead.website) continue;

    const nameLower = (lead.fund_name || '').toLowerCase();
    
    // 1. Check curated map first (instant, no network)
    const curated = Object.entries(CURATED).find(([k]) => nameLower.includes(k))?.[1];
    if (curated) {
      if (!lead.x_handle && curated.x) lead.x_handle = curated.x;
      if (!lead.website && curated.website) lead.website = curated.website;
      if (!lead.email && curated.email) lead.email = curated.email;
      // Rebuild conversation starter with real handle
      if (lead.x_handle) {
        lead.conversation_starter = `${lead.x_handle}, StrateFai's AGM generated 279% returns vs -18% HODL — Fourier-based liquidity optimization on Hyperliquid/Solana. Worth 5 mins?`;
      }
      filled++;
      continue;
    }

    // 2. If still missing X, search DuckDuckGo
    if (!lead.x_handle) {
      process.stdout.write(`\r  [${i+1}/${leads.length}] Searching X for: ${lead.fund_name.substring(0,40).padEnd(40)}`);
      const found = await searchForHandle(page, lead.fund_name);
      if (found) {
        lead.x_handle = found;
        lead.conversation_starter = `${found}, StrateFai's AGM generated 279% returns vs -18% HODL — Fourier-based liquidity optimization on Hyperliquid/Solana. Worth 5 mins?`;
        filled++;
      }
      await sleep(700);
    }

    // 3. If still missing website, search for it
    if (!lead.website) {
      const site = await searchForWebsite(page, lead.fund_name);
      if (site) lead.website = site;
      await sleep(500);
    }

    // 4. Guess email from domain
    if (!lead.email && lead.website) {
      lead.email = guessEmail(lead.fund_name, lead.website);
    }
  }

  await browser.close();
  console.log(`\n\n✅ Filled gaps for ${filled} leads`);

  // Re-audit
  const stillMissingX = leads.filter(l => !l.x_handle).length;
  const stillMissingEmail = leads.filter(l => !l.email).length;
  console.log(`After fill — Missing X: ${stillMissingX} | Missing email: ${stillMissingEmail}`);

  // Save
  await fs.writeJson('./leads/vc_master.json', { ...data, leads }, { spaces: 2 });
  console.log('✅ Saved to vc_master.json');

  // Push to Sheets
  await pushToSheets(leads);
}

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
    l.id, l.fund_name, l.fund_tier||'', l.fund_type||'', l.location||'', l.website||'',
    l.x_handle||'', l.email||'', l.linkedin||'', l.lead_partner||'',
    l.portfolio_preview||'', l.total_investments||'', l.lead_investments||'',
    l.category_tags||'', l.thesis_bias||'', l.conversation_starter||'',
    l.thesis_match_score||'', l.source||'', l.scraped_at||''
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
    spreadsheetId: SPREADSHEET_ID, range: `'${tabName}'!A1`,
    valueInputOption: 'USER_ENTERED', resource: { values: [headers, ...rows] },
  });
  console.log(`✅ Pushed ${leads.length} leads → "${tabName}"`);
  console.log(`🔗 https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}`);
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
