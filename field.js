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
  photo: null, photoUrl: '', photoNote: '', photoPid: '', cmp: { raw: '', rawUp: false, stamp: '' }, finds: [], open: -1, shape: localStorage.getItem('tr-shape') || 'oval', savedId: '', savedMsg: '', dirty: false, newCases: [], pick: null,
  addr: '', road: '', manual: false, choosing: '', editReal: false, camDay: false, lastCase: localStorage.getItem('tr-lastcase') || '', mvFrom: '', mvIds: [], board: '', bsel: '', bpick: new Set(), fromBoard: '', bWant: '' };
const IS_TEST = typeof location !== 'undefined' && location.hostname === '127.0.0.1' && /[?&]test=1/.test(location.search);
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
try { F.stpos = localStorage.getItem('tr-stpos') || 'bottom'; } catch { F.stpos = 'bottom'; }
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
const siteLine = () => [t(F.site) ? `กล้อง ${t(F.site)}` : t(F.road) ? `กล้อง ${t(F.road)}` : 'กล้อง', t(F.srv), t(F.cam)].filter(Boolean).join(' · ');
// หัวรายงาน = ช่อง "เหตุ" · ไม่ใส่ = ชื่อแฟ้มคดี (ตัดวันที่ ปป-ดด-วว หน้าชื่อโฟลเดอร์ออก)
const mapUrl = () => /^https?:\/\//i.test(t(F.map)) ? t(F.map) : F.lat && F.lng ? `https://maps.google.com/?q=${F.lat},${F.lng}` : '';
const evTitle = () => (t(F.ev) || t(F.inc).replace(/^\d{2}-\d{2}-\d{2}\s+/, '')).replace(/^เหตุ\s*:?\s*/, '');
// แบบรายงาน LINE ของโต้ — บรรทัดสั้น ไม่ตกบรรทัดบน iPhone (เวลาที่พบ 1 บรรทัด รายละเอียดขึ้นบรรทัดใหม่)
function lineText(c, only) { // only = [] (เทียบเวลาอย่างเดียว) / [ภาพที่พบ 1 ภาพ] สำหรับส่งแยก
  const fs = only || usedFinds(c), head = evTitle() ? `เหตุ: ${evTitle()}` : '';
  const tl = (lab, d) => `${lab}\n     ${thShort(d)} เวลา ${hms(d)} น.`; // หัวข้อ 1 บรรทัด วันเวลา 1 บรรทัด — จอ iPhone ไม่ตัดกลางวันเวลา
  if (fs.length <= 1) { const f = fs[0], e = evTimes(c, f);
    return [head, `📍 จุด : ${siteLine()}`, mapUrl() && `🗺️ แผนที่ : ${mapUrl()}`, t(F.addr) && `🏠 ที่ตั้ง : ${t(F.addr)}`, tl('🕗 เวลากล้อง', e.cam), tl('🕗 เวลามาตรฐาน', e.real), `⏰ : ${c.res}`,
      f && t(f.desc) ? `🔍 : จากการตรวจสอบภาพจากกล้องวงจรปิด พบ ${t(f.desc)}` : ''].filter(Boolean).join('\n'); }
  return [head, `📍 จุด : ${siteLine()}`, mapUrl() && `🗺️ แผนที่ : ${mapUrl()}`, t(F.addr) && `🏠 ที่ตั้ง : ${t(F.addr)}`, tl('🕗 เวลากล้อง', c.cam), tl('🕗 เวลามาตรฐาน', c.real), `⏰ : ${c.res}`, '🔍 : จากการตรวจสอบภาพจากกล้องวงจรปิด พบ',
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
  app.toast(`ผูกคดีกับโฟลเดอร์ ${name} แล้ว`); if (!chosen()) rerender();
}
// เลือกแฟ้มเสร็จ (ตอนกด "เก็บเข้าแฟ้มคดี" หรือ "ย้าย") → ทำต่อเอง
function chosen() {
  const mode = F.choosing; if (!mode) return false; F.choosing = ''; F.pick = null; F.create = '';
  const target = F.inc; if (target) { F.lastCase = target; localStorage.setItem('tr-lastcase', target); }
  if (mode === 'move') { F.inc = F.mvFrom; const ids = F.mvIds.slice(); rerender(); A().toast('⏳ กำลังย้าย …');
    movePoints(ids, target).then(r => { if (r.ok && ids.includes(F.savedId)) { F.inc = target; F.savedMsg = ''; } if (r.ok && F.board === LOOSE && target) { F.board = target; F.bsel = ''; } // ย้ายจากจุดที่เก็บไว้ → เปิดแฟ้มปลายทางให้เห็นเลย
      rerender(); A().toast(r.bad ? `ย้ายได้ ${r.ok} จุด · ไม่สำเร็จ ${r.bad} จุด (ต้องมีอินเทอร์เน็ต ลองใหม่)` : `ย้าย ${r.ok} จุด${target ? `เข้าแฟ้ม "${target}"` : 'ไปจุดที่เก็บไว้'} แล้ว`);
      if (window.TRACE_TIME && window.TRACE_TIME.hist && $('#hList')) window.TRACE_TIME.hist(); });
    return true; }
  rerender(); setTimeout(() => doSave(null), 0); return true;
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
  if (F.choosing && !F.pick && !F.create) rerender();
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
  return `<div class="fw-case-h"><b>${F.choosing === 'move' ? `📦 ย้าย ${F.mvIds.length} จุด ไปแฟ้มคดีไหน?` : '📁 เก็บเข้าแฟ้มคดีไหน?'}</b><button type="button" class="ghost" data-f="cancelpick">ยกเลิก</button></div>
   ${F.choosing === 'move' && F.mvFrom ? '<button type="button" class="fw-menu" data-f="mvloose"><b>📌 กลับไปเป็นจุดที่เก็บไว้</b><small>เอาออกจากแฟ้มคดีนี้ (ภาพย้ายไปโฟลเดอร์จุดที่เก็บไว้)</small></button>' : ''}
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
// ---- 📁 แฟ้มคดี (กระดานงาน): แฟ้มทั้งหมด → เปิดแฟ้ม = เห็นทุกจุด · แตะจุด = เปิดดู / เพิ่มภาพที่พบ / ย้ายแฟ้ม / ลบ ----
// F.board: '' = ไม่เปิด · '*' = รายชื่อแฟ้ม · LOOSE = จุดที่เก็บไว้ · ชื่อแฟ้ม = แฟ้มนั้น
const LOOSE = '\u0001loose';
const looseItems = () => fieldItems().filter(x => !cnOf(x)).sort((a, b) => String(b.real || b.createdAt).localeCompare(String(a.real || a.createdAt)));
const thWhen = s => { const d = s ? new Date(s) : null; return d && !isNaN(d) ? `${thShort(d)} ${hms(d).slice(0, 5)} น.` : ''; };
function boardCases() { // แฟ้มที่มีจุด + แฟ้มที่ผูกไว้ เรียงงานล่าสุดก่อน
  const names = new Set([...caseRecs().map(r => t(r.name)), ...fieldItems().map(cnOf)].filter(Boolean));
  const act = n => { const r = caseRec(n); return r ? caseActT(r) : Math.max(0, ...caseItems(n).map(x => Date.parse(x.updatedAt || x.createdAt || '') || 0)); };
  const all = [...names].map(n => ({ n, r: caseRec(n), xs: caseItems(n), at: act(n) })).sort((a, b) => b.at - a.at);
  return { on: all.filter(c => !(c.r && c.r.done)), done: all.filter(c => c.r && c.r.done) };
}
function bwAt(off) { // เวลาที่ต้องเปิดดูในกล้องนี้ = เวลามาตรฐานที่อยากดู + ค่าที่กล้องคลาด
  const m = t(F.bWant).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/); if (!m || +m[1] > 23 || +m[2] > 59) return '';
  const s = ((+m[1] * 3600 + +m[2] * 60 + +(m[3] || 0) + (+off || 0)) % 86400 + 86400) % 86400;
  return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(pad).join('.');
}
function bwShow() { document.querySelectorAll('#fwCard .fw-bw').forEach(el => { const at = bwAt(el.dataset.off); el.hidden = !at; el.innerHTML = at ? `👉 เปิดดูในกล้องนี้เวลา <b>${at} น.</b>` : ''; }); }
function ptCard(x, i, loose) {
  const off = +x.offsetSec || 0, fs = x.finds || [], open = F.bsel === x.id;
  return `<div class="fw-pt${open ? ' on' : ''}" data-f="bsel" data-id="${esc(x.id)}">
    ${loose ? `<label class="hsel" data-stop="1"><input type="checkbox" data-bck="${esc(x.id)}"${F.bpick.has(x.id) ? ' checked' : ''} aria-label="เลือกจุดนี้"></label>` : `<span class="fw-pt-no">${i + 1}</span>`}
    <div class="fw-pt-b"><b>📍 ${esc(x.site || 'ไม่ระบุจุด')}</b>
     <div class="fw-pt-r">⏰ กล้อง${esc(offRes(off))}</div>
     <small class="muted">🕗 เทียบเมื่อ ${esc(thWhen(x.real))}${x.addr ? ` · ${esc(x.addr)}` : ''}${x.by ? ` · โดย ${esc(x.by)}` : ''}</small>
     ${fs.length ? `<div class="fw-pt-f">🎯 พบ ${fs.length} ภาพ${fs.slice(0, 3).map(f => `<br><small>• ${esc(thWhen(f.realAt) || 'ไม่มีเวลา')}${f.desc ? ' — ' + esc(String(f.desc).slice(0, 60)) : ''}</small>`).join('')}${fs.length > 3 ? '<br><small class="muted">…</small>' : ''}</div>` : ''}
     <div class="fw-bw" data-off="${off}" hidden></div>
     ${open ? `<div class="fw-pt-acts" data-stop="1"><button type="button" class="pri" data-f="bopen" data-id="${esc(x.id)}">👁 เปิดดู / แก้ไข</button><button type="button" class="gold" data-f="bfind" data-id="${esc(x.id)}">🎯 เพิ่มภาพที่พบ</button>
       <button type="button" data-f="bmove" data-id="${esc(x.id)}">${loose ? '📁 ย้ายเข้าแฟ้มคดี' : '📦 ย้ายไปแฟ้มอื่น'}</button><button type="button" class="ghost danger" data-f="bdel" data-id="${esc(x.id)}">🗑 ลบ</button></div>` : '<small class="muted fw-pt-tap">แตะเพื่อเปิดดู · เพิ่มภาพที่พบ · ย้าย</small>'}</div></div>`;
}
const bwBox = () => `<label class="fw-bwin">🔎 เหตุเกิดเวลา (เวลามาตรฐาน) — ดูว่าแต่ละกล้องต้องเปิดเวลาไหน<input id="fwBWant" value="${esc(F.bWant)}" placeholder="ชช:นน:วว" inputmode="numeric" autocomplete="off"></label>`;
function boardHtml() {
  const head = (title, back) => `<div class="fw-bhead"><button type="button" class="ghost" data-f="board" data-n="${back}">← ${back === '' ? 'กล้อง' : 'แฟ้มทั้งหมด'}</button><b>${title}</b></div>`;
  if (F.board === '*') {
    const { on, done } = boardCases(), L = looseItems();
    const row = c => `<button type="button" class="fw-folder" data-f="board" data-n="${esc(c.n)}"><span class="ic">📁</span><span><b>${esc(c.n)}</b><small class="muted">${c.xs.length} จุด${c.xs.reduce((k, x) => k + (x.finds || []).length, 0) ? ` · 🎯 ${c.xs.reduce((k, x) => k + (x.finds || []).length, 0)} ภาพที่พบ` : ''}${c.xs.length ? ` · ล่าสุด ${esc(thWhen(c.xs[c.xs.length - 1].real))}` : ''}${c.r && c.r.folder ? '' : ' · ⚠ ยังไม่ผูกโฟลเดอร์'}</small></span><span class="go">›</span></button>`;
    return `${head('📁 แฟ้มคดี', '')}
     <button type="button" class="fw-folder loose" data-f="board" data-n="${LOOSE}"><span class="ic">📌</span><span><b>จุดที่เก็บไว้ (ยังไม่เข้าแฟ้ม)</b><small class="muted">${L.length} จุด · เลือกแล้วย้ายเข้าแฟ้มคดีได้</small></span><span class="go">›</span></button>
     ${on.length ? on.map(row).join('') : '<p class="muted">ยังไม่มีแฟ้มคดี — ถ่ายภาพเทียบเวลาแล้วกด 📁 เก็บเข้าแฟ้มคดี</p>'}
     ${done.length ? `<details class="fw-donebox"><summary class="muted">แฟ้มที่ปิดแล้ว (${done.length})</summary>${done.map(row).join('')}</details>` : ''}`;
  }
  if (F.board === LOOSE) {
    const L = looseItems();
    return `${head('📌 จุดที่เก็บไว้', '*')}
     <small class="muted">จุดที่เทียบไว้ตอนยังไม่รู้ว่าเป็นคดีไหน · ติ๊กเลือกแล้วกดย้าย หรือแตะจุดเพื่อเปิดดู</small>
     ${L.length ? `<div class="hsel-bar"><button type="button" data-f="ball">${F.bpick.size === L.length ? 'ไม่เลือก' : 'เลือกทั้งหมด'}</button><button type="button" class="gold" data-f="bmv"${F.bpick.size ? '' : ' disabled'}>📁 ย้ายเข้าแฟ้มคดี${F.bpick.size ? ` (${F.bpick.size} จุด)` : ''}</button></div>${bwBox()}${L.map((x, i) => ptCard(x, i, true)).join('')}`
      : '<p class="muted">ยังไม่มีจุดที่เก็บไว้</p>'}`;
  }
  const n = F.board, r = caseRec(n), xs = caseItems(n), nf = xs.reduce((k, x) => k + (x.finds || []).length, 0);
  return `${head('📁 ' + esc(n), '*')}
   <div class="fw-bstat"><span><b>${xs.length}</b> จุดที่เทียบเวลา</span><span><b>${nf}</b> ภาพที่พบ</span>${xs.length ? `<span>ล่าสุด <b>${esc(thWhen(xs[xs.length - 1].real))}</b></span>` : ''}</div>
   <small class="muted">${r && r.folder ? `📂 ${esc(winPath(r.camDir || r.folder))}` : '⚠ แฟ้มนี้ยังไม่ผูกโฟลเดอร์คดี (ภาพเก็บใน TRACE)'}</small>
   <div class="fw-main"><button type="button" class="gold" data-f="bnew">📷 เทียบเวลาจุดใหม่ เข้าแฟ้มนี้</button><button type="button" data-f="bcsv">📊 ตาราง Excel</button>
    ${r && r.camDir ? '<button type="button" data-f="btl">🔄 อัปเดตไทม์ไลน์ในโฟลเดอร์</button>' : '<button type="button" data-f="blink">📂 ผูกโฟลเดอร์คดี</button>'}<button type="button" class="ghost" data-f="${r && r.done ? 'bundo' : 'bdone'}">${r && r.done ? '↩ เปิดแฟ้มนี้ใหม่' : '✅ คดีนี้เสร็จแล้ว (ปิดแฟ้ม)'}</button></div>
   ${xs.length ? bwBox() + xs.map((x, i) => ptCard(x, i, false)).join('') : '<p class="muted">ยังไม่มีจุดในแฟ้มนี้ — กด 📷 เทียบเวลาจุดใหม่</p>'}`;
}
function boardGo(n) { F.board = n; F.bsel = ''; F.bpick = new Set(); rerender(); const c = $('#fwCard'); if (c) c.scrollIntoView({ block: 'start' }); }
async function boardClick(a, b) {
  const app = A(), x = b.dataset.id ? fieldItems().find(y => y.id === b.dataset.id) : null;
  if (a === 'board') { const n = b.dataset.n;
    if (n && !F.board && (F.photo || F.savedId || F.manual)) { if (unsaved() && !confirm('จุดนี้ยังไม่ได้บันทึก — ทิ้งแล้วไปที่แฟ้มคดี?')) return; clearPoint(); }
    if (n) camStop(); F.fromBoard = ''; return boardGo(n); }
  if (a === 'bsel') { F.bsel = F.bsel === b.dataset.id ? '' : b.dataset.id; rerender(); bwShow(); return; }
  if (a === 'ball') { const L = looseItems(); F.bpick = F.bpick.size === L.length ? new Set() : new Set(L.map(y => y.id)); return rerender(); }
  if (a === 'bmv') { if (!F.bpick.size) return; F.inc = ''; const ids = [...F.bpick]; F.bpick = new Set(); return window.TRACE_FIELD.moveMany(ids); }
  if ((a === 'bopen' || a === 'bfind') && x) { const from = F.board; F.board = ''; load(x); F.fromBoard = from;
    if (a === 'bfind') setTimeout(() => { const s = $('.fw-finds'); if (s) s.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 400); return; }
  if (a === 'bmove' && x) { if (navigator.onLine === false || app.readOnly()) return app.toast('ต้องต่ออินเทอร์เน็ตก่อนย้าย'); F.inc = cnOf(x); return window.TRACE_FIELD.moveMany([x.id]); }
  if (a === 'bdel' && x) { if (!confirm(`ลบจุด "${x.site || 'ไม่ระบุจุด'}"?\n(ภาพในโฟลเดอร์คดีไม่ถูกลบ)`)) return;
    try { app.delTimecmp(x.id); F.bsel = ''; rerender(); bwShow(); refreshTimeline(cnOf(x)).catch(() => {}); window.TRACE_TIME && window.TRACE_TIME.hist && window.TRACE_TIME.hist(); app.toast('ลบแล้ว'); } catch { app.toast('ไม่มีอินเทอร์เน็ต ลบไม่ได้'); } return; }
  const n = F.board, r = caseRec(n);
  if (a === 'bnew') { F.lastCase = n; localStorage.setItem('tr-lastcase', n); F.board = ''; F.fromBoard = ''; rerender(); scrollTo(0, 0); return app.toast(`ถ่ายแล้วกด 📁 เก็บเข้า "${shortCase(n)}" ได้เลย`); }
  if (a === 'bcsv') return exportCsv(n);
  if (a === 'btl') { if (navigator.onLine === false || app.readOnly()) return app.toast('ต้องต่ออินเทอร์เน็ตก่อน'); b.disabled = true; app.toast('กำลังอัปเดตไทม์ไลน์…');
    return refreshTimeline(n).then(ok => app.toast(ok ? 'อัปเดตไทม์ไลน์ Excel ในโฟลเดอร์คดีแล้ว' : 'แฟ้มนี้ไม่ได้ผูกโฟลเดอร์')).catch(() => app.toast('อัปเดตไม่ได้ — ลองใหม่')).finally(() => { b.disabled = false; }); }
  if (a === 'blink') { if (!app.drive || app.readOnly()) return app.toast('ต้องต่ออินเทอร์เน็ตก่อน'); F.inc = n; return openPick('link'); }
  if ((a === 'bdone' || a === 'bundo') && r) { if (a === 'bdone' && !confirm(`ปิดแฟ้ม "${n}"? (ข้อมูลอยู่ครบ เปิดใหม่ได้ที่ "แฟ้มที่ปิดแล้ว")`)) return;
    try { app.putCase({ ...r, done: a === 'bdone' ? new Date().toISOString() : '' }); } catch (e) { return app.toast(linkErr(e)); } return a === 'bdone' ? boardGo('*') : rerender(); }
  if ((a === 'bdone' || a === 'bundo') && !r) return app.toast('แฟ้มนี้ยังไม่ได้ผูกโฟลเดอร์ — ปิดแฟ้มไม่ได้');
}
// ---- หน้าจอ: กล้อง (ยังไม่มีจุด) → จุด (ใส่เวลากล้อง ผล ส่งไลน์ เก็บ) · เลือกแฟ้ม (ตอนกดเก็บ/ย้าย) ----
const shortCase = n => { const s = t(n).replace(/^\d{2}-\d{2}-\d{2}\s+/, ''); return s.length > 26 ? s.slice(0, 25) + '…' : s; };
const lastCaseOk = () => F.lastCase && caseNames().includes(F.lastCase) && !(caseRec(F.lastCase) || {}).done ? F.lastCase : '';
function camHtml() {
  return `<div class="fw-cam" id="fwCamBox"><video id="fwVid" playsinline muted autoplay></video>
    <div class="fw-ov" aria-hidden="true"><b id="fwOvT"></b><span id="fwOvG">${GPS ? `${GPS.lat.toFixed(6)}, ${GPS.lng.toFixed(6)}` : '📡 กำลังหาตำแหน่ง…'}</span><span id="fwOvA">${GPS && GPS.area ? esc(GPS.area) : ''}</span></div>
    <div class="fw-zoom" id="fwZoom"></div><div class="fw-camerr" id="fwCamErr"${CAM.err ? '' : ' hidden'}>${camErrHtml()}</div><div class="fw-flash" id="fwFlash"></div></div>
   <div class="fw-shutrow"><label class="fw-btn">🖼️ อัลบั้ม<input type="file" accept="image/*" id="fwPick" hidden></label>
    <button type="button" class="fw-shut" data-f="shut" aria-label="ถ่ายภาพเทียบเวลา"></button>
    <label class="fw-btn">📷 กล้องมือถือ<input type="file" accept="image/*" capture="environment" id="fwShot" hidden></label></div>
   <div class="fw-camfoot"><button type="button" class="gold" data-f="board" data-n="*">📁 แฟ้มคดี</button><button type="button" data-f="board" data-n="${LOOSE}">📌 จุดที่เก็บไว้${looseItems().length ? ` (${looseItems().length})` : ''}</button><button type="button" data-f="gocalc">🧮 คำนวณเวลา</button><button type="button" class="ghost" data-f="manual">✍️ ไม่มีภาพ พิมพ์เวลาเอง</button></div>
   <div class="warn" id="fwQueue"${Q.length ? '' : ' hidden'}>⏳ รอบันทึก ${Q.length} รายการ (ไม่มีอินเทอร์เน็ต) — อย่าปิดหน้านี้</div>`;
}
function html() {
  const v = k => esc(F[k]);
  const dtIn = (idD, kD, idT, kT, phD) => `<input id="${idD}" value="${v(kD)}" placeholder="${esc(phD || 'วว/ดด/ปปปป')}" inputmode="numeric" autocomplete="off" aria-label="วันที่"><input id="${idT}" value="${v(kT)}" placeholder="ชช:นน:วว" inputmode="numeric" autocomplete="off" aria-label="เวลา">`;
  const shell = body => `<section class="tcard fw" id="fwCard">${body}</section>`;
  if (F.choosing || F.pick) return shell(F.create && !F.pick ? createHtml() : F.pick ? pickHtml() : chooseHtml());
  if (SEND.on && calc()) return shell(sendHtml());
  if (F.board) return shell(boardHtml());
  if (!F.photo && !F.savedId && !F.manual && !F.photoNote) return shell(camHtml());
  const saved = !!F.savedId, items = F.inc ? caseItems(F.inc) : [], rec = F.inc ? caseRec(F.inc) : null, lc = lastCaseOk();
  const realTxt = F.real ? `${esc(F.realD)} เวลา ${esc(F.realT)} น.` : 'ยังไม่มี';
  return shell(`<div class="fw-bar"><span>${saved ? (F.inc ? `📁 <b>${esc(F.inc)}</b>` : '📌 <b>จุดที่เก็บไว้</b> (ยังไม่อยู่ในแฟ้มคดี)') : '⏱️ <b>เทียบเวลา</b> — ยังไม่ได้เก็บ'}</span><button type="button" class="pri fw-sendtop" data-f="send">💬 ส่งไลน์</button></div>
   ${F.photoUrl ? `<img src="${esc(F.photoUrl)}" class="prev fw-prev" alt="ภาพหน้าจอกล้อง" data-f="zoomimg"><div class="row"><small class="muted">แตะภาพเพื่อขยายดูเลขเวลา</small><button type="button" class="ghost" data-f="rot" data-i="-1">🔄 หมุนภาพ</button></div>` : ''}${F.photoNote ? `<small class="muted">${esc(F.photoNote)}</small>` : ''}
   <div class="fw-realline">🕗 เวลามาตรฐาน <b>${realTxt}</b> <button type="button" class="ghost" data-f="editreal">${F.editReal || !F.real ? 'ซ่อน' : 'แก้'}</button></div>
   <div class="fw-dt"${F.editReal || !F.real ? '' : ' hidden'}><b>เวลามาตรฐาน</b>${dtIn('fwRealD', 'realD', 'fwRealT', 'realT')}<button type="button" data-f="now">ตอนนี้</button></div>
   <label class="fw-camtime"><b>เวลาที่กล้องแสดง</b><input id="fwCamTm" value="${v('camTm')}" placeholder="ชช:นน:วว" inputmode="numeric" autocomplete="off"></label>
   ${F.camDay || t(F.camD) ? `<label>วันที่บนกล้อง<input id="fwCamD" value="${v('camD')}" placeholder="วว/ดด/ปปปป" inputmode="numeric" autocomplete="off"></label>` : '<button type="button" class="ghost fw-small" data-f="camday">📅 วันที่บนกล้องไม่ใช่วันนี้</button>'}
   <div class="res fw-big" id="fwRes" role="status"></div>
   <div class="fw-want"><label>🔎 อยากดูเหตุการณ์เวลามาตรฐานกี่โมง?<input id="fwWantT" value="${v('wantT')}" placeholder="ชช:นน:วว" inputmode="numeric" autocomplete="off"></label>${t(F.wantD) || F.wantDay ? `<label>วันที่ (ถ้าไม่ใช่วันเดียวกับที่เทียบ)<input id="fwWantD" value="${v('wantD')}" placeholder="วว/ดด/ปปปป" inputmode="numeric" autocomplete="off"></label>` : ''}<div id="fwWantRes" class="fw-wantres" hidden></div>${t(F.wantD) || F.wantDay ? '' : '<button type="button" class="ghost fw-small" data-f="wantday">📅 คนละวันกับที่เทียบ</button>'}</div>
   <label>ชื่อจุดกล้อง<input id="fwSite" value="${v('site')}" placeholder="${esc(F.road ? `เช่น ${F.road}` : 'เช่น หน้าเซเว่นเทพารักษ์')}"></label>
   <small class="muted" id="fwCoord">${F.addr ? `🏠 ${esc(F.addr)}<br>` : ''}${F.lat ? `พิกัด ${esc(F.lat)}, ${esc(F.lng)}` : ''}</small>${F.lat ? '' : '<button type="button" class="ghost fw-small" data-f="gps">📡 ใส่ตำแหน่งตอนนี้</button>'}
   ${saved || F.finds.length ? `<div class="fw-finds"><h4 class="fw-h">🎯 ภาพที่พบในกล้อง${F.finds.length ? ` (${F.finds.length})` : ''}</h4>
    ${F.finds.map(findHtml).join('')}
    <div class="row"><label class="fw-btn gold">📷 เพิ่มภาพที่พบ (ถ่ายภาพ)<input type="file" accept="image/*" capture="environment" id="fwFShot" hidden></label><label class="fw-btn">🖼️ เพิ่มภาพที่พบ (จากอัลบั้ม)<input type="file" accept="image/*" multiple id="fwFPick" hidden></label><button type="button" class="ghost" data-f="fadd">✍️ ไม่มีภาพ พิมพ์เอง</button></div>
    <small class="muted">${F.finds.length ? 'ใส่รายละเอียด + เวลาบนกล้องตอนพบ แอปแปลงเป็นเวลามาตรฐานให้ · เสร็จแล้วกด 💾 บันทึก ด้านล่าง' : 'เช่น ภาพคนร้าย รถ — ใส่เวลาบนกล้อง แอปแปลงเป็นเวลามาตรฐานให้'}</small></div>` : ''}
   ${saved ? `<div class="warn fw-unsaved" id="fwUnsaved"${F.dirty ? '' : ' hidden'}>⚠ มีการแก้ไข/ภาพที่พบใหม่ ยังไม่ได้บันทึก — กด 💾 บันทึก ด้านล่าง</div><div class="fw-main"><button type="button" class="gold fw-savebtn${F.dirty ? '' : ' clean'}" data-f="save">${F.dirty ? '💾 บันทึก' : '✅ บันทึกแล้ว'}</button>
      <button type="button" data-f="board" data-n="${esc(F.fromBoard || (F.inc ? F.inc : LOOSE))}">📁 ${F.inc ? `ดูแฟ้ม "${esc(shortCase(F.inc))}"` : 'ดูจุดที่เก็บไว้'}</button><button type="button" class="gold fw-next" data-f="next">➕ จุดถัดไป</button></div>`
    : `<div class="fw-main">
      <button type="button" class="gold" data-f="${lc ? 'saveCase' : 'cpick'}">📁 ${lc ? `เก็บเข้า "${esc(shortCase(lc))}"` : 'เก็บเข้าแฟ้มคดี'}</button>${lc ? '<button type="button" class="ghost" data-f="cpick">📁 เก็บเข้าแฟ้มอื่น…</button>' : ''}
      <button type="button" data-f="saveLoose">📌 เก็บจุดไว้ก่อน</button><button type="button" class="ghost danger fw-discard" data-f="discard">🗑️ ทิ้ง</button></div>`}
   <div class="ok fw-saved" id="fwSaved"${F.savedMsg ? '' : ' hidden'}>${esc(F.savedMsg)}</div>
   <div class="warn" id="fwQueue"${Q.length ? '' : ' hidden'}>⏳ รอบันทึก ${Q.length} รายการ (ไม่มีอินเทอร์เน็ต) — อย่าปิดหน้านี้</div>
   <details class="fw-more"><summary class="muted">เพิ่มเติม: หัวรายงาน · แผนที่ · เครื่องบันทึก · ข้อความ LINE · Excel</summary><div>
    <label>เหตุ (หัวรายงาน LINE)<input id="fwEv" value="${v('ev')}" placeholder="${esc(F.inc ? shortCase(F.inc) : 'เช่น ชิงทรัพย์ร้านทอง เทพารักษ์')}" aria-label="เหตุ"></label>
    <input id="fwMap" value="${v('map')}" placeholder="วางลิงก์ Google Maps หรือพิกัด" inputmode="url" aria-label="ลิงก์ Google Maps">
    <div class="grid2"><input id="fwSrv" value="${v('srv')}" placeholder="เครื่องบันทึก เช่น เซิร์ฟเวอร์ 1" aria-label="เครื่องบันทึก"><input id="fwCam" value="${v('cam')}" placeholder="ช่องกล้อง เช่น ช่อง 3" aria-label="ช่องกล้อง"></div>
    <b>ข้อความไลน์</b><pre class="res fw-line" id="fwLine"></pre>
    <div class="row"><button type="button" data-f="copyLine">คัดลอกข้อความ LINE</button><button type="button" data-f="para">คัดลอกย่อหน้ารายงานสืบสวน</button><button type="button" data-f="csv">📊 Excel ทุกจุด</button></div>
    <div class="grid2"><label>ผู้ตรวจสอบ (แสดงบนภาพ)<input id="fwInsp" value="${v('insp')}" placeholder="ยศ ชื่อ นามสกุล"></label><label>หน่วยงาน<input id="fwUnit" value="${v('unit')}"></label>
     <label>อ่านเวลาคลาดได้ ±<select id="fwTol">${['0', '2', '5', '10', '30'].map(x => `<option value="${x}"${F.tol === x ? ' selected' : ''}>${x} วินาที</option>`).join('')}</select></label></div>
    <details class="fw-opt"><summary class="muted">📋 มีข้อความ LINE ที่ส่งไปแล้ว? วางเพื่อบันทึกย้อนหลัง</summary><textarea id="fwPaste" rows="5" placeholder="กดค้างในแชท LINE → คัดลอก แล้ววางที่นี่"></textarea><button type="button" data-f="paste">ใส่ข้อมูลจากข้อความ</button></details></div></details>`);
}
// ---- กล้องในแอป: เวลามาตรฐานวิ่งบนจอ + พิกัด + ที่ตั้ง (แบบแอปแสตมป์) ----
const CAM = { stream: null, err: '', starting: false, hw: null, zoom: 1 };
let GPS = null, geoWatch = null;
async function camStart() {
  if (!$('#fwVid')) return;
  if (!CAM.stream || !CAM.stream.active) {
    if (CAM.starting) return; CAM.starting = true; CAM.err = ''; CAM.stream = null;
    try { if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('nocam'), { name: 'NoCam' });
      CAM.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) { if (IS_TEST && window.__fakeCam) CAM.stream = window.__fakeCam();
      else { CAM.denied = !!(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')); CAM.err = CAM.denied ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง — กดปุ่มด้านล่างแล้วเลือก อนุญาต (หรือใช้ปุ่ม 📷 กล้องมือถือ ด้านล่าง)' : 'เปิดกล้องในแอปไม่ได้ — ใช้ปุ่ม 📷 กล้องมือถือ หรือ 🖼️ อัลบั้ม ด้านล่าง'; } }
    finally { CAM.starting = false; }
  }
  const vid = $('#fwVid'); if (!vid) return camStop();
  if (CAM.stream) { if (vid.srcObject !== CAM.stream) vid.srcObject = CAM.stream; vid.play().catch(() => {}); zoomUi(); }
  const er = $('#fwCamErr'); if (er) { er.hidden = !CAM.err; er.innerHTML = camErrHtml(); }
  geoStart();
}
function camErrHtml() { // ข้อความกล้องเปิดไม่ได้ + ปุ่มลองใหม่ (กดเอง = iPhone ถามอนุญาตใหม่) + วิธีเปิดสิทธิ์
  if (!CAM.err) return '';
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent || '');
  const help = !CAM.denied ? '' : ios
    ? '<details class="fw-camhelp"><summary>วิธีเปิดสิทธิ์กล้องบน iPhone</summary><ol><li>ถ้าเปิดจาก Safari: แตะ <b>ᴀA</b> ที่ช่องที่อยู่ → <b>การตั้งค่าเว็บไซต์</b> → <b>กล้อง</b> → เลือก <b>อนุญาต</b></li><li>ถ้าเปิดจากไอคอนบนหน้าจอโฮม: ไปที่ <b>การตั้งค่า</b> ของ iPhone → <b>แอป</b> → <b>Safari</b> → <b>กล้อง</b> → เลือก <b>ถาม</b> หรือ <b>อนุญาต</b></li><li>ปิดแอป TRACE (ปัดทิ้ง) แล้วเปิดใหม่ → กดปุ่ม 🔄 เปิดกล้องอีกครั้ง → กด <b>อนุญาต</b></li></ol></details>'
    : '<details class="fw-camhelp"><summary>วิธีเปิดสิทธิ์กล้อง</summary><ol><li>แตะไอคอนแม่กุญแจ/ตั้งค่าข้างช่องที่อยู่ → <b>สิทธิ์</b> → <b>กล้อง</b> → <b>อนุญาต</b></li><li>กลับมากดปุ่ม 🔄 เปิดกล้องอีกครั้ง</li></ol></details>';
  return `<div>${esc(CAM.err)}</div><button type="button" data-f="camretry">🔄 เปิดกล้องอีกครั้ง</button>${help}`;
}
function camStop() {if (CAM.stream) CAM.stream.getTracks().forEach(tr => tr.stop()); CAM.stream = null; CAM.hw = null; geoStop(); }
function zoomUi() {
  const box = $('#fwZoom'), tr = CAM.stream && CAM.stream.getVideoTracks()[0]; if (!box || !tr) return;
  let cap = {}; try { cap = tr.getCapabilities ? tr.getCapabilities() : {}; } catch {}
  CAM.hw = cap.zoom && cap.zoom.max > 1 ? cap.zoom : null; const max = CAM.hw ? CAM.hw.max : 4;
  box.innerHTML = [1, 2, 4, 8].filter(z => z <= max).map(z => `<button type="button" data-f="zoom" data-z="${z}" class="${CAM.zoom === z ? 'on' : ''}">${z}×</button>`).join('');
  applyZoom();
}
function applyZoom() {
  const vid = $('#fwVid'), tr = CAM.stream && CAM.stream.getVideoTracks()[0]; if (!vid) return;
  if (CAM.hw && tr) { vid.style.transform = ''; tr.applyConstraints({ advanced: [{ zoom: Math.max(CAM.hw.min || 1, Math.min(CAM.hw.max, CAM.zoom)) }] }).catch(() => {}); }
  else vid.style.transform = CAM.zoom > 1 ? `scale(${CAM.zoom})` : '';
}
setInterval(() => { // นาฬิกาบนจอกล้อง · ปิดกล้องเมื่อออกจากหน้า/สลับแอป
  if (CAM.stream && (!$('#fwVid') || document.hidden)) camStop();
  const el = $('#fwOvT'); if (el) { const n = new Date(); el.textContent = `${thShort(n)} ${hms(n)} น.`; }
}, 250);
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#fwVid')) camStart(); });
function geoStart() {
  if (geoWatch !== null || !navigator.geolocation) return;
  geoWatch = navigator.geolocation.watchPosition(p => {
    const lat = p.coords.latitude, lng = p.coords.longitude, far = !GPS || Math.hypot(lat - GPS.lat, lng - GPS.lng) > 0.0012;
    GPS = { ...(GPS && !far ? GPS : {}), lat, lng, acc: p.coords.accuracy, at: Date.now() };
    const g = $('#fwOvG'); if (g) g.textContent = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    if (far || !GPS.area) geoName(lat, lng).then(r => { if (r && GPS && GPS.lat === lat) { GPS.area = r.area; GPS.road = r.road; const a = $('#fwOvA'); if (a) a.textContent = r.area; } });
  }, () => { const g = $('#fwOvG'); if (g) g.textContent = '📡 ไม่ได้ตำแหน่ง (เปิด GPS / อนุญาตตำแหน่ง)'; }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
}
function geoStop() { if (geoWatch !== null && navigator.geolocation) navigator.geolocation.clearWatch(geoWatch); geoWatch = null; }
// ชื่อที่ตั้งจากพิกัด (โต้เลือก 10 ธ.ค. 69: ใช้บริการแผนที่ OpenStreetMap) — ส่งเฉพาะพิกัด จำผลไว้ ไม่ถามซ้ำที่เดิม
const GEO = {};
// ที่อยู่ไทยจาก Nominatim: ต. อ. จ. — ไม่เอาชื่อ อบต./เทศบาล มาเป็นอำเภอ (เคยได้ "อ.องค์การบริหารส่วนตำบลบางโฉลง")
const LOCALGOV = /^(องค์การบริหารส่วนตำบล|องค์การบริหารส่วนจังหวัด|อบต\.?|เทศบาลตำบล|เทศบาลเมือง|เทศบาลนคร|เทศบาล)\s*/;
function thaiArea(a) {
  a = a || {}; const vals = ['suburb', 'quarter', 'neighbourhood', 'village', 'town', 'hamlet', 'municipality', 'city', 'city_district', 'district', 'county', 'state_district', 'state', 'province'].map(x => t(a[x] || '')).filter(Boolean);
  const find = re => vals.find(v => re.test(v)) || '';
  let tb = find(/^(ตำบล|แขวง)/), am = find(/^(อำเภอ|เขต)/), pv = t(a.state || a.province || '');
  if (!tb) { const lg = vals.find(v => /^(องค์การบริหารส่วนตำบล|อบต|เทศบาลตำบล)/.test(v)); tb = lg ? 'ต.' + lg.replace(LOCALGOV, '') : ''; }
  if (!tb) { const v = t(a.suburb || a.quarter || a.village || a.town || a.hamlet || ''); if (v && !LOCALGOV.test(v)) tb = 'ต.' + v; }
  if (!am) { const v = [a.county, a.city_district, a.state_district, a.district, a.city].map(x => t(x || '')).find(x => x && !LOCALGOV.test(x) && x !== pv); if (v) am = 'อ.' + v; }
  const fix = s => s.replace(/^ตำบล\s*/, 'ต.').replace(/^อำเภอ\s*/, 'อ.').replace(/^จังหวัด\s*/, 'จ.');
  pv = !pv ? '' : /^(จังหวัด|กรุงเทพ)/.test(pv) ? fix(pv) : 'จ.' + pv;
  return [...new Set([fix(tb), fix(am), pv].filter(Boolean))].join(' ');
}
async function geoName(lat, lng) {  const k = `${(+lat).toFixed(3)},${(+lng).toFixed(3)}`; if (GEO[k]) return GEO[k];
  if (IS_TEST) return (GEO[k] = { area: 'ต.ทดสอบ อ.ทดสอบ จ.ทดสอบ', road: 'ถนนทดสอบ' });
  if (navigator.onLine === false) return null;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=th&lat=${(+lat).toFixed(6)}&lon=${(+lng).toFixed(6)}`, { referrerPolicy: 'strict-origin-when-cross-origin' });
    if (!r.ok) return null; const a = (await r.json()).address || {};
    return (GEO[k] = { area: thaiArea(a), road: t(a.road || a.amenity || a.shop || '') });
  } catch { return null; }
}
function useGeo(lat, lng) { // ใส่พิกัด + ที่ตั้งให้จุดที่กำลังทำ
  F.lat = (+lat).toFixed(6); F.lng = (+lng).toFixed(6); if (!t(F.map)) F.map = `https://maps.google.com/?q=${F.lat},${F.lng}`;
  const want = F.lat; geoName(lat, lng).then(r => { if (!r || F.lat !== want) return; F.addr = r.area; if (!F.road) F.road = r.road;
    const el = $('#fwCoord'); if (el) el.innerHTML = `${F.addr ? `🏠 ${esc(F.addr)}<br>` : ''}พิกัด ${esc(F.lat)}, ${esc(F.lng)}`;
    const s = $('#fwSite'); if (s && F.road) s.placeholder = `เช่น ${F.road}`; show(); });
}
async function shoot() {
  const vid = $('#fwVid'); if (!vid || !vid.videoWidth) return A().toast(CAM.err || 'กล้องยังไม่พร้อม — รอสักครู่');
  const when = new Date(), dz = CAM.hw ? 1 : CAM.zoom, sw = vid.videoWidth / dz, sh = vid.videoHeight / dz;
  const cv = document.createElement('canvas'); cv.width = Math.round(sw); cv.height = Math.round(sh);
  cv.getContext('2d').drawImage(vid, (vid.videoWidth - sw) / 2, (vid.videoHeight - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
  const fl = $('#fwFlash'); if (fl) { fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); }
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.92)); if (!blob) return A().toast('ถ่ายภาพไม่สำเร็จ ลองอีกครั้ง');
  const g = GPS && Date.now() - GPS.at < 120000 ? GPS : null;
  setDT('real', inp(when)); F.dirty = true; F.cmp.rawUp = false; F.manual = false;
  if (g) { F.addr = g.area || ''; F.road = g.road || ''; useGeo(g.lat, g.lng); }
  camStop(); setPhoto(blob, '');
  setTimeout(() => { const el = $('#fwCamTm'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 80);
}
function saveUi() { // ปุ่มบันทึกบอกสถานะ: มีของยังไม่บันทึก = 💾 บันทึก (ทอง) · บันทึกครบ = ✅ บันทึกแล้ว
  const b = $('#fwCard [data-f="save"]'), w = $('#fwUnsaved'); if (w) w.hidden = !F.dirty;
  if (b && !b.disabled) { b.classList.toggle('clean', !F.dirty); b.textContent = F.dirty ? '💾 บันทึก' : '✅ บันทึกแล้ว'; }
}
function show() {  const c = calc(), res = $('#fwRes'); if (!res) return;
  saveUi();
  F.finds.forEach((f, i) => { const el = $('#fwFr' + i); if (!el) return; const e = c && evTimes(c, f);
    el.innerHTML = !fCamStr(f) ? '' : !c ? '<span class="muted">ใส่เวลามาตรฐานและเวลากล้องด้านบนก่อน</span>' : e.found ? `= เวลามาตรฐาน <b>${esc(hms(e.real))} น.</b> <small class="muted">วันที่ ${esc(thShort(e.real))}</small>${Math.abs(e.real - c.real) > 3 * 86400000 ? `<div class="warn" style="margin-top:4px">⚠ วันที่ห่างจากวันที่เทียบเวลา ${Math.round(Math.abs(e.real - c.real) / 86400000)} วัน — ตรวจวันที่อีกครั้ง (ถ้าเป็นวันเดียวกัน เว้นช่องวันที่ว่างได้)</div>` : ''}` : '<span class="muted">ใส่วันที่ เช่น 04122569 และเวลา</span>'; });
  if (!c) { res.innerHTML = `<span class="muted">${F.real || F.camT ? 'ใส่วันที่และเวลาให้ครบ' : 'ใส่เวลามาตรฐานและเวลาบนกล้อง'}</span>`; $('#fwLine').textContent = ''; $('#fwWantRes').hidden = true; return; }
  const day = Math.abs(c.diff) >= 86400000, big = Math.abs(c.diff) > 1800000;
  res.innerHTML = `<b style="font-size:18px">${esc(c.sign ? c.sign + ' ' : '')}${esc(c.res)}</b><br><small>${c.same ? 'ใช้เวลาบนกล้องได้เลย' : c.diff < 0 ? `เวลากล้อง + ${esc(dur(c.diff))} = เวลามาตรฐาน` : `เวลากล้อง − ${esc(dur(c.diff))} = เวลามาตรฐาน`}</small>` +
    (day ? '<div class="warn" style="margin-top:6px">ต่างเกิน 1 วัน — เปิดดูภาพตาม<b>วันที่ของกล้อง</b></div>' : big ? '<div class="warn" style="margin-top:6px">ต่างเกิน 30 นาที — ตรวจวันที่/เขตเวลาของเครื่องบันทึก</div>' : '');
  const w = parseTh(F.want, c.real), wr = $('#fwWantRes');
  if (w) { const at = new Date(w.getTime() + c.diff); wr.hidden = false; wr.innerHTML = `👉 ในกล้องให้เปิดดูเวลา <b style="font-size:22px">${esc(hms(at))} น.</b> วันที่ ${esc(thShort(at))}<br><small class="muted">ดูช่วง ${esc(hms(new Date(at - 900000)))}–${esc(hms(new Date(+at + 900000)))} น.</small>`; }
  else wr.hidden = true;
  $('#fwLine').textContent = lineText(c);
}
function mount(v) {
  const anchor = v.querySelector('details.tcard'); if (!anchor) return;
  anchor.insertAdjacentHTML('beforebegin', html());
  const card = $('#fwCard');
  card.addEventListener('input', e => { const el = e.target;
    if (el.id === 'fwCaseQ') { const q = t(el.value).toLowerCase(); card.classList.toggle('fw-q-on', !!q); card.querySelectorAll('.fw-pick-list .fw-case-row').forEach(r => r.classList.toggle('nomatch', !!q && !r.textContent.toLowerCase().includes(q))); const mb = card.querySelector('.fw-allbtn'); if (mb) mb.hidden = !!q; return; }
    if (el.id === 'fwBWant') { const m = maskT(el.value); if (m !== el.value) el.value = m; F.bWant = m; return bwShow(); }
    if (el.dataset.stxt) { SEND.txt[el.dataset.stxt] = el.value; return; }
    if (el.dataset.sck) { if (el.checked) SEND.sel.add(el.dataset.sck); else SEND.sel.delete(el.dataset.sck); const it = el.closest('.fw-sitem'); if (it) it.classList.toggle('on', el.checked); const sb = $('#fwSSel'); if (sb) { sb.disabled = !SEND.sel.size; sb.textContent = `💬 ส่งที่เลือกรวมครั้งเดียว (${SEND.sel.size})`; } return; }
    if (el.dataset.bck) { if (el.checked) F.bpick.add(el.dataset.bck); else F.bpick.delete(el.dataset.bck); return rerender(); }
    if (el.dataset.fk) { const f = F.finds[+el.dataset.i]; if (!f) return; const k = el.dataset.fk; let val = el.value; if (k === 'd' || k === 'tm') { val = (k === 'd' ? maskD : maskT)(val); if (val !== el.value) el.value = val; } f[k] = val; F.dirty = true; return show(); }
    const k = FIELDS[el.id]; if (!k) return; if (k !== 'wantD' && k !== 'wantT') F.dirty = true; // ช่องแปลงเวลาที่ต้องดู = ตัวช่วย ไม่นับเป็นการแก้จุด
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
  show(); bwShow(); if (SEND.on) sendPrev();
  if ($('#fwVid')) camStart();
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
  if (n) { if (!F.newCases.includes(n)) F.newCases.push(n); F.inc = n; F.savedMsg = ''; if (chosen()) return; }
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
    const base = { site: x.site || '', lat: x.lat || '', lng: x.lng || '', map: /^https?:\/\//i.test(x.map || '') ? x.map : (x.lat ? `https://maps.google.com/?q=${x.lat},${x.lng}` : ''), dev: [x.srv, x.camName].filter(Boolean).join(' / '), by: x.by || '', res, cmp: cmpAt ? `${dShort(cmpAt)} ${hms(cmpAt)}` : '' };
    const fs = Array.isArray(x.finds) ? x.finds : [];
    if (!fs.length) rows.push({ ...base, at: cmpAt, cam: D(x.cam), desc: '(เทียบเวลาอย่างเดียว ไม่มีภาพที่พบ)', raw: x.cmpRaw || '', stp: x.cmpStamp || '' });
    for (const f of fs) rows.push({ ...base, at: D(f.realAt), cam: D(f.camAt), desc: f.desc || '', raw: f.raw || '', stp: f.stamp || '', noTime: !f.realAt, fallback: cmpAt });
  }
  for (const o of own || []) rows.push({ site: '', lat: '', lng: '', map: '', dev: '', cmp: '', at: o.at, cam: null, desc: o.desc, raw: o.file, stp: '', noTime: !o.at, own: true, ord: o.ord, res: 'ภาพที่บันทึกเอง (เวลาตามชื่อไฟล์)' });
  // เรียงตามเวลา · ภาพเซฟเองที่ไม่มีเวลา อยู่ท้าย เรียงตามเลขลำดับหน้าชื่อไฟล์
  const key = r => +(r.at || r.fallback || 0) || 9e15 + (r.ord || 0);
  rows.sort((a, b) => key(a) - key(b));
  const H = ['ลำดับ', 'วันที่', 'เวลา (เวลาจริง)', 'จุดกล้อง / สถานที่', 'ละติจูด', 'ลองจิจูด', 'แผนที่', 'ทิศทางการเคลื่อนที่', 'สิ่งที่พบ / การแต่งกาย', 'ภาพกล้อง (ไฟล์ · ภาพเซฟเองอยู่ข้างไฟล์นี้)', 'ภาพส่งไลน์ (ไฟล์)', 'เวลาบนกล้อง', 'กล้องเทียบกับเวลาจริง', 'เทียบเวลาเมื่อ', 'เครื่องบันทึก / ช่องกล้อง', 'ผู้ตรวจ (ทีม)'];
  const now = new Date();
  const out = [[{ v: caseName ? `ไทม์ไลน์กล้องวงจรปิด ${caseName} (จาก TRACE)` : 'รวมจุดเทียบเวลากล้อง (ไม่ผูกคดี) — จาก TRACE', s: 2 }], [{ v: `สร้างจาก TRACE ${dShort(now)} ${hms(now)} น. — ไฟล์นี้เขียนใหม่ทุกครั้งที่กดบันทึกใน TRACE อย่าแก้ในไฟล์นี้ (คัดลอกไปไทม์ไลน์หลักก่อน) · ${caseName ? `ภาพอยู่ในโฟลเดอร์ "${(lay || LAY('')).raw}" และ "${(lay || LAY('')).stp}" ข้างไฟล์นี้` : 'ภาพอยู่ในโฟลเดอร์ วันที่ \\ จุดกล้อง ข้างไฟล์นี้'}`, s: 3 }], [], H.map(v => ({ v, s: 1 }))];
  rows.forEach((r, i) => out.push([i + 1, r.at && !r.noTime ? dShort(r.at) : '', r.at && !r.noTime ? hms(r.at) : 'ไม่ระบุเวลา', r.site, r.lat ? +r.lat : '', r.lng ? +r.lng : '', r.map ? { v: 'เปิดแผนที่', f: `HYPERLINK("${r.map.replace(/"/g, '%22')}","เปิดแผนที่")` } : '', '', r.desc, r.raw, r.stp, r.cam && !r.noTime ? `${dShort(r.cam)} ${hms(r.cam)}` : '', r.res, r.cmp, r.dev, r.by || ''].map(v => v === '' ? { v: '', s: 0 } : (typeof v === 'object' ? { ...v, s: 0 } : { v, s: 0 }))));
  return window.TRACE_XLSX.writeXlsx({ sheet: 'ไทม์ไลน์กล้อง', rows: out, cols: [6, 11, 12, 30, 11, 11, 11, 16, 40, 30, 30, 18, 20, 18, 18, 18], merges: ['A1:P1', 'A2:P2'], freeze: 4 });
}
// เขียนไฟล์ไทม์ไลน์ของแฟ้มใหม่ (หลังบันทึก/ลบจุด) — แฟ้มที่ไม่ผูกโฟลเดอร์ หรือไม่มีเน็ต = ข้าม
function refreshTimeline(caseName) {
  const app = A(); if (!caseName && app && app.drive && !app.readOnly() && navigator.onLine !== false) { // ไม่ผูกคดี: ไฟล์รวมทุกจุดที่โฟลเดอร์บนสุด
    const d = app.drive(), team = app.isTeam && app.isTeam();
    return d.mkdirs(looseDir(), looseBase()).then(() => team ? d.putFile(`${looseDir()}/${SIDE}`, new Blob([sideJson(looseDir(), caseItems(''))], { type: 'application/json' })).catch(() => {}) : 0)
      .then(() => d.putFile(`${looseDir()}/รวมจุดเทียบเวลา (ไม่ผูกคดี).xlsx`, new Blob([timelineXlsx('', [])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))).then(() => true); }
  const rec = caseRec(caseName); if (!rec || !rec.camDir || !app || !app.drive || app.readOnly() || navigator.onLine === false) return Promise.resolve(false);
  const d = app.drive(); if (app.isTeam && app.isTeam()) d.putFile(`${rec.camDir}/${SIDE}`, new Blob([sideJson(rec.camDir, caseItems(caseName))], { type: 'application/json' })).catch(() => {}); // น้องในทีม: ไฟล์ข้อมูลจุดให้หัวหน้าดึงไปใช้
  return d.listDir(rec.camDir).catch(() => []).then(ls => d.putFile(`${rec.camDir}/${LAY(rec.camDir).tl}`, new Blob([timelineXlsx(caseName, ownShots(ls, lastSeg(rec.folder)), LAY(rec.camDir))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))).then(() => true);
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
  const g = GPS && Date.now() - GPS.at < 120000 ? GPS : null; if (g && !F.lat) { F.addr = g.area || ''; F.road = g.road || ''; useGeo(g.lat, g.lng); } F.manual = false; camStop();
  F.dirty = true; F.cmp.rawUp = false; setPhoto(f, note);
  setTimeout(() => { const el = $('#fwCamTm'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 80);
}

// ---- ภาพสแตมป์: ภาพ + แถบกรมท่า ตรากอง บรรทัดเวลาตรงคอลัมน์ กรอบดำ ----
async function rotate90(blob) { const img = await loadImg(blob); if (!img) return null; const cv = document.createElement('canvas'); cv.width = img.naturalHeight; cv.height = img.naturalWidth;
  const x = cv.getContext('2d'); x.translate(cv.width, 0); x.rotate(Math.PI / 2); x.drawImage(img, 0, 0); return new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.92)); }
function loadImg(blob) { return new Promise(ok => { if (!blob) return ok(null); const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); ok(null); }; i.src = u; }); }
function wrap(x, s, w) { const out = []; let cur = ''; for (const ch of Array.from(s)) { if (x.measureText(cur + ch).width > w && cur) { out.push(cur); cur = ch; } else cur += ch; } if (cur) out.push(cur); return out; }
async function stamp(c, f, no, total, pos, kOv) { // f = ภาพที่พบ (ไม่ใส่ = ภาพเทียบเวลา) · pos = แถบข้อมูล ล่างภาพ / บนภาพ / ข้างภาพ (ภาพแนวนอน)
  pos = pos || F.stpos || 'bottom';
  const fnd = !!f, img = await loadImg(fnd ? f.photo : F.photo), e = evTimes(c, f), side = pos === 'side' && !!img;
  // แนวตั้ง (ถ่ายจอมือถือ/ถ่ายตั้ง): ตัวอักษรใหญ่ขึ้น ตราเล็กลง ให้อ่านได้ในรูปย่อของ LINE · แนวนอน: ขนาดเดิม · ข้างภาพ: ขนาดตามความสูงภาพ
  const tall = img && img.naturalHeight > img.naturalWidth * 1.1;
  const HT = side ? Math.max(1000, Math.min(1600, img.naturalHeight)) : 0; // ข้างภาพ: ยึดความสูงภาพ ให้ตัวอักษรใหญ่พอเทียบกับภาพ
  const W = !img ? 1200 : side ? Math.round(img.naturalWidth * HT / img.naturalHeight) : Math.max(1000, Math.min(1600, img.naturalWidth)), H = !img ? 0 : side ? HT : Math.round(img.naturalHeight * W / img.naturalWidth), FN = '"Sarabun","Leelawadee UI","Tahoma",sans-serif';
  const k = kOv || side ? kOv || HT / 850 : W / 1200 * (tall ? 1.3 : 1), PW = side ? Math.round(1150 * k) : W;
  const meas = document.createElement('canvas').getContext('2d');
  const em = (tall && !side ? 165 : 190) * k, x0 = 24 * k + em + 24 * k, tw = PW - x0 - 28 * k;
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
  meas.font = `600 ${26 * k}px ${FN}`; const addrL = t(F.addr) ? wrap(meas, '🏠 ' + t(F.addr), tw) : [];
  const lh = 44 * k, n = head.length + rows.length + 1 + foundL.length + (geo ? 1 : 0) + addrL.length + 1; const bar = Math.max(em + 48 * k, 30 * k + n * lh);
  if (side && !kOv && bar < 0.8 * HT) return stamp(c, f, no, total, pos, k * Math.min(2.2, 0.88 * HT / bar)); // ข้างภาพ: ขยายตัวอักษรให้แถบเต็มความสูงภาพ
  const B = 8 * k, PH = side ? Math.max(bar, H) : bar, cv = document.createElement('canvas');
  cv.width = side ? W + PW + 2 * B : W + 2 * B; cv.height = side ? PH + 2 * B : H + bar + 2 * B; const x = cv.getContext('2d');
  const IX = B, IY = side ? B + (PH - H) / 2 : pos === 'top' ? B + bar : B, PX = side ? B + W : B, PY = side ? B : pos === 'top' ? B : B + H;
  x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#0b1d3a'; x.fillRect(PX, PY, PW, PH); if (img) x.drawImage(img, IX, IY, W, H);
  if (fnd && img && f.box) { const bx = IX + f.box.x * W, by = IY + f.box.y * H, bw = f.box.w * W, bh = f.box.h * H; x.strokeStyle = '#ff1a1a'; x.lineWidth = Math.max(4, 6 * k);
    if (F.shape === 'oval') { x.beginPath(); x.ellipse(bx + bw / 2, by + bh / 2, bw / 2 + 6 * k, bh / 2 + 6 * k, 0, 0, Math.PI * 2); x.stroke(); } else x.strokeRect(bx, by, bw, bh);
    if (t(f.tag)) { x.font = `700 ${30 * k}px ${FN}`; const tw2 = x.measureText(t(f.tag)).width + 28 * k, th = 48 * k; const lx = Math.min(Math.max(IX + 6 * k, bx + bw / 2 - tw2 / 2), IX + W - tw2 - 6 * k); let ly = by - th - 14 * k; if (ly < IY + 6 * k) ly = Math.min(by + bh + 14 * k, IY + H - th - 6 * k);
      x.fillStyle = '#ffd43b'; x.beginPath(); if (x.roundRect) x.roundRect(lx, ly, tw2, th, 10 * k); else x.rect(lx, ly, tw2, th); x.fill(); x.fillStyle = '#111'; x.textBaseline = 'middle'; x.fillText(t(f.tag), lx + 14 * k, ly + th / 2); x.textBaseline = 'alphabetic'; } }
  // เส้นทองคั่นภาพกับแถบ: ล่างภาพ = ขอบบนแถบ · บนภาพ = ขอบล่างแถบ · ข้างภาพ = ขอบซ้ายแถบ
  x.fillStyle = '#d4a537'; if (side) x.fillRect(PX, PY, 5 * k, PH); else if (pos === 'top') x.fillRect(PX, PY + bar - 5 * k, PW, 5 * k); else x.fillRect(PX, PY, PW, 5 * k);
  const oy = PY + (PH - bar) / 2, ox = PX + (side ? 5 * k : 0), top5 = pos === 'top' || side ? 0 : 5 * k;
  if (emblem) { const ex = ox + 24 * k, ey = oy + top5 + (bar - 5 * k - em) / 2, r = em / 2; // ตัดเป็นวงกลม ไม่เห็นพื้นสี่เหลี่ยมของไฟล์ตรา
    x.save(); x.beginPath(); x.arc(ex + r, ey + r, r * 0.97, 0, Math.PI * 2); x.closePath(); x.clip(); x.drawImage(emblem, ex - r * 0.035, ey - r * 0.035, em * 1.035, em * 1.035); x.restore();
    x.strokeStyle = 'rgba(212,165,55,.9)'; x.lineWidth = Math.max(2, 3 * k); x.beginPath(); x.arc(ex + r, ey + r, r * 0.97, 0, Math.PI * 2); x.stroke(); }
  let y = oy + 22 * k + 32 * k; const X = ox + x0;
  for (const [s, col, ft] of head) { x.fillStyle = col; x.font = ft; x.fillText(s, X, y, tw); y += lh; }
  x.font = rowF; const c1 = Math.max(...rows.map(r => x.measureText(r[0]).width)) + 22 * k, ds = rows.map(r => `วันที่ ${thShort(r[1])}`), c2 = Math.max(...ds.map(s => x.measureText(s).width)) + 22 * k;
  rows.forEach((r, i) => { x.fillStyle = '#fff'; x.fillText(r[0], X, y); x.fillText(ds[i], X + c1, y); x.fillText(`เวลา ${hms(r[1])} น.`, X + c1 + c2, y); y += lh; });  x.fillStyle = '#ffd0c8'; x.font = resF; x.fillText(`${c.sign ? c.sign + ' ' : ''}${c.res}${c.tol ? ` (± ${c.tol} วินาที)` : ''}`, X, y, tw); y += lh;
  x.fillStyle = '#b7f0c8'; x.font = foundF; for (const l of foundL) { x.fillText(l, X, y); y += lh; }
  if (geo) { x.fillStyle = '#9fd3ff'; x.font = `600 ${26 * k}px ${FN}`; x.fillText('📍 ' + geo, X, y, tw); y += lh; }
  for (const l of addrL) { x.fillStyle = '#9fd3ff'; x.font = `600 ${26 * k}px ${FN}`; x.fillText(l, X, y, tw); y += lh; }
  x.fillStyle = '#c9d4ea'; x.font = footF; x.fillText([t(F.insp) && `ผู้ตรวจสอบ ${t(F.insp)}`, t(F.unit)].filter(Boolean).join(' · '), X, y, tw);
  return new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.9));
}
// ---- 💬 ตรวจก่อนส่งไลน์: เลือกภาพ (เทียบเวลา / ภาพที่พบแต่ละภาพ) ส่งแยกทีละภาพหรือรวม · แก้ข้อความได้ · เลือกที่วางแถบข้อมูล ----
const SEND = { on: false, sel: new Set(), txt: {}, blob: {}, url: {}, sent: new Set(), gen: 0 };
function sendItems(c) {
  const ph = F.finds.filter(f => f.photo), out = [{ k: 'cmp', title: 'ภาพเปรียบเทียบเวลา', f: null }];
  F.finds.forEach((f, i) => { if (!f.photo && !t(f.desc)) return; const no = ph.indexOf(f) + 1; out.push({ k: 'f' + i, i, f, no, total: ph.length, title: `ภาพที่พบ ${i + 1}${t(f.desc) ? ' — ' + t(f.desc) : ''}` }); });
  return out;
}
const sendText = (c, it) => it.f ? lineText(c, [it.f]) : lineText(c, []);
function sendClear() { for (const u of Object.values(SEND.url)) URL.revokeObjectURL(u); SEND.blob = {}; SEND.url = {}; }
function sendOpen(c) { sendClear(); const its = sendItems(c); Object.assign(SEND, { on: true, sel: new Set(its.map(x => x.k)), txt: {}, sent: new Set() }); its.forEach(x => { SEND.txt[x.k] = sendText(c, x); }); rerender(); scrollTo(0, 0); }
function sendHtml() {
  const c = calc(); if (!c) { SEND.on = false; return ''; }
  const its = sendItems(c), pos = F.stpos || 'bottom', nSel = its.filter(x => SEND.sel.has(x.k)).length;
  const seg = (v, lab) => `<button type="button" data-f="spos" data-p="${v}" class="${pos === v ? 'on' : ''}">${lab}</button>`;
  return `<div class="fw-bhead"><button type="button" class="ghost" data-f="sclose">← กลับ</button><b>💬 ตรวจก่อนส่งไลน์</b></div>
   <small class="muted">ติ๊กเลือกภาพที่จะส่ง · แก้ข้อความได้ · กด "ส่งภาพนี้" ทีละภาพ หรือ "ส่งที่เลือกรวมครั้งเดียว" ด้านล่าง</small>
   <div class="fw-sopt"><b>แถบข้อมูลบนภาพ</b><div class="pt-seg">${seg('bottom', '⬇ ล่างภาพ')}${seg('top', '⬆ บนภาพ')}${seg('side', '➡ ข้างภาพ (แนวนอน)')}</div></div>
   ${its.map(it => `<div class="fw-sitem${SEND.sel.has(it.k) ? ' on' : ''}" data-sk="${it.k}">
     <label class="fw-shead"><input type="checkbox" data-sck="${it.k}"${SEND.sel.has(it.k) ? ' checked' : ''}> <b>${esc(it.title)}</b>${SEND.sent.has(it.k) ? ' <span class="fw-sent">✓ ส่งแล้ว</span>' : ''}</label>
     ${!it.f || it.f.photo ? `<div class="fw-sprev"><img id="fwSp_${it.k}" alt="${esc(it.title)}"${SEND.url[it.k] ? ` src="${SEND.url[it.k]}"` : ''}><span class="muted"${SEND.url[it.k] ? ' hidden' : ''}>⏳ กำลังทำภาพ…</span></div>
       ${(it.f ? it.f.photo : F.photo) ? `<button type="button" class="ghost fw-small" data-f="rot" data-i="${it.f ? it.i : -1}">🔄 หมุนภาพ</button>` : ''}` : '<small class="muted">(ไม่มีภาพ — ส่งข้อความอย่างเดียว)</small>'}
     <label class="fw-stxt">ข้อความ<textarea rows="${Math.min(12, (SEND.txt[it.k] || '').split('\n').length + 1)}" data-stxt="${it.k}">${esc(SEND.txt[it.k] || '')}</textarea></label>
     <div class="row"><button type="button" class="pri" data-f="sone" data-k="${it.k}">💬 ส่งภาพนี้</button><button type="button" class="ghost" data-f="scopy" data-k="${it.k}">📋 คัดลอกข้อความ</button></div></div>`).join('')}
   <div class="fw-sbar"><button type="button" class="pri" data-f="ssel" id="fwSSel"${nSel ? '' : ' disabled'}>💬 ส่งที่เลือกรวมครั้งเดียว (${nSel})</button></div>`;
}
async function sendPrev() { // ทำภาพตัวอย่าง (ใช้ไฟล์เดียวกับที่ส่ง)
  const c = calc(); if (!SEND.on || !c) return; const g = ++SEND.gen;
  for (const it of sendItems(c)) {
    if (it.f && !it.f.photo) continue;
    if (!SEND.blob[it.k]) { const bl = await stamp(c, it.f || undefined, it.no, it.total); if (g !== SEND.gen || !SEND.on) return; if (!bl) continue; SEND.blob[it.k] = bl; SEND.url[it.k] = URL.createObjectURL(bl); }
    const im = $('#fwSp_' + it.k); if (im && im.getAttribute('src') !== SEND.url[it.k]) { im.src = SEND.url[it.k]; const sp = im.nextElementSibling; if (sp) sp.hidden = true; }
  }
}
async function sendShare(keys, b) {
  const app = A(), c = calc(); if (!c || busy) return; busy = true; if (b) b.disabled = true;
  try {
    const its = sendItems(c).filter(x => keys.includes(x.k)); if (!its.length) return app.toast('ยังไม่ได้เลือกภาพ');
    const text = its.map(x => t(SEND.txt[x.k] || '')).filter(Boolean).join('\n\n'); if (text) await app.copyText(text, 'ข้อความ LINE');
    const files = [];
    for (const it of its) { if (it.f && !it.f.photo) continue; let bl = SEND.blob[it.k]; if (!bl) { bl = await stamp(c, it.f || undefined, it.no, it.total); if (bl) { SEND.blob[it.k] = bl; SEND.url[it.k] = URL.createObjectURL(bl); } } if (bl) files.push(new File([bl], it.f ? fname(evTimes(c, it.f).real, it.f, it.i + 1) : fname(c.real), { type: 'image/jpeg' })); }
    const done = () => { its.forEach(x => SEND.sent.add(x.k)); its.forEach(x => { const h = $(`[data-sk="${x.k}"] .fw-shead`); if (h && !h.querySelector('.fw-sent')) h.insertAdjacentHTML('beforeend', ' <span class="fw-sent">✓ ส่งแล้ว</span>'); }); };
    if (!files.length) { done(); return app.toast('คัดลอกข้อความแล้ว — วางในไลน์ได้เลย'); }
    if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share(text ? { files, text } : { files }); done(); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
    for (const file of files) { const l = document.createElement('a'); l.href = URL.createObjectURL(file); l.download = file.name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); }
    done(); app.toast(`คัดลอกข้อความแล้ว · บันทึกภาพ ${files.length} ภาพไว้ที่ Downloads`);
  } finally { busy = false; if (b) b.disabled = false; }
}
const fname = (d, f, no) => `${f ? `ภาพที่พบ ${no}` : 'เทียบเวลา'} ${t(F.site) || 'กล้อง'} ${d.getFullYear() + 543 - 2500}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.jpg`.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').slice(0, 70);

