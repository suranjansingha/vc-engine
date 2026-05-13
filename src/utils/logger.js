/**
 * Logger — Chalk-colored terminal output
 */

const chalk = require('chalk');

const log = {
  info:    (msg) => console.log(chalk.cyan(`[INFO]  ${msg}`)),
  success: (msg) => console.log(chalk.green(`[✓]     ${msg}`)),
  warn:    (msg) => console.log(chalk.yellow(`[WARN]  ${msg}`)),
  error:   (msg) => console.log(chalk.red(`[✗]     ${msg}`)),
  hunter:  (msg) => console.log(chalk.magenta(`[🎯 HUNTER] ${msg}`)),
  data:    (msg) => console.log(chalk.white(`[DATA]  ${JSON.stringify(msg, null, 2)}`)),
  divider: ()    => console.log(chalk.gray('─'.repeat(60))),
};

module.exports = log;
