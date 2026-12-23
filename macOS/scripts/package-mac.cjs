const { execFileSync } = require('node:child_process');
const { copyFileSync, mkdtempSync, rmSync, symlinkSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { packager } = require('@electron/packager');
const { FuseV1Options, FuseVersion, flipFuses } = require('@electron/fuses');
const pkg = require('../../package.json');
const { packagePreview } = require('./package-chromium-preview.cjs');

const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'dist', 'macOS');

function run(program, args) {
  execFileSync(program, args, { stdio: 'inherit' });
}

async function build() {
  if (process.platform !== 'darwin' || process.arch !== 'x64') {
    throw new Error('Для этой сборки требуется Intel Mac с macOS 14 или новее');
  }
  const iconSet = path.join(root, 'build', 'monkey.iconset');
  const icon = path.join(root, 'build', 'monkey.icns');
  const iconTool = path.join(root, 'build', 'make-icon');
  run('/usr/bin/xcrun', ['clang', '-fobjc-arc', '-framework', 'AppKit',
    path.join(__dirname, 'make-icon.m'), '-o', iconTool]);
  run(iconTool, [iconSet]);
  run('/usr/bin/iconutil', ['-c', 'icns', iconSet, '-o', icon]);
  const [directory] = await packager({
    dir: root,
    out: output,
    name: pkg.productName,
    appBundleId: 'io.github.lazar2038.monkeybrowser',
    appVersion: pkg.version,
    electronVersion: pkg.devDependencies.electron,
    platform: 'darwin',
    arch: 'x64',
    darwinDarkModeSupport: true,
    extendInfo: { LSMinimumSystemVersion: '14.0' },
    icon,
    overwrite: true,
    asar: true,
    ignore: [
      /^\/(?:node_modules|build|dist|scripts|Android|Windows|iOS)(?:\/|$)/,
      /^\/macOS\/(?:native|scripts)(?:\/|$)/,
      /^\/(?:macOS\/)?README\.md$/, /^\/package-lock\.json$/,
    ],
    extraResource: path.join(root, 'build', 'verify-tls'),
  });
  const bundle = path.join(directory, `${pkg.productName}.app`);
  const resources = path.join(bundle, 'Contents', 'Resources');
  await packagePreview(resources);
  for (const notice of ['LICENSE', 'LICENSES.chromium.html']) {
    copyFileSync(path.join(directory, notice), path.join(resources, notice));
  }
  await flipFuses(bundle, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
    [FuseV1Options.EnableCookieEncryption]: true,
  });
  run('/usr/bin/codesign', ['--force', '--sign', '-', path.join(resources, 'verify-tls')]);
  run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-',
    '--preserve-metadata=entitlements,requirements,flags,runtime', bundle]);
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);

  const staging = mkdtempSync(path.join(os.tmpdir(), 'monkey-browser-dmg-'));
  try {
    run('/usr/bin/ditto', [bundle, path.join(staging, path.basename(bundle))]);
    symlinkSync('/Applications', path.join(staging, 'Applications'));
    run('/usr/bin/hdiutil', ['create', '-ov', '-format', 'UDZO', '-volname', pkg.productName,
      '-srcfolder', staging, path.join(output, `Monkey-Browser-${pkg.version}-macOS-Intel.dmg`)]);
  } finally {
    rmSync(staging, { recursive: true });
  }
}

build().catch(error => { console.error(error); process.exitCode = 1; });