const unsaved = () => !!(F.dirty && (calc() || F.finds.length || F.photo || t(F.site))); // กรอกอะไรไว้แล้วยังไม่กด 💾
function clearPoint() { // ล้างเฉพาะจุดนี้ — แฟ้มคดี ผู้ตรวจสอบ ค่าคลาดเคลื่อน คงไว้
  SEND.on = false; Object.assign(F, { site: '', map: '', lat: '', lng: '', srv: '', cam: '', open: -1, savedId: '', savedMsg: '', dirty: false, addr: '', road: '', manual: false, inc: '', editReal: false, camDay: false, wantDay: false });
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
  if (a === 'rot') { if (SEND.on) sendClear(); // หมุนภาพ 90° ตามเข็ม — สร้างไฟล์ใหม่ (ภาพเปล่าในโฟลเดอร์คดีจะอัปใหม่ตอนบันทึก) · วงเป้าหมายเดิมล้าง
    const f = i >= 0 ? F.finds[i] : null, src = f ? f.photo : F.photo; if (!src) return app.toast('ภาพนี้ยังไม่ได้โหลด — เปิดจุดใหม่อีกครั้ง');
    const nb = await rotate90(src); if (!nb) return app.toast('หมุนภาพไม่ได้');
    if (f) { if (f.url) URL.revokeObjectURL(f.url); f.photo = nb; f.url = URL.createObjectURL(nb); f.box = null; f.rawUp = false; f.pid = ''; F.dirty = true; return rerender(); }
    const note = F.photoNote; F.cmp.rawUp = false; F.dirty = true; return setPhoto(nb, note); }
  if (a === 'paste') { const r = fromLine(($('#fwPaste') || {}).value || ''); if (!r) return app.toast('อ่านเวลาในข้อความไม่ได้ — ต้องมีบรรทัดเวลากล้องและเวลาจริง/มาตรฐาน');
    if (F.savedId) { F.savedId = ''; F.savedMsg = ''; } Object.assign(F, { ev: r.ev || F.ev, site: r.site || '', srv: r.srv || '', cam: r.cam || '', dirty: true }); setDT('real', inp(r.real)); setDT('camT', inp(r.camAt));
    if (r.found) { for (const f of F.finds) if (f.url) URL.revokeObjectURL(f.url); F.finds = [newFind({ desc: r.found })]; }
    rerender(); app.toast('ใส่ข้อมูลแล้ว — ตรวจแล้วกด 💾'); const s = $('#fwRes'); if (s) s.scrollIntoView({ block: 'center' }); return; }
  if (a === 'bsel' && e.target.closest('[data-stop]')) return;
  if (/^(board|bsel|ball|bmv|bopen|bfind|bmove|bdel|bnew|bcsv|btl|blink|bdone|bundo)$/.test(a)) return boardClick(a, b);
  if (a === 'wantday') { F.wantDay = true; rerender(); const el = $('#fwWantD'); if (el) el.focus(); return; }
  if (a === 'menu') return window.TRACE_FIELD.back();
  if (a === 'shut') return shoot();
  if (a === 'zoom') { CAM.zoom = +b.dataset.z || 1; return zoomUi(); }
  if (a === 'manual') { F.manual = true; F.editReal = true; setDT('real', inp(new Date())); camStop(); rerender(); const el = $('#fwCamTm'); if (el) el.focus(); return; }
  if (a === 'gohist' || a === 'gocalc') { const d = $(a === 'gohist' ? '#hCard' : '#calcCard'); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (a === 'zoomimg') { b.classList.toggle('zoomed'); return; }
  if (a === 'editreal') { F.editReal = !(F.editReal || !F.real); return rerender(); }
  if (a === 'camretry') { camStop(); CAM.err = ''; CAM.denied = false; CAM.starting = false; const er = $('#fwCamErr'); if (er) er.hidden = true; camStart(); return; }
  if (a === 'camday') { F.camDay = true; rerender(); const el = $('#fwCamD'); if (el) el.focus(); return; }
  if (a === 'cancelpick') { if (F.choosing === 'move') F.inc = F.mvFrom; F.choosing = ''; F.pick = null; F.create = ''; F.mvIds = []; return rerender(); }
  if (a === 'mvloose') { F.inc = ''; chosen(); return; }
  if (a === 'menuOld') { if (unsaved() && !confirm('จุดนี้ยังไม่ได้บันทึก — กลับโดยไม่บันทึก?\n\nกด OK = กลับ (ข้อมูลที่กรอกหาย)\nกด ยกเลิก = อยู่ต่อ')) return; clearPoint(); F.mode = ''; F.inc = ''; F.ev = ''; F.pick = null; return rerender(); }
  if (a === 'callmore') { F.allCases = true; return rerender(); }
  if (a === 'mLoose') { F.mode = 'loose'; F.inc = ''; return rerender(); }
  if (a === 'mCase') { F.mode = 'case'; F.inc = ''; if (!SCAN.done) scanCases(); return rerender(); }
  if (a === 'cuse') { F.inc = b.dataset.n; if (chosen()) return; F.lastCase = F.inc; F.savedMsg = ''; return rerender(); }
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
  if (a === 'discard') { if (!F.dirty && !F.savedId && !unsaved()) return app.toast('ยังไม่มีข้อมูลให้ล้าง'); if (unsaved() && !confirm(F.savedId ? 'ยกเลิกการแก้ไขจุดนี้? (ที่บันทึกไว้ก่อนหน้ายังอยู่)' : 'ไม่บันทึกจุดนี้? ข้อมูลที่กรอกจะหายไป')) return; clearPoint(); rerender(); app.toast('ทิ้งแล้ว — ถ่ายจุดใหม่ได้เลย'); scrollTo(0, 0); return; }
  if (a === 'next' || a === 'clear') { if (unsaved() && !confirm('จุดนี้ยังไม่บันทึก ล้างทิ้ง?')) return; clearPoint(); const cd = $('#fwCard'); if (cd) cd.scrollIntoView({ block: 'start' }); return; }
  const c = calc(); if (!c) { app.toast('ใส่เวลามาตรฐานและเวลาบนกล้องก่อน'); const el = $('#fwRealT'); if (el) el.scrollIntoView({ block: 'center' }); return; }
  if (a === 'cpick' || a === 'mvpick') { if (a === 'mvpick') { if (F.dirty) return app.toast('กด 💾 บันทึกการแก้ไข ก่อนย้าย'); F.mvFrom = F.inc; F.mvIds = [F.savedId]; } else F.mvIds = [];
    F.choosing = a === 'mvpick' ? 'move' : 'save'; if (!SCAN.done) scanCases(); rerender(); const cd = $('#fwCard'); if (cd) cd.scrollIntoView({ block: 'start' }); return; }
  if (a === 'saveLoose') { F.inc = ''; return doSave(b); }
  if (a === 'saveCase') { F.inc = lastCaseOk(); if (!F.inc) return rerender(); return doSave(b); }
  if (a === 'copyLine') return app.copyText(lineText(c), 'ข้อความ LINE');
  if (a === 'para') return app.copyText(paraText(c), 'ย่อหน้ารายงาน');
  if (a === 'send') return sendOpen(c);
  if (a === 'sclose') { SEND.on = false; sendClear(); rerender(); const s = $('#fwCard'); if (s) s.scrollIntoView({ block: 'start' }); return; }
  if (a === 'spos') { F.stpos = b.dataset.p; try { localStorage.setItem('tr-stpos', F.stpos); } catch {} sendClear(); return rerender(); }
  if (a === 'sone') return sendShare([b.dataset.k], b);
  if (a === 'ssel') return sendShare([...SEND.sel], b);
  if (a === 'scopy') return app.copyText(t(SEND.txt[b.dataset.k] || ''), 'ข้อความ LINE');
  if (a === 'sendOld') {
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
  if (a === 'save') return doSave(b);
}
// บันทึกจุด: F.inc = แฟ้มคดี (ว่าง = เก็บจุดไว้ก่อน) — เก็บจุดใหม่แบบไม่เข้าแฟ้ม เสร็จแล้วกลับหน้ากล้องเลย
async function doSave(b) {
  const app = A(), c = calc(); if (!c) return app.toast('ใส่เวลาบนกล้องก่อน');
  b = b || document.createElement('button'); if (busy) return; busy = true; b.disabled = true;
  if (!t(F.site)) F.site = F.road || `จุด ${hms(c.real).slice(0, 5)} น.`;
  const wasNew = !F.savedId, msg = s => { const el = $('#fwSaved'); if (el) { el.hidden = false; el.textContent = s; } };
  const rec = F.inc ? caseRec(F.inc) : (app.drive && !app.readOnly() ? looseRec(c.real) : null), inFolder = !!(rec && rec.camDir);
  let up;
  try {
    if (inFolder) { up = navigator.onLine === false ? { n: 1, fail: 1, off: true } : await toFolder(app, c, rec, (k, n) => msg(`⏳ กำลังเก็บภาพลงโฟลเดอร์ ${k}/${n} …`)).catch(e => ({ n: 1, fail: 1, moved: !!(e && e.moved) })); }
    else up = await upPhotos(app, (k, n) => msg(`⏳ กำลังเก็บภาพ ${k}/${n} …`));
  } finally { busy = false; b.disabled = false; }
  const where = inFolder ? ` ในโฟลเดอร์ ${winPath(rec.camDir.slice(rec.folder.length - lastSeg(rec.folder).length))}` : '';
  if (up.moved) { F.moved = F.inc; F.savedMsg = '⚠ ไม่พบโฟลเดอร์คดีนี้ใน OneDrive (อาจถูกย้ายหรือเปลี่ยนชื่อ) — กด 📁 ผูกโฟลเดอร์คดี แล้วกดบันทึกอีกครั้ง'; return rerender(); }
  const photoNote = up.n ? (up.fail ? ` · ⚠ ภาพ ${up.fail} ภาพยังไม่ขึ้น (สัญญาณ) — ระบบจะลองส่งใหม่เอง หรือกด 💾 อีกครั้ง` : ` · เก็บภาพ ${up.n} ภาพแล้ว${where}`) : '';
  const fs = F.finds.filter(f => t(f.desc) || evTimes(c, f).found || (f.rawUp && f.raw) || f.pid), first = fs.find(f => evTimes(c, f).found);
  const prev = F.savedId ? fieldItems().find(x => x.id === F.savedId) : null;
  const item = { id: F.savedId, caseName: F.inc, photoPid: F.photoPid, shape: F.shape, camDir: inFolder ? rec.camDir : '', cmpRaw: F.cmp.rawUp ? F.cmp.raw : '', cmpStamp: F.cmp.stamp, label: [evTitle() || t(F.inc), siteLine()].filter(Boolean).join(' · '), inc: t(F.ev), site: F.site, srv: F.srv, cam: F.cam, map: F.map, lat: F.lat, lng: F.lng, addr: F.addr, by: prev ? prev.by || '' : '', srcId: prev ? prev.srcId || '' : '', realAt: c.real.toISOString(), camAt: c.cam.toISOString(), offsetSec: Math.round(c.diff / 1000), tolSec: c.tol,
    finds: fs.map(f => { const e = evTimes(c, f); return { desc: t(f.desc), camAt: e.found ? e.cam.toISOString() : '', realAt: e.found ? e.real.toISOString() : '', pid: f.pid || '', tag: t(f.tag), box: f.box, raw: f.rawUp ? f.raw : '', stamp: f.stamp || '' }; }),
    found: fs.map((f, n) => (fs.length > 1 ? `${n + 1}) ` : '') + t(f.desc)).filter(Boolean).join(' '), foundCamAt: first ? evTimes(c, first).cam.toISOString() : '', text: lineText(c), para: paraText(c) };
  try {
    const id = app.putTimecmp(item); F.savedId = id || ''; F.dirty = false; const n = caseItems(F.inc).findIndex(x => x.id === F.savedId) + 1;
    if (F.inc) { F.lastCase = F.inc; localStorage.setItem('tr-lastcase', F.inc); }
    if (window.TRACE_TIME && window.TRACE_TIME.hist && $('#hList')) window.TRACE_TIME.hist();
    const cn = F.inc; if (inFolder && navigator.onLine !== false) refreshTimeline(cn).then(() => { if (F.savedMsg && F.inc === cn) { F.savedMsg += ' · อัปเดตไทม์ไลน์ Excel แล้ว'; const el = $('#fwSaved'); if (el) el.textContent = F.savedMsg; } }).catch(() => app.toast('อัปเดตไฟล์ไทม์ไลน์ไม่ได้ — บันทึกครั้งถัดไปจะลองใหม่'));
    if (wasNew && !F.inc && !up.fail) { const nm = F.site; clearPoint(); scrollTo(0, 0); return app.toast(`📌 เก็บจุด "${nm}" แล้ว — ย้ายเข้าแฟ้มคดีได้ที่ 📌 จุดที่เก็บไว้`); }
    F.savedMsg = `✅ ${F.inc ? `เก็บเข้าแฟ้ม "${F.inc}" แล้ว${n ? ` — จุดที่ ${n}` : ''}` : 'เก็บจุดไว้แล้ว (ยังไม่อยู่ในแฟ้มคดี)'}${photoNote}`; rerender();
    const s = $('.fw-finds') || $('#fwSaved'); if (s) s.scrollIntoView({ block: 'center', behavior: 'smooth' });
    app.toast(up.fail ? 'บันทึกแล้ว — ภาพยังไม่ขึ้น จะลองส่งใหม่เองเมื่อมีสัญญาณ' : F.inc && wasNew ? 'เก็บแล้ว — เพิ่ม 🎯 ภาพที่พบในกล้อง ได้เลย หรือกด ➕ จุดถัดไป' : 'บันทึกแล้ว'); autoRetry(!up.fail);
  } catch { Q.push(item); F.dirty = false; queueNote(); app.toast(`ไม่มีอินเทอร์เน็ต — พักไว้ ${Q.length} รายการ จะบันทึกเองเมื่อต่อได้ (อย่าปิดหน้านี้)`); }
}
// ย้ายจุด (หลายจุดได้) เข้าแฟ้มคดี / กลับไปจุดที่เก็บไว้ (target = '') — คัดลอกภาพไปโฟลเดอร์ใหม่ก่อน ครบแล้วค่อยลบที่เดิม
async function movePoints(ids, target) {
  const app = A(); if (!app || app.readOnly() || navigator.onLine === false) return { ok: 0, bad: ids.length };
  const d = app.drive(), touched = new Set(); let ok = 0, bad = 0;
  for (const id of ids) {
    const x = fieldItems().find(y => y.id === id); if (!x || cnOf(x) === target) continue;
    const real = x.real ? new Date(x.real) : new Date(), dst = target ? caseRec(target) : { folder: looseBase(), camDir: `${looseDir()}/${ymd(real)}/${safeName(t(x.site)) || 'ไม่ระบุจุด'}` };
    const src = x.camDir || '', toDir = (dst && dst.camDir) || '';
    try {
      if (src && toDir && src !== toDir) {
        const Ls = LAY(src), Ld = LAY(toDir), files = [[x.cmpRaw, 'raw'], [x.cmpStamp, 'stp'], ...(x.finds || []).flatMap(f => [[f.raw, 'raw'], [f.stamp, 'stp']])].filter(f => f[0]);
        if (files.length) { await d.mkdirs(`${toDir}/${Ld.raw}`, dst.folder); await d.mkdirs(`${toDir}/${Ld.stp}`, dst.folder); }
        for (const [n, k] of files) { const bl = await d.getFile(`${src}/${Ls[k]}/${n}`); if (bl) await d.putFile(`${toDir}/${Ld[k]}/${n}`, bl); }
        for (const [n, k] of files) await d.delFile(`${src}/${Ls[k]}/${n}`).catch(() => {});
      }
      app.putTimecmp({ ...x, realAt: x.real, camAt: x.cam, cam: x.camName, caseName: target, camDir: src ? (toDir || src) : '' });
      touched.add(cnOf(x)); touched.add(target); ok++;
    } catch { bad++; }
  }
  for (const n of touched) refreshTimeline(n).catch(() => {});
  return { ok, bad };
}
// ---- ทีม: น้องเขียนไฟล์ข้อมูลจุดไว้ข้างไทม์ไลน์ → โต้ดูได้ และดึง (คัดลอก) เข้าแฟ้มคดีของตัวเอง ----
const SIDE = 'จุดเทียบเวลา (TRACE).json';
function sideJson(dir, items) {
  const rel = p => p && p.startsWith(dir + '/') ? p.slice(dir.length + 1) : '';
  return JSON.stringify({ v: 1, at: new Date().toISOString(), items: items.map(x => ({ id: x.id, dir: rel(x.camDir), site: x.site, addr: x.addr, srv: x.srv, camName: x.camName, map: x.map, lat: x.lat, lng: x.lng, real: x.real, cam: x.cam, offsetSec: x.offsetSec, tolSec: x.tolSec, inc: x.inc, label: x.label, text: x.text, para: x.para, found: x.found, foundCamAt: x.foundCamAt, cmpRaw: x.cmpRaw, cmpStamp: x.cmpStamp, shape: x.shape,
    finds: (x.finds || []).map(f => ({ desc: f.desc, camAt: f.camAt, realAt: f.realAt, tag: f.tag, box: f.box, raw: f.raw, stamp: f.stamp })) })) });
}
async function findSide(d, path, depth) {
  const L = (await d.listDir(path).catch(() => null)) || []; if (L.some(x => !x.folder && x.name === SIDE)) return path; if (depth >= 3) return '';
  for (const x of L) if (x.folder && !/^([0-578]_|ภาพ|ต้นฉบับ|ส่งไลน์|\d{2}-\d{2}-\d{2}$)/.test(x.name)) { const r = await findSide(d, `${path}/${x.name}`, depth + 1); if (r) return r; }
  return '';
}
async function teamPeek(src) { const d = A().drive(), jd = await findSide(d, src, 0); if (!jd) return null; const bl = await d.getFile(`${jd}/${SIDE}`); return bl ? { dir: jd, ...JSON.parse(await bl.text()) } : null; }
async function importTeam(src, who, target) {
  const app = A(), d = app.drive(), rec = caseRec(target); if (!rec || !rec.camDir) throw Error('nofolder');
  const j = await teamPeek(src); if (!j) throw Error('nodata');
  const have = new Set(fieldItems().map(x => x.srcId).filter(Boolean)), Ld = LAY(rec.camDir); let n = 0, skip = 0;
  for (const it of j.items || []) {
    const sid = `${who}/${it.id}`; if (have.has(sid)) { skip++; continue; }
    const from = it.dir ? `${j.dir}/${it.dir}` : j.dir, Ls = LAY(from), files = [[it.cmpRaw, 'raw'], [it.cmpStamp, 'stp'], ...(it.finds || []).flatMap(f => [[f.raw, 'raw'], [f.stamp, 'stp']])].filter(f => f[0]);
    if (files.length) { await d.mkdirs(`${rec.camDir}/${Ld.raw}`, rec.folder); await d.mkdirs(`${rec.camDir}/${Ld.stp}`, rec.folder); }
    for (const [nm, k] of files) { const bl = await d.getFile(`${from}/${Ls[k]}/${nm}`).catch(() => null); if (bl) await d.putFile(`${rec.camDir}/${Ld[k]}/${nm}`, bl); }
    app.putTimecmp({ ...it, id: '', realAt: it.real, camAt: it.cam, cam: it.camName, caseName: target, camDir: rec.camDir, by: who, srcId: sid }); n++;
  }
  await refreshTimeline(target).catch(() => {});
  return { n, skip };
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
  Object.assign(F, { inc: name, site: x.site || '', srv: x.srv || '', cam: x.camName || '', map: x.map || '', lat: x.lat || '', lng: x.lng || '', tol: String(x.tolSec ?? F.tol), open: -1, savedId: x.id || '', savedMsg: '', dirty: false, addr: x.addr || '', road: '', manual: false, choosing: '', editReal: false, camDay: false }); camStop();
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
  back: () => { // ปุ่ม ← กลับ ของแอป: เลือกแฟ้ม → ยกเลิก · หน้าจุด → กลับหน้ากล้อง (ถามก่อนถ้ายังไม่บันทึก) · หน้ากล้อง → ออก
    if (F.choosing || F.pick) { if (F.choosing === 'move') F.inc = F.mvFrom; F.choosing = ''; F.pick = null; F.create = ''; F.mvIds = []; rerender(); return true; }
    if (SEND.on) { SEND.on = false; sendClear(); rerender(); return true; }
    if (F.board) { boardGo(F.board === '*' ? '' : '*'); if (!F.board) { scrollTo(0, 0); } return true; } // แฟ้ม → รายชื่อแฟ้ม → กล้อง
    if (!F.photo && !F.savedId && !F.manual && !F.photoNote) return false;
    if (unsaved() && !confirm('ภาพนี้ยังไม่ได้เก็บ — ทิ้งภาพนี้?\n\nกด OK = ทิ้ง\nกด ยกเลิก = อยู่ต่อ')) return true;
    const fb = F.fromBoard; clearPoint(); F.ev = ''; F.allCases = false; F.fromBoard = ''; if (fb) { F.board = fb; rerender(); bwShow(); } scrollTo(0, 0); return true; },
  moveMany: ids => { if (!ids.length) return; F.mvFrom = F.inc; F.mvIds = ids.slice(); F.choosing = 'move'; if (!SCAN.done) scanCases(); rerender(); const c = $('#fwCard'); if (c) c.scrollIntoView({ block: 'start' }); },
  useCase: n => { F.lastCase = n; localStorage.setItem('tr-lastcase', n); if (!F.photo && !F.savedId) rerender(); const c = $('#fwCard'); if (c) c.scrollIntoView({ block: 'start' }); A().toast(`จุดต่อไปจะเก็บเข้าแฟ้ม "${n}" (กดเดียว)`); },
  myCases: () => caseRecs().filter(r => r.camDir && !r.done).map(r => r.name), teamPeek, importTeam, movePoints, thaiArea, rescan: () => Object.assign(SCAN, { list: [], batches: [], muleRoot: '', busy: false, done: false }), mount, load, exportCsv, refreshTimeline, caseOf: x => cnOf(x), parseTh, calc: () => calc(), _F: F, _t: { lineText, paraText, ownShots, fromLine, thDate, evTimes, coordsFrom, exifDate, dur, maskD, maskT, setDT, newFind } }; // _t = ให้ tests/unit-field.cjs ตรวจสูตร
})();
