// 共用：把一筆投影片資料畫成 DOM（大屏和後台預覽都用這支）
(function () {
  // 富文字白名單清理：只保留安全的標籤與樣式（字級、顏色、粗體、圖片、Font Awesome 圖示）
  const UPLOAD_RE = /^(\/uploads\/[a-f0-9]{16,}\.(png|jpg|gif|webp)|blob:[^"'\s]+)$/;
  const TAGS = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', BR: 'br', DIV: 'div', P: 'div', SPAN: 'span', FONT: 'span', IMG: 'img' };
  function cleanStyle(st) {
    const out = [];
    const fs = /font-size:\s*([\d.]+)em/i.exec(st); if (fs) out.push(`font-size:${Math.min(6, Math.max(0.1, +fs[1]))}em`);
    const c = /(?:^|;)\s*color:\s*(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))/i.exec(st); if (c) out.push('color:' + c[1]);
    const bg = /background-color:\s*(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))/i.exec(st); if (bg) out.push('background-color:' + bg[1]);
    const fw = /font-weight:\s*(bold|normal|[1-9]00)/i.exec(st); if (fw) out.push('font-weight:' + fw[1]);
    const h = /(?:^|;)\s*height:\s*([\d.]+)em/i.exec(st); if (h) out.push(`height:${Math.min(20, Math.max(0.2, +h[1]))}em`);
    if (/text-decoration[^;]*underline/i.test(st)) out.push('text-decoration:underline');
    if (/font-style:\s*italic/i.test(st)) out.push('font-style:italic');
    return out.join(';');
  }
  function sanitizeHTML(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    const walk = (node, parent) => {
      for (const n of [...node.childNodes]) {
        if (n.nodeType === 3) { parent.appendChild(document.createTextNode(n.textContent)); continue; }
        if (n.nodeType !== 1) continue;
        const tag = TAGS[n.tagName];
        if (!tag) { walk(n, parent); continue; } // 不允許的標籤：保留文字內容
        const e = document.createElement(tag);
        let st = n.getAttribute('style') || '';
        if (n.tagName === 'FONT') {
          if (n.getAttribute('color')) st += ';color:' + n.getAttribute('color');
        }
        if (n.tagName === 'B' || n.tagName === 'STRONG') st += ';font-weight:bold';
        if (tag === 'img') {
          const src = n.getAttribute('src') || '';
          if (!UPLOAD_RE.test(src)) continue;
          e.setAttribute('src', src); e.setAttribute('alt', '');
        }
        if (tag === 'i') {
          // Font Awesome：<i class="fa-solid fa-phone">
          const cls = (n.getAttribute('class') || '').split(/\s+/).filter((c) => /^fa-[a-z0-9-]+$/.test(c));
          if (cls.length) e.className = cls.join(' ');
        }
        const cs = cleanStyle(st);
        if (cs) e.setAttribute('style', cs);
        parent.appendChild(e);
        if (tag !== 'img' && tag !== 'br') walk(n, e);
      }
    };
    const out = document.createElement('div');
    walk(tpl.content, out);
    return out.innerHTML;
  }
  // 從富文字中找出用到的上傳圖片
  const mediaInHtml = (html) => [...String(html || '').matchAll(/\/uploads\/[a-f0-9]{16,}\.(?:png|jpg|gif|webp)/g)].map((m) => m[0]);
  // 舊格式（標題＋內文）轉成富文字
  function legacyHtml(s) {
    const esc = (t) => String(t || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\n/g, '<br>');
    let h = '';
    if (s.title) h += `<div style="font-weight:${s.weight === 'normal' ? 500 : 800}">${esc(s.title)}</div>`;
    if (s.body) h += `<div style="font-size:${Number(s.bodyScale) || 0.5}em">${esc(s.body)}</div>`;
    return h;
  }

  function isPlayable(s) {
    if (s.enabled === false) return false;
    if (s.type === 'image' || s.type === 'grid') return s.images && s.images.length > 0;
    if (s.type === 'web') return !!s.url;
    return s.type === 'text';
  }

  // 張數不足 minSlides 時，用純色頁補足（平均穿插在原本的頁之間）
  function buildPlaylist(state) {
    const S = state.settings;
    const real = state.slides.filter(isPlayable);
    if (!real.length) return [{ type: 'testcard', title: S.screenName, note: '目前沒有公告內容' }];
    const need = Math.max(S.minSlides || 0, 1) - real.length;
    if (need <= 0) return real;
    const colors = S.fillerColors && S.fillerColors.length ? S.fillerColors : ['#000000'];
    const fillers = Array.from({ length: need }, (_, i) => ({
      type: 'text', filler: true, bg: colors[i % colors.length], color: S.fillerTextColor,
      title: S.fillerTitle, body: S.fillerBody, fontSize: S.fillerFontSize, align: 'center',
    }));
    // 依比例把純色頁平均穿插：每放完一張真實頁，補上該補的純色頁
    const out = [];
    let f = 0;
    real.forEach((s, i) => {
      out.push(s);
      const target = Math.round(((i + 1) * fillers.length) / real.length);
      while (f < target) out.push(fillers[f++]);
    });
    return out;
  }

  const isVideo = (u) => /\.(mp4|webm|mov)$/i.test(String(u));

  // 圖片或影片（影片靜音自動播放：瀏覽器只允許靜音影片自動播）
  function img(src, fit) {
    let e;
    if (isVideo(src)) {
      e = document.createElement('video');
      e.muted = true; e.autoplay = true; e.loop = true; e.playsInline = true;
      e.setAttribute('muted', ''); e.setAttribute('playsinline', '');
      e.src = src;
      e.play().catch(() => {});
    } else {
      e = new Image();
      e.src = src; e.alt = ''; e.draggable = false;
    }
    e.style.objectFit = fit || 'cover';
    return e;
  }

  // 電視彩條測試圖（SMPTE 樣式）
  const BARS = {
    top: ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'],
    mid: ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'],
    bot: [['#00214c', 5], ['#ffffff', 5], ['#32006a', 5], ['#131313', 5], ['#090909', 5 / 3], ['#131313', 5 / 3], ['#1d1d1d', 5 / 3], ['#131313', 5]],
  };
  function testCard(s) {
    const el = document.createElement('div');
    el.className = 'slide slide-testcard';
    const band = (cls, colors) => {
      const b = document.createElement('div');
      b.className = 'band ' + cls;
      for (const c of colors) {
        const [color, flex] = Array.isArray(c) ? c : [c, 1];
        const d = document.createElement('div');
        d.style.background = color; d.style.flex = flex;
        b.appendChild(d);
      }
      return b;
    };
    el.append(band('top', BARS.top), band('mid', BARS.mid), band('bot', BARS.bot));
    const label = document.createElement('div');
    label.className = 'tc-label';
    const t = document.createElement('div'); t.className = 'tc-title'; t.textContent = s.title || '大屏 1';
    const n = document.createElement('div'); n.className = 'tc-note'; n.textContent = s.note || '';
    const clock = document.createElement('div'); clock.className = 'tc-clock';
    const tick = () => { if (!clock.isConnected && clock._started) return; clock._started = true;
      clock.textContent = new Date().toLocaleTimeString('zh-TW', { hour12: false }); setTimeout(tick, 1000); };
    tick();
    label.append(t, clock, n);
    el.appendChild(label);
    return el;
  }

  // 自由排版元素
  function renderEl(e) {
    const d = document.createElement('div');
    d.className = 'fe fe-' + e.kind;
    d.dataset.id = e.id;
    Object.assign(d.style, { left: e.x + '%', top: e.y + '%', width: e.w + '%', height: e.h + '%', opacity: e.opacity ?? 1,
      transform: e.rot ? `rotate(${e.rot}deg)` : '' });
    if (e.kind === 'text') {
      d.style.justifyContent = { top: 'flex-start', bottom: 'flex-end' }[e.valign] || 'center';
      const rt = document.createElement('div');
      rt.className = 'rt';
      rt.innerHTML = sanitizeHTML(e.html);
      Object.assign(rt.style, { fontSize: e.fs + 'cqh', color: e.color, textAlign: e.align });
      d.appendChild(rt);
    } else if (e.kind === 'image') {
      const im = new Image(); im.src = e.src; im.alt = ''; im.draggable = false; im.style.objectFit = e.fit || 'contain';
      d.appendChild(im);
    } else if (e.kind === 'icon') {
      const i = document.createElement('i'); i.className = 'fa-solid fa-' + e.icon; i.style.color = e.color;
      d.appendChild(i);
    } else {
      Object.assign(d.style, { background: e.color, borderRadius: (e.radius || 0) + 'cqmin' });
    }
    return d;
  }

  function renderSlide(s) {
    if (s.type === 'testcard') return testCard(s);
    const el = document.createElement('div');
    el.className = 'slide slide-' + s.type;
    el.style.background = s.bg || '#000';

    if (s.type === 'image') {
      el.appendChild(img(s.images[0], s.fit));
    } else if (s.type === 'grid') {
      const n = Math.max(s.images.length, 1);
      const w = s.images.map((_, i) => Number(s.weights && s.weights[i]) || 1); // 每張圖所佔比例
      const fr = (a) => a.map((x) => x + 'fr').join(' ');
      let layout = s.layout || 'auto-dir';
      if (layout === 'auto') layout = 'grid';
      if (n === 1) layout = 'row';
      if (layout === 'big' && n < 2) layout = 'row';
      if (layout === 'grid') {
        const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
        el.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
        el.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
      } else if (layout === 'row') {
        el.style.gridTemplateColumns = fr(w); el.style.gridTemplateRows = '1fr';
      } else if (layout === 'col') {
        el.style.gridTemplateColumns = '1fr'; el.style.gridTemplateRows = fr(w);
      } else if (layout === 'big') {
        // 一大多小：橫屏大圖在左、直屏大圖在上（由 CSS container query 決定）
        const r = Number(s.bigRatio) || 60;
        el.classList.add('big');
        el.style.setProperty('--big', `${r}fr ${100 - r}fr`);
        el.style.setProperty('--side', fr(w.slice(1)));
      } else {
        // auto-dir：橫屏左右分、直屏上下分
        el.classList.add('resp');
        el.style.setProperty('--tpl', fr(w));
      }
      const gap = (s.gap ?? 0.5) + 'cqmin';
      el.style.gap = gap; el.style.padding = gap;
      s.images.forEach((u, i) => {
        const c = document.createElement('div');
        c.className = 'cell' + (i === 0 ? ' main' : '');
        c.appendChild(img(u, s.fit));
        el.appendChild(c);
      });
    } else if (s.type === 'web') {
      // 直接嵌入網頁（有些網站禁止被嵌入，會顯示空白）
      const z = (Number(s.zoom) || 100) / 100;
      const f = document.createElement('iframe');
      f.src = s.url;
      f.referrerPolicy = 'no-referrer';
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
      Object.assign(f.style, { border: '0', position: 'absolute', left: 0, top: 0, width: 100 / z + '%', height: 100 / z + '%',
        transform: `scale(${z})`, transformOrigin: '0 0', background: '#fff' });
      el.appendChild(f);
    } else {
      el.style.color = s.color || '#fff';
      el.style.alignItems = { top: 'flex-start', bottom: 'flex-end' }[s.valign] || 'center';
      el.style.padding = '5cqmin 0';
      const box = document.createElement('div');
      box.className = 'text-box';
      box.style.textAlign = s.align || 'center';
      box.dataset.fs = s.fontSize || 14;
      if (s.els && s.els.length) {
        // 自由排版：每個元素依 % 位置擺放
        el.classList.add('free');
        el.replaceChildren(...s.els.map(renderEl));
        return el;
      }
      const rt = document.createElement('div');
      rt.className = 'rt';
      rt.innerHTML = sanitizeHTML(s.html != null && s.html !== '' ? s.html : legacyHtml(s));
      box.append(rt);
      el.appendChild(box);
    }
    return el;
  }

  // 文字太多時自動縮小，確保塞得進畫面（元素需已在 DOM 中）
  function fitText(el) {
    const box = el.querySelector('.text-box');
    if (!box) return;
    let fs = Number(box.dataset.fs) || 14;
    box.style.fontSize = fs + 'cqmin';
    for (let i = 0; i < 60 && fs > 1 &&
      (box.offsetHeight > el.clientHeight * 0.88 || box.scrollWidth > el.clientWidth * 0.92); i++) {
      fs *= 0.93;
      box.style.fontSize = fs + 'cqmin';
    }
  }

  // ---------- 畫面資訊（疊在輪播上方）----------
  const WMO = [[[0], 'sun', '晴'], [[1, 2], 'cloud-sun', '晴時多雲'], [[3], 'cloud', '陰'], [[45, 48], 'smog', '霧'],
    [[51, 53, 55, 56, 57], 'cloud-rain', '毛毛雨'], [[61, 63, 65, 66, 67], 'cloud-showers-heavy', '雨'], [[71, 73, 75, 77, 85, 86], 'snowflake', '雪'],
    [[80, 81, 82], 'cloud-sun-rain', '陣雨'], [[95, 96, 99], 'cloud-bolt', '雷雨']];
  const wmo = (c) => WMO.find((x) => x[0].includes(c)) || [null, 'cloud', ''];
  const hexA = (hex, a) => { const h = hex.replace('#', ''); const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
    const n = parseInt(f, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // 取得指定時區的年月日時分秒
  function partsIn(tz) {
    const d = new Date();
    try {
      const o = {};
      for (const p of new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' }).formatToParts(d)) o[p.type] = p.value;
      return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: WEEK_EN.indexOf(o.weekday) };
    } catch { return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds(), wd: d.getDay() }; }
  }
  const p2 = (n) => String(n).padStart(2, '0');
  const CLOCK_FMT = {
    'hm': (t) => `${p2(t.h)}:${p2(t.mi)}`,
    'hms': (t) => `${p2(t.h)}:${p2(t.mi)}:${p2(t.s)}`,
    'ampm-zh': (t) => `${t.h < 12 ? '上午' : '下午'} ${(t.h % 12) || 12}:${p2(t.mi)}`,
    'ampm-en': (t) => `${(t.h % 12) || 12}:${p2(t.mi)} ${t.h < 12 ? 'AM' : 'PM'}`,
  };
  const DATE_FMT = {
    'ymd-w': (t) => `${t.y}/${p2(t.mo)}/${p2(t.d)}（${WEEK[t.wd]}）`,
    'zh-full': (t) => `${t.y}年${t.mo}月${t.d}日 星期${WEEK[t.wd]}`,
    'zh-md': (t) => `${t.mo}月${t.d}日（${WEEK[t.wd]}）`,
    'roc': (t) => `民國${t.y - 1911}年${t.mo}月${t.d}日`,
    'iso': (t) => `${t.y}-${p2(t.mo)}-${p2(t.d)}`,
    'md': (t) => `${p2(t.mo)}/${p2(t.d)}`,
    'en': (t) => `${WEEK_EN[t.wd]}, ${MON_EN[t.mo - 1]} ${t.d}, ${t.y}`,
    'dt': (t) => `${t.y}/${p2(t.mo)}/${p2(t.d)}（${WEEK[t.wd]}） ${p2(t.h)}:${p2(t.mi)}`,
  };

  // weather: { 'lat,lon': { temp, code } }
  function renderWidgets(layer, S, weather) {
    (layer._timers || []).forEach(clearInterval);
    layer._timers = [];
    layer.className = 'wlayer';
    layer.replaceChildren();
    const zones = {};
    for (const z of ['tl', 'tc', 'tr', 'bl', 'bc', 'br', 'bar-t', 'bar-b', 'bar-l', 'bar-r']) {
      zones[z] = document.createElement('div'); zones[z].className = 'wz wz-' + z; layer.appendChild(zones[z]);
    }
    for (const w of S.widgets || []) {
      if (w.enabled === false) continue;
      const el = document.createElement('div');
      el.className = 'wg wg-' + w.type;
      Object.assign(el.style, { fontSize: w.size + 'cqmin', color: w.color, background: hexA(w.bg || '#000', w.bgAlpha ?? 0.45) });
      if (w.type === 'clock' || w.type === 'date') {
        const fmt = w.type === 'clock' ? (CLOCK_FMT[w.fmt] || (w.seconds ? CLOCK_FMT.hms : CLOCK_FMT.hm)) : (DATE_FMT[w.fmt] || DATE_FMT['ymd-w']);
        const tick = () => {
          const t = fmt(partsIn(w.tz));
          el.replaceChildren();
          if (w.label) { const l = document.createElement('small'); l.textContent = w.label + ' '; el.append(l); }
          el.append(t);
        };
        tick(); layer._timers.push(setInterval(tick, 1000));
      } else if (w.type === 'weather') {
        const data = weather && weather[`${w.lat},${w.lon}`];
        if (!data) continue; // 沒有網路或還沒抓到：不顯示
        const [, icon, label] = wmo(data.code);
        const i = document.createElement('i'); i.className = 'fa-solid fa-' + icon;
        el.append(i, ` ${Math.round(data.temp)}°C`);
        if (w.city || label) { const c = document.createElement('small'); c.textContent = ` ${w.city || ''} ${label}`; el.append(c); }
      } else if (w.type === 'ticker') {
        // 跑馬燈：一行一則，則與則之間用 LOGO（沒有 LOGO 用圓點）區隔；內容複製兩份無縫循環
        const items = String(w.text || '').split('\n').map((t) => t.trim()).filter(Boolean);
        if (!items.length) continue;
        const track = document.createElement('div'); track.className = 'tk-track';
        const seq = () => {
          const g = document.createElement('span'); g.className = 'tk-seq';
          for (const t of items) {
            if (w.logo) { const im = new Image(); im.src = w.logo; im.alt = ''; im.className = 'tk-logo'; g.append(im); }
            else { const d = document.createElement('span'); d.className = 'tk-dot'; d.textContent = '●'; g.append(d); }
            const sp = document.createElement('span'); sp.className = 'tk-item'; sp.textContent = t; g.append(sp);
          }
          return g;
        };
        track.append(seq(), seq());
        el.appendChild(track);
        const vertical = w.pos === 'lc' || w.pos === 'rc'; // 左右兩側：直式由上往下捲
        if (vertical) el.classList.add('vert');
        // 速度 = 每秒移動畫面寬度（直式為高度）的幾 %，任何解析度看起來一樣快
        const setSpeed = () => {
          const half = (vertical ? track.scrollHeight : track.scrollWidth) / 2;
          const pxps = (w.speed || 8) / 100 * ((vertical ? layer.clientHeight : layer.clientWidth) || 1000);
          if (half > 0) track.style.animationDuration = (half / pxps).toFixed(2) + 's';
        };
        requestAnimationFrame(setSpeed);
        track.querySelectorAll('img').forEach((im) => im.addEventListener('load', setSpeed, { once: true }));
        zones['bar-' + ({ tc: 't', bc: 'b', lc: 'l', rc: 'r' }[w.pos] || 'b')].appendChild(el);
        continue;
      } else {
        el.textContent = w.text || '';
      }
      (zones[w.pos] || zones.tl).appendChild(el);
    }
  }

  // 一頁用到的所有上傳檔
  const mediaOf = (s) => [...(s.images || []), ...mediaInHtml(s.html), ...(s.els || []).flatMap((e) => [e.src, ...mediaInHtml(e.html)]).filter(Boolean)];

  window.Signage = { CLOCK_FMT, DATE_FMT, partsIn, renderWidgets, mediaOf, renderEl, wmo, renderSlide, fitText, buildPlaylist, isPlayable, isVideo, sanitizeHTML, mediaInHtml, legacyHtml };
})();
