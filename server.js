// NovaScreen 星耀視界 伺服器（不需安裝任何套件，只要 Node.js 18+）
// 啟動：node server.js     （可用環境變數 PORT、HTTPS_PORT、ADMIN_PASSWORD、ADMIN_IPS、SYNC_FROM、DATA_DIR）
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { selfSigned } = require('./cert');
const { createAirplay } = require('./airplay');
const { createCasting } = require('./casting');

const PORT = Number(process.env.PORT) || 8080;
// HTTPS（自簽憑證）：只有分享電腦螢幕需要，0 = 不開
let httpsPort = process.env.HTTPS_PORT === undefined || process.env.HTTPS_PORT === '' ? 8443 : Number(process.env.HTTPS_PORT) || 0;
const PASSWORD = process.env.ADMIN_PASSWORD || '';
// 允許管理的電腦 IP，逗號分隔，例如 ADMIN_IPS=192.168.1.20,192.168.1.21
// 播放端模式：SYNC_FROM=http://辦公室主機IP:8080
// 大屏電腦自己跑一份，定時從主機抓「已發佈」的內容並把檔案下載到本機硬碟，斷網或重開機都照播
const SYNC_FROM = String(process.env.SYNC_FROM || '').replace(/\/+$/, '');
const ADMIN_IPS = String(process.env.ADMIN_IPS || '').split(',').map((s) => s.trim()).filter(Boolean);
const PUBLIC = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const DB = path.join(DATA, 'db.json');           // 已發佈（大屏讀這份）
const DRAFT = path.join(DATA, 'draft.json');     // 後台草稿

fs.mkdirSync(UPLOADS, { recursive: true });

const DEFAULT_STATE = {
  version: Date.now(),
  settings: {
    interval: 8,            // 每頁秒數
    transition: 0.8,        // 轉場秒數
    effect: 'fade',         // fade 淡入 / slide 滑動 / zoom 縮放 / none 直接切換
    shuffle: false,         // 隨機順序
    bootTest: 5,            // 開機彩條測試圖秒數（0 = 不顯示）
    screenName: '大屏 1',     // 測試圖上的名稱
    minSlides: 4,           // 張數不足時用純色補到這個數量
    fillerColors: ['#0b3d91', '#c8102e', '#1b7f3b'],
    fillerTitle: '歡迎光臨',
    fillerBody: '',
    fillerTextColor: '#ffffff',
    fillerFontSize: 16,
    aspect: '16/9',         // 後台預覽比例
    lang: 'zh-TW',          // 大屏顯示語言（zh-TW / zh-CN / en / ja / ko）
  },
  slides: [],
};

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJSON(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}
let state = readJSON(DB, structuredClone(DEFAULT_STATE));                 // 已發佈
let draft = readJSON(DRAFT, { ...structuredClone(state), savedAt: state.version }); // 草稿

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.apk': 'application/vnd.android.package-archive',
};
const MEDIA_EXT = {
  'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp',
  'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov',
};
const SLIDE_EXTS = ['.ppt', '.pptx', '.pps', '.ppsx', '.odp', '.key'];

const isColor = (c) => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c);
const isUpload = (u) => typeof u === 'string' && /^\/uploads\/[a-f0-9]{16,}\.(png|jpg|gif|webp|mp4|webm|mov)$/.test(u);
const str = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, d, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

function cleanSettings(s = {}) {
  const d = DEFAULT_STATE.settings;
  const colors = Array.isArray(s.fillerColors) ? s.fillerColors.filter(isColor).slice(0, 20) : d.fillerColors;
  return {
    interval: num(s.interval, d.interval, 1, 3600),
    transition: num(s.transition, d.transition, 0, 5),
    effect: ['fade', 'slide', 'zoom', 'wipe', 'blur', 'flip', 'rise', 'random', 'none'].includes(s.effect) ? s.effect : 'fade',
    kenburns: s.kenburns === true,
    shuffle: s.shuffle === true,
    bootTest: num(s.bootTest, 5, 0, 120),
    screenName: str(s.screenName, 60) || '大屏 1',
    minSlides: Math.round(num(s.minSlides, d.minSlides, 0, 50)),
    fillerColors: colors.length ? colors : ['#000000'],
    fillerTitle: str(s.fillerTitle, 500),
    fillerBody: str(s.fillerBody),
    fillerTextColor: isColor(s.fillerTextColor) ? s.fillerTextColor : d.fillerTextColor,
    fillerFontSize: num(s.fillerFontSize, d.fillerFontSize, 2, 60),
    aspect: /^\d{1,2}\/\d{1,2}$/.test(s.aspect) ? s.aspect : d.aspect,
    lang: ['zh-TW', 'zh-CN', 'en', 'ja', 'ko'].includes(s.lang) ? s.lang : d.lang,
    // 輪播大小：full = 填滿整個螢幕；custom = 指定像素大小與位置（LED 特殊解析度用）
    sizeMode: s.sizeMode === 'custom' ? 'custom' : 'full',
    outW: Math.round(num(s.outW, 1920, 16, 16384)),
    outH: Math.round(num(s.outH, 1080, 16, 16384)),
    outX: Math.round(num(s.outX, 0, 0, 16384)),
    outY: Math.round(num(s.outY, 0, 0, 16384)),
    // 畫面資訊（時鐘、日期、天氣、文字、跑馬燈）
    widgets: (Array.isArray(s.widgets) ? s.widgets : []).slice(0, 20).map((w) => ({
      id: str(w && w.id, 64) || crypto.randomBytes(6).toString('hex'),
      type: ['clock', 'date', 'weather', 'text', 'ticker'].includes(w && w.type) ? w.type : 'clock',
      enabled: !(w && w.enabled === false),
      pos: ['tl', 'tc', 'tr', 'bl', 'bc', 'br', 'lc', 'rc'].includes(w && w.pos) ? w.pos : 'tr',
      size: num(w && w.size, 4, 1, 20),
      color: isColor(w && w.color) ? w.color : '#ffffff',
      bg: isColor(w && w.bg) ? w.bg : '#000000',
      bgAlpha: num(w && w.bgAlpha, 0.45, 0, 1),
      seconds: !!(w && w.seconds),
      tz: /^[A-Za-z0-9_\/+-]{0,60}$/.test((w && w.tz) || '') ? (w && w.tz) || '' : '',
      fmt: /^[a-z0-9-]{0,20}$/.test((w && w.fmt) || '') ? (w && w.fmt) || '' : '',
      label: str(w && w.label, 40),
      text: str(w && w.text, 5000),
      logo: isUpload(w && w.logo) ? w.logo : '',
      speed: num(w && w.speed, 8, 1, 30),
      city: str(w && w.city, 80),
      lat: num(w && w.lat, 25.04, -90, 90),
      lon: num(w && w.lon, 121.56, -180, 180),
    })),
    // 使用者儲存的切割版型
    templates: (Array.isArray(s.templates) ? s.templates : []).slice(0, 50).map((x) => ({
      id: str(x && x.id, 64) || crypto.randomBytes(6).toString('hex'),
      name: str(x && x.name, 40) || '未命名版型',
      layout: ['auto-dir', 'row', 'col', 'grid', 'big'].includes(x && x.layout) ? x.layout : 'auto-dir',
      weights: Array.isArray(x && x.weights) ? x.weights.slice(0, 12).map((w) => num(w, 1, 0.1, 10)) : [],
      bigRatio: num(x && x.bigRatio, 60, 10, 90),
      gap: num(x && x.gap, 0.5, 0, 10),
    })),
  };
}

