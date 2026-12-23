// Run after building the four platforms. Only the listed packages enter the catalog.
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { releases } = require('../macOS/scripts/targets.cjs');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'dist');
const packages = [];
const notes = {
  macOS: 'Откройте DMG или распакуйте ZIP и перенесите приложение в «Программы». Подпись локальная (ad hoc). Вход в Google есть на новой вкладке, в Electron — в меню Google. На Intel Mac с Sonoma проверено открытие формы Google в версиях до 14 включительно. Для 15, 26 и 27 проверены архивы, подписи и архитектура без запуска.',
  Windows: 'Распакуйте весь ZIP. Запустите Monkey Browser.exe или Monkey Browser - Google.exe для входа в том же профиле. Загрузчики без цифровой подписи. Проверены исполняемые файлы и архивы. На Windows запуск не проверен.',
  Android: 'Выберите APK для своей версии Android. Вход в Google проходит в установленном браузере через Custom Tabs или в его обычной вкладке. Проверены переходы по адресам, уровни API и тестовые подписи. На телефоне запуск не проверен.',
  iOS: 'Эти экспериментальные IPA без подписи нельзя установить на iPhone. Для устройства нужны iPhoneOS SDK, пересборка и подпись в Xcode. Для iPhone 5s предусмотрены цели iOS 7–12. На Mac проверены файлы ARM64, обработка адресов и кнопки в Mac Catalyst.',
};
function add(platform, version, detail, file, command) {
  packages.push({ platform, version, detail, file: platform + '/' + file, command });
}
for (const version of ['27','26','15','14','13','12','11','10.15','10.14','10.13','10.12']) {
  if (version === '14') {
    add('macOS', version, 'Sonoma · Intel · Preview', 'Monkey-Browser-0.2.2-Preview-macOS-Intel.dmg', 'npm run build:chromium-preview');
    add('macOS', version, 'Sonoma · Intel · Electron', `Monkey-Browser-${pkg.version}-macOS-Intel.dmg`, 'npm run build:mac');
    continue;
  }
  const engine = releases.get(version);
  const cpu = engine.arch === 'arm64' ? 'Apple Silicon' : 'Intel';
  add('macOS', version, cpu + ' · Chromium ' + parseInt(engine.version),
    `Monkey-Browser-0.2.2-macOS-${version}-${engine.arch}.zip`, 'npm run build:mac:releases -- ' + version);
}
add('macOS','10.7','Lion · Intel · Legacy 124','Monkey Browser iOS 124 Legacy.dmg','npm run build:lion');
for (const version of ['11','10','8.1','8','7','Vista','XP']) {
  const cpu = ['11','10'].includes(version) ? 'x64' : 'x86';
  add('Windows',version,cpu + (cpu === 'x64' ? ' · Chromium 162' : ' · Supermium 150'),
    `Monkey-Browser-Windows-${version}-${cpu}.zip`, 'python3 Windows/build.py --target ' + version);
}
for (let n = 17; n >= 7; --n) {
  add('Android', String(n), 'WebView · тестовая подпись', `Monkey-Browser-Android-${n}.apk`, 'node Android/build.cjs ' + n);
}
for (const n of [27,26,18,17,16,15,14,13,12,11,10,9,8,7]) {
  add('iOS', String(n), 'ARM64 · без подписи', `Monkey-Browser-iOS-${n}-arm64-experimental-unsigned.ipa`,
    'python3 iOS/build.py --clt-experimental ' + n);
}

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}
async function inspect(item) {
  const file = path.join(dir, item.file);
  item.bytes = fs.statSync(file).size;
  const hash = createHash('sha256');
  for await (const data of fs.createReadStream(file)) hash.update(data);
  item.sha256 = hash.digest('hex');
}
function row(item) {
  const mb = item.bytes / 1048576;
  const size = mb < 1 ? Math.ceil(item.bytes / 1024) + ' КБ' : Math.ceil(mb) + ' МБ';
  return `<li><div><strong>${item.platform} ${item.version}</strong><small>${item.detail}</small></div>
    <a class="file" href="${encodeURI(item.file)}" download>${item.file.split('.').pop().toUpperCase()} · ${size} ↓</a>
    <details><summary>Сборка и SHA-256</summary><code>${item.command}</code><code>${item.sha256}</code></details></li>`;
}
async function catalog() {
  const missing = packages.filter(item => !fs.existsSync(path.join(dir, item.file)));
  if (missing.length) throw Error('Сначала соберите пакеты:\n' + missing.map(item => item.command).join('\n'));
  const revision = git('rev-parse', 'HEAD');
  const source = { file: 'Monkey-Browser-Source.zip' };
  git('archive', '--format=zip', '--prefix=monkey-browser/', '-o', path.join(dir, source.file), revision);
  const all = [source, ...packages];
  for (const item of all) await inspect(item);
  if (new Set(all.map(p => p.sha256)).size !== all.length) throw Error('Обнаружены одинаковые пакеты');
  fs.writeFileSync(path.join(dir, 'SHA256SUMS'), all.map(p => p.sha256 + '  ' + p.file + '\n').join(''));
  fs.writeFileSync(path.join(dir, 'versions.json'), JSON.stringify({ revision, source, packages }, null, 2) + '\n');
  const platforms = Object.keys(notes);
  const sections = platforms.map(p => {
    const items = packages.filter(item => item.platform === p);
    return `<section id="${p}"><h2>${p} <span>${items.length}</span></h2><p>${notes[p]}</p><ul>${items.map(row).join('')}</ul></section>`;
  }).join('');
  const html = fs.readFileSync(path.join(__dirname, 'catalog.html'), 'utf8')
    .replace('{{count}}', packages.length).replace('{{hash}}', revision.slice(0, 7))
    .replace('{{nav}}', platforms.map(p => `<a href="#${p}">${p}</a>`).join('')).replace('{{sections}}', sections);
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log(`${packages.length} пакетов · ${revision} · ${dir}/index.html`);
}
catalog().catch(error => { console.error(error.message); process.exitCode = 1; });
