// 自簽 HTTPS 憑證（零依賴，用 Node 內建 crypto 直接產生 X.509）
// 瀏覽器規定「分享螢幕」只能在 HTTPS 使用，區域網路的 IP 沒辦法申請正式憑證，所以自己簽一張
const crypto = require('crypto');

const len = (n) => (n < 128 ? Buffer.from([n]) : n < 256 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 255]));
const tlv = (tag, ...parts) => { const b = Buffer.concat(parts); return Buffer.concat([Buffer.from([tag]), len(b.length), b]); };
const seq = (...p) => tlv(0x30, ...p);
const hex = (s) => Buffer.from(s, 'hex');
const oid = (h) => tlv(0x06, hex(h));
const time = (d) => tlv(0x18, Buffer.from(d.toISOString().replace(/[-:T]|\.\d+/g, ''))); // GeneralizedTime
const ECDSA_SHA256 = seq(oid('2a8648ce3d040302'));
const ext = (id, critical, value) => seq(oid(id), ...(critical ? [tlv(0x01, hex('ff'))] : []), tlv(0x04, value));

// names：電腦名稱與 IP，都會寫進憑證的 subjectAltName
function selfSigned(names, days = 820) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const serial = crypto.randomBytes(16);
  serial[0] = (serial[0] & 0x7f) | 0x40; // 正整數、不以 0 開頭
  const cn = seq(tlv(0x31, seq(oid('550403'), tlv(0x0c, Buffer.from('NovaScreen')))));
  const san = seq(...names.map((n) => (/^\d+(\.\d+){3}$/.test(n) ? tlv(0x87, Buffer.from(n.split('.').map(Number))) : tlv(0x82, Buffer.from(n)))));
  const now = Date.now();
  const expires = now + days * 86400e3;
  const tbs = seq(
    tlv(0xa0, tlv(0x02, hex('02'))), tlv(0x02, serial), ECDSA_SHA256, cn,
    // 起始時間往前一天，避免大屏或主機時間稍微不準就被判定無效；ASN.1 時間到秒為止
    seq(time(new Date(now - 86400e3)), time(new Date(expires))), cn,
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, seq(
      ext('551d13', true, seq()),                       // basicConstraints：不是 CA
      ext('551d0f', true, hex('03020780')),             // keyUsage：digitalSignature
      ext('551d25', false, seq(oid('2b06010505070301'))), // extendedKeyUsage：serverAuth
      ext('551d11', false, san))));
  const sig = crypto.sign('sha256', tbs, privateKey);
  const der = seq(tbs, ECDSA_SHA256, tlv(0x03, hex('00'), sig));
  return {
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    cert: `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`,
    expires,
  };
}
module.exports = { selfSigned };
