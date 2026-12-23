// Each entry pins the CPU, upstream snapshot and deployment target together.
function snapshot(revision, version, sha256, arch = 'x86_64') {
  const folder = arch === 'arm64' ? 'Mac_Arm' : 'Mac';
  return {
    arch, version, sha256, directory: 'chrome-mac',
    archive: `chromium-${arch === 'arm64' ? 'arm' : 'mac'}-${revision}.zip`,
    url: `https://storage.googleapis.com/chromium-browser-snapshots/${folder}/${revision}/chrome-mac.zip`,
  };
}

const lion = {
  arch: 'x86_64',
  version: '124.0.6367.207.1',
  archive: 'chromium-legacy-124.0.6367.207.1.tar.xz',
  url: 'https://github.com/blueboxd/chromium-legacy/releases/download/stable/124.0.6367.207.1.tar.xz',
  directory: '124.0.6367.207.1',
  sha256: '376e4ba89deef2defecbeffb5a21072f11974b390daa4d3e87b6299bf19721af',
};
const catalina = snapshot(1331485, '128.0.6613.0', '0a3d18efd00b3406f66139a673616b4b2b4b00323776678cb82295996f5a6733');
const bigSur = snapshot(1465706, '138.0.7204.0', '10122bae271f1cefbc18cc36cf5ee59b8358bdd0eebf8d6b9dccc9e6a21cacbf');
const monterey = snapshot(1639788, '150.0.7871.0', '40efc346439dee872303b9fa033482328288dfe5921440512593d3024c2f3df2');
const intel = snapshot(1763781, '161.0.8204.0', 'f807459042e976f2ae79a62dbbcfe9c540f5591e93ffb62cd046379c6fed0eeb');
const arm = snapshot(1763781, '161.0.8204.0', '5483bfdbb2371817d72e5c6cce77cd70cdcfef25428bc570fae0513bab44849b', 'arm64');

const releases = new Map([
  ['10.12', lion], ['10.13', lion], ['10.14', lion],
  ['10.15', catalina], ['11', bigSur], ['12', monterey],
  // 14 is already packaged as the Preview DMG.
  ['13', intel], ['15', intel], ['26', arm], ['27', arm],
]);

module.exports = { lion, intel, releases };
