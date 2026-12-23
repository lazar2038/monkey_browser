const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { releases } = require('./targets.cjs');

const requested = process.argv.slice(2);
const selected = requested.length ? new Set(requested) : releases.keys();
for (const version of selected) {
  if (!releases.has(version)) {
    throw new Error(`Укажите версию из списка: ${[...releases.keys()].join(', ')}. Для 14 используйте build:chromium-preview.`);
  }
  execFileSync(process.execPath, [path.join(__dirname, 'package-chromium-preview.cjs'), `--target=${version}`],
    { stdio: 'inherit' });
}
