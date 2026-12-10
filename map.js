/* TRACE — แผนที่ในแอป (ไม่ใช้ไลบรารีภายนอก) ใช้ภาพแผนที่ OpenStreetMap
   ส่งออกไปเฉพาะคำขอภาพแผนที่ (เลขแผ่นภาพตามบริเวณที่ดู) — ข้อมูลกล้อง/รหัส ไม่ถูกส่งไปไหน วาดหมุดในเครื่องทั้งหมด
   ใช้: TRACE_MAP.show(กล่อง, [{lat,lng,label,sub,bad,n}], {center, onPick(i)})
   มือถือ: ในหน้า = นิ้วเดียวเลื่อนขึ้นลงเลื่อนหน้าจอ (ไม่ติดค้างบนแผนที่) · ปัดซ้ายขวา/สองนิ้ว = เลื่อน/ซูมแผนที่
           ปุ่ม ⛶ = เต็มจอ ลากได้ทุกทิศ · ลากแล้ววาดใหม่ตอนปล่อยนิ้ว (ไม่วาดทุกครั้งที่ขยับ → ไม่หน่วง) */
(() => {
'use strict';
const T = 256, MAXZ = 19, MINZ = 5;
const lon2x = (lng, z) => (lng + 180) / 360 * T * 2 ** z;
const x2lon = (x, z) => x / (T * 2 ** z) * 360 - 180;
const y2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / (T * 2 ** z); return 180 / Math.PI * Math.atan(Math.sinh(n)); };
const lat2y = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * T * 2 ** z; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fit(pts, w, h) {
  if (!pts.length) return { z: 11, cx: lon2x(100.53, 11), cy: lat2y(13.74, 11) };
  w = Math.max(w, 200); h = Math.max(h, 200);
  for (let z = pts.length > 1 ? 17 : 15; z >= MINZ; z--) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { const x = lon2x(p.lng, z), y = lat2y(p.lat, z); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 - x0 < w - Math.min(120, w * 0.2) && y1 - y0 < h - Math.min(100, h * 0.2)) return { z, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of pts) { a = Math.min(a, p.lng); b = Math.max(b, p.lng); c = Math.min(c, p.lat); d = Math.max(d, p.lat); }
  return { z: MINZ, cx: lon2x((a + b) / 2, MINZ), cy: lat2y((c + d) / 2, MINZ) }; // กว้างเกิน → ซูมต่ำสุด กึ่งกลางทุกจุด
}
let closeFull = null; // แผนที่เต็มจอที่เปิดอยู่ (มีได้ทีละอัน)
addEventListener('keydown', e => { if (e.key === 'Escape' && closeFull) closeFull(); });
function show(box, pts, opt = {}) {
  const wasFull = !!(opt.keepFull && closeFull && box.querySelector('.tmap.full')); // วาดใหม่ระหว่างเต็มจอ (เช่น ปักหมุด) = คงเต็มจอไว้
  if (closeFull) closeFull();
  box.innerHTML = `<div class="tmap"><div class="tmap-layer"><div class="tmap-tiles"></div><div class="tmap-pins"></div></div><div class="tmap-pop" hidden></div>
    <div class="tmap-ctl"><button type="button" data-z="1" title="ขยาย">＋</button><button type="button" data-z="-1" title="ย่อ">－</button><button type="button" data-z="fit" title="ดูทั้งหมด">⤢</button>${opt.onGps ? '<button type="button" data-z="gps" title="ตำแหน่งฉัน">◎</button>' : ''}<button type="button" data-z="full" title="เต็มจอ">⛶</button></div>
    <div class="tmap-attr">© ผู้ร่วมสร้าง OpenStreetMap</div><div class="tmap-hint">${opt.onTap ? esc(opt.tapHint || 'แตะแผนที่ = หากล้องใกล้จุดนั้น') + ' · ' : ''}ปัดซ้ายขวา = เลื่อนแผนที่ · ⛶ = เต็มจอ</div></div>`;
  const root = box.firstChild, layer = root.querySelector('.tmap-layer'), tiles = root.querySelector('.tmap-tiles'), pins = root.querySelector('.tmap-pins'), pop = root.querySelector('.tmap-pop'), fullBtn = root.querySelector('[data-z=full]');
  const W = () => root.clientWidth, H = () => root.clientHeight;
  const all = opt.fitPts ? [...opt.fitPts, ...(opt.center ? [opt.center] : [])] : opt.center ? [...pts, opt.center] : pts;
  const focusV = () => { const p = pts[opt.focus]; return { z: 16, cx: lon2x(p.lng, 16), cy: lat2y(p.lat, 16) }; };
  let v = opt.view ? { ...opt.view } : opt.focus != null && pts[opt.focus] ? focusV() : fit(all, W(), H()), lastWH = '';
  const draw = () => {
    if (!root.isConnected) return;
    const w = W(), h = H(); if (!w || !h) return;
    const n = 2 ** v.z, x0 = Math.round(v.cx - w / 2), y0 = Math.round(v.cy - h / 2);
    let html = '';
    for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + w) / T); tx++) for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + h) / T); ty++) {
      if (ty < 0 || ty >= n) continue; const wx = ((tx % n) + n) % n;
      html += `<img alt="" draggable="false" referrerpolicy="origin" src="https://tile.openstreetmap.org/${v.z}/${wx}/${ty}.png" style="left:${tx * T - x0}px;top:${ty * T - y0}px">`;
    }
    let ph = ''; const vis = [];
    const ci = opt.circle, cx0 = ci ? lon2x(ci.lng, v.z) - x0 : 0, cy0 = ci ? lat2y(ci.lat, v.z) - y0 : 0, crp = ci ? ci.r / (156543.03 * Math.cos(ci.lat * Math.PI / 180) / 2 ** v.z) : 0;
    const far = (x, y) => ci && Math.hypot(x - cx0, y - cy0) > crp + 2 ? ' far' : ''; // นอกวงระยะ = จางลง
    pts.forEach((p, i) => { const x = lon2x(p.lng, v.z) - x0, y = lat2y(p.lat, v.z) - y0; if (x < -20 || y < -20 || x > w + 20 || y > h + 20) return; vis.push([i, x, y]); });
    const pin = (i, x, y) => { const p = pts[i]; return `<button type="button" class="tmap-pin${far(x, y)}${p.bad ? ' bad' : ''}${p.cls ? ' ' + p.cls : ''}${i === opt.focus ? ' focus' : ''}" data-i="${i}" style="left:${x}px;top:${y}px" title="${esc(p.label)}">${p.txt ? esc(p.txt) : p.n > 1 ? p.n : ''}</button>`; };
    if (vis.length <= 250 || v.z >= 15) vis.forEach(a => { ph += pin(...a); });
    else { // หมุดเยอะ (ซูมออก) → รวมเป็นวงตัวเลข แตะ = ซูมเข้า · หมุดที่เลือกไว้แสดงเสมอ
      const C = 52, cells = new Map();
      for (const a of vis) { if (a[0] === opt.focus) { ph += pin(...a); continue; } const k = Math.floor(a[1] / C) + ':' + Math.floor(a[2] / C); const c = cells.get(k); if (c) { c.n++; c.x += a[1]; c.y += a[2]; c.cls = c.cls || pts[a[0]].cls; } else cells.set(k, { n: 1, x: a[1], y: a[2], i: a[0], cls: pts[a[0]].cls }); }
      for (const c of cells.values()) ph += c.n === 1 ? pin(c.i, c.x, c.y) : `<button type="button" class="tmap-clu${c.cls ? ' ' + c.cls : ''}${far(c.x / c.n, c.y / c.n)}" data-cx="${(c.x / c.n).toFixed(0)}" data-cy="${(c.y / c.n).toFixed(0)}" style="left:${c.x / c.n}px;top:${c.y / c.n}px" title="${c.n} จุด — แตะเพื่อซูม">${c.n > 999 ? '999+' : c.n}</button>`;
    }
    if (opt.circle) { const c = opt.circle, rp = c.r / (156543.03 * Math.cos(c.lat * Math.PI / 180) / 2 ** v.z); if (rp > 6 && rp < 6000) ph = `<span class="tmap-circle" style="left:${lon2x(c.lng, v.z) - x0}px;top:${lat2y(c.lat, v.z) - y0}px;width:${rp * 2}px;height:${rp * 2}px"></span>` + ph; } // วงรัศมีที่เลือก
    if (opt.line && opt.line.length > 1) ph = `<svg class="tmap-line" width="${w}" height="${h}" style="left:0;top:0"><polyline points="${opt.line.map(p => `(${(lon2x(p.lng, v.z) - x0).toFixed(1)},${(lat2y(p.lat, v.z) - y0).toFixed(1)}`).join(' ').replace(/[()]/g, '')}"/></svg>` + ph; // เส้นทาง/เส้นตรงระหว่างหมุด
    if (opt.center) { const c = opt.center; ph += `<span class="tmap-here" style="left:${lon2x(c.lng, v.z) - x0}px;top:${lat2y(c.lat, v.z) - y0}px" title="จุดที่ค้น"></span>`; }
    layer.style.transform = ''; tiles.innerHTML = html; pins.innerHTML = ph;
    if (opt.onView) opt.onView({ ...v }); // จำมุมมองไว้ วาดใหม่แล้วแผนที่ไม่กระโดด
  };
  const zoom = (d, ax = W() / 2, ay = H() / 2) => {
    const z = Math.max(MINZ, Math.min(MAXZ, v.z + d)); if (z === v.z) return;
    const k = 2 ** (z - v.z), wx = v.cx - W() / 2 + ax, wy = v.cy - H() / 2 + ay;
    v = { z, cx: wx * k - ax + W() / 2, cy: wy * k - ay + H() / 2 }; pop.hidden = true; draw();
  };
  // เต็มจอ: ย้ายกรอบแผนที่ไปลอยทับทั้งหน้า (ไม่ใช้ Fullscreen API เพราะ iPhone ไม่รองรับ)
  const setFull = on => {
    root.classList.toggle('full', on); document.documentElement.classList.toggle('tmap-lock', on);
    fullBtn.textContent = on ? '✕' : '⛶'; fullBtn.title = on ? 'ปิดเต็มจอ' : 'เต็มจอ';
    closeFull = on ? () => setFull(false) : null; pop.hidden = true;
    requestAnimationFrame(draw);
  };
  root.querySelector('.tmap-ctl').addEventListener('click', e => {
    const b = e.target.closest('[data-z]'); if (!b) return; e.stopPropagation();
    if (b.dataset.z === 'gps') return opt.onGps();
    if (b.dataset.z === 'fit') { v = fit(all, W(), H()); pop.hidden = true; draw(); }
    else if (b.dataset.z === 'full') setFull(!root.classList.contains('full'));
    else zoom(+b.dataset.z);
  });
  root.addEventListener('wheel', e => { e.preventDefault(); const r = root.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  // ลาก: ระหว่างลากแค่เลื่อนภาพ (transform) แล้ววาดจริงตอนปล่อย · สองนิ้ว = ซูม
  const ptrs = new Map(); let pinch = 0, moved = false, ox = 0, oy = 0;
  const finishDrag = () => { if (ox || oy) { v.cx -= ox; v.cy -= oy; ox = oy = 0; draw(); } };
  root.addEventListener('pointerdown', e => {
    if (e.target.closest('.tmap-ctl,.tmap-pop')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) moved = false;
  });
  root.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size >= 2) {
      p.x = e.clientX; p.y = e.clientY; const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (!pinch) pinch = d; else if (Math.abs(d - pinch) > 50) { finishDrag(); zoom(d > pinch ? 1 : -1); pinch = d; }
      moved = true; return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    moved = true; ox += dx; oy += dy; layer.style.transform = `translate(${ox}px,${oy}px)`;
  });
  const up = e => { if (!ptrs.delete(e.pointerId)) return; if (ptrs.size < 2) pinch = 0; if (!ptrs.size) finishDrag(); };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', up);
  root.addEventListener('click', e => {
    if (e.target.closest('.tmap-ctl,.tmap-pop')) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    let b = hit && hit.closest ? hit.closest('.tmap-pin') : null; // ลากแล้วปล่อย: คลิกอาจไปที่กรอบแผนที่ → หาหมุดจากตำแหน่งนิ้วเอง
    if (!b && !moved) { const r = root.getBoundingClientRect(), tx = e.clientX - r.left, ty = e.clientY - r.top; let best = 26; // นิ้วแตะพลาดหมุดเล็กน้อย → นับเป็นแตะหมุด
      for (const el of pins.querySelectorAll('.tmap-pin,.tmap-clu')) { const d = Math.hypot(parseFloat(el.style.left) - tx, parseFloat(el.style.top) - ty); if (d < best) { best = d; b = el; } }
      if (b && b.classList.contains('tmap-clu')) return zoom(2, +b.dataset.cx, +b.dataset.cy); }
    if (moved) return;
    const cl = hit && hit.closest ? hit.closest('.tmap-clu') : null;
    if (cl && root.contains(cl)) return zoom(2, +cl.dataset.cx, +cl.dataset.cy);
    if (!b || !root.contains(b)) {
      if (!pop.hidden) { pop.hidden = true; return; }
      if (opt.onTap && e.isTrusted) { const r = root.getBoundingClientRect(), wx = v.cx - W() / 2 + e.clientX - r.left, wy = v.cy - H() / 2 + e.clientY - r.top; opt.onTap({ lat: +y2lat(wy, v.z).toFixed(6), lng: +x2lon(wx, v.z).toFixed(6) }); }
      return;
    }
    const i = +b.dataset.i, p = pts[i]; if (!p) return; pop.hidden = true;
    const c0 = opt.center, km = c0 ? 6371000 * 2 * Math.asin(Math.sqrt(Math.sin((p.lat - c0.lat) * Math.PI / 360) ** 2 + Math.cos(c0.lat * Math.PI / 180) * Math.cos(p.lat * Math.PI / 180) * Math.sin((p.lng - c0.lng) * Math.PI / 360) ** 2)) : null;
    const dTxt = km == null ? '' : km < 1000 ? Math.round(km) + ' ม.' : (km / 1000).toFixed(km < 10000 ? 2 : 1) + ' กม.';
    const lg = !p.login ? '' : !p.login.length ? '<div class="tmap-login"><small>🔐 ยังไม่มีรหัสเข้าระบบของสถานีนี้</small></div>'
      : p.login.map((l, j) => `<div class="tmap-login"><small class="tmap-who">🔐 ${esc(p.login.length > 1 ? l.who : 'รหัสเข้าระบบ')}</small><div><small>อีเมล</small><code>${esc(l.user || '—')}</code>${l.user ? `<button type="button" data-act="lu" data-j="${j}">📋</button>` : ''}</div><div><small>รหัสผ่าน</small><code data-lpw="${j}">${l.pw ? '••••••' : '—'}</code>${l.pw ? `<button type="button" data-act="ls" data-j="${j}">👁</button><button type="button" data-act="lp" data-j="${j}">📋</button>` : ''}</div></div>`).join('');
    pop.innerHTML = `${p.code ? `<div class="tmap-code"><small>${esc(p.codeK || 'รหัสกล้อง')}</small><code>${esc(p.code)}</code><button type="button" data-act="copy">📋 คัดลอก</button></div>` : ''}${lg}<b>${esc(p.label)}</b>${p.sub ? `<br><small>${esc(p.sub)}</small>` : ''}${dTxt ? `<br><small>ห่างจากจุดที่ค้น ${dTxt}</small>` : ''}<div class="acts"><button type="button" data-act="gmap">🗺️ Google Maps</button><button type="button" data-act="dir">🧭 นำทาง</button>${opt.onPick ? `<button type="button" data-act="pick">${esc(opt.pickLabel || 'รายละเอียด')}</button>` : ''}</div>`;
    pop.hidden = false; const half = Math.min(pop.offsetWidth, W() - 8) / 2, px = parseFloat(b.style.left), py = parseFloat(b.style.top); // ป้ายไม่ล้นขอบแผนที่
    pop.style.left = Math.max(half + 4, Math.min(W() - half - 4, px)) + 'px'; pop.style.top = Math.max(pop.offsetHeight + 18, py) + 'px';
    pop.onclick = ev => {
      const a = ev.target.closest('[data-act]'); if (!a) return;
      if (a.dataset.act === 'dir') window.open(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`, '_blank', 'noopener');
      if (a.dataset.act === 'gmap') window.open(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`, '_blank', 'noopener');
      if (a.dataset.act === 'copy') { if (opt.onCopy) opt.onCopy(p.code, p.codeK); else if (navigator.clipboard) navigator.clipboard.writeText(p.code); }
      const l = (p.login || [])[+a.dataset.j];
      if (l && a.dataset.act === 'lu') { if (opt.onCopy) opt.onCopy(l.user, 'อีเมล'); }
      if (l && a.dataset.act === 'lp') { if (opt.onCopyPw) opt.onCopyPw(l.pw); else if (opt.onCopy) opt.onCopy(l.pw, 'รหัสผ่าน'); }
      if (l && a.dataset.act === 'ls') { const c = pop.querySelector(`[data-lpw="${a.dataset.j}"]`); if (c) { const on = a.textContent === '🙈'; c.textContent = on ? '••••••' : l.pw; a.textContent = on ? '👁' : '🙈'; } }
      if (a.dataset.act === 'pick') { if (closeFull) closeFull(); opt.onPick(i); }
    };
  });
  // วาดใหม่เมื่อขนาดเปลี่ยนจริง (หมุนจอ/เต็มจอ) · กรอบถูกลบออกจากหน้า → เลิกติดตาม
  const ro = new ResizeObserver(() => { if (!root.isConnected) { ro.disconnect(); if (root.classList.contains('full')) setFull(false); return; } const k = W() + 'x' + H(); if (k !== lastWH) { lastWH = k; draw(); } });
  ro.observe(root);
  draw(); if (wasFull) setFull(true);
  if (opt.focus != null && pts[opt.focus]) requestAnimationFrame(() => { const b = pins.querySelector(`[data-i="${opt.focus}"]`); if (b) { const r = b.getBoundingClientRect(); root.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); } });
}
window.TRACE_MAP = { show, close: () => { if (closeFull) closeFull(); } };
})();
