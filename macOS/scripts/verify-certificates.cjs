const { loadAuthorities } = require('../app/authorities.cjs');

const now = new Date();
const { records } = loadAuthorities();
for (const { certificate, file } of records) {
  if (now < certificate.validFromDate || now > certificate.validToDate) {
    throw new Error(`Сертификат ${file} вне срока действия`);
  }
  console.log(`${file}  ${certificate.fingerprint256}  до ${certificate.validToDate.toISOString()}`);
}
