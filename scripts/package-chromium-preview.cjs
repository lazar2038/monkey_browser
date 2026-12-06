const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createReadStream, copyFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadAuthorities } = require('../app/authorities.cjs');

const root = path.join(__dirname, '..');
const output = path.join(root, 'dist');
const build = path.join(root, 'build');
const previewVersion = '0.2.1';
const chromium = {
  revision: '1763781',
  version: '161.0.8204.0',
  sha256: 'f807459042e976f2ae79a62dbbcfe9c540f5591e93ffb62cd046379c6fed0eeb',
};
const product = 'Monkey Browser Preview';
const bundleName = `${product}.app`;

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

async function packagePreview() {
  if (process.platform !== 'darwin' || process.arch !== 'x64') {
    throw new Error('Эта сборка предназначена для Intel Mac с macOS 14 или новее');
  }
  mkdirSync(build, { recursive: true });
  mkdirSync(output, { recursive: true });
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'monkey-chromium-preview-'));
  try {
    const cache = path.join(build, `chromium-mac-${chromium.revision}.zip`);
    if (!existsSync(cache)) {
      const download = path.join(temporary, 'chromium.zip');
      const url = `https://storage.googleapis.com/chromium-browser-snapshots/Mac/${chromium.revision}/chrome-mac.zip`;
      run('/usr/bin/curl', ['--proto', '=https', '--fail', '--silent', '--show-error', '--retry', '2', url, '-o', download]);
      await verifyArchive(download);
      copyFileSync(download, cache);
    }
    await verifyArchive(cache);
    run('/usr/bin/ditto', ['-x', '-k', cache, temporary]);

    const bundle = path.join(temporary, bundleName);
    const resources = path.join(bundle, 'Contents', 'Resources');
    const executableDir = path.join(bundle, 'Contents', 'MacOS');
    mkdirSync(resources, { recursive: true });
    mkdirSync(executableDir, { recursive: true });
    const runtime = path.join(resources, 'Chromium.app');
    renameSync(path.join(temporary, 'chrome-mac', 'Chromium.app'), runtime);
    const runtimeInfo = path.join(runtime, 'Contents', 'Info.plist');
    const version = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', runtimeInfo], { encoding: 'utf8' }).trim();
    if (version !== chromium.version) throw new Error(`Неожиданная версия Chromium ${version}`);

    const iconSet = path.join(temporary, 'monkey.iconset');
    const iconTool = path.join(temporary, 'make-icon');
    run('/usr/bin/xcrun', ['clang', '-fobjc-arc', '-framework', 'AppKit', path.join(__dirname, 'make-icon.m'), '-o', iconTool]);
    run(iconTool, [iconSet]);
    run('/usr/bin/iconutil', ['-c', 'icns', iconSet, '-o', path.join(resources, 'monkey.icns')]);
    copyFileSync(path.join(resources, 'monkey.icns'), path.join(runtime, 'Contents', 'Resources', 'app.icns'));
    run('/usr/bin/plutil', ['-replace', 'CFBundleName', '-string', product, runtimeInfo]);
    run('/usr/bin/plutil', ['-replace', 'CFBundleDisplayName', '-string', product, runtimeInfo]);

    for (const file of ['welcome.html', 'welcome.css', 'shortcuts.html', 'shortcuts.css']) {
      copyFileSync(path.join(root, 'app', 'native-ui', file), path.join(resources, file));
    }
    copyFileSync(path.join(__dirname, 'chromium-license.txt'), path.join(resources, 'LICENSE-Chromium.txt'));
    seedCertificates(path.join(resources, 'ServerCertificate'));

    writeFileSync(path.join(bundle, 'Contents', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>io.github.lazar2038.monkeybrowser.preview</string>
<key>CFBundleExecutable</key><string>MonkeyBrowserPreview</string>
<key>CFBundleName</key><string>${product}</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>monkey.icns</string>
<key>CFBundleVersion</key><string>${previewVersion}</string>
<key>CFBundleShortVersionString</key><string>${previewVersion}</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>LSUIElement</key><true/>
</dict></plist>`);
    run('/usr/bin/xcrun', ['clang', '-arch', 'x86_64', '-mmacosx-version-min=14.0', '-fobjc-arc', '-Wall', '-Wextra', '-Werror',
      '-framework', 'AppKit', path.join(root, 'native', 'launch-chromium.m'), '-o', path.join(executableDir, 'MonkeyBrowserPreview')]);
    run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', runtime]);
    run('/usr/bin/codesign', ['--force', '--sign', '-', bundle]);
    run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);
    const staging = path.join(temporary, 'dmg');
    mkdirSync(staging);
    run('/usr/bin/ditto', [bundle, path.join(staging, bundleName)]);
    symlinkSync('/Applications', path.join(staging, 'Applications'));
    const image = path.join(output, `Monkey-Browser-${previewVersion}-Preview-macOS-Intel.dmg`);
    run('/usr/bin/hdiutil', ['create', '-ov', '-format', 'UDZO', '-volname', product, '-srcfolder', staging, image]);
    run('/usr/bin/hdiutil', ['verify', image]);
    run('/usr/bin/ditto', [bundle, path.join(output, bundleName)]);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

packagePreview().catch(error => { console.error(error); process.exitCode = 1; });