function cleanEl(e) {
  if (!e || !['text', 'image', 'icon', 'shape'].includes(e.kind)) return null;
  if (e.kind === 'image' && !isUpload(e.src)) return null;
  return {
    id: str(e.id, 64) || crypto.randomBytes(6).toString('hex'),
    kind: e.kind,
    x: num(e.x, 10, -200, 300), y: num(e.y, 10, -200, 300), w: num(e.w, 20, 0.5, 400), h: num(e.h, 20, 0.5, 400),
    rot: num(e.rot, 0, -360, 360),
    html: str(e.html, 30000),
    fs: num(e.fs, 8, 0.5, 100),
    color: isColor(e.color) ? e.color : '#ffffff',
    align: ['left', 'center', 'right'].includes(e.align) ? e.align : 'center',
    valign: ['top', 'middle', 'bottom'].includes(e.valign) ? e.valign : 'middle',
    src: e.kind === 'image' ? e.src : '',
    fit: e.fit === 'cover' ? 'cover' : 'contain',
    icon: /^[a-z0-9-]{1,40}$/.test(e.icon || '') ? e.icon : 'star',
    radius: num(e.radius, 0, 0, 50),
    opacity: num(e.opacity, 1, 0, 1),
  };
}

function cleanSlide(s) {
  if (!s || !['image', 'grid', 'text', 'web'].includes(s.type)) return null;
  return {
    id: str(s.id, 64) || crypto.randomBytes(6).toString('hex'),
    type: s.type,
    enabled: s.enabled !== false,
    noTicker: s.noTicker === true,
    duration: num(s.duration, 0, 0, 3600),
    images: Array.isArray(s.images) ? s.images.filter(isUpload).slice(0, 12) : [],
    fit: s.fit === 'contain' ? 'contain' : 'cover',
    layout: ['auto-dir', 'row', 'col', 'grid', 'big'].includes(s.layout) ? s.layout : (s.layout === 'auto' ? 'grid' : 'auto-dir'),
    weights: Array.isArray(s.weights) ? s.weights.slice(0, 12).map((w) => num(w, 1, 0.1, 10)) : [],
    bigRatio: num(s.bigRatio, 60, 10, 90),
    gap: num(s.gap, 0.5, 0, 10),
    bg: isColor(s.bg) ? s.bg : '#000000',
    color: isColor(s.color) ? s.color : '#ffffff',
    title: str(s.title, 500),
    html: str(s.html, 50000),
    // 自由排版元素（像簡報：文字方塊、圖片、圖示、形狀），位置大小用畫面的 %
    els: (Array.isArray(s.els) ? s.els : []).slice(0, 80).map(cleanEl).filter(Boolean),
    body: str(s.body),
    fontSize: num(s.fontSize, 14, 2, 60),
    align: ['left', 'center', 'right'].includes(s.align) ? s.align : 'center',
    valign: ['top', 'middle', 'bottom'].includes(s.valign) ? s.valign : 'middle',
    weight: s.weight === 'normal' ? 'normal' : 'bold',
    bodyScale: num(s.bodyScale, 0.5, 0.2, 1),
    url: /^https?:\/\//i.test(String(s.url || '')) ? str(s.url, 2000) : '',
    zoom: num(s.zoom, 100, 25, 300),
  };
}

const slideMedia = (s) => [...(s.images || []), ...htmlMedia(s.html), ...(s.els || []).flatMap((e) => [e.src, ...htmlMedia(e.html)]).filter(Boolean)];
const htmlMedia = (h) => [...String(h || '').matchAll(/\/uploads\/[a-f0-9]{16,}\.(?:png|jpg|gif|webp)/g)].map((m) => m[0]);

// 刪除超過 1 小時且沒被任何投影片使用的圖片
function cleanupUploads() {
  const used = new Set([...state.slides, ...draft.slides].flatMap(slideMedia)
    .concat([state, draft].flatMap((x) => (x.settings.widgets || []).map((w) => w.logo).filter(Boolean)))
    .concat([...casting.casts.values()].map((c) => c.url).filter(Boolean)) // 正在投影的檔案
    .map((u) => path.basename(u)));
  for (const f of fs.readdirSync(UPLOADS)) {
    if (used.has(f)) continue;
    const p = path.join(UPLOADS, f);
    try { if (Date.now() - fs.statSync(p).mtimeMs > 3600e3) fs.unlinkSync(p); } catch {}
  }
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('檔案太大'), { code: 413 })); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function clientIP(req) {
  return String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}
// 只允許本機與 ADMIN_IPS 內的電腦管理（沒設定 ADMIN_IPS 則不限制）
function ipAllowed(req) {
  if (!ADMIN_IPS.length) return true;
  const ip = clientIP(req);
  return ip === '127.0.0.1' || ip === '::1' || ADMIN_IPS.includes(ip);
}

