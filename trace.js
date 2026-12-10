/* NEXUS TRACE by TOTO · เครื่องมือสืบสวน — หน้าจอหลัก (คอม/มือถือ ใช้หน้าเดียวกัน)
   ข้อมูลชุดเดียวใน OneDrive (เข้ารหัส) ทุกเครื่องเท่ากัน แก้ที่ไหนก็รวมเข้าไฟล์เดียว */
(() => {
'use strict';
const { Vault, newId } = window.TRACE_VAULT; const ST = window.TRACE_STORE;
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v, max = 500) => String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, max);
const nk = s => String(s || '').toLowerCase().replace(/\s+/g, '').replace(/สถานีตำรวจ/g, '').replace(/ตำรวจ/g, '').replace(/[.ฯ]/g, '');
const isMobile = () => matchMedia('(max-width:720px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const S = { tab: 'home', camQ: '', camG: '', logQ: '', mapMode: 'browse', mapQ: '', mapGroup: '', shown: new Set(), remote: null, etag: null, dirty: false, saving: null, readOnly: false, lastSync: '', syncMsg: '', lastAct: Date.now(), pendingRender: false };
const V = new Vault(); if (ST.TEST) window.__V = V; // ทดสอบเท่านั้น (localhost ?test=1)

// ---------- พื้นฐาน ----------
let toastTimer;
function toast(m) { const el = $('#toast'); el.textContent = m; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600); }
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement('textarea'); a.value = text; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select(); try { document.execCommand('copy'); } catch {} a.remove(); }
  toast(`คัดลอก${label || ''}แล้ว`);
}
function clearClipboardLater(value) { setTimeout(async () => { try { const cur = await navigator.clipboard.readText(); if (cur === value) await navigator.clipboard.writeText(''); } catch { try { await navigator.clipboard.writeText(''); } catch {} } }, 30000); }
function openUrl(u) { if (/^https?:\/\//i.test(u || '')) window.open(u, '_blank', 'noopener,noreferrer'); else toast('ลิงก์ไม่ถูกต้อง'); }
function dlg(html, onSubmit) {
  const d = $('#dlg'); $('#dlgBody').innerHTML = html;
  const f = $('#dlgForm'); f.onsubmit = async e => { if (e.submitter && e.submitter.value === 'cancel') { d.close(); return; } e.preventDefault(); try { if ((await onSubmit(new FormData(f), e.submitter)) !== false) d.close(); } catch (err) { toast(err.message === 'readonly' ? 'ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้' : 'ดำเนินการไม่สำเร็จ'); } };
  d.showModal(); const first = d.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea'); if (first) first.focus();
}
document.addEventListener('change', e => { if (e.target.matches('#dlg [data-showpw]')) { const pw = e.target.closest('form').querySelector('[name=password]'); if (pw) pw.type = e.target.checked ? 'text' : 'password'; } });
const fmtDate = iso => { try { return new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } };
const stamp = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear() + 543}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
function syncBadge(text, cls) { S.syncMsg = text; const el = $('#sync'); if (el) { el.textContent = text; el.className = 'sync ' + (cls || ''); } }

// ---------- ซิงก์ ----------
function changed() { if (S.readOnly) throw Error('readonly'); S.dirty = true; syncBadge('กำลังบันทึก…', 'busy'); clearTimeout(S.saveTimer); S.saveTimer = setTimeout(() => flush(), 300); }
async function flush() {
  if (S.saving) { await S.saving; if (!S.dirty) return; }
  if (!V.unlocked || !S.dirty) return;
  S.saving = (async () => {
    for (let i = 0; i < 6; i++) {
      try {
        S.dirty = false; const text = await V.serialize();
        S.etag = await ST.save(text, S.etag); ST.cache.set(text, S.etag); S.lastSync = new Date().toISOString(); syncBadge('✓ บันทึกออนไลน์แล้ว', 'ok'); return;
      } catch (e) {
        if (e.conflict) { const r = await ST.load(); if (r) { await V.absorb(r.text); S.etag = r.etag; S.merged = true; } S.dirty = true; continue; } // อีกเครื่องเพิ่งบันทึก → รวมแล้วบันทึกใหม่
        S.dirty = true; syncBadge(e.message === 'login' ? '⚠ ต้องเข้าสู่ระบบ Microsoft ใหม่' : '⚠ ยังไม่ได้บันทึก (ไม่มีอินเทอร์เน็ต) ระบบจะลองใหม่', 'bad'); return;
      }
    }
    syncBadge('⚠ บันทึกไม่สำเร็จ ลองใหม่', 'bad');
  })();
  try { await S.saving; } finally { S.saving = null; if (S.merged) { S.merged = false; S.pendingRender = true; } }
}
async function pull(force) { // ดึงของเครื่องอื่นมารวม · กันเรียกซ้อน (focus + visibilitychange + ตัวจับเวลา มาพร้อมกันตอนสลับแอปกลับ)
  if (!V.unlocked || S.saving || S.pulling) return;
  S.pulling = true;
  try {
    const tag = await ST.head();
    if (S.readOnly && tag && tag === S.etag) { S.readOnly = false; syncBadge('✓ ข้อมูลล่าสุด', 'ok'); toast('เชื่อมต่ออินเทอร์เน็ตแล้ว แก้ไขได้'); } // เปิดตอนออฟไลน์ สำเนาตรงกับบนเน็ต → แก้ไขได้เลย
    if (!force && tag === S.etag) { if (S.dirty) flush(); return; }
    const r = await ST.load(); if (!r) return;
    await V.absorb(r.text); S.etag = r.etag; ST.cache.set(r.text, r.etag); S.lastSync = new Date().toISOString();
    if (S.readOnly) { S.readOnly = false; toast('กลับมาออนไลน์แล้ว'); }
    syncBadge('✓ ข้อมูลล่าสุด', 'ok');
    S.pendingRender = true;
    if (S.dirty) await flush();
    softRender();
  } catch (e) { syncBadge(e.message === 'login' ? '⚠ ต้องเข้าสู่ระบบ Microsoft ใหม่' : '⚠ ไม่มีอินเทอร์เน็ต', 'bad'); }
  finally { S.pulling = false; }
}
function softRender() { // ไม่วาดใหม่ตอนกำลังพิมพ์/เปิดหน้าต่างแก้ไข
  const busy = $('#dlg').open || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.matches('#q,#mq'));
  if (busy) { S.pendingRender = true; return; } S.pendingRender = false;
  if (S.tab === 'time' && $('#hList') && window.TRACE_TIME && window.TRACE_TIME.hist) return window.TRACE_TIME.hist(); // หน้าเทียบเวลา: อัปเดตแค่รายการ ไม่ล้างช่องที่กรอกค้างไว้
  render();
}
setInterval(() => { if (document.visibilityState === 'visible') pull(false); }, ST.TEST ? 3000 : 20000);
setInterval(() => { if (S.pendingRender && V.unlocked) softRender(); }, 1000); // ข้อมูลจากเครื่องอื่นเข้ามาตอนกำลังพิมพ์ → วาดใหม่เมื่อว่าง
addEventListener('focus', () => pull(false));
addEventListener('online', () => pull(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(false); }); // มือถือสลับแอปกลับมา
$('#dlg').addEventListener('close', () => { if (S.pendingRender) softRender(); });

// ---------- ล็อก ----------
const idleMs = () => (+(V.data?.settings?.idleMin) || 10) * 60000;
['pointerdown', 'keydown', 'touchstart', 'wheel', 'input'].forEach(ev => addEventListener(ev, () => { S.lastAct = Date.now(); }, { passive: true }));
setInterval(() => { if (V.unlocked && Date.now() - S.lastAct > idleMs()) lockNow('ล็อกอัตโนมัติเพราะไม่ได้ใช้งาน'); }, 5000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && V.unlocked && Date.now() - S.lastAct > idleMs()) lockNow('ล็อกอัตโนมัติเพราะไม่ได้ใช้งาน'); });
async function lockNow(msg) { // กันเรียกซ้อน (ตัวจับเวลา + สลับแอปกลับ มาพร้อมกัน) และขึ้นหน้าล็อกทันที ไม่ปล่อยจอว่าง
  if (S.locking) return S.locking; S.locking = (async () => { lockScreen('<p class="muted">🔒 กำลังล็อก…</p>');
  try { await Promise.race([flush(), new Promise(r => setTimeout(r, 5000))]); } catch {} if (window.TRACE_MAP) window.TRACE_MAP.close(); V.lock(); S.shown.clear(); if (window.TRACE_POINTS) window.TRACE_POINTS.clearMem(); $('#dlg').open && $('#dlg').close(); $('#view').innerHTML = ''; setWho(); try { await boot(msg); } catch { welcomeScreen(); } })(); try { await S.locking; } finally { S.locking = null; } }
// กันจอว่าง: เปิดอยู่แต่หน้าว่าง → วาดใหม่ · ล็อกอยู่แต่ไม่มีหน้าล็อก → เปิดหน้าล็อก (มือถือสลับแอปกลับมาบางจังหวะ)
setInterval(() => { if (document.hidden || S.locking) return; const v = $('#view'), l = $('#lock');
  if (V.unlocked && l.hidden && v && !v.children.length) { setWho(); render(); }
  else if (!V.unlocked && l.hidden && !S.booting) boot(); }, 1500);
$('#lockBtn').onclick = () => lockNow();
// ปิดโปรแกรม = ล็อก + ล้างข้อมูลที่ถอดรหัสออกจากหน่วยความจำ แล้วปิดหน้าต่าง (มือถือปิดหน้าต่างเองไม่ได้ → ขึ้นหน้าปิดแล้ว)
$('#closeBtn').onclick = async () => { await lockNow('ปิดโปรแกรมแล้ว — ล้างข้อมูลออกจากเครื่องนี้แล้ว (ปัดแอปออกได้เลย)'); setWho(); try { window.close(); } catch {} };
// ชื่อผู้ใช้ (ตั้งในหน้าตั้งค่า เก็บในข้อมูลเข้ารหัสของแต่ละคน) — ใช้ต่อเป็นชื่อโฟลเดอร์/บันทึกงานตอนแชร์ทีม
function userName(full) { const st = (V.data && V.data.settings) || {}; const n = [st.uRank, st.uName].filter(Boolean).join(' '); return n ? n + (st.uNick ? ` (${st.uNick})` : '') : ''; }
function setStick() { const t = $('.top'), tb = $('#tabs'); if (!t || !tb) return; const mob = getComputedStyle(tb).position === 'fixed'; document.documentElement.style.setProperty('--stick', (t.offsetHeight + (mob ? 0 : tb.offsetHeight)) + 'px'); } // ความสูงหัวแอป → แถบ "← กลับ" ติดใต้หัวพอดี
addEventListener('resize', () => setStick());
function setWho() { setTimeout(setStick, 0); // หัวแอป: ชื่อเต็มใต้โลโก้ + ป้ายบทบาทมุมขวาบน (👑 แอดมิน / 👤 ผู้ใช้ / ⏳ รออนุมัติ)
  const el = $('#brandSub'), chip = $('#whoChip'); if (!el) return; const on = V.unlocked && V.data, n = on ? userName() : '';
  el.textContent = n || 'ระบบติดตามร่องรอย'; el.classList.toggle('who', !!n);
  if (!chip) return; const st = on ? V.data.settings || {} : {}, r = st.teamRole;
  const [ic, lb, cls] = r === 'admin' ? ['👑', 'แอดมิน', 'admin'] : r === 'pending' ? ['⏳', 'รออนุมัติ', 'pend'] : r === 'off' ? ['⛔', 'ถูกระงับ', 'pend'] : ['👤', 'ผู้ใช้', 'user'];
  chip.hidden = !on; chip.className = 'who-chip ' + cls; chip.title = `${lb}${n ? ' · ' + n : ''}`;
  chip.innerHTML = `${ic} <b>${lb}</b>${n ? `<span class="wc-n"> · ${esc(st.uNick || st.uName || '')}</span>` : ''}`;
}
// ---------- ติดตั้งลงเครื่อง (PWA) ----------
// คอม/Android: เบราว์เซอร์ให้ติดตั้งด้วยปุ่มเดียว (beforeinstallprompt) · iPhone/iPad: Apple ไม่อนุญาต → แสดงภาพบอกทาง 3 แตะ
let installEv = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; document.querySelectorAll('[data-install]').forEach(b => b.hidden = false); });
window.addEventListener('appinstalled', () => { installEv = null; localStorage.setItem('tr-installed', '1'); toast('ติดตั้ง TRACE แล้ว — เปิดจากไอคอนบนหน้าจอได้เลย'); document.querySelectorAll('[data-install]').forEach(b => b.hidden = true); });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inLine = () => /\bLine\//i.test(navigator.userAgent);
const canInstall = () => !isStandalone() && (!!installEv || isIOS() || inLine());
function installBtn(cls = 'gold') { return isStandalone() ? '' : `<button type="button" class="${cls} inst-btn" data-install${canInstall() ? '' : ' hidden'}>📲 ติดตั้ง TRACE ลงเครื่องนี้</button>`; }
async function doInstall() {
  if (inLine()) { // เปิดจากในไลน์ → ติดตั้งไม่ได้ ต้องเปิดในเบราว์เซอร์ก่อน
    const u = new URL(location.href); u.searchParams.set('openExternalBrowser', '1'); location.href = u.href; return; }
  if (installEv) { installEv.prompt(); const r = await installEv.userChoice.catch(() => ({})); if (r.outcome === 'accepted') installEv = null; return; }
  if (isIOS()) return iosGuide();
  toast('เบราว์เซอร์นี้ติดตั้งไม่ได้ — เปิดลิงก์ใน Chrome หรือ Edge');
}
function iosGuide() {
  const ov = document.createElement('div'); ov.className = 'ios-guide';
  ov.innerHTML = `<div class="ig-card"><b>📲 ติดตั้ง TRACE บน iPhone (3 แตะ)</b>
    <ol><li>แตะปุ่ม <span class="ig-k">•••</span> หรือ <span class="ig-k">⬆︎ แชร์</span> ที่แถบล่างของ Safari</li>
    <li>เลือก <span class="ig-k">⊕ เพิ่มไปยังหน้าจอโฮม</span> <small>(ถ้าไม่เห็น ให้เลื่อนรายการลง)</small></li>
    <li>แตะ <span class="ig-k">เพิ่ม</span> มุมขวาบน → ไอคอน TRACE จะอยู่บนหน้าจอ</li></ol>
    <p class="muted">จากนั้น<b>ปิด Safari แล้วเปิด TRACE จากไอคอน</b> (ล็อกอินในแอป ข้อมูลจะอยู่ในแอป)</p>
    <button type="button" class="gold" id="igOk">เข้าใจแล้ว</button></div><div class="ig-arrow">⬇︎</div>`;
  document.body.append(ov); ov.querySelector('#igOk').onclick = () => ov.remove(); ov.onclick = e => { if (e.target === ov) ov.remove(); };
}
document.addEventListener('click', e => { if (e.target.closest('[data-install]')) doInstall(); });
// ---------- หน้ายินดีต้อนรับ (ครั้งแรก ก่อนเข้าสู่ระบบ) ----------
const TOUR = [
  ['📷', 'กล้อง ตร.', 'หากล้องใกล้จุดเกิดเหตุ ดูรหัสเข้าระบบกล้องแต่ละ สภ. พร้อมแผนที่'],
  ['🚘', 'LPR', 'จุดอ่านป้ายทะเบียนทั่วประเทศ ค้นจากจังหวัด/ระยะรอบตัว'],
  ['⏱️', 'เทียบเวลากล้อง', 'ถ่ายจอกล้อง เทียบกับเวลามาตรฐาน ส่งรายงานไลน์ เก็บเข้าโฟลเดอร์คดี'],
  ['🏎️', 'คำนวณความเร็ว', 'จากระยะทางและเวลาระหว่างกล้อง 2 ตัว'],
  ['🔒', 'ปลอดภัย', 'ข้อมูลเข้ารหัส อยู่ใน OneDrive ของตัวเอง เปิดได้ทั้งคอมและมือถือ']];
function welcomeScreen(err) {
  const team = !!localStorage.getItem('tr-join');
  lockScreen(`<div class="welcome"><h2>ยินดีต้อนรับสู่ TRACE</h2><p class="muted">ใช้ทำอะไรได้บ้าง</p>
    <div class="tour">${TOUR.map(([i, t, d]) => `<div class="tour-i"><span>${i}</span><div><b>${t}</b><small>${d}</small></div></div>`).join('')}</div>
    ${!isStandalone() && (isIOS() || inLine()) ? `<div class="warn" style="margin:8px 0">${inLine() ? 'กำลังเปิดในไลน์ — กดติดตั้งเพื่อเปิดใน Safari/Chrome ก่อน' : '<b>ติดตั้งก่อน</b> แล้วเปิด TRACE จากไอคอนบนหน้าจอ ค่อยเข้าสู่ระบบในแอป'}</div>` : ''}
    ${installBtn()}
    <div class="msg">${esc(err ? 'เข้าสู่ระบบไม่สำเร็จ: ' + err : '')}</div>
    <div class="wl-acts"><button class="${isStandalone() || !isIOS() ? 'gold' : ''}" id="msTeam">👥 สมาชิกทีม (มีรหัสเชิญ) — เข้าสู่ระบบ</button>
    <button class="linkbtn" id="msLogin">${team ? 'ไม่ใช่สมาชิกทีม — ' : ''}แอดมิน / ใช้คนเดียว — เข้าสู่ระบบ Microsoft</button></div>
    <small class="muted">ใช้บัญชี Microsoft ของตัวเอง (hotmail / outlook) — ยังไม่มี สมัครฟรีที่ signup.live.com</small></div>`);
  $('#msTeam').onclick = () => { ST.setTeamMode(true); localStorage.setItem('tr-join', '1'); ST.login(); };
  $('#msLogin').onclick = () => { localStorage.removeItem('tr-join'); ST.login(); };
}

