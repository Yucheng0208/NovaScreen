// 大屏端：接收投影（電腦螢幕 = WebRTC；照片 / 影片 = 播放主機上的檔案），蓋在輪播上方，結束後輪播繼續
(function () {
  'use strict';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const client = Math.random().toString(36).slice(2) + Date.now().toString(36);

  // 等位址蒐集完再一次交換，不用來回傳很多次；區網內很快，最多等 2 秒
  function gathered(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((ok) => {
      const t = setTimeout(ok, 2000);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
    });
  }

  function start(stage, headers) {
    let id = '', box = null, pc = null;
    const post = (path, body) => fetch(path, { method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});

    function clear() {
      id = '';
      if (pc) { pc.onconnectionstatechange = null; pc.close(); pc = null; }
      if (box) { box.remove(); box = null; }
    }
    // 有聲音的影片可能被瀏覽器擋下自動播放：先試有聲，不行就靜音
    function play(v) { v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }

    // 被迫靜音時，點一下大屏就恢復聲音
    document.addEventListener('click', () => { const v = box && box.querySelector('video'); if (v) v.muted = false; });

    async function show(cast) {
      clear();
      id = cast.id;
      const mine = () => id === cast.id;
      const el = document.createElement(cast.kind === 'media' && !/\.(mp4|webm|mov)$/.test(cast.url) ? 'img' : 'video');
      box = document.createElement('div');
      box.className = 'castbox';
      box.append(el);
      if (cast.kind === 'media') {
        el.src = cast.url;
        stage.append(box);
        if (el.tagName === 'VIDEO') { el.loop = true; el.playsInline = true; play(el); }
        return;
      }
      if (!window.RTCPeerConnection) return post('/api/cast/end', { id: cast.id, reason: 'unsupported' });
      el.playsInline = true;
      const p = pc = new RTCPeerConnection();
      const fail = () => { if (mine()) { post('/api/cast/end', { id: cast.id, reason: 'failed' }); clear(); } };
      let lost;
      p.ontrack = (e) => {
        if (el.srcObject === e.streams[0]) return;
        el.srcObject = e.streams[0];
        el.onloadeddata = () => { if (mine()) stage.append(box); }; // 有畫面才蓋上去，避免黑畫面
        play(el);
      };
      p.onconnectionstatechange = () => {
        clearTimeout(lost);
        if (p.connectionState === 'failed') fail();
        if (p.connectionState === 'disconnected') lost = setTimeout(fail, 10e3); // 短暫斷線會自己恢復
      };
      try {
        await p.setRemoteDescription({ type: 'offer', sdp: cast.offer });
        await p.setLocalDescription(await p.createAnswer());
        await gathered(p);
        if (mine()) await post('/api/cast/answer', { id: cast.id, answer: p.localDescription.sdp });
      } catch { fail(); }
    }

    // 大屏重新整理時先說一聲，投影端會馬上重新連線，不用等逾時
    addEventListener('pagehide', () => {
      if (pc) fetch('/api/cast/end', { method: 'POST', keepalive: true, headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify({ id, reason: 'failed' }) }).catch(() => {});
    });
    (async () => {
      for (;;) {
        let r = null;
        try { r = await fetch(`/api/cast/poll?c=${client}&have=${id}`, { cache: 'no-store', headers: headers() }); } catch {}
        // 主機暫時連不到：已經在投影的畫面是電腦直接傳過來的，不用中斷
        if (!r || r.status >= 500) { await sleep(3000); continue; }
        if (!r.ok) { clear(); await sleep(5000); continue; } // 尚未配對 / 管理者預覽
        const j = await r.json().catch(() => null);
        if (!j) { await sleep(3000); continue; }
        if (!j.cast) { if (id) clear(); else await sleep(200); } else if (j.cast.id !== id) show(j.cast);
      }
    })();
  }
  window.CastReceiver = { start, gathered };
})();
