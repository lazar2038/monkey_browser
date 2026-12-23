// Standalone Android build using the SDK command-line tools. Run from the repository root.
const { execFileSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { join } = path;

const versions = new Map([[7,24], [8,26], [9,28], [10,29], [11,30], [12,31], [13,33], [14,34],
  [15,35], [16,36], [17,37]]);
const selection = process.argv.slice(2);
if (selection.length > 1 || (selection.length && !versions.has(Number(selection[0])))) {
  throw Error('Используйте node Android/build.cjs [7…17]');
}

const repo = join(__dirname, '..');
const build = join(repo, 'build', 'android');
const dist = join(repo, 'dist', 'Android');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(build, 'sdk');
const tools = join(sdk, 'build-tools', '37.0.0');
const android = ['android-37.0', 'android-37'].map(name => join(sdk, 'platforms', name, 'android.jar'))
  .find(file => fs.existsSync(file));
if (!android) throw Error('Требуется Android SDK Platform 37.0 и ANDROID_HOME');
const javaHome = process.env.JAVA_HOME || join(build, 'jdk', 'Contents', 'Home');
const java = name => join(javaHome, 'bin', name);
const env = { ...process.env, JAVA_HOME: javaHome, LC_ALL: 'C', PATH: join(javaHome, 'bin') + path.delimiter + process.env.PATH };
const run = (file, args, opts = {}) => execFileSync(file, args, { env, stdio: 'inherit', ...opts });
const fqcn = 'io.github.lazar2038.monkeybrowser';
const pkg = fqcn.replaceAll('.', '/');
const sources = join(__dirname, 'src', pkg);
const source = file => join(sources, file + '.java');
const signing = join(build, 'local-signing');
const store = join(signing, 'test.p12');
const pass = join(signing, 'password');
const output = n => join(dist, `Monkey-Browser-Android-${n}.apk`);

function setupKey() {
  fs.mkdirSync(signing, { recursive: true, mode: 0o700 });
  if (fs.existsSync(store)) {
    if (!fs.existsSync(pass)) throw Error('Нет файла пароля локального ключа');
    return;
  }
  if (!fs.existsSync(pass)) fs.writeFileSync(pass, randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
  run(java('keytool'), ['-genkeypair', '-alias', 'test', '-keyalg', 'RSA', '-keysize', '3072',
    '-validity', '10000', '-dname', 'CN=Monkey Browser Local Test', '-keystore', store,
    '-storetype', 'PKCS12', '-storepass:file', pass, '-noprompt']);
  fs.chmodSync(store, 0o600);
}

function checkUrls(temp) {
  run(java('javac'), ['--release', '8', '-Xlint:-options', '-encoding', 'UTF-8', '-d', temp,
    source('Navigation'), join(__dirname, 'tests', 'NavigationTest.java')]);
  run(java('java'), ['-cp', temp, fqcn + '.NavigationTest']);
}

function buildDex(stage, min, args) {
  // Build-Tools 37.0.0 ships D8 9.2.4-dev with a maximum known min API of 36.
  if (min <= 36) return run(join(tools, 'd8'), args);
  const jar = 'r8-9.6.3.jar';
  const cached = join(build, jar);
  const source = fs.existsSync(cached) ? cached : join(stage, jar);
  if (source !== cached) {
    run('curl', ['--proto', '=https', '--fail', '--location', '--silent', '--show-error', '--retry', '2',
      'https://dl.google.com/dl/android/maven2/com/android/tools/r8/9.6.3/' + jar, '-o', source]);
  }
  const digest = createHash('sha256').update(fs.readFileSync(source)).digest('hex');
  if (digest !== '1b6a1ae2e088c7821256c71e1e5df7b0d0b1e4ed397bede779bfe116754895ac') {
    throw Error('Не совпала контрольная сумма D8');
  }
  if (source !== cached) fs.renameSync(source, cached);
  run(java('java'), ['-cp', cached, 'com.android.tools.r8.D8', ...args]);
}

function compile(temp, version, min) {
  const stage = join(temp, String(version));
  const classes = join(stage, 'classes');
  const dex = join(stage, 'dex');
  const resources = join(stage, 'app.apk');
  const aligned = join(stage, 'aligned.apk');
  const signed = join(stage, 'signed.apk');
  for (const dir of [classes, dex]) fs.mkdirSync(dir, { recursive: true });
  console.log(`Android ${version}, minSdk ${min}, targetSdk 37`);
  run(join(tools, 'aapt2'), ['link', '-I', android, '-o', resources,
    '--manifest', join(__dirname, 'AndroidManifest.xml'), '--java', stage,
    '--min-sdk-version', String(min), '--target-sdk-version', '37',
    '--version-code', String(10000 + min), '--version-name', '0.1.0-android' + version,
    join(temp, 'res.zip')]);
  run(java('javac'), ['-source', '8', '-target', '8', '-Xlint:-options', '-encoding', 'UTF-8',
    '-bootclasspath', android + path.delimiter + join(tools, 'core-lambda-stubs.jar'), '-d', classes,
    join(stage, pkg, 'R.java'), source('BrowserActivity'), source('BrowserSession'), source('Navigation')]);
  const compiled = fs.readdirSync(join(classes, pkg)).map(name => join(classes, pkg, name));
  buildDex(stage, min, ['--release', '--lib', android, '--min-api', String(min), '--output', dex, ...compiled]);
  run('zip', ['-q', '-X', resources, 'classes.dex'], { cwd: dex });
  run(join(tools, 'zipalign'), ['4', resources, aligned]);
  run(join(tools, 'apksigner'), ['sign', '--ks', store, '--ks-key-alias', 'test', '--ks-pass', 'file:' + pass,
    '--v4-signing-enabled', 'false', '--out', signed, aligned]);
  run(join(tools, 'apksigner'), ['verify', '--min-sdk-version', String(min), signed]);
  run(join(tools, 'zipalign'), ['-c', '4', signed]);
  const metadata = run(join(tools, 'aapt2'), ['dump', 'badging', signed], { stdio: 'pipe', encoding: 'utf8' });
  for (const expected of [`package: name='${fqcn}'`, `minSdkVersion:'${min}'`, "targetSdkVersion:'37'",
      `launchable-activity: name='${fqcn}.BrowserActivity'`]) {
    if (!metadata.includes(expected)) throw Error('Неверная сборка APK, отсутствует ' + expected + '\n' + metadata);
  }
  fs.renameSync(signed, output(version));
}

function checksums() {
  const lines = [];
  for (const version of versions.keys()) {
    const file = output(version);
    if (fs.existsSync(file)) lines.push(createHash('sha256').update(fs.readFileSync(file)).digest('hex')
      + '  ' + path.basename(file) + '\n');
  }
  fs.writeFileSync(join(dist, 'SHA256SUMS'), lines.join(''));
}

fs.mkdirSync(build, { recursive: true });
fs.mkdirSync(dist, { recursive: true });
const temp = fs.mkdtempSync(join(build, 'apk-'));
try {
  checkUrls(temp);
  setupKey();
  run(join(tools, 'aapt2'), ['compile', '--dir', join(__dirname, 'res'), '-o', join(temp, 'res.zip')]);
  for (const [version, min] of versions) {
    if (!selection.length || Number(selection[0]) === version) compile(temp, version, min);
  }
  checksums();
  console.log('APK и SHA256SUMS готовы в dist/Android/');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