// ---------- 後台密碼與登入 ----------
// 密碼以 scrypt 雜湊存在 data/auth.json（第一次開後台時設定），或用環境變數 ADMIN_PASSWORD 固定
const AUTH = path.join(DATA, 'auth.json');
// auth.json 格式：{ users: [{ username, salt, hash }] }
let auth = readJSON(AUTH, null);
if (auth && auth.hash && !auth.users) auth = { users: [{ username: 'admin', salt: auth.salt, hash: auth.hash }] }; // 舊版只有密碼 → 帳號 admin
if (!auth) auth = { users: [] };
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
// 預設密碼：新帳號（含第一次啟動自動建立的 admin）都用這組，第一次登入一定要改
const DEFAULT_PW = process.env.DEFAULT_PASSWORD || 'a12345678';
const sessions = new Map(); // token → { exp, user }
const SESSION_MS = 12 * 3600e3;
const safeEq = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const needSetup = () => !PASSWORD && !auth.users.length;
const validUser = (u) => typeof u === 'string' && /^[\w.@\-\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]{2,32}$/.test(u);
const findUser = (u) => auth.users.find((x) => x.username.toLowerCase() === String(u || '').toLowerCase());
function checkLogin(username, pw) {
  if (PASSWORD) return String(username || '').toLowerCase() === ADMIN_USER.toLowerCase() && safeEq(pw, PASSWORD) ? ADMIN_USER : null;
  const u = findUser(username);
  // 帳號不存在也算一次雜湊，避免用回應時間猜帳號
  const ok = u ? safeEq(hashPw(pw, u.salt), u.hash) : (hashPw(pw, 'x'.repeat(32)), false);
  return ok ? u.username : null;
}
function setUserPw(username, pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const u = findUser(username);
  if (u) { Object.assign(u, { salt, hash: hashPw(pw, salt) }); delete u.isDefault; }
  else auth.users.push({ username, salt, hash: hashPw(pw, salt) });
  writeJSON(AUTH, auth);
}
function newSession(user) {
  const t = crypto.randomBytes(24).toString('hex');
  sessions.set(t, { exp: Date.now() + SESSION_MS, user });
  return t;
}
function sessionOf(req) {
  if (!ipAllowed(req)) return null;
  const t = String(req.headers['x-admin-token'] || '');
  const s = sessions.get(t);
  if (!s || s.exp < Date.now()) { sessions.delete(t); return null; }
  s.exp = Date.now() + SESSION_MS; // 有操作就延長
  return s;
}
const authed = (req) => !!sessionOf(req);
// isDefault = 必須變更密碼（新帳號、被重設密碼的帳號）
function createWithDefault(username) {
  setUserPw(username, DEFAULT_PW);
  findUser(username).isDefault = true;
  writeJSON(AUTH, auth);
}
// 播放端（SYNC_FROM）不需要帳號密碼：不建立帳號，管理一律在主機
if (!PASSWORD && !SYNC_FROM && !auth.users.length) createWithDefault(ADMIN_USER);
const mustChange = (ss) => !!(ss && findUser(ss.user) && findUser(ss.user).isDefault);
const loginFails = new Map(); // ip → { n, until }
// 定時清掉過期的登入
setInterval(() => { for (const [t, x] of sessions) if (x.exp < Date.now()) sessions.delete(t); }, 3600e3).unref();

// ---------- 大屏鎖定（鎖定時關掉播放視窗會自動重開，需從後台解除）----------
const LOCK = path.join(DATA, 'lock.json');
let lock = readJSON(LOCK, { locked: true });

// 目前的區域網路位址（每次呼叫都即時讀取，換網路 / DHCP 換 IP 會自動跟著變）
function lanAddrs() {
  return Object.entries(os.networkInterfaces()).flatMap(([iface, list]) => (list || [])
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => ({ ip: i.address, iface, virtual: VIRTUAL_IF.test(iface) })))
    .sort((a, b) => a.virtual - b.virtual); // 實體網卡（Wi-Fi / 有線）排前面
}
// 虛擬網卡 / VPN（排在後面，標示出來）
const VIRTUAL_IF = /^(utun|tun|tap|feth|ppp|ipsec|gif|stf|awdl|llw|bridge|vmnet|vboxnet|veth|docker|br-|virbr|zt|tailscale|wg|vEthernet|VirtualBox|VMware|Hyper-V|Npcap|Loopback)/i;
const lanIPs = () => lanAddrs().map((a) => a.ip);
// 電腦名稱網址（name.local）：IP 變了也不用改大屏的設定
function hostName() {
  const n = os.hostname().replace(/\.local$/i, '').replace(/[^A-Za-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
  return n ? n + '.local' : '';
}

// 串流送檔，支援 Range（影片才能拖曳 / Safari 才能播放）
function serveFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    const headers = {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      // 上傳的素材一律 no-store：控制端瀏覽器不留副本（大屏自己會存到本機）
      'Cache-Control': cache === 'no-store' ? 'no-store' : 'no-cache',
      'Accept-Ranges': 'bytes',
    };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? +m[1] : st.size - +m[2];
      let end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    fs.createReadStream(file).pipe(res);
  });
}

// 把上傳內容直接寫入檔案（大影片不佔記憶體）
function saveStream(req, file, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const out = fs.createWriteStream(file);
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { req.destroy(); out.destroy(); fs.rm(file, () => {}); reject(Object.assign(new Error('檔案太大'), { code: 413 })); }
    });
    req.pipe(out);
    out.on('finish', resolve);
    out.on('error', reject);
    req.on('error', reject);
  });
}

// 找 LibreOffice（簡報轉 PDF 用）
function findSoffice() {
  const c = [process.env.SOFFICE,
    '/Applications/LibreOffice.app/Contents/MacOS/soffice',
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    '/usr/bin/soffice', '/usr/local/bin/soffice', '/opt/homebrew/bin/soffice', '/snap/bin/libreoffice'];
  return c.find((p) => p && fs.existsSync(p)) || null;
}

// ---------- 大屏配對 ----------
// 大屏第一次打開播放網址會顯示 6 碼配對碼，管理者在後台輸入後才能取得內容，
// 這樣就能確定「哪個名稱」對應「哪一台實體設備」（IP 會變、也看不出是哪一台）。
//   - 大屏拿到的是伺服器產生的長金鑰（存在大屏的瀏覽器），配對碼只用來讓管理者指認這台設備
//   - 主機本身（方式 B 的播放視窗）不用配對
const SCREENS = path.join(DATA, 'screens.json');
const PIN_MS = 5 * 60e3;        // 配對碼有效時間
const MAX_PENDING = 200, MAX_PENDING_PER_IP = 10;
let paired = readJSON(SCREENS, []); // [{ id, name, keyHash, ip, pairedAt, by }]
if (!Array.isArray(paired)) paired = [];
const pending = new Map();      // keyHash → { pin, exp, ip, at }，等待配對的大屏
const seen = new Map();         // 大屏 id → { at, version, ip }，最後一次來抓資料的時間與版本
const hashKey = (k) => crypto.createHash('sha256').update(String(k)).digest('hex');
const screenKey = (req) => String(req.headers['x-screen-key'] || '').slice(0, 128);
const pairedBy = (key) => (key ? paired.find((x) => x.keyHash === hashKey(key)) : undefined);
const cleanName = (v) => str(v, 40).replace(/\s+/g, ' ').trim();

