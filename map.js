/* TRACE — แผนที่ในแอป (ไม่ใช้ไลบรารีภายนอก) ใช้ภาพแผนที่ OpenStreetMap
   ส่งออกไปเฉพาะคำขอภาพแผนที่ (เลขแผ่นภาพตามบริเวณที่ดู) — ข้อมูลกล้อง/รหัส ไม่ถูกส่งไปไหน วาดหมุดในเครื่องทั้งหมด
   ใช้: TRACE_MAP.show(กล่อง, [{lat,lng,label,sub,bad}], {center, onPick(i)}) */
(() => {
'use strict';
const T = 256, MAXZ = 19, MINZ = 5;
const lon2x = (lng, z) => (lng + 180) / 360 * T * 2 ** z;
const lat2y = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * T * 2 ** z; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fit(pts, w, h) {
  if (!pts.length) return { z: 11, cx: lon2x(100.53, 11), cy: lat2y(13.74, 11) };
  for (let z = pts.length > 1 ? 17 : 15; z >= MINZ; z--) {
    const xs = pts.map(p => lon2x(p.lng, z)), ys = pts.map(p => lat2y(p.lat, z));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < w - 120 && y1 - y0 < h - 100) return { z, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  return { z: MINZ, cx: lon2x(pts[0].lng, MINZ), cy: lat2y(pts[0].lat, MINZ) };
}
function show(box, pts, opt = {}) {
  box.innerHTML = `<div class="tmap"><div class="tmap-tiles"></div><div class="tmap-pins"></div><div class="tmap-pop" hidden></div>
    <div class="tmap-ctl"><button type="button" data-z="1" title="ขยาย">＋</button><button type="button" data-z="-1" title="ย่อ">－</button><button type="button" data-z="fit" title="ดูทั้งหมด">⤢</button></div>
    <div class="tmap-attr">© ผู้ร่วมสร้าง OpenStreetMap</div></div>`;
  const root = box.firstChild, tiles = root.querySelector('.tmap-tiles'), pins = root.querySelector('.tmap-pins'), pop = root.querySelector('.tmap-pop');
  const W = () => root.clientWidth, H = () => root.clientHeight;
  const all = opt.center ? [...pts, opt.center] : pts;
  let v = fit(all, W(), H());
  const draw = () => {
    const w = W(), h = H(), n = 2 ** v.z, x0 = v.cx - w / 2, y0 = v.cy - h / 2;
    let html = '';
    for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + w) / T); tx++) for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + h) / T); ty++) {
      if (ty < 0 || ty >= n) continue; const wx = ((tx % n) + n) % n;
      html += `<img alt="" draggable="false" referrerpolicy="origin" src="https://tile.openstreetmap.org/${v.z}/${wx}/${ty}.png" style="left:${tx * T - x0}px;top:${ty * T - y0}px">`;
    }
    tiles.innerHTML = html;
    let ph = '';
    pts.forEach((p, i) => { const x = lon2x(p.lng, v.z) - x0, y = lat2y(p.lat, v.z) - y0; if (x < -20 || y < -20 || x > w + 20 || y > h + 20) return; ph += `<button type="button" class="tmap-pin${p.bad ? ' bad' : ''}" data-i="${i}" style="left:${x}px;top:${y}px" title="${esc(p.label)}">${p.n > 1 ? p.n : ''}</button>`; });
    if (opt.center) { const c = opt.center; ph += `<span class="tmap-here" style="left:${lon2x(c.lng, v.z) - x0}px;top:${lat2y(c.lat, v.z) - y0}px" title="จุดที่ค้น"></span>`; }
    pins.innerHTML = ph;
  };
  const zoom = (d, ax = W() / 2, ay = H() / 2) => {
    const z = Math.max(MINZ, Math.min(MAXZ, v.z + d)); if (z === v.z) return;
    const k = 2 ** (z - v.z), wx = v.cx - W() / 2 + ax, wy = v.cy - H() / 2 + ay;
    v = { z, cx: wx * k - ax + W() / 2, cy: wy * k - ay + H() / 2 }; pop.hidden = true; draw();
  };
  root.querySelector('.tmap-ctl').onclick = e => { const b = e.target.closest('[data-z]'); if (!b) return; if (b.dataset.z === 'fit') { v = fit(all, W(), H()); pop.hidden = true; draw(); } else zoom(+b.dataset.z); };
  root.addEventListener('wheel', e => { e.preventDefault(); const r = root.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  // ลาก (เมาส์/นิ้ว) · บีบสองนิ้ว = ซูม
  const ptrs = new Map(); let pinch = 0, moved = false;
  root.addEventListener('pointerdown', e => { if (e.target.closest('.tmap-ctl,.tmap-pop')) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false; try { root.setPointerCapture(e.pointerId); } catch {} });
  root.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; p.x = e.clientX; p.y = e.clientY; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch && Math.abs(d - pinch) > 40) { zoom(d > pinch ? 1 : -1); pinch = d; } else if (!pinch) pinch = d; moved = true; return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    p.x = e.clientX; p.y = e.clientY; v.cx -= dx; v.cy -= dy; draw();
  });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('click', e => {
    const hit = document.elementFromPoint(e.clientX, e.clientY) || e.target, b = hit.closest('.tmap-pin'); // ลากแล้วปล่อย: เบราว์เซอร์ส่งคลิกไปที่กรอบแผนที่ → หาหมุดจากตำแหน่งเอง if (!b || moved) { if (!hit.closest('.tmap-pop')) pop.hidden = true; return; }
    const i = +b.dataset.i, p = pts[i];
    pop.innerHTML = `<b>${esc(p.label)}</b>${p.sub ? `<br><small>${esc(p.sub)}</small>` : ''}<div class="acts"><button type="button" data-act="gmap">🗺️ Google Maps</button>${opt.onPick ? '<button type="button" data-act="pick">รายละเอียด</button>' : ''}</div>`;
    pop.style.left = b.style.left; pop.style.top = b.style.top; pop.hidden = false;
    pop.onclick = ev => { const a = ev.target.closest('[data-act]'); if (!a) return; if (a.dataset.act === 'gmap') window.open(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`, '_blank', 'noopener'); if (a.dataset.act === 'pick') opt.onPick(i); };
  });
  new ResizeObserver(() => draw()).observe(root);
  draw();
}
window.TRACE_MAP = { show };
})();
