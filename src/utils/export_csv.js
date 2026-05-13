const fs = require('fs-extra');
const config = require('../../config');
const log = require('./logger');

async function exportToCSV() {
  try {
    const data = await fs.readJson(config.OUTPUT.masterDB);
    const leads = data.leads || [];
    
    if (leads.length === 0) {
      log.warn('No leads found to export.');
      return;
    }

    // Define CSV headers
    const headers = [
      'ID', 'Fund Name', 'Project Name', 'Lead Partner', 'Date of Investment', 
      'Round Amount', 'Stage', 'Category Tags', 'X Handle', 'Farcaster', 
      'Wallet Address', 'Thesis Match Score', 'Thesis Bias', 'Conversation Starter', 'Source'
    ];

    // Map JSON to CSV rows
    const rows = leads.map(lead => [
      lead.id,
      `"${lead.fund_name || ''}"`,
      `"${lead.project_name || ''}"`,
      `"${lead.lead_partner || ''}"`,
      lead.date_of_investment || '',
      lead.round_amount || '',
      lead.stage || '',
      `"${(lead.category_tags || []).join(', ')}"`,
      lead.x_handle || '',
      lead.farcaster_handle || '',
      lead.wallet_address || '',
      lead.thesis_match_score || 0,
      `"${(lead.thesis_bias || '').replace(/"/g, '""')}"`,
      `"${(lead.conversation_starter || '').replace(/"/g, '""')}"`,
      lead.source || ''
    ]);

    // Combine headers and rows
    const csvContent = [headers.join(',')].concat(rows.map(r => r.join(','))).join('\n');
    
    const csvPath = './leads/vc_master.csv';
    await fs.writeFile(csvPath, csvContent);
    log.success(`Successfully exported ${leads.length} leads to ${csvPath}`);
    log.info(`You can now import this file directly into Google Sheets!`);

  } catch (e) {
    log.error(`CSV Export failed: ${e.message}`);
  }
}

exportToCSV();