// 主機本身：localhost，或用主機自己的 IP 連回來
function isHost(req) {
  const ip = clientIP(req);
  return ip === '::1' || ip.startsWith('127.') || lanIPs().includes(ip);
}
// 是否和主機在同一個網段（只用來提醒管理者，不擋跨 VLAN 的辦公室網路）
function sameSubnet(ip) {
  const n = (a) => a.split('.').reduce((v, x) => v * 256 + Number(x), 0) >>> 0;
  if (!/^\d+(\.\d+){3}$/.test(ip)) return false;
  return Object.values(os.networkInterfaces()).flat().some((i) => i && i.family === 'IPv4'
    && ((n(i.address) & n(i.netmask)) >>> 0) === ((n(ip) & n(i.netmask)) >>> 0));
}
// 後台登入者從自己的電腦預覽播放畫面；只檢查、不延長登入時間（否則開著預覽就永遠不會登出）
function isPreview(req) {
  if (!ipAllowed(req)) return false;
  const s = sessions.get(String(req.headers['x-admin-token'] || ''));
  return !!s && s.exp > Date.now() && !mustChange(s);
}
function newPin() {
  const used = new Set([...pending.values()].map((x) => x.pin));
  let pin;
  do pin = String(crypto.randomInt(1e6)).padStart(6, '0'); while (used.has(pin));
  return pin;
}
function prunePending() { for (const [k, x] of pending) if (x.exp < Date.now()) pending.delete(k); }
// 大屏要配對碼：帶著自己的金鑰來就給同一組，過期或沒有就發新的；名額滿了回傳 null
function requestPin(key, ip) {
  prunePending();
  const old = key && pending.get(hashKey(key));
  if (old) { old.at = Date.now(); old.ip = ip; return { key, pin: old.pin, expiresAt: old.exp }; }
  // 同一台一直要新的（例如瀏覽器不能存資料）：淘汰它最舊的那組，不佔滿名額
  const mine = [...pending].filter(([, x]) => x.ip === ip);
  if (mine.length >= MAX_PENDING_PER_IP) pending.delete(mine[0][0]);
  if (pending.size >= MAX_PENDING) return null;
  const nk = crypto.randomBytes(32).toString('hex');
  const x = { pin: newPin(), exp: Date.now() + PIN_MS, ip, at: Date.now() };
  pending.set(hashKey(nk), x);
  return { key: nk, pin: x.pin, expiresAt: x.exp };
}
// 播放端電腦回報的 AirPlay 狀態：狀態,名稱（一般大屏沒有）
function playerAir(req) {
  const [st, name] = String(req.headers['x-player'] || '').split(',');
  if (!['running', 'stopped', 'missing', 'mac'].includes(st)) return null;
  let n = '';
  try { n = decodeURIComponent(name || ''); } catch {}
  return { state: st, name: cleanName(n) };
}
function screenList() {
  prunePending();
  const row = (id, name, x) => {
    const s = seen.get(id);
    const ip = s ? s.ip : x.ip;
    return { id, name, ip, at: s ? s.at : 0, version: s ? s.version : 0, online: !!s && Date.now() - s.at < 20e3, cast: casting.brief(id), ...(s && s.air ? { air: s.air } : {}),
      pairedAt: x.pairedAt || 0, sameNet: sameSubnet(ip) };
  };
  return {
    screens: [...(seen.has('host') ? [{ ...row('host', '主機本身', {}), host: true, sameNet: true }] : []),
      ...paired.map((x) => row(x.id, x.name, x))],
    // 只告訴後台「有誰在等」，不給配對碼：一定要看到大屏畫面才能配對
    pending: [...pending.values()].filter((x) => Date.now() - x.at < 20e3).map((x) => ({ ip: x.ip, sameNet: sameSubnet(x.ip) })),
  };
}

const airplay = createAirplay(DATA);
const casting = createCasting({ hostIPs: () => (lanIPs().length ? lanIPs() : ['127.0.0.1']) });
// 這個請求是哪一台大屏（沒配對回傳 null）
function screenOf(req) {
  const dev = pairedBy(screenKey(req));
  return dev ? dev.id : isHost(req) ? 'host' : null;
}
// 播放端的畫面向本機要投影，轉給主機（主機才知道誰在投影）
async function relayCast(req, res, url) {
  const ctl = new AbortController();
  res.on('close', () => ctl.abort());
  const body = req.method === 'POST' ? await readBody(req, 1e5) : undefined;
  try {
    const r = await fetch(SYNC_FROM + url.pathname + url.search, { method: req.method, body, headers: { 'X-Screen-Key': syncPair.key }, signal: ctl.signal });
    send(res, r.status, Buffer.from(await r.arrayBuffer()));
  } catch { if (!res.destroyed) send(res, 502, { error: '連不到主機' }); }
}

