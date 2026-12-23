const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createReadStream, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadAuthorities } = require('../app/authorities.cjs');

const macOS = path.join(__dirname, '..');
const root = path.join(macOS, '..');
const output = path.join(root, 'dist', 'macOS');
const build = path.join(root, 'build');
const previewVersion = '0.2.2';
const lion = process.argv.includes('--lion');
const targets = require('./targets.cjs');
const release = process.argv.find(arg => arg.startsWith('--target='))?.slice(9);
const chromium = release === undefined ? (lion ? targets.lion : targets.intel) : targets.releases.get(release);
if (!chromium || (release && lion)) throw new Error('Неизвестная или несовместимая цель сборки macOS');
const minimum = release ? (release.includes('.') ? release : release + '.0') : lion ? '10.7' : '14.0';
const legacyPrefs = parseInt(chromium.version) <= 128;

function run(program, args) {
  execFileSync(program, args, { stdio: 'inherit' });
}

async function verifyArchive(archive) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(archive)) hash.update(chunk);
  if (hash.digest('hex') !== chromium.sha256) throw new Error('Отпечаток архива Chromium не совпал');
}

function seedCertificates(database) {
  const { root: anchor, records } = loadAuthorities();
  const statements = records.map(({ certificate }) => {
    const trustType = certificate === anchor ? '03' : '01';
    return `INSERT INTO certificates VALUES ('${certificate.fingerprint256.replaceAll(':', '')}', X'${certificate.raw.toString('hex')}', X'0a0208${trustType}');`;
  });
  execFileSync('/usr/bin/sqlite3', ['-bail', database], { input: `
    BEGIN;
    CREATE TABLE meta(key LONGVARCHAR NOT NULL UNIQUE PRIMARY KEY, value LONGVARCHAR);
    INSERT INTO meta VALUES ('mmap_status', '-1'), ('version', '1'), ('last_compatible_version', '1');
    CREATE TABLE certificates(sha256hash_hex TEXT PRIMARY KEY, der_cert BLOB NOT NULL, trust_settings BLOB NOT NULL);
    ${statements.join('\n')}
    COMMIT;
  ` });
}

function seedLegacyPreferences(resources) {
  // Older Chromium builds read additional CAs from the profile.
  const { root, intermediates } = loadAuthorities();
  const preferences = {
    certificates: {
      ca_certificates: [root.raw.toString('base64')],
      ca_hint_certificates: intermediates.map(cert => cert.raw.toString('base64')),
    },
  };
  writeFileSync(path.join(resources, 'Preferences'), JSON.stringify(preferences));
}

