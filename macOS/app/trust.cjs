const { execFile } = require('node:child_process');
const { X509Certificate } = require('node:crypto');
const { isIP } = require('node:net');
const path = require('node:path');
const { loadAuthorities } = require('./authorities.cjs');

const USE_CHROMIUM_RESULT = -3;
const CERT_AUTHORITY_INVALID = -202;
const MAX_CHAIN_SIZE = 15;
const MAX_RUNNING_CHECKS = 8;

function certificateChain(certificate) {
  const chain = new Map();
  for (let cursor = certificate; cursor && chain.size < MAX_CHAIN_SIZE; cursor = cursor.issuerCert) {
    const parsed = new X509Certificate(cursor.data);
    if (chain.has(parsed.fingerprint256)) break;
    chain.set(parsed.fingerprint256, parsed);
  }
  return chain;
}

function installNationalTrust(session, verifier = path.join(__dirname, '..', '..', 'build', 'verify-tls')) {
  const { root, intermediates } = loadAuthorities();
  const rootDer = root.raw.toString('base64');
  let runningChecks = 0;

  session.setCertificateVerifyProc((request, done) => {
    if (request.errorCode !== CERT_AUTHORITY_INVALID || runningChecks >= MAX_RUNNING_CHECKS) {
      done(USE_CHROMIUM_RESULT);
      return;
    }

    try {
      const hostname = request.hostname.replace(/^\[(.*)\]$/, '$1');
      const supplied = certificateChain(request.certificate);
      const leaf = supplied.values().next().value;
      const matches = isIP(hostname)
        ? leaf?.checkIP(hostname)
        : leaf?.checkHost(hostname, { subject: 'never', partialWildcards: false });
      const now = new Date();
      if (!matches || leaf.ca || now < root.validFromDate || now > root.validToDate) {
        done(USE_CHROMIUM_RESULT);
        return;
      }

      for (const entry of intermediates) supplied.set(entry.fingerprint256, entry);
      supplied.delete(root.fingerprint256);
      const chain = [rootDer, ...Array.from(supplied.values(), entry => entry.raw.toString('base64'))].join('\n');
      if (Buffer.byteLength(chain) > 384 * 1024) {
        done(USE_CHROMIUM_RESULT);
        return;
      }

      const verification = execFile(verifier, [hostname], { timeout: 8000 }, error => {
        runningChecks--;
        done(error ? USE_CHROMIUM_RESULT : 0);
      });
      runningChecks++;
      verification.stdin.on('error', () => {});
      verification.stdin.end(chain);
    } catch {
      done(USE_CHROMIUM_RESULT);
    }
  });
}

module.exports = { installNationalTrust };