const handler = async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname);

    if (p === '/' || p === '/display') return serveFile(req, res, path.join(PUBLIC, 'display.html'));
    if (p === '/admin' && SYNC_FROM) {
      return send(res, 200, `<meta charset="utf-8"><p style="font:18px sans-serif;padding:40px">這台是大屏播放端，內容會自動從主機同步。<br>請到主機後台管理：<a href="${SYNC_FROM}/admin">${SYNC_FROM}/admin</a></p>`, 'text/html; charset=utf-8');
    }
    if (p === '/admin') {
      if (!ipAllowed(req)) return send(res, 403, `這台電腦（${clientIP(req)}）沒有管理權限`, 'text/plain; charset=utf-8');
      return serveFile(req, res, path.join(PUBLIC, 'admin.html'));
    }

    // 必須先變更密碼的帳號：除了改密碼 / 登出，其他管理功能一律拒絕
    if (p.startsWith('/api/') && !['/api/auth', '/api/password', '/api/logout', '/api/login', '/api/setup', '/api/info'].includes(p)
        && !(p === '/api/state' && req.method === 'GET') && !(p === '/api/lock' && req.method === 'GET')) {
      const ss = sessionOf(req);
      if (ss && mustChange(ss)) return send(res, 403, { error: '請先變更密碼', mustChange: true });
    }

    if (p === '/api/state' && req.method === 'GET') {
      const host = isHost(req);
      if (SYNC_FROM) {
        // 播放端：只給這台電腦自己播放；還沒和主機配對時，畫面改顯示主機發的配對碼
        if (!host) return send(res, 403, { error: '這台是大屏播放端，請改用主機的播放網址', player: true });
        if (syncPair.pin) return send(res, 403, { error: '這台大屏尚未配對', unpaired: true, lang: state.settings.lang });
        return send(res, 200, { ...state, locked: lock.locked });
      }
      const dev = pairedBy(screenKey(req));
      if (!dev && !host) {
        if (isPreview(req)) return send(res, 200, { ...state, locked: lock.locked });
        return send(res, 403, { error: '這台大屏尚未配對', unpaired: true, lang: state.settings.lang });
      }
      seen.set(dev ? dev.id : 'host', { at: Date.now(), version: Number(url.searchParams.get('v')) || 0, ip: clientIP(req), air: playerAir(req) });
      // 播放端電腦跟著主機開關 AirPlay（一般大屏用不到，不給 PIN）
      return send(res, 200, { ...state, locked: lock.locked, ...(req.headers['x-player'] ? { airplay: airplay.conf } : {}) });
    }
    // 大屏索取配對碼（不需要登入）
    if (p === '/api/pair/request' && req.method === 'POST') {
      req.resume();
      if (SYNC_FROM) {
        if (!isHost(req)) return send(res, 403, { error: '這台是大屏播放端，請改用主機的播放網址', player: true });
        return send(res, 200, syncPair.pin ? { pin: syncPair.pin } : { paired: true });
      }
      const key = screenKey(req);
      if (pairedBy(key)) return send(res, 200, { paired: true });
      const r = requestPin(key, clientIP(req));
      return r ? send(res, 200, r) : send(res, 429, { error: '等待配對的大屏太多，請稍後再試' });
    }
    if (p === '/api/lock' && req.method === 'GET') return send(res, 200, { locked: lock.locked });
    if (p === '/api/lock' && req.method === 'POST') {
      if (!authed(req)) return send(res, 401, { error: '請先登入' });
      if (SYNC_FROM) return send(res, 400, { error: '播放端的鎖定由主機控制' });
      const body = JSON.parse((await readBody(req, 1e4)).toString('utf8'));
      lock = { locked: body.locked !== false, at: Date.now(), by: clientIP(req) };
      writeJSON(LOCK, lock);
      console.log(`[${new Date().toLocaleString()}] 大屏${lock.locked ? '已鎖定' : '已解除鎖定'}（來自 ${clientIP(req)}）`);
      return send(res, 200, lock);
    }

    // 登入 / 設定密碼
    if (p === '/api/auth' && req.method === 'GET') {
      if (!ipAllowed(req)) return send(res, 403, { error: '這台電腦沒有管理權限' });
      const ss = sessionOf(req);
      return send(res, 200, { needSetup: needSetup(), loggedIn: !!ss, user: ss ? ss.user : null, fixed: !!PASSWORD,
        mustChange: mustChange(ss) });
    }
    // 帳號管理
    if (p === '/api/users') {
      const ss = sessionOf(req);
      if (!ss) return send(res, 401, { error: '請先登入' });
      if (PASSWORD) return send(res, req.method === 'GET' ? 200 : 400, req.method === 'GET' ? { users: [ADMIN_USER], fixed: true } : { error: '使用 ADMIN_PASSWORD 時無法新增帳號' });
      const listUsers = () => auth.users.map((u) => ({ name: u.username, mustChange: !!u.isDefault }));
      if (req.method === 'GET') return send(res, 200, { users: listUsers(), me: ss.user });
      const body = req.method === 'POST' ? JSON.parse((await readBody(req, 1e4)).toString('utf8') || '{}') : {};
      if (req.method === 'POST') {
        if (!validUser(body.username)) return send(res, 400, { error: '帳號需 2–32 個字（英數字、中文、. _ - @）' });
        if (findUser(body.username)) return send(res, 400, { error: '這個帳號已經存在' });
        createWithDefault(body.username); // 新帳號一律用預設密碼，第一次登入要改
        return send(res, 200, { users: listUsers() });
      }
      if (req.method === 'PATCH') {
        // 重設為預設密碼（忘記密碼時）
        const u = findUser(url.searchParams.get('u'));
        if (!u) return send(res, 404, { error: '找不到這個帳號' });
        if (u.username === ss.user) return send(res, 400, { error: '要改自己的密碼，請用上方的「變更密碼」' });
        createWithDefault(u.username);
        for (const [t, x] of sessions) if (x.user === u.username) sessions.delete(t);
        return send(res, 200, { users: listUsers() });
      }
      if (req.method === 'DELETE') {
        const name = url.searchParams.get('u');
        if (!findUser(name)) return send(res, 404, { error: '找不到這個帳號' });
        if (findUser(name).username === ss.user) return send(res, 400, { error: '不能刪除自己目前登入的帳號' });
        if (auth.users.length <= 1) return send(res, 400, { error: '至少要保留一個帳號' });
        auth.users = auth.users.filter((u) => u.username.toLowerCase() !== name.toLowerCase());
        writeJSON(AUTH, auth);
        for (const [t, x] of sessions) if (x.user.toLowerCase() === name.toLowerCase()) sessions.delete(t);
        return send(res, 200, { users: listUsers() });
      }
    }
    if (SYNC_FROM && (p === '/api/login' || p === '/api/setup' || p === '/api/password' || p === '/api/users' || p === '/api/auth')) {
      return send(res, 404, { error: '這台是播放端，不需要登入；請到主機的後台管理' });
    }
    if ((p === '/api/login' || p === '/api/setup' || p === '/api/password' || p === '/api/logout') && req.method === 'POST') {
      if (!ipAllowed(req)) return send(res, 403, { error: '這台電腦沒有管理權限' });
      const body = JSON.parse((await readBody(req, 1e4)).toString('utf8') || '{}');
      const ip = clientIP(req);
      if (p === '/api/logout') { sessions.delete(String(req.headers['x-admin-token'] || '')); return send(res, 200, { ok: true }); }
      if (p === '/api/setup') {
        if (!needSetup()) return send(res, 400, { error: '已經設定過管理帳號了' });
        if (!validUser(body.username)) return send(res, 400, { error: '帳號需 2–32 個字（英數字、中文、. _ - @）' });
        if (String(body.password || '').length < 6) return send(res, 400, { error: '密碼至少 6 個字' });
        setUserPw(body.username, body.password);
        return send(res, 200, { token: newSession(body.username), user: body.username });
      }
      if (p === '/api/login') {
        const f = loginFails.get(ip);
        if (f && f.until > Date.now()) return send(res, 429, { error: `錯誤太多次，請 ${Math.ceil((f.until - Date.now()) / 1000)} 秒後再試` });
        const who = checkLogin(body.username, body.password);
        if (!who) {
          const n = (f ? f.n : 0) + 1;
          loginFails.set(ip, { n, until: n >= 5 ? Date.now() + 60e3 : 0 });
          await new Promise((r) => setTimeout(r, 600));
          return send(res, 401, { error: n >= 5 ? '錯誤太多次，請 60 秒後再試' : '帳號或密碼錯誤' });
        }
        loginFails.delete(ip);
        return send(res, 200, { token: newSession(who), user: who });
      }
      if (p === '/api/password') {
        const ss = sessionOf(req);
        if (!ss) return send(res, 401, { error: '請先登入' });
        if (PASSWORD) return send(res, 400, { error: '密碼由啟動設定 ADMIN_PASSWORD 固定，請改啟動檔' });
        const forced = mustChange(ss);
        if (!forced && !checkLogin(ss.user, body.old)) return send(res, 400, { error: '目前密碼不正確' });
        if (String(body.password || '').length < 6) return send(res, 400, { error: '新密碼至少 6 個字' });
        if (body.password === DEFAULT_PW) return send(res, 400, { error: '不能使用預設密碼，請換一組' });
        setUserPw(ss.user, body.password);
        for (const [t, x] of sessions) if (x.user === ss.user) sessions.delete(t); // 其他裝置需重新登入
        return send(res, 200, { token: newSession(ss.user) });
      }
    }
    // ---------- 投影：大屏端 ----------
    if (['/api/cast/poll', '/api/cast/answer', '/api/cast/end'].includes(p)) {
      if (SYNC_FROM) return isHost(req) ? relayCast(req, res, url) : send(res, 403, { error: '這台是大屏播放端，請改用主機的播放網址' });
      const sid = screenOf(req);
      if (!sid) { req.resume(); return send(res, 403, { error: '這台大屏尚未配對' }); }
      if (p === '/api/cast/poll' && req.method === 'GET') {
        return casting.poll(sid, str(url.searchParams.get('c'), 64), str(url.searchParams.get('have'), 64), req, res, (cast) => send(res, 200, { cast }));
      }
      if (req.method !== 'POST') return send(res, 405, { error: '不支援的操作' });
      const body = JSON.parse((await readBody(req, 1e5)).toString('utf8') || '{}');
      const c = casting.casts.get(sid);
      if (!c || c.id !== body.id) return send(res, 404, { error: '投影已結束' });
      if (p === '/api/cast/answer') c.answer = casting.fixSdp(str(body.answer, 1e5), clientIP(req));
      else casting.end(sid, body.reason === 'unsupported' ? 'unsupported' : 'failed');
      return send(res, 200, { ok: true });
    }
    // ---------- 投影：管理者端 ----------
    if (p === '/api/cast' || p === '/api/airplay') {
      const ss = sessionOf(req);
      if (!ss) { req.resume(); return send(res, 401, { error: '請先登入' }); }
      if (SYNC_FROM) { req.resume(); return send(res, 400, { error: '請到主機後台操作' }); }
      const body = req.method === 'POST' ? JSON.parse((await readBody(req, 1e5)).toString('utf8') || '{}') : {};
      if (p === '/api/airplay') {
        if (req.method === 'POST') airplay.set({ enabled: body.enabled === undefined ? airplay.conf.enabled : body.enabled === true, pin: body.newPin ? airplay.makePin() : airplay.conf.pin });
        return send(res, 200, airplay.status());
      }
      if (req.method === 'POST') {
        const sc = screenList().screens.find((x) => x.id === body.screen);
        if (!sc) return send(res, 404, { error: '找不到這台大屏' });
        if (!sc.online) return send(res, 409, { error: '這台大屏目前離線' });
        const info = { by: ss.user };
        if (body.kind === 'screen' && typeof body.offer === 'string') Object.assign(info, { kind: 'screen', offer: casting.fixSdp(body.offer.slice(0, 1e5), clientIP(req)) });
        else if (body.kind === 'media' && isUpload(body.url)) Object.assign(info, { kind: 'media', url: body.url });
        else return send(res, 400, { error: '投影內容不正確' });
        return send(res, 200, { id: casting.start(sc.id, info).id });
      }
      const id = str(url.searchParams.get('id'), 64);
      const hit = casting.byId(id);
      if (!hit) return send(res, 404, { error: '投影已結束', reason: casting.ended.get(id) || 'gone' });
      if (req.method === 'GET') { hit[1].at = Date.now(); return send(res, 200, { answer: hit[1].answer || null }); }
      if (req.method === 'DELETE') { casting.end(hit[0], 'stopped'); return send(res, 200, { ok: true }); }
      return send(res, 405, { error: '不支援的操作' });
    }
    // 大屏管理：清單 / 用配對碼配對 / 改名 / 解除配對
    if (p === '/api/screens') {
      const ss = sessionOf(req);
      if (!ss) return send(res, 401, { error: '請先登入' });
      if (req.method === 'GET') return send(res, 200, screenList());
      if (SYNC_FROM) return send(res, 400, { error: '請到主機後台配對大屏' });
      const body = req.method === 'DELETE' ? {} : JSON.parse((await readBody(req, 1e4)).toString('utf8') || '{}');
      if (req.method === 'POST') {
        const pin = String(body.pin || '').replace(/\s/g, '');
        if (!/^\d{6}$/.test(pin)) return send(res, 400, { error: '請輸入大屏上的 6 碼數字' });
        prunePending();
        const hit = [...pending].find(([, x]) => x.pin === pin);
        if (!hit) return send(res, 404, { error: '配對碼不正確或已過期，請看大屏上目前顯示的數字' });
        let n = paired.length + 1;
        while (paired.some((x) => x.name === `大屏 ${n}`)) n++;
        const dev = { id: crypto.randomBytes(8).toString('hex'), name: cleanName(body.name) || `大屏 ${n}`, keyHash: hit[0],
          ip: hit[1].ip, pairedAt: Date.now(), by: ss.user };
        paired.push(dev);
        pending.delete(hit[0]);
        seen.set(dev.id, { at: hit[1].at, version: 0, ip: dev.ip }); // 還沒來抓內容前顯示「更新中」而不是離線
        writeJSON(SCREENS, paired);
        console.log(`[${new Date().toLocaleString()}] 已配對大屏「${dev.name}」（${dev.ip}，由 ${ss.user} 操作）`);
        return send(res, 200, { ...screenList(), name: dev.name });
      }
      const dev = paired.find((x) => x.id === url.searchParams.get('id'));
      if (!dev) return send(res, 404, { error: '找不到這台大屏' });
      if (req.method === 'PATCH') {
        const name = cleanName(body.name);
        if (!name) return send(res, 400, { error: '請輸入大屏名稱' });
        dev.name = name;
        writeJSON(SCREENS, paired);
        return send(res, 200, screenList());
      }
      if (req.method === 'DELETE') {
        paired = paired.filter((x) => x !== dev);
        seen.delete(dev.id);
        casting.end(dev.id, 'unpaired');
        writeJSON(SCREENS, paired);
        console.log(`[${new Date().toLocaleString()}] 已解除配對「${dev.name}」（由 ${ss.user} 操作）`);
        return send(res, 200, screenList());
      }
      return send(res, 405, { error: '不支援的操作' });
    }
    if (p === '/api/info') return send(res, 200, { app: 'NovaScreen', ips: lanIPs(), addrs: lanAddrs(), hostname: hostName(), port: PORT, httpsPort, player: !!SYNC_FROM });

    if (p.startsWith('/api/draft') || p === '/api/publish' || (p === '/api/upload' && req.method === 'POST') || p === '/api/convert' || p === '/api/fetch') {
      if (!ipAllowed(req)) return send(res, 403, { error: '這台電腦沒有管理權限' });
    }

    // 後台草稿：編輯時自動存，不影響大屏
    if (p === '/api/draft' && req.method === 'GET') {
      if (!authed(req)) return send(res, 401, { error: '請先登入' });
      return send(res, 200, { draft, published: state });
    }
    if (p === '/api/draft' && req.method === 'PUT') {
      if (!authed(req)) return send(res, 401, { error: '請先登入' });
      const body = JSON.parse((await readBody(req, 2e6)).toString('utf8'));
      draft = {
        savedAt: Date.now(),
        settings: cleanSettings(body.settings),
        slides: (Array.isArray(body.slides) ? body.slides : []).map(cleanSlide).filter(Boolean).slice(0, 200),
      };
      writeJSON(DRAFT, draft);
      return send(res, 200, { savedAt: draft.savedAt });
    }
    // 發佈：草稿 → 大屏（大屏每 5 秒檢查一次版本，有新版就自動抓下來）
    if (p === '/api/publish' && req.method === 'POST') {
      if (!authed(req)) return send(res, 401, { error: '請先登入' });
      state = { version: Date.now(), publishedFrom: clientIP(req), settings: draft.settings, slides: draft.slides };
      writeJSON(DB, state);
      cleanupUploads();
      console.log(`[${new Date().toLocaleString()}] 已發佈新版本（來自 ${clientIP(req)}，${state.slides.length} 頁）`);
      return send(res, 200, { version: state.version });
    }

    if (p === '/api/upload' && req.method === 'POST') {
      if (!authed(req)) return send(res, 401, { error: '請先登入' });
      const ext = MEDIA_EXT[String(req.headers['content-type']).split(';')[0]];
      if (!ext) return send(res, 400, { error: '不支援的格式（圖片：PNG/JPG/GIF/WebP，影片：MP4/WebM/MOV）' });
      const name = crypto.randomBytes(12).toString('hex') + ext;
      await saveStream(req, path.join(UPLOADS, name), 2e9);
      return send(res, 200, { url: '/uploads/' + name });
    }

    // 從網址取得檔案（圖片 / 影片 / PDF / 簡報；一般網頁則抓它的封面圖 og:image）
    if (p === '/api/fetch' && req.method === 'POST') {
      if (!authed(req)) return send(res, 401, { error: '請先登入' });
      const body = JSON.parse((await readBody(req, 1e5)).toString('utf8'));
      let target;
      try { target = new URL(String(body.url || '').trim()); } catch { return send(res, 400, { error: '網址格式不正確' }); }
      if (!/^https?:$/.test(target.protocol)) return send(res, 400, { error: '只支援 http / https 網址' });
      const get = (u) => fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(60e3),
        headers: { 'User-Agent': 'Mozilla/5.0 (SignageFetcher)', Accept: '*/*' } });
      let r;
      try { r = await get(target); } catch (e) { return send(res, 502, { error: '連不到這個網址：' + (e.cause?.code || e.message) }); }
      if (!r.ok) return send(res, 502, { error: `對方網站回應 ${r.status}` });
      let ct = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (ct === 'text/html' || ct === 'application/xhtml+xml') {
        const html = (await r.text()).slice(0, 3e6);
        const tag = html.match(/<meta[^>]+(?:property|name)\s*=\s*["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]*>/i);
        const c = tag && tag[0].match(/content\s*=\s*["']([^"']+)["']/i);
        if (!c) return send(res, 422, { error: '這是一般網頁，但找不到可用的圖片。請改貼「圖片本身」的網址（在圖片上按右鍵 → 複製圖片網址）' });
        target = new URL(c[1].replace(/&amp;/g, '&'), r.url || target);
        try { r = await get(target); } catch (e) { return send(res, 502, { error: '連不到網頁上的圖片' }); }
        if (!r.ok) return send(res, 502, { error: `網頁圖片回應 ${r.status}` });
        ct = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      }
      const len = Number(r.headers.get('content-length') || 0);
      if (len > 500e6) return send(res, 413, { error: '檔案太大（超過 500MB）' });
      const buf = Buffer.from(await r.arrayBuffer());
      const name = path.basename(new URL(r.url || target).pathname) || 'download';
      res.writeHead(200, { 'Content-Type': ct || 'application/octet-stream', 'X-Filename': encodeURIComponent(name), 'Cache-Control': 'no-store' });
      return res.end(buf);
    }

    // 簡報（PPT/PPTX/Keynote/ODP）→ PDF，後台再把 PDF 每頁轉成圖片
    if (p === '/api/convert' && req.method === 'POST') {
      if (!authed(req)) return send(res, 401, { error: '請先登入' });
      const ext = path.extname(String(req.headers['x-filename'] || '')).toLowerCase();
      if (!SLIDE_EXTS.includes(ext)) return send(res, 400, { error: '不支援的簡報格式' });
      const soffice = findSoffice();
      if (!soffice) { req.resume(); return send(res, 501, { error: '主機沒有安裝 LibreOffice，請先把簡報「另存 / 匯出成 PDF」再上傳' }); }
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'signage-'));
      const src = path.join(dir, 'slides' + ext);
      try {
        await saveStream(req, src, 500e6);
        await new Promise((ok, fail) => execFile(soffice,
          ['--headless', '--norestore', `-env:UserInstallation=file://${dir.replace(/\\/g, '/')}/profile`, '--convert-to', 'pdf', '--outdir', dir, src],
          { timeout: 180e3 }, (e) => (e ? fail(new Error('簡報轉換失敗：' + e.message)) : ok())));
        const pdf = fs.readFileSync(path.join(dir, 'slides.pdf'));
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' });
        return res.end(pdf);
      } finally {
        fs.rm(dir, { recursive: true, force: true }, () => {});
      }
    }

    if (p.startsWith('/uploads/')) {
      const name = path.basename(p);
      // 投影的照片 / 影片只在主機上，播放端直接轉送
      if (SYNC_FROM && isUpload(p) && isHost(req) && !fs.existsSync(path.join(UPLOADS, name))) {
        const r = await fetch(SYNC_FROM + p, { headers: req.headers.range ? { Range: req.headers.range } : {} });
        const h = { 'Cache-Control': 'no-store' };
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges']) if (r.headers.get(k)) h[k] = r.headers.get(k);
        res.writeHead(r.status, h);
        return r.body ? pipeline(Readable.fromWeb(r.body), res).catch(() => {}) : res.end();
      }
      return serveFile(req, res, path.join(UPLOADS, name), 'no-store');
    }

    // 電視 App：遙控器打字不方便，給一個短網址
    if (p === '/tv') { res.writeHead(302, { Location: '/novascreen-tv.apk' }); return res.end(); }

    // LOGO：有 logo.png 就用，沒有就用向量版 logo.svg
    if (p === '/logo.png' && !fs.existsSync(path.join(PUBLIC, 'logo.png'))) return serveFile(req, res, path.join(PUBLIC, 'logo.svg'));

    // 其他靜態檔（render.js / render.css）
    const file = path.join(PUBLIC, path.normalize(p));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
    return serveFile(req, res, file);
  } catch (e) {
    send(res, e.code === 413 ? 413 : 400, { error: e.message });
  }
};
const server = http.createServer(handler);

