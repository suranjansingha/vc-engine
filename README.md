# StrateFai Fundraising Engine 🚀

An autonomous VC lead discovery and enrichment pipeline for the StrateFai protocol. Scrapes, de-anonymizes, and scores 500+ crypto investors — then pushes enriched data directly to Google Sheets.

## What It Does

- **Module 1** — Scrapes CryptoRank's internal API for 500 Tier-1/2 VC funds with portfolio data
- **Module 2** — Enriches each fund with X handles, websites, emails, and thesis extraction
- **Gap Filler** — DuckDuckGo-based search to fill missing social data
- **Google Sheets Sync** — Auto-pushes all enriched data with bold headers + frozen rows

## Output Fields

| Field | Description |
|---|---|
| Fund Name | Full fund name from CryptoRank |
| Tier | 1 = Top-tier (Paradigm, a16z), 2 = Mid-tier |
| X (Twitter) | @handle — sourced from CryptoRank links or curated map |
| Email | Sourced or guessed from domain pattern |
| Website | Official fund website |
| Portfolio | 3 most recent investments |
| Thesis Bias | Investment focus categories |
| Conversation Starter | AGM-hook DM pre-drafted per fund |
| Thesis Score | 0-10 match score for StrateFai pitch |

## Stack

- Node.js + Puppeteer-Extra (Stealth Plugin)
- Google Sheets API (`googleapis`)
- axios, cheerio, fs-extra, dayjs

## Setup

```bash
npm install
```

Add your Google service account credentials:
```bash
cp /path/to/your-service-account.json credentials.json
```

## Run

```bash
# Build 500 leads from CryptoRank + push to Google Sheets
node src/build_leads.js

# Fill missing X handles / emails / websites
node src/fill_gaps.js

# Run Module 1 (multi-source scraper)
npm run module1

# Run Module 2 (social enrichment)
npm run module2
```

## Architecture

```
src/
├── build_leads.js        # Main: CryptoRank API → enrichment → Sheets
├── fill_gaps.js          # Gap filler: DuckDuckGo search for missing data
├── run.js                # Pipeline orchestrator
├── module1/
│   ├── scraper.js        # Multi-source orchestrator
│   ├── cryptorank.js     # CryptoRank internal API scraper
│   ├── openvc.js         # OpenVC investor directory
│   ├── messari.js        # Messari fundraising rounds
│   ├── rootdata.js       # RootData Web3 VC database
│   ├── theblock.js       # The Block + Blockworks + Crunchbase
│   └── twitter_lists.js  # Curated 60+ known VC handles
├── module2/
│   ├── enricher.js       # Module 2 orchestrator
│   ├── x_scraper.js      # X/Farcaster/Nitter enrichment
│   └── arkham_farcaster.js
└── utils/
    ├── stealth.js        # Puppeteer stealth browser factory
    ├── logger.js         # Colored terminal logger
    ├── google_sheets.js  # Sheets push utility
    └── export_csv.js     # CSV export utility
```

## ⚠️ Security

- `credentials.json` is gitignored — **never commit it**
- Lead data in `/leads/` is gitignored — kept local only
- Rotate your service account key if exposed
