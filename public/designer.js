// 文字廣告設計器：像簡報一樣自由擺放文字方塊、圖片、圖示、形狀
// 使用 admin.html 裡的 h / ibtn / upload / uid / aspectOf / ICONS / SIZES
(function () {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r2 = (v) => Math.round(v * 100) / 100;

  window.openDesigner = function (orig, onDone, opts = {}) {
    const s = structuredClone(orig || { id: uid(), type: 'text', enabled: true, duration: 0, bg: '#c8102e', color: '#ffffff', images: [], els: [] });
    if (!s.els || !s.els.length) {
      const html = (s.html || Signage.legacyHtml(s) || '').trim();
      s.els = [{ id: uid(), kind: 'text', x: 8, y: 30, w: 84, h: 40, html: html || '<div>雙擊這裡輸入文字</div>', fs: 12, color: s.color || '#ffffff', align: 'center', valign: 'middle' }];
    }
    let sel = null, editing = null;
    const hist = [], fut = [];
    const snap = () => JSON.stringify(s.els) + '|' + s.bg;
    let last = snap();
    const commit = () => { const now = snap(); if (now !== last) { hist.push(last); fut.length = 0; last = now; } };
    const restoreSnap = (str) => { const [els, bg] = [str.slice(0, str.lastIndexOf('|')), str.slice(str.lastIndexOf('|') + 1)]; s.els = JSON.parse(els); s.bg = bg; last = str; sel = null; editing = null; draw(); };
    const undo = () => { if (!hist.length) return; fut.push(snap()); restoreSnap(hist.pop()); };
    const redo = () => { if (!fut.length) return; hist.push(snap()); restoreSnap(fut.pop()); };
    const find = (id) => s.els.find((e) => e.id === id);

    // ---------- 畫布 ----------
    const stage = h('div', { class: 'stage dz-stage' });
    const guideV = h('div', { class: 'dz-guide v' }), guideH = h('div', { class: 'dz-guide h' });
    const canvasWrap = h('div', { class: 'dz-canvas' }, stage);
    const fitStage = () => {
      const [aw, ah] = aspectOf().split('/').map(Number);
      const box = canvasWrap.getBoundingClientRect();
      const w = Math.min(box.width - 24, (box.height - 24) * aw / ah);
      stage.style.width = Math.max(200, w) + 'px';
      stage.style.aspectRatio = aspectOf();
    };

    function draw() {
      stage.style.background = s.bg;
      const nodes = s.els.map((e) => {
        const n = Signage.renderEl(e);
        n.classList.add('dz-el');
        if (e.id === sel) {
          n.classList.add('sel');
          for (const hd of ['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w']) n.appendChild(h('span', { class: 'dz-h ' + hd, 'data-h': hd }));
        }
        if (e.id === editing) {
          const rt = n.querySelector('.rt');
          rt.contentEditable = 'true';
          rt.addEventListener('input', () => { e.html = Signage.sanitizeHTML(rt.innerHTML); });
          rt.addEventListener('keyup', saveRange); rt.addEventListener('mouseup', saveRange);
          requestAnimationFrame(() => { rt.focus(); if (!range) placeCaretEnd(rt); });
        }
        return n;
      });
      stage.replaceChildren(...nodes, guideV, guideH);
      drawTools();
    }
    const placeCaretEnd = (el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); };

    // ---------- 選取、拖曳、縮放 ----------
    function stopEditing() {
      if (!editing) return;
      const n = stage.querySelector(`.dz-el[data-id="${editing}"] .rt`);
      const e = find(editing);
      if (n && e) e.html = Signage.sanitizeHTML(n.innerHTML);
      editing = null; range = null;
      commit();
    }
    stage.addEventListener('pointerdown', (ev) => {
      const node = ev.target.closest('.dz-el');
      if (!node) { stopEditing(); sel = null; draw(); return; }
      const e = find(node.dataset.id);
      if (editing === e.id && !ev.target.dataset.h) return; // 編輯文字中：正常選字
      if (editing && editing !== e.id) stopEditing();
      if (sel !== e.id) { sel = e.id; draw(); }
      const n2 = stage.querySelector(`.dz-el[data-id="${e.id}"]`);
      drag(ev, e, n2, ev.target.dataset.h);
    });
    stage.addEventListener('dblclick', (ev) => {
      const node = ev.target.closest('.dz-el');
      const e = node ? find(node.dataset.id) : find(sel);
      if (!e) return;
      if (e.kind === 'text') { editing = e.id; sel = e.id; range = null; draw(); }
      if (e.kind === 'image') replaceImage(e);
    });

    function drag(ev, e, node, hd) {
      ev.preventDefault();
      const R = stage.getBoundingClientRect();
      const sx = ev.clientX, sy = ev.clientY, o = { ...e };
      const ratioPx = (o.w * R.width) / (o.h * R.height);
      node.setPointerCapture(ev.pointerId);
      let moved = false;
      const mv = (m) => {
        const dx = (m.clientX - sx) / R.width * 100, dy = (m.clientY - sy) / R.height * 100;
        if (Math.abs(dx) + Math.abs(dy) > 0.2) moved = true;
        guideV.style.display = guideH.style.display = 'none';
        if (!hd) {
          e.x = o.x + dx; e.y = o.y + dy;
          // 對齊畫面中線
          if (Math.abs(e.x + e.w / 2 - 50) < 1.2) { e.x = 50 - e.w / 2; guideV.style.display = 'block'; }
          if (Math.abs(e.y + e.h / 2 - 50) < 1.2) { e.y = 50 - e.h / 2; guideH.style.display = 'block'; }
        } else {
          if (hd.includes('e')) e.w = Math.max(1, o.w + dx);
          if (hd.includes('s')) e.h = Math.max(1, o.h + dy);
          if (hd.includes('w')) { e.w = Math.max(1, o.w - dx); e.x = o.x + o.w - e.w; }
          if (hd.includes('n')) { e.h = Math.max(1, o.h - dy); e.y = o.y + o.h - e.h; }
          // 圖片、圖示拖角落時維持比例（按 Shift 可自由變形）
          if (hd.length === 2 && e.kind !== 'text' && e.kind !== 'shape' && !m.shiftKey) {
            const nh = (e.w * R.width) / ratioPx / R.height * 1;
            if (hd.includes('n')) e.y = o.y + o.h - nh;
            e.h = nh;
          }
        }
        e.x = r2(e.x); e.y = r2(e.y); e.w = r2(e.w); e.h = r2(e.h);
        Object.assign(node.style, { left: e.x + '%', top: e.y + '%', width: e.w + '%', height: e.h + '%' });
      };
      const up = () => {
        node.removeEventListener('pointermove', mv);
        guideV.style.display = guideH.style.display = 'none';
        if (moved) { commit(); drawTools(); }
      };
      node.addEventListener('pointermove', mv);
      node.addEventListener('pointerup', up, { once: true });
      node.addEventListener('pointercancel', up, { once: true });
    }

    // ---------- 文字格式（編輯中：套用到選取的字；沒在編輯：套用整個方塊）----------
    let range = null;
    function saveRange() { const sl = getSelection(); if (sl.rangeCount) range = sl.getRangeAt(0).cloneRange(); }
    const editRt = () => editing && stage.querySelector(`.dz-el[data-id="${editing}"] .rt`);
    const hasSelection = () => range && !range.collapsed && editRt() && editRt().contains(range.commonAncestorContainer);
    function restoreRange() { const rt = editRt(); if (!rt) return; rt.focus(); if (range) { const sl = getSelection(); sl.removeAllRanges(); sl.addRange(range); } }
    const factorAt = (node, root) => { let f = 1; for (let n = node; n && n !== root; n = n.parentNode) if (n.style && n.style.fontSize && n.style.fontSize.endsWith('em')) f *= parseFloat(n.style.fontSize); return f; };
    function syncEditing() { const rt = editRt(); const e = find(editing); if (rt && e) e.html = Signage.sanitizeHTML(rt.innerHTML); commit(); }

    function sizeChars(mult) {
      const rt = editRt();
      // 先記下目前選取文字的實際倍率（瀏覽器套用字級時會拆掉外層樣式）
      const startNode = range && (range.startContainer.nodeType === 3 ? range.startContainer.parentNode : range.startContainer);
      const before = startNode ? factorAt(startNode, rt) : 1;
      restoreRange();
      document.execCommand('styleWithCSS', false, false);
      document.execCommand('fontSize', false, '7');
      const made = [];
      rt.querySelectorAll('font[size="7"]').forEach((f) => {
        const sp = document.createElement('span');
        const cur = before;
        sp.append(...f.childNodes);
        sp.querySelectorAll('[style*="font-size"]').forEach((x) => (x.style.fontSize = ''));
        f.replaceWith(sp);
        const target = typeof mult === 'object' ? mult.abs : cur * mult;
        sp.style.fontSize = r2(clamp(target, 0.2, 8) / factorAt(sp.parentNode, rt)) + 'em';
        made.push(sp);
      });
      // 保持選取同一段字，連按 +/− 可以一直放大縮小
      if (made.length) {
        const r = document.createRange();
        r.setStart(made[0], 0); r.setEnd(made.at(-1), made.at(-1).childNodes.length);
        const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
      }
      saveRange(); syncEditing();
    }
    function fmt(cmd, val) {
      const e = find(sel);
      if (!e || e.kind !== 'text') return;
      if (editing === e.id && hasSelection()) {
        restoreRange(); document.execCommand('styleWithCSS', false, true); document.execCommand(cmd, false, val); saveRange(); syncEditing();
      } else {
        // 整個方塊
        const tmp = document.createElement('div'); tmp.innerHTML = e.html;
        if (cmd === 'foreColor') { tmp.querySelectorAll('[style*="color"]').forEach((x) => (x.style.color = '')); e.color = val; }
        if (cmd === 'bold') { const bold = !tmp.querySelector('[style*="font-weight: 400"],[style*="font-weight:400"]'); tmp.innerHTML = `<span style="font-weight:${bold ? 400 : 800}">${tmp.innerHTML}</span>`; }
        if (cmd === 'underline') tmp.innerHTML = `<span style="text-decoration:underline">${tmp.innerHTML}</span>`;
        e.html = Signage.sanitizeHTML(tmp.innerHTML);
        editing = null; commit(); draw();
      }
    }
    function setBoxSize(mult) {
      const e = find(sel); if (!e) return;
      if (e.kind === 'text') {
        if (editing === e.id && hasSelection()) return sizeChars(mult);
        e.fs = r2(clamp(typeof mult === 'object' ? mult.abs * 8 : e.fs * mult, 0.5, 100));
      } else { // 圖片、圖示、形狀：等比放大縮小
        const f = typeof mult === 'object' ? 1 : mult;
        const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
        e.w = r2(e.w * f); e.h = r2(e.h * f); e.x = r2(cx - e.w / 2); e.y = r2(cy - e.h / 2);
      }
      commit(); draw();
    }

    // ---------- 新增元素 ----------
    function add(e) { s.els.push({ id: uid(), x: 35, y: 40, w: 30, h: 20, color: '#ffffff', opacity: 1, rot: 0, ...e }); sel = s.els.at(-1).id; editing = null; commit(); draw(); }
    const addText = () => { add({ kind: 'text', x: 25, y: 40, w: 50, h: 16, html: '<div>新的文字</div>', fs: 8, align: 'center', valign: 'middle' }); editing = sel; draw(); };
    const pickFile = (cb) => { const f = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp' }); f.onchange = async () => { const urls = await upload(f.files); urls.forEach(cb); }; f.click(); };
    const addImage = () => pickFile((u) => {
      const im = new Image();
      im.onload = () => {
        const R = stage.getBoundingClientRect();
        const w = 40, hh = w * R.width / 100 * (im.naturalHeight / im.naturalWidth) / R.height * 100;
        add({ kind: 'image', src: u, w, h: r2(Math.min(hh, 90)), x: 30, y: r2(Math.max(2, 50 - Math.min(hh, 90) / 2)), fit: 'contain' });
      };
      im.src = u;
    });
    const replaceImage = (e) => pickFile((u) => { e.src = u; commit(); draw(); });
    const addShape = () => add({ kind: 'shape', x: 10, y: 70, w: 80, h: 18, color: '#000000', opacity: 0.35, radius: 2 });
    const iconPop = h('div', { class: 'iconpop dz-pop', hidden: true }, ICONS.map((n) => h('button', { type: 'button', class: 'small', title: n,
      onmousedown: (ev) => ev.preventDefault(),
      onclick: () => {
        iconPop.hidden = true;
        if (editing && editRt()) { restoreRange(); document.execCommand('insertHTML', false, `<i class="fa-solid fa-${n}">​</i>&nbsp;`); saveRange(); syncEditing(); }
        else { const R = stage.getBoundingClientRect(); add({ kind: 'icon', icon: n, w: 10, h: r2(10 * R.width / R.height), x: 45, y: 40 }); }
      } }, h('i', { class: 'fa-solid fa-' + n }))));

    // ---------- 工具列 ----------
    const tools = h('div', { class: 'dz-tools' });
    const colorIn = (val, tip, on) => h('label', { class: 'colorbtn', 'data-tip': tip }, h('i', { class: 'fa-solid fa-palette' }),
      h('input', { type: 'color', value: val, onmousedown: saveRange, oninput: (ev) => on(ev.target.value) }));
    const noBlur = (b) => { b.addEventListener('mousedown', (ev) => ev.preventDefault()); return b; };
    function drawTools() {
      const e = find(sel);
      const grp = (...k) => h('div', { class: 'dz-grp' }, ...k.filter(Boolean));
      const items = [
        grp(
          h('button', { class: 'small', onclick: addText }, h('i', { class: 'fa-solid fa-font' }), ' 文字方塊'),
          h('button', { class: 'small', onclick: addImage }, h('i', { class: 'fa-regular fa-image' }), ' 圖片'),
          h('span', { class: 'iconwrap' }, noBlur(h('button', { class: 'small', onclick: () => (iconPop.hidden = !iconPop.hidden) }, h('i', { class: 'fa-regular fa-face-smile' }), ' 圖示')), iconPop),
          h('button', { class: 'small', onclick: addShape }, h('i', { class: 'fa-regular fa-square' }), ' 色塊'),
        ),
        grp(h('label', { class: 'dz-bg', 'data-tip': '背景顏色' }, h('i', { class: 'fa-solid fa-fill-drip' }),
          h('input', { type: 'color', value: s.bg, oninput: (ev) => { s.bg = ev.target.value; stage.style.background = s.bg; }, onchange: commit }))),
      ];
      if (e) {
        const isText = e.kind === 'text';
        const sizeSel = h('select', { 'data-tip': isText ? '字級（編輯中：套用到選取的字）' : '大小', onmousedown: saveRange,
          onchange: (ev) => { const v = +ev.target.value; ev.target.value = ''; if (!v) return;
            if (isText && editing === e.id && hasSelection()) sizeChars({ abs: v }); else if (isText) { e.fs = r2(v * 8); commit(); draw(); } } },
          h('option', { value: '' }, '字級'), ...SIZES.map(([n, v]) => h('option', { value: v }, n)));
        items.push(grp(
          isText ? sizeSel : null,
          noBlur(ibtn('fa-solid fa-minus', isText ? '縮小（選取的字或整個方塊）' : '縮小', () => setBoxSize(1 / 1.15))),
          noBlur(ibtn('fa-solid fa-plus', isText ? '放大（選取的字或整個方塊）' : '放大', () => setBoxSize(1.15))),
        ));
        if (isText) items.push(grp(
          noBlur(ibtn('fa-solid fa-bold', '粗體', () => fmt('bold'))),
          noBlur(ibtn('fa-solid fa-underline', '底線', () => fmt('underline'))),
          colorIn(e.color, '文字顏色（編輯中：套用到選取的字）', (v) => fmt('foreColor', v)),
          ...[['left', 'fa-align-left', '靠左'], ['center', 'fa-align-center', '置中'], ['right', 'fa-align-right', '靠右']].map(([a, ic, t]) =>
            noBlur(ibtn('fa-solid ' + ic, t, () => { e.align = a; commit(); draw(); }, e.align === a ? 'on' : ''))),
          noBlur(ibtn('fa-regular fa-image', '在文字中插入圖片', () => { saveRange(); pickFile((u) => {
            if (!editing) { editing = e.id; draw(); }
            requestAnimationFrame(() => { restoreRange(); document.execCommand('insertHTML', false, `<img src="${u}" style="height:1em">`); saveRange(); syncEditing(); });
          }); })),
        ));
        if (e.kind === 'icon' || e.kind === 'shape') items.push(grp(colorIn(e.color, '顏色', (v) => { e.color = v; draw(); commit(); })));
        if (e.kind === 'shape') items.push(grp(h('label', { class: 'field mini' }, '圓角', h('input', { type: 'range', min: 0, max: 50, value: e.radius, oninput: (ev) => { e.radius = +ev.target.value; draw(); }, onchange: commit }))));
        if (e.kind === 'image') items.push(grp(
          h('select', { onchange: (ev) => { e.fit = ev.target.value; commit(); draw(); } }, h('option', { value: 'contain', selected: e.fit !== 'cover' }, '完整顯示'), h('option', { value: 'cover', selected: e.fit === 'cover' }, '填滿裁切')),
          ibtn('fa-solid fa-arrows-rotate', '換圖片', () => replaceImage(e))));
        items.push(grp(
          h('label', { class: 'field mini', 'data-tip': '透明度' }, h('i', { class: 'fa-solid fa-droplet' }), h('input', { type: 'range', min: 0.05, max: 1, step: 0.05, value: e.opacity ?? 1, oninput: (ev) => { e.opacity = +ev.target.value; draw(); }, onchange: commit })),
          h('label', { class: 'field mini', 'data-tip': '旋轉' }, h('i', { class: 'fa-solid fa-rotate' }), h('input', { type: 'range', min: -180, max: 180, value: e.rot || 0, oninput: (ev) => { e.rot = +ev.target.value; draw(); }, onchange: commit })),
        ));
        items.push(grp(
          ibtn('fa-solid fa-arrows-left-right-to-line', '水平置中', () => { e.x = r2(50 - e.w / 2); commit(); draw(); }),
          ibtn('fa-solid fa-arrows-up-down', '垂直置中', () => { e.y = r2(50 - e.h / 2); commit(); draw(); }),
          ibtn('fa-solid fa-layer-group', '移到最上層', () => { s.els = s.els.filter((x) => x !== e).concat(e); commit(); draw(); }),
          ibtn('fa-solid fa-arrow-down-short-wide', '移到最下層', () => { s.els = [e, ...s.els.filter((x) => x !== e)]; commit(); draw(); }),
          ibtn('fa-regular fa-copy', '複製（Ctrl+D）', duplicate),
          ibtn('fa-regular fa-trash-can', '刪除（Delete）', remove, 'danger'),
        ));
      }
      items.push(grp(ibtn('fa-solid fa-rotate-left', '復原（Ctrl+Z）', undo), ibtn('fa-solid fa-rotate-right', '重做（Ctrl+Y）', redo)));
      tools.replaceChildren(...items);
      hint.textContent = !e ? '點選元素可移動、拖角落改大小；雙擊文字方塊開始打字。'
        : editing ? '打字中：選取部分文字再按字級 / 顏色，只會改那幾個字。點畫布空白處結束。'
          : e.kind === 'text' ? '雙擊開始打字；沒選字時按字級 / 顏色會套用整個方塊。' : '拖角落等比縮放（按住 Shift 可自由變形）；方向鍵微調位置。';
    }
    function duplicate() { const e = find(sel); if (!e) return; const c = { ...structuredClone(e), id: uid(), x: e.x + 3, y: e.y + 3 }; s.els.push(c); sel = c.id; commit(); draw(); }
    function remove() { const e = find(sel); if (!e) return; s.els = s.els.filter((x) => x !== e); sel = null; editing = null; commit(); draw(); }

    // ---------- 視窗 ----------
    const hint = h('span', { class: 'dz-hint' });
    const close = () => {
      removeEventListener('keydown', onKey); removeEventListener('resize', fitStage);
      modal.classList.add('out'); setTimeout(() => modal.remove(), 220);
      document.body.style.overflow = '';
      if (window.setTitle) setTitle(TITLE_MAIN);
    };
    const done = () => { stopEditing(); s.title = ''; s.body = ''; s.html = ''; close(); onDone(s); };
    const modal = h('div', { class: 'dz-modal' },
      h('div', { class: 'dz-head' },
        h('b', {}, h('i', { class: 'fa-solid fa-pen-ruler' }), opts.isNew ? ' 設計新的文字廣告' : ' 編輯文字廣告'),
        h('span', { class: 'sp' }),
        h('button', { onclick: () => { if (snap() === hist[0] || !hist.length || confirm('放棄這次的修改？')) close(); } }, '取消'),
        h('button', { class: 'primary', onclick: done }, h('i', { class: 'fa-solid fa-check' }), opts.isNew ? ' 加入輪播' : ' 完成')),
      tools, canvasWrap, h('div', { class: 'dz-foot' }, hint));
    function onKey(ev) {
      const mod = ev.ctrlKey || ev.metaKey;
      if (mod && ev.key.toLowerCase() === 'z' && !editing) { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
      if (mod && ev.key.toLowerCase() === 'y' && !editing) { ev.preventDefault(); redo(); return; }
      if (ev.key === 'Escape') { if (editing) { stopEditing(); draw(); } else { sel = null; draw(); } return; }
      if (editing || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      const e = find(sel); if (!e) return;
      if (mod && ev.key.toLowerCase() === 'd') { ev.preventDefault(); duplicate(); }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); remove(); }
      else if (ev.key.startsWith('Arrow')) {
        ev.preventDefault(); const d = ev.shiftKey ? 2 : 0.5;
        if (ev.key === 'ArrowLeft') e.x -= d; if (ev.key === 'ArrowRight') e.x += d; if (ev.key === 'ArrowUp') e.y -= d; if (ev.key === 'ArrowDown') e.y += d;
        e.x = r2(e.x); e.y = r2(e.y); commit(); draw();
      } else if (ev.key === 'Enter' && e.kind === 'text') { ev.preventDefault(); editing = e.id; range = null; draw(); }
    }
    addEventListener('keydown', onKey);
    addEventListener('resize', fitStage);
    document.body.appendChild(modal);
    document.body.style.overflow = 'hidden';
    if (window.setTitle) setTitle('編輯設計 | NovaScreen 星耀視界');
    hist.length = 0; last = snap();
    requestAnimationFrame(() => { fitStage(); draw(); });
  };
})();
