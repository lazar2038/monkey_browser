const { X509Certificate } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, '..', '..', 'assets', 'certificates');
const manifest = require(path.join(directory, 'manifest.json'));

function loadAuthorities() {
  const records = manifest.certificates.map(entry => {
    const certificate = new X509Certificate(readFileSync(path.join(directory, entry.file)));
    if (!certificate.ca || certificate.fingerprint256.replaceAll(':', '') !== entry.sha256) {
      throw new Error(`Некорректный сертификат: ${entry.file}`);
    }
    return { ...entry, certificate };
  });
  const roots = records.filter(entry => entry.role === 'root');
  const intermediates = records.filter(entry => entry.role === 'intermediate');
  if (roots.length !== 1 || intermediates.length !== 2 || records.length !== 3) {
    throw new Error('Некорректный состав комплекта сертификатов НУЦ');
  }

  const root = roots[0].certificate;
  if (!root.checkIssued(root) || !root.verify(root.publicKey)) {
    throw new Error('Некорректная подпись корневого сертификата НУЦ');
  }
  for (const { certificate, file } of intermediates) {
    if (!certificate.checkIssued(root) || !certificate.verify(root.publicKey)) {
      throw new Error(`Некорректная подпись выпускающего сертификата: ${file}`);
    }
  }
  return { root, intermediates: intermediates.map(entry => entry.certificate), records };
}

module.exports = { loadAuthorities };