// ---------- 播放端同步 ----------
// 播放端自己就是一台大屏：向主機要配對碼，顯示在本機的播放畫面上，配對後用金鑰抓內容
const SYNC_PAIR = path.join(DATA, 'pair.json');
const syncPair = { key: '', pin: '' };
if (SYNC_FROM) {
  const saved = readJSON(SYNC_PAIR, null);
  if (saved && saved.host === SYNC_FROM) syncPair.key = String(saved.key || ''); // 換主機要重新配對
}
async function requestHostPin() {
  const r = await fetch(`${SYNC_FROM}/api/pair/request`, { method: 'POST', headers: { 'X-Screen-Key': syncPair.key }, signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || '主機回應 ' + r.status);
  if (j.paired) return; // 剛好配對完成，下一輪就會抓到內容
  if (j.key !== syncPair.key) { syncPair.key = j.key; writeJSON(SYNC_PAIR, { host: SYNC_FROM, key: j.key }); }
  if (j.pin !== syncPair.pin) console.log(`[${new Date().toLocaleString()}] 尚未配對，請在主機後台「大屏配對」輸入配對碼：${j.pin}`);
  syncPair.pin = j.pin;
}
let syncing = false;
async function syncOnce() {
  if (syncing) return; syncing = true;
  try {
    const r = await fetch(`${SYNC_FROM}/api/state?v=${state.version}`, { headers: { 'X-Screen-Key': syncPair.key, 'X-Player': `${airplay.state()},${encodeURIComponent(airplay.name)}` }, signal: AbortSignal.timeout(8000) });
    if (r.status === 403 && (await r.clone().json().catch(() => ({}))).unpaired) { await requestHostPin(); syncOnce.offline = false; return; }
    if (!r.ok) throw new Error('主機回應 ' + r.status);
    const st = await r.json();
    if (syncPair.pin) { syncPair.pin = ''; console.log(`[${new Date().toLocaleString()}] 已和主機配對完成`); }
    if (typeof st.locked === 'boolean' && st.locked !== lock.locked) { lock = { locked: st.locked, at: Date.now(), by: 'host' }; writeJSON(LOCK, lock); }
    if (st.airplay) airplay.set({ enabled: st.airplay.enabled === true, pin: String(st.airplay.pin) });
    delete st.locked; delete st.airplay;
    if (st.version === state.version) return;
    const urls = [...new Set(st.slides.flatMap(slideMedia).concat((st.settings.widgets || []).map((w) => w.logo)))].filter(isUpload);
    let n = 0;
    for (const u of urls) {
      const f = path.join(UPLOADS, path.basename(u));
      if (fs.existsSync(f)) continue;
      const rr = await fetch(SYNC_FROM + u, { signal: AbortSignal.timeout(10 * 60e3) });
      if (!rr.ok) throw new Error('下載失敗 ' + u);
      await pipeline(Readable.fromWeb(rr.body), fs.createWriteStream(f + '.part'));
      fs.renameSync(f + '.part', f);
      n++;
    }
    // 檔案全部下載完才切換，避免播到一半缺圖
    state = st; draft = { ...st, savedAt: st.version };
    writeJSON(DB, state);
    cleanupUploads();
    console.log(`[${new Date().toLocaleString()}] 已同步新版本（下載 ${n} 個檔案，共 ${state.slides.length} 頁）`);
  } catch (e) {
    if (!syncOnce.offline) console.log(`[${new Date().toLocaleString()}] 連不到主機，繼續播放本機內容（${e.cause?.code || e.message}）`);
    syncOnce.offline = true; return;
  } finally { syncing = false; }
  syncOnce.offline = false;
}
if (SYNC_FROM) {
  // 等待配對時檢查得勤一點，輸入配對碼後馬上就有畫面
  const loop = async () => { await syncOnce(); setTimeout(loop, syncPair.pin ? 3e3 : 10e3); };
  loop();
}

// 網路變動時（換 Wi-Fi、DHCP 給了新 IP）在伺服器視窗印出新的網址
let lastIPs = lanIPs().join(',');
setInterval(() => {
  const now = lanIPs().join(',');
  if (now === lastIPs) return;
  lastIPs = now;
  console.log(`\n[${new Date().toLocaleString()}] 網路位址已變更：`);
  for (const ip of lanIPs()) console.log(`  大屏播放： http://${ip}:${PORT}/\n  後台管理： http://${ip}:${PORT}/admin`);
  if (!lanIPs().length) console.log('  目前沒有連上任何網路');
}, 10e3).unref();

// ---------- HTTPS（分享電腦螢幕用）----------
if (httpsPort && !SYNC_FROM) {
  const TLS = path.join(DATA, 'tls.json');
  let tls = readJSON(TLS, null);
  if (!tls || !(tls.expires > Date.now() + 30 * 86400e3)) {
    const short = hostName().replace(/\.local$/, '');
    tls = selfSigned([...new Set(['localhost', short, hostName(), '127.0.0.1', ...lanIPs()].filter(Boolean))]);
    writeJSON(TLS, tls);
    try { fs.chmodSync(TLS, 0o600); } catch {}
  }
  const secure = https.createServer({ key: tls.key, cert: tls.cert }, handler);
  secure.on('error', (e) => { console.log(`  HTTPS 無法啟動（${e.code || e.message}），不能分享電腦螢幕；可用 HTTPS_PORT 換一個連接埠`); httpsPort = 0; });
  secure.listen(httpsPort, '0.0.0.0', () => console.log(`  分享電腦螢幕用的後台： https://${lanIPs()[0] || 'localhost'}:${httpsPort}/admin`));
} else httpsPort = 0;
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0)); // 讓 AirPlay 接收程式一起關掉

