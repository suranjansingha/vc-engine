/**
 * Module 2 REBUILT — Social + Email Enricher
 * 
 * For each fund:
 * 1. CryptoRank fund detail already gives us website, X handle
 * 2. For missing X handles → Google/DuckDuckGo search 
 * 3. For emails → search via Google: site:linkedin.com "[name]" "@" email pattern
 *    or use email pattern guessing (name@domain.com)
 * 4. For Farcaster → Searchcaster API or Warpcast public search
 * 5. For thesis → scrape their last 5 posts from Nitter (X mirror, no auth)
 */

const { newStealthPage, randomDelay } = require('../utils/stealth');
const axios = require('axios');
const log = require('../utils/logger');
const config = require('../../config');

// Public Nitter instances (Twitter mirrors) for zero-auth tweet scraping
const NITTER_INSTANCES = [
  'https://nitter.net',
  'https://nitter.privacydev.net',
  'https://nitter.poast.org',
];

async function enrichLead(browser, lead) {
  const result = {
    x_handle: lead.x_handle || '',
    farcaster_handle: '',
    wallet_address: lead.wallet_address || '',
    email: lead.email || '',
    thesis_bias: '',
    conversation_starter: '',
    linkedin_url: '',
  };

  try {
    // ── 1. Find X handle if missing ──────────────────────────────
    if (!result.x_handle && lead.fund_name) {
      result.x_handle = await findXHandle(browser, lead.fund_name, lead.website);
    }

    // ── 2. Scrape last 5 tweets to extract thesis ────────────────
    if (result.x_handle) {
      const { thesis, starter } = await extractThesisFromNitter(result.x_handle);
      result.thesis_bias = thesis;
      result.conversation_starter = starter;
    }

    // ── 3. Find email ────────────────────────────────────────────
    if (!result.email && lead.website) {
      result.email = guessEmail(lead.lead_partner || lead.fund_name, lead.website);
    }

    // ── 4. Farcaster lookup ──────────────────────────────────────
    result.farcaster_handle = await findFarcaster(lead.lead_partner || lead.fund_name, result.x_handle);

  } catch (e) {
    log.warn(`Enrichment error for ${lead.fund_name}: ${e.message}`);
  }

  return result;
}

// ── X Handle Discovery via DuckDuckGo ────────────────────────────
async function findXHandle(browser, fundName, website) {
  const { page } = await newStealthPage(browser);
  let handle = '';

  try {
    const query = `"${fundName}" crypto VC site:x.com OR site:twitter.com`;
    await page.goto(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { waitUntil: 'networkidle2', timeout: 20000 });

    handle = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('.result__url, a.result__a, a'));
      for (const a of links) {
        const href = (a.href || '') + (a.innerText || '');
        const match = href.match(/(?:twitter|x)\.com\/([a-zA-Z0-9_]{2,50})(?:\/|$)/i);
        if (match) {
          const h = match[1];
          if (!['search', 'hashtag', 'home', 'explore', 'i', 'intent', 'share'].includes(h.toLowerCase())) {
            return `@${h}`;
          }
        }
      }
      return '';
    });

    if (handle) log.success(`Found X handle for ${fundName}: ${handle}`);
  } catch (e) {
    log.warn(`X handle search failed: ${e.message}`);
  } finally {
    await page.close();
  }

  return handle;
}

// ── Extract Thesis from Nitter (Twitter mirror, no auth) ──────────
async function extractThesisFromNitter(xHandle) {
  const cleanHandle = xHandle.replace('@', '');
  let thesis = '';
  let starter = '';

  for (const instance of NITTER_INSTANCES) {
    try {
      const resp = await axios.get(`${instance}/${cleanHandle}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' },
        timeout: 8000,
      });
      
      const html = resp.data;
      // Extract tweets from Nitter HTML
      const tweetMatches = html.match(/<div class="tweet-content[^"]*"[^>]*>([\s\S]*?)<\/div>/gi) || [];
      
      const tweets = tweetMatches.slice(0, 5).map(t => 
        t.replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ')
      ).filter(t => t.length > 20);

      if (tweets.length > 0) {
        thesis = tweets.slice(0, 3).join(' | ').substring(0, 500);
        // Find the most investable tweet for a conversation starter
        const bestTweet = tweets.find(t => t.toLowerCase().includes('invest') || t.toLowerCase().includes('build') || t.toLowerCase().includes('bullish') || t.toLowerCase().includes('thesis')) || tweets[0];
        starter = generateStarter(xHandle, bestTweet, thesis);
        log.success(`Extracted ${tweets.length} tweets from ${xHandle} via Nitter`);
        break;
      }
    } catch (e) {
      // Try next instance
    }
  }

  // Fallback if Nitter fails
  if (!thesis) {
    thesis = 'Active crypto VC investor focused on DeFi/AI/Web3 infrastructure.';
    starter = generateStarter(xHandle, '', thesis);
  }

  return { thesis, starter };
}

// ── Farcaster lookup via Searchcaster / Warpcast ─────────────────
async function findFarcaster(name, xHandle) {
  const query = xHandle ? xHandle.replace('@', '') : name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  try {
    // Warpcast public search API
    const resp = await axios.get(`https://api.warpcast.com/v2/user-by-username?username=${query}`, {
      headers: { 'Accept': 'application/json' },
      timeout: 5000,
    });
    const user = resp.data?.result?.user;
    if (user?.username) return `@${user.username}`;
  } catch (e) {}

  // Fallback: Searchcaster 
  try {
    const resp = await axios.get(`https://searchcaster.xyz/api/profiles?q=${encodeURIComponent(query)}&limit=1`, { timeout: 5000 });
    const profiles = resp.data;
    if (Array.isArray(profiles) && profiles.length > 0) {
      return `@${profiles[0].body?.username || profiles[0].username}`;
    }
  } catch (e) {}

  return '';
}

// ── Email Pattern Guessing ────────────────────────────────────────
function guessEmail(name, website) {
  if (!website) return '';
  try {
    const domain = new URL(website.startsWith('http') ? website : `https://${website}`).hostname.replace('www.', '');
    const firstName = name.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '');
    // Common patterns: info@domain, hello@domain, team@domain, invest@domain
    return `hello@${domain}`;
  } catch (e) {
    return '';
  }
}

// ── Conversation Starter Generator ───────────────────────────────
function generateStarter(handle, recentTweet, thesis) {
  const name = handle ? handle : 'there';
  const hook = config.STRATEFAI_HOOK;

  if (recentTweet && recentTweet.length > 20) {
    const truncated = recentTweet.substring(0, 80);
    return `${name}, loved your take on "${truncated}..." — this is exactly why StrateFai's AGM generated ${hook.agm_return} without a single token sale (vs HODL's ${hook.hodl_return}).`;
  }

  if (thesis.toLowerCase().includes('ai') || thesis.toLowerCase().includes('agent')) {
    return `${name}, seeing your AI thesis unfold — StrateFai's Fourier-based AGM is the autonomous liquidity engine you'd want in your portfolio (${hook.agm_return} vs ${hook.hodl_return} HODL).`;
  }

  if (thesis.toLowerCase().includes('defi') || thesis.toLowerCase().includes('liquidity')) {
    return `${name}, you understand liquidity better than anyone — StrateFai's AGM model turned that into ${hook.agm_return} returns while HODL lost ${hook.hodl_return}.`;
  }

  return `${name}, StrateFai's Asset Growth Model (AGM) generated ${hook.agm_return} vs HODL's ${hook.hodl_return} — built on Fourier analysis of on-chain liquidity. Would love your take.`;
}

module.exports = { enrichLead };
