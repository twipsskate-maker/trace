/* TRACE — เทียบเวลาหน้างาน (รุ่น 2 : ใช้แอปกล้องของเครื่อง · ภาพที่พบหลายภาพ · แฟ้มคดี)
   ลำดับ: แฟ้มคดี (หรือเทียบเฉย ๆ = รายการรวม ไม่ผูกคดี) → จุดกล้อง → ถ่ายหน้าจอกล้อง → เวลาจริง/เวลากล้อง → ผล
   ตัวช่วยหาภาพ (เวลาจริง → เวลาบนกล้อง) ไม่บันทึก · ภาพที่พบ: ใส่เวลาบนกล้อง → คืนเป็นเวลาจริง (ส่วนนี้บันทึกเข้าแฟ้ม)
   แฟ้มผูกโฟลเดอร์คดี (OneDrive) → กดบันทึก: ภาพเปล่าลง ภาพกล้อง\ ภาพสแตมป์ลง ภาพส่งไลน์\ ชื่อไฟล์ขึ้นต้นด้วยวันเวลาจริง + ไฟล์ "ไทม์ไลน์จาก TRACE.xlsx" */
(() => {
'use strict';
const A = () => window.TRACE_APP;
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = v => String(v ?? '').trim();
const pad = n => String(n).padStart(2, '0');
const hms = d => `${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
const thShort = d => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
const thLong = d => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
const inp = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear() + 543} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const sameDay = (a, b) => a.toDateString() === b.toDateString();
function dur(ms) { let s = Math.round(Math.abs(ms) / 1000); const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60;
  return [d && `${d} วัน`, h && `${h} ชั่วโมง`, m && `${m} นาที`, (s || (!d && !h && !m)) && `${s} วินาที`].filter(Boolean).join(' '); }
// วันเวลาแบบที่พิมพ์: 04/12/2569 19:50:35 · 4-12-26 19.50 · ปี พ.ศ./ค.ศ. ได้ทั้งคู่ · พิมพ์แค่เวลาได้ (ใช้วันที่ของ base)
function parseTh(s, base) {
  s = t(s).replace(/\s+น\.?$/, ''); if (!s) return null;
  let m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/) || s.match(/^(\d{1,2})\.(\d{2})(?:\.(\d{2}))?$/);
  if (m) { if (!base) return null; const d = new Date(base); d.setHours(+m[1], +m[2], +(m[3] || 0), 0); return +m[1] < 24 && +m[2] < 60 ? d : null; }
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})[\sT,]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/); if (!m) return null;
  let y = +m[3]; if (y < 100) y = y >= 50 ? 2500 + y : 2000 + y; if (y > 2400) y -= 543;
  const d = new Date(y, +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0));
  return d.getDate() === +m[1] && d.getMonth() === +m[2] - 1 && +m[4] < 24 && +m[5] < 60 ? d : null;
}
// ---- สถานะ (คงไว้แม้หน้าวาดใหม่ตอนซิงก์) ----
// inc = ชื่อแฟ้มคดี (ใช้เป็นหัวรายงาน LINE ด้วย) · ว่าง = เทียบเฉย ๆ (บันทึกได้ เก็บในรายการรวม)
const F = { mode: '', inc: '', ev: '', site: '', map: '', lat: '', lng: '', srv: '', cam: '', real: '', camT: '', tol: '5', want: '', insp: localStorage.getItem('tr-insp') || '', unit: localStorage.getItem('tr-unit') || 'กก.สส.3 บก.สส.ภ.1',
  photo: null, photoUrl: '', photoNote: '', photoPid: '', cmp: { raw: '', rawUp: false, stamp: '' }, finds: [], open: -1, shape: localStorage.getItem('tr-shape') || 'oval', savedId: '', savedMsg: '', dirty: false, newCases: [], pick: null };
const FIELDS = { fwEv: 'ev', fwSite: 'site', fwMap: 'map', fwSrv: 'srv', fwCam: 'cam', fwTol: 'tol', fwInsp: 'insp', fwUnit: 'unit',
  fwRealD: 'realD', fwRealT: 'realT', fwCamD: 'camD', fwCamTm: 'camTm', fwWantD: 'wantD', fwWantT: 'wantT' };
// วันเวลาแยก 2 ช่อง (วันที่ / เวลา) — มือถือขึ้นแป้นตัวเลข ไม่มี / : ระบบเติมให้เองตอนพิมพ์
const PARTS = { real: ['realD', 'realT'], camT: ['camD', 'camTm'], want: ['wantD', 'wantT'] };
const PART_OF = {}; for (const [k, [a, b]] of Object.entries(PARTS)) { PART_OF[a] = [k, 'd']; PART_OF[b] = [k, 't']; F[a] = ''; F[b] = ''; }
function compose(k) { const [a, b] = PARTS[k]; F[k] = [t(F[a]), t(F[b])].filter(Boolean).join(' '); }
function setDT(k, s) { const [a, b] = PARTS[k], p = t(s).split(/\s+/).filter(Boolean); F[a] = p.length > 1 ? p[0] : ''; F[b] = p.length > 1 ? p[1] : (p[0] || ''); compose(k); }
function maskD(v) { if (!/^\d+$/.test(v) && !/^\d{2}\/(\d{0,3}|\d{2}\/\d{0,5})$/.test(v)) return v; const d = v.replace(/\D/g, '').slice(0, 8); return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; }
function maskT(v) { if (!/^\d+$/.test(v) && !/^\d{2}:(\d{0,3}|\d{2}:\d{0,3})$/.test(v)) return v; const d = v.replace(/\D/g, '').slice(0, 6); return d.length > 4 ? `${d.slice(0, 2)}:${d.slice(2, 4)}:${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d; }
// ภาพที่พบ 1 ภาพ = { desc, d, tm (วัน/เวลาบนกล้องตอนพบ), photo, url, box, tag }
// pid = ภาพเข้ารหัสใน TRACE (แฟ้มที่ไม่ผูกโฟลเดอร์) · raw/stamp = ชื่อไฟล์ในโฟลเดอร์คดี (ภาพกล้อง / ภาพส่งไลน์) · rawUp = ภาพที่ถืออยู่ขึ้นโฟลเดอร์แล้ว
const newFind = o => ({ desc: '', d: '', tm: '', photo: null, url: '', box: null, tag: '', pid: '', raw: '', rawUp: false, stamp: '', ...o });
let emblem = null; (() => { const i = new Image(); i.onload = () => { emblem = i; }; i.src = 'assets/emblem.jpg'; })();

function calc() {
  const real = parseTh(F.real), cam = parseTh(F.camT, real || new Date());
  if (!real || !cam) return null;
  if (/^\d{1,2}[:.]\d{2}([:.]\d{2})?(\s*น\.?)?$/.test(t(F.camT))) { // พิมพ์แค่เวลา → ใช้วันที่ใกล้เวลาจริงที่สุด (ข้ามเที่ยงคืนได้)
    if (cam - real > 43200000) cam.setDate(cam.getDate() - 1); else if (real - cam > 43200000) cam.setDate(cam.getDate() + 1); }
  const diff = cam - real; // + = กล้องเร็ว, − = กล้องช้า (offset = เวลาบนภาพ − เวลาจริง)
  const same = Math.abs(diff) < 1000;
  const res = same ? 'กล้องตรงกับเวลาจริง' : `กล้อง${diff < 0 ? 'ช้ากว่า' : 'เร็วกว่า'}เวลาจริง ${dur(diff)}`;
  const tol = +F.tol || 0;
  return { real, cam, diff, same, res, sign: same ? '' : diff < 0 ? '−' : '+', tol };
}
const fDate = f => { if (t(f.d)) return t(f.d); for (let j = F.finds.indexOf(f) - 1; j >= 0; j--) if (t(F.finds[j].d)) return t(F.finds[j].d); return ''; }; // ไม่ใส่วันที่ = ใช้วันที่ของภาพก่อนหน้า (วันเกิดเหตุเดียวกัน)
const fCamStr = f => t(f.tm) ? [fDate(f), t(f.tm)].filter(Boolean).join(' ') : t(f.d);
function evTimes(c, f) { // เวลาของภาพที่พบ: ใส่เวลาบนกล้องตอนพบ → คืนเป็นเวลาจริง · ไม่ใส่ = ใช้เวลาที่เทียบ
  const fc = f ? parseTh(fCamStr(f), c.cam) : null;
  return fc ? { cam: fc, real: new Date(fc.getTime() - c.diff), found: true } : { cam: c.cam, real: c.real, found: false };
}
const usedFinds = c => F.finds.filter(f => t(f.desc) || (c && evTimes(c, f).found));
const siteLine = () => [t(F.site) ? `กล้อง ${t(F.site)}` : 'กล้อง', t(F.srv), t(F.cam)].filter(Boolean).join(' · ');
// หัวรายงาน = ช่อง "เหตุ" · ไม่ใส่ = ชื่อแฟ้มคดี (ตัดวันที่ ปป-ดด-วว หน้าชื่อโฟลเดอร์ออก)
const mapUrl = () => /^https?:\/\//i.test(t(F.map)) ? t(F.map) : F.lat && F.lng ? `https://maps.google.com/?q=${F.lat},${F.lng}` : '';
const evTitle = () => (t(F.ev) || t(F.inc).replace(/^\d{2}-\d{2}-\d{2}\s+/, '')).replace(/^เหตุ\s*:?\s*/, '');
// แบบรายงาน LINE ของโต้ — บรรทัดสั้น ไม่ตกบรรทัดบน iPhone (เวลาที่พบ 1 บรรทัด รายละเอียดขึ้นบรรทัดใหม่)
function lineText(c) {
  const fs = usedFinds(c), head = evTitle() ? `เหตุ: ${evTitle()}` : '';
  const tl = (lab, d) => `${lab}\n     ${thShort(d)} เวลา ${hms(d)} น.`; // หัวข้อ 1 บรรทัด วันเวลา 1 บรรทัด — จอ iPhone ไม่ตัดกลางวันเวลา
  if (fs.length <= 1) { const f = fs[0], e = evTimes(c, f);
    return [head, `📍 จุด : ${siteLine()}`, mapUrl() && `🗺️ แผนที่ : ${mapUrl()}`, tl('🕗 เวลากล้อง', e.cam), tl('🕗 เวลามาตรฐาน', e.real), `⏰ : ${c.res}`,
      f && t(f.desc) ? `🔍 : จากการตรวจสอบภาพจากกล้องวงจรปิด พบ ${t(f.desc)}` : ''].filter(Boolean).join('\n'); }
  return [head, `📍 จุด : ${siteLine()}`, mapUrl() && `🗺️ แผนที่ : ${mapUrl()}`, tl('🕗 เวลากล้อง', c.cam), tl('🕗 เวลามาตรฐาน', c.real), `⏰ : ${c.res}`, '🔍 : จากการตรวจสอบภาพจากกล้องวงจรปิด พบ',
    ...fs.map((f, i) => { const e = evTimes(c, f); return [`${i + 1}) ${e.found ? `${thShort(e.real)} เวลา ${hms(e.real)} น.` : t(f.desc)}`, e.found && t(f.desc) ? `     ${t(f.desc)}` : ''].filter(Boolean).join('\n'); })].filter(Boolean).join('\n');
}
function paraText(c) {
  const e = evTimes(c, usedFinds(c).find(f => evTimes(c, f).found)), site = [t(F.site) && `กล้องวงจรปิด ${t(F.site)}`, t(F.srv) && `(${t(F.srv)})`].filter(Boolean).join(' ');
  let s = `จากการตรวจสอบเทียบเวลากล้องวงจรปิด${site ? ' ' + site : ''} เมื่อวันที่ ${thLong(c.real)} โดยเทียบกับเวลามาตรฐานจากโทรศัพท์เคลื่อนที่ซึ่งรับเวลาอัตโนมัติจากเครือข่าย เวลาจริง ${hms(c.real)} น. กล้องวงจรปิดแสดง${sameDay(c.real, c.cam) ? '' : `วันที่ ${thLong(c.cam)} `}เวลา ${hms(c.cam)} น. `;
  s += c.same ? 'เวลาของกล้องวงจรปิดตรงกับเวลาจริง' : `เวลาของกล้องวงจรปิด${c.diff < 0 ? 'ช้ากว่า' : 'เร็วกว่า'}เวลาจริง ${dur(c.diff)} ดังนั้นเวลาที่ปรากฏในกล้องวงจรปิดดังกล่าวต้อง${c.diff < 0 ? 'บวกเพิ่ม' : 'หักออก'} ${dur(c.diff)} จึงจะเป็นเวลาจริง`;
  if (e.found && !sameDay(e.real, c.real)) { const days = Math.round((new Date(c.real.toDateString()) - new Date(e.real.toDateString())) / 86400000); if (days > 0) s += ` ทั้งนี้ การเทียบเวลากระทำหลังวันเกิดเหตุ (${thLong(e.real)}) เป็นเวลา ${days} วัน`; }
  return s + ' เวลาที่ระบุในรายงานฉบับนี้ได้ปรับเป็นเวลาจริงแล้วทั้งสิ้น';
}
// อ่านข้อความ LINE ที่ส่งไปแล้ว (แบบเก่า/แบบใหม่ · iPhone อาจรวมบรรทัดเป็นช่องว่าง) → เหตุ จุด เวลากล้อง เวลาจริง สิ่งที่พบ
const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_ML = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
function thDate(s) {
  const m = String(s || '').match(/(\d{1,2})\s*([ก-๙.]+|\d{1,2})\s*(\d{2,4})\s*(?:เวลา)?\s*(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?/); if (!m) return null;
  const mk = m[2].replace(/\s/g, ''); let mo = /^\d+$/.test(mk) ? +mk - 1 : TH_M.findIndex(x => x === mk || x.replace(/\./g, '') === mk.replace(/\./g, '')); if (mo < 0) mo = TH_ML.indexOf(mk); if (mo < 0 || mo > 11) return null;
  let y = +m[3]; if (y < 100) y += 2500; if (y > 2400) y -= 543;
  const d = new Date(y, mo, +m[1], +m[4], +m[5], +(m[6] || 0)); return isNaN(d) || d.getDate() !== +m[1] ? null : d;
}
function fromLine(text) {
  const s = String(text || '').replace(/\r/g, ''), one = s.replace(/\s+/g, ' ');
  const cam = thDate((one.match(/เวลากล้อง\s*:?\s*(?:วันที่)?\s*([^🕗⏰🔍]*)/) || [])[1]);
  const real = thDate((one.match(/เวลา(?:จริง|มาตรฐาน|มาตราฐาน)\s*:?\s*(?:วันที่)?\s*([^🕗⏰🔍]*)/) || [])[1]);
  if (!cam || !real) return null;
  const before = s.split(/📍/)[0].split('\n').map(t).filter(Boolean).join(' ').replace(/^เหตุ\s*:?\s*/, '');
  const spot = ((one.match(/📍\s*จุด\s*:?\s*([^🕗⏰🔍]*)/) || [])[1] || '').trim().replace(/^กล้อง\s*/, '').split(/\s*·\s*/);
  const found = ((one.match(/🔍\s*:?\s*(?:จากการตรวจสอบภาพจากกล้องวงจรปิด\s*)?พบ\s*(.+)$/) || [])[1] || '').trim();
  return { ev: before.slice(0, 300), site: spot[0] || '', srv: spot[1] || '', cam: spot[2] || '', camAt: cam, real, found: found.slice(0, 1500) };
}
function coordsFrom(u) {
  u = t(u); let m = u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || u.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || u.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  return m ? { lat: (+m[1]).toFixed(6), lng: (+m[2]).toFixed(6) } : null;
}

// ---- แฟ้มคดี: ชื่อแฟ้มจากรายการที่บันทึกแล้ว + แฟ้มที่เพิ่งตั้ง (ยังไม่มีจุด) ----
const cnOf = x => t(typeof x.caseName === 'string' ? x.caseName : x.inc); // แฟ้มของจุด (รายการเก่าไม่มี caseName ใช้ inc)
const fieldItems = () => (A() ? A().timecmp() : []).filter(x => x.kind === 'field');
const caseRecs = () => (A() && A().cases ? A().cases() : []);
const caseRec = n => caseRecs().find(c => c.name === n) || null;
const winPath = p => String(p || '').replace(/\//g, '\\');
const lastSeg = p => String(p || '').split('/').filter(Boolean).pop() || '';
function caseNames() { const seen = new Map(); for (const c of caseRecs()) if (t(c.name)) seen.set(t(c.name), c.updatedAt || c.createdAt || '');
  for (const x of fieldItems()) { const n = cnOf(x); if (n && (!seen.has(n) || String(x.createdAt) > String(seen.get(n)))) seen.set(n, x.createdAt || ''); }
  for (const n of F.newCases) if (!seen.has(n)) seen.set(n, '9'); return [...seen.entries()].sort((a, b) => String(b[1]).localeCompare(String(a[1]))).map(x => x[0]); }
const caseItems = n => fieldItems().filter(x => cnOf(x) === n).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
const offRes = off => off === 0 ? 'ตรงกับเวลาจริง' : `${off < 0 ? 'ช้ากว่า' : 'เร็วกว่า'} ${dur(off * 1000)}`;

function findHtml(f, i) {
  const v = k => esc(f[k]);
  return `<div class="fw-find" data-fi="${i}"><div class="fw-find-h"><b>ภาพที่พบ ${i + 1}</b><button type="button" class="ghost" data-f="fdel" data-i="${i}" aria-label="ลบภาพที่พบ ${i + 1}">ลบ</button></div>
   ${f.url ? (F.open === i ? `<div class="fw-boxwrap" id="fwBoxWrap"><img src="${esc(f.url)}" alt="ภาพที่พบ ${i + 1}" draggable="false"><div class="fw-box${F.shape === 'oval' ? ' oval' : ''}" id="fwBox"${f.box ? ` style="left:${f.box.x * 100}%;top:${f.box.y * 100}%;width:${f.box.w * 100}%;height:${f.box.h * 100}%"` : ' hidden'}></div></div>
     <small class="muted">ลากนิ้วบนภาพเพื่อวงเป้าหมาย</small><div class="grid2"><label>ป้ายสีเหลือง (ไม่บังคับ)<input data-fk="tag" data-i="${i}" value="${v('tag')}" placeholder="เช่น รถต้องสงสัย"></label><label>แบบวง<select id="fwShape"><option value="oval"${F.shape === 'oval' ? ' selected' : ''}>วงรี</option><option value="rect"${F.shape === 'rect' ? ' selected' : ''}>สี่เหลี่ยม</option></select></label></div>
     <div class="row"><button type="button" class="pri" data-f="fdone">เสร็จ</button><button type="button" class="ghost" data-f="rot" data-i="${i}">🔄 หมุนภาพ</button>${f.box ? `<button type="button" class="ghost" data-f="nobox" data-i="${i}">ลบวง</button>` : ''}</div>`
     : `<div class="fw-thumbrow"><img src="${esc(f.url)}" class="fw-thumb" alt="ภาพที่พบ ${i + 1}" data-f="fbox" data-i="${i}"><button type="button" data-f="fbox" data-i="${i}">${f.box ? '⭕ แก้วง' : '⭕ วงเป้าหมาย'}</button></div>`) : ''}
   <textarea data-fk="desc" data-i="${i}" rows="2" placeholder="พบอะไร เช่น รถจยย. สีแดง ขับมุ่งหน้าปั๊มบางจาก">${v('desc')}</textarea>
   <div class="fw-dt"><b>เวลาบนกล้องตอนพบ</b><input data-fk="d" data-i="${i}" value="${v('d')}" placeholder="${i ? 'วันเดียวกับภาพก่อน' : 'วันที่ วว/ดด/ปปปป'}" inputmode="numeric" autocomplete="off" aria-label="วันที่บนกล้อง"><input data-fk="tm" data-i="${i}" value="${v('tm')}" placeholder="ชช:นน:วว" inputmode="numeric" autocomplete="off" aria-label="เวลาบนกล้อง"><span></span></div>
   <div class="fw-fr" id="fwFr${i}"></div></div>`;
}
// ---- เลือกโฟลเดอร์คดีใน OneDrive ----
// โฟลเดอร์คดี = "ปป-ดด-วว ชื่อ" · งานบัญชีม้า (ตกลงกับเซสชันคดีบัญชีม้า 10 ธ.ค. 69) = "NN ชื่อเจ้าของบัญชี" ในโฟลเดอร์ "บัญชีม้า ณ ปป-ดด-วว ถึง ปป-ดด-วว"
const isBatch = n => /^บัญชีม้า ณ /.test(n || '');
const isMuleAcct = n => /^\d{2,3}\s+\S/.test(n || '');
const isCaseDir = (n, parent) => /^\d{2}-\d{2}-\d{2}\s/.test(n) || (isBatch(lastSeg(parent)) && isMuleAcct(n));
const parentOf = p => String(p || '').split('/').slice(0, -1).join('/');
function pickHtml() {
  const P = F.pick, segs = P.path.split('/').filter(Boolean);
  return `<div class="fw-pick" id="fwPick2"><div class="fw-case-h"><b>${P.mode === 'link' ? `ผูกโฟลเดอร์ให้คดี "${esc(F.inc)}"` : 'เลือกโฟลเดอร์คดี'}</b><button type="button" class="ghost" data-f="pclose">ปิด</button></div>
   <small class="muted">📂 ${esc(segs.length ? (segs.length > 2 ? '… \\ ' : '') + segs.slice(-2).join(' \\ ') : 'OneDrive')}</small>
   ${P.note ? `<div class="warn">${esc(P.note)}</div>` : ''}
   <div class="row">${segs.length ? '<button type="button" data-f="pup">⬆ ขึ้น</button>' : ''}${isCaseDir(lastSeg(P.path), parentOf(P.path)) ? '<button type="button" class="gold" data-f="puse">✅ ใช้โฟลเดอร์นี้</button>' : ''}<button type="button" data-f="pnew">➕ สร้างโฟลเดอร์คดีใหม่ที่นี่</button></div>
   ${P.busy ? '<small class="muted">⏳ กำลังเปิดโฟลเดอร์ …</small>' : P.err ? `<div class="warn">${esc(P.err)}</div>` : (P.items || []).length ? `<div class="fw-pick-list">${P.items.map(n => `<div class="fw-case-row"><span>📁 ${esc(n)}</span>${isCaseDir(n, P.path) ? `<button type="button" class="gold" data-f="puse" data-n="${esc(n)}">ใช้</button>` : ''}<button type="button" data-f="pin" data-n="${esc(n)}">เปิด</button></div>`).join('')}</div>` : '<small class="muted">ไม่มีโฟลเดอร์ย่อย</small>'}
   ${P.mode === 'new' ? '<button type="button" class="ghost" data-f="pname">ตั้งชื่อคดีอย่างเดียว ไม่ผูกโฟลเดอร์</button>' : ''}</div>`;
}
async function pickNav(path) {
  const P = F.pick; if (!P) return; P.path = path; P.busy = true; P.err = ''; rerender();
  try {
    const d = A().drive(); let list = await d.listDir(path);
    if (list === null && path) { P.note = 'ไม่พบโฟลเดอร์นี้ใน OneDrive — เริ่มจากหน้าแรกของ OneDrive แทน'; P.path = ''; list = await d.listDir(''); }
    const dirs = (list || []).filter(x => x.folder).map(x => x.name);
    const isC = n => isCaseDir(n, path); P.items = [...dirs.filter(n => !isC(n)).sort((a, b) => a.localeCompare(b, 'th')), ...dirs.filter(isC).sort((a, b) => isBatch(lastSeg(path)) ? a.localeCompare(b, 'th', { numeric: true }) : b.localeCompare(a, 'th'))];
  } catch (e) { P.err = /login/.test(e.message) ? 'ต้องเข้าสู่ระบบ Microsoft ใหม่ (ปิดแล้วเปิด TRACE)' : 'เปิดโฟลเดอร์ไม่ได้ — ต้องต่ออินเทอร์เน็ต'; P.items = []; }
  if (F.pick === P) { P.busy = false; rerender(); }
}
function openPick(mode) { if (!A() || !A().drive) return; F.pick = { mode, path: '', items: null, busy: true, err: '', note: '' }; pickNav(localStorage.getItem('tr-pickdir') || A().caseRoot()); }
// ผูกแฟ้ม ↔ โฟลเดอร์คดี · โฟลเดอร์ภาพ: ใช้ 6_…กล้อง… ที่มีอยู่ ไม่งั้น 6_ขยายผล\กล้องวงจรปิด
async function linkFolder(path, asName) {
  const app = A(), kids = (await app.drive().listDir(path)) || [], six = kids.find(x => x.folder && /^6_/.test(x.name) && /กล้อง/.test(x.name));
  const short = isBatch(lastSeg(parentOf(path))) || kids.some(x => x.folder && x.name === 'กล้อง'); // บัญชีม้า: path ยาว → โฟลเดอร์สั้น "กล้อง"
  const camDir = short ? `${path}/กล้อง` : six ? `${path}/${six.name}` : `${path}/6_ขยายผล/กล้องวงจรปิด`;
  const same = caseRecs().find(c => c.folder === path), name = same ? same.name : asName || lastSeg(path), rec = same || caseRec(name);
  app.putCase({ id: rec && rec.id, name, folder: path, camDir });
  localStorage.setItem('tr-pickdir', path.split('/').slice(0, -1).join('/'));
  F.inc = name; F.lastCase = name; F.pick = null; F.create = ''; F.moved = ''; F.savedMsg = ''; if (!F.newCases.includes(name)) F.newCases.push(name);
  app.toast(`ผูกคดีกับโฟลเดอร์ ${name} แล้ว`); rerender();
}
const linkErr = e => e.message === 'readonly' ? 'ไม่มีอินเทอร์เน็ต — บันทึกการผูกไม่ได้' : 'อ่านโฟลเดอร์ไม่ได้ — ต้องต่ออินเทอร์เน็ต';
async function pickUse(path) {
  const P = F.pick; if (!P) return; P.busy = true; rerender();
  try { await linkFolder(path, P.mode === 'link' ? F.inc : ''); } catch (e) { P.busy = false; P.err = linkErr(e); rerender(); }
}
// โฟลเดอร์คดีที่มีอยู่แล้วใน OneDrive (ปป-ดด-วว ชื่อ) ขึ้นในช่องแฟ้มคดีเอง — กดเลือกได้เลย ไม่ต้องตั้งชื่อ
// ไล่ 10_คดีในความรับผิดชอบ ลึก 3 ชั้น (หมวดงานออนไลน์ → หมวดย่อย → คดี) · ทำครั้งเดียวต่อการเปิดแอป
const SCAN = { list: [], batches: [], muleRoot: '', busy: false, done: false };
async function scanCases() {
  const app = A(); if (SCAN.busy || SCAN.done || !app || !app.drive || app.readOnly() || navigator.onLine === false) return;
  SCAN.busy = true; SCAN.batches = []; const out = []; let calls = 0;
  const walk = async (path, depth) => {
    if (calls++ > 45) return; let list = null; try { list = await app.drive().listDir(path); } catch { return; }
    for (const x of list || []) { if (!x.folder) continue; const p = `${path}/${x.name}`;
      if (isCaseDir(x.name, path)) out.push({ name: x.name, path: p, mod: x.mod || '', batch: isBatch(lastSeg(path)) ? lastSeg(path) : '' });
      else if (isBatch(x.name)) { SCAN.batches.push({ name: x.name, path: p, mod: x.mod || '' }); SCAN.muleRoot = path; await walk(p, depth + 1); }
      else if (depth < 2 && /^\d{2}_/.test(x.name)) { if (/บัญชีม้า/.test(x.name)) SCAN.muleRoot = SCAN.muleRoot || p; await walk(p, depth + 1); } }
  };
  try { await walk(app.caseRoot(), 0); SCAN.list = out.sort((a, b) => b.name.localeCompare(a.name, 'th')); SCAN.done = true; } finally { SCAN.busy = false; }
  if (F.mode === 'case' && !F.inc && !F.pick) rerender();
}
function caseOptions() {
  const linked = new Set(caseRecs().map(c => c.folder).filter(Boolean)), more = SCAN.list.filter(x => !linked.has(x.path)).slice(0, 40);
  return `<option value="">— เทียบเฉย ๆ (ไม่ผูกคดี) —</option>${caseNames().map(n => `<option${n === F.inc ? ' selected' : ''}>${esc(n)}</option>`).join('')}`
    + (more.length ? `<optgroup label="โฟลเดอร์คดีใน OneDrive (เลือกแล้วผูกเลย)">${more.map(x => `<option value="dir:${esc(x.path)}">📁 ${esc(x.name)}</option>`).join('')}</optgroup>` : '')
    + '<option value="+new">➕ เลือก/สร้างโฟลเดอร์คดี…</option>';
}
async function pickNew() {
  const P = F.pick, n0 = new Date(), def = `${pad((n0.getFullYear() + 543) % 100)}-${pad(n0.getMonth() + 1)}-${pad(n0.getDate())} `;
  const n = t(prompt('ชื่อโฟลเดอร์คดีใหม่ (ปป-ดด-วว ชื่อคดี)\nเช่น 69-12-09 คนหายบางพลี', def) || '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').slice(0, 120);
  if (!n || n === t(def)) return;
  const path = (P.path ? P.path + '/' : '') + n; P.busy = true; rerender();
  try { await A().drive().mkdirs(path, P.path); await pickUse(path); } catch { P.busy = false; P.err = 'สร้างโฟลเดอร์ไม่ได้ — ต้องต่ออินเทอร์เน็ต'; rerender(); }
}
// ---- เมนูเริ่ม: เลือกก่อนเข้าเทียบ ----
// เทียบทั่วไป (ไม่ผูกคดี): ภาพเก็บที่ 2.งานสืบภาค\74_เทียบเวลากล้อง (ไม่ผูกคดี)\ปป-ดด-วว\จุดกล้อง\ + ไฟล์รวมทุกจุดที่โฟลเดอร์บนสุด
const LOOSE_NAME = '74_เทียบเวลากล้อง (ไม่ผูกคดี)';
const looseBase = () => A() && A().isTeam && A().isTeam() ? A().caseRoot() : String(A() && A().caseRoot ? A().caseRoot() : '').split('/').slice(0, -1).join('/'); // น้องในทีม = เก็บในโฟลเดอร์ตัวเอง
const looseDir = () => `${looseBase()}/${LOOSE_NAME}`;
const looseRec = real => ({ folder: looseBase(), camDir: `${looseDir()}/${ymd(real)}/${safeName(t(F.site)) || 'ไม่ระบุจุด'}`, loose: true });
function menuHtml() {
  const nL = caseItems('').length;
  return `<p class="muted" style="margin:0 0 8px">เลือกก่อนว่าจะเทียบเวลาแบบไหน</p>
   <button type="button" class="fw-menu gold" data-f="mCase"><b>📁 ตรวจสอบกล้องวงจรปิด (ผูกคดี)</b><small>เลือกโฟลเดอร์คดีก่อน · ภาพและไทม์ไลน์เก็บในโฟลเดอร์คดีนั้น</small></button>
   <button type="button" class="fw-menu" data-f="mLoose"><b>⏱️ เทียบเวลากล้อง (ไม่ผูกคดี)</b><small>เก็บรวมไว้ที่ ${esc(LOOSE_NAME)} แยกตามวันที่และจุดกล้อง${nL ? ` · มีแล้ว ${nL} จุด` : ''}</small></button>`;
}
// รายการให้เลือก = เฉพาะคดีที่ยังทำอยู่: ไม่ได้กด "เสร็จแล้ว" และมีงานภายใน RECENT_DAYS วัน (โฟลเดอร์คดีที่เพิ่งสร้าง/เพิ่งแก้ไฟล์ก็ขึ้น)
// คดีเก่าหรือเสร็จแล้วไม่ขึ้น — ยังเปิดได้จาก "หาโฟลเดอร์อื่น"
const RECENT_DAYS = 14, DAY = 864e5;
const nameDate = n => { const m = /^(\d{2})-(\d{2})-(\d{2})\s/.exec(n || ''); return m ? new Date(2500 + +m[1] - 543, +m[2] - 1, +m[3]).getTime() : 0; };
const recentT = x => Math.max(Date.parse(x.mod || '') || 0, nameDate(x.name));
const caseActT = r => Math.max(Date.parse(r.updatedAt || '') || 0, Date.parse(r.createdAt || '') || 0, nameDate(r.name), ...caseItems(r.name).map(x => Date.parse(x.updatedAt || x.createdAt || '') || 0));
function activeCases() {
  const now = Date.now(), recs = caseRecs(), isOn = t0 => now - t0 < RECENT_DAYS * DAY;
  const done = recs.filter(r => r.done), byFolder = new Set(recs.map(r => r.folder).filter(Boolean));
  const used = recs.filter(r => !r.done && (r.name === F.lastCase || isOn(caseActT(r)))).sort((a, b) => caseActT(b) - caseActT(a));
  const fresh = SCAN.list.filter(x => !byFolder.has(x.path) && isOn(recentT(x))).sort((a, b) => recentT(b) - recentT(a)).slice(0, 15);
  return { used, fresh, done };
}
function chooseHtml() {
  const { used, fresh, done } = activeCases();
  let k = 0; const SHOW = 5, total = used.length + fresh.length; // เกิน 5 คดี ซ่อนไว้ กด "ดูเพิ่ม" หรือพิมพ์ค้นหา
  const row = (label, attrs, sub, extra) => `<div class="fw-case-row${k++ >= SHOW && !F.allCases ? ' xtra' : ''}"><span>${label}${sub ? `<br><small class="muted">${sub}</small>` : ''}</span><button type="button" class="gold" ${attrs}>เลือก</button>${extra || ''}</div>`;
  return `<div class="fw-case-h"><b>เลือกโฟลเดอร์คดี</b><button type="button" class="ghost" data-f="menu">← กลับ</button></div>
   <small class="muted">แสดงเฉพาะคดีที่ยังทำอยู่ (มีงานภายใน ${RECENT_DAYS} วัน) · คดีที่เสร็จแล้ว กด "เสร็จแล้ว" จะไม่ขึ้นอีก</small>
   ${total > SHOW ? '<input id="fwCaseQ" placeholder="🔎 พิมพ์ค้นชื่อคดี / ชื่อบัญชี" autocomplete="off" aria-label="ค้นชื่อคดี">' : ''}
   ${used.length ? `<div class="fw-pick-list">${used.map(r => row('📁 ' + esc(r.name), `data-f="cuse" data-n="${esc(r.name)}"`, `${caseItems(r.name).length} จุด · ${r.folder ? '📂 ผูกโฟลเดอร์แล้ว' : '⚠ ยังไม่ผูกโฟลเดอร์ (ภาพเก็บใน TRACE)'}`, `<button type="button" class="ghost" data-f="cdone" data-n="${esc(r.name)}">เสร็จแล้ว</button>`)).join('')}</div>` : ''}
   ${fresh.length ? `<small class="muted">โฟลเดอร์คดีที่เพิ่งสร้าง / เพิ่งทำไฟล์</small><div class="fw-pick-list">${fresh.map(x => row('📁 ' + esc(x.name), `data-f="cdir" data-p="${esc(x.path)}"`, x.batch ? esc(x.batch) : '')).join('')}</div>` : SCAN.busy ? '<small class="muted">⏳ กำลังอ่านรายชื่อโฟลเดอร์คดีใน OneDrive …</small>' : ''}
   ${total > SHOW && !F.allCases ? `<button type="button" class="ghost fw-allbtn" data-f="callmore">ดูเพิ่มอีก ${total - SHOW} คดี ▾</button>` : ''}
   ${!used.length && !fresh.length && !SCAN.busy ? '<small class="muted">ยังไม่มีคดีที่กำลังทำ — กดปุ่มด้านล่างเพื่อเลือกหรือสร้างโฟลเดอร์คดี</small>' : ''}
   <div class="row"><button type="button" class="gold" data-f="cnew">➕ สร้างโฟลเดอร์คดีใหม่</button><button type="button" data-f="cother">📂 เลือกโฟลเดอร์อื่น</button></div>
   ${done.length ? `<details class="fw-more"><summary class="muted">คดีที่เสร็จแล้ว (${done.length})</summary><div class="fw-pick-list">${done.map(r => `<div class="fw-case-row"><span>📁 ${esc(r.name)}</span><button type="button" class="ghost" data-f="cundo" data-n="${esc(r.name)}">นำกลับมา</button></div>`).join('')}</div></details>` : ''}`;
}
// ---- สร้างคดีใหม่ (ตกลงกับเซสชันคดีบัญชีม้า 10 ธ.ค. 69) ----
// ทั่วไป → 10_คดีในความรับผิดชอบ\ปป-ดด-วว ชื่อคดี\ (โฟลเดอร์ 0–8) · บัญชีม้า/ออนไลน์ → …\บัญชีม้า ณ … \NN ชื่อ\กล้อง\ (NN = เลขสูงสุดทุกชุด + 1)
const CASE_SUBS = ['0_ต้นเรื่อง', '1_ภาพและหลักฐาน', '2_หมายค้น', '3_จับกุม', '4_สอบปากคำ', '5_บันทึกประกอบคดี', '6_ขยายผล', '7_นำเสนอที่ประชุม', '8_หนังสือและรายงาน'];
const muleRoot = () => SCAN.muleRoot || `${A().caseRoot()}/00_งานออนไลน์และอาชญากรรมทางเทคโนโลยี/01_อาชญากรรมทางเทคโนโลยี (บัญชีม้า-คอกม้า)`;
const today6 = () => ymd(new Date());
const cleanName = s => t(s).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').slice(0, 80);
function createHtml() {
  const back = '<button type="button" class="ghost" data-f="cback">← กลับ</button>';
  if (F.create === 'busy') return `<div class="fw-case-h"><b>กำลังสร้างโฟลเดอร์…</b></div><small class="muted">⏳ รอสักครู่</small>`;
  if (F.create === 'mule') {
    const bs = [...SCAN.batches].sort((a, b) => b.name.localeCompare(a.name, 'th'));
    return `<div class="fw-case-h"><b>บัญชีม้า — เลือกชุดข้อมูล</b>${back}</div>
     <small class="muted">เลขบัญชีจะต่อจากเลขสูงสุดของทุกชุดให้เอง</small>
     ${bs.length ? `<div class="fw-pick-list">${bs.map(x => `<div class="fw-case-row"><span>📂 ${esc(x.name)}</span><button type="button" class="gold" data-f="nBatch" data-p="${esc(x.path)}">เลือก</button></div>`).join('')}</div>` : SCAN.busy ? '<small class="muted">⏳ กำลังอ่านรายชื่อชุดข้อมูล …</small>' : '<small class="muted">ยังไม่มีชุดข้อมูล</small>'}
     <div class="row"><button type="button" data-f="nBatchNew">➕ ชุดข้อมูลใหม่</button></div>`;
  }
  return `<div class="fw-case-h"><b>สร้างโฟลเดอร์คดีใหม่</b>${back}</div>
   <button type="button" class="fw-menu gold" data-f="nGen"><b>📁 คดีทั่วไป</b><small>เช่น คนหาย ชิงทรัพย์ · สร้างใน 10_คดีในความรับผิดชอบ ชื่อ "ปป-ดด-วว ชื่อคดี" พร้อมโฟลเดอร์ 0–8</small></button>
   <button type="button" class="fw-menu" data-f="nMule"><b>💳 บัญชีม้า / อาชญากรรมออนไลน์</b><small>สร้างใน บัญชีม้า ณ … ชื่อ "เลข ชื่อเจ้าของบัญชี"</small></button>`;
}
async function createGeneral() {
  const n = cleanName(prompt('ชื่อโฟลเดอร์คดีใหม่ (ปป-ดด-วว ชื่อคดี)\nเช่น ' + today6() + ' คนหายบางพลี', today6() + ' ') || '');
  if (!n || n === today6()) return;
  if (!/^\d{2}-\d{2}-\d{2}\s+\S/.test(n)) return A().toast('ชื่อต้องขึ้นต้นด้วย ปป-ดด-วว แล้วเว้นวรรค');
  const root = A().caseRoot(), path = `${root}/${n}`, d = A().drive();
  if (((await d.listDir(root)) || []).some(x => x.folder && x.name === n)) return A().toast('มีโฟลเดอร์ชื่อนี้แล้ว — เลือกจากรายการแทน');
  F.create = 'busy'; rerender();
  try { await d.mkdirs(path, root); for (const s of CASE_SUBS) await d.mkdirs(`${path}/${s}`, path); F.create = ''; await linkFolder(path, ''); }
  catch (e) { F.create = ''; rerender(); A().toast('สร้างโฟลเดอร์ไม่ได้ — ต้องต่ออินเทอร์เน็ต'); }
}
async function nextMuleNo() { // อ่านทุกชุดใหม่ทุกครั้ง กันเลขซ้ำ
  const d = A().drive(), root = muleRoot(), batches = ((await d.listDir(root)) || []).filter(x => x.folder && isBatch(x.name));
  let max = 0; for (const b of batches) for (const x of (await d.listDir(`${root}/${b.name}`)) || []) { const m = x.folder && /^(\d{2,3})\s/.exec(x.name); if (m) max = Math.max(max, +m[1]); }
  return String(max + 1).padStart(2, '0');
}
async function createMule(batchPath) {
  const who = cleanName(prompt('ชื่อ-สกุล เจ้าของบัญชี (ไม่ต้องใส่คำนำหน้า)\nเช่น นุชจรี โสดา', '') || '').replace(/^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.)\s*/, '');
  if (!who) return;
  F.create = 'busy'; rerender(); const d = A().drive();
  try {
    const no = await nextMuleNo(), path = `${batchPath}/${no} ${who}`;
    await d.mkdirs(`${path}/กล้อง`, parentOf(batchPath)); F.create = ''; SCAN.done = false; await linkFolder(path, '');
  } catch (e) { F.create = 'mule'; rerender(); A().toast('สร้างโฟลเดอร์ไม่ได้ — ต้องต่ออินเทอร์เน็ต'); }
}
async function createBatch() {
  const r = t(prompt('ช่วงวันที่ของชุดข้อมูล (ปป-ดด-วว ถึง ปป-ดด-วว)\nเช่น 69-12-02 ถึง 69-12-08', today6() + ' ถึง ' + today6()) || '');
  if (!r) return; if (!/^\d{2}-\d{2}-\d{2} ถึง \d{2}-\d{2}-\d{2}$/.test(r)) return A().toast('รูปแบบต้องเป็น ปป-ดด-วว ถึง ปป-ดด-วว');
  const root = muleRoot(), path = `${root}/บัญชีม้า ณ ${r}`;
  try { await A().drive().mkdirs(path, parentOf(root)); SCAN.batches.push({ name: lastSeg(path), path, mod: new Date().toISOString() }); await createMule(path); }
  catch { A().toast('สร้างโฟลเดอร์ไม่ได้ — ต้องต่ออินเทอร์เน็ต'); }
}
function html() {
  const v = k => esc(F[k]), cases = caseNames();
  const dtIn = (idD, kD, idT, kT, phD) => `<input id="${idD}" value="${v(kD)}" placeholder="${esc(phD || 'วว/ดด/ปปปป')}" inputmode="numeric" autocomplete="off" aria-label="วันที่"><input id="${idT}" value="${v(kT)}" placeholder="ชช:นน:วว" inputmode="numeric" autocomplete="off" aria-label="เวลา">`;
  const items = caseItems(F.inc), rec = F.inc ? caseRec(F.inc) : null;
  const shell = body => `<details class="tcard fw" open id="fwCard"><summary>📍 เทียบเวลากล้อง</summary><div>${body}</div></details>`;
  if (!F.mode) return shell(menuHtml()); // ขั้น 1: เลือกก่อนว่าผูกคดี หรือไม่ผูกคดี
  if (F.mode === 'case' && F.create && !F.pick) return shell(createHtml()); // สร้างคดีใหม่: ทั่วไป / บัญชีม้า
  if (F.mode === 'case' && (!F.inc || F.pick)) return shell(F.pick ? pickHtml() : chooseHtml()); // ขั้น 2: เลือกโฟลเดอร์คดี
  const bar = F.mode === 'case'
    ? `<div class="fw-bar"><button type="button" class="ghost fw-back" data-f="menu">← กลับ</button><span>📁 <b>${esc(F.inc)}</b><br><small class="muted">${rec && rec.camDir ? `ภาพ + ไทม์ไลน์เก็บที่ ${esc(winPath(rec.camDir.slice(rec.folder.length - lastSeg(rec.folder).length)))}` : 'คดีนี้ยังไม่ผูกโฟลเดอร์ (ภาพเก็บเข้ารหัสใน TRACE)'}</small></span>${rec && rec.camDir && F.moved !== F.inc ? '' : `<button type="button" data-f="plink">📁 ผูกโฟลเดอร์${F.moved === F.inc ? 'ใหม่' : ''}</button>`}</div>`
    : `<div class="fw-bar"><button type="button" class="ghost fw-back" data-f="menu">← กลับ</button><span>⏱️ <b>เทียบเวลากล้อง</b> (ไม่ผูกคดี)<br><small class="muted">ภาพเก็บที่ ${esc(LOOSE_NAME)} \\ วันที่ \\ จุดกล้อง</small></span></div>`;
  return shell(`${bar}

   <details class="fw-opt"><summary class="muted">📋 มีข้อความ LINE ที่ส่งไปแล้ว? วางเพื่อบันทึกย้อนหลัง</summary>
    <textarea id="fwPaste" rows="5" placeholder="กดค้างในแชท LINE → คัดลอก แล้ววางที่นี่"></textarea><button type="button" data-f="paste">ใส่ข้อมูลจากข้อความ</button></details>
   <label>เหตุ (หัวรายงาน LINE)<input id="fwEv" value="${v('ev')}" placeholder="${esc(F.inc ? t(F.inc).replace(/^\d{2}-\d{2}-\d{2}\s+/, '') : 'เช่น ถอนเงิน ธนาคารกรุงศรี สาขาห้างเยส บางพลี')}" aria-label="เหตุ"></label>
   <h4 class="fw-h">1 · จุดกล้อง</h4>
   <input id="fwSite" value="${v('site')}" placeholder="เช่น หน้าหมู่บ้านซิตี้" aria-label="จุดติดตั้งกล้อง">
   <div class="row"><button type="button" data-f="gps">📡 ตำแหน่งตอนนี้</button><button type="button" data-f="gmap">🗺️ Google Maps</button><small class="muted" id="fwCoord">${F.lat ? `พิกัด ${esc(F.lat)}, ${esc(F.lng)}` : ''}</small></div>
   <details class="fw-opt"${t(F.map) || t(F.srv) || t(F.cam) ? ' open' : ''}><summary class="muted">ลิงก์แผนที่ · เครื่องบันทึก · ช่องกล้อง (ไม่บังคับ)</summary>
    <input id="fwMap" value="${v('map')}" placeholder="วางลิงก์ Google Maps หรือพิกัด" inputmode="url" aria-label="ลิงก์ Google Maps">
    <div class="grid2"><input id="fwSrv" value="${v('srv')}" placeholder="เครื่องบันทึก เช่น เซิร์ฟเวอร์ 1" aria-label="เครื่องบันทึก"><input id="fwCam" value="${v('cam')}" placeholder="ช่องกล้อง เช่น ช่อง 3" aria-label="ช่องกล้อง"></div></details>

   <h4 class="fw-h">2 · ถ่ายหน้าจอกล้อง (DVR/NVR)</h4>
   <div class="row"><label class="fw-btn gold">📷 ถ่ายภาพเทียบเวลา<input type="file" accept="image/*" capture="environment" id="fwShot" hidden></label><label class="fw-btn">🖼️ เลือกจากคลังภาพ<input type="file" accept="image/*" id="fwPick" hidden></label>${F.photo ? '<button type="button" class="ghost" data-f="nophoto">นำภาพออก</button>' : ''}</div>
   ${F.photoUrl ? `<img src="${esc(F.photoUrl)}" class="prev fw-prev" alt="ภาพหน้าจอกล้อง"><button type="button" class="ghost" data-f="rot" data-i="-1">🔄 หมุนภาพ (ถ้าภาพตะแคง)</button>` : ''}${F.photoNote ? `<small class="muted">${esc(F.photoNote)}</small>` : ''}

   <h4 class="fw-h">3 · เวลา</h4>
   <div class="fw-dt"><b>เวลามาตรฐาน (โทรศัพท์)</b>${dtIn('fwRealD', 'realD', 'fwRealT', 'realT')}<button type="button" data-f="now">ตอนนี้</button>
    <b>เวลาบนกล้อง</b>${dtIn('fwCamD', 'camD', 'fwCamTm', 'camTm', 'วันเดียวกัน')}<span></span></div>
   <div class="res" id="fwRes" role="status"></div>
   <details class="fw-opt fw-help"${t(F.want) ? ' open' : ''}><summary class="muted">🔎 ตัวช่วยหาภาพ — อยากดูเหตุการณ์เวลามาตรฐานกี่โมง ต้องเปิดกล้องกี่โมง (ไม่บันทึก)</summary><div class="fw-dt">${dtIn('fwWantD', 'wantD', 'fwWantT', 'wantT', 'วันเดียวกับที่เทียบ')}<span></span></div><div id="fwWantRes" class="fw-wantres" hidden></div></details>

   <h4 class="fw-h">4 · ภาพที่พบ${F.finds.length ? ` (${F.finds.length})` : ''}</h4>
   ${F.finds.map(findHtml).join('')}
   <div class="row"><label class="fw-btn">📷 ถ่ายภาพที่พบ<input type="file" accept="image/*" capture="environment" id="fwFShot" hidden></label><label class="fw-btn">🖼️ เลือกจากคลังภาพ (หลายภาพ)<input type="file" accept="image/*" multiple id="fwFPick" hidden></label><button type="button" class="ghost" data-f="fadd">✍️ เพิ่มแบบไม่มีภาพ</button></div>
   ${F.finds.length ? '' : '<small class="muted">ถ่ายเก็บไว้ก่อนได้หลายภาพ แล้วค่อยวงและใส่รายละเอียดทีหลัง</small>'}

   <pre class="res fw-line" id="fwLine"></pre>
   <div class="fw-main"><button type="button" class="pri" data-f="send">📤 ส่ง LINE / บันทึกภาพ</button><button type="button" class="gold" data-f="save">💾 ${F.savedId ? 'บันทึกการแก้ไข' : 'บันทึกจุดนี้'}</button><button type="button" class="ghost danger fw-discard" data-f="discard">🗑️ ${F.savedId ? 'ปิดจุดนี้ / ยกเลิกการแก้ไข' : 'ไม่บันทึก — ล้างจุดนี้'}</button></div>
   <div class="ok fw-saved" id="fwSaved"${F.savedMsg ? '' : ' hidden'}>${esc(F.savedMsg)}</div>
   <div class="warn" id="fwQueue"${Q.length ? '' : ' hidden'}>⏳ รอบันทึก ${Q.length} รายการ (ไม่มีอินเทอร์เน็ต) — อย่าปิดหน้านี้</div>

   ${F.inc || items.length ? `<div class="fw-case"><div class="fw-case-h"><b>${F.inc ? '📋 จุดในคดีนี้' : '📋 จุดที่เทียบไว้ (ไม่ผูกคดี)'}</b><small class="muted">${items.length} จุด</small></div>
    ${items.length ? items.map((x, i) => `<div class="fw-case-row${x.id === F.savedId ? ' cur' : ''}"><span>${i + 1}. ${esc(x.site || 'ไม่ระบุจุด')}<br><small class="muted">กล้อง${esc(offRes(+x.offsetSec || 0))}${(x.finds || []).length ? ` · พบ ${(x.finds || []).length} ภาพ` : x.found ? ' · มีผลตรวจพบ' : ''}</small></span><button type="button" data-f="copen" data-id="${esc(x.id)}">เปิด</button><button type="button" class="ghost" data-f="cdel" data-id="${esc(x.id)}">ลบ</button></div>`).join('') : '<small class="muted">ยังไม่มีจุด</small>'}
    <div class="row"><button type="button" class="${F.savedId && !F.dirty ? 'gold fw-next' : ''}" data-f="next">➕ จุดถัดไป</button>${items.length ? '<button type="button" data-f="csvCase">📊 ตาราง Excel คดีนี้</button>' : ''}${!F.inc || (caseRec(F.inc) || {}).camDir ? '<button type="button" data-f="tlUp">🔄 อัปเดตไทม์ไลน์ในโฟลเดอร์</button>' : ''}</div></div>` : ''}

   <details class="fw-more"><summary class="muted">เพิ่มเติม: Excel · ผู้ตรวจสอบ · คัดลอกย่อหน้ารายงาน</summary><div>
    <div class="row"><button type="button" data-f="copyLine">คัดลอกข้อความ LINE</button><button type="button" data-f="para">คัดลอกย่อหน้ารายงานสืบสวน</button><button type="button" data-f="csv">📊 Excel ทุกจุดทุกคดี</button><button type="button" class="ghost" data-f="clear">ล้างหน้านี้</button></div>
    <div class="grid2"><label>ผู้ตรวจสอบ (แสดงบนภาพ)<input id="fwInsp" value="${v('insp')}" placeholder="ยศ ชื่อ นามสกุล"></label><label>หน่วยงาน<input id="fwUnit" value="${v('unit')}"></label>
     <label>อ่านเวลาคลาดได้ ±<select id="fwTol">${['0', '2', '5', '10', '30'].map(x => `<option value="${x}"${F.tol === x ? ' selected' : ''}>${x} วินาที</option>`).join('')}</select></label></div>
    <small class="muted">พิมพ์ตัวเลขล้วนได้ เช่น 04122569 / 195035 · กด 💾 แล้วภาพลงโฟลเดอร์พร้อมไฟล์ไทม์ไลน์</small></div></details>`);
}
function show() {
  const c = calc(), res = $('#fwRes'); if (!res) return;
  F.finds.forEach((f, i) => { const el = $('#fwFr' + i); if (!el) return; const e = c && evTimes(c, f);
    el.innerHTML = !fCamStr(f) ? '' : !c ? '<span class="muted">ใส่เวลามาตรฐานและเวลากล้องด้านบนก่อน</span>' : e.found ? `= เวลามาตรฐาน <b>${esc(hms(e.real))} น.</b> <small class="muted">วันที่ ${esc(thShort(e.real))}</small>` : '<span class="muted">ใส่วันที่ เช่น 04122569 และเวลา</span>'; });
  if (!c) { res.innerHTML = `<span class="muted">${F.real || F.camT ? 'ใส่วันที่และเวลาให้ครบ' : 'ใส่เวลามาตรฐานและเวลาบนกล้อง'}</span>`; $('#fwLine').textContent = ''; $('#fwWantRes').hidden = true; return; }
  const day = Math.abs(c.diff) >= 86400000, big = Math.abs(c.diff) > 1800000;
  res.innerHTML = `<b style="font-size:18px">${esc(c.sign ? c.sign + ' ' : '')}${esc(c.res)}</b><br><small>${c.same ? 'ใช้เวลาบนกล้องได้เลย' : c.diff < 0 ? `เวลากล้อง + ${esc(dur(c.diff))} = เวลามาตรฐาน` : `เวลากล้อง − ${esc(dur(c.diff))} = เวลามาตรฐาน`}</small>` +
    (day ? '<div class="warn" style="margin-top:6px">ต่างเกิน 1 วัน — เปิดดูภาพตาม<b>วันที่ของกล้อง</b></div>' : big ? '<div class="warn" style="margin-top:6px">ต่างเกิน 30 นาที — ตรวจวันที่/เขตเวลาของเครื่องบันทึก</div>' : '');
  const w = parseTh(F.want, c.real), wr = $('#fwWantRes');
  if (w) { const at = new Date(w.getTime() + c.diff); wr.hidden = false; wr.innerHTML = `เปิดกล้องที่ <b style="font-size:17px">${esc(hms(at))} น.</b> วันที่ ${esc(thShort(at))}<br><small class="muted">ดูช่วง ${esc(hms(new Date(at - 900000)))}–${esc(hms(new Date(+at + 900000)))} น.</small>`; }
  else wr.hidden = true;
  $('#fwLine').textContent = lineText(c);
}
function mount(v) {
  const anchor = v.querySelector('details.tcard'); if (!anchor) return;
  anchor.insertAdjacentHTML('beforebegin', html());
  const card = $('#fwCard');
  card.addEventListener('input', e => { const el = e.target;
    if (el.id === 'fwCaseQ') { const q = t(el.value).toLowerCase(); card.classList.toggle('fw-q-on', !!q); card.querySelectorAll('.fw-pick-list .fw-case-row').forEach(r => r.classList.toggle('nomatch', !!q && !r.textContent.toLowerCase().includes(q))); const mb = card.querySelector('.fw-allbtn'); if (mb) mb.hidden = !!q; return; }
    if (el.dataset.fk) { const f = F.finds[+el.dataset.i]; if (!f) return; const k = el.dataset.fk; let val = el.value; if (k === 'd' || k === 'tm') { val = (k === 'd' ? maskD : maskT)(val); if (val !== el.value) el.value = val; } f[k] = val; F.dirty = true; return show(); }
    const k = FIELDS[el.id]; if (!k) return; F.dirty = true;
    if (PART_OF[k]) { const [whole, kind] = PART_OF[k], m = (kind === 'd' ? maskD : maskT)(el.value); if (m !== el.value) el.value = m; F[k] = m; compose(whole); return show(); }
    F[k] = el.value; if (k === 'insp' || k === 'unit') localStorage.setItem('tr-' + k, F[k]);
    if (k === 'map') { const c = coordsFrom(F.map); if (c) { F.lat = c.lat; F.lng = c.lng; $('#fwCoord').textContent = `พิกัด ${c.lat}, ${c.lng}`; } else if (/goo\.gl|maps\.app/.test(F.map)) $('#fwCoord').textContent = 'ลิงก์ย่อไม่มีพิกัด — ถ้าอยู่ที่จุด กด 📡'; }
    show(); });
  card.addEventListener('change', e => { const id = e.target.id;
    if (id === 'fwTol') { F.tol = e.target.value; show(); }
    if (id === 'fwShot' || id === 'fwPick') pick(e.target, id === 'fwShot');
    if (id === 'fwFShot' || id === 'fwFPick') addFinds(e.target);
    if (id === 'fwCase') pickCase(e.target);
    if (id === 'fwShape') { F.shape = e.target.value; localStorage.setItem('tr-shape', F.shape); const bx = $('#fwBox'); if (bx) bx.classList.toggle('oval', F.shape === 'oval'); } });
  card.addEventListener('click', onClick);
  if (!SCAN.done) setTimeout(scanCases, 300);
  boxDraw();
  show();
}
function pickCase(sel) {
  if (sel.value.startsWith('dir:')) { const p = sel.value.slice(4); F.savedMsg = '⏳ กำลังผูกโฟลเดอร์คดี …'; linkFolder(p, '').catch(e => { F.savedMsg = ''; A().toast(linkErr(e)); rerender(); }); return; }
  if (sel.value !== '+new') { F.inc = sel.value; F.savedMsg = ''; F.pick = null; return rerender(); }
  if (A() && A().drive && !A().readOnly()) return openPick('new');
  namePrompt();
}
function namePrompt() {
  F.pick = null;
  const n = t(prompt('ชื่อคดี (ขึ้นเป็นหัวรายงาน LINE)\nเช่น เหตุชิงทรัพย์ร้านทอง บางพลี 9 ธ.ค.', '') || '').slice(0, 200);
  if (n) { if (!F.newCases.includes(n)) F.newCases.push(n); F.inc = n; F.savedMsg = ''; }
  rerender();
}
function addFinds(input) {
  const files = [...(input.files || [])]; input.value = ''; if (!files.length) return;
  for (const f of files.slice(0, 20)) F.finds.push(newFind({ photo: f, url: URL.createObjectURL(f) }));
  F.dirty = true; F.open = -1; rerender();
  setTimeout(() => { const el = $(`[data-fk="desc"][data-i="${F.finds.length - files.length}"]`); if (el) el.scrollIntoView({ block: 'center' }); }, 60);
}
function boxDraw() { // วงเป้าหมายบนภาพที่พบ (เก็บเป็นสัดส่วน 0–1 ใช้ได้ทุกขนาดภาพ)
  const wrap = $('#fwBoxWrap'), box = $('#fwBox'), f = F.finds[F.open]; if (!wrap || !f) return; let st = null;
  const pt = e => { const r = wrap.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  const paint = b => { box.hidden = false; Object.assign(box.style, { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' }); };
  wrap.addEventListener('pointerdown', e => { e.preventDefault(); st = pt(e); try { wrap.setPointerCapture(e.pointerId); } catch {} });
  wrap.addEventListener('pointermove', e => { if (!st) return; const p = pt(e); f.box = { x: Math.min(st.x, p.x), y: Math.min(st.y, p.y), w: Math.abs(p.x - st.x), h: Math.abs(p.y - st.y) }; paint(f.box); });
  const end = () => { if (st && f.box && (f.box.w < 0.01 || f.box.h < 0.01)) { f.box = null; box.hidden = true; } if (st) F.dirty = true; st = null; };
  wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
}
function rerender() { const c = $('#fwCard'); if (!c) return; const open = c.open, y = window.scrollY; const v = c.parentElement; c.remove(); mount(v); const n = $('#fwCard'); if (n) n.open = open; window.scrollTo(0, y); }
function setPhoto(blob, note, pid) { if (F.photoUrl) URL.revokeObjectURL(F.photoUrl); F.photo = blob; F.photoUrl = blob ? URL.createObjectURL(blob) : ''; F.photoNote = note || ''; F.photoPid = pid || ''; rerender(); }
// ย่อภาพก่อนเก็บ (ด้านยาว ≤ 1600 px JPEG) — ใช้ทำภาพสแตมป์ได้เท่าเดิม ไฟล์เล็กพออัปโหลดผ่านมือถือ
const shrink = blob => shrinkTo(blob, 1600, 0.85);
async function shrinkTo(blob, max, q) {
  const img = await loadImg(blob); if (!img) return blob; const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise(ok => cv.toBlob(b => ok(b || blob), 'image/jpeg', q));
}
// ---- เก็บลงโฟลเดอร์คดี: ภาพเปล่า → ภาพกล้อง\ · ภาพสแตมป์ → ภาพส่งไลน์\ · ชื่อขึ้นต้นด้วยวันเวลาจริง (เรียงเป็นไทม์ไลน์เอง)
// ไม่ลบภาพเปล่าในโฟลเดอร์คดีเลย (เปลี่ยนเวลา = เปลี่ยนชื่อไฟล์) · ภาพสแตมป์สร้างใหม่ทุกครั้งที่บันทึก
const ymd = d => `${pad((d.getFullYear() + 543) % 100)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const safeName = s => s.replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110).replace(/[. ]+$/, '');
// ชั้นโฟลเดอร์ภาพ: ทั่วไป = ภาพกล้อง\ ภาพส่งไลน์\ · บัญชีม้า (camDir ลงท้าย \กล้อง) = ต้นฉบับ\ ส่งไลน์\ ชื่อไฟล์สั้น (path ≤ 259)
const LAY = camDir => /\/กล้อง$/.test(camDir || '') ? { raw: 'ต้นฉบับ', stp: 'ส่งไลน์', tl: 'ไทม์ไลน์.xlsx', short: true } : { raw: 'ภาพกล้อง', stp: 'ภาพส่งไลน์', tl: 'ไทม์ไลน์จาก TRACE.xlsx', short: false };
function fileBase(when, label, short) {
  if (short) return safeName(`${ymd(when).slice(3)} ${hms(when).replace(/\./g, '')} ${label.replace('เทียบเวลา', 'เทียบ').replace(/^พบ (\d+)/, 'พบ$1').replace(' ไม่ระบุเวลา', '?')} ${t(F.site) || ''}`).slice(0, 26).trim();
  return safeName(`${ymd(when)} ${hms(when)} ${t(F.site) || 'กล้อง'} (${label})`);
}
async function rawBlob(b) { return b.size <= 3800000 && /jpe?g|png/i.test(b.type || '') ? b : shrinkTo(b, 2560, 0.9); }
const extOf = b => /png/i.test(b.type || '') ? '.png' : '.jpg';
async function toFolder(app, c, rec, onStep) {
  const d = app.drive(), dir = rec.camDir, L = LAY(dir), RAW = dir + '/' + L.raw, STP = dir + '/' + L.stp;
  if (!(await d.listDir(rec.folder))) throw Object.assign(new Error('moved'), { moved: true }); // โฟลเดอร์คดีถูกย้าย/เปลี่ยนชื่อ → ไม่สร้างโฟลเดอร์เก่าขึ้นมาใหม่
  const withPhoto = F.finds.filter(f => f.photo || f.raw), jobs = [], used = new Set();
  const uniq = b => { let n = b, k = 2; while (used.has(n)) n = `${b}-${k++}`; used.add(n); return n; };
  if (F.photo || F.cmp.raw) jobs.push({ o: F.cmp, blob: F.photo, base: uniq(fileBase(c.real, 'เทียบเวลา', L.short)), mk: () => stamp(c) });
  withPhoto.forEach((f, k) => { const e = evTimes(c, f), lab = withPhoto.length > 1 ? `พบ ${k + 1}` : 'พบ';
    jobs.push({ o: f, blob: f.photo, base: uniq(fileBase(e.real, e.found ? lab : lab + ' ไม่ระบุเวลา', L.short)), mk: () => stamp(c, f, k + 1, withPhoto.length) }); });
  if (!jobs.length) return { n: 0, fail: 0 };
  await d.mkdirs(RAW, rec.folder); await d.mkdirs(STP, rec.folder);
  let fail = 0;
  for (let i = 0; i < jobs.length; i++) { const { o, blob, base, mk } = jobs[i]; onStep(i + 1, jobs.length);
    try {
      if (o.rawUp && o.raw) { const name = base + o.raw.slice(o.raw.lastIndexOf('.'));
        if (o.raw !== name) { if (await d.renameFile(`${RAW}/${o.raw}`, name)) o.raw = name; else o.rawUp = false; } }
      if (!o.rawUp && blob) { const rb = await rawBlob(blob), name = base + extOf(rb); await d.putFile(`${RAW}/${name}`, rb); o.raw = name; o.rawUp = true; }
      const sName = base + '.jpg';
      if (blob) { const sb = await mk(); if (sb) { await d.putFile(`${STP}/${sName}`, sb); if (o.stamp && o.stamp !== sName) await d.delFile(`${STP}/${o.stamp}`).catch(() => {}); o.stamp = sName; } }
      else if (o.stamp && o.stamp !== sName) { if (await d.renameFile(`${STP}/${o.stamp}`, sName)) o.stamp = sName; }
    } catch { fail++; }
  }
  return { n: jobs.length, fail };
}
// ไฟล์ไทม์ไลน์ของแฟ้ม (เขียนใหม่ทุกครั้ง) — คอลัมน์ตามแม่แบบไทม์ไลน์ไล่กล้อง + เวลาบนกล้อง/ผลเทียบ
// ภาพที่โต้เซฟเองในโฟลเดอร์กล้องของคดี (ไม่ใช่ภาพจาก TRACE) → แถวไทม์ไลน์ อ่านเวลาจากชื่อไฟล์
//   "01 1113 รถจอด.png" (ลำดับ เวลา ชมนาที รายละเอียด — วันที่ = วันของโฟลเดอร์คดี) · "69-11-25 11.13.05 รถจอด.jpg" · "1113 รถจอด.png"
const ordNum = s => { const m = String(s).match(/^(\d+)(\D?)$/); return m ? +m[1] + (m[2] ? (m[2].toLowerCase().charCodeAt(0) % 32) / 100 : 0) : null; }; // 00a → 0.01
function ownShots(files, caseName) {
  const m0 = String(caseName || '').match(/^(\d{2})-(\d{2})-(\d{2})\s/), day = m0 ? [2500 + +m0[1] - 543, +m0[2] - 1, +m0[3]] : null, out = [];
  for (const x of files || []) { if (x.folder || !/\.(png|jpe?g|heic|webp)$/i.test(x.name)) continue;
    const nm = x.name.replace(/\.[^.]+$/, ''); let at = null, desc = nm, ord = null, m;
    if ((m = nm.match(/^(\d{2})-(\d{2})-(\d{2})\s+(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?\s*(.*)$/))) { at = new Date(2500 + +m[1] - 543, +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)); desc = m[7]; }
    else if ((m = nm.match(/^(?:(\d{1,3}[a-zก-ฮ]?)\s+)?(\d{2})[.:]?(\d{2})(?:[.:]?(\d{2}))?\s+(.+)$/i)) && +m[2] < 24 && +m[3] < 60) { ord = m[1] ? ordNum(m[1]) : null; desc = m[5]; if (day) at = new Date(day[0], day[1], day[2], +m[2], +m[3], +(m[4] || 0)); }
    else if ((m = nm.match(/^(\d{1,3}[a-zก-ฮ]?)\s+(.+)$/i))) { ord = ordNum(m[1]); desc = m[2]; }
    out.push({ at: at && !isNaN(at) ? at : null, ord, desc: desc.replace(/\s*\((พบ|เทียบเวลา)[^)]*\)\s*$/, '').trim(), file: x.name });
  }
  return out;
}
function timelineXlsx(caseName, own, lay) {
  const items = caseItems(caseName), rows = [];
  const D = s => { const v = s ? new Date(s) : null; return v && !isNaN(v) ? v : null; };
  const dShort = v => v.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
  for (const x of items) {
    const off = +x.offsetSec || 0, cmpAt = D(x.real), res = off === 0 ? 'ตรงกับเวลาจริง' : `${off < 0 ? 'ช้ากว่า' : 'เร็วกว่า'} ${dur(off * 1000)}`;
    const base = { site: x.site || '', lat: x.lat || '', lng: x.lng || '', map: /^https?:\/\//i.test(x.map || '') ? x.map : (x.lat ? `https://maps.google.com/?q=${x.lat},${x.lng}` : ''), dev: [x.srv, x.camName].filter(Boolean).join(' / '), res, cmp: cmpAt ? `${dShort(cmpAt)} ${hms(cmpAt)}` : '' };
    const fs = Array.isArray(x.finds) ? x.finds : [];
    if (!fs.length) rows.push({ ...base, at: cmpAt, cam: D(x.cam), desc: '(เทียบเวลาอย่างเดียว ไม่มีภาพที่พบ)', raw: x.cmpRaw || '', stp: x.cmpStamp || '' });
    for (const f of fs) rows.push({ ...base, at: D(f.realAt), cam: D(f.camAt), desc: f.desc || '', raw: f.raw || '', stp: f.stamp || '', noTime: !f.realAt, fallback: cmpAt });
  }
  for (const o of own || []) rows.push({ site: '', lat: '', lng: '', map: '', dev: '', cmp: '', at: o.at, cam: null, desc: o.desc, raw: o.file, stp: '', noTime: !o.at, own: true, ord: o.ord, res: 'ภาพที่บันทึกเอง (เวลาตามชื่อไฟล์)' });
  // เรียงตามเวลา · ภาพเซฟเองที่ไม่มีเวลา อยู่ท้าย เรียงตามเลขลำดับหน้าชื่อไฟล์
  const key = r => +(r.at || r.fallback || 0) || 9e15 + (r.ord || 0);
  rows.sort((a, b) => key(a) - key(b));
  const H = ['ลำดับ', 'วันที่', 'เวลา (เวลาจริง)', 'จุดกล้อง / สถานที่', 'ละติจูด', 'ลองจิจูด', 'แผนที่', 'ทิศทางการเคลื่อนที่', 'สิ่งที่พบ / การแต่งกาย', 'ภาพกล้อง (ไฟล์ · ภาพเซฟเองอยู่ข้างไฟล์นี้)', 'ภาพส่งไลน์ (ไฟล์)', 'เวลาบนกล้อง', 'กล้องเทียบกับเวลาจริง', 'เทียบเวลาเมื่อ', 'เครื่องบันทึก / ช่องกล้อง'];
  const now = new Date();
  const out = [[{ v: caseName ? `ไทม์ไลน์กล้องวงจรปิด ${caseName} (จาก TRACE)` : 'รวมจุดเทียบเวลากล้อง (ไม่ผูกคดี) — จาก TRACE', s: 2 }], [{ v: `สร้างจาก TRACE ${dShort(now)} ${hms(now)} น. — ไฟล์นี้เขียนใหม่ทุกครั้งที่กดบันทึกใน TRACE อย่าแก้ในไฟล์นี้ (คัดลอกไปไทม์ไลน์หลักก่อน) · ${caseName ? `ภาพอยู่ในโฟลเดอร์ "${(lay || LAY('')).raw}" และ "${(lay || LAY('')).stp}" ข้างไฟล์นี้` : 'ภาพอยู่ในโฟลเดอร์ วันที่ \\ จุดกล้อง ข้างไฟล์นี้'}`, s: 3 }], [], H.map(v => ({ v, s: 1 }))];
  rows.forEach((r, i) => out.push([i + 1, r.at && !r.noTime ? dShort(r.at) : '', r.at && !r.noTime ? hms(r.at) : 'ไม่ระบุเวลา', r.site, r.lat ? +r.lat : '', r.lng ? +r.lng : '', r.map ? { v: 'เปิดแผนที่', f: `HYPERLINK("${r.map.replace(/"/g, '%22')}","เปิดแผนที่")` } : '', '', r.desc, r.raw, r.stp, r.cam && !r.noTime ? `${dShort(r.cam)} ${hms(r.cam)}` : '', r.res, r.cmp, r.dev].map(v => v === '' ? { v: '', s: 0 } : (typeof v === 'object' ? { ...v, s: 0 } : { v, s: 0 }))));
  return window.TRACE_XLSX.writeXlsx({ sheet: 'ไทม์ไลน์กล้อง', rows: out, cols: [6, 11, 12, 30, 11, 11, 11, 16, 40, 30, 30, 18, 20, 18, 18], merges: ['A1:O1', 'A2:O2'], freeze: 4 });
}
// เขียนไฟล์ไทม์ไลน์ของแฟ้มใหม่ (หลังบันทึก/ลบจุด) — แฟ้มที่ไม่ผูกโฟลเดอร์ หรือไม่มีเน็ต = ข้าม
function refreshTimeline(caseName) {
  const app = A(); if (!caseName && app && app.drive && !app.readOnly() && navigator.onLine !== false) { // ไม่ผูกคดี: ไฟล์รวมทุกจุดที่โฟลเดอร์บนสุด
    const d = app.drive(); return d.mkdirs(looseDir(), looseBase()).then(() => d.putFile(`${looseDir()}/รวมจุดเทียบเวลา (ไม่ผูกคดี).xlsx`, new Blob([timelineXlsx('', [])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))).then(() => true); }
  const rec = caseRec(caseName); if (!rec || !rec.camDir || !app || !app.drive || app.readOnly() || navigator.onLine === false) return Promise.resolve(false);
  const d = app.drive(); return d.listDir(rec.camDir).catch(() => []).then(ls => d.putFile(`${rec.camDir}/${LAY(rec.camDir).tl}`, new Blob([timelineXlsx(caseName, ownShots(ls, lastSeg(rec.folder)), LAY(rec.camDir))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))).then(() => true);
}
// ภาพยังไม่ขึ้น (สัญญาณหลุด) → ลองบันทึกซ้ำเองทุก 20 วินาที (สูงสุด 15 ครั้ง) ตราบที่จุดนี้ยังเปิดอยู่และไม่ได้แก้อะไรเพิ่ม
let retryT = 0, retryN = 0, retryId = '';
const photoPending = () => !!(F.savedId && !F.dirty && /ยังไม่ขึ้น/.test(F.savedMsg || ''));
function autoRetry(reset) {
  clearTimeout(retryT); if (reset || retryId !== F.savedId) { retryN = 0; retryId = F.savedId; } if (!photoPending() || retryN >= 15) return;
  retryT = setTimeout(() => { if (!photoPending()) return; if (navigator.onLine === false || document.hidden) return autoRetry();
    const b = document.querySelector('#fwCard [data-f="save"]'); if (b && !b.disabled) { retryN++; b.click(); } else autoRetry(); }, 20000);
}
addEventListener('online', () => { if (photoPending()) { retryN = Math.max(0, retryN - 1); clearTimeout(retryT); const b = document.querySelector('#fwCard [data-f="save"]'); if (b && !b.disabled) setTimeout(() => photoPending() && b.click(), 1500); } });
// อัปโหลดภาพที่ยังไม่ขึ้น (แฟ้มที่ไม่ผูกโฟลเดอร์ — เข้ารหัสใน TRACE) → คืนจำนวนที่ไม่สำเร็จ
async function upPhotos(app, onStep) {
  const todo = [F.photo && !F.photoPid && { o: F, k: 'photoPid', b: F.photo }, ...F.finds.filter(f => f.photo && !f.pid).map(f => ({ o: f, k: 'pid', b: f.photo }))].filter(Boolean);
  if (!todo.length || !app.putPhoto) return { fail: 0, n: 0 };
  if (navigator.onLine === false) return { fail: todo.length, n: todo.length };
  let fail = 0;
  for (let i = 0; i < todo.length; i++) { onStep(i + 1, todo.length); try { todo[i].o[todo[i].k] = await app.putPhoto(await shrink(todo[i].b)); } catch { fail++; } }
  return { fail, n: todo.length };
}

// ---- เวลาในไฟล์ภาพ (EXIF DateTimeOriginal) ----
function exifDate(buf) {
  try { const v = new DataView(buf); if (v.getUint16(0) !== 0xFFD8) return null; let o = 2;
    while (o + 10 < v.byteLength) { const mk = v.getUint16(o), len = v.getUint16(o + 2);
      if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) { const b = o + 10, le = v.getUint16(b) === 0x4949; const g16 = p => v.getUint16(p, le), g32 = p => v.getUint32(p, le);
        const ifd = p => { const n = g16(p), r = {}; for (let i = 0; i < n; i++) { const e = p + 2 + i * 12; r[g16(e)] = { n: g32(e + 4), at: e + 8 }; } return r; };
        const s = x => { if (!x) return ''; const p = x.n > 4 ? b + g32(x.at) : x.at; let r = ''; for (let i = 0; i < x.n - 1 && p + i < v.byteLength; i++) r += String.fromCharCode(v.getUint8(p + i)); return r; };
        const i0 = ifd(b + g32(b + 4)); let d = ''; if (i0[0x8769]) { const ex = ifd(b + g32(i0[0x8769].at)); d = s(ex[0x9003]) || s(ex[0x9004]); } d = d || s(i0[0x0132]);
        const m = d.match(/(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null; }
      if ((mk & 0xFF00) !== 0xFF00) return null; o += 2 + len; }
  } catch {} return null;
}
// ภาพหน้าจอกล้อง: ถ่ายด้วยแอปกล้องของเครื่อง (ซูมได้) → เวลามาตรฐาน = เวลาถ่ายในไฟล์ภาพ (ถ้าไม่มี ใช้เวลาที่ได้ภาพ)
async function pick(input, fromCamera) {
  const got = new Date(), f = input.files && input.files[0]; input.value = ''; if (!f) return;
  let when = null; try { when = exifDate(await f.slice(0, 256 * 1024).arrayBuffer()); } catch {}
  if (when && Math.abs(got - when) > 2 * 86400000 && fromCamera) when = null; // เวลาในไฟล์ผิดปกติ
  const note = when ? `เวลามาตรฐาน = เวลาถ่ายภาพ ${hms(when)} น.` : fromCamera ? `เวลามาตรฐาน = ตอนได้ภาพ ${hms(got)} น. (อาจช้ากว่าตอนกดถ่ายเล็กน้อย แก้ได้)` : 'ภาพนี้ไม่มีเวลาถ่าย — ใส่เวลามาตรฐานเอง';
  if (when || fromCamera) setDT('real', inp(when || got));
  F.dirty = true; F.cmp.rawUp = false; setPhoto(f, note);
  setTimeout(() => { const el = $('#fwCamTm'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 80);
}

// ---- ภาพสแตมป์: ภาพ + แถบกรมท่า ตรากอง บรรทัดเวลาตรงคอลัมน์ กรอบดำ ----
async function rotate90(blob) { const img = await loadImg(blob); if (!img) return null; const cv = document.createElement('canvas'); cv.width = img.naturalHeight; cv.height = img.naturalWidth;
  const x = cv.getContext('2d'); x.translate(cv.width, 0); x.rotate(Math.PI / 2); x.drawImage(img, 0, 0); return new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.92)); }
function loadImg(blob) { return new Promise(ok => { if (!blob) return ok(null); const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); ok(null); }; i.src = u; }); }
function wrap(x, s, w) { const out = []; let cur = ''; for (const ch of Array.from(s)) { if (x.measureText(cur + ch).width > w && cur) { out.push(cur); cur = ch; } else cur += ch; } if (cur) out.push(cur); return out; }
async function stamp(c, f, no, total) { // f = ภาพที่พบ (ไม่ใส่ = ภาพเทียบเวลา)
  const fnd = !!f, img = await loadImg(fnd ? f.photo : F.photo), e = evTimes(c, f);
  // แนวตั้ง (ถ่ายจอมือถือ/ถ่ายตั้ง): ตัวอักษรใหญ่ขึ้น ตราเล็กลง ให้อ่านได้ในรูปย่อของ LINE · แนวนอน: ขนาดเดิม
  const tall = img && img.naturalHeight > img.naturalWidth * 1.1;
  const W = img ? Math.max(1000, Math.min(1600, img.naturalWidth)) : 1200, H = img ? Math.round(img.naturalHeight * W / img.naturalWidth) : 0, k = W / 1200 * (tall ? 1.3 : 1), FN = '"Sarabun","Leelawadee UI","Tahoma",sans-serif';
  const meas = document.createElement('canvas').getContext('2d');
  const em = (tall ? 120 : 150) * k, x0 = 24 * k + em + 24 * k, tw = W - x0 - 28 * k;
  const camLine = `กล้องวงจรปิด ${t(F.site) || ''}${t(F.srv) ? ' · ' + t(F.srv) : ''}${t(F.cam) ? ' · ' + t(F.cam) : ''}`.trim();
  const title = fnd ? `ภาพที่ตรวจพบ${total > 1 ? ` ${no}/${total}` : ''}` : 'ภาพเปรียบเทียบเวลา';
  const head = [[title, '#ffffff', `800 ${34 * k}px ${FN}`], evTitle() && ['เหตุ: ' + evTitle(), '#f3d27a', `700 ${29 * k}px ${FN}`], [camLine, '#f3d27a', `600 ${28 * k}px ${FN}`]].filter(Boolean);
  const rows = fnd ? [['เวลากล้อง', e.cam], ['เวลาจริง', e.real]] : [['เวลาจริง', c.real], ['เวลากล้อง', c.cam]];
  // บรรทัดเวลา 3 คอลัมน์ — ถ้ากว้างเกินแถบ ย่อตัวอักษรลงให้พอดี (ไม่บีบตัวอักษร)
  let rs = 31 * k; meas.font = `600 ${rs}px ${FN}`; const need = Math.max(...rows.map(r => meas.measureText(r[0]).width)) + Math.max(...rows.map(r => meas.measureText(`วันที่ ${thShort(r[1])}`).width)) + meas.measureText('เวลา 00.00.00 น.').width + 44 * k;
  if (need > tw) rs *= tw / need;
  const rowF = `600 ${rs}px ${FN}`, resF = `700 ${33 * k}px ${FN}`, foundF = `600 ${28 * k}px ${FN}`, footF = `400 ${22 * k}px ${FN}`;
  meas.font = foundF; const foundL = fnd && t(f.desc) ? wrap(meas, `🔍 พบ ${t(f.desc)}`, tw) : [];
  const geo = F.lat && F.lng ? `พิกัด ละติจูด ${F.lat}  ลองจิจูด ${F.lng}` : '';
  const lh = 44 * k, n = head.length + rows.length + 1 + foundL.length + (geo ? 1 : 0) + 1; const bar = Math.max(em + 48 * k, 30 * k + n * lh);
  const B = 8 * k, cv = document.createElement('canvas'); cv.width = W + 2 * B; cv.height = H + bar + 2 * B; const x = cv.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#0b1d3a'; x.fillRect(B, B + H, W, bar); if (img) x.drawImage(img, B, B, W, H);
  if (fnd && img && f.box) { const bx = B + f.box.x * W, by = B + f.box.y * H, bw = f.box.w * W, bh = f.box.h * H; x.strokeStyle = '#ff1a1a'; x.lineWidth = Math.max(4, 6 * k);
    if (F.shape === 'oval') { x.beginPath(); x.ellipse(bx + bw / 2, by + bh / 2, bw / 2 + 6 * k, bh / 2 + 6 * k, 0, 0, Math.PI * 2); x.stroke(); } else x.strokeRect(bx, by, bw, bh);
    if (t(f.tag)) { x.font = `700 ${30 * k}px ${FN}`; const tw2 = x.measureText(t(f.tag)).width + 28 * k, th = 48 * k; const lx = Math.min(Math.max(B + 6 * k, bx + bw / 2 - tw2 / 2), B + W - tw2 - 6 * k); let ly = by - th - 14 * k; if (ly < B + 6 * k) ly = Math.min(by + bh + 14 * k, B + H - th - 6 * k);
      x.fillStyle = '#ffd43b'; x.beginPath(); if (x.roundRect) x.roundRect(lx, ly, tw2, th, 10 * k); else x.rect(lx, ly, tw2, th); x.fill(); x.fillStyle = '#111'; x.textBaseline = 'middle'; x.fillText(t(f.tag), lx + 14 * k, ly + th / 2); x.textBaseline = 'alphabetic'; } }
  x.fillStyle = '#d4a537'; x.fillRect(B, B + H, W, 5 * k);
  if (emblem) x.drawImage(emblem, B + 24 * k, B + H + (bar - em) / 2, em, em);
  let y = B + H + 22 * k + 32 * k; const X = B + x0;
  for (const [s, col, ft] of head) { x.fillStyle = col; x.font = ft; x.fillText(s, X, y, tw); y += lh; }
  x.font = rowF; const c1 = Math.max(...rows.map(r => x.measureText(r[0]).width)) + 22 * k, ds = rows.map(r => `วันที่ ${thShort(r[1])}`), c2 = Math.max(...ds.map(s => x.measureText(s).width)) + 22 * k;
  rows.forEach((r, i) => { x.fillStyle = '#fff'; x.fillText(r[0], X, y); x.fillText(ds[i], X + c1, y); x.fillText(`เวลา ${hms(r[1])} น.`, X + c1 + c2, y); y += lh; });  x.fillStyle = '#ffd0c8'; x.font = resF; x.fillText(`${c.sign ? c.sign + ' ' : ''}${c.res}${c.tol ? ` (± ${c.tol} วินาที)` : ''}`, X, y, tw); y += lh;
  x.fillStyle = '#b7f0c8'; x.font = foundF; for (const l of foundL) { x.fillText(l, X, y); y += lh; }
  if (geo) { x.fillStyle = '#9fd3ff'; x.font = `600 ${26 * k}px ${FN}`; x.fillText('📍 ' + geo, X, y, tw); y += lh; }
  x.fillStyle = '#c9d4ea'; x.font = footF; x.fillText([t(F.insp) && `ผู้ตรวจสอบ ${t(F.insp)}`, t(F.unit)].filter(Boolean).join(' · '), X, y, tw);
  return new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.9));
}
const fname = (d, f, no) => `${f ? `ภาพที่พบ ${no}` : 'เทียบเวลา'} ${t(F.site) || 'กล้อง'} ${d.getFullYear() + 543 - 2500}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.jpg`.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').slice(0, 70);

const unsaved = () => !!(F.dirty && (calc() || F.finds.length || F.photo || t(F.site))); // กรอกอะไรไว้แล้วยังไม่กด 💾
function clearPoint() { // ล้างเฉพาะจุดนี้ — แฟ้มคดี ผู้ตรวจสอบ ค่าคลาดเคลื่อน คงไว้
  Object.assign(F, { site: '', map: '', lat: '', lng: '', srv: '', cam: '', open: -1, savedId: '', savedMsg: '', dirty: false });
  for (const k of Object.keys(PARTS)) setDT(k, '');
  for (const f of F.finds) if (f.url) URL.revokeObjectURL(f.url); F.finds = []; F.cmp = { raw: '', rawUp: false, stamp: '' };
  setPhoto(null, '');
}
let busy = false;
async function onClick(e) {
  const b = e.target.closest('[data-f]'); if (!b) return; const a = b.dataset.f, app = A(), i = +b.dataset.i;
  if (a === 'gmap') { const q = F.lat ? `${F.lat},${F.lng}` : t(F.site); window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q || 'ตำแหน่งของฉัน'), '_blank', 'noopener,noreferrer'); return app.toast('ปักหมุด → แชร์ → คัดลอกลิงก์ แล้ววางในช่องลิงก์แผนที่'); }
  if (a === 'gps') { if (!navigator.geolocation) return app.toast('เครื่องนี้ไม่มี GPS'); app.toast('กำลังหาตำแหน่ง…');
    return navigator.geolocation.getCurrentPosition(p => { F.lat = p.coords.latitude.toFixed(6); F.lng = p.coords.longitude.toFixed(6); if (!t(F.map)) F.map = `https://maps.google.com/?q=${F.lat},${F.lng}`; F.dirty = true; rerender(); app.toast(`ได้พิกัดแล้ว (คลาด ~${Math.round(p.coords.accuracy)} ม.)`); }, () => app.toast('หาตำแหน่งไม่ได้ — เปิด GPS และอนุญาตตำแหน่ง'), { enableHighAccuracy: true, timeout: 15000 }); }
  if (a === 'rot') { // หมุนภาพ 90° ตามเข็ม — สร้างไฟล์ใหม่ (ภาพเปล่าในโฟลเดอร์คดีจะอัปใหม่ตอนบันทึก) · วงเป้าหมายเดิมล้าง
    const f = i >= 0 ? F.finds[i] : null, src = f ? f.photo : F.photo; if (!src) return app.toast('ภาพนี้ยังไม่ได้โหลด — เปิดจุดใหม่อีกครั้ง');
    const nb = await rotate90(src); if (!nb) return app.toast('หมุนภาพไม่ได้');
    if (f) { if (f.url) URL.revokeObjectURL(f.url); f.photo = nb; f.url = URL.createObjectURL(nb); f.box = null; f.rawUp = false; f.pid = ''; F.dirty = true; return rerender(); }
    const note = F.photoNote; F.cmp.rawUp = false; F.dirty = true; return setPhoto(nb, note); }
  if (a === 'paste') { const r = fromLine(($('#fwPaste') || {}).value || ''); if (!r) return app.toast('อ่านเวลาในข้อความไม่ได้ — ต้องมีบรรทัดเวลากล้องและเวลาจริง/มาตรฐาน');
    if (F.savedId) { F.savedId = ''; F.savedMsg = ''; } Object.assign(F, { ev: r.ev || F.ev, site: r.site || '', srv: r.srv || '', cam: r.cam || '', dirty: true }); setDT('real', inp(r.real)); setDT('camT', inp(r.camAt));
    if (r.found) { for (const f of F.finds) if (f.url) URL.revokeObjectURL(f.url); F.finds = [newFind({ desc: r.found })]; }
    rerender(); app.toast('ใส่ข้อมูลแล้ว — ตรวจแล้วกด 💾'); const s = $('#fwRes'); if (s) s.scrollIntoView({ block: 'center' }); return; }
  if (a === 'menu') { if (unsaved() && !confirm('จุดนี้ยังไม่ได้บันทึก — กลับโดยไม่บันทึก?\n\nกด OK = กลับ (ข้อมูลที่กรอกหาย)\nกด ยกเลิก = อยู่ต่อ')) return; clearPoint(); F.mode = ''; F.inc = ''; F.ev = ''; F.pick = null; return rerender(); }
  if (a === 'callmore') { F.allCases = true; return rerender(); }
  if (a === 'mLoose') { F.mode = 'loose'; F.inc = ''; return rerender(); }
  if (a === 'mCase') { F.mode = 'case'; F.inc = ''; if (!SCAN.done) scanCases(); return rerender(); }
  if (a === 'cuse') { F.inc = b.dataset.n; F.lastCase = F.inc; F.ev = ''; F.savedMsg = ''; return rerender(); }
  if (a === 'cdone' || a === 'cundo') { const r = caseRec(b.dataset.n); if (!r) return; if (a === 'cdone' && !confirm(`คดี "${r.name}" เสร็จแล้ว ไม่ต้องแสดงให้เลือกอีก?`)) return;
    try { app.putCase({ ...r, done: a === 'cdone' ? new Date().toISOString() : '' }); } catch (e) { return app.toast(linkErr(e)); } return rerender(); }
  if (a === 'cnew') { if (!app.drive || app.readOnly()) return namePrompt(); F.create = 'kind'; if (!SCAN.done) scanCases(); return rerender(); }
  if (a === 'cback') { F.create = F.create === 'mule' ? 'kind' : ''; return rerender(); }
  if (a === 'nMule') { F.create = 'mule'; return rerender(); }
  if (a === 'nGen') return createGeneral();
  if (a === 'nBatch') return createMule(b.dataset.p);
  if (a === 'nBatchNew') return createBatch();
  if (a === 'cdir') { b.disabled = true; linkFolder(b.dataset.p, '').catch(e => { b.disabled = false; app.toast(linkErr(e)); }); return; }
  if (a === 'cother') { if (app.drive && !app.readOnly()) return openPick('new'); return namePrompt(); }
  if (a === 'plink') return openPick('link');
  if (a === 'pclose') { F.pick = null; return rerender(); }
  if (a === 'pname') return namePrompt();
  if (F.pick && a === 'pup') return pickNav(F.pick.path.split('/').slice(0, -1).join('/'));
  if (F.pick && a === 'pin') return pickNav((F.pick.path ? F.pick.path + '/' : '') + b.dataset.n);
  if (F.pick && a === 'puse') return pickUse(b.dataset.n ? (F.pick.path ? F.pick.path + '/' : '') + b.dataset.n : F.pick.path);
  if (F.pick && a === 'pnew') return pickNew();
  if (a === 'csv') return exportCsv();
  if (a === 'csvCase') return exportCsv(F.inc);
  if (a === 'tlUp') { if (navigator.onLine === false || app.readOnly()) return app.toast('ต้องต่ออินเทอร์เน็ตก่อน'); b.disabled = true; app.toast('กำลังอัปเดตไทม์ไลน์…'); // อ่านภาพที่เซฟเอง/เปลี่ยนชื่อใหม่ แล้วเขียนไฟล์ใหม่ โดยไม่ต้องเปิดจุด
    return refreshTimeline(F.inc).then(ok => app.toast(ok ? 'อัปเดตไทม์ไลน์ Excel แล้ว' : 'คดีนี้ไม่ได้ผูกโฟลเดอร์')).catch(() => app.toast('อัปเดตไม่ได้ — ลองใหม่')).finally(() => { b.disabled = false; }); }
  if (a === 'nophoto') return setPhoto(null, '');
  if (a === 'now') { setDT('real', inp(new Date())); $('#fwRealD').value = F.realD; $('#fwRealT').value = F.realT; F.dirty = true; return show(); }
  if (a === 'fadd') { F.finds.push(newFind()); F.dirty = true; F.open = -1; rerender(); const el = $(`[data-fk="desc"][data-i="${F.finds.length - 1}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } return; }
  if (a === 'fdel') { const f = F.finds[i]; if (!f) return; if ((t(f.desc) || f.photo) && !confirm(`ลบภาพที่พบ ${i + 1}?`)) return; if (f.url) URL.revokeObjectURL(f.url); F.finds.splice(i, 1); F.open = -1; F.dirty = true; return rerender(); }
  if (a === 'fbox') { F.open = i; rerender(); const w = $('#fwBoxWrap'); if (w) w.scrollIntoView({ block: 'center' }); return; }
  if (a === 'fdone') { const at = F.open; F.open = -1; rerender(); const el = $(`[data-fi="${at}"]`); if (el) el.scrollIntoView({ block: 'center' }); return; }
  if (a === 'nobox') { if (F.finds[i]) F.finds[i].box = null; return rerender(); }
  if (a === 'copen') { const x = fieldItems().find(y => y.id === b.dataset.id); if (!x) return; if (unsaved() && !confirm('จุดที่กรอกอยู่ยังไม่บันทึก เปิดจุดนี้แทน?')) return; return load(x); }
  if (a === 'cdel') { const x = fieldItems().find(y => y.id === b.dataset.id); if (!x || !confirm(`ลบจุด "${x.site || 'ไม่ระบุจุด'}" ออกจากคดี?`)) return;
    try { app.delTimecmp(x.id); if (F.savedId === x.id) { F.savedId = ''; F.savedMsg = ''; } rerender(); refreshTimeline(cnOf(x)).then(ok => ok && app.toast('ลบแล้ว · อัปเดตไทม์ไลน์ Excel แล้ว')).catch(() => app.toast('ลบแล้ว แต่อัปเดตไฟล์ไทม์ไลน์ไม่ได้')); window.TRACE_TIME && window.TRACE_TIME.hist && window.TRACE_TIME.hist(); } catch { app.toast('ไม่มีอินเทอร์เน็ต ลบไม่ได้'); } return; }
  if (a === 'discard') { if (!F.dirty && !F.savedId && !unsaved()) return app.toast('ยังไม่มีข้อมูลให้ล้าง'); if (unsaved() && !confirm(F.savedId ? 'ยกเลิกการแก้ไขจุดนี้? (ที่บันทึกไว้ก่อนหน้ายังอยู่)' : 'ไม่บันทึกจุดนี้? ข้อมูลที่กรอกจะหายไป')) return; clearPoint(); rerender(); app.toast(F.inc || F.mode === 'loose' ? 'ล้างแล้ว — เริ่มจุดใหม่ได้เลย' : 'ล้างแล้ว'); scrollTo(0, 0); return; }
  if (a === 'next' || a === 'clear') { if (unsaved() && !confirm('จุดนี้ยังไม่บันทึก ล้างทิ้ง?')) return; clearPoint(); const s = $('#fwSite'); if (s) { s.scrollIntoView({ block: 'center' }); s.focus(); } return; }
  const c = calc(); if (!c) { app.toast('ใส่เวลามาตรฐานและเวลาบนกล้องก่อน'); const el = $('#fwRealT'); if (el) el.scrollIntoView({ block: 'center' }); return; }
  if (a === 'copyLine') return app.copyText(lineText(c), 'ข้อความ LINE');
  if (a === 'para') return app.copyText(paraText(c), 'ย่อหน้ารายงาน');
  if (a === 'send') {
    if (busy) return; busy = true; b.disabled = true;
    try {
      const text = lineText(c); await app.copyText(text, 'ข้อความ LINE');
      const fs = F.finds.filter(f => f.photo), files = [];
      if (F.photo || !fs.length) { const bl = await stamp(c); if (bl) files.push(new File([bl], fname(c.real), { type: 'image/jpeg' })); }
      for (let n = 0; n < fs.length; n++) { const bl = await stamp(c, fs[n], n + 1, fs.length); if (bl) files.push(new File([bl], fname(evTimes(c, fs[n]).real, fs[n], n + 1), { type: 'image/jpeg' })); }
      if (!files.length) return app.toast('สร้างภาพไม่สำเร็จ');
      if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share({ files, text }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
      for (const file of files) { const l = document.createElement('a'); l.href = URL.createObjectURL(file); l.download = file.name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); }
      app.toast(`คัดลอกข้อความแล้ว · บันทึกภาพ ${files.length} ภาพไว้ที่ Downloads`);
    } finally { busy = false; b.disabled = false; }
    return;
  }
  if (a === 'save') {
    if (busy) return; busy = true; b.disabled = true;
    const msg = s => { const el = $('#fwSaved'); if (el) { el.hidden = false; el.textContent = s; } };
    const rec = F.inc ? caseRec(F.inc) : (app.drive && !app.readOnly() ? looseRec(c.real) : null), inFolder = !!(rec && rec.camDir); // ไม่ผูกคดี = โฟลเดอร์รวม แยกวัน/จุด
    let up;
    try {
      if (inFolder) { up = navigator.onLine === false ? { n: 1, fail: 1, off: true } : await toFolder(app, c, rec, (k, n) => msg(`⏳ กำลังเก็บภาพลงโฟลเดอร์คดี ${k}/${n} …`)).catch(e => ({ n: 1, fail: 1, moved: !!(e && e.moved) })); }
      else up = await upPhotos(app, (k, n) => msg(`⏳ กำลังเก็บภาพ ${k}/${n} …`));
    } finally { busy = false; b.disabled = false; }
    const where = inFolder ? ` ในโฟลเดอร์ ${winPath(rec.camDir.slice(rec.folder.length - lastSeg(rec.folder).length))}` : '';
    if (up.moved) { F.moved = F.inc; F.savedMsg = ('⚠ ไม่พบโฟลเดอร์คดีนี้ใน OneDrive (อาจถูกย้ายหรือเปลี่ยนชื่อ) — กด 📁 ผูกโฟลเดอร์ใหม่ ด้านบน แล้วกดบันทึกอีกครั้ง'); return rerender(); }
    const photoNote = up.n ? (up.fail ? ` · ⚠ ภาพ ${up.fail} ภาพยังไม่ขึ้น (สัญญาณ) — ระบบจะลองส่งใหม่เอง หรือกด 💾 อีกครั้ง` : ` · เก็บภาพ ${up.n} ภาพแล้ว${where}`) : '';
    const fs = F.finds.filter(f => t(f.desc) || evTimes(c, f).found || (f.rawUp && f.raw) || f.pid), first = fs.find(f => evTimes(c, f).found);
    const item = { id: F.savedId, caseName: F.inc, photoPid: F.photoPid, shape: F.shape, camDir: inFolder ? rec.camDir : '', cmpRaw: F.cmp.rawUp ? F.cmp.raw : '', cmpStamp: F.cmp.stamp, label: [evTitle() || t(F.inc), siteLine()].filter(Boolean).join(' · '), inc: t(F.ev), site: F.site, srv: F.srv, cam: F.cam, map: F.map, lat: F.lat, lng: F.lng, realAt: c.real.toISOString(), camAt: c.cam.toISOString(), offsetSec: Math.round(c.diff / 1000), tolSec: c.tol,
      finds: fs.map(f => { const e = evTimes(c, f); return { desc: t(f.desc), camAt: e.found ? e.cam.toISOString() : '', realAt: e.found ? e.real.toISOString() : '', pid: f.pid || '', tag: t(f.tag), box: f.box, raw: f.rawUp ? f.raw : '', stamp: f.stamp || '' }; }),
      found: fs.map((f, n) => (fs.length > 1 ? `${n + 1}) ` : '') + t(f.desc)).filter(Boolean).join(' '), foundCamAt: first ? evTimes(c, first).cam.toISOString() : '', text: lineText(c), para: paraText(c) };
    try { const id = app.putTimecmp(item); F.savedId = id || ''; F.dirty = false; const n = caseItems(F.inc).findIndex(x => x.id === F.savedId) + 1;
      F.savedMsg = `✅ ${F.inc ? `เก็บในคดี "${F.inc}"` : 'เก็บในรายการ "จุดที่เทียบไว้ (ไม่ผูกคดี)"'} แล้ว${n ? ` — จุดที่ ${n}` : ''} (ดูทุกจุดด้านล่าง · เปิดได้ทุกเครื่อง)${photoNote}`; rerender(); window.TRACE_TIME && window.TRACE_TIME.hist && window.TRACE_TIME.hist(); const s = $('.fw-case') || $('#fwSaved'); if (s) s.scrollIntoView({ block: 'center', behavior: 'smooth' }); app.toast(up.fail ? 'บันทึกแล้ว — ภาพยังไม่ขึ้น จะลองส่งใหม่เองเมื่อมีสัญญาณ' : 'บันทึกแล้ว — กด ➕ จุดถัดไป เพื่อทำจุดต่อไป'); autoRetry(!up.fail);
      if (inFolder && navigator.onLine !== false) { const cn = F.inc, sid = F.savedId; refreshTimeline(cn)
        .then(() => { if (F.savedId === sid && F.savedMsg) { F.savedMsg += ' · อัปเดตไทม์ไลน์ Excel แล้ว'; const el = $('#fwSaved'); if (el) el.textContent = F.savedMsg; } }).catch(() => app.toast('อัปเดตไฟล์ไทม์ไลน์ไม่ได้ — บันทึกครั้งถัดไปจะลองใหม่')); } }
    catch { Q.push(item); F.dirty = false; queueNote(); app.toast(`ไม่มีอินเทอร์เน็ต — พักไว้ ${Q.length} รายการ จะบันทึกเองเมื่อต่อได้ (อย่าปิดหน้านี้)`); }
  }
}
// พักรายการตอนออฟไลน์ (เก็บในหน่วยความจำเท่านั้น ไม่เขียนลงเครื่องแบบไม่เข้ารหัส) → มีอินเทอร์เน็ตแล้วเก็บเข้ารายการเอง
const Q = [];
function queueNote() { const el = $('#fwQueue'); if (el) { el.hidden = !Q.length; el.textContent = `⏳ รอบันทึก ${Q.length} รายการ (ไม่มีอินเทอร์เน็ต) — อย่าปิดหน้านี้`; } }
function flushQueue() {
  if (!Q.length || !A()) return; let n = 0;
  while (Q.length) { try { A().putTimecmp(Q[0]); Q.shift(); n++; } catch { break; } }
  if (n) { queueNote(); window.TRACE_TIME && window.TRACE_TIME.hist && $('#hList') && window.TRACE_TIME.hist(); A().toast(`บันทึกรายการที่พักไว้แล้ว ${n} รายการ`); if ($('#fwCard') && !$('#fwCard').contains(document.activeElement)) rerender(); }
}
setInterval(flushQueue, 10000); addEventListener('online', () => setTimeout(flushQueue, 4000));
addEventListener('beforeunload', e => { if (Q.length) { e.preventDefault(); e.returnValue = ''; } });
// เปิดจุดที่เก็บไว้กลับมาแก้ (ภาพดึงจาก OneDrive ตามมา) — กดบันทึกอีกครั้ง = แก้รายการเดิม ไม่ซ้ำ
function load(x) {
  const d = s => { const v = s ? new Date(s) : null; return v && !isNaN(v) ? inp(v) : ''; };
  const name = cnOf(x); F.mode = name ? 'case' : 'loose'; F.ev = x.inc && x.inc !== name ? x.inc : ''; if (name && !F.newCases.includes(name)) F.newCases.push(name);
  Object.assign(F, { inc: name, site: x.site || '', srv: x.srv || '', cam: x.camName || '', map: x.map || '', lat: x.lat || '', lng: x.lng || '', tol: String(x.tolSec ?? F.tol), open: -1, savedId: x.id || '', savedMsg: '', dirty: false });
  setDT('real', d(x.real)); setDT('camT', d(x.cam)); setDT('want', '');
  for (const f of F.finds) if (f.url) URL.revokeObjectURL(f.url);
  const src = Array.isArray(x.finds) && x.finds.length ? x.finds : (x.found || x.foundCamAt) ? [{ desc: x.found, camAt: x.foundCamAt }] : [];
  const r0 = x.caseName ? caseRec(x.caseName) : null, camDir = (r0 && r0.camDir) || x.camDir || ''; // คดีที่ผูกโฟลเดอร์ใหม่ (ย้าย/เปลี่ยนชื่อ) → อ่านภาพจากที่ใหม่
  F.finds = src.map(f => { const p = d(f.camAt).split(' '); return newFind({ desc: f.desc || '', d: p[1] ? p[0] : '', tm: p[1] || '', pid: f.pid || '', tag: f.tag || '', box: f.box || null, raw: camDir ? f.raw || '' : '', rawUp: !!(camDir && f.raw), stamp: f.stamp || '' }); });
  F.cmp = { raw: camDir ? x.cmpRaw || '' : '', rawUp: !!(camDir && x.cmpRaw), stamp: x.cmpStamp || '' };
  if (x.shape === 'oval' || x.shape === 'rect') F.shape = x.shape;
  const has = o => (o.raw && camDir) || o.pid, want = [has({ raw: F.cmp.raw, pid: x.photoPid }), ...F.finds.map(has)].filter(Boolean).length;
  setPhoto(null, want ? '⏳ กำลังโหลดภาพที่บันทึกไว้ …' : 'จุดนี้ไม่มีภาพเก็บไว้ — ถ่าย/เลือกใหม่ได้', x.photoPid);
  F.pick = null; const c = $('#fwCard'); if (c) { c.open = true; c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  if (want) loadPhotos(x.id, want, camDir);
}
// ดึงภาพของจุดที่เปิด: จากโฟลเดอร์คดี (ภาพกล้อง\) หรือภาพเข้ารหัสใน TRACE — ถ้าระหว่างโหลดเปลี่ยนไปจุดอื่นแล้ว ทิ้งผล
async function loadPhotos(id, want, camDir) {
  const app = A(); if (!app || !app.getPhoto) return; let got = 0;
  const get = async (raw, pid) => { try { const bl = raw && camDir ? await app.drive().getFile(`${camDir}/${LAY(camDir).raw}/${raw}`) : pid ? await app.getPhoto(pid) : null; if (bl) got++; return bl; } catch { return null; } };
  const still = () => F.savedId === id;
  const finds = F.finds.slice(), pid0 = F.photoPid;
  const main = F.cmp.raw || pid0 ? await get(F.cmp.raw, pid0) : null; if (!still()) return;
  for (const f of finds) { if (!f.pid && !f.raw) continue; const bl = await get(f.raw, f.pid); if (!still()) return; if (bl && F.finds.includes(f) && !f.photo) { f.photo = bl; f.url = URL.createObjectURL(bl); } }
  const note = got === want ? 'เปิดจุดที่บันทึกไว้ — ภาพครบ' : `เปิดจุดที่บันทึกไว้ — โหลดภาพได้ ${got}/${want} (สัญญาณ/ภาพหาย)`;
  if (main && !F.photo) setPhoto(main, note, pid0); else { F.photoNote = note; rerender(); }
}
// ส่งออกเป็นไฟล์ตาราง (CSV ภาษาไทย เปิดใน Excel ได้) — ใส่ชื่อแฟ้ม = เฉพาะแฟ้มนั้น
function exportCsv(caseName) {
  const items = (caseName !== undefined ? caseItems(caseName) : fieldItems().reverse()); if (!items.length) return A().toast('ยังไม่มีจุดที่บันทึกไว้');
  const D = s => { const v = s ? new Date(s) : null; return v && !isNaN(v) ? `${thShort(v)} ${hms(v)}` : ''; };
  const head = ['ลำดับ', 'แฟ้มคดี', 'จุดติดตั้งกล้อง', 'เครื่องบันทึก', 'ช่องกล้อง', 'พิกัด', 'ลิงก์แผนที่', 'เวลาจริง (ขณะเทียบ)', 'เวลากล้อง (ขณะเทียบ)', 'ผลต่าง (วินาที, ลบ = กล้องช้ากว่า)', 'ผลการเทียบ', 'ภาพที่พบ', 'เวลากล้อง (ขณะพบ)', 'เวลาจริง (ขณะพบ)', 'สิ่งที่พบ', 'อุปกรณ์ที่บันทึก'];
  const rows = [];
  items.forEach((x, i) => { const off = +x.offsetSec || 0, base = [i + 1, cnOf(x) || '(ไม่ผูกคดี)', x.site, x.srv, x.camName, x.lat ? `${x.lat}, ${x.lng}` : '', x.map, D(x.real), D(x.cam), off, off === 0 ? 'กล้องตรงกับเวลาจริง' : `กล้อง${off < 0 ? 'ช้ากว่า' : 'เร็วกว่า'}เวลาจริง ${dur(off * 1000)}`];
    const fs = Array.isArray(x.finds) && x.finds.length ? x.finds : (x.found || x.foundCamAt) ? [{ desc: x.found, camAt: x.foundCamAt, realAt: x.foundCamAt ? new Date(new Date(x.foundCamAt).getTime() - off * 1000).toISOString() : '' }] : [];
    const dev = x.from === 'mobile' ? 'โทรศัพท์มือถือ' : 'คอมพิวเตอร์';
    if (!fs.length) rows.push([...base, '', '', '', '', dev]);
    fs.forEach((f, n) => rows.push([...(n ? base.map((v, j) => j === 0 ? i + 1 : '') : base), fs.length > 1 ? n + 1 : '', D(f.camAt), D(f.realAt), f.desc, dev])); });
  const q = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) && typeof v !== 'number' ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
  const csv = '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
  const n = new Date(), l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  l.download = `${caseName ? `แฟ้ม ${caseName}`.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60) : caseName === '' ? 'จุดเทียบเวลา (ไม่ผูกคดี)' : 'ตารางเทียบเวลากล้อง'} ${n.getFullYear() + 543}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}.csv`; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 4000);
  A().toast(`ส่งออก ${items.length} จุดแล้ว (โฟลเดอร์ Downloads / ไฟล์)`);
}
window.TRACE_FIELD = { unsaved: () => unsaved(),
  back: () => { if (!F.mode) return false; // ปุ่ม ← กลับ ของแอป: ถอยจากหน้าจุด/เลือกคดี → หน้าเลือกแบบ (ถามก่อนถ้ายังไม่บันทึก)
    if (unsaved() && !confirm('จุดนี้ยังไม่ได้บันทึก — กลับโดยไม่บันทึก?\n\nกด OK = กลับ (ข้อมูลที่กรอกหาย)\nกด ยกเลิก = อยู่ต่อ')) return true;
    clearPoint(); F.mode = ''; F.inc = ''; F.ev = ''; F.pick = null; F.allCases = false; rerender(); scrollTo(0, 0); return true; }, rescan: () => Object.assign(SCAN, { list: [], batches: [], muleRoot: '', busy: false, done: false }), mount, load, exportCsv, refreshTimeline, caseOf: x => cnOf(x), parseTh, calc: () => calc(), _F: F, _t: { lineText, paraText, ownShots, fromLine, thDate, evTimes, coordsFrom, exifDate, dur, maskD, maskT, setDT, newFind } }; // _t = ให้ tests/unit-field.cjs ตรวจสูตร
})();