function lockScreen(html) { const l = $('#lock'); l.hidden = false; $('#lockBody').innerHTML = html; }
async function boot(msg) { S.booting = true; try { return await boot0(msg); } finally { S.booting = false; } }
async function boot0(msg) {
  if (/[?&]join=1/.test(location.search)) { // ลิงก์สมัครทีม: ขอสิทธิ์โฟลเดอร์ที่แชร์ตั้งแต่ล็อกอินครั้งแรก แล้วเปิดหน้าสมัครหลังเข้าโปรแกรม
    ST.setTeamMode(true); localStorage.setItem('tr-join', '1');
    const u = new URL(location.href); u.searchParams.delete('join'); history.replaceState(null, '', u.href);
  }
  if (!ST.configured) return lockScreen('<div class="warn" style="margin-top:14px">ยังไม่ได้ตั้งค่า Microsoft (config.js)</div>');
  let red = { done: false }; try { red = await ST.handleRedirect(); } catch (e) { red = { error: e.message }; }
  if (!ST.signedIn() || (ST.TEST && /[?&]welcome=1/.test(location.search))) {
    return welcomeScreen(red.error);
  }
  lockScreen('<p class="muted">กำลังโหลดข้อมูล…</p>');
  let r = null; S.readOnly = false;
  try { r = await ST.load(); }
  catch (e) {
    if (e.message === 'login') { ST.signOut(); return boot('การเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่'); }
    const c = ST.cache.get(); if (!c) {
      const why = String(e && e.message || e || '').slice(0, 160), net = /fetch|load failed|network/i.test(why);
      lockScreen(`<div class="warn" style="margin-top:14px">${net ? 'เชื่อมต่อ OneDrive ไม่ได้ (อินเทอร์เน็ต/สัญญาณ)' : 'โหลดข้อมูลจาก OneDrive ไม่สำเร็จ'} และเครื่องนี้ยังไม่มีสำเนา<br><small>สาเหตุ: ${esc(why || 'ไม่ทราบ')}</small></div>
        <div class="row" style="justify-content:center;margin-top:10px"><button id="retry">ลองใหม่</button><button id="relogin">เข้าสู่ระบบ Microsoft ใหม่</button></div>`);
      $('#retry').onclick = () => boot(); $('#relogin').onclick = () => { ST.signOut(); boot(); }; return; }
    r = { text: c.text, etag: c.etag }; S.readOnly = true;
  }
  S.remote = r; S.restoreUp = false;
  if (!r) { // ไม่มีไฟล์บน OneDrive — ถ้าเครื่องนี้มีสำเนาเข้ารหัส ห้ามพาไปตั้งรหัสใหม่ (จะได้ข้อมูลว่าง) ให้กู้จากสำเนาขึ้นไปแทน
    const c = ST.cache.get();
    if (c && c.text) { S.remote = { text: c.text, etag: null }; S.restoreUp = true; return unlockScreen(msg); }
    return setupScreen();
  }
  unlockScreen(msg);
}
function setupScreen() {
  lockScreen(`<form id="setupForm"><b>ตั้งรหัสผ่านเข้าโปรแกรม (ครั้งแรก)</b>
    <label>รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)<input type="password" name="p1" autocomplete="new-password" minlength="8" required></label>
    <label>ยืนยันรหัสผ่านอีกครั้ง<input type="password" name="p2" autocomplete="new-password" minlength="8" required></label>
    <div class="msg" id="lockMsg"></div><button class="gold" type="submit">ตั้งรหัสผ่าน</button>
    <small class="muted">ใช้รหัสผ่านนี้ทุกเครื่อง (คอมพิวเตอร์/โทรศัพท์มือถือ) · ตรวจสอบแป้นพิมพ์ภาษาไทย/อังกฤษก่อนพิมพ์</small></form>`);
  $('#setupForm').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target); const m = $('#lockMsg');
    if (f.get('p1') !== f.get('p2')) { m.textContent = 'รหัสผ่านทั้ง 2 ช่องไม่ตรงกัน'; return; }
    m.textContent = 'กำลังสร้าง…';
    const rk = await V.create(f.get('p1'));
    try { const text = await V.serialize(); S.etag = await ST.save(text, null); ST.cache.set(text, S.etag); }
    catch (err) { V.lock(); m.textContent = err.conflict ? 'มีเครื่องอื่นตั้งรหัสผ่านไว้แล้ว — โหลดหน้าใหม่แล้วใช้รหัสผ่านนั้น' : 'บันทึกขึ้น OneDrive ไม่สำเร็จ'; return; }
    $('#lockBody').innerHTML = `<div style="text-align:left;display:grid;gap:10px;margin-top:14px"><b>รหัสกู้คืน (ใช้เมื่อลืมรหัสผ่าน)</b><div class="rk">${esc(rk)}</div>
      <div class="warn">จดรหัสนี้ลงกระดาษและเก็บไว้ในที่ปลอดภัย <b>แสดงเพียงครั้งเดียว</b> หากลืมทั้งรหัสผ่านและรหัสกู้คืน จะไม่สามารถเปิดข้อมูลได้อีก (ห้ามถ่ายภาพเก็บในโทรศัพท์มือถือหรือ LINE)</div>
      <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="rkOk" style="width:auto"> จดเก็บรหัสกู้คืนเรียบร้อยแล้ว</label><button class="gold" id="rkGo" disabled>เข้าใช้งาน</button></div>`;
    $('#rkOk').onchange = ev => { $('#rkGo').disabled = !ev.target.checked; };
    $('#rkGo').onclick = () => startApp();
  };
}
function unlockScreen(msg) {
  lockScreen(`<form id="unlockForm"><div id="devUnlock"></div><label><span id="pwLabel">รหัสผ่าน</span><input type="password" name="pw" autocomplete="current-password" required></label>
    <div class="msg" id="lockMsg">${esc(msg || '')}</div><button class="gold" type="submit">เปิดโปรแกรม</button>
    ${S.readOnly ? '<div class="warn">ไม่มีอินเทอร์เน็ต — เปิดดูสำเนาล่าสุดในเครื่องได้ (แก้ไขไม่ได้)</div>' : ''}
    ${S.restoreUp ? `<div class="warn">ไม่พบไฟล์ข้อมูลบน OneDrive (อาจถูกย้ายหรือลบ) แต่เครื่องนี้มีสำเนาเข้ารหัสล่าสุด${ST.cache.get()?.at ? ` (${esc(new Date(ST.cache.get().at).toLocaleString('th-TH'))})` : ''} — ใส่รหัสผ่านเพื่อเปิด แล้วระบบจะส่งสำเนานี้กลับขึ้น OneDrive ให้</div><button type="button" class="linkbtn" id="freshSetup">ไม่ใช้สำเนา — ตั้งรหัสผ่านใหม่ เริ่มต้นข้อมูลว่าง</button>` : ''}
    <div class="row" style="justify-content:space-between"><button type="button" class="linkbtn" id="useRk">ลืมรหัสผ่าน? ใช้รหัสกู้คืน</button><button type="button" class="linkbtn" id="msOut">ออกจาก Microsoft</button></div></form>`);
  const form = $('#unlockForm'); let useRk = false; let fails = +(sessionStorage.getItem('tr-fails') || 0);
  $('#useRk').onclick = () => { useRk = !useRk; $('#pwLabel').textContent = useRk ? 'รหัสกู้คืน (ตัวอักษร 24 ตัว)' : 'รหัสผ่าน'; const i = form.pw; i.type = useRk ? 'text' : 'password'; i.value = ''; i.focus(); $('#lockMsg').textContent = ''; $('#useRk').textContent = useRk ? 'กลับไปใช้รหัสผ่าน' : 'ลืมรหัสผ่าน? ใช้รหัสกู้คืน'; };
  if ($('#freshSetup')) $('#freshSetup').onclick = () => { if (confirm('เริ่มข้อมูลว่างใหม่ทั้งหมด? สำเนาในเครื่องนี้จะไม่ถูกใช้ (ยังไม่ถูกลบจนกว่าจะบันทึกครั้งแรก)')) { S.restoreUp = false; S.remote = null; setupScreen(); } };
  $('#msOut').onclick = async () => { if (confirm('ออกจากบัญชี Microsoft ในเครื่องนี้ และลบสำเนาในเครื่อง? (ยกเลิกการจดจำเครื่องนี้ด้วย)')) { ST.signOut(); if (DEV()) await DEV().forget(); if (window.TRACE_POINTS) await window.TRACE_POINTS.forgetLocal(); boot(); } };
  form.onsubmit = async e => {
    e.preventDefault(); const m = $('#lockMsg');
    const wait = +(sessionStorage.getItem('tr-wait') || 0) - Date.now(); if (wait > 0) { m.textContent = `ใส่รหัสผิดหลายครั้ง โปรดรอ ${Math.ceil(wait / 1000)} วินาที`; return; }
    const v = form.pw.value; if (!v) { m.textContent = 'ใส่รหัสผ่าน หรือกดปุ่มด้านบน'; form.pw.focus(); return; }
    m.textContent = 'กำลังตรวจสอบ…';
    try { await V.unlock(S.remote.text, useRk ? { recoveryKey: v } : { password: v }); }
    catch (err) {
      fails++; sessionStorage.setItem('tr-fails', fails); if (fails >= 5) sessionStorage.setItem('tr-wait', Date.now() + Math.min(300000, 30000 * 2 ** (fails - 5)));
      m.textContent = err.message === 'wrong' ? 'รหัสผ่านไม่ถูกต้อง (ตรวจสอบแป้นพิมพ์ภาษาไทย/อังกฤษ)' : 'ไม่สามารถเปิดไฟล์ข้อมูลได้'; form.pw.select(); return;
    }
    sessionStorage.removeItem('tr-fails'); sessionStorage.removeItem('tr-wait');
    afterUnlock(); if (V.viaRecovery) forcePassword(); else offerDevice();
  };
  devButton(form);
}
function afterUnlock() {
  S.etag = S.remote.etag; S.remote = null; startApp();
  if (S.restoreUp) { S.restoreUp = false; S.dirty = true; flush().then(() => { if (!S.dirty) toast('ส่งสำเนาในเครื่องกลับขึ้น OneDrive แล้ว'); }); }
}
// ---------- จำเครื่องนี้ / Face ID ----------
const DEV = () => window.TRACE_DEVICE;
async function devButton(form) {
  let st = null; try { st = DEV() && await DEV().status(); } catch {}
  const box = $('#devUnlock'); if (!box) return;
  if (!st || st.expired || !S.remote || (st.vid && st.vid !== Vault.vid(S.remote.text))) {
    if (st && st.expired) $('#lockMsg').textContent = 'การจดจำเครื่องนี้หมดอายุแล้ว โปรดใส่รหัสผ่าน';
    setTimeout(() => form.pw.focus(), 50); return;
  }
  const bio = st.mode === 'bio'; const rec = await DEV().load();
  box.innerHTML = `<button type="button" class="gold devgo" id="devGo">${bio ? '🙂 เปิดด้วย Face ID / ลายนิ้วมือ' : '🔓 เข้าใช้งานทันที (เครื่องที่จดจำไว้)'}</button><div class="or">หรือใส่รหัสผ่าน</div>`;
  form.pw.required = false;
  $('#devGo').onclick = async () => {
    const m = $('#lockMsg'); m.textContent = bio ? 'กำลังสแกนใบหน้า/ลายนิ้วมือ…' : 'กำลังเปิด…';
    let raw;
    try { raw = await DEV().unlock(rec); }
    catch (e) { m.textContent = e.name === 'NotAllowedError' ? 'ยกเลิกหรือสแกนไม่ผ่าน — ลองอีกครั้ง หรือใส่รหัสผ่าน' : e.message === 'expired' ? 'การจดจำเครื่องนี้หมดอายุแล้ว โปรดใส่รหัสผ่าน' : 'เปิดด้วยวิธีนี้ไม่ได้ — โปรดใส่รหัสผ่าน'; if (e.message === 'expired' || e.message === 'none') box.innerHTML = ''; return; }
    try { await V.unlockWithDek(S.remote.text, raw); }
    catch { await DEV().forget(); box.innerHTML = ''; m.textContent = 'ข้อมูลที่จดจำไว้ใช้กับไฟล์ข้อมูลนี้ไม่ได้แล้ว — โปรดใส่รหัสผ่าน แล้วตั้งค่าจดจำเครื่องใหม่'; form.pw.required = true; return; }
    sessionStorage.removeItem('tr-fails'); sessionStorage.removeItem('tr-wait'); afterUnlock();
  };
  if (!bio) setTimeout(() => $('#devGo') && $('#devGo').focus(), 50);
}
async function setupDevice(mode, days) {
  if (!V.unlocked) return;
  try {
    const r = await DEV().enable(new Uint8Array(V.dekRaw), mode, days, V.id);
    toast(mode === 'bio' ? (r.prf ? 'ตั้งค่า Face ID/ลายนิ้วมือแล้ว — ครั้งถัดไปสแกนเพื่อเข้าใช้งานได้ทันที' : 'ตั้งค่าแล้ว — ครั้งถัดไปสแกนเพื่อเข้าใช้งานได้ทันที') : 'จดจำเครื่องนี้แล้ว — ครั้งถัดไปกดเข้าใช้งานได้ทันที');
    return true;
  } catch (e) { toast(e.name === 'NotAllowedError' ? 'ยกเลิกการสแกน' : e.name === 'InvalidStateError' ? 'เครื่องนี้มีกุญแจเดิมอยู่ โปรดลองใหม่อีกครั้ง' : 'ตั้งค่าไม่สำเร็จ: ' + (e.message || e.name)); return false; }
}
function deviceForm(bio) {
  return `<label>ระยะเวลาจดจำ<select name="days">${[[7, '7 วัน'], [30, '30 วัน'], [90, '90 วัน'], [365, '1 ปี']].map(([d, l]) => `<option value="${d}"${d === 30 ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
   <div class="dlg-acts" style="flex-wrap:wrap">${bio ? '<button class="gold" value="bio">🙂 ใช้ Face ID / ลายนิ้วมือ</button>' : ''}<button ${bio ? '' : 'class="gold" '}value="quick">🔓 กดเข้าใช้งานได้ทันที (ไม่ต้องสแกน)</button><button value="skip" formnovalidate>ไม่ใช้</button></div>
   <small class="muted">ใช้เฉพาะเครื่องส่วนตัวเท่านั้น · การล็อกอัตโนมัติยังทำงานตามปกติ · ยกเลิกได้ที่ ⚙️ ตั้งค่า → เครื่องนี้</small>`;
}
async function devCard() {
  const el = $('#devCard'); if (!el || !DEV()) return;
  let st = null, bio = false; try { st = await DEV().status(); bio = await DEV().bioAvailable(); } catch {}
  if (!$('#devCard')) return;
  const on = st && !st.expired;
  el.innerHTML = on ? `<p>✅ จดจำเครื่องนี้แล้ว — ${st.mode === 'bio' ? `เปิดด้วย Face ID / ลายนิ้วมือ${st.prf ? '' : ' (แบบสแกนก่อนเปิด)'}` : 'กดเข้าใช้งานได้ทันที ไม่ต้องสแกน'}<br><small class="muted">ใช้ได้ถึง ${esc(fmtDate(st.until))}</small></p>
     <div class="row"><button type="button" data-dev="change">เปลี่ยนวิธี / ต่ออายุ</button><button type="button" class="danger" data-dev="forget">ยกเลิกการจดจำเครื่องนี้</button></div>`
    : `<p class="muted">${bio ? 'เครื่องนี้รองรับการสแกนใบหน้า/ลายนิ้วมือ — ' : ''}ตั้งค่าไว้แล้วครั้งถัดไปไม่ต้องพิมพ์รหัสผ่าน${st && st.expired ? ' (ของเดิมหมดอายุแล้ว)' : ''}</p><button type="button" class="gold" data-dev="change">ตั้งค่าจดจำเครื่องนี้</button>`;
  el.onclick = async e => {
    const b = e.target.closest('[data-dev]'); if (!b) return;
    if (b.dataset.dev === 'forget') { if (!confirm('ยกเลิกการจดจำเครื่องนี้? ครั้งถัดไปต้องพิมพ์รหัสผ่าน')) return; await DEV().forget(); toast('ยกเลิกการจดจำเครื่องนี้แล้ว'); return devCard(); }
    dlg(`<h3>จดจำเครื่องนี้</h3><p class="muted">เลือกวิธีเข้าใช้งานครั้งถัดไป (มีผลเฉพาะเครื่องนี้ ไม่มีผลกับเครื่องอื่น)</p>${deviceForm(bio)}`, async (f, sub) => {
      if (!sub || sub.value === 'skip') return; if (await setupDevice(sub.value, +f.get('days') || 30)) localStorage.removeItem('tr-dev-ask'); devCard();
    });
  };
}
async function offerDevice() {
  if (!DEV() || localStorage.getItem('tr-dev-ask') === 'no') return;
  let st = null; try { st = await DEV().status(); } catch {} if (st && !st.expired) return;
  const bio = await DEV().bioAvailable();
  dlg(`<h3>ต้องการจดจำเครื่องนี้หรือไม่?</h3><p class="muted">ครั้งถัดไปไม่ต้องพิมพ์รหัสผ่าน${bio ? ' — สแกนใบหน้า/ลายนิ้วมือเพื่อเข้าใช้งาน' : ' — กดปุ่มเดียวเพื่อเข้าใช้งาน'}</p>${deviceForm(bio)}
   <label style="display:flex;gap:6px;align-items:center;font-size:13px;margin-top:6px"><input type="checkbox" name="never" style="width:auto"> ไม่ต้องถามอีกในเครื่องนี้</label>`, async (f, sub) => {
    if (f.get('never')) localStorage.setItem('tr-dev-ask', 'no');
    if (!sub || sub.value === 'skip') return;
    await setupDevice(sub.value, +f.get('days') || 30);
  });
}
function forcePassword() {
  dlg(`<h3>ตั้งรหัสผ่านใหม่</h3><p class="muted">เข้าใช้งานด้วยรหัสกู้คืนแล้ว โปรดตั้งรหัสผ่านใหม่ (รหัสกู้คืนเดิมยังใช้ได้)</p>
    <label>รหัสผ่านใหม่<input type="password" name="n1" minlength="8" required autocomplete="new-password"></label><label>ยืนยันรหัสผ่าน<input type="password" name="n2" minlength="8" required autocomplete="new-password"></label>
    <div class="dlg-acts"><button class="gold" value="ok">บันทึก</button></div>`, async f => {
    if (f.get('n1') !== f.get('n2')) { toast('รหัสผ่านทั้ง 2 ช่องไม่ตรงกัน'); return false; }
    await V.setPassword(f.get('n1')); changed(); toast('ตั้งรหัสผ่านใหม่แล้ว');
  });
}
// ---------- ทีม รุ่น 32 (ไม่มีเซิร์ฟเวอร์ — ทุกอย่างอยู่ใน OneDrive ของแอดมิน) ----------
// แอดมิน (โต้): ตั้งรหัสเชิญ + รายชื่อ → ส่งข้อมูลกล้องทีม (เข้ารหัสด้วย "กุญแจทีม" สุ่ม) → อนุมัติคำขอ = แชร์โฟลเดอร์ให้อีเมลนั้น + สร้างโฟลเดอร์ของน้อง + ห่อกุญแจทีมให้คนนั้น
// น้อง: ใส่รหัสเชิญ + ชื่อ → ส่งคำขอทางไลน์ → รออนุมัติ (เช็กเอง) → ได้ข้อมูลกล้อง + โฟลเดอร์ของตัวเอง
const TEAM_FILE = 'ข้อมูลกล้องทีม.enc', TEAM_DEF = 'TRACE ทีม กก.สส.3', KEY_DIR = 'สมาชิก';
const RANKS = ['พ.ต.อ.', 'พ.ต.ท.', 'พ.ต.ต.', 'ร.ต.อ.', 'ร.ต.ท.', 'ร.ต.ต.', 'ด.ต.', 'จ.ส.ต.', 'ส.ต.อ.', 'ส.ต.ท.', 'ส.ต.ต.'];
const TV = () => window.TRACE_VAULT;
const tset = () => (V.data && V.data.settings) || {};
const role = () => tset().teamRole || '';
const isAdmin = () => role() === 'admin';
const isMember = () => role() === 'member' && !!tset().teamDrive;
const isPending = () => role() === 'pending';
const safeName = s => String(s || '').replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const myFolder = () => safeName(tset().teamFolder || userName());
const teamDir = () => safeName(tset().teamName || TEAM_DEF);
const jget = (k, d) => { try { return JSON.parse(tset()[k] || '') || d; } catch { return d; } };
const members = () => jget('teamMembers', {});
const setMembers = m => V.setSetting('teamMembers', JSON.stringify(m));
const b64u = s => btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
const profLabel = p => `${p.rank ? p.rank + ' ' : ''}${p.name || ''}${p.nick ? ` (${p.nick})` : ''}`.trim();
function teamStart() { // ทุกครั้งที่เปิดโปรแกรม
  ST.setBase(isMember() ? tset().teamDrive : null);
  if (S.readOnly) return;
  if (isMember()) teamPull().catch(e => { if (e.message === 'revoked') { toast('แอดมินระงับการใช้ข้อมูลทีมของคุณแล้ว'); } });
  if (isPending()) memberCheck(true).catch(() => {});
  if (role() === 'off') { let n = 0; for (const col of ['creds', 'maps', 'stations']) for (const x of Object.values(V.data[col])) if (x.team && !x.deleted) { V.remove(col, x.id); n++; } if (n) changed(); } // ถูกระงับ: ข้อมูลทีมต้องไม่กลับมา
}
// ---------- แอดมิน ----------
function parseRoster(t) {
  return String(t || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => { const [a, nick = ''] = l.split('|').map(s => s.trim()); const m = a.match(/^((?:[ก-ฮ]{1,3}\.){1,5})\s*(.+)$/); return { rank: m ? m[1] : '', name: (m ? m[2] : a).trim(), nick: nick.split('/')[0].trim() }; }).filter(x => x.name).slice(0, 80);
}
async function teamPayload() {
  const st = tset(), P = window.TRACE_POINTS; if (P) await P.ensure(V);
  const pick = col => Object.values(V.data[col] || {}).filter(x => !x.deleted && (col !== 'creds' || x.kind === 'camera'));
  return { v: 2, savedAt: new Date().toISOString(), by: userName() || 'แอดมิน', creds: pick('creds'), maps: pick('maps'), stations: pick('stations'), layers: P && P.S.state === 'ready' ? P.S.layers : [] };
}
async function teamPush() { // ส่งข้อมูลกล้องทีม (รหัสกล้อง ตร. + พื้นที่ + จุดกล้อง/LPR) เข้ารหัสด้วยกุญแจทีม
  if (!tset().teamKey) { V.setSetting('teamKey', TV().newTeamKey()); V.setSetting('teamKv', '1'); }
  V.setSetting('teamRole', 'admin');
  const payload = await teamPayload(), text = await TV().sealTeamKey(payload, tset().teamKey, +tset().teamKv || 1);
  ST.setBase(null); await ST.drive.mkdirs(`${teamDir()}/${KEY_DIR}`); await ST.drive.putFile(`${teamDir()}/${TEAM_FILE}`, new Blob([text], { type: 'application/octet-stream' }));
  V.setSetting('teamSent', payload.savedAt); changed();
  return { n: payload.creds.length, pts: payload.layers.reduce((n, l) => n + (l.points || []).length, 0), kb: Math.round(text.length / 1024) };
}
function inviteText() { // ข้อความประชาสัมพันธ์ส่งน้องในไลน์ (ปุ่ม 💬 ข้อความเชิญ) — ไม่ใส่รหัสเชิญในข้อความ แอดมินบอกปากเปล่า
  return `👮 ขอแนะนำแอป TRACE
(อ่านว่า "เทรซ" · แปลว่า ติดตามร่องรอย)
เครื่องมือสืบสวนของ กก.สส.3 บก.สส.ภ.1 — ใช้ได้ทั้งมือถือและคอม

━━━━━━━━━━━━━━
✅ ใช้ทำอะไรได้
📷 กล้อง ตร. — หากล้องใกล้จุดเกิดเหตุ ดูรหัสเข้าระบบกล้องของแต่ละ สภ. พร้อมแผนที่
🚘 กล้อง LPR — จุดอ่านป้ายทะเบียนทั่วประเทศ กด "ใกล้ฉัน" หรือเลือกจังหวัด
⏱️ เทียบเวลากล้อง — ถ่ายหน้าจอ DVR เทียบกับเวลามาตรฐาน ได้ข้อความรายงานไลน์ + ภาพกำกับเวลา เก็บเข้าโฟลเดอร์คดี
🏎️ ระยะทาง-ความเร็ว — คำนวณความเร็วเฉลี่ยจากกล้อง 2 จุด
🔒 ข้อมูลเข้ารหัส ล็อกเองเมื่อไม่ได้ใช้
━━━━━━━━━━━━━━
📲 ติดตั้ง + สมัคร (ครั้งเดียว ~3 นาที)
1️⃣ กดลิงก์ด้านล่าง
2️⃣ กด "ติดตั้งลงเครื่อง" แล้วทำตามภาพในแอป
   • iPhone: เปิดใน Safari → ปุ่มแชร์ ⬆︎ → "เพิ่มไปยังหน้าจอโฮม"
   • Android: เปิดใน Chrome → "ติดตั้งแอป"
3️⃣ เปิด TRACE จากไอคอนบนหน้าจอ → กด "👥 สมาชิกทีม (มีรหัสเชิญ)" → เข้าสู่ระบบ Microsoft ของตัวเอง
4️⃣ ใส่รหัสเชิญ + ยศ ชื่อ ชื่อเล่น → กดส่งคำขอทางไลน์ถึงผู้ดูแลระบบ
5️⃣ ผู้ดูแลระบบอนุมัติแล้วจะส่งข้อความกลับ → คัดลอกทั้งข้อความ → เปิด TRACE กด "📋 วางข้อความอนุมัติ" → ข้อมูลกล้องเข้ามาเอง ใช้งานได้เลย

🔗 ${appUrl()}?join=1&openExternalBrowser=1

ℹ️ ใช้บัญชี Microsoft (hotmail / outlook) — ยังไม่มี สมัครฟรีที่ signup.live.com
🔑 รหัสเชิญ ขอจากผู้ดูแลระบบโดยตรง (ไม่ส่งในกลุ่ม)
มีปัญหาการใช้งาน สอบถามผู้ดูแลระบบได้เลย`;
}async function shareOut(text, label) { // มือถือ = เปิดหน้าส่ง (เลือกไลน์) · คอม = คัดลอก
  if (navigator.share && isMobile()) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  await copyText(text, label); toast(`คัดลอก${label}แล้ว — วางในไลน์ได้เลย`);
}
// ข้อความอนุมัติ: น้องคัดลอกไปวางใน TRACE → เปิดโฟลเดอร์ทีมตรงด้วยรหัสโฟลเดอร์ (ไม่ต้องค้น "แชร์กับฉัน" ที่ Microsoft เลิกแล้ว)
async function teamOk(link) {
  let ids = null; try { ids = await ST.selfItem(teamDir()); } catch {}
  const old = jget('teamIds', {});
  if (ids && ids.driveId && (ids.driveId !== old.d || ids.itemId !== old.i)) { V.setSetting('teamIds', JSON.stringify({ d: ids.driveId, i: ids.itemId })); changed(); }
  const c = ids && ids.driveId ? { d: ids.driveId, i: ids.itemId } : old;
  return { n: teamDir(), d: c.d || '', i: c.i || '', u: link || '' };
}
function okText(who, ok) { return `✅ อนุมัติแล้ว${who ? ' — ' + who : ''}\nคัดลอกข้อความนี้ทั้งหมด → เปิด TRACE → กด "📋 วางข้อความอนุมัติ"\nTRACE-OK:${b64u(ok)}`; }
function findOk(text) {
  const s = String(text || ''), m = s.match(/TRACE-OK:([A-Za-z0-9_-]{8,})/);
  if (m) { try { const o = unb64u(m[1]); if (o && typeof o === 'object') return { n: str(o.n, 120), d: str(o.d, 300), i: str(o.i, 300), u: str(o.u, 800) }; } catch {} }
  const l = s.match(/https:\/\/(?:1drv\.ms|onedrive\.live\.com|[\w-]+\.sharepoint\.com)\/[^\s"'<>]+/i); // แอดมินแชร์เองแล้วส่งลิงก์โฟลเดอร์มา
  return l ? { n: '', d: '', i: '', u: l[0] } : null;
}
async function okPaste() {
  let t = ''; try { t = await navigator.clipboard.readText(); } catch {}
  const h = findOk(t); if (h) return applyOk(h);
  dlg(`<h3>📋 วางข้อความอนุมัติ</h3><p class="muted">ในไลน์ กดค้างที่ข้อความอนุมัติ → คัดลอก → วางที่นี่</p><textarea name="t" rows="5" required></textarea>
    <div class="dlg-acts"><button class="gold" value="ok">เข้าใช้งาน</button><button value="cancel" formnovalidate>ยกเลิก</button></div>`, async f => {
    const h2 = findOk(f.get('t')); if (!h2) { toast('ไม่พบข้อความอนุมัติ TRACE ในข้อความนี้'); return false; } setTimeout(() => applyOk(h2), 60); });
}
async function applyOk(h) {
  if (!tset().tmId) return toast('ยังไม่ได้สมัคร — กด 👥 สมัครเข้าทีม ก่อน');
  V.setSetting('tmHint', JSON.stringify(h)); changed(); toast('กำลังเปิดโฟลเดอร์ทีม…');
  if (!await memberCheck(true, h)) dlg(`<h3>ยังเปิดโฟลเดอร์ทีมไม่ได้</h3><p>ให้แอดมินตรวจ 2 อย่าง</p><ol><li>กดอนุมัติคำขอของคุณแล้ว</li><li>แชร์โฟลเดอร์ทีมให้ <b>${esc(tset().tmEmail || '')}</b> แบบแก้ไขได้แล้ว</li></ol><p class="muted">แอดมินแก้แล้ว กด 📋 วางข้อความอนุมัติ อีกครั้ง</p><p><b>รายละเอียด (แคปหน้านี้ส่งแอดมิน)</b><br><small>บัญชี: ${esc(tset().tmEmail || '-')} · ${esc(S.teamWhy || '-')}</small></p><div class="dlg-acts"><button value="cancel" formnovalidate>ปิด</button></div>`, async () => {});
}
function findReq(text) { const m = String(text || '').match(/TRACE-REQ:([A-Za-z0-9_-]{40,})/); if (!m) return null; try { return unb64u(m[1]); } catch { return null; } }
async function approveDlg(req) { // แอดมิน: ตรวจคำขอ → อนุมัติ
  if (!req || !req.p || !req.e) return toast('ข้อความนี้ไม่ใช่คำขอ TRACE');
  const st = tset(); if (!st.teamKey) return toast('ส่งข้อมูลกล้องให้ทีมก่อน (ปุ่ม 📤) แล้วค่อยอนุมัติ');
  const okCode = st.teamInvite && req.h === await TV().inviteProof(st.teamInvite, req.p, req.e);
  const id = await TV().memberId(req.p), roster = parseRoster(st.teamRoster), prev = members()[id];
  const nk = String(req.k || '').replace(/^พี่/, ''), guess = roster.findIndex(r => (nk && r.nick.replace(/^พี่/, '') === nk) || (req.n && r.name.replace(/\s+/g, '') === String(req.n).replace(/\s+/g, '')));
  dlg(`<h3>📥 คำขอเข้าทีม</h3>
    <div class="card" style="padding:10px"><b>${esc(profLabel({ rank: req.r, name: req.n, nick: req.k }))}</b><br><small class="muted">บัญชี Microsoft: ${esc(req.e)} · ขอเมื่อ ${esc(fmtDate(req.t))}</small><br>
    ${okCode ? '<span style="color:var(--ok,#4ade80)">✓ รหัสเชิญถูกต้อง</span>' : '<span style="color:#f87171">✗ รหัสเชิญไม่ถูก — ไม่ควรอนุมัติ</span>'}${prev ? `<br><small>เคยมีในรายชื่อ: ${esc(prev.status === 'off' ? 'ถูกระงับ' : 'อนุมัติแล้ว')}</small>` : ''}</div>
    <label>ตรงกับคนในรายชื่อ (ใช้เป็นชื่อโฟลเดอร์)<select name="who">${roster.map((r, i) => `<option value="${i}"${i === guess ? ' selected' : ''}>${esc(profLabel(r))}</option>`).join('')}<option value="req"${guess < 0 ? ' selected' : ''}>ใช้ชื่อตามที่น้องกรอก</option></select></label>
    <div class="msg" id="apMsg"></div><div class="dlg-acts"><button class="gold" value="ok">✅ อนุมัติ</button><button value="cancel" formnovalidate>ยังไม่อนุมัติ</button></div>`, async f => {
    const w = f.get('who'), p = w === 'req' ? { rank: str(req.r, 20), name: str(req.n, 80), nick: str(req.k, 30) } : roster[+w];
    const m = $('#apMsg'); m.textContent = 'กำลังอนุมัติ…';
    try { await approve(req, id, p); }
    catch (e) { m.textContent = 'อนุมัติไม่สำเร็จ: ' + (e.message || ''); return false; }
  });
}
async function approve(req, id, p) {
  const team = teamDir(), folder = safeName(profLabel(p)); ST.setBase(null);
  await ST.drive.mkdirs(`${team}/${folder}`); await ST.drive.mkdirs(`${team}/${KEY_DIR}`);
  const kv = +tset().teamKv || 1, wrapped = JSON.parse(await TV().wrapForMember(tset().teamKey, req.p, kv));
  await ST.drive.putFile(`${team}/${KEY_DIR}/${id}.key`, new Blob([JSON.stringify({ ...wrapped, folder, rank: p.rank, name: p.name, nick: p.nick })], { type: 'application/json' }));
  let shared = true, link = '', shareErr = ''; try { const sr = await ST.shareTo(team, req.e); link = (sr && sr.link) || ''; } catch (e) { shared = false; shareErr = e.message || ''; }
  const ok = await teamOk(link);
  const all = members(); all[id] = { ...p, email: req.e, pub: req.p, folder, status: 'on', at: new Date().toISOString(), shared, link }; setMembers(all); changed();
  const reply = okText(profLabel(p), ok);
  setTimeout(() => dlg(`<h3>✅ อนุมัติ ${esc(profLabel(p))} แล้ว</h3>
    ${shared ? '' : `<div class="warn">แชร์โฟลเดอร์อัตโนมัติไม่สำเร็จ — เปิด OneDrive → โฟลเดอร์ "${esc(team)}" → แชร์ → ใส่ <b>${esc(req.e)}</b> (แก้ไขได้) แล้วค่อยกดส่งข้อความด้านล่าง</div><button type="button" class="linkbtn" id="cpMail">📋 คัดลอกอีเมล</button>`}
    ${!ok.d && !ok.u ? '<div class="warn">อ่านรหัสโฟลเดอร์ทีมไม่ได้ (เน็ตหลุด?) — ปิดหน้านี้ แล้วกด 💬 ข้อความอนุมัติ ท้ายชื่อน้องในรายชื่อสมาชิก</div>' : ''}
    <p><b>ขั้นต่อไป:</b> ส่งข้อความอนุมัติให้น้องทางไลน์ → น้องคัดลอก แล้วกด <b>📋 วางข้อความอนุมัติ</b> ใน TRACE</p>
    <small class="muted">ตรวจ: แชร์ให้ ${esc(req.e || '-')} ${shared ? '✓' : '✗ ' + esc(shareErr)} · ลิงก์แชร์ ${link ? '✓' : '✗'} · รหัสโฟลเดอร์ ${ok.d ? '✓' : '✗'}</small>
    <div class="dlg-acts"><button type="button" class="gold" id="apReply">💬 ส่งข้อความอนุมัติ</button><button value="cancel" formnovalidate>ปิด</button></div>`, async () => {}), 60);
  setTimeout(() => { const r = $('#apReply'); if (r) r.onclick = () => shareOut(reply, 'ข้อความแจ้งน้อง'); const c = $('#cpMail'); if (c) c.onclick = () => copyText(req.e, 'อีเมล'); }, 200);
  render();
}
async function revoke(id) { // ระงับ: ถอนแชร์ + ลบกุญแจของคนนั้น + เปลี่ยนกุญแจทีม แล้วห่อใหม่ให้ทุกคนที่เหลือ
  const all = members(), x = all[id]; if (!x) return;
  if (!confirm(`ระงับ ${profLabel(x)}? \n- ถอนสิทธิ์โฟลเดอร์ทีม\n- เปลี่ยนกุญแจทีม (คนนี้เปิดข้อมูลกล้องชุดใหม่ไม่ได้)\nงานที่เขาทำไว้ยังอยู่ในโฟลเดอร์ทีม`)) return;
  toast('กำลังระงับและเปลี่ยนกุญแจทีม…'); const team = teamDir(); ST.setBase(null);
  try { await ST.unshare(team, x.email); } catch {}
  await ST.drive.delFile(`${team}/${KEY_DIR}/${id}.key`).catch(() => {});
  x.status = 'off'; x.offAt = new Date().toISOString(); setMembers(all);
  const kv = (+tset().teamKv || 1) + 1; V.setSetting('teamKey', TV().newTeamKey()); V.setSetting('teamKv', String(kv));
  for (const [mid, m] of Object.entries(all)) if (m.status === 'on') {
    const w = JSON.parse(await TV().wrapForMember(tset().teamKey, m.pub, kv));
    await ST.drive.putFile(`${team}/${KEY_DIR}/${mid}.key`, new Blob([JSON.stringify({ ...w, folder: m.folder, rank: m.rank, name: m.name, nick: m.nick })], { type: 'application/json' }));
  }
  await teamPush(); toast(`ระงับ ${profLabel(x)} แล้ว`); render();
}
// ---------- น้อง ----------
function joinDlg() { // ขั้นสมัคร: รหัสเชิญ + ชื่อ → สร้างคำขอ
  if (!ST.TEST && !ST.teamMode()) { // ล็อกอินไว้แบบใช้คนเดียว → ต้องขอสิทธิ์ "ไฟล์ที่แชร์กับฉัน" เพิ่ม 1 ครั้ง
    return dlg(`<h3>สมัครเข้าทีม</h3><p>ต้องเข้าสู่ระบบ Microsoft อีกครั้ง 1 ครั้ง เพื่อให้ TRACE เปิด<b>โฟลเดอร์ทีมที่แชร์กับคุณ</b>ได้ (กดยอมรับสิทธิ์)</p><div class="dlg-acts"><button class="gold" value="ok">ไปเข้าสู่ระบบ</button><button value="cancel" formnovalidate>ยกเลิก</button></div>`, async () => {
      ST.setTeamMode(true); localStorage.setItem('tr-join', '1'); await flush().catch(() => {}); ST.signOut(); ST.login(); });
  }
  const st = tset();
  dlg(`<h3>👥 สมัครเข้าทีม</h3><p class="muted">กรอกครั้งเดียว แล้วส่งคำขอให้แอดมินทางไลน์</p>
    <label>รหัสเชิญ (ขอจากแอดมินปากเปล่า)<input name="code" autocomplete="off" autocapitalize="off" required></label>
    <div class="row" style="flex-wrap:wrap"><label style="flex:0 0 110px">ยศ<select name="r" required><option value="">— เลือกยศ —</option>${RANKS.map(r => `<option${r === st.uRank ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
    <label style="flex:1 1 180px">ชื่อ-สกุล (ไม่ต้องใส่ยศ)<input name="n" value="${esc(st.uName || '')}" required></label>
    <label style="flex:0 0 110px">ชื่อเล่น<input name="k" value="${esc(st.uNick || '')}"></label></div>
    <label>อีเมล hotmail / outlook ที่ใช้เข้าสู่ระบบ<input name="m" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="${esc(st.tmEmail || '')}" placeholder="เช่น somchai@hotmail.com"></label>
    <div class="msg" id="jMsg"></div><div class="dlg-acts"><button class="gold" value="ok">ถัดไป</button><button value="cancel" formnovalidate>ยกเลิก</button></div>`, async f => {
    const code = String(f.get('code') || '').trim(), p = { rank: str(f.get('r'), 20), name: str(f.get('n'), 80), nick: str(f.get('k'), 30).replace(/^พี่/, '') };
    if (code.length < 4) { $('#jMsg').textContent = 'ใส่รหัสเชิญ'; return false; }
    $('#jMsg').textContent = 'กำลังเตรียมคำขอ…';
    // อีเมลบัญชี: ลองอ่านจาก Microsoft ก่อน (บัญชีส่วนตัวมักไม่ให้อ่าน เพราะแอปไม่ได้ขอสิทธิ์ข้อมูลโปรไฟล์) → ไม่ได้ใช้ที่น้องพิมพ์
    let who = null; try { who = await ST.me(); } catch {}
    const typed = String(f.get('m') || '').trim().toLowerCase();
    if (!who || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who.email || '')) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) { $('#jMsg').textContent = 'พิมพ์อีเมล hotmail / outlook ที่ใช้เข้าสู่ระบบ ให้ถูกต้อง'; const el = document.querySelector('#dlg [name=m]'); if (el) el.focus(); return false; }
      who = { email: typed };
    }
    const keys = st.tmPub && st.tmPriv ? { pub: st.tmPub, priv: JSON.parse(st.tmPriv) } : await TV().newMemberKeys();
    const req = { r: p.rank, n: p.name, k: p.nick, e: who.email, p: keys.pub, h: await TV().inviteProof(code, keys.pub, who.email), t: new Date().toISOString() };
    V.setSetting('tmPub', keys.pub); V.setSetting('tmPriv', JSON.stringify(keys.priv)); V.setSetting('tmId', await TV().memberId(keys.pub)); V.setSetting('tmEmail', who.email);
    V.setSetting('uRank', p.rank); V.setSetting('uName', p.name); V.setSetting('uNick', p.nick);
    V.setSetting('teamRole', 'pending'); V.setSetting('tmReq', `TRACE-REQ:${b64u(req)}`); changed(); setWho();
    localStorage.removeItem('tr-join'); setTimeout(() => { render(); sendReq(); }, 60);
  });
}
function reqText() { return `🙋 ขอเข้าใช้ TRACE\n${profLabel({ rank: tset().uRank, name: tset().uName, nick: tset().uNick })}\nบัญชี: ${tset().tmEmail || ''}\n(แอดมิน: คัดลอกข้อความนี้ทั้งหมด → TRACE → ตั้งค่า → 👥 ทีม → 📥 วางคำขอ)\n${tset().tmReq || ''}`; }
const sendReq = () => shareOut(reqText(), 'คำขอ');
async function memberCheck(quiet, hint) { // หาโฟลเดอร์ทีมที่แชร์ให้ + กุญแจของตัวเอง → ได้ = อนุมัติแล้ว
  const st = tset(); if (!st.tmId || !st.tmPriv) return false;
  hint = hint || jget('tmHint', null); const list = [], seen = new Set(), why = [`สิทธิ์ทีม ${ST.teamMode() ? '✓' : '✗ (ล็อกอินแบบใช้คนเดียว)'}`];
  if (hint && hint.u && !ST.TEST) { try { list.push({ ...(await ST.resolveLink(hint.u)), how: 'ลิงก์' }); } catch (e) { why.push('ลิงก์แชร์: ' + e.message); } } // ลิงก์แชร์ (รับสิทธิ์ถาวร)
  else if (hint) why.push('ข้อความไม่มีลิงก์แชร์');
  if (hint && hint.d && hint.i) list.push({ name: hint.n || TEAM_DEF, driveId: hint.d, itemId: hint.i, how: 'รหัสโฟลเดอร์' }); // รหัสโฟลเดอร์จากข้อความอนุมัติ
  else if (hint) why.push('ข้อความไม่มีรหัสโฟลเดอร์');
  try { const ft = await ST.findTeam(); list.push(...ft.map(x => ({ ...x, how: 'แชร์กับฉัน' }))); if (!ft.length) why.push('แชร์กับฉัน: ว่าง'); } catch (e) { why.push('แชร์กับฉัน: ' + e.message); } // แบบเก่า (Microsoft เลิกแล้ว)
  for (const base of list) {
    if (!base || !base.driveId || !base.itemId || seen.has(base.driveId + '|' + base.itemId)) continue; seen.add(base.driveId + '|' + base.itemId);
    ST.setBase(base);
    try {
      const kb = await ST.drive.getFile(`${KEY_DIR}/${st.tmId}.key`); if (!kb) { why.push(`${base.how}: เปิดโฟลเดอร์ได้ แต่ไม่พบกุญแจของเครื่องนี้ (แอดมินยังไม่อนุมัติคำขอนี้?)`); continue; }
      const kt = await kb.text(), meta = JSON.parse(kt), { tk } = await TV().unwrapMember(kt, JSON.parse(st.tmPriv));
      const tb = await ST.drive.getFile(TEAM_FILE); if (!tb) { why.push(`${base.how}: ไม่พบไฟล์ข้อมูลกล้องทีม`); continue; } const p = await TV().openTeamKey(await tb.text(), tk);
      V.setSetting('teamRole', 'member'); V.setSetting('teamDrive', base); V.setSetting('teamName', base.name); V.setSetting('teamFolder', meta.folder || '');
      if (meta.name) { V.setSetting('uRank', meta.rank || ''); V.setSetting('uName', meta.name); V.setSetting('uNick', meta.nick || ''); }
      V.setSetting('caseRoot', myFolder()); V.setSetting('tmReq', ''); V.setSetting('tmHint', '');
      await ST.drive.mkdirs(myFolder()).catch(() => {}); await teamApply(p); setWho();
      toast('✅ แอดมินอนุมัติแล้ว — ใช้งานได้เต็มที่'); render(); return true;
    } catch (e) { why.push(`${base.how}: ${e.message === 'wrong' ? 'กุญแจไม่ตรงกับเครื่องนี้' : e.message}`); }
  }
  S.teamWhy = why.join(' · ');
  ST.setBase(null); if (!quiet) toast('ยังไม่ได้รับอนุมัติ — ได้ข้อความอนุมัติแล้ว กด 📋 วางข้อความอนุมัติ'); return false;
}
async function teamPull(force) { // ทุกครั้งที่เปิด: แกะกุญแจทีม (อาจเปลี่ยนรุ่น) → ถ้าข้อมูลใหม่กว่า อัปเดตรหัสกล้อง/แผนที่/จุดกล้อง
  const st = tset(), kb = await ST.drive.getFile(`${KEY_DIR}/${st.tmId}.key`);
  if (!kb) { // ถูกระงับ → เอารหัสกล้องที่ได้จากทีมออกจากตู้ของคนนี้ด้วย
    for (const col of ['creds', 'maps', 'stations']) for (const x of Object.values(V.data[col])) if (x.team && !x.deleted) V.remove(col, x.id);
    V.setSetting('teamRole', 'off'); ST.setBase(null); changed(); setWho(); render(); throw Error('revoked'); }
  const { tk } = await TV().unwrapMember(await kb.text(), JSON.parse(st.tmPriv));
  const b = await ST.drive.getFile(TEAM_FILE); if (!b) throw Error('nofile');
  const text = await b.text(), at = TV().teamSavedAt(text);
  if (!force && at && at === st.teamAt) return { same: true, at };
  const p = await TV().openTeamKey(text, tk); await teamApply(p); return { at: p.savedAt };
}
async function teamApply(p) {
  for (const col of ['creds', 'maps', 'stations']) {
    const inc = Array.isArray(p[col]) ? p[col] : [], ids = new Set(inc.map(x => x.id));
    for (const x of inc) { const cur = V.data[col][x.id]; if (!cur || cur.updatedAt !== x.updatedAt || cur.deleted) V.data[col][x.id] = { ...x, team: 1 }; }
    for (const x of Object.values(V.data[col])) if (x.team && !x.deleted && !ids.has(x.id)) V.remove(col, x.id);
  }
  if (Array.isArray(p.layers) && p.layers.length && window.TRACE_POINTS) await window.TRACE_POINTS.importLayers(V, p.layers);
  V.setSetting('teamAt', p.savedAt || ''); changed(); if (window.TRACE_FIELD && window.TRACE_FIELD.rescan) window.TRACE_FIELD.rescan(); if (!$('#dlg').open) render();
}
function teamLeave() {
  if (!confirm('ออกจากทีม? ข้อมูลกล้องที่ได้จากทีมจะถูกเอาออกจากเครื่องนี้ (งานที่ทำไว้ยังอยู่ในโฟลเดอร์ทีม)')) return;
  for (const col of ['creds', 'maps', 'stations']) for (const x of Object.values(V.data[col])) if (x.team && !x.deleted) V.remove(col, x.id);
  for (const k of ['teamRole', 'teamDrive', 'teamAt', 'caseRoot', 'teamFolder', 'tmReq']) V.setSetting(k, ''); ST.setBase(null); if (window.TRACE_FIELD && window.TRACE_FIELD.rescan) window.TRACE_FIELD.rescan(); changed(); setWho(); toast('ออกจากทีมแล้ว'); render();
}
// หัวหน้าทีม: ดูงานของน้องแต่ละคน + เอาคดีของน้องเข้ารายการคดี
async function teamView() {
  const team = teamDir(); ST.setBase(null);
  dlg(`<h3>👀 งานของทีม</h3><div id="tvBody"><p class="muted">กำลังอ่านโฟลเดอร์ทีม…</p></div><div class="dlg-acts"><button value="cancel" formnovalidate>ปิด</button></div>`, async () => {});
  const L = (await ST.drive.listDir(team)) || [], ppl = L.filter(x => x.folder && x.name !== KEY_DIR);
  const rows = await Promise.all(ppl.map(async p => {
    const items = (await ST.drive.listDir(`${team}/${p.name}`).catch(() => null)) || [];
    const cases = items.filter(x => x.folder).map(x => x.name), log = items.find(x => /^บันทึกงาน.*\.csv$/.test(x.name));
    let last = ''; if (log) try { const t = (await (await ST.drive.getFile(`${team}/${p.name}/${log.name}`)).text()).trim().split(/\r?\n/); last = t.length > 1 ? t[t.length - 1].split('","')[0].replace(/^﻿?"/, '') : ''; } catch {}
    return { name: p.name, cases, last };
  }));
  const el = $('#tvBody'); if (!el) return;
  const list = rows.length ? `<small class="muted">แตะแฟ้มเพื่อดู (ดูอย่างเดียว ไม่แก้งานของน้อง) · ใช้ในคดีของตัวเอง กด 📥 ดึงเข้าแฟ้มคดีของผม</small>` + rows.map(r => `<div class="card" style="padding:10px;margin:6px 0"><b>👤 ${esc(r.name)}</b> <small class="muted">${r.cases.length} แฟ้ม${r.last ? ' · ทำงานล่าสุด ' + esc(r.last) : ''}</small>
     ${r.cases.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${r.cases.map(c => `<button type="button" data-tvc="${esc(`${team}/${r.name}`)}" data-tvn="${esc(c)}">📁 ${esc(c)}</button>`).join('')}</div>` : ''}</div>`).join('')
    : '<p class="muted">ยังไม่มีน้องในทีม</p>';
  el.innerHTML = list;
  const when = s => { try { return new Date(s).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return ''; } };
  const offT = o => (o = +o || 0) === 0 ? 'กล้องตรงเวลา' : `กล้อง${o < 0 ? 'ช้า' : 'เร็ว'} ${Math.abs(o)} วินาที`;
  el.onclick = async e => { const b = e.target.closest('[data-tvc],[data-tvi],[data-tvback]'); if (!b) return; const TF = window.TRACE_FIELD;
    if (b.hasAttribute('data-tvback')) { el.innerHTML = list; return; }
    if (b.dataset.tvc) { // ดูอย่างเดียว: อ่านไฟล์ข้อมูลจุดที่ TRACE ของน้องเขียนไว้
      const src = `${b.dataset.tvc}/${b.dataset.tvn}`, who = b.dataset.tvc.split('/').pop(); el.innerHTML = '<p class="muted">⏳ กำลังอ่านแฟ้มของน้อง …</p>';
      let j = null; try { j = await TF.teamPeek(src); } catch {} const its = (j && j.items) || [];
      el.innerHTML = `<p><b>📁 ${esc(b.dataset.tvn)}</b><br><small class="muted">ของ ${esc(who)} · ${its.length} จุด · ดูอย่างเดียว</small></p>
        ${its.length ? its.map(x => `<div class="hist-row"><b>📍 ${esc(x.site || 'ไม่ระบุจุด')}</b><small class="muted">${esc(when(x.real))} · ${esc(offT(x.offsetSec))}${(x.finds || []).length ? ` · 🎯 พบ ${x.finds.length} ภาพ` : ''}</small></div>`).join('') : '<p class="muted">ยังไม่มีข้อมูลจุดในแฟ้มนี้ (น้องต้องอัปเดต TRACE แล้วบันทึกจุดอย่างน้อย 1 ครั้ง)</p>'}
        <div class="row">${its.length ? `<button type="button" class="gold" data-tvi="${esc(src)}" data-who="${esc(who)}">📥 ดึงเข้าแฟ้มคดีของผม</button>` : ''}<button type="button" data-tvback>← กลับ</button></div>`; return; }
    if (b.dataset.tvi && !b.dataset.to) { const mine = TF.myCases();
      el.innerHTML = `<p><b>ดึงเข้าแฟ้มคดีไหน?</b><br><small class="muted">คัดลอกจุดและภาพมาไว้ในแฟ้มของตัวเอง — ของน้องยังอยู่ครบ · จุดที่ดึงแล้วไม่ซ้ำ</small></p>
        ${mine.length ? mine.map(n => `<div class="fw-case-row"><span>📁 ${esc(n)}</span><button type="button" class="gold" data-tvi="${esc(b.dataset.tvi)}" data-who="${esc(b.dataset.who)}" data-to="${esc(n)}">เลือก</button></div>`).join('') : '<p class="muted">ยังไม่มีแฟ้มคดีที่ผูกโฟลเดอร์ — เก็บจุดเข้าแฟ้มคดีจากหน้าเทียบเวลาก่อน</p>'}
        <div class="row"><button type="button" data-tvback>← กลับ</button></div>`; return; }
    if (b.dataset.to) { el.innerHTML = '<p class="muted">⏳ กำลังคัดลอกจุดและภาพ …</p>';
      try { const r = await TF.importTeam(b.dataset.tvi, b.dataset.who, b.dataset.to); toast(`ดึงแล้ว ${r.n} จุด${r.skip ? ` (เคยดึงแล้ว ${r.skip} จุด)` : ''} เข้าแฟ้ม "${b.dataset.to}"`); }
      catch (e2) { toast(e2.message === 'nodata' ? 'ไม่พบข้อมูลจุดของน้อง' : 'ดึงไม่สำเร็จ — ต้องต่ออินเทอร์เน็ต แล้วลองใหม่'); }
      el.innerHTML = list; } };
}
// บันทึกงานรายคน → <โฟลเดอร์ตัวเอง>/บันทึกงาน <ชื่อ>.csv
async function logWork(it) {
  if (!isMember()) return;
  const p = `${myFolder()}/บันทึกงาน ${myFolder()}.csv`, q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const row = [new Date().toLocaleString('th-TH'), it.caseName || '(ไม่ผูกคดี)', it.site || '', it.cam || '', (it.finds || []).length, it.realAt ? new Date(it.realAt).toLocaleString('th-TH') : ''].map(q).join(',');
  let old = ''; try { const b = await ST.drive.getFile(p); if (b) old = (await b.text()).replace(/^﻿/, ''); } catch {}
  if (!old) old = ['เวลาบันทึก', 'คดี', 'จุด', 'กล้อง', 'จำนวนภาพที่พบ', 'เวลาจริง'].map(q).join(',') + '\r\n';
  await ST.drive.putFile(p, new Blob(['﻿' + old + row + '\r\n'], { type: 'text/csv' }));
}
function teamCard() {
  const st = tset();
  if (isMember()) return `<div class="card"><h3>👥 ทีม</h3><p>👤 ผู้ใช้ในทีม <b>${esc(st.teamName || '')}</b><br><small class="muted">งานของคุณเก็บที่ ${esc(st.teamName || '')} → ${esc(myFolder())} · ข้อมูลกล้องทีมล่าสุด ${st.teamAt ? esc(fmtDate(st.teamAt)) : '-'}</small></p>
    <div class="row"><button type="button" data-tm="pull">🔄 ดึงข้อมูลกล้องทีมล่าสุด</button><button type="button" class="ghost" data-tm="leave">ออกจากทีม</button></div></div>`;
  if (isPending()) return `<div class="card"><h3>👥 ทีม</h3><p>⏳ <b>รอแอดมินอนุมัติ</b><br><small class="muted">แอดมินอนุมัติแล้วจะส่งข้อความกลับทางไลน์ → คัดลอกทั้งข้อความ → กด 📋 วางข้อความอนุมัติ</small></p>
    <div class="row"><button type="button" class="gold" data-tm="okpaste">📋 วางข้อความอนุมัติ</button><button type="button" data-tm="send">📨 ส่งคำขออีกครั้ง</button><button type="button" class="ghost" data-tm="redo">แก้ข้อมูลสมัคร</button></div></div>`;
  if (role() === 'off') return `<div class="card"><h3>👥 ทีม</h3><p>⛔ แอดมินระงับการใช้ข้อมูลทีมของคุณแล้ว</p><div class="row"><button type="button" data-tm="redo">สมัครใหม่</button></div></div>`;
  const ms = Object.entries(members()), on = ms.filter(([, m]) => m.status === 'on');
  return `<div class="card"><h3>👥 ทีม ${isAdmin() ? '<small class="role-chip admin">👑 แอดมิน</small>' : ''}</h3>
    ${isAdmin() ? `<div class="row" style="flex-wrap:wrap"><button type="button" class="gold" data-tm="paste">📥 วางคำขอจากน้อง</button><button type="button" data-tm="invite">💬 ข้อความเชิญ (ไลน์)</button><button type="button" data-tm="view">👀 ดูงานของทีม</button></div>
    <p style="margin:10px 0 4px"><b>สมาชิก ${on.length} คน</b></p>${ms.length ? `<table class="pt-tbl"><tbody>${ms.map(([id, m]) => `<tr><td>${m.status === 'on' ? '✅' : '⛔'}</td><td>${esc(profLabel(m))}<br><small class="muted">${esc(m.email)}${m.shared === false ? ' · ⚠ ยังไม่ได้แชร์โฟลเดอร์' : ''}</small></td><td>${m.status === 'on' ? `<button type="button" class="ghost" data-tm="okagain" data-id="${esc(id)}">💬 ข้อความอนุมัติ</button> <button type="button" class="ghost" data-tm="off" data-id="${esc(id)}">ระงับ</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">ยังไม่มีสมาชิก — ส่งข้อความเชิญทางไลน์ แล้วรอคำขอ</p>'}` : ''}
    <details${isAdmin() ? '' : ' open'} style="margin-top:8px"><summary><b>${isAdmin() ? 'ตั้งค่าแอดมิน' : 'ฉันเป็นแอดมิน (หัวหน้าทีม)'}</b></summary>
     <label>ชื่อโฟลเดอร์ทีม (ใน OneDrive ของคุณ)<input id="tmName" value="${esc(st.teamName || TEAM_DEF)}"></label>
     <label>รหัสเชิญ (บอกน้องปากเปล่า · อย่างน้อย 6 ตัว)<input id="tmInv" autocomplete="off" value="${esc(st.teamInvite || '')}"></label>
     <label>รายชื่อทีม (บรรทัดละคน: ยศชื่อ สกุล | ชื่อเล่น)<textarea id="tmRoster" rows="6" placeholder="จ.ส.ต.สมชาย ใจดี | ชาย">${esc(st.teamRoster || '')}</textarea></label>
     <div class="row"><button type="button" class="gold" data-tm="push">📤 ${isAdmin() ? 'บันทึก + ส่งข้อมูลกล้องล่าสุดให้ทีม' : 'เริ่มเป็นแอดมิน + ส่งข้อมูลกล้องให้ทีม'}</button></div>
     <small class="muted">${st.teamSent ? `ส่งล่าสุด ${esc(fmtDate(st.teamSent))} · ` : ''}แก้/นำเข้ารหัสกล้องใหม่ → กดส่งอีกครั้ง น้องได้ของใหม่เองตอนเปิดโปรแกรม</small></details>
    ${isAdmin() ? '' : '<div style="margin-top:10px"><button type="button" class="gold" data-tm="join">👥 สมัครเข้าทีม (มีรหัสเชิญ)</button></div>'}</div>`;
}
async function teamClick(b) {
  const a = b.dataset.tm;
  if (a === 'join' || a === 'redo') return joinDlg();
  if (a === 'leave') return teamLeave();
  if (a === 'send') return sendReq();
  if (a === 'okpaste') return okPaste();
  if (a === 'okagain') { const m = members()[b.dataset.id]; if (!m) return; const ok = await teamOk(m.link); return shareOut(okText(profLabel(m), ok), 'ข้อความอนุมัติ'); }
  if (a === 'check') { b.disabled = true; b.textContent = '⏳ กำลังตรวจ…'; await memberCheck(false); b.disabled = false; b.textContent = '🔄 ตรวจสถานะ'; return; }
  if (a === 'invite') return shareOut(inviteText(), 'ข้อความเชิญ');
  if (a === 'view') return teamView();
  if (a === 'off') return revoke(b.dataset.id).catch(e => toast('ระงับไม่สำเร็จ: ' + (e.message || '')));
  if (a === 'paste') {
    let t = ''; try { t = await navigator.clipboard.readText(); } catch {}
    const r = findReq(t); if (r) return approveDlg(r);
    return dlg(`<h3>📥 วางคำขอจากน้อง</h3><p class="muted">คัดลอกข้อความคำขอทั้งหมดจากไลน์ แล้ววางที่นี่</p><textarea name="t" rows="6" required></textarea><div class="dlg-acts"><button class="gold" value="ok">ตรวจคำขอ</button><button value="cancel" formnovalidate>ยกเลิก</button></div>`, async f => {
      const r2 = findReq(f.get('t')); if (!r2) { toast('ไม่พบคำขอ TRACE ในข้อความนี้'); return false; } setTimeout(() => approveDlg(r2), 60); });
  }
  if (a === 'pull') { toast('กำลังดึงข้อมูลกล้องทีม…'); try { await teamPull(true); toast('อัปเดตข้อมูลกล้องทีมแล้ว'); } catch (e) { toast(e.message === 'revoked' ? 'แอดมินระงับการใช้ข้อมูลทีมของคุณแล้ว' : 'ดึงข้อมูลทีมไม่สำเร็จ'); } return; }
  if (a === 'push') {
    const name = safeName($('#tmName').value) || TEAM_DEF, inv = $('#tmInv').value.trim();
    if (inv.length < 6) return toast('รหัสเชิญอย่างน้อย 6 ตัว');
    V.setSetting('teamName', name); V.setSetting('teamInvite', inv); V.setSetting('teamRoster', str($('#tmRoster').value, 6000));
    b.disabled = true; b.textContent = '⏳ กำลังเข้ารหัสและส่ง…';
    try { const r = await teamPush(); setWho(); toast(`ส่งให้ทีมแล้ว: รหัสกล้อง ${r.n} สถานี · จุดกล้อง ${r.pts.toLocaleString('th-TH')} จุด (${r.kb} KB)`); render(); }
    catch (e) { toast('ส่งไม่สำเร็จ: ' + (e.message || '')); b.disabled = false; b.textContent = '📤 ส่งข้อมูลกล้องให้ทีม'; }
  }
}
function startApp() {
  $('#lock').hidden = true; S.lastAct = Date.now();
  try { teamStart(); } catch {}
  if (localStorage.getItem('tr-join') && !role()) { const go = () => $('#dlg').open ? setTimeout(go, 800) : joinDlg(); setTimeout(go, 600); }
  clearInterval(S.pendT); S.pendT = setInterval(() => { if (V.unlocked && isPending() && !document.hidden && !S.readOnly) memberCheck(true).catch(() => {}); }, 30000);
  setWho();
  $('#devBadge').textContent = isMobile() ? '📱 โทรศัพท์' : '💻 คอมพิวเตอร์';
  syncBadge(S.readOnly ? '⚠ ไม่มีอินเทอร์เน็ต (ดูได้อย่างเดียว)' : '✓ ข้อมูลล่าสุด', S.readOnly ? 'bad' : 'ok');
  render();
}

// ---------- ข้อมูลให้เครื่องมืออื่น (time.js) ----------
window.TRACE_APP = {
  esc, toast, copyText,
  timecmp: () => V.list('timecmp').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
  addTimecmp(it) { if (S.readOnly) throw Error('readonly'); V.put('timecmp', { id: newId('T'), label: str(it.label, 300), real: str(it.real, 40), cam: str(it.cam, 40), text: str(it.text, 3000), from: isMobile() ? 'mobile' : 'desktop' }); changed(); },
  delTimecmp(id) { if (S.readOnly) throw Error('readonly'); V.remove('timecmp', id); changed(); },
  putTimecmp(it) { // เทียบเวลาหน้างาน (field.js) — เก็บครบทุกช่อง รายการเดิมยังอ่านได้ (label/real/cam/text)
    if (S.readOnly) throw Error('readonly'); // เช็กก่อนใส่ ไม่งั้นรายการค้างในหน่วยความจำแล้วซ้ำตอนส่งใหม่
    const s = (k, n) => str(it[k], n), num = k => (Number.isFinite(+it[k]) ? +it[k] : 0);
    const prev = it.id && V.data.timecmp && V.data.timecmp[it.id]; const id = prev && !prev.deleted ? it.id : newId('T'); // แก้จุดเดิม = ทับรายการเดิม ไม่ซ้ำ
    const bx = b => b && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(+b[k]) && +b[k] >= 0 && +b[k] <= 1) ? { x: +b.x, y: +b.y, w: +b.w, h: +b.h } : null;
    const finds = (Array.isArray(it.finds) ? it.finds : []).slice(0, 50).map(f => ({ desc: str(f && f.desc, 1500), camAt: str(f && f.camAt, 40), realAt: str(f && f.realAt, 40), pid: str(f && f.pid, 24), tag: str(f && f.tag, 80), box: bx(f && f.box), raw: str(f && f.raw, 200), stamp: str(f && f.stamp, 200) }));
    V.put('timecmp', { id, createdAt: prev ? prev.createdAt : undefined, kind: 'field', caseName: s('caseName', 200), finds, photoPid: s('photoPid', 24), shape: s('shape', 10), camDir: s('camDir', 800), cmpRaw: s('cmpRaw', 200), cmpStamp: s('cmpStamp', 200), label: s('label', 300), real: s('realAt', 40), cam: s('camAt', 40), text: s('text', 3000), para: s('para', 3000),
      inc: s('inc', 300), site: s('site', 200), srv: s('srv', 120), camName: s('cam', 120), map: s('map', 600), lat: s('lat', 20), lng: s('lng', 20),
      offsetSec: num('offsetSec'), tolSec: num('tolSec'), addr: s('addr', 300), by: s('by', 120), srcId: s('srcId', 200), found: s('found', 1500), foundCamAt: s('foundCamAt', 40), from: isMobile() ? 'mobile' : 'desktop' });
    changed(); logWork(it).catch(() => {}); return id;
  },
  // แฟ้มคดี ↔ โฟลเดอร์คดีใน OneDrive (folder = เส้นทางโฟลเดอร์คดี, camDir = โฟลเดอร์เก็บภาพกล้องในคดีนั้น)
  cases: () => V.list('cases'),
  putCase(c) {
    if (S.readOnly) throw Error('readonly');
    const prev = c.id && V.data.cases[c.id]; const id = prev && !prev.deleted ? c.id : newId('K');
    V.put('cases', { id, createdAt: prev ? prev.createdAt : undefined, name: str(c.name, 200), folder: str(c.folder, 700), camDir: str(c.camDir, 800), done: c.done ? str(c.done, 40) : undefined }); changed(); return id;
  },
  delCase(id) { if (S.readOnly) throw Error('readonly'); if (V.data.cases[id]) { V.remove('cases', id); changed(); } },
  caseRoot: () => V.data.settings.caseRoot || 'เดสก์ท็อป/work by Toto/2.งานสืบภาค/10_คดีในความรับผิดชอบ',
  setCaseRoot(p) { if (S.readOnly) return; if (p && p !== V.data.settings.caseRoot) { V.setSetting('caseRoot', str(p, 600)); changed(); } },
  drive: () => ST.drive, readOnly: () => !!S.readOnly, isTeam: () => isMember(),
  // ภาพหน้างาน: 1 ภาพ = 1 ไฟล์เข้ารหัส OneDrive\NEXUS-TRACE\ภาพหน้างาน\<pid>.json (ตู้หลักไม่โตตาม) · ในตู้เก็บแค่ pid
  async putPhoto(blob) {
    if (S.readOnly) throw Error('readonly');
    const pid = newId('P'), b = new Uint8Array(await blob.arrayBuffer()); let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    await ST.saveExtra(PHOTO(pid), await V.sealExtra({ v: 1, type: blob.type || 'image/jpeg', b64: btoa(s) }, 'photo')); return pid;
  },
  async getPhoto(pid) {
    if (!/^P[A-Za-z0-9]{1,20}$/.test(pid || '')) return null;
    const r = await ST.loadExtra(PHOTO(pid)); if (!r) return null;
    const o = await V.openExtra(r.text, 'photo'), s = atob(o.data.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Blob([u], { type: o.data.type || 'image/jpeg' });
  }
};
const PHOTO = pid => `ภาพหน้างาน/${pid}.json`;

// ---------- แท็บ ----------
const TOOLS = [
  { tab: 'cams', ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3m0 1a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1z"/><path d="M12 14m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/><path d="M19 7v7a7 7 0 0 1 -14 0v-7"/><path d="M12 14l.01 0"/></svg>', name: 'กล้อง ตร.', desc: 'รหัสเข้าระบบกล้อง + แผนที่ ของแต่ละ สภ.' },
  { tab: 'lpr', ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M17 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5"/></svg>', name: 'กล้อง LPR', desc: 'จุดอ่านป้ายทะเบียน · ใกล้ฉัน / ค้นหา' },
  { tab: 'time', ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.993 11.646a9 9 0 1 0 -9.318 9.348"/><path d="M12 7v5l1 1"/><path d="M18 18m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M20.2 20.2l1.8 1.8"/></svg>', name: 'เทียบเวลากล้อง', desc: 'ถ่ายจอ DVR → เวลาคลาด · ภาพส่งไลน์ · แฟ้มคดี' },
  { tab: 'speed', ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M13.41 10.59l2.59 -2.59"/><path d="M7 12a5 5 0 0 1 5 -5"/></svg>', name: 'ระยะทาง-ความเร็ว', desc: 'กล้อง 2 จุด → ระยะทาง + ความเร็วเฉลี่ย' }
];
// ---- ย้ายหน้า + ปุ่ม "← กลับ" (ทุกเมนู) · จำหน้าที่ผ่านมา · ปุ่มย้อนกลับของมือถือ/เบราว์เซอร์ใช้ได้ ----
S.nav = [];
function setTab(tab, fromBack) {
  if (!fromBack && S.tab && S.tab !== tab) { S.nav.push(S.tab); if (S.nav.length > 20) S.nav.shift(); try { history.pushState({ tr: 1 }, ''); } catch {} }
  if (!fromBack && S.tab !== tab && (tab === 'cams' || tab === 'lpr')) { const k = tab === 'lpr' ? 'lpr' : 'police'; if (S.pt[k].keep) S.pt[k].keep = false; else S.pt[k].mode = ''; } // เข้าหน้ากล้องใหม่ = เริ่มที่เลือก ใกล้ฉัน / ค้นหาเอง
  S.tab = tab; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); render(); scrollTo(0, 0);
}
function goBack() { // 'step' = ถอยขั้นในหน้าเดิม (เทียบเวลา) · 'tab' = กลับหน้าก่อน · false = อยู่หน้าหลักแล้ว
  if (S.tab === 'time' && window.TRACE_FIELD && window.TRACE_FIELD.back && window.TRACE_FIELD.back()) return 'step';
  if ((S.tab === 'cams' || S.tab === 'lpr') && S.pt[S.tab === 'lpr' ? 'lpr' : 'police'].mode) { S.pt[S.tab === 'lpr' ? 'lpr' : 'police'].mode = ''; render(); scrollTo(0, 0); return 'step'; }
  if (S.tab === 'home') return false;
  let p = S.nav.pop(); while (p && p === S.tab) p = S.nav.pop(); setTab(p || 'home', true); return 'tab';
}
$('#pbBack').onclick = () => { if (!V.unlocked) return; const r = goBack(); if (r === 'tab') { S.skipPop = true; try { history.back(); } catch { S.skipPop = false; } } };
addEventListener('popstate', () => { if (S.skipPop) { S.skipPop = false; return; } if (!V.unlocked) return; const r = goBack(); if (r === 'step') try { history.pushState({ tr: 1 }, ''); } catch {} });
const PAGE = { cams: 'กล้อง ตร.', lpr: 'กล้อง LPR', time: 'เทียบเวลากล้อง', speed: 'ระยะทาง-ความเร็ว', settings: 'ตั้งค่า', logins: 'รหัสเข้าระบบอื่น', maps: 'แผนที่' };
function pageBar() { // หัวหน้า: ← กลับ + ชื่อหน้า (ย้ายหัวข้อใหญ่ของหน้ามาไว้ในแถบ ไม่ซ้ำ) — หน้าหลักไม่มี
  const bar = $('#pageBar'), v = $('#view'); if (!bar) return; const on = V.unlocked && S.tab !== 'home'; bar.hidden = !on; document.body.classList.toggle('pb-on', on); if (!on) { document.documentElement.style.setProperty('--pbh', '0px'); return; }
  const h = v.firstElementChild && v.firstElementChild.tagName === 'H2' ? v.firstElementChild : null;
  $('#pbTitle').innerHTML = h ? h.innerHTML : esc(PAGE[S.tab] || ''); setTimeout(() => document.documentElement.style.setProperty('--pbh', (bar.hidden ? 0 : bar.offsetHeight) + 'px'), 0); // หัวข้อเดิมของหน้าซ่อนด้วย CSS (body.pb-on)
}
$('#tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b && V.unlocked) setTab(b.dataset.tab); };
function render() {
  try { setWho(); } catch {}
  if (window.TRACE_MAP) window.TRACE_MAP.close(); // แผนที่เต็มจอค้างอยู่ → ปิดก่อนวาดหน้าใหม่ ไม่งั้นหน้าเลื่อนไม่ได้
  if (!V.unlocked) { pageBar(); return; } const v = $('#view');
  try { setTimeout(pageBar, 0);
    if (S.tab === 'home') return renderHome(v);
    if (S.tab === 'cams') return renderCreds(v, 'camera');
    if (S.tab === 'lpr') return renderLpr(v);
    if (S.tab === 'logins') return renderCreds(v, 'login');
    if (S.tab === 'maps') return renderMaps(v);
    if (S.tab === 'time') return window.TRACE_TIME ? window.TRACE_TIME.render(v) : (v.innerHTML = '');
    if (S.tab === 'speed') return window.TRACE_SPEED ? window.TRACE_SPEED.render(v) : (v.innerHTML = '');
    if (S.tab === 'settings') return renderSettings(v);
  } catch (e) { v.innerHTML = '<div class="warn">ไม่สามารถแสดงหน้านี้ได้</div>'; console.error(e); }
}
function renderHome(v) {
  const creds = V.list('creds'); const cams = creds.filter(x => x.kind === 'camera').length, logs = creds.length - cams;
  v.innerHTML = `<h2>เครื่องมือสืบสวน</h2>
   <div class="tools">${TOOLS.map(x => `<button type="button" class="tool${x.soon ? ' soon' : ''}" ${x.tab ? `data-go="${x.tab}"` : 'disabled'}><span class="ic">${x.ic}</span><b>${esc(x.name)}</b><small class="muted">${esc(x.desc)}</small>${x.soon ? '<span class="tag">เร็ว ๆ นี้</span>' : ''}${x.tab === 'cams' ? `<span class="tag">${cams} สถานี</span>` : ''}</button>`).join('')}</div>
   ${logs ? `<p class="muted" style="margin-top:10px">มีรหัสเข้าระบบอื่น (ชุดเดิม) ${logs} รายการ (ซ่อนเมนูแล้ว ข้อมูลยังอยู่ครบ) <button type="button" class="ghost" data-go="logins">เปิดดู</button></p>` : ''}
   ${isPending() ? `<div class="card pend-card" style="margin-top:14px"><b>⏳ รอแอดมินอนุมัติ</b><p class="muted">แอดมินอนุมัติแล้วจะส่งข้อความกลับทางไลน์ → คัดลอกทั้งข้อความ → กดปุ่มนี้</p><div class="row"><button class="gold" data-hm="okpaste">📋 วางข้อความอนุมัติ</button><button data-hm="send">📨 ส่งคำขออีกครั้ง</button></div></div>`
     : role() === 'off' ? '<div class="card" style="margin-top:14px"><b>⛔ แอดมินระงับการใช้ข้อมูลทีมของคุณแล้ว</b></div>'
     : !cams && !isAdmin() ? `<div class="card" style="margin-top:14px"><b>👥 เป็นสมาชิกทีม กก.สส.3?</b><p class="muted">สมัครด้วยรหัสเชิญจากแอดมิน แล้วได้ข้อมูลกล้องทั้งหมดทันทีที่อนุมัติ</p><button class="gold" data-hm="join">👥 สมัครเข้าทีม</button></div>` : ''}
   ${canInstall() ? `<div class="card" style="margin-top:14px"><b>📲 ติดตั้ง TRACE ลงเครื่อง</b><p class="muted">เปิดจากไอคอนบนหน้าจอเหมือนแอปทั่วไป เต็มจอ ไม่มีแถบเว็บ</p>${installBtn()}</div>` : ''}
   ${!cams && isAdmin() ? `<div class="card" style="margin-top:14px"><b>ยังไม่มีรหัสกล้อง</b><p class="muted">ไปที่ ⚙️ ตั้งค่า → นำเข้า แล้วเลือกไฟล์ Excel รหัสกล้อง ตร. (และไฟล์ข้อมูลพื้นที่กล้อง ถ้ามี)</p><button class="gold" data-go="settings">ไปหน้านำเข้า</button></div>` : ''}
   ${userName() ? '' : `<div class="card" style="margin-top:14px"><b>👤 ยังไม่ได้ตั้งชื่อผู้ใช้</b><p class="muted">ใส่ยศ ชื่อ และชื่อเล่น — ชื่อจะขึ้นบนหัวแอป และใช้เป็นชื่อในงานที่บันทึก</p><button class="gold" data-go="settings">ตั้งชื่อผู้ใช้</button></div>`}
   <p class="muted credit">TRACE (อ่านว่า เทรซ · แปลว่า ติดตามร่องรอย) รุ่น ${APP_VER} · พัฒนาโดย จ.ส.ต.ขจรพงศ์ อินทร์ฉ่ำ (TOTO) กก.สส.3 บก.สส.ภ.1</p>`;
  v.onclick = e => {
    const hm = e.target.closest('[data-hm]'); if (hm) { const a = hm.dataset.hm; if (a === 'join') joinDlg(); else if (a === 'send') sendReq(); else if (a === 'okpaste') okPaste(); else if (a === 'check') memberCheck(false); return; }
    const g = e.target.closest('[data-go]'); if (g) setTab(g.dataset.go);
  };
}

// ---------- รหัสกล้อง / รหัสอื่น ----------
function itemCard(x) {
  const camera = x.kind === 'camera'; const shown = S.shown.has(x.id);
  return `<article class="item" data-id="${esc(x.id)}">
   <div class="item-h"><div><b>${esc(x.name)}</b><br><small class="muted">${esc(x.group || '')}${x.source && /\.txt$/i.test(x.source) ? ' · ' + esc(x.source) : ''}</small></div>
    <div class="acts"><button type="button" data-a="edit" title="แก้ไข">✏️</button><button type="button" class="danger" data-a="del" title="ลบ">🗑</button></div></div>
   <div class="kv"><span class="k">${camera ? 'อีเมล' : 'ผู้ใช้'}</span><code>${x.user ? esc(x.user) : '—'}</code><span></span><button type="button" data-a="cuser" ${x.user ? '' : 'disabled'}>คัดลอก</button></div>
   <div class="kv"><span class="k">รหัสผ่าน</span><code data-pw>${x.password ? (shown ? esc(x.password) : '••••••••') : '—'}</code><button type="button" class="ghost" data-a="show" ${x.password ? '' : 'disabled'}>${shown ? '🙈' : '👁'}</button><button type="button" data-a="cpw" ${x.password ? '' : 'disabled'}>คัดลอก</button></div>
   ${x.note ? `<div class="kv"><span class="k">หมายเหตุ</span><code data-note>••••</code><button type="button" class="ghost" data-a="note">👁</button><span></span></div>` : ''}
   <div class="acts">${x.url ? `<button type="button" data-a="url">🌐 เปิดเว็บ</button>` : ''}${x.mapUrl ? `<button type="button" data-a="map">🌐 My Maps ${esc(x.mapLabel || '')}</button>` : ''}</div>
  </article>`;
}
// กล้อง ตร.: ภาค → หน่วย (บก.น./ภ.จว.) → สถานี — รหัสเข้าระบบ + แผนที่ของหน่วยอยู่ที่เดียวกัน (ไฟล์ Excel แผนที่กล้องเป็นหลัก)
const unitOf = x => x.mapLabel || x.group || 'ไม่ระบุหน่วย';
const AREA_ORDER = ['นครบาล', 'ภ.1'];
function camUnits() {
  const maps = V.list('maps'), creds = V.list('creds').filter(x => x.kind === 'camera'), units = new Map();
  const mapBy = l => maps.find(m => m.label === l);
  for (const m of maps) units.set(m.label, { name: m.label, area: m.area || '', url: m.url, items: [] });
  for (const x of creds) { const u = unitOf(x); if (!units.has(u)) { const m = mapBy(u); units.set(u, { name: u, area: m ? m.area : '', url: x.mapUrl || (m && m.url) || '', items: [] }); } const U = units.get(u); U.items.push(x); if (!U.url && x.mapUrl) U.url = x.mapUrl; }
  const byOrder = (a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.name.localeCompare(b.name, 'th');
  for (const U of units.values()) U.items.sort(byOrder);
  const num = s => { const d = String(s).match(/\d+/); if (d) return +d[0]; const i = ['นนทบุรี', 'ปทุมธานี', 'สมุทรปราการ', 'ชลบุรี'].findIndex(p => String(s).includes(p)); return i < 0 ? 99 : 50 + i; }; // ลำดับเดียวกับไฟล์ Excel
  return [...units.values()].sort((a, b) => { const ai = AREA_ORDER.indexOf(a.area), bi = AREA_ORDER.indexOf(b.area); return (ai < 0 ? 9 : ai) - (bi < 0 ? 9 : bi) || num(a.name) - num(b.name) || a.name.localeCompare(b.name, 'th'); });
}
function contactFor(x) { // ข้อมูลติดต่อจากชุดพื้นที่กล้อง (ถ้านำเข้าไว้) — จับคู่ด้วยชื่อสถานี
  const k = nk(x.name).replace(/^(สน|สภ)/, ''); if (!k) return null;
  return V.list('stations').find(s => nk(s.stationName || s.stationDisplay).replace(/^(สน|สภ)/, '') === k) || null;
}
// ---------- หากล้อง ตร. ใกล้จุด (ข้อมูลจุดติดตั้งจากไฟล์แผนที่ .kmz) ----------
const PT = () => window.TRACE_POINTS;
// ค้นจุดกล้อง 2 ชุดแยกกัน: กล้อง ตร. (แท็บกล้อง ตร.) / กล้องอ่านป้ายทะเบียน LPR (แท็บ LPR)
const APP_VER = 53; // ต้องตรงกับ version.json — ขึ้นรุ่นใหม่ทุกครั้งที่อัปเว็บ
async function checkUpdate(manual) {
  try { const r = await fetch('version.json?x=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; const j = await r.json();
    if (+j.v > APP_VER) { let b = $('#updBar'); if (!b) { b = document.createElement('div'); b.id = 'updBar'; b.className = 'upd-bar'; document.body.appendChild(b); }
      b.innerHTML = `มีรุ่นใหม่ (รุ่น ${+j.v}) <button type="button" class="gold">⬆ อัปเดตเลย</button>`; b.querySelector('button').onclick = forceUpdate; }
    else if (manual) toast('เป็นรุ่นล่าสุดแล้ว (รุ่น ' + APP_VER + ')');
  } catch { if (manual) toast('ตรวจรุ่นไม่ได้ — ไม่มีอินเทอร์เน็ต'); }
}
async function forceUpdate() { // ล้างสำเนาโปรแกรมในเครื่อง (ไม่แตะข้อมูลคดี/รหัส) แล้วโหลดใหม่
  try { const rs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : []; await Promise.all(rs.map(r => r.unregister())); } catch {}
  try { const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('trace-app-')).map(k => caches.delete(k))); } catch {}
  const u = new URL(location.href); u.searchParams.set('v', Date.now()); location.replace(u.href);
}
const PT_MODE = {
  police: { name: 'กล้อง ตร.', title: '📍 หากล้อง ตร. ใกล้จุดเกิดเหตุ', ph: 'วางลิงก์ Google Maps / พิกัด หรือพิมพ์ชื่อจุด รหัสกล้อง สน.', tip: 'พิมพ์ชื่อถนน/ซอย รหัสกล้อง หรือชื่อ สน./สภ. เพื่อค้นหา', show: 20, r: 2000, radii: [500, 1000, 2000, 5000, 10000, 0] },
  lpr: { name: 'กล้อง LPR', title: '🚘 หากล้อง LPR ใกล้จุด / ค้นชื่อจุด', ph: 'วางลิงก์ Google Maps / พิกัด หรือพิมพ์ชื่อจุด เช่น ชย_แยกบ้านกำแพง อำเภอ จังหวัด', tip: 'พิมพ์ชื่อจุด ชื่อย่อจังหวัด (เช่น ชย) อำเภอ หรือจังหวัด เพื่อค้นหา', show: 20, r: 30000, radii: [5000, 10000, 30000, 50000, 100000, 0] }
};
S.pt = { police: {}, lpr: {} }; S.ptMode = 'police';
const PS = () => S.pt[S.ptMode], PM = () => PT_MODE[S.ptMode];
const ptData = P => S.ptMode === 'lpr' ? P.S.lpr : P.S.police;
const stKey = s => nk(String(s || '').replace(/\s*\(บัญชีที่ \d+\)$/, '')).replace(/^(สน|สภ)/, '');
function ptCounts() { const m = new Map(); const P = PT(); if (P && P.S.state === 'ready') for (const p of P.S.police) { const k = stKey(p.station); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; }
// จุดทั้งหมดของชุด (รวมจุดซ้ำแล้ว) เก็บไว้ใช้ซ้ำ — ไม่จำกัดระยะ: เรียงใกล้สุดก่อน แผนที่แสดงทุกจุด
const ALLC = { police: null, lpr: null };
function allPts(P) { const d = ptData(P), c = ALLC[S.ptMode]; if (c && c.src === d && c.len === d.length) return c.list; const list = P.groupSame(d); ALLC[S.ptMode] = { src: d, len: d.length, list }; return list; }
function nearAll(P, list, at, n, R) { // R = 0 → ไม่จำกัดระยะ · คืน { list: n จุดแรก (ใกล้สุดก่อน), total: จำนวนในระยะ }
  const out = []; for (const p of list) { const m = P.dist(at, p); if (!R || m <= R) out.push({ p, m }); }
  out.sort((a, b) => a.m - b.m); return { list: out.slice(0, n).map(x => ({ ...x.p, m: x.m })), total: out.length };
}
const rTxt = r => r ? (r >= 1000 ? r / 1000 + ' กม.' : r + ' ม.') : 'ทั้งหมด';
const curR = () => PS().r != null ? PS().r : PM().r;
const fmtM = m => m < 1000 ? `${Math.round(m)} ม.` : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} กม.`;
const gq = p => `${p.lat},${p.lng}`;
function ptHtml() {
  if (!PT()) return '';
  const M = PM(), mode = PS().mode, lpr = S.ptMode === 'lpr';
  // เริ่มที่ 2 ทาง แยกกันชัด: 📡 ใกล้ฉัน (ใช้ตำแหน่งตอนนี้อย่างเดียว) · 🔎 ค้นหาเอง (พิมพ์ / วางพิกัด / เลือกสถานี-จังหวัด)
  if (!mode) return `<div class="pt-modes" id="ptCard">
    <button type="button" class="pt-mode gold" data-pt="mnear"><span class="ic">📡</span><span><b>${lpr ? 'กล้อง LPR' : 'กล้อง ตร.'} ใกล้ฉัน</b><small>ใช้ตำแหน่งตอนนี้ แสดงกล้องรอบตัว ใกล้สุดก่อน พร้อมแผนที่</small></span></button>
    <button type="button" class="pt-mode" data-pt="msearch"><span class="ic">🔎</span><span><b>ค้นหาเอง</b><small>${lpr ? 'พิมพ์ชื่อจุด อำเภอ จังหวัด · วางพิกัดจุดเกิดเหตุ · เลือกจังหวัด' : 'พิมพ์ถนน ซอย รหัสกล้อง สน. · วางพิกัดจุดเกิดเหตุ · เลือกสถานี · ดูรหัสเข้าระบบ'}</small></span></button></div>`;
  const seg = `<div class="pt-seg"><button type="button" class="${mode === 'near' ? 'on' : ''}" data-pt="mnear">📡 ใกล้ฉัน</button><button type="button" class="${mode === 'search' ? 'on' : ''}" data-pt="msearch">🔎 ค้นหาเอง</button></div>`;
  const chips = `<span class="chips" style="margin:0;flex-basis:100%"><span class="muted" style="align-self:center">ระยะ:</span>${M.radii.map(r => `<button type="button" class="${curR() === r ? 'on' : ''}" data-pr="${r}">${rTxt(r)}</button>`).join('')}</span>`;
  const mapBtn = `<button type="button" class="${PS().map !== false ? 'on' : ''}" data-pt="map">🗺️ ${PS().map !== false ? 'ซ่อนแผนที่' : 'ดูบนแผนที่'}</button>`;
  if (mode === 'near') return `<div class="card pt-card" id="ptCard">${seg}
   <div class="row" style="align-items:center"><button type="button" class="gold" data-pt="gps">📡 หาตำแหน่งฉันใหม่</button>${mapBtn}</div>
   <div class="row" style="align-items:center">${chips}</div>
   <small class="muted">แตะหมุด = ดู${lpr ? 'ชื่อจุดในระบบ' : 'รหัสกล้อง + รหัสเข้าระบบ'} · แตะที่ว่างบนแผนที่ = ดูกล้องรอบจุดนั้นแทน</small>
   <div id="ptMap"></div>
   <div id="ptRes" role="status" style="margin-top:8px"></div></div>`;
  return `<div class="card pt-card" id="ptCard">${seg}
   <div class="search" style="margin-top:8px"><input type="search" id="ptQ" value="${esc(PS().q || '')}" placeholder="${esc(M.ph)}" autocomplete="off" enterkeyhint="search"><button type="button" class="pri" data-pt="go">ค้นหา</button></div>
   <div class="row" style="align-items:center"><span class="muted">หรือเลือก${lpr ? 'จังหวัด' : 'สถานี'}</span><select id="ptSt" style="flex:1;min-width:200px">${ptStOptions()}</select>${mapBtn}</div>
   ${PS().at ? `<div class="row" style="align-items:center">${chips}</div>` : ''}
   <small class="muted">วางพิกัด / ลิงก์ Google Maps จุดเกิดเหตุ = ดูกล้องรอบจุดนั้น · แตะหมุด = ดู${lpr ? 'ชื่อจุดในระบบ' : 'รหัสกล้อง + รหัสเข้าระบบ'} · ซูมออก = เห็นทุกจุด</small>
   <div id="ptMap"></div>
   <div id="ptRes" role="status" style="margin-top:8px"></div></div>`;
}
// รายชื่อสถานีให้เลือกดูเฉพาะสถานี: กล้อง ตร. แยกตามหน่วย / LPR แยกตามจังหวัด
function ptStOptions() {
  const P = PT(); if (!P || P.S.state !== 'ready') return '<option value="">เลือกสถานี…</option>';
  if (S.ptMode === 'lpr') { // LPR: เลือกจังหวัด แยกตามภาค
    const by = new Map(); for (const p of P.groupSame(ptData(P))) { const g = p.div ? 'ภ.' + p.div : 'ไม่ระบุภาค', k = p.prov || 'ไม่ระบุจังหวัด'; if (!by.has(g)) by.set(g, new Map()); const m = by.get(g); m.set(k, (m.get(k) || 0) + 1); }
    const cur = PS().st || '', gn = g => +(String(g).match(/\d+/) || [99])[0];
    return '<option value="">— เลือกจังหวัด (แยกตามภาค) —</option>' + [...by.keys()].sort((a, b) => gn(a) - gn(b)).map(g => `<optgroup label="${esc(g)}">${[...by.get(g)].sort((a, b) => a[0].localeCompare(b[0], 'th')).map(([k, n]) => `<option value="prov:${esc(k)}"${'prov:' + k === cur ? ' selected' : ''}>จ.${esc(k)} (${n} จุด)</option>`).join('')}</optgroup>`).join('');
  }
  const by = new Map();
  for (const p of ptData(P)) { if (!p.station) continue; const g = S.ptMode === 'lpr' ? (String(p.where || '').split(' ').pop() || 'ไม่ระบุจังหวัด') : p.unit; if (!by.has(g)) by.set(g, new Map()); const m = by.get(g); m.set(p.station, (m.get(p.station) || 0) + 1); }
  const num = g => { const d = String(g).match(/บก\.น\.(\d+)/); return d ? +d[1] : 50; };
  const cur = PS().st || '';
  return `<option value="">— เลือกสถานี (${S.ptMode === 'lpr' ? 'แยกตามจังหวัด' : 'แยกตามหน่วย'}) —</option>` + [...by.keys()].sort((a, b) => num(a) - num(b) || a.localeCompare(b, 'th')).map(g => `<optgroup label="${esc(g)}">${S.ptMode === 'lpr' ? '' : `<option value="unit:${esc(g)}"${'unit:' + g === cur ? ' selected' : ''}>🗺️ ทั้ง ${esc(g)} (${[...by.get(g).values()].reduce((a, b) => a + b, 0).toLocaleString('th-TH')} กล้อง)</option>`}${[...by.get(g)].sort((a, b) => a[0].localeCompare(b[0], 'th')).map(([s, n]) => `<option value="${esc(s)}"${s === cur ? ' selected' : ''}>${esc(s)} (${n})</option>`).join('')}</optgroup>`).join('');
}
function camLoginMap() { const m = new Map(); for (const x of V.list('creds')) if (x.kind === 'camera') { const k = stKey(x.name); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }
function ptLoginBox(st, LM) {
  const xs = (LM || camLoginMap()).get(stKey(st)) || [];
  if (!xs.length) return '<small class="muted">🔐 ยังไม่มีรหัสเข้าระบบของสถานีนี้</small>';
  return xs.map(x => `<div class="pt-lg"><b>🔐 ${esc(x.name)}</b>
    <div class="kv"><span class="k">อีเมล</span><code>${x.user ? esc(x.user) : '—'}</code><span></span><button type="button" data-lu="${esc(x.id)}" ${x.user ? '' : 'disabled'}>คัดลอก</button></div>
    <div class="kv"><span class="k">รหัสผ่าน</span><code data-lpw>${x.password ? '••••••••' : '—'}</code><button type="button" class="ghost" data-ls="${esc(x.id)}" ${x.password ? '' : 'disabled'}>👁</button><button type="button" data-lp="${esc(x.id)}" ${x.password ? '' : 'disabled'}>คัดลอก</button></div></div>`).join('');
}
// รายการยาว (เลือกทั้งหน่วย / ทั้งจังหวัด): ยุบเป็นกลุ่มตามสถานี (LPR = ตามอำเภอ) แตะชื่อกลุ่มจึงกางรายการ
const lprAmp = p => { const w = String(p.where || '').split(' ').filter(Boolean).slice(0, -1); return w.length === 2 ? 'อ.' + w[1] : w.join(' ') || 'ไม่ระบุอำเภอ'; };
function ptGroups(list, lpr, credSt) {
  const g = new Map(); list.forEach((p, i) => { const k = lpr ? lprAmp(p) : (p.station || 'ไม่ระบุสถานี'); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
  const gs = [...g].sort((a, b) => a[0].localeCompare(b[0], 'th')); PS().groups = gs;
  return `<p class="muted" style="margin:8px 0 2px">แตะชื่อ${lpr ? 'อำเภอ' : 'สถานี'}เพื่อกางรายการ · แตะหมุดบนแผนที่ = ดู${lpr ? 'ชื่อจุดในระบบ' : 'รหัสกล้อง + รหัสเข้าระบบ'}</p>` +
    gs.map(([k, ix], gi) => { const n = ix.reduce((s, i) => s + (list[i].n || 1), 0), bad = ix.filter(i => list[i].bad).length;
      return `<details class="pt-grp" data-gi="${gi}"><summary><b>${esc(k)}</b> <small class="muted">${ix.length} จุด${n !== ix.length ? ` · ${n} กล้อง` : ''}${bad ? ` · ⚠ ${bad}` : ''}</small>${!lpr && credSt && credSt.has(stKey(k)) ? ' <span class="pt-lk" title="มีรหัสเข้าระบบ">🔐</span>' : ''}</summary><div class="pt-grp-b"></div></details>`; }).join('');
}
function ptGroupBind(box, list, lpr, credSt) {
  box.querySelectorAll('details.pt-grp').forEach(d => d.addEventListener('toggle', () => {
    const b = d.querySelector('.pt-grp-b'); if (!d.open || b.childElementCount) return;
    const [k, ix] = (PS().groups || [])[+d.dataset.gi] || []; if (!ix) return;
    b.innerHTML = (lpr ? '' : ptLoginBox(k)) + ptRows(ix.map(i => [list[i], i]), lpr, credSt);
  }));
}
function ptMapDraw(list, at, focus) { // list = จุดที่อยู่ในรายการ (ใช้กำหนดกรอบซูม) · แผนที่แสดงทุกจุดของชุด
  const box = $('#ptMap'); if (!box) return;
  if (PS().map === false || !window.TRACE_MAP) { box.innerHTML = ''; return; }
  const P = PT(), ps = PS(), all = ps.st && list.length ? list : allPts(P), lpr = S.ptMode === 'lpr'; // เลือกสถานี/หน่วย/จังหวัด = แสดงเฉพาะหมุดของที่เลือก
  const fi = focus != null && list[focus] ? all.findIndex(p => p.lat === list[focus].lat && p.lng === list[focus].lng) : -1;
  const view = ps.keepView && ps.mapView ? ps.mapView : null; ps.keepView = false;
  const LM = lpr ? null : camLoginMap(), login = p => lpr ? null : (LM.get(stKey(p.station)) || []).map(x => ({ who: x.name, user: x.user || '', pw: x.password || '' }));
  window.TRACE_MAP.show(box, all.map(p => ({ lat: p.lat, lng: p.lng, n: lpr ? 0 : p.n, bad: p.bad, cls: lpr ? 'lpr' : '', label: p.place || p.station, code: ptCodes(p).join(', '), codeK: lpr ? 'ชื่อจุดในระบบ' : 'รหัสกล้อง', login: login(p), sub: lpr ? lprSub(p) : [p.station, p.where || p.unit, p.n > 1 ? p.n + ' กล้อง' : ''].filter(Boolean).join(' · ') })),
    { center: at || null, focus: fi >= 0 ? fi : null, view, circle: at && curR() ? { ...at, r: curR() } : null,
      fitPts: at && curR() ? [-1, 1].flatMap(k => [{ lat: at.lat + k * curR() / 111000, lng: at.lng }, { lat: at.lat, lng: at.lng + k * curR() / (111000 * Math.cos(at.lat * Math.PI / 180)) }]) : list.length ? list.slice(0, at ? 6 : 400) : null,
      onView: vw => { ps.mapView = vw; }, onGps: ptGps, pickLabel: '🔎 หากล้องใกล้ตัวนี้', onCopy: (c, k) => copyText(c, k), onCopyPw: pw => { copyText(pw, 'รหัสผ่าน (ล้างใน 30 วินาที)'); clearClipboardLater(pw); },
      onTap: ll => { Object.assign(ps, { at: ll, q: gq(ll), st: '', more: 0, keepView: false, fromGps: false }); const i = $('#ptQ'); if (i) i.value = ps.q; const sl = $('#ptSt'); if (sl) sl.value = ''; ptRun(); },
      onPick: i => { const p = all[i]; if (!p) return; Object.assign(ps, { at: { lat: p.lat, lng: p.lng }, q: gq(p), st: '', more: 0, keepView: false, fromGps: false }); const q = $('#ptQ'); if (q) q.value = ps.q; ptRun(); } });
}
function ptBind() {
  if (!PS().mode || !$('#ptRes')) return;
  const i = $('#ptQ'); if (i) { i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); PS().q = i.value; PS().at = null; PS().st = ''; ptRun(); } };
    i.oninput = () => { PS().q = i.value; PS().at = null; }; }
  const sel = $('#ptSt'); if (sel) sel.onchange = () => { PS().st = sel.value; PS().q = ''; PS().at = null; if (i) i.value = ''; ptRun(); };
  ptRun();
}
async function ptRun() {
  const box = $('#ptRes'), P = PT(); if (!box || !P) return;
  if (P.S.state !== 'ready' && P.S.state !== 'error') { box.innerHTML = '<p class="muted">กำลังโหลดข้อมูลจุดติดตั้งกล้อง…</p>'; await P.ensure(V); const v = $('#view'); if (v && $('#ptRes')) return render(); return; }
  if (P.S.state === 'error') { box.innerHTML = `<div class="warn">โหลดข้อมูลจุดกล้องไม่สำเร็จ <button type="button" data-pt="reload">ลองใหม่</button><br><small>${esc(P.S.err)}</small></div>`; return; }
  const M = PM(), data = ptData(P), nLayers = P.S.layers.filter(l => (l.kind === 'police') === (S.ptMode === 'police')).length;
  if (!data.length) { box.innerHTML = `<p class="muted">ยังไม่มีข้อมูลจุด${esc(M.name)} — ไปที่ ⚙️ ตั้งค่า → นำเข้า แล้วเลือกไฟล์แผนที่กล้อง (.kmz) จากโฟลเดอร์ 73_แผนที่กล้องวงจรปิด</p>`; return; }
  const q = String(PS().q || '').trim(), st = PS().st || '', show = PS().more || M.show;
  const at = st ? null : PS().at || P.coords(q);
  const sel = $('#ptSt'); if (sel && sel.options.length < 2) sel.innerHTML = ptStOptions();
  const info = `<small class="muted">ข้อมูล${esc(M.name)} ${data.length.toLocaleString('th-TH')} จุด จาก ${nLayers} แผนที่${P.S.offline ? ' · ไม่มีอินเทอร์เน็ต (ใช้สำเนาในเครื่อง)' : ''}</small>`;
  if (!q && !at && !st) { PS().list = []; PS().last = null; ptMapDraw([], null); box.innerHTML = PS().mode === 'near' ? `<p class="muted">📡 กำลังหาตำแหน่งของคุณ … (ถ้าไม่ขึ้น กด 📡 หาตำแหน่งฉันใหม่ และอนุญาตให้ใช้ตำแหน่ง)</p>${info}` : `<p class="muted">${esc(M.tip)} · หรือวางพิกัด / ลิงก์ Google Maps จุดเกิดเหตุ</p>${info}`; return; }
  if (!st && !at && /goo\.gl|maps\.app/i.test(q)) { box.innerHTML = '<div class="warn">ลิงก์แบบย่ออ่านพิกัดไม่ได้ — เปิดลิงก์ใน Google Maps แล้วกดค้างที่หมุดเพื่อคัดลอกพิกัด (เช่น 13.7563, 100.5018) แล้ววางที่ช่องนี้</div>'; return; }
  const inSt = p => st.startsWith('prov:') ? p.prov === st.slice(5) : st.startsWith('unit:') ? p.unit === st.slice(5) : p.station === st;
  const nr = at && !st ? nearAll(P, allPts(P), at, show, curR()) : null, total = nr ? nr.total : 0;
  const list = st ? P.groupSame(data.filter(inSt)).sort((a, b) => String(a.place).localeCompare(String(b.place), 'th')) : nr ? nr.list : P.search(data, q);
  PS().list = list; PS().last = st ? { st } : at ? { at } : { q };
  const stName = st.startsWith('prov:') ? 'จ.' + st.slice(5) : st.startsWith('unit:') ? 'ทั้ง ' + st.slice(5) : st;
  const head = st ? `<div class="ok">${esc(stName)} — ${esc(M.name)} ทั้งหมด <b>${list.length} จุด</b> (${list.reduce((n, p) => n + (p.n || 1), 0)} กล้อง)${list.filter(p => p.bad).length ? ` · มีปัญหา ${list.filter(p => p.bad).length} จุด` : ''}</div>` : at ? `<div class="ok">${esc(M.name)} ${PS().fromGps && PS().at ? 'รอบตำแหน่งของคุณ' : 'ใกล้จุด ' + esc(gq(at))} — ระยะ ${rTxt(curR())}: <b>${total.toLocaleString('th-TH')} จุด</b>${list.length ? ` · ใกล้สุด ${fmtM(list[0].m)}` : ''}${total > list.length ? ` · แสดง ${list.length} จุดแรก` : ''}</div>${!total && curR() ? `<div class="warn">ไม่มีกล้องในระยะ ${rTxt(curR())} — กดระยะที่ไกลขึ้น หรือ "ทั้งหมด"</div>` : ''}
     <div class="row" style="margin-top:6px">${crossNear(P, at)}<button type="button" data-pt="incident">🗺️ จุดเกิดเหตุใน Google Maps</button>${list.length ? '<button type="button" data-pt="copyall">📋 คัดลอกรายการ (รายงาน)</button>' : ''}</div>`
    : `<div class="ok">ผลค้นหา "${esc(q)}" ${list.length}${list.length >= 80 ? '+' : ''} จุด</div>`;
  const more = nr && list.length < total ? `<div class="row" style="margin-top:6px"><button type="button" data-pt="more">⬇ แสดงเพิ่มอีก 20 จุด</button></div>` : '';
  const lpr = S.ptMode === 'lpr', credSt = new Set(lpr ? [] : V.list('creds').filter(x => x.kind === 'camera').map(x => stKey(x.name)));
  const grouped = st && list.length > 40 && new Set(list.map(p => lpr ? lprAmp(p) : p.station)).size > 1;
  const single = !lpr && st && !st.startsWith('unit:') ? `<details class="pt-grp"${list.length <= 40 ? ' open' : ''}><summary><b>🔐 รหัสเข้าระบบ ${esc(st)}</b></summary><div class="pt-grp-b">${ptLoginBox(st)}</div></details>` : '';
  box.innerHTML = head + single + (grouped ? ptGroups(list, lpr, credSt) : ptTable(list, lpr, credSt) || `<div class="empty">ไม่พบ${lpr ? 'จุด LPR' : 'จุดกล้อง'} — ลองพิมพ์คำค้นให้สั้นลง</div>`) + more + info;
  if (grouped) ptGroupBind(box, list, lpr, credSt);
  ptMapDraw(list, at);
}
// ---- LPR: แสดงตามชื่อจุด ภาค จังหวัด (ไม่ใช่ตาม สน./สภ.) ----
function lprSub(p) {
  const w = String(p.where || '').split(' ').filter(Boolean).slice(0, -1); // ต. อ. (ไม่รวมจังหวัด)
  const loc = w.length === 2 ? `อ.${w[1]} ต.${w[0]}` : w.join(' ');
  return [p.div ? 'ภ.' + p.div : '', p.prov ? 'จ.' + p.prov : '', loc, p.station].filter(Boolean).join(' · ');
}
const ptCodes = p => S.ptMode === 'lpr' && p.codes && p.codes.length ? p.codes : (p.ids || []);
// รายการแบบตารางย่อ: บรรทัดละ 1 จุด (ลำดับ · รหัส · ชื่อจุด · ระยะ) แตะบรรทัด = ไปที่หมุดบนแผนที่
function ptTable(list, lpr, credSt) { return list.length ? ptRows(list.map((p, i) => [p, i]), lpr, credSt) : ''; }
function ptRows(pairs, lpr, credSt) {
  return `<table class="pt-tbl"><thead><tr><th>#</th><th>${lpr ? 'ชื่อจุดในระบบ' : 'รหัสกล้อง'}</th><th>ชื่อจุด</th><th>ระยะ</th></tr></thead><tbody>${pairs.map(([p, i], n) => { const c = ptCodes(p);
    return `<tr data-pm="${i}" class="${p.bad ? 'pt-bad' : ''}"><td>${n + 1}</td><td class="pt-code">${c.length ? `<code>${esc(c.join(', '))}</code>` : '-'}${c.length ? `<button type="button" class="pt-cp" data-pc="${i}" title="คัดลอก">📋</button>` : ''}</td>
     <td><b>${esc(p.place || '(ไม่มีชื่อจุด)')}</b>${p.bad ? ' <span class="pt-st-bad">⚠</span>' : ''}<br><small class="muted">${esc(lpr ? [dirTxt(p), p.prov ? 'จ.' + p.prov : '', p.station].filter(Boolean).join(' · ') : [p.station, p.n > 1 ? p.n + ' กล้อง' : ''].filter(Boolean).join(' · '))}</small>${credSt && credSt.has(stKey(p.station)) ? `<button type="button" class="pt-cp" data-pk="${i}" title="รหัสเข้าระบบ">🔐</button>` : ''}</td>
     <td class="pt-m">${p.m != null ? fmtM(p.m) : ''}</td></tr>`; }).join('')}</tbody></table>`;
}
const dirTxt = p => (p.dirs || []).length ? (p.dirs.length > 1 ? 'ขาเข้า + ขาออก' : 'ขา' + p.dirs[0]) : '';
function lprCard(p, i) {
  const codes = p.codes && p.codes.length ? p.codes : p.ids;
  return `<article class="item pt-item">
   <div class="item-h"><div><b>${esc(p.place || '(ไม่มีชื่อจุด)')}</b><br><small class="muted">${esc(lprSub(p))}</small></div>${p.m != null ? `<span class="tag">${fmtM(p.m)}</span>` : ''}</div>
   ${dirTxt(p) || codes.length > 1 ? `<small>${esc([dirTxt(p), codes.length > 1 ? codes.length + ' กล้อง' : ''].filter(Boolean).join(' · '))}</small>` : ''}
   ${codes.length ? `<div class="kv"><span class="k">ชื่อจุดในระบบ</span><code>${esc(codes.join(', '))}</code><span></span><button type="button" data-pc="${i}">คัดลอก</button></div>` : ''}
   <div class="acts"><button type="button" data-pm="${i}">🗺️ ดูบนแผนที่</button><button type="button" data-pn="${i}">🧭 นำทาง</button></div></article>`;
}
// จุดเดียวกัน ดูอีกชุดได้ทันที (กล้อง ตร. ↔ LPR)
function crossNear(P, at) {
  const toLpr = S.ptMode !== 'lpr', data = toLpr ? P.S.lpr : P.S.police; if (!data.length) return '';
  let m = Infinity; for (const p of data) { const d = P.dist(at, p); if (d < m) m = d; }
  return `<button type="button" class="gold" data-pt="cross">${toLpr ? '🚘 LPR' : '📍 กล้อง ตร.'} ใกล้จุดนี้ · ใกล้สุด ${fmtM(m)}</button>`;
}
function ptText() {
  const L = PS().list || [], x = PS().last || {}; if (!x.at) return '';
  return [`${PM().name} ใกล้จุด ${gq(x.at)} (ใกล้สุดก่อน) ${L.length} จุด`, ...L.map((p, i) => `${i + 1}) ${p.place} (${[p.station, p.unit].filter(Boolean).join(' ')}) ระยะ ${fmtM(p.m)}${p.ids.length ? ` รหัส ${p.ids.join(', ')}` : ''}${p.st ? ` [${p.st}]` : ''}\n   https://maps.google.com/?q=${gq(p)}`)].join('\n');
}
async function ptClick(e, v) {
  const P = PT(); const b = e.target.closest('button') || e.target.closest('tr[data-pm]'); if (!b) return;
  const cr = id => V.list('creds').find(x => x.id === id);
  if (b.dataset.lu) { const x = cr(b.dataset.lu); if (x) copyText(x.user, 'อีเมล'); return; }
  if (b.dataset.lp) { const x = cr(b.dataset.lp); if (x) { await copyText(x.password, 'รหัสผ่าน (ล้างใน 30 วินาที)'); clearClipboardLater(x.password); } return; }
  if (b.dataset.ls) { const x = cr(b.dataset.ls), c = b.parentNode.querySelector('[data-lpw]'); if (x && c) { const on = b.textContent === '🙈'; c.textContent = on ? '••••••••' : x.password; b.textContent = on ? '👁' : '🙈'; } return; }
  const p = (PS().list || [])[+(b.dataset.pc ?? b.dataset.pm ?? b.dataset.pn ?? b.dataset.pk)];
  if (b.dataset.pc != null && p) return S.ptMode === 'lpr' ? copyText(((p.codes && p.codes.length) ? p.codes : p.ids).join(', '), 'ชื่อจุด LPR') : copyText(p.ids.join(', '), 'รหัสกล้อง');
  if (b.dataset.pm != null && p) { // ดูบนแผนที่ในแอป (ปุ่ม Google Maps อยู่ในป้ายหมุด)
    PS().map = true; const mb = $('[data-pt=map]'); if (mb) { mb.classList.add('on'); mb.textContent = '🗺️ ซ่อนแผนที่'; }
    const box = $('#ptMap'); if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => ptMapDraw(PS().list || [], PS().last && PS().last.at, +b.dataset.pm), 400); return;
  }
  if (b.dataset.pn != null && p) return openUrl(`https://www.google.com/maps/dir/?api=1&destination=${gq(p)}`);
  if (b.dataset.pk != null && p) { PS().mode = 'search'; S.camQ = p.station.replace(/^(สน|สภ)\./, ''); S.camG = ''; renderCams(v); const el = $('#q'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const a = b.dataset.pt;
  if (a === 'mnear' || a === 'msearch') { const m = a === 'mnear' ? 'near' : 'search'; if (PS().mode === m) return; Object.assign(PS(), { mode: m, st: '', more: 0, keepView: false }); if (m === 'near') { PS().at = null; PS().q = ''; } else if (PS().at && PS().fromGps) { PS().at = null; PS().q = ''; }
    render(); if (m === 'near') ptGps(); else setTimeout(() => { const q = $('#ptQ'); if (q && matchMedia('(pointer:fine)').matches) q.focus(); }, 50); return; }
  if (a === 'go') { PS().q = $('#ptQ').value; PS().at = null; PS().st = ''; const sl = $('#ptSt'); if (sl) sl.value = ''; return ptRun(); }
  if (a === 'cross' && PS().last && PS().last.at) { const at = PS().last.at, to = S.ptMode === 'lpr' ? 'police' : 'lpr'; Object.assign(S.pt[to], { at, q: gq(at), st: '', mode: PS().mode || 'search', keep: true, fromGps: PS().fromGps }); return setTab(to === 'lpr' ? 'lpr' : 'cams'); }
  if (a === 'map') { PS().map = PS().map === false; b.classList.toggle('on', PS().map); b.textContent = PS().map ? '🗺️ ซ่อนแผนที่' : '🗺️ ดูบนแผนที่'; return ptMapDraw(PS().list || [], PS().last && PS().last.at); }
  if (a === 'reload') { await P.ensure(V, true); return render(); }
  if (a === 'incident' && PS().last && PS().last.at) return openUrl(`https://www.google.com/maps/search/?api=1&query=${gq(PS().last.at)}`);
  if (a === 'copyall') return copyText(ptText(), 'รายการกล้อง');
  if (b.dataset.pr != null) { PS().r = +b.dataset.pr; PS().more = 0; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return ptRun(); }
  if (a === 'more') { PS().more = (PS().more || PM().show) + 20; PS().keepView = true; return ptRun(); }
  if (a === 'gps') return ptGps();
}
function ptGps() {
  {
    if (!navigator.geolocation) return toast('อุปกรณ์นี้ไม่รองรับการระบุตำแหน่ง');
    toast('กำลังระบุตำแหน่ง…');
    navigator.geolocation.getCurrentPosition(pos => { PS().st = ''; PS().more = 0; PS().at = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) }; PS().fromGps = true; PS().q = gq(PS().at); const i = $('#ptQ'); if (i) i.value = PS().q; ptRun(); },
      () => toast('ไม่สามารถระบุตำแหน่งได้ — โปรดอนุญาตการเข้าถึงตำแหน่ง'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }
}
// กล้องอ่านป้ายทะเบียน (LPR): ค้นว่าจุดอยู่ที่ไหน แยกจากกล้อง ตร.
function renderLpr(v) {
  S.ptMode = 'lpr';
  v.innerHTML = `<h2>🚘 กล้อง LPR (อ่านป้ายทะเบียน)</h2>
   <p class="muted">กล้องโครงการป้องกันและปราบปรามยาเสพติด · ชื่อจุดในระบบ เช่น <code>3_ชย_แยกบ้านกำแพง_เข้า</code> = ภ.3 · จ.ชัยภูมิ · แยกบ้านกำแพง · ขาเข้า</p>
   ${ptHtml()}`;
  ptBind(v);
  v.onclick = e => { if (e.target.closest('#ptCard')) return ptClick(e, v); };
}
const uKey = s => String(s || '').replace(/[\s.]/g, '');
function ptUnitFor(name) { // ชื่อหน่วยในรายการรหัส (บก.น.1 / ภ.จว.สมุทรปราการ) → ชื่อหน่วยในข้อมูลจุดกล้อง
  const P = PT(); if (!P || P.S.state !== 'ready') return null; const k = uKey(name), prov = (String(name).match(/ภ\.?จว\.?\s*(\S+)/) || [])[1], m = new Map();
  for (const p of P.S.police) if (p.unit) m.set(p.unit, (m.get(p.unit) || 0) + 1);
  for (const [u, n] of m) if (uKey(u) === k) return { unit: u, n };
  if (prov) for (const [u, n] of m) if (String(u).includes(prov)) return { unit: u, n };
  return null;
}
function ptStationFor(name) { const P = PT(); if (!P || P.S.state !== 'ready') return null; const k = stKey(name); const p = P.S.police.find(x => stKey(x.station) === k); return p ? p.station : null; }
function ptOpenMap(v, st) { Object.assign(PS(), { st, q: '', at: null, open: true, map: true, more: 0, mode: 'search' }); renderCams(v); setTimeout(() => { const m = $('#ptMap'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150); }
function renderCams(v) {
  S.ptMode = 'police';
  const units = camUnits(), total = units.reduce((n, u) => n + u.items.length, 0), q = nk(S.camQ);
  const U = units.find(u => u.name === S.camG);
  const pc = ptCounts();
  const card = x => { const c = contactFor(x), n = pc.get(stKey(x.name)) || 0; return itemCard(x).replace('</article>', (c && c.lineId ? `<div class="kv"><span class="k">ติดต่อ</span><code>${esc(c.lineId)}</code><span></span><button type="button" data-ce="${esc(c.lineId)}">คัดลอก</button></div>` : '') + (n ? `<div class="acts"><button type="button" data-pst="${esc(x.name.replace(/\s*\(บัญชีที่ \d+\)$/, ''))}">🗺️ แผนที่กล้อง ${esc(x.name.replace(/\s*\(บัญชีที่ \d+\)$/, ''))} (${n} กล้อง)</button></div>` : '') + '</article>'); };
  const unitHead = u => `<div class="card cam-unit"><div class="item-h"><div><span class="kicker">${esc(u.area || 'พื้นที่')}</span><h3 style="margin:2px 0">${esc(u.name)}</h3><small class="muted">${u.items.length} สถานี</small></div><div class="acts" style="margin:0">${(() => { const r = ptUnitFor(u.name); return r ? `<button type="button" class="pri" data-pun="${esc(r.unit)}">🗺️ แผนที่ทั้ง ${esc(u.name)} (${r.n.toLocaleString('th-TH')} กล้อง)</button>` : ''; })()}${u.url ? `<button type="button" data-mu="${esc(u.url)}">🌐 Google My Maps</button>` : ''}</div></div></div>`;
  let body;
  if (q) {
    const hits = units.map(u => ({ ...u, items: u.items.filter(x => nk(`${x.name} ${x.group} ${u.name} ${u.area} ${x.user}`).includes(q)) })).filter(u => u.items.length || nk(u.name).includes(q));
    body = `<p class="muted">พบ ${hits.reduce((n, u) => n + u.items.length, 0)} สถานี ใน ${hits.length} หน่วย</p>` + (hits.map(u => unitHead(u) + `<div class="list">${u.items.map(card).join('')}</div>`).join('') || '<div class="empty">ไม่พบข้อมูล — ลองพิมพ์เฉพาะชื่อ เช่น คูคต, หัวหมาก, น.4</div>');
  } else if (U) {
    body = `<div class="row" style="margin-bottom:10px"><button type="button" data-unit="">← ทุกหน่วย</button></div>${unitHead(U)}<div class="list">${U.items.map(card).join('') || '<div class="empty">หน่วยนี้ยังไม่มีรหัสผ่านของสถานี</div>'}</div>`;
  } else {
    const areas = [...new Set(units.map(u => u.area || 'อื่น ๆ'))];
    body = areas.map(a => `<h3 class="cam-area">${esc(a === 'นครบาล' ? 'นครบาล (บช.น.)' : a)}</h3><div class="areas">${units.filter(u => (u.area || 'อื่น ๆ') === a).map(u => `<div class="area"><button type="button" class="main" data-unit="${esc(u.name)}"><b>${esc(u.name)}</b><small class="muted">${u.items.length} สถานี · ดูรหัสผ่าน</small></button>${u.url ? `<button type="button" data-mu="${esc(u.url)}">🗺️ แผนที่</button>` : ''}</div>`).join('')}</div>`).join('')
      || '<div class="empty">ยังไม่มีข้อมูลกล้อง — ไปที่ ⚙️ ตั้งค่า → นำเข้า → เลือกไฟล์ "แผนที่กล้อง ตร. ….xlsx" (และไฟล์ .txt ถ้ามี)</div>';
  }
  v.innerHTML = `<h2>🔐 กล้อง ตร. — รหัสเข้าระบบและแผนที่</h2>
   ${ptHtml()}
   ${PS().mode === 'search' ? `<h3 class="cam-area" style="margin-top:16px">🔐 รหัสเข้าระบบกล้องรายสถานี</h3>
   <div class="search"><input type="search" id="q" value="${esc(S.camQ)}" placeholder="ค้นหา สน./สภ./หน่วย เช่น คูคต, หัวหมาก, น.4" autocomplete="off"><button type="button" class="gold" data-a="add">＋ เพิ่ม</button></div>
   <p class="muted">${total} สถานี · ${units.length} หน่วย · เลือกหน่วยเพื่อดูรหัสผ่านของแต่ละสถานี กดคัดลอกแล้วเปิดแผนที่ได้ทันที (รหัสผ่านซ่อนไว้ กด 👁 เพื่อดู · คลิปบอร์ดจะล้างอัตโนมัติใน 30 วินาที)</p>${body}
   ${V.list('stations').length ? '<p style="margin-top:14px"><button type="button" class="ghost" data-go-maps>📇 ข้อมูลติดต่อพื้นที่กล้อง (ชุดเดิม)</button></p>' : ''}` : ''}`;
  const qi = $('#q'); if (qi) qi.oninput = () => { S.camQ = qi.value; const pos = qi.selectionStart; renderCams(v); const n = $('#q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch {} };
  ptBind(v);
  v.onclick = async e => {
    if (e.target.closest('#ptCard')) return ptClick(e, v);
    const ps = e.target.closest('[data-pst]'); if (ps) { const st = ptStationFor(ps.dataset.pst); if (st) return ptOpenMap(v, st); PS().q = ps.dataset.pst; PS().at = null; PS().open = true; scrollTo(0, 0); return renderCams(v); }
    const pu = e.target.closest('[data-pun]'); if (pu) return ptOpenMap(v, 'unit:' + pu.dataset.pun);
    const un = e.target.closest('[data-unit]'); if (un) { S.camG = un.dataset.unit; scrollTo(0, 0); return renderCams(v); }
    if (e.target.closest('[data-go-maps]')) return setTab('maps');
    const ce = e.target.closest('[data-ce]'); if (ce) return copyText(ce.dataset.ce, '');
    return credClick(e, v, 'camera');
  };
}
function renderCreds(v, kind) {
  if (kind === 'camera') return renderCams(v);
  const camera = kind === 'camera'; const all = V.list('creds').filter(x => x.kind === kind);
  const q = nk(camera ? S.camQ : S.logQ); const groups = [...new Set(all.map(x => x.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
  const list = all.filter(x => (!camera || !S.camG || x.group === S.camG) && (!q || nk(`${x.name} ${x.group} ${x.mapLabel} ${x.user} ${x.url}`).includes(q)))
    .sort((a, b) => (a.group || '').localeCompare(b.group || '', 'th') || a.name.localeCompare(b.name, 'th'));
  const maps = camera ? V.list('maps') : [];
  v.innerHTML = `<h2>${camera ? '🔐 รหัสเข้าระบบกล้อง ตร.' : '🗝️ รหัสเข้าระบบอื่น'}</h2>
   <div class="search"><input type="search" id="q" value="${esc(camera ? S.camQ : S.logQ)}" placeholder="${camera ? 'ค้นหาชื่อ สน. / สภ. / พื้นที่ เช่น คูคต, หัวหมาก, บก.น.4' : 'ค้นหาชื่อระบบ / ชื่อผู้ใช้ / ลิงก์'}" autocomplete="off"><button type="button" class="gold" data-a="add">＋ เพิ่ม</button></div>
   ${camera && groups.length ? `<div class="chips"><button type="button" class="${S.camG ? '' : 'on'}" data-g="">ทั้งหมด ${all.length}</button>${groups.map(g => `<button type="button" class="${S.camG === g ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
   ${maps.length ? `<div class="mapbtns" style="margin-bottom:10px">${maps.map(m => `<button type="button" data-mu="${esc(m.url)}">🗺️ ${esc(m.label)}</button>`).join('')}</div>` : ''}
   <p class="muted">พบ ${list.length} รายการ · รหัสผ่านซ่อนไว้ กด 👁 เพื่อดู หรือกดคัดลอก (คลิปบอร์ดจะล้างอัตโนมัติใน 30 วินาที)</p>
   <div class="list">${list.slice(0, 300).map(itemCard).join('') || `<div class="empty">${all.length ? 'ไม่พบรายการที่ตรงคำค้น' : camera ? 'ยังไม่มีรหัสกล้อง — นำเข้าได้ที่ ⚙️ ตั้งค่า หรือกด ＋ เพิ่ม' : 'ยังไม่มีรายการ — กด ＋ เพิ่ม'}</div>`}</div>`;
  const qi = $('#q'); qi.oninput = () => { if (camera) S.camQ = qi.value; else S.logQ = qi.value; const pos = qi.selectionStart; renderCreds(v, kind); const n = $('#q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch {} };
  v.onclick = e => { const g = e.target.closest('[data-g]'); if (g) { S.camG = g.dataset.g; return renderCreds(v, kind); } return credClick(e, v, kind); };
}
async function credClick(e, v, kind) {
    const camera = kind === 'camera';
    const mu = e.target.closest('[data-mu]'); if (mu) return openUrl(mu.dataset.mu);
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'add') return editItem(null, kind);
    const card = b.closest('[data-id]'); const x = card && V.data.creds[card.dataset.id]; if (!x) return;
    try {
      if (a === 'cuser') return copyText(x.user, camera ? 'อีเมล' : 'ชื่อผู้ใช้');
      if (a === 'cpw') { await copyText(x.password, 'รหัสผ่าน (ล้างใน 30 วินาที)'); clearClipboardLater(x.password); return; }
      if (a === 'show') { const el = card.querySelector('[data-pw]'); if (S.shown.has(x.id)) { S.shown.delete(x.id); el.textContent = '••••••••'; b.textContent = '👁'; } else { S.shown.add(x.id); el.textContent = x.password; b.textContent = '🙈'; setTimeout(() => { if (S.shown.has(x.id) && el.isConnected) { S.shown.delete(x.id); el.textContent = '••••••••'; b.textContent = '👁'; } }, 60000); } return; }
      if (a === 'note') { const el = card.querySelector('[data-note]'); el.textContent = el.textContent === '••••' ? x.note : '••••'; return; }
      if (a === 'url') return openUrl(x.url);
      if (a === 'map') return openUrl(x.mapUrl);
      if (a === 'edit') return editItem(x.id, kind);
      if (a === 'del') { if (!confirm(`ลบ "${x.name}" ? (ย้ายไปถังขยะ สามารถกู้คืนได้ที่ ⚙️ ตั้งค่า)`)) return; if (S.readOnly) throw Error('readonly'); V.remove('creds', x.id); changed(); toast('ย้ายไปถังขยะแล้ว'); return renderCreds(v, kind); }
    } catch (err) { toast(err.message === 'readonly' ? 'ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้' : 'ดำเนินการไม่สำเร็จ'); }
}
function editItem(id, kind) {
  const x = id ? { ...V.data.creds[id] } : { kind, group: kind === 'camera' ? S.camG : '', name: '', url: '', user: '', password: '', note: '', mapUrl: '', mapLabel: '' };
  const camera = x.kind === 'camera';
  dlg(`<h3>${id ? 'แก้ไข' : 'เพิ่ม'}${camera ? 'รหัสเข้าระบบกล้อง' : 'รหัสเข้าระบบ'}</h3>
   <label>${camera ? 'ชื่อ สน./สภ.' : 'ชื่อระบบ'} *<input name="name" value="${esc(x.name)}" required></label>
   <label>${camera ? 'กลุ่ม/พื้นที่ (เช่น บก.น.4, ภ.จว.ปทุมธานี)' : 'กลุ่ม (ไม่บังคับ)'}<input name="group" value="${esc(x.group)}" list="grpList"></label>
   <datalist id="grpList">${[...new Set(V.list('creds').filter(i => i.kind === x.kind).map(i => i.group).filter(Boolean))].map(g => `<option value="${esc(g)}">`).join('')}</datalist>
   ${camera ? '' : `<label>ลิงก์เว็บ<input name="url" type="url" value="${esc(x.url)}" placeholder="https://…"></label>`}
   <label>${camera ? 'อีเมล' : 'ชื่อผู้ใช้'}<input name="user" value="${esc(x.user)}" autocomplete="off"></label>
   <label>รหัสผ่าน<input name="password" type="password" value="${esc(x.password)}" autocomplete="new-password"></label>
   <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-showpw style="width:auto"> แสดงรหัสผ่าน</label>
   <label>หมายเหตุ<textarea name="note" rows="2">${esc(x.note)}</textarea></label>
   ${camera ? `<label>ลิงก์แผนที่กล้อง (My Maps)<input name="mapUrl" type="url" value="${esc(x.mapUrl)}"></label><label>ชื่อแผนที่<input name="mapLabel" value="${esc(x.mapLabel)}"></label>` : ''}
   <div class="dlg-acts"><button value="cancel" formnovalidate>ยกเลิก</button><button class="gold" value="ok">บันทึก</button></div>`, f => {
    const item = { ...x, id: id || newId(camera ? 'C' : 'L') };
    for (const [k, max] of [['name', 200], ['group', 120], ['url', 1000], ['user', 300], ['password', 500], ['note', 2000], ['mapUrl', 1000], ['mapLabel', 120]]) if (f.has(k)) item[k] = str(f.get(k), max);
    if (!item.name) { toast('โปรดระบุชื่อก่อน'); return false; }
    if (S.readOnly) throw Error('readonly');
    V.put('creds', item); changed(); toast('บันทึกแล้ว'); render();
  });
}

// ---------- แผนที่กล้อง ตร. ----------
function mapGroups(records) {
  const groups = [], idx = new Map();
  for (const r of records) {
    const key = `${r.mapLabel || r.division || r.cameraArea || 'ไม่ระบุพื้นที่'}|${r.mapUrl}`;
    if (!idx.has(key)) { idx.set(key, groups.length); groups.push({ key, label: r.mapLabel || r.division || r.cameraArea || 'ไม่ระบุพื้นที่', areaGroup: r.areaGroup || 'ไม่ระบุพื้นที่', cameraArea: r.cameraArea || '', division: r.division || '', mapUrl: r.mapUrl, records: [] }); }
    groups[idx.get(key)].records.push(r);
  }
  return groups;
}
const recCard = r => `<article class="item"><span class="kicker">${esc(r.areaGroup)} · ${esc(r.cameraArea)}</span><b>${esc(r.stationDisplay)}</b><small class="muted">${esc(r.division)} · รหัสพื้นที่ ${esc(String(r.cameraArea || '').replace('กล้อง ', ''))}</small>
  <div class="kv"><span class="k">อีเมล</span><code>${r.email ? esc(r.email) : 'ยังไม่มีข้อมูล'}</code><span></span><button type="button" data-ce="${esc(r.email)}" ${r.email ? '' : 'disabled'}>คัดลอก</button></div>
  <div class="kv"><span class="k">LINE/ติดต่อ</span><code>${r.lineId ? esc(r.lineId) : 'ยังไม่มีข้อมูล'}</code><span></span><button type="button" data-ce="${esc(r.lineId)}" ${r.lineId ? '' : 'disabled'}>คัดลอก</button></div></article>`;
function renderMaps(v) {
  const stations = V.list('stations').sort((a, b) => (a.order || 0) - (b.order || 0)); const links = V.list('maps');
  if (!stations.length && !links.length) { v.innerHTML = `<h2>🗺️ แผนที่กล้อง ตร.</h2><div class="empty">ยังไม่มีข้อมูลพื้นที่กล้อง — ไปที่ ⚙️ ตั้งค่า → นำเข้า → เลือกไฟล์ "ข้อมูลพื้นที่กล้อง (นำเข้า TRACE).json"</div>`; return; }
  const all = mapGroups(stations); const q = S.mapQ.trim().toLowerCase();
  const head = `<h2>🗺️ แผนที่กล้อง ตร.</h2><div class="mapbtns" style="margin-bottom:10px">${links.map(l => `<button type="button" data-mu="${esc(l.url)}">🗺️ ${esc(l.label)}</button>`).join('')}</div>
   <div class="chips"><button type="button" class="${S.mapMode === 'browse' ? 'on' : ''}" data-mode="browse">พื้นที่ทั้งหมด</button><button type="button" class="${S.mapMode === 'search' ? 'on' : ''}" data-mode="search">ค้นหา</button></div>`;
  let body = '';
  if (S.mapMode === 'search') {
    const recs = q ? stations.filter(r => [r.areaGroup, r.cameraArea, r.division, r.stationType, r.stationName, r.stationDisplay, r.email, r.lineId, r.mapLabel].join(' ').toLowerCase().includes(q) || nk([r.stationDisplay, r.stationName, r.division].join(' ')).includes(nk(q))) : [];
    const gs = mapGroups(recs);
    body = `<div class="search"><input type="search" id="mq" value="${esc(S.mapQ)}" placeholder="เช่น สน.หัวหมาก, คูคต, น.4, ภ.จว.ปทุมธานี" autocomplete="off"></div><p class="muted">${q ? `ผลค้นหา ${recs.length} สถานี ใน ${gs.length} พื้นที่` : 'พิมพ์ชื่อ สน./สภ. หรือพื้นที่ที่ต้องการค้นหา'}</p>
     ${gs.map(g => `<div class="card"><div class="item-h"><div><span class="kicker">${esc(g.areaGroup)} · ${esc(g.cameraArea || g.label)}</span><h3>${esc(g.label)}</h3><small class="muted">${g.records.length} สถานี</small></div>${g.mapUrl ? `<button type="button" class="pri" data-mu="${esc(g.mapUrl)}">เปิดแผนที่</button>` : ''}</div><div class="list">${g.records.map(recCard).join('')}</div></div>`).join('') || (q ? '<div class="empty">ไม่พบพื้นที่ที่ตรงคำค้น</div>' : '')}`;
  } else {
    const g = all.find(x => x.key === S.mapGroup);
    body = g ? `<div class="row" style="margin-bottom:10px"><button type="button" data-back>← กลับพื้นที่ทั้งหมด</button>${g.mapUrl ? `<button type="button" class="pri" data-mu="${esc(g.mapUrl)}">เปิดแผนที่รวม</button>` : ''}</div>
      <div class="card"><span class="kicker">${esc(g.areaGroup)} · ${esc(g.cameraArea || g.label)}</span><h3>${esc(g.label)}</h3><small class="muted">${g.records.length} สถานี · ${esc(g.division || g.label)}</small></div><div class="list">${g.records.map(recCard).join('')}</div>`
      : `<p class="muted">เลือกพื้นที่เพื่อดู สน./สภ. ภายใน หรือเปิดแผนที่รวมของหน่วยนั้น</p><div class="areas">${all.map(x => `<div class="area"><button type="button" class="main" data-gk="${esc(x.key)}"><span class="kicker">${esc(x.areaGroup)}</span><b>${esc(x.label)}</b><small class="muted">${x.records.length} สถานี</small></button>${x.mapUrl ? `<button type="button" data-mu="${esc(x.mapUrl)}">เปิดแผนที่</button>` : ''}</div>`).join('')}</div>`;
  }
  v.innerHTML = head + body;
  const mq = $('#mq'); if (mq) mq.oninput = () => { S.mapQ = mq.value; const pos = mq.selectionStart; renderMaps(v); const n = $('#mq'); n.focus(); try { n.setSelectionRange(pos, pos); } catch {} };
  v.onclick = e => {
    const m = e.target.closest('[data-mode]'); if (m) { S.mapMode = m.dataset.mode; S.mapGroup = ''; renderMaps(v); if (S.mapMode === 'search') $('#mq').focus(); return; }
    const gk = e.target.closest('[data-gk]'); if (gk) { S.mapGroup = gk.dataset.gk; scrollTo(0, 0); return renderMaps(v); }
    if (e.target.closest('[data-back]')) { S.mapGroup = ''; return renderMaps(v); }
    const mu = e.target.closest('[data-mu]'); if (mu) return openUrl(mu.dataset.mu);
    const ce = e.target.closest('[data-ce]'); if (ce) return copyText(ce.dataset.ce, '');
  };
}

// ---------- นำเข้า ----------
async function readPicked(fileList) { return Promise.all([...fileList].map(async f => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))); }
function planCams(d) {
  const cur = new Map(V.list('creds').filter(c => c.kind === 'camera').map(c => [nk(c.group) + '|' + nk(c.name), c]));
  const seen = new Map(), plan = [];
  for (const [i, s] of d.stations.entries()) {
    let k = nk(s.group) + '|' + nk(s.station); const n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n > 1) k += '#' + n;
    const inc = { kind: 'camera', group: str(s.group, 120), name: str(s.station, 200), user: str(s.email, 300), password: str(s.password, 500), note: str(s.extra, 2000), mapUrl: str(s.mapUrl, 1000), mapLabel: str(s.mapLabel, 120), source: str(s.sheet, 200), order: i };
    const old = cur.get(k);
    plan.push({ inc, old, status: !old ? 'new' : (old.user !== inc.user || old.password !== inc.password || old.note !== inc.note || (!old.mapUrl && inc.mapUrl)) ? 'changed' : 'same' });
  }
  return plan;
}
async function analyzeImport(files) {
  const out = { cams: null, seed: null, history: null, backup: null, points: null, errors: [] };
  const kFiles = files.filter(f => /\.km[lz]$/i.test(f.name));
  if (kFiles.length && window.TRACE_POINTS) { try { out.points = await window.TRACE_POINTS.readFiles(kFiles); if (!out.points.length) out.errors.push('ไม่พบจุดกล้องในไฟล์แผนที่ (.kmz/.kml)'); } catch { out.errors.push('ไม่สามารถอ่านไฟล์แผนที่ (.kmz/.kml) ได้'); } }
  const camFiles = files.filter(f => /\.(xlsx|txt)$/i.test(f.name));
  if (camFiles.length) { try { out.cams = await window.TRACE_XLSX.readCameraFiles(camFiles); out.camPlan = planCams(out.cams); } catch { out.errors.push('ไม่สามารถอ่านไฟล์ Excel/ข้อความได้'); } }
  for (const f of files.filter(f => /\.json$/i.test(f.name))) {
    try {
      const j = JSON.parse(new TextDecoder().decode(f.bytes).replace(/^\uFEFF/, ''));
      if (j.format === 'NEXUS-TRACE-SEED') out.seed = j;
      else if (j.format === 'NEXUS-TIMECMP-EXPORT') out.history = j;
      else if (j.format === 'NEXUS-TRACE-VAULT') out.errors.push(`${f.name} เป็นไฟล์สำรอง — โปรดใช้ปุ่ม "กู้คืนจากไฟล์สำรอง"`);
      else out.errors.push(`${f.name} ไม่ใช่ไฟล์ที่ระบบรองรับ`);
    } catch { out.errors.push(`${f.name} ไม่สามารถอ่านได้`); }
  }
  return out;
}
function applyImport(a) {
  if (S.readOnly) throw Error('readonly');
  let n = 0;
  if (a.camPlan) {
    for (const x of a.camPlan) {
      if (x.status === 'same') { if (x.old.order !== x.inc.order || (!x.old.mapLabel && x.inc.mapLabel)) V.put('creds', { ...x.old, order: x.inc.order, mapLabel: x.old.mapLabel || x.inc.mapLabel, mapUrl: x.old.mapUrl || x.inc.mapUrl }); continue; } // จัดลำดับตามไฟล์ (ไม่นับเป็นการแก้)
      if (x.old) V.put('creds', { ...x.old, user: x.inc.user, password: x.inc.password, note: x.inc.note, mapUrl: x.inc.mapUrl || x.old.mapUrl, mapLabel: x.inc.mapLabel || x.old.mapLabel, source: x.inc.source, order: x.inc.order });
      else V.put('creds', { id: newId('C'), ...x.inc, url: '' }); n++;
    }
    const known = new Set(V.list('maps').map(m => m.url));
    for (const m of a.cams.maps) if (m.url && !known.has(m.url)) { known.add(m.url); V.put('maps', { id: newId('M'), area: str(m.area, 120), label: str(m.label, 200), url: str(m.url, 1000) }); }
  }
  if (a.seed) {
    const have = new Map(V.list('stations').map(s => [s.key, s]));
    (a.seed.stations || []).forEach((r, i) => { const key = String(r.id || r.stationDisplay); const old = have.get(key); V.put('stations', { ...(old || {}), id: old ? old.id : newId('S'), key, order: i, areaGroup: str(r.areaGroup, 80), cameraArea: str(r.cameraArea, 80), division: str(r.division, 120), stationType: str(r.stationType, 40), stationName: str(r.stationName, 120), stationDisplay: str(r.stationDisplay, 160), email: str(r.email, 200), lineId: str(r.lineId, 200), mapLabel: str(r.mapLabel, 120), mapUrl: str(r.mapUrl, 1000) }); });
    const known = new Set(V.list('maps').map(m => m.url));
    for (const l of a.seed.links || []) if (l.url && !known.has(l.url)) { known.add(l.url); V.put('maps', { id: newId('M'), area: str(l.area, 80), label: str(l.label, 120), url: str(l.url, 1000) }); }
  }
  if (a.history) {
    const have = new Set(V.list('timecmp').map(x => x.at + '|' + x.text));
    for (const h of a.history.items || []) { if (!h || !h.text || have.has(h.at + '|' + h.text)) continue; V.put('timecmp', { id: newId('T'), at: str(h.at, 40), label: str(h.label, 300), real: str(h.real, 40), cam: str(h.cam, 40), text: str(h.text, 3000), from: 'nexus' }); }
  }
  V.put('imports', { id: newId('I'), at: new Date().toISOString(), files: a.names, new: a.camPlan ? a.camPlan.filter(p => p.status === 'new').length : 0, changed: a.camPlan ? a.camPlan.filter(p => p.status === 'changed').length : 0, stations: a.seed ? (a.seed.stations || []).length : 0, history: a.history ? (a.history.items || []).length : 0 });
  changed(); return n;
}

// ---------- สำรอง / กู้คืน ----------
async function downloadBackup() {
  await flush(); const text = await V.serialize();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = `TRACE-สำรอง-${stamp()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('ดาวน์โหลดไฟล์สำรอง (เข้ารหัส) แล้ว — โปรดย้ายไปเก็บใน USB');
}
async function restoreFrom(text, password) {
  const B = new Vault(); await B.unlock(text, { password });
  for (const c of ['creds', 'maps', 'stations', 'timecmp']) {
    const keep = new Set(Object.keys(B.data[c]).filter(id => !B.data[c][id].deleted));
    for (const x of V.list(c)) if (!keep.has(x.id)) V.remove(c, x.id);
    for (const id of keep) { const y = { ...B.data[c][id] }; V.put(c, y); }
  }
  B.lock(); changed();
}

async function ptSettings() {
  const el = $('#ptSet'), P = PT(); if (!el || !P) return;
  await P.ensure(V); if (!$('#ptSet')) return;
  if (P.S.state === 'error') { el.innerHTML = `<div class="warn">โหลดข้อมูลไม่สำเร็จ: ${esc(P.S.err)}</div>`; return; }
  const L = P.S.layers;
  el.innerHTML = L.length ? `<p class="muted">รวม ${P.S.all.length.toLocaleString('th-TH')} จุด · เก็บเข้ารหัสที่ <code>OneDrive\\NEXUS-TRACE\\trace-points.json</code>${P.S.savedAt ? ` · ปรับปรุง ${esc(fmtDate(P.S.savedAt))}` : ''}</p>
    <table class="t"><tr><th>แผนที่</th><th>หน่วย</th><th>จุด</th><th>กล้องมีปัญหา</th><th></th></tr>${L.map((l, i) => `${i === 0 || L[i - 1].kind !== l.kind ? `<tr><th colspan="5" style="text-align:left;padding-top:10px">${{ police: `🔐 กล้อง ตร. (กล้องโครงการของตำรวจ) · ${P.S.police.length.toLocaleString('th-TH')} จุด`, lpr: `🚘 กล้องอ่านป้ายทะเบียน (LPR) · ${P.S.layers.filter(x => x.kind === 'lpr').reduce((n, x) => n + x.points.length, 0).toLocaleString('th-TH')} จุด`, other: '📷 กล้องหน่วยงานอื่น' }[l.kind] || ''}</th></tr>` : ''}<tr><td>${esc(l.layer)}<br><small class="muted">${esc(l.source)}${l.at ? ' · ' + esc(fmtDate(l.at)) : ''}</small></td><td>${esc(l.unit)}</td><td>${l.points.length.toLocaleString('th-TH')}</td><td>${l.points.filter(p => p.bad).length.toLocaleString('th-TH')}</td><td><button type="button" class="danger" data-pdel="${i}">ลบ</button></td></tr>`).join('')}</table>
    <small class="muted">นำเข้าไฟล์ใหม่ได้ที่ 📥 นำเข้า (แผนที่ชื่อเดียวกันจะแทนชุดเดิม) · ดาวน์โหลดฉบับล่าสุดจาก My Maps: เปิดแผนที่ → ⋮ → ส่งออกเป็น KML/KMZ</small>`
    : '<p class="muted">ยังไม่มีข้อมูล — นำเข้าไฟล์แผนที่กล้อง (.kmz) ที่ 📥 นำเข้า เพื่อใช้ "หากล้อง ตร. ใกล้จุดเกิดเหตุ" และ "กล้องอ่านป้ายทะเบียน (LPR)"</p>';
  el.onclick = async e => {
    const b = e.target.closest('[data-pdel]'); if (!b) return; const l = L[+b.dataset.pdel]; if (!l) return;
    if (!confirm(`ลบแผนที่ "${l.layer}" (${l.points.length} จุด) ออกจากโปรแกรม? นำเข้าใหม่ได้ภายหลัง`)) return;
    try { if (S.readOnly) throw Error('readonly'); await P.removeLayer(V, l.layer); toast('ลบแล้ว'); ptSettings(); } catch (err) { toast(err.message === 'readonly' ? 'ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้' : 'ดำเนินการไม่สำเร็จ'); }
  };
}
// ---------- ตั้งค่า ----------
function renderSettings(v) {
  const imports = V.list('imports').sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 10);
  const trash = V.trash('creds').filter(x => !x.team); // ข้อมูลกล้องจากทีม (ถูกเอาออกเพราะแอดมินระงับ/อัปเดต) ไม่ขึ้นถังขยะ — กู้คืนเองไม่ได้
  v.innerHTML = `<h2>⚙️ ตั้งค่า <small class="muted" style="font-size:.6em">TRACE รุ่น ${APP_VER} <button type="button" data-upd style="font-size:.9em;padding:2px 8px">🔄 ตรวจรุ่นใหม่</button></small></h2>
   <div class="card"><h3>🎨 สีหน้าจอ</h3><div class="theme-pick"><button type="button" data-theme-pick="dark">🌙 แบบมืด (ไฮเทค)</button><button type="button" data-theme-pick="light">☀️ แบบสว่าง (กรมท่า-ทอง)</button></div><small class="muted">กลางแดดจัดใช้แบบสว่างจะอ่านง่ายกว่า · จำแยกแต่ละเครื่อง · สลับเร็ว ๆ ได้ที่ปุ่ม ☀️/🌙 มุมขวาบน</small></div>
   <div class="card"><h3>👤 ผู้ใช้</h3><div class="row" style="align-items:flex-end;flex-wrap:wrap">
     <label style="flex:0 0 110px">ยศ<input id="uRank" value="${esc(V.data.settings.uRank || '')}" placeholder="ร.ต.อ."></label>
     <label style="flex:1 1 200px">ชื่อ-สกุล<input id="uName" value="${esc(V.data.settings.uName || '')}" placeholder="ชื่อ นามสกุล"></label>
     <label style="flex:0 0 120px">ชื่อเล่น<input id="uNick" value="${esc(V.data.settings.uNick || '')}" placeholder="โต้"></label>
     <button type="button" class="pri" data-s="uSave">บันทึก</button></div>
     <small class="muted">ขึ้นบนหัวแอปของเครื่องนี้และทุกเครื่องที่ใช้บัญชีนี้ · ใช้เป็นชื่อในงานที่บันทึก</small></div>
   ${teamCard()}
   <div class="grid2">
    <div class="card"><h3>🔑 รหัสผ่านเข้าโปรแกรม</h3><button type="button" data-s="pw">เปลี่ยนรหัสผ่าน</button>
     <label style="margin-top:10px">ล็อกอัตโนมัติเมื่อไม่ได้ใช้งาน<select id="idle">${[5, 10, 15, 30, 60].map(m => `<option value="${m}" ${m === (+V.data.settings.idleMin || 10) ? 'selected' : ''}>${m} นาที</option>`).join('')}</select></label>
     <small class="muted">ใช้กับทุกเครื่อง โดยแต่ละเครื่องล็อกแยกกัน</small></div>
    <div class="card"><h3>📱 เครื่องนี้ (Face ID / จดจำเครื่อง)</h3><div id="devCard"><p class="muted">กำลังตรวจสอบ…</p></div></div>
    <div class="card"><h3>🔗 การเชื่อมต่อข้อมูล</h3><p>ไฟล์ข้อมูล: <code>OneDrive\\${esc(ST.file.replace(/\//g, '\\'))}</code> (เข้ารหัส)</p>
     <p>สถานะ: <span class="sync ${S.readOnly ? 'bad' : 'ok'}">${esc(S.syncMsg)}</span>${S.lastSync ? `<br><small class="muted">ซิงก์ข้อมูลล่าสุด ${esc(fmtDate(S.lastSync))}</small>` : ''}</p>
     <div class="row"><button type="button" data-s="sync">🔄 ดึงข้อมูลล่าสุด</button><button type="button" class="ghost" data-s="msout">ออกจาก Microsoft ในเครื่องนี้</button></div>
     <small class="muted">เปิดได้จากทุกเครื่อง: คอมพิวเตอร์ (ไอคอน TRACE) หรือโทรศัพท์มือถือ (ลิงก์เว็บ → "เพิ่มไปยังหน้าจอหลัก")</small></div>
   </div>
   <div class="card"><h3>📥 นำเข้า</h3><p class="muted">เลือกได้หลายไฟล์พร้อมกัน: Excel/.txt รหัสกล้อง · แผนที่จุดกล้อง (.kmz/.kml) · "ข้อมูลพื้นที่กล้อง (นำเข้า TRACE).json" · ไฟล์ประวัติเทียบเวลา (.json) — แสดงตัวอย่างก่อนยืนยันทุกครั้ง และไม่ลบรายการเดิม</p>
    <label class="shot">📄 เลือกไฟล์<input type="file" id="impFiles" accept=".xlsx,.txt,.json,.kmz,.kml" multiple hidden></label><div id="impRes"></div>
    ${imports.length ? `<details style="margin-top:8px"><summary>ประวัติการนำเข้า</summary><table class="t">${imports.map(i => `<tr><td>${esc(fmtDate(i.at))}</td><td>${esc((i.files || []).join(', '))}</td><td>${i.new || i.changed ? `รหัสใหม่ ${i.new} · อัปเดต ${i.changed}` : ''}${i.stations ? ` พื้นที่ ${i.stations}` : ''}${i.history ? ` ประวัติ ${i.history}` : ''}</td></tr>`).join('')}</table></details>` : ''}</div>
   <div class="card"><h3>📍 ข้อมูลจุดติดตั้งกล้อง (กล้อง ตร. · LPR)</h3><div id="ptSet"><p class="muted">กำลังตรวจสอบ…</p></div></div>
   <div class="card"><h3>💾 สำรองข้อมูล</h3>
    <p>• คอมพิวเตอร์: เมื่อเปิด TRACE จากไอคอน ระบบจะสำรองไฟล์ลง <code>C:\\NEXUS-TRACE-สำรอง</code> วันละครั้ง (เก็บ 14 ชุด ไม่อัปโหลดขึ้น OneDrive)<br>• OneDrive เก็บประวัติไฟล์ย้อนหลังไว้อีกชั้นหนึ่ง<br>• ดาวน์โหลดไปเก็บใน USB ได้เอง</p>
    <div class="row"><button type="button" class="pri" data-s="bkDl">⬇ ดาวน์โหลดไฟล์สำรอง</button><label class="shot" style="padding:8px 14px;border-width:1px">♻ กู้คืนจากไฟล์สำรอง<input type="file" id="rsFile" accept=".json" hidden></label></div>
    <small class="muted">ไฟล์สำรองเข้ารหัสไว้ เปิดได้ด้วยรหัสผ่าน ณ วันที่สำรองเท่านั้น</small></div>
   <div class="card"><h3>🗑 ถังขยะ (${trash.length})</h3>${trash.length ? `<table class="t">${trash.map(x => `<tr data-id="${esc(x.id)}"><td><b>${esc(x.name)}</b><br><small class="muted">${esc(x.group || '')} · ลบเมื่อ ${esc(fmtDate(x.deletedAt))}</small></td><td style="white-space:nowrap"><button type="button" data-s="tRestore">กู้คืน</button> <button type="button" class="danger" data-s="tPurge">ลบถาวร</button></td></tr>`).join('')}</table>` : '<p class="muted">ไม่มีรายการ</p>'}</div>`;
  devCard(); ptSettings();
  const tc = $('[data-tm]') && $('[data-tm]').closest('.card'); if (tc) tc.onclick = e => { const b = e.target.closest('[data-tm]'); if (b) teamClick(b); };
  const uS = $('[data-s="uSave"]'); if (uS) uS.onclick = () => { try { for (const k of ['uRank', 'uName', 'uNick']) V.setSetting(k, str($('#' + k).value.trim(), 80)); changed(); setWho(); toast('บันทึกชื่อผู้ใช้แล้ว'); } catch { toast('ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้'); } };
  $('#idle').onchange = e => { try { V.setSetting('idleMin', +e.target.value); changed(); toast('บันทึกแล้ว'); } catch { toast('ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้'); } };
  $('#impFiles').onchange = async ev => {
    const files = await readPicked(ev.target.files); ev.target.value = ''; const out = $('#impRes'); out.innerHTML = '<p class="muted">กำลังอ่านไฟล์…</p>';
    const a = await analyzeImport(files); a.names = files.map(f => f.name);
    const cp = a.camPlan || []; const cnt = s => cp.filter(p => p.status === s).length;
    const groups = {}; for (const p of cp) { const g = groups[p.inc.group] || (groups[p.inc.group] = { new: 0, changed: 0, same: 0 }); g[p.status]++; }
    const pts = (a.points || []).filter(l => l.points.length);
    const todo = cnt('new') + cnt('changed') + (a.seed ? 1 : 0) + (a.history ? 1 : 0) + pts.length;
    out.innerHTML = `${a.errors.map(x => `<div class="warn" style="margin-top:8px">${esc(x)}</div>`).join('')}
     ${a.cams ? `<div class="ok" style="margin-top:10px">รหัสกล้องจาก ${esc(a.cams.files.join(', '))}: พบ ${cp.length} สถานี — <b>ใหม่ ${cnt('new')}</b> · อัปเดต ${cnt('changed')} · เหมือนเดิม ${cnt('same')} · ลิงก์แผนที่ ${a.cams.maps.length}</div>
       <table class="t"><tr><th>กลุ่ม</th><th>ใหม่</th><th>อัปเดต</th><th>เหมือนเดิม</th></tr>${Object.entries(groups).map(([g, x]) => `<tr><td>${esc(g)}</td><td>${x.new}</td><td>${x.changed}</td><td>${x.same}</td></tr>`).join('')}</table>` : ''}
     ${a.seed ? `<div class="ok" style="margin-top:8px">ข้อมูลพื้นที่กล้อง ${(a.seed.stations || []).length} สถานี · แผนที่รวม ${(a.seed.links || []).length} ลิงก์</div>` : ''}
     ${pts.length ? `<div class="ok" style="margin-top:8px">แผนที่จุดกล้อง ${pts.length} แผนที่ รวม ${pts.reduce((n, l) => n + l.points.length, 0).toLocaleString('th-TH')} จุด (แผนที่ชื่อเดียวกับที่มีอยู่จะแทนชุดเดิม)</div><table class="t"><tr><th>แผนที่</th><th>หน่วย</th><th>จุด</th></tr>${pts.map(l => `<tr><td>${esc(l.layer)}</td><td>${esc(l.unit)}</td><td>${l.points.length}</td></tr>`).join('')}</table>` : ''}
     ${a.history ? `<div class="ok" style="margin-top:8px">ประวัติเทียบเวลา ${(a.history.items || []).length} รายการ</div>` : ''}
     ${todo ? `<button type="button" class="gold" id="impGo" style="margin-top:8px">ยืนยันนำเข้า</button>` : '<p class="muted">ไม่มีรายการที่ต้องนำเข้า</p>'}`;
    const go = $('#impGo'); if (go) go.onclick = async () => {
      go.disabled = true; go.textContent = 'กำลังนำเข้า…';
      try {
        if (S.readOnly) throw Error('readonly');
        if (a.cams || a.seed || a.history) applyImport(a);
        if (pts.length) await window.TRACE_POINTS.importLayers(V, pts);
        toast('นำเข้าข้อมูลแล้ว'); renderSettings(v);
      } catch (e) { go.disabled = false; go.textContent = 'ยืนยันนำเข้า'; toast(e.message === 'readonly' ? 'ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้' : 'นำเข้าไม่สำเร็จ — ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่'); }
    };
  };
  $('#rsFile').onchange = async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; const text = await f.text();
    try { Vault.parse(text); } catch { toast('ไฟล์นี้ไม่ใช่ไฟล์สำรอง TRACE'); return; }
    dlg(`<h3>กู้คืนจากไฟล์สำรอง</h3><p>${esc(f.name)}</p><div class="warn">ข้อมูลปัจจุบัน (รหัสกล้อง/รหัสอื่น/แผนที่/ประวัติเทียบเวลา) จะถูกแทนที่ด้วยชุดนี้ในทุกเครื่อง — รายการที่ไม่มีในไฟล์สำรองจะย้ายไปถังขยะ (กู้คืนได้)</div>
      <label>รหัสผ่าน ณ วันที่สำรองไฟล์นี้<input type="password" name="pw" required></label><div class="dlg-acts"><button value="cancel" formnovalidate>ยกเลิก</button><button class="gold" value="ok">กู้คืน</button></div>`, async fd => {
      if (S.readOnly) throw Error('readonly');
      try { await restoreFrom(text, fd.get('pw')); } catch (e) { if (e.message === 'readonly') throw e; toast('รหัสผ่านไม่ถูกต้องสำหรับไฟล์นี้'); return false; }
      toast('กู้คืนข้อมูลแล้ว'); render();
    });
  };
  v.onclick = async e => {
    const b = e.target.closest('[data-s]'); if (!b) return; const k = b.dataset.s;
    try {
      if (k === 'pw') return dlg(`<h3>เปลี่ยนรหัสผ่าน</h3><label>รหัสผ่านเดิม<input type="password" name="cur" required autocomplete="current-password"></label>
        <label>รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)<input type="password" name="n1" minlength="8" required autocomplete="new-password"></label><label>ยืนยันรหัสผ่าน<input type="password" name="n2" minlength="8" required autocomplete="new-password"></label>
        <small class="muted">ใช้รหัสผ่านใหม่ในทุกเครื่องตั้งแต่ครั้งถัดไป · รหัสกู้คืนเดิมยังใช้ได้</small><div class="dlg-acts"><button value="cancel" formnovalidate>ยกเลิก</button><button class="gold" value="ok">บันทึก</button></div>`, async f => {
        if (S.readOnly) throw Error('readonly');
        if (f.get('n1') !== f.get('n2')) { toast('รหัสผ่านใหม่ทั้ง 2 ช่องไม่ตรงกัน'); return false; }
        try { await V.setPassword(f.get('n1'), f.get('cur')); } catch { toast('รหัสผ่านเดิมไม่ถูกต้อง'); return false; }
        changed(); toast('เปลี่ยนรหัสผ่านแล้ว');
      });
      if (k === 'sync') { await pull(true); toast('ดึงข้อมูลล่าสุดแล้ว'); return renderSettings(v); }
      if (k === 'msout') { if (confirm('ออกจากบัญชี Microsoft ในเครื่องนี้ และลบสำเนาในเครื่อง? (ข้อมูลใน OneDrive ยังอยู่)')) { await flush(); V.lock(); ST.signOut(); if (DEV()) await DEV().forget(); if (window.TRACE_POINTS) await window.TRACE_POINTS.forgetLocal(); boot(); } return; }
      if (k === 'bkDl') return downloadBackup();
      if (k === 'tRestore' || k === 'tPurge') {
        const id = b.closest('[data-id]').dataset.id;
        if (k === 'tPurge' && !confirm('ลบถาวรและไม่สามารถกู้คืนได้ ยืนยันหรือไม่?')) return;
        if (S.readOnly) throw Error('readonly');
        if (k === 'tRestore') { if ((V.data.creds[id] || {}).team) return toast('ข้อมูลกล้องของทีม กู้คืนเองไม่ได้'); V.restore('creds', id); } else V.purge('creds', id);
        changed(); toast(k === 'tRestore' ? 'กู้คืนแล้ว' : 'ลบถาวรแล้ว'); return renderSettings(v);
      }
    } catch (err) { toast(err.message === 'readonly' ? 'ไม่มีอินเทอร์เน็ต ไม่สามารถแก้ไขได้' : 'ดำเนินการไม่สำเร็จ'); }
  };
}

addEventListener('beforeunload', e => { if (S.dirty || S.saving) { flush(); e.preventDefault(); e.returnValue = ''; } });
boot();
// เปิดหน้าโปรแกรมได้ตอนไม่มีเน็ต (sw.js ดึงจากเน็ตก่อนเสมอ ใช้สำเนาเมื่อเน็ตไม่มา)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(127\.0\.0\.1|localhost)$/.test(location.hostname))) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
addEventListener('load', () => { setTimeout(() => checkUpdate(), 2500); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); }); // เปิดแอปค้างไว้ กลับมาใช้ = ตรวจรุ่นใหม่
document.addEventListener('click', e => { if (e.target.closest('[data-upd]')) checkUpdate(true); });
})();