function verifyLionBinaries(bundle) {
  // A newer linker can produce LC_MAIN even for a 10.7 deployment target.
  const files = execFileSync('/usr/bin/find', [bundle, '-type', 'f', '-perm', '+111',
    '!', '-name', '*.sh', '-print0'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const file of files) {
    const header = execFileSync('/usr/bin/otool', ['-mhlv', file], { encoding: 'utf8' });
    if (!/MH_MAGIC_64\s+X86_64/.test(header) ||
        !/LC_VERSION_MIN_MACOSX\s+cmdsize 16\s+version 10\.7\s/.test(header) ||
        (header.includes('EXECUTE') && !header.includes('LC_UNIXTHREAD'))) {
      throw new Error(`Несовместимый с OS X Lion бинарный файл: ${file}`);
    }
  }
  console.log(`OS X 10.7 x86_64: проверено файлов Mach-O: ${files.length}`);
}

async function packagePreview(embedResources) {
  const edition = release ? 'Mac' + release.replace('.', '') : embedResources ? 'Google' : lion ? 'Lion' : 'Preview';
  const product = release ? `Monkey Browser macOS ${release}` : lion ? 'Monkey Browser iOS 124 Legacy' : `Monkey Browser ${edition}`;
  const executable = `MonkeyBrowser${edition}`;
  const bundleName = `${product}.app`;
  if (process.platform !== 'darwin') {
    throw new Error('Для сборки нужен Mac');
  }
  mkdirSync(build, { recursive: true });
  mkdirSync(output, { recursive: true });
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'monkey-chromium-preview-'));
  try {
    const cache = path.join(build, chromium.archive);
    if (!existsSync(cache)) {
      const download = path.join(temporary, chromium.archive);
      run('/usr/bin/curl', ['--proto', '=https', '--location', '--fail', '--silent', '--show-error', '--retry', '2',
        chromium.url, '-o', download]);
      await verifyArchive(download);
      copyFileSync(download, cache);
    }
    await verifyArchive(cache);
    if (chromium === targets.lion) {
      run('/usr/bin/tar', ['-x', '--no-acls', '--no-xattrs', '-f', cache, '-C', temporary]);
    } else {
      run('/usr/bin/ditto', ['-x', '-k', cache, temporary]);
    }

    const bundle = path.join(temporary, bundleName);
    const resources = path.join(bundle, 'Contents', 'Resources');
    const executableDir = path.join(bundle, 'Contents', 'MacOS');
    mkdirSync(resources, { recursive: true });
    mkdirSync(executableDir, { recursive: true });
    const runtime = path.join(resources, 'Chromium.app');
    renameSync(path.join(temporary, chromium.directory, 'Chromium.app'), runtime);
    const runtimeInfo = path.join(runtime, 'Contents', 'Info.plist');
    const version = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', runtimeInfo], { encoding: 'utf8' }).trim();
    if (version !== chromium.version) throw new Error(`Неожиданная версия Chromium ${version}`);
    const engineMin = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :LSMinimumSystemVersion', runtimeInfo], { encoding: 'utf8' }).trim();
    if (engineMin.localeCompare(minimum, 'en', { numeric: true }) > 0) {
      throw new Error(`Chromium требует macOS ${engineMin}, цель ${minimum}`);
    }
    run('/usr/bin/lipo', [path.join(runtime, 'Contents', 'MacOS', 'Chromium'), '-verify_arch', chromium.arch]);

    const iconSet = path.join(temporary, 'monkey.iconset');
    const iconTool = path.join(temporary, 'make-icon');
    run('/usr/bin/xcrun', ['clang', '-fobjc-arc', '-framework', 'AppKit', path.join(__dirname, 'make-icon.m'), '-o', iconTool]);
    run(iconTool, [iconSet]);
    run('/usr/bin/iconutil', ['-c', 'icns', iconSet, '-o', path.join(resources, 'monkey.icns')]);
    copyFileSync(path.join(resources, 'monkey.icns'), path.join(runtime, 'Contents', 'Resources', 'app.icns'));
    run('/usr/bin/plutil', ['-replace', 'CFBundleName', '-string', product, runtimeInfo]);
    run('/usr/bin/plutil', ['-replace', 'CFBundleDisplayName', '-string', product, runtimeInfo]);

    const start = path.join(resources, 'Start');
    mkdirSync(start);
    const welcome = lion ? 'welcome-lion.html' : 'welcome.html';
    const html = readFileSync(path.join(macOS, 'app', 'native-ui', welcome), 'utf8');
    const details = release
      ? `<p>Chromium ${chromium.version} · ${chromium.arch === 'arm64' ? 'Apple Silicon' : 'Intel Mac'}</p>`
        + (parseInt(chromium.version) < 161 ? '<p class="notice">Устаревшая версия для тестов. Не вводите пароли и платёжные данные.</p>' : '')
      : '';
    writeFileSync(path.join(start, 'welcome.html'), html.replaceAll('Monkey Browser Preview', product)
      .replace('</h1>', '</h1>' + details));
    for (const file of ['manifest.json', 'welcome.css', 'shortcuts.html', 'shortcuts.css']) {
      copyFileSync(path.join(macOS, 'app', 'native-ui', file), path.join(start, file));
    }
    copyFileSync(path.join(__dirname, 'chromium-license.txt'), path.join(resources, 'LICENSE-Chromium.txt'));
    if (legacyPrefs) seedLegacyPreferences(resources);
    else seedCertificates(path.join(resources, 'ServerCertificate'));

    writeFileSync(path.join(bundle, 'Contents', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>io.github.lazar2038.monkeybrowser.${edition.toLowerCase()}</string>
<key>CFBundleExecutable</key><string>${executable}</string>
<key>CFBundleName</key><string>${product}</string>
<key>CFBundleDisplayName</key><string>${product}</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>monkey.icns</string>
<key>CFBundleVersion</key><string>${previewVersion}</string>
<key>CFBundleShortVersionString</key><string>${previewVersion}</string>
<key>LSMinimumSystemVersion</key><string>${minimum}</string>
<key>LSUIElement</key><true/>
</dict></plist>`);
    const flags = lion
      ? ['-DMONKEY_LION', '-Wl,-ld_classic', '-fno-objc-arc', '-Werror=unguarded-availability']
      : ['-fobjc-arc'];
    if (legacyPrefs && !lion) flags.push('-DMONKEY_LEGACY_PREFS');
    run('/usr/bin/xcrun', ['clang', '-arch', chromium.arch, `-mmacosx-version-min=${minimum}`, ...flags,
      '-Wall', '-Wextra', '-Werror', '-framework', 'AppKit', path.join(macOS, 'native', 'launch-chromium.m'),
      '-o', path.join(executableDir, executable)]);
    if (lion) verifyLionBinaries(bundle);
    const sign = ['--force', '--sign', '-'];
    if (lion) sign.push('--digest-algorithm=sha1,sha256');
    run('/usr/bin/codesign', [...sign, ...(lion ? [] : ['--deep']), runtime]);
    run('/usr/bin/codesign', [...sign, bundle]);
    run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);
    if (embedResources) {
      run('/usr/bin/ditto', [bundle, path.join(embedResources, bundleName)]);
      return;
    }
    if (release) {
      const binary = path.join(executableDir, executable);
      run('/usr/bin/lipo', [binary, '-verify_arch', chromium.arch]);
      const header = execFileSync('/usr/bin/xcrun', ['vtool', '-show-build', binary], { encoding: 'utf8' });
      if (/(?:minos|version)\s+([\d.]+)/.exec(header)?.[1] !== minimum) throw new Error('Неверная версия загрузчика');
      const name = `Monkey-Browser-${previewVersion}-macOS-${release}-${chromium.arch}.zip`;
      const zip = path.join(temporary, name);
      run('/usr/bin/ditto', ['-c', '-k', '--keepParent', '--zlibCompressionLevel', '1', bundle, zip]);
      run('/usr/bin/unzip', ['-tq', zip]);
      copyFileSync(zip, path.join(output, name));
      console.log(name);
      return;
    }
    const staging = path.join(temporary, 'dmg');
    mkdirSync(staging);
    run('/usr/bin/ditto', [bundle, path.join(staging, bundleName)]);
    symlinkSync('/Applications', path.join(staging, 'Applications'));
    const image = path.join(output, lion ? `${product}.dmg` : `Monkey-Browser-${previewVersion}-Preview-macOS-Intel.dmg`);
    run('/usr/bin/hdiutil', ['create', '-ov', '-format', 'UDZO', ...(lion ? ['-fs', 'HFS+'] : []),
      '-volname', product, '-srcfolder', staging, image]);
    run('/usr/bin/hdiutil', ['verify', image]);
    if (lion) {
      const checksum = execFileSync('/usr/bin/shasum', ['-a', '256', path.basename(image)], { cwd: output });
      writeFileSync(`${image}.sha256`, checksum);
    }
    run('/usr/bin/ditto', [bundle, path.join(output, bundleName)]);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

module.exports = { packagePreview };
if (require.main === module) {
  packagePreview().catch(error => { console.error(error); process.exitCode = 1; });
}