server.listen(PORT, '0.0.0.0', () => {
  if (SYNC_FROM) {
    console.log(`\nNovaScreen 星耀視界（大屏播放端）已啟動\n\n  主機：${SYNC_FROM}\n  本機播放：http://localhost:${PORT}/\n  檔案存在：${UPLOADS}\n`);
    return;
  }
  console.log('\nNovaScreen 星耀視界 已啟動\n');
  const ips = lanIPs();
  for (const ip of ips) {
    console.log(`  大屏播放： http://${ip}:${PORT}/`);
    console.log(`  後台管理： http://${ip}:${PORT}/admin\n`);
  }
  console.log(`  已配對的大屏：${paired.length} 台（新的大屏會顯示 6 碼配對碼，請到後台「大屏配對」輸入）\n`);
  if (!ips.length) console.log(`  http://localhost:${PORT}/  （找不到區網 IP）`);
  if (hostName()) console.log(`  電腦名稱網址（IP 變了也能用，建議給大屏）： http://${hostName()}:${PORT}/\n`);
  console.log(PASSWORD ? '  後台密碼：使用 ADMIN_PASSWORD。' : (auth.users.length ? `  後台帳號：${auth.users.length} 個。${auth.users.some((u) => u.isDefault) ? `（${auth.users.filter((u) => u.isDefault).map((u) => u.username).join('、')} 尚未變更預設密碼）` : ''}` : '  第一次打開後台時會要求建立管理帳號。'));
  console.log(lock.locked ? '  大屏：已鎖定（關閉播放視窗會自動重開，需從後台解除）' : '  大屏：未鎖定');
  console.log(ADMIN_IPS.length ? `  只允許這些電腦管理：本機、${ADMIN_IPS.join('、')}` : '  提醒：未限制管理電腦，可用 ADMIN_IPS=192.168.x.x 設定。');
});
