const { google } = require('googleapis');
const fs = require('fs-extra');
const config = require('../../config');
const log = require('./logger');
const path = require('path');

const CREDENTIALS_PATH = path.join(__dirname, '../../credentials.json');
const SPREADSHEET_ID = '1jmukZyr1zTtPeWfog2qJeuf044dYbQa8gY39-UXf0qc';

async function pushToGoogleSheets() {
  try {
    log.info('Authenticating with Google Sheets API...');
    const auth = new google.auth.GoogleAuth({
      keyFile: CREDENTIALS_PATH,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    const client = await auth.getClient();
    const sheets = google.sheets({ version: 'v4', auth: client });

    log.info('Reading master VC database...');
    const data = await fs.readJson(config.OUTPUT.masterDB);
    const leads = data.leads || [];

    if (leads.length === 0) { log.warn('No leads found.'); return; }

    // ── Full column set ──────────────────────────────────────────
    const headers = [
      'ID',
      'Fund Name',
      'Fund Tier',
      'Fund Type',
      'Location',
      'Website',
      'X (Twitter) Handle',
      'Farcaster Handle',
      'Email',
      'Lead Partner Name',
      'Portfolio Preview',
      'Total Investments',
      'Lead Investments',
      'Recent Project',
      'Investment Date',
      'Round Amount',
      'Stage',
      'Category Tags',
      'Wallet / ENS',
      'Thesis Bias',
      'Conversation Starter (AGM Hook)',
      'Thesis Match Score',
      'Source',
    ];

    const rows = leads.map(l => [
      l.id || '',
      l.fund_name || '',
      l.fund_tier !== undefined ? String(l.fund_tier) : '',
      l.fund_type || '',
      l.location || '',
      l.website || '',
      l.x_handle || '',
      l.farcaster_handle || '',
      l.email || '',
      l.lead_partner || '',
      l.portfolio_preview || '',
      l.total_investments !== undefined ? String(l.total_investments) : '',
      l.lead_investments !== undefined ? String(l.lead_investments) : '',
      l.project_name || '',
      l.date_of_investment || '',
      l.round_amount || '',
      l.stage || '',
      (l.category_tags || []).join(', '),
      l.wallet_address || '',
      (l.thesis_bias || '').substring(0, 200),
      (l.conversation_starter || '').substring(0, 300),
      l.thesis_match_score !== undefined ? String(l.thesis_match_score) : '',
      l.source || '',
    ]);

    const values = [headers, ...rows];
    const dateStr = new Date().toISOString().split('T')[0];
    const baseName = `VC Leads - ${dateStr}`;

    // Check if tab already exists — if so, update it; else create it
    const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const existingSheets = spreadsheet.data.sheets.map(s => s.properties.title);
    
    let newSheetName = baseName;
    // If the base name exists, use it (overwrite); otherwise create new
    const tabExists = existingSheets.includes(baseName);

    if (!tabExists) {
      log.info(`Creating new tab: "${newSheetName}"...`);
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        resource: { requests: [{ addSheet: { properties: { title: newSheetName } } }] }
      });
    } else {
      log.info(`Tab "${newSheetName}" already exists — updating in place...`);
      // Clear existing data first
      await sheets.spreadsheets.values.clear({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${newSheetName}'!A1:Z`,
      });
    }

    // Write data
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${newSheetName}'!A1`,
      valueInputOption: 'USER_ENTERED',
      resource: { values },
    });

    // Format headers (bold + freeze row)
    const sheetInfo = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const newSheet = sheetInfo.data.sheets.find(s => s.properties.title === newSheetName);
    const sheetId = newSheet?.properties?.sheetId;

    if (sheetId !== undefined) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        resource: {
          requests: [
            // Bold headers
            {
              repeatCell: {
                range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
                cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.12, green: 0.12, blue: 0.12 } } },
                fields: 'userEnteredFormat(textFormat,backgroundColor)',
              }
            },
            // Freeze first row
            {
              updateSheetProperties: {
                properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
                fields: 'gridProperties.frozenRowCount',
              }
            }
          ]
        }
      });
    }

    log.success(`✅ Pushed ${rows.length} leads to Google Sheets tab "${newSheetName}"`);
    log.success(`🔗 https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}`);

  } catch (err) {
    log.error(`Google Sheets Error: ${err.message}`);
    throw err;
  }
}

pushToGoogleSheets().catch(console.error);
