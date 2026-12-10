/* NEXUS TRACE — เทียบเวลากล้อง (ยกจาก NEXUS: app.js เครื่องมือเทียบเวลา + v222 ถ่ายภาพเทียบเวลา — ถ้อยคำรายงานเหมือนเดิม)
   คำนวณในเครื่องทั้งหมด ภาพไม่ถูกส่งไปไหน · รายการที่ "เก็บไว้" บันทึกในตู้ข้อมูลเข้ารหัส เห็นทุกเครื่อง */
(() => {
'use strict';
const A = () => window.TRACE_APP;
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = v => String(v ?? '').trim();
const pad = n => String(n).padStart(2, '0');
// ---- รูปแบบเวลา (เหมือน NEXUS) ----
const hms = d => `${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
const thDate = d => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
const local = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const parse = v => { const d = new Date(v); return isNaN(d) ? null : d; };
const todayIso = () => local(new Date()).slice(0, 10);
const timeVal = d => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const fmtThai = d => (!d || isNaN(d)) ? '-' : new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'medium', hour12: false }).format(d);
const fmtTime = d => (!d || isNaN(d)) ? '-' : new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(d);
function dur(ms) { let s = Math.round(Math.abs(ms) / 1000); const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60;
  return [d && `${d} วัน`, h && `${h} ชั่วโมง`, m && `${m} นาที`, (s || (!d && !h && !m)) && `${s} วินาที`].filter(Boolean).join(' '); }
function formatDuration(ms) { const sign = ms < 0 ? '-' : '+'; const a = Math.abs(Math.round(ms / 1000)); const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), s = a % 60; const p = []; if (h) p.push(`${h} ชม.`); if (m || h) p.push(`${m} นาที`); p.push(`${s} วินาที`); return `${sign} ${p.join(' ')}`; }
function formatDrift(ms) { const tt = Math.max(0, Math.round(ms / 1000)); const d = Math.floor(tt / 86400), h = Math.floor((tt % 86400) / 3600), m = Math.floor((tt % 3600) / 60), s = tt % 60; const p = []; if (d) p.push(`${d} วัน`); if (h || d) p.push(`${h} ชม.`); if (m || h || d) p.push(`${m} นาที`); p.push(`${s} วินาที`); return p.join(' '); }
// diff = เวลาจริง − เวลากล้อง : บวก = กล้องช้ากว่า (ต้องบวกเพิ่ม)
function compareText(label, real, cam) {
  const diff = real - cam; const same = Math.abs(diff) < 1000;
  const camDate = real.toDateString() === cam.toDateString() ? '' : `วันที่ ${thDate(cam)} `;
  return `จากการตรวจสอบเทียบเวลากล้องวงจรปิด${label ? ` ${label}` : ''} เมื่อวันที่ ${thDate(real)} เวลาจริง ${hms(real)} น. กล้องวงจรปิดแสดง${camDate}เวลา ${hms(cam)} น. ` +
    (same ? 'เวลาของกล้องวงจรปิดตรงกับเวลาจริง' : `เวลาของกล้องวงจรปิด${diff > 0 ? 'ช้ากว่า' : 'เร็วกว่า'}เวลาจริง ${dur(diff)} ดังนั้นเวลาที่ปรากฏในกล้องวงจรปิดดังกล่าวต้อง${diff > 0 ? 'บวกเพิ่ม' : 'หักออก'} ${dur(diff)} จึงจะเป็นเวลาจริง`);
}
function convertText(real, cam, ev) { const diff = real - cam; const r = new Date(ev.getTime() + diff); return `เวลาตามกล้องวงจรปิด ${hms(ev)} น. ตรงกับเวลาจริง ${r.toDateString() !== ev.toDateString() ? `วันที่ ${thDate(r)} ` : ''}${hms(r)} น.`; }

const st = { ht: 'case', sel: new Set(), ce: '', img: null, url: '', sw: { running: false, startedAt: 0, elapsedMs: 0, laps: [] }, swTimer: 0 };
function render(v) {
  const now = new Date(), nowV = local(now), nowT = timeVal(now), today = todayIso();
  const KEYS = [['C', 'C'], ['⌫', 'bs'], ['ชม.', 'h'], ['นาที', 'm'], ['7'], ['8'], ['9'], ['วินาที', 's'], ['4'], ['5'], ['6'], ['+', '+'], ['1'], ['2'], ['3'], ['−', '-'], ['0'], [':', ':'], ['00'], ['=', '=']];
  v.innerHTML = `  <details class="tcard" id="hCard"><summary>🗂 ประวัติ (<span id="hCount">0</span>)</summary><div class="htabs"><button type="button" data-ht="case">📁 แฟ้มคดี</button><button type="button" data-ht="loose">📌 จุดที่เก็บไว้</button><button type="button" data-ht="all">ทั้งหมด</button></div><div id="hList"></div></details>
  <details class="tcard" id="calcCard"><summary>🧮 คำนวณเวลา (บวก / ลบ ชั่วโมง นาที วินาที)</summary><div class="calc">
   <div class="calc-d"><div id="cExpr" class="calc-e">0</div><div id="cOut" class="calc-o"></div></div>
   <div class="calc-k">${KEYS.map(([l, k]) => `<button type="button" data-k="${esc(k || l)}" class="${/^\d+$/.test(k || l) ? '' : k === '=' ? 'gold' : 'op'}">${esc(l)}</button>`).join('')}</div>
   <button type="button" class="calc-off" data-k="off" id="cOff"></button>
   <div class="row"><button type="button" data-k="copy">คัดลอกผล</button></div>
   <small class="muted">กดเลขแล้วกดหน่วย เช่น 1 ชม. 2 นาที 3 วินาที − 1 ชม. 1 นาที 1 วินาที · หรือกดแบบนาฬิกา 09:10:55 แล้ว − 1 นาที 2 วินาที = เวลาใหม่</small></div></details>

  <details class="tcard"><summary>🧰 เครื่องมือเวลาอื่น ๆ (บวกลบวันเวลา · จับเวลา · แปลงรูปแบบ)</summary><div>
  <h4 class="fw-h">➕ บวกลบเวลา</h4><div>
   <div class="grid2"><label>เวลาเริ่มต้น<input type="datetime-local" step="1" id="aBase" value="${nowV}"></label><label>จำนวน<input type="number" min="0" step="1" id="aAmt" value="10"></label>
    <label>หน่วย<select id="aUnit"><option value="1000">วินาที</option><option value="60000" selected>นาที</option><option value="3600000">ชั่วโมง</option><option value="86400000">วัน</option></select></label>
    <label>วิธีคำนวณ<select id="aMode"><option value="1">บวกเวลา</option><option value="-1">ลบเวลา</option></select></label></div>
   <div class="res" id="aRes"></div><div class="row"><button type="button" data-now="aBase">ใส่เวลาปัจจุบัน</button><button type="button" data-c="aCopy">คัดลอกผลบวกลบ</button></div>
  </div>

  <h4 class="fw-h">⏲️ จับเวลา</h4><div>
   <div class="stopwatch" id="swD">00:00:00</div>
   <div class="row"><button type="button" class="pri" data-sw="start">เริ่ม</button><button type="button" data-sw="pause">หยุด</button><button type="button" data-sw="lap">บันทึกรอบ</button><button type="button" data-sw="reset">ล้าง</button></div><div id="swL" class="muted"></div>
  </div>

  <h4 class="fw-h">🔤 แปลงรูปแบบเวลา</h4><div>
   <label>เวลาที่ต้องการแปลง<input type="datetime-local" step="1" id="fIn" value="${nowV}"></label><div class="res" id="fRes"></div>
   <div class="row"><button type="button" data-now="fIn">ใส่เวลาปัจจุบัน</button><button type="button" data-c="fCopy">คัดลอกผลแปลงเวลา</button></div>
  </div>

  </div></details>`;
  if (window.TRACE_FIELD) window.TRACE_FIELD.mount(v); // การ์ดใหม่ "เทียบเวลาหน้างาน" (field.js) — การ์ดเดิมไม่เปลี่ยน
  update(); hist(); calcShow();
  clearInterval(st.clock); st.clock = setInterval(() => { const el = $('#tNow'); if (!el) return clearInterval(st.clock); el.textContent = fmtThai(new Date()); }, 1000);
  v.oninput = v.onchange = e => { const sl = e.target.dataset && e.target.dataset.sel; if (sl) { if (e.target.checked) st.sel.add(sl); else st.sel.delete(sl); return selCount(); } if (e.target.id === 'pFile') return pickPhoto(e.target); update(); };
  v.onclick = onClick;
}
const val = id => parse($('#' + id)?.value);
function report() {
  const mode = $('#rMode').value;
  const onDate = id => { const m = ($('#' + id).value || '').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/); if (!m) return null; return parse(`${$('#rDate').value || todayIso()}T${pad(+m[1])}:${m[2]}:${pad(+(m[3] || 0))}`); };
  const real = mode === 'datetime' ? val('rRealDT') : onDate('rReal'), cam = mode === 'datetime' ? val('rCamDT') : onDate('rCam');
  if (!real || !cam) return { ok: false, message: 'กรุณาใส่เวลาจริงและเวลากล้องให้ครบ' };
  const delta = cam - real, abs = Math.abs(delta);
  const incDate = mode === 'datetime' && (real.toDateString() !== cam.toDateString() || abs >= 86400000);
  const drift = formatDrift(abs);
  const direction = delta > 0 ? `กล้องเร็วกว่าเวลามาตรฐาน ${drift}` : delta < 0 ? `กล้องช้ากว่าเวลามาตรฐาน ${drift}` : 'กล้องตรงกับเวลามาตรฐาน';
  const f = d => incDate ? fmtThai(d) : fmtTime(d);
  return { ok: true, real, cam, realText: f(real), camText: f(cam), direction, note: incDate ? 'เทียบเวลาข้ามวัน/เกิน 24 ชม. ให้ระบุวันที่ประกอบ' : '', extra: t($('#rNote').value) };
}
const reportCopy = r => ['เทียบเวลากล้อง', `เวลาจริง (มาตรฐาน): ${r.realText}`, `เวลากล้อง: ${r.camText}`, `ส่วนต่างเวลา: ${r.direction}`, r.extra ? `บันทึก: ${r.extra}` : '', r.note ? `หมายเหตุ: ${r.note}` : ''].filter(Boolean).join('\n');
function update() {
  if ($('#pRes')) { // การ์ดถ่ายภาพแบบเดิม (เอาออกแล้ว — คงโค้ดไว้กันพัง)
  const real = val('pReal'), cam = val('pCam'), ev = val('pEv'), label = t($('#pLabel')?.value);
  if (!real || !cam) { $('#pRes').textContent = 'กรอกเวลาจริงและเวลาที่ปรากฏบนหน้าจอกล้อง'; $('#pConv').textContent = ''; }
  else { const diff = real - cam; $('#pRes').innerHTML = `<b>${Math.abs(diff) < 1000 ? '✅ ตรงกับเวลาจริง' : diff > 0 ? `⏪ กล้องช้ากว่าเวลาจริง ${esc(dur(diff))}` : `⏩ กล้องเร็วกว่าเวลาจริง ${esc(dur(diff))}`}</b>\n${esc(compareText(label, real, cam))}`; $('#pConv').textContent = ev ? convertText(real, cam, ev) : ''; }
  }
  if ($('#rRes')) { const mode = $('#rMode').value; document.querySelectorAll('[data-rm]').forEach(el => { el.hidden = el.dataset.rm !== mode; });
  const r = report(); $('#rRes').textContent = r.ok ? reportCopy(r) : r.message; }
  const cr = val('cReal'), cs = val('cShown'), ct = val('cTarget');
  if ($('#cRes')) $('#cRes').textContent = cr && cs && ct ? (() => { const off = cr - cs, c = new Date(ct.getTime() + off); return `ส่วนต่างกล้อง: ${formatDuration(off)}\nเวลาบนกล้องที่แปลงแล้ว: ${fmtThai(c)}\nเวลาเฉพาะ: ${fmtTime(c)}`; })() : 'กรุณาใส่เวลาให้ครบ';
  // บวกลบ
  const ab = val('aBase'), amt = Number($('#aAmt').value || 0);
  $('#aRes').textContent = ab && isFinite(amt) ? (() => { const d = amt * +$('#aUnit').value * +$('#aMode').value, x = new Date(ab.getTime() + d); return `ผลลัพธ์: ${fmtThai(x)}\nเวลาเฉพาะ: ${fmtTime(x)}\nส่วนต่าง: ${formatDuration(d)}`; })() : 'กรุณาใส่เวลาและจำนวนให้ถูกต้อง';
  // รูปแบบ
  const fi = val('fIn'); $('#fRes').textContent = fi ? `รูปแบบไทย: ${fmtThai(fi)}\nISO: ${fi.toISOString()}\nวันที่: ${local(fi).slice(0, 10)}\nเวลา: ${fmtTime(fi)}\nUnix timestamp: ${Math.floor(fi / 1000)}` : 'กรุณาใส่เวลาที่ต้องการแปลง';
  if ($('#lRes')) { const dv = $('#lDate').value || todayIso();
  const evs = ($('#lIn').value || '').split(/\r?\n/).map(l => { const m = t(l).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(.*)$/); if (!m || +m[1] > 23 || +m[2] > 59 || +(m[3] || 0) > 59) return null; const d = parse(`${dv}T${pad(+m[1])}:${m[2]}:${pad(+(m[3] || 0))}`); return d ? { date: d, note: m[4].trim() } : null; }).filter(Boolean).sort((a, b) => a.date - b.date);
  $('#lRes').innerHTML = evs.length ? evs.slice(0, 60).map((e, i) => `<div><b>${esc(fmtTime(e.date))}</b><span>${esc(e.note || 'ไม่ระบุจุด')}</span><small>${esc(i ? formatDuration(e.date - evs[i - 1].date) : 'เริ่มต้น')}</small></div>`).join('') : '<span>ยังไม่มีรายการ Timeline ที่อ่านได้</span>'; }
  swShow();
}
// ประวัติ 3 แถบ: 📁 แฟ้มคดี (จัดกลุ่มตามแฟ้ม) · 📌 จุดที่เก็บไว้ (เลือกหลายจุด → ย้ายเข้าแฟ้ม) · ทั้งหมด
function hist() {
  if (!$('#hList')) return;
  const app = A(), all = app.timecmp(), F = window.TRACE_FIELD, cn = x => (x.kind === 'field' && F && F.caseOf ? F.caseOf(x) : '');
  const field = all.filter(x => x.kind === 'field'), loose = field.filter(x => !cn(x)), cases = new Map();
  for (const x of field) { const n = cn(x); if (n) { if (!cases.has(n)) cases.set(n, []); cases.get(n).push(x); } }
  st.sel = new Set([...st.sel].filter(id => loose.some(x => x.id === id)));
  $('#hCount').textContent = all.length;
  document.querySelectorAll('[data-ht]').forEach(b => b.classList.toggle('on', b.dataset.ht === st.ht));
  const when = x => { try { return new Date(x.real || x.at || x.createdAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return ''; } };
  const row = (x, sel) => { // แถวละจุด: ชื่อจุด → ผลเทียบเวลา → วันเวลา → ปุ่ม
    const L = String(x.text || '').split('\n').map(s => s.trim()).filter(Boolean), field = x.kind === 'field', cs = cn(x);
    const res = (L.find(l => /^⏰/.test(l)) || '').replace(/^⏰\s*:?\s*/, '') || (field ? '' : String(x.text || '').slice(0, 160));
    const nf = (x.finds || []).length;
    return `<div class="hist-row${sel ? ' sel' : ''}" data-hid="${esc(x.id)}">${sel ? `<label class="hsel"><input type="checkbox" data-sel="${esc(x.id)}"${st.sel.has(x.id) ? ' checked' : ''} aria-label="เลือกจุดนี้"></label>` : ''}<b>📍 ${esc(field ? (x.site || 'ไม่ระบุจุด') : (x.label || 'เทียบเวลากล้อง'))}</b>${res ? `<div>⏰ ${esc(res)}</div>` : ''}
      <small class="muted">${st.ht === 'all' ? (cs ? `📁 ${esc(cs)} · ` : field ? '📌 จุดที่เก็บไว้ · ' : 'รุ่นแรก · ') : ''}${nf ? `🎯 พบ ${nf} ภาพ · ` : ''}${x.by ? `โดย ${esc(x.by)} · ` : ''}${x.from === 'mobile' ? '📱' : '💻'} ${esc(when(x))}</small>
      <div class="acts">${field && F ? '<button type="button" data-h="open">เปิด</button>' : ''}<button type="button" data-h="copy">คัดลอกข้อความ</button><button type="button" class="ghost danger" data-h="del">ลบ</button></div></div>`; };
  const byReal = (a, b) => String(a.real || a.createdAt).localeCompare(String(b.real || b.createdAt));
  let h;
  if (st.ht === 'case') h = cases.size ? [...cases].map(([n, xs]) => `<details class="hcase" data-case="${esc(n)}"><summary>📁 <b>${esc(n)}</b> <small class="muted">${xs.length} จุด</small></summary>
      <div class="row"><button type="button" class="gold" data-hc="use">📷 จุดต่อไปเก็บเข้าแฟ้มนี้</button><button type="button" data-hc="csv">📊 Excel</button></div>${xs.slice().sort(byReal).map(x => row(x)).join('')}</details>`).join('')
    : '<p class="muted">ยังไม่มีแฟ้มคดี — ถ่ายภาพแล้วกด 📁 เก็บเข้าแฟ้มคดี</p>';
  else if (st.ht === 'loose') h = loose.length ? `<div class="hsel-bar"><button type="button" data-hs="today">เลือกทั้งวันนี้</button><button type="button" data-hs="all">เลือกทั้งหมด</button><button type="button" class="gold" data-hs="move" id="hMove">📁 ย้ายเข้าแฟ้มคดี</button></div>${loose.map(x => row(x, true)).join('')}`
    : '<p class="muted">ยังไม่มีจุดที่เก็บไว้ — กด 📌 เก็บจุดไว้ก่อน ตอนยังไม่รู้ว่าเป็นคดีไหน</p>';
  else h = all.length ? all.map(x => row(x)).join('') : '<p class="muted">ยังไม่มีรายการ</p>';
  $('#hList').innerHTML = h; selCount();
}
function selCount() { const b = $('#hMove'); if (!b) return; b.disabled = !st.sel.size; b.textContent = `📁 ย้ายเข้าแฟ้มคดี${st.sel.size ? ` (${st.sel.size} จุด)` : ''}`; }
// ---- เครื่องคำนวณเวลา: บวก/ลบ ชั่วโมง นาที วินาที · แบบนาฬิกา 09:10:55 ----
function calcEval(s) {
  s = t(s).replace(/−/g, '-'); if (!s) return null; const parts = s.match(/[+-]?[^+-]+/g) || []; let total = 0, clock = false, any = false;
  for (let i = 0; i < parts.length; i++) {
    let p = parts[i].trim(), sg = 1; if (p[0] === '+' || p[0] === '-') { sg = p[0] === '-' ? -1 : 1; p = p.slice(1).trim(); } if (!p) continue;
    let sec = 0, m;
    if ((m = p.match(/^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/))) { sec = +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0); if (!any && sg > 0) clock = true; }
    else { const re = /(\d+)\s*(ชม\.|นาที|วินาที)?/g; let ok = false; while ((m = re.exec(p))) { ok = true; sec += +m[1] * (m[2] === 'ชม.' ? 3600 : m[2] === 'นาที' ? 60 : 1); } if (!ok) return null; }
    total += sg * sec; any = true;
  }
  return any ? { total, clock } : null;
}
const hhmmss = sec => [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60].map(pad).join(':');
const clockOf = sec => hhmmss(((sec % 86400) + 86400) % 86400);
const durTok = sec => { const a = Math.abs(sec), h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), s = a % 60; const p = [h && `${h} ชม.`, m && `${m} นาที`, (s || (!h && !m)) && `${s} วินาที`].filter(Boolean).join(' '); return (sec < 0 ? '− ' : '') + p; };
const lastOff = () => { const x = A().timecmp().filter(y => y.kind === 'field').sort((p, q) => String(q.real || q.createdAt).localeCompare(String(p.real || p.createdAt)))[0]; return x ? (+x.offsetSec || 0) : null; };
function calcKey(k) {
  let s = st.ce; const endsNum = /\d$/.test(s), cur = s.split(/[+−]/).pop();
  if (k === 'C') s = '';
  else if (k === 'bs') s = s.replace(/(\s*[+−]\s*|\s*ชม\.|\s*นาที|\s*วินาที|.)$/, '');
  else if (/^\d+$/.test(k)) s += (/(ชม\.|นาที|วินาที)$/.test(s) ? ' ' : '') + k;
  else if (k === ':') { if (endsNum && (cur.match(/:/g) || []).length < 2 && !/(ชม\.|นาที|วินาที)/.test(cur)) s += ':'; }
  else if (k === 'h' || k === 'm' || k === 's') { if (endsNum && !/:/.test(cur)) s += ' ' + { h: 'ชม.', m: 'นาที', s: 'วินาที' }[k]; }
  else if (k === '+' || k === '-') { s = s.replace(/\s*[+−]\s*$/, ''); if (s || k === '-') s += ` ${k === '+' ? '+' : '−'} `; }
  else if (k === '=') { const r = calcEval(s); if (r) s = r.clock ? clockOf(r.total) : durTok(r.total); }
  else if (k === 'off') { const o = lastOff(); if (o === null) return A().toast('ยังไม่มีจุดที่เทียบเวลา'); s = s.replace(/\s*[+−]\s*$/, ''); s += ` ${o > 0 ? '−' : '+'} ${durTok(Math.abs(o))}`; }
  st.ce = s.replace(/^\s+/, ''); calcShow();
}
function calcShow() {
  const e = $('#cExpr'); if (!e) return; e.textContent = st.ce || '0'; const r = calcEval(st.ce), o = $('#cOut');
  o.innerHTML = !r ? '' : r.clock ? `= เวลา <b>${clockOf(r.total)} น.</b>${r.total < 0 ? ' (วันก่อนหน้า)' : r.total >= 86400 ? ' (วันถัดไป)' : ''}` : `= <b>${esc(durTok(r.total))}</b> <small class="muted">(${r.total < 0 ? '-' : ''}${hhmmss(Math.abs(r.total))})</small>`;
  const off = lastOff(), b = $('#cOff');
  if (b) b.textContent = `🎥 แปลงเวลากล้อง → เวลามาตรฐาน (จุดล่าสุด: ${off === null ? 'ยังไม่มี' : off === 0 ? 'กล้องตรงเวลา' : `กล้อง${off < 0 ? 'ช้า' : 'เร็ว'} ${durTok(Math.abs(off))}`})`;
}
async function pickPhoto(input) {
  const file = input.files && input.files[0]; if (!file) return;
  if (st.url) URL.revokeObjectURL(st.url); st.url = URL.createObjectURL(file); const img = new Image(); img.src = st.url; try { await img.decode(); } catch {} st.img = img;
  const prev = $('#pPrev'); prev.src = st.url; prev.hidden = false;
  const when = new Date(Math.abs(Date.now() - file.lastModified) < 5 * 60 * 1000 ? Date.now() : file.lastModified || Date.now());
  for (const id of ['pReal', 'pCam', 'pEv']) $('#' + id).value = local(when);
  $('#pInfo').textContent = `เวลาจริงนำมาจากเวลาถ่ายภาพ: ${thDate(when)} ${hms(when)} น. — แก้ไขได้หากไม่ถูกต้อง แล้วกรอกเวลาที่ปรากฏบนหน้าจอกล้อง`;
  $('#pCam').focus(); update();
}
async function stamped() {
  const real = val('pReal'), cam = val('pCam'); if (!real || !cam) return null; const label = t($('#pLabel').value);
  const img = st.img; const W = img ? Math.min(1600, img.naturalWidth) : 1200, H = img ? Math.round(img.naturalHeight * W / img.naturalWidth) : 0; const bar = Math.round(W * 0.2);
  const c = document.createElement('canvas'); c.width = W; c.height = H + bar; const x = c.getContext('2d'); x.fillStyle = '#0b1d3a'; x.fillRect(0, 0, W, c.height); if (img) x.drawImage(img, 0, 0, W, H);
  const k = W / 1200, F = '"Sarabun","Leelawadee UI","Tahoma",sans-serif'; x.fillStyle = '#d4a537'; x.fillRect(0, H, W, 6 * k);
  const diff = real - cam; const lines = [[`${label || 'เทียบเวลากล้องวงจรปิด'}`, '#f3d27a', `700 ${30 * k}px ${F}`], [`เวลาจริง ${thDate(real)} ${hms(real)} น.   |   เวลาบนหน้าจอกล้อง ${hms(cam)} น.`, '#ffffff', `600 ${32 * k}px ${F}`], [Math.abs(diff) < 1000 ? 'เวลากล้องตรงกับเวลาจริง' : `กล้อง${diff > 0 ? 'ช้ากว่า' : 'เร็วกว่า'}เวลาจริง ${dur(diff)}`, '#fde68a', `700 ${36 * k}px ${F}`]];
  let y = H + 52 * k; for (const [s, col, f] of lines) { x.fillStyle = col; x.font = f; x.fillText(s, 30 * k, y, W - 60 * k); y += bar / 3.4; }
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
}
const swEl = () => st.sw.elapsedMs + (st.sw.running ? Date.now() - st.sw.startedAt : 0);
const swFmt = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(pad).join(':'); };
function swShow() { const d = $('#swD'); if (!d) return; d.textContent = swFmt(swEl()); $('#swL').innerHTML = st.sw.laps.length ? st.sw.laps.map((l, i) => `รอบ ${i + 1}: ${swFmt(l)}`).join(' · ') : 'ยังไม่มีรอบที่บันทึก'; }
async function onClick(e) {
  const app = A();
  const now = e.target.closest('[data-now]'); if (now) { const el = $('#' + now.dataset.now); const d = new Date(); el.value = el.type === 'time' ? timeVal(d) : local(d); update(); return; }
  const sw = e.target.closest('[data-sw]'); if (sw) { const a = sw.dataset.sw, s = st.sw;
    if (a === 'start' && !s.running) { s.running = true; s.startedAt = Date.now(); clearInterval(st.swTimer); st.swTimer = setInterval(() => { if (!$('#swD')) return clearInterval(st.swTimer); swShow(); }, 250); }
    else if (a === 'pause' && s.running) { s.elapsedMs = swEl(); s.running = false; }
    else if (a === 'lap') s.laps = [...s.laps, swEl()].slice(-10);
    else if (a === 'reset') { st.sw = { running: false, startedAt: 0, elapsedMs: 0, laps: [] }; }
    swShow(); return; }
  const ck = e.target.closest('[data-k]'); if (ck) { if (ck.dataset.k === 'copy') { const o = $('#cOut'); return o && o.textContent ? app.copyText(o.textContent.replace(/^=\s*/, '').trim(), 'ผลคำนวณ') : app.toast('ยังไม่มีผล'); } return calcKey(ck.dataset.k); }
  const ht = e.target.closest('[data-ht]'); if (ht) { st.ht = ht.dataset.ht; return hist(); }
  const hs = e.target.closest('[data-hs]'); if (hs) { const TF = window.TRACE_FIELD, loose = app.timecmp().filter(x => x.kind === 'field' && !TF.caseOf(x));
    if (hs.dataset.hs === 'today') { const d = new Date().toDateString(); loose.filter(x => new Date(x.real || x.createdAt).toDateString() === d).forEach(x => st.sel.add(x.id)); return hist(); }
    if (hs.dataset.hs === 'all') { loose.forEach(x => st.sel.add(x.id)); return hist(); }
    if (hs.dataset.hs === 'move' && st.sel.size) { const ids = [...st.sel]; st.sel.clear(); hist(); return TF.moveMany(ids); } return; }
  const hc = e.target.closest('[data-hc]'); if (hc) { const n = hc.closest('[data-case]').dataset.case; return hc.dataset.hc === 'use' ? window.TRACE_FIELD.useCase(n) : window.TRACE_FIELD.exportCsv(n); }
  const h = e.target.closest('[data-h]'); if (h) { const id = h.closest('[data-hid]').dataset.hid; const x = app.timecmp().find(i => i.id === id); if (!x) return;
    if (h.dataset.h === 'copy') return app.copyText(x.text, 'ข้อความ');
    if (h.dataset.h === 'open') return window.TRACE_FIELD.load(x);
    if (h.dataset.h !== 'del' || !confirm(`ลบจุด "${x.site || x.label || 'ไม่ระบุจุด'}" ออกจากประวัติ?\n(ลบแล้วหายจากทุกเครื่อง)`)) return;
    try { app.delTimecmp(id); hist(); const TF = window.TRACE_FIELD; if (TF && TF.refreshTimeline) TF.refreshTimeline(TF.caseOf(x)).catch(() => {}); } catch { app.toast('ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้'); } return; }
  const c = e.target.closest('[data-c]'); if (!c) return; const k = c.dataset.c;
  if (k === 'now') return app.copyText(`เวลาปัจจุบัน: ${fmtThai(new Date())}`, 'เวลา');
  const real = val('pReal'), cam = val('pCam'), ev = val('pEv'), label = t($('#pLabel').value);
  if (k.startsWith('p') && (!real || !cam)) return app.toast('กรอกเวลาจริงและเวลาบนหน้าจอกล้องก่อน');
  if (k === 'pCopy') return app.copyText(compareText(label, real, cam), 'ข้อความรายงาน');
  if (k === 'pConvCopy' && ev) return app.copyText(convertText(real, cam, ev), 'เวลาจริง');
  if (k === 'pKeep') { try { app.addTimecmp({ label, real: local(real), cam: local(cam), text: compareText(label, real, cam) }); hist(); app.toast('บันทึกเข้ารายการแล้ว (เปิดดูได้ทุกเครื่อง)'); } catch { app.toast('ไม่มีอินเทอร์เน็ต ไม่สามารถบันทึกได้'); } return; }
  if (k === 'pImg') { const blob = await stamped(); if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `เทียบเวลากล้อง ${label || ''} ${real.getFullYear() + 543}-${pad(real.getMonth() + 1)}-${pad(real.getDate())} ${pad(real.getHours())}${pad(real.getMinutes())}.jpg`.replace(/\s+/g, ' ').replace(/[\\/:*?"<>|]/g, ' '); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return app.toast('บันทึกภาพแล้ว (โฟลเดอร์ Downloads)'); }
  if (k === 'rCopy') { const r = report(); return r.ok ? app.copyText(reportCopy(r), 'รายงาน') : app.toast(r.message); }
  const map = { cCopy: 'cRes', aCopy: 'aRes', fCopy: 'fRes', lCopy: 'lRes' };
  if (map[k]) return app.copyText($('#' + map[k]).innerText.trim(), '');
}
window.TRACE_TIME = { render, compareText, convertText, hist };
})();
