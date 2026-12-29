// 投影：電腦螢幕（WebRTC，畫面在區域網路內直接傳到大屏，不經過主機）或照片 / 影片檔
// 每台大屏同時只有一個投影；主機只負責交換連線資訊
const crypto = require('crypto');

const SENDER_TIMEOUT = 75e3; // 投影端太久沒消息（電腦睡眠、分頁當掉）就結束；背景分頁的計時器最慢 1 分鐘一次

function createCasting({ hostIPs }) {
  const casts = new Map();   // 大屏 id → { id, kind, by, offer, answer, url, at, senderIP, claimed }
  const ended = new Map();   // 已結束的投影 id → 原因（讓投影端知道為什麼停了）
  const waiters = new Map(); // 大屏 id → Set(通知函式)
  const wake = (sid) => { for (const f of [...(waiters.get(sid) || [])]) f(); };

  function end(sid, reason) {
    const c = casts.get(sid);
    if (!c) return;
    casts.delete(sid);
    ended.set(c.id, reason);
    if (ended.size > 200) ended.delete(ended.keys().next().value);
    wake(sid);
  }
  function start(sid, info) {
    end(sid, 'replaced');
    const c = { id: crypto.randomBytes(8).toString('hex'), at: Date.now(), ...info };
    casts.set(sid, c);
    wake(sid);
    return c;
  }
  const byId = (id) => [...casts].find(([, c]) => c.id === id);

  // 瀏覽器會把區網 IP 藏成 xxxx.local，很多路由器 / 電視盒解析不了而連不上；
  // 主機本來就看得到對方的 IP，直接補上一份真正的位址
  function fixSdp(sdp, ip) {
    const ips = ip === '::1' || ip.startsWith('127.') ? hostIPs() : [ip];
    return String(sdp).split(/\r?\n/).flatMap((l) => {
      const m = /^(a=candidate:(?:\S+ ){4})\S+\.local( .*)$/.exec(l);
      return m ? [l, ...ips.map((x) => m[1] + x + m[2])] : [l];
    }).join('\r\n');
  }

  // 大屏等待投影指令（long polling）；have = 大屏目前正在顯示的投影 id
  function view(sid, client) {
    const c = casts.get(sid);
    if (!c) return null;
    if (c.kind === 'screen') {
      // 一個連線只能由一個分頁接，第一個來拿的負責顯示
      c.claimed ||= client;
      if (c.claimed !== client) return null;
      return { id: c.id, kind: c.kind, offer: c.offer };
    }
    return { id: c.id, kind: c.kind, url: c.url };
  }
  function poll(sid, client, have, req, res, reply) {
    const now = view(sid, client);
    if ((now ? now.id : '') !== have) return reply(now);
    const set = waiters.get(sid) || waiters.set(sid, new Set()).get(sid);
    const finish = () => {
      clearTimeout(t); set.delete(finish); res.off('close', finish);
      if (!set.size && waiters.get(sid) === set) waiters.delete(sid);
      if (!res.destroyed) reply(view(sid, client));
    };
    const t = setTimeout(finish, 25e3);
    set.add(finish);
    res.on('close', finish);
  }

  setInterval(() => {
    for (const [sid, c] of casts) if (c.kind === 'screen' && Date.now() - c.at > SENDER_TIMEOUT) end(sid, 'timeout');
  }, 10e3).unref();

  return { casts, ended, start, end, byId, poll, fixSdp, brief: (sid) => { const c = casts.get(sid); return c ? { id: c.id, kind: c.kind, by: c.by } : null; } };
}
module.exports = { createCasting };
