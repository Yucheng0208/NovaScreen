// 後台「投影」分頁：分享電腦螢幕、投影照片 / 影片、AirPlay 開關
// 使用 admin.html 裡的 h / $ / api / busy / typeOf / token
(function () {
  const pane = $('#castPane');
  const JSON_POST = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const ENDED = { replaced: '這台大屏改由其他投影使用，你的投影已停止', stopped: '投影已停止', timeout: '投影已中斷', unpaired: '這台大屏已解除配對，投影已停止',
    unsupported: '這台大屏的瀏覽器不支援螢幕投影，請改用照片 / 影片投影', gone: '投影已停止' };
  const canShare = !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  let screens = [], target = '', live = null, info = {};

  const msg = h('p', { class: 'fmsg', role: 'status' });
  const say = (t, ok) => {
    msg.className = 'fmsg ' + (ok ? 'ok' : 'err');
    msg.replaceChildren(h('i', { class: ok ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-exclamation' }), ' ', h('span', {}, t));
  };

  // ---------- 分享電腦螢幕 ----------
  async function connect(s) {
    const pc = s.pc = new RTCPeerConnection();
    for (const t of s.stream.getTracks()) {
      const sender = pc.addTrack(t, s.stream);
      if (t.kind === 'video') {
        const p = sender.getParameters();
        if (p.encodings && p.encodings.length) { p.encodings[0].maxBitrate = 10e6; sender.setParameters(p).catch(() => {}); }
      }
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') { s.tries = 0; say('正在投影螢幕，關閉或重新整理這個分頁就會停止', true); }
      if (pc.connectionState === 'failed') retry(s);
    };
    await pc.setLocalDescription(await pc.createOffer());
    await CastReceiver.gathered(pc);
    if (live !== s) return;
    s.id = (await api('/api/cast', JSON_POST({ screen: s.screen, kind: 'screen', offer: pc.localDescription.sdp }))).id;
    if (live !== s) { drop(s.id); return; }
    s.answered = false; s.since = Date.now();
    clearTimeout(s.timer); watch(s);
  }
  // 查大屏的回覆，也讓主機知道投影端還在
  async function watch(s) {
    if (live !== s) return;
    const id = s.id;
    try {
      const r = await fetch('/api/cast?id=' + id, { cache: 'no-store', headers: { 'X-Admin-Token': token } });
      const j = await r.json();
      if (live !== s || s.id !== id) return;
      if (r.status === 404) return j.reason === 'failed' ? retry(s) : finish(s, ENDED[j.reason] || ENDED.gone);
      if (r.status === 401) return finish(s, '請重新登入');
      if (j.answer && !s.answered) { s.answered = true; await s.pc.setRemoteDescription({ type: 'answer', sdp: j.answer }); }
      if (!s.answered && Date.now() - s.since > 15e3) return finish(s, '大屏沒有回應，請確認大屏的播放網頁是最新版本（重新整理一次）');
    } catch {}
    if (live === s && s.id === id) s.timer = setTimeout(() => watch(s), s.answered ? 3000 : 500);
  }
  // 大屏重新整理、WiFi 斷線：用同一個畫面重新連線，不用再選一次
  async function retry(s) {
    if (live !== s || s.retrying) return;
    if (++s.tries > 5) return finish(s, '連不到大屏，請確認電腦和大屏在同一個網路');
    s.retrying = true;
    clearTimeout(s.timer); s.pc.close();
    say('連線中斷，正在重新連線…');
    await new Promise((r) => setTimeout(r, 2000));
    s.retrying = false;
    if (live === s) connect(s).catch((e) => (live === s && s.tries < 5 ? retry(s) : finish(s, e.message)));
  }
  const drop = (id) => id && fetch('/api/cast?id=' + id, { method: 'DELETE', keepalive: true, headers: { 'X-Admin-Token': token } }).catch(() => {});
  function finish(s, text, ok) {
    if (live !== s) return;
    live = null;
    clearTimeout(s.timer);
    if (s.pc) { s.pc.onconnectionstatechange = null; s.pc.close(); }
    s.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    drop(s.id);
    say(text, ok); draw(); refreshScreens();
  }
  async function share() {
    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: { max: 3840 }, height: { max: 2160 }, frameRate: { ideal: 30 } }, audio: true });
    } catch (e) { return e.name === 'NotAllowedError' ? null : say('無法分享螢幕：' + e.message); }
    if (live) finish(live, ENDED.stopped, true);
    const s = live = { stream, screen: target, tries: 0 };
    stream.getVideoTracks()[0].onended = () => finish(s, ENDED.stopped, true); // 按了瀏覽器的「停止共用」
    say('連線中…', true); draw();
    try { await connect(s); refreshScreens(); } catch (e) { finish(s, e.message); }
  }
  addEventListener('pagehide', () => live && drop(live.id));

  // ---------- 照片 / 影片 ----------
  const file = h('input', { type: 'file', class: 'sr', accept: 'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,.mov' });
  file.onchange = async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    const screen = target;
    busy(fileBtn, true); say('上傳中…', true);
    try {
      const { url } = await api('/api/upload', { method: 'POST', headers: { 'Content-Type': typeOf(f) }, body: f });
      await api('/api/cast', JSON_POST({ screen, kind: 'media', url }));
      say('已投影到大屏，按「停止投影」恢復輪播', true); refreshScreens();
    } catch (e) { say(e.message); }
    finally { busy(fileBtn, false); draw(); }
  };

  // ---------- 畫面 ----------
  const list = h('div', { class: 'ulist' });
  const shareBtn = h('button', { type: 'button', class: 'primary', onclick: share }, h('i', { class: 'fa-solid fa-desktop' }), ' 分享電腦螢幕');
  const fileBtn = h('button', { type: 'button', onclick: () => file.click() }, h('i', { class: 'fa-solid fa-photo-film' }), ' 投影照片 / 影片');
  const hint = h('div', {});
  const air = h('div', { class: 'acard' });
  const airPlayers = h('div', { class: 'ulist' });
  let airOn = false;
  pane.replaceChildren(
    h('div', { class: 'acard' }, h('h3', {}, 'WiFi 投影'), h('p', { class: 'note', style: 'margin:0' }, '選擇要投影的大屏：'), list,
      h('div', { class: 'row', style: 'gap:10px' }, shareBtn, fileBtn, file), hint, msg), air);

  function drawHint() {
    if (canShare) { hint.replaceChildren(); return; }
    const url = info.httpsPort && location.protocol !== 'https:' ? `https://${location.hostname}:${info.httpsPort}/admin#cast` : '';
    hint.replaceChildren(h('p', { class: 'note', style: 'margin:0' }, isPhone ? '手機和平板的瀏覽器不能分享整個螢幕，請用「投影照片 / 影片」；iPhone / iPad 也可以用 AirPlay。'
      : url ? '瀏覽器規定要用安全連線才能分享螢幕。請打開下面的網址再登入一次；第一次會出現「連線不是私人連線」警告，按「進階」→「繼續前往」即可。'
        : '這個瀏覽器不能分享螢幕，請改用新版的 Chrome、Edge、Firefox 或 Safari。'),
    !isPhone && url ? h('a', { href: url, 'data-no-i18n': '' }, url) : null);
  }
  function draw() {
    const on = screens.filter((x) => x.online);
    if (!on.some((x) => x.id === target)) target = on.length ? on[0].id : '';
    list.replaceChildren(...(on.length ? on.map((x) => h('label', { class: 'urow srow' + (x.id === target ? ' me' : '') },
      h('input', { type: 'radio', name: 'castTarget', checked: x.id === target, onchange: () => { target = x.id; draw(); } }),
      h('span', x.host ? { class: 'uname' } : { class: 'uname', 'data-no-i18n': '' }, x.name),
      h('span', { class: 'smeta' }, x.ip),
      x.cast ? h('span', { class: 'chip' }, '投影中') : null,
      x.cast ? h('span', { class: 'smeta', 'data-no-i18n': '' }, x.cast.by) : null,
      h('span', { class: 'sp' }),
      x.cast ? h('button', { type: 'button', class: 'small', onclick: (e) => { e.preventDefault(); stop(x.cast.id); } }, h('i', { class: 'fa-solid fa-stop' }), ' 停止投影') : null))
      : [h('p', { class: 'note', style: 'margin:0' }, '目前沒有連線中的大屏')]));
    shareBtn.disabled = !canShare || !target;
    if (!fileBtn.classList.contains('loading')) fileBtn.disabled = !target;
  }
  async function stop(id) {
    if (live && live.id === id) return finish(live, ENDED.stopped, true);
    try { await api('/api/cast?id=' + id, { method: 'DELETE' }); say(ENDED.stopped, true); } catch (e) { say(e.message); }
    refreshScreens();
  }

  // ---------- AirPlay ----------
  async function setAir(body) { try { drawAir(await api('/api/airplay', body ? JSON_POST(body) : {})); } catch (e) { say(e.message); } }
  // 播放端電腦各自接收 AirPlay，逐台顯示狀態
  function drawAirPlayers() {
    const T = { running: '等待連線中', stopped: '無法啟動', missing: '這台電腦沒有安裝 UxPlay', mac: 'Mac：請開啟系統內建的 AirPlay 接收器' };
    airPlayers.replaceChildren(...(airOn ? screens.filter((x) => x.air && x.online) : []).map((x) => h('div', { class: 'urow srow' },
      h('span', { class: 'dot' + (x.air.state === 'running' ? ' on' : '') }), h('span', { class: 'uname', 'data-no-i18n': '' }, x.air.name),
      h('span', { class: 'smeta', 'data-no-i18n': '' }, x.name), h('span', {}, T[x.air.state]))));
  }
  function drawAir(a) {
    airOn = a.enabled; drawAirPlayers();
    const mac = a.platform === 'darwin' && !a.installed;
    const link = (href) => h('a', { href, target: '_blank', rel: 'noopener', 'data-no-i18n': '' }, href);
    const cb = h('input', { type: 'checkbox', checked: a.enabled, onchange: () => setAir({ enabled: cb.checked }) });
    air.replaceChildren(
      h('h3', {}, 'AirPlay（iPhone / iPad / Mac）'),
      h('p', { class: 'note', style: 'margin:0' }, 'AirPlay 由接著大屏的電腦接收，所以只有電視盒或智慧大屏內建瀏覽器時不能用，請改用該設備自己的 AirPlay 功能。'),
      h('label', { style: 'display:flex;gap:8px;align-items:center' }, cb, h('span', {}, '開啟 AirPlay 接收（主機與 SYNC_FROM 播放端）')),
      a.enabled ? h('div', { class: 'urow srow' }, h('span', { class: 'dot' + (a.running ? ' on' : '') }), h('span', { class: 'uname', 'data-no-i18n': '' }, a.name),
        h('span', {}, a.running ? '等待連線中' : a.installed ? '無法啟動' : '這台主機沒有安裝 UxPlay'), h('span', { class: 'sp' }),
        h('span', { class: 'smeta' }, 'AirPlay PIN 碼'), h('b', { 'data-no-i18n': '' }, a.pin),
        ibtn('fa-solid fa-rotate', '換一組 PIN 碼', () => { if (confirm('換一組 PIN 碼後，所有裝置都要重新輸入。\n確定更換？')) setAir({ newPin: true }); })) : null,
      a.enabled && a.installed && !a.running && a.error ? h('code', {}, a.error) : null,
      a.enabled && a.running ? h('p', { class: 'note', style: 'margin:0' }, '在 iPhone / iPad 打開控制中心 →「螢幕鏡像輸出」→ 選擇上面的名稱，第一次連線要輸入 PIN 碼。') : null,
      airPlayers,
      mac ? h('p', { class: 'note', style: 'margin:0' }, '這台主機是 Mac，不用安裝任何程式：到「系統設定 → 一般 → AirDrop 與接力」打開「AirPlay 接收器」即可，並建議開啟「需要密碼」。')
        : !a.installed ? h('p', { class: 'note', style: 'margin:0' }, '接大屏的電腦要先安裝免費的 UxPlay，安裝後會自動啟動：') : null,
      !mac && !a.installed ? link('https://github.com/FDH2/UxPlay') : null);
  }

  window.drawCast = (s) => { screens = s; draw(); drawAirPlayers(); };
  window.openCast = async () => { setAir(); refreshScreens(); try { info = await fetch('/api/info').then((r) => r.json()); } catch {} drawHint(); };
  draw(); drawHint();
})();
