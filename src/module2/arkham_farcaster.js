/**
 * Module 2 — Arkham & Farcaster De-anonymizer
 * 
 * Goal: Map the VC/Partner to Farcaster handles and Angel wallet addresses.
 * 
 * Note: Arkham requires strict auth. As part of God-Mode failover, we'll try to 
 * find ENS domains or Warpcast profiles publicly.
 */

const { newStealthPage, randomDelay } = require('../utils/stealth');
const log = require('../utils/logger');
const axios = require('axios');

async function enrichWithWeb3Identity(browser, lead, x_handle) {
  const result = { farcaster_handle: '', wallet_address: '' };
  const queryName = lead.lead_partner || lead.fund_name;
  
  try {
    // 1. Farcaster Lookup (via Searchcaster or public Warpcast API)
    log.info(`[Web3 Identity] Looking up Farcaster for: ${queryName}`);
    
    // We can use the X handle to search Farcaster if we have it
    const searchName = x_handle ? x_handle.replace('@', '') : queryName.replace(/[^a-zA-Z0-9]/g, '');
    
    try {
      const fcResp = await axios.get(`https://searchcaster.xyz/api/profiles?q=${encodeURIComponent(searchName)}`);
      if (fcResp.data && fcResp.data.length > 0) {
        const profile = fcResp.data[0];
        result.farcaster_handle = `@${profile.body.username}`;
        log.success(`[Web3 Identity] Found Farcaster: ${result.farcaster_handle}`);
        
        // Sometimes Farcaster profiles have connected addresses
        if (profile.connectedAddress) {
          result.wallet_address = profile.connectedAddress;
          log.success(`[Web3 Identity] Found linked wallet: ${result.wallet_address}`);
        }
      }
    } catch (e) {
      log.warn(`[Web3 Identity] Farcaster API failed: ${e.message}`);
    }

    // 2. Wallet/Arkham Entity Lookup Failover
    // If no wallet found via Farcaster, try to find an ENS via DuckDuckGo
    if (!result.wallet_address) {
      const { page } = await newStealthPage(browser);
      try {
        const ensQuery = `"${queryName}" .eth site:twitter.com`;
        await page.goto(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(ensQuery)}`, { waitUntil: 'networkidle2' });
        
        const ens = await page.evaluate(() => {
          const text = document.body.innerText;
          const match = text.match(/[a-zA-Z0-9-]+\.eth/);
          return match ? match[0] : null;
        });

        if (ens) {
          result.wallet_address = ens;
          log.success(`[Web3 Identity] Found ENS domain: ${ens}`);
        }
      } catch (e) {
        // Ignore
      } finally {
        await page.close();
      }
    }

  } catch (err) {
    log.error(`[Web3 Identity] Error: ${err.message}`);
  }

  return result;
}

module.exports = { enrichWithWeb3Identity };
