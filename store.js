/* NEXUS TRACE — ที่เก็บออนไลน์ (OneDrive ของเจ้าของ ผ่าน Microsoft Graph) + ตัวซิงก์
   ล็อกอิน Microsoft แบบ PKCE (ระบบเดียวกับ NEXUS เว็บ) เก็บไฟล์ที่ OneDrive\NEXUS-TRACE\trace-vault.json
   บันทึกด้วย If-Match (eTag) → ถ้าอีกเครื่องบันทึกก่อน จะดึงมารวมแล้วบันทึกใหม่ ข้อมูลไม่ทับกัน
   โหมดทดสอบ (?test=1 บน localhost เท่านั้น) ใช้ไฟล์ปลอมบน server ทดสอบ ไม่แตะ OneDrive */
(() => {
'use strict';
const C = window.TRACE_CONFIG || {};
const SS = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} }, del: k => { try { sessionStorage.removeItem(k); } catch {} } };
const LS = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const TEST = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && new URLSearchParams(location.search).get('test') === '1';
const REDIRECT = location.origin + location.pathname.replace(/index\.html$/, '');
const AUTH = `https://login.microsoftonline.com/${encodeURIComponent(C.authority || 'consumers')}/oauth2/v2.0`;
// ทีม: น้องที่เข้าร่วมทีมต้องเปิดโฟลเดอร์ที่โต้แชร์ → ขอสิทธิ์ "ไฟล์ที่แชร์กับฉัน" (Files.ReadWrite.All) เฉพาะเครื่องที่เข้าร่วมทีม
const SCOPE_OF = () => LS.get('tr-team') ? 'Files.ReadWrite.All offline_access openid' : 'Files.ReadWrite offline_access openid';
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive/root:/';
const FILE = `${C.folder || 'NEXUS-TRACE'}/${C.file || 'trace-vault.json'}`;
const enc = s => s.split('/').map(encodeURIComponent).join('/');
const err = (m, extra) => Object.assign(Error(m), extra || {});
const gerr = async (r, pre) => err(`${pre || 'net'} ${r.status} ${((await r.json().catch(() => ({}))).error || {}).code || ''}`.trim());
// ทุกคำขอมีเวลาจำกัด: สัญญาณมือถือหลุด/สลับแอปกลางคัน fetch จะค้างไม่จบ → ปุ่ม/หน้าโหลดค้างตาม
// ตัดที่ ms (รวมเวลาอ่านเนื้อไฟล์) แล้วโยนข้อผิดพลาด "network" ให้ส่วนที่เรียกไปใช้สำเนาในเครื่อง/ลองใหม่
function tfetch(url, opt = {}, ms = 20000) {
  const c = new AbortController(); setTimeout(() => c.abort(), ms);
  return fetch(url, { ...opt, signal: c.signal }).catch(e => { throw (e && e.name === 'AbortError') ? err('network timeout (สัญญาณอ่อน/หลุด)') : e; });
}
const BIG = 90000; // ดาวน์โหลด/อัปโหลดไฟล์ข้อมูล

// ---------- Microsoft login ----------
async function login() {
  const ver = b64u(crypto.getRandomValues(new Uint8Array(48))), st = b64u(crypto.getRandomValues(new Uint8Array(16)));
  const ch = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver))); SS.set('tr-pkce', ver); SS.set('tr-state', st);
  location.assign(`${AUTH}/authorize?` + new URLSearchParams({ client_id: C.clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPE_OF(), code_challenge: ch, code_challenge_method: 'S256', state: st, prompt: 'select_account' }));
}
async function tokenRequest(params) {
  const r = await tfetch(`${AUTH}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: C.clientId, scope: SCOPE_OF(), ...params }) });
  const d = await r.json().catch(() => ({})); if (!r.ok || !d.access_token) throw err(d.error_description || d.error || 'token');
  SS.set('tr-at', d.access_token); SS.set('tr-exp', String(Date.now() + (d.expires_in - 120) * 1000)); if (d.refresh_token) LS.set('tr-rt', d.refresh_token);
  return d.access_token;
}
async function handleRedirect() {
  const p = new URLSearchParams(location.search); if (!p.get('code') && !p.get('error')) return { done: false };
  history.replaceState(null, '', REDIRECT);
  if (p.get('error')) return { done: false, error: p.get('error_description') || p.get('error') };
  if (p.get('state') !== SS.get('tr-state')) return { done: false, error: 'state ไม่ตรง' };
  await tokenRequest({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: REDIRECT, code_verifier: SS.get('tr-pkce') || '' }); SS.del('tr-pkce'); SS.del('tr-state');
  return { done: true };
}
async function accessToken() {
  const at = SS.get('tr-at'), exp = +(SS.get('tr-exp') || 0); if (at && exp > Date.now()) return at;
  const rt = LS.get('tr-rt'); if (rt) { try { return await tokenRequest({ grant_type: 'refresh_token', refresh_token: rt }); } catch (e) { if (navigator.onLine !== false) LS.del('tr-rt'); throw err('login'); } }
  throw err('login');
}
function signOut() { SS.del('tr-at'); SS.del('tr-exp'); LS.del('tr-rt'); LS.del('tr-cache'); }
const signedIn = () => TEST || !!LS.get('tr-rt') || !!SS.get('tr-at');

// ---------- ไฟล์ ----------
async function gfetch(url, opt = {}) {
  const at = await accessToken();
  const r = await tfetch(url, { ...opt, cache: 'no-store', headers: { ...(opt.headers || {}), authorization: 'Bearer ' + at } }, opt.method === 'PUT' || /:\/content/.test(url) ? BIG : 20000);
  if (r.status === 401) { SS.del('tr-at'); throw err('login'); }
  return r;
}
// อ่านเฉพาะ eTag (เช็กว่ามีเครื่องอื่นแก้ไหม)
async function head() {
  if (TEST) { const r = await tfetch('/_test/vault?meta=1', { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return (await r.json()).etag; }
  const r = await gfetch(GRAPH + enc(FILE) + '?$select=eTag,size'); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return (await r.json()).eTag;
}
async function load() {
  if (TEST) { const r = await tfetch('/_test/vault', { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return { text: await r.text(), etag: r.headers.get('etag') }; }
  let meta; try { meta = await gfetch(GRAPH + enc(FILE)); } catch (e) { if (e.message === 'login') throw e; throw err('ขั้นอ่านข้อมูลไฟล์: ' + e.message); }
  if (meta.status === 404) return null; if (!meta.ok) throw err(`Graph ${meta.status} ` + ((await meta.json().catch(() => ({}))).error?.code || ''));
  const j = await meta.json(); const url = j['@microsoft.graph.downloadUrl'] || j['@content.downloadUrl'];
  let r; try { r = url ? await tfetch(url, { cache: 'no-store' }, BIG) : await gfetch(GRAPH + enc(FILE) + ':/content'); } catch (e) { if (e.message === 'login') throw e; throw err(`ขั้นดาวน์โหลด (${url ? new URL(url).hostname : 'graph'}): ` + e.message); }
  if (!r.ok) throw err('ดาวน์โหลด ' + r.status);
  return { text: await r.text(), etag: j.eTag };
}
// บันทึก: etag=null คือสร้างใหม่ (ห้ามทับไฟล์ที่มีอยู่) / มี etag = ต้องตรงกับฉบับล่าสุด ไม่งั้น conflict
async function save(text, etag) {
  if (TEST) {
    const r = await tfetch('/_test/vault', { method: 'PUT', headers: { 'content-type': 'application/json', 'if-match': etag || '', 'x-create': etag ? '' : '1' }, body: text });
    if (r.status === 412 || r.status === 409) throw err('conflict', { conflict: true }); if (!r.ok) throw err('net ' + r.status); return (await r.json()).etag;
  }
  const url = GRAPH + enc(FILE) + ':/content' + (etag ? '' : '?@microsoft.graph.conflictBehavior=fail');
  const r = await gfetch(url, { method: 'PUT', headers: { 'content-type': 'application/json', ...(etag ? { 'if-match': etag } : {}) }, body: text });
  if (r.status === 412 || r.status === 409) throw err('conflict', { conflict: true });
  if (!r.ok) throw err('net ' + r.status);
  return (await r.json()).eTag;
}
// ไฟล์เสริม (เข้ารหัสแล้ว) ในโฟลเดอร์เดียวกัน เช่น trace-points.json — บันทึกทับทั้งไฟล์ (นำเข้าใหม่ = แทนชุดเดิม)
const fileOf = name => `${C.folder || 'NEXUS-TRACE'}/${name}`;
async function headExtra(name) {
  if (TEST) { const r = await tfetch('/_test/file?meta=1&n=' + encodeURIComponent(name), { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return (await r.json()).etag; }
  const r = await gfetch(GRAPH + enc(fileOf(name)) + '?$select=eTag,size'); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return (await r.json()).eTag;
}
async function loadExtra(name) {
  if (TEST) { const r = await tfetch('/_test/file?n=' + encodeURIComponent(name), { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return { text: await r.text(), etag: r.headers.get('etag') }; }
  const meta = await gfetch(GRAPH + enc(fileOf(name))); if (meta.status === 404) return null; if (!meta.ok) throw err('net ' + meta.status);
  const j = await meta.json(); const url = j['@microsoft.graph.downloadUrl'] || j['@content.downloadUrl'];
  const r = url ? await tfetch(url, { cache: 'no-store' }, BIG) : await gfetch(GRAPH + enc(fileOf(name)) + ':/content'); if (!r.ok) throw err('net ' + r.status);
  return { text: await r.text(), etag: j.eTag };
}
async function saveExtra(name, text) {
  if (TEST) { const r = await tfetch('/_test/file?n=' + encodeURIComponent(name), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text }); if (!r.ok) throw err('net ' + r.status); return (await r.json()).etag; }
  const r = await gfetch(GRAPH + enc(fileOf(name)) + ':/content', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text });
  if (!r.ok) throw err('net ' + r.status); return (await r.json()).eTag;
}
// ---------- โฟลเดอร์คดีใน OneDrive (ไฟล์ปกติ ไม่เข้ารหัส — ภาพกล้อง/ไทม์ไลน์ ใช้ทำรายงานในคอม) ----------
// ฐานของโฟลเดอร์คดี: ปกติ = OneDrive ของตัวเอง · น้องในทีม = โฟลเดอร์ทีมที่โต้แชร์ (drives/<id>/items/<id>) — ตู้ข้อมูลส่วนตัวยังอยู่ OneDrive ตัวเองเสมอ
let BASE = null;
const ROOT = () => BASE ? `https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(BASE.driveId)}/items/${encodeURIComponent(BASE.itemId)}` : 'https://graph.microsoft.com/v1.0/me/drive/root';
const at = p => p ? `${ROOT()}:/${enc(p)}:` : ROOT();
const TD = (p, q = '') => '/_test/drive?p=' + encodeURIComponent(BASE ? [BASE.name, p].filter(Boolean).join('/') : (p || '')) + q;
function setBase(b) { BASE = b && b.driveId && b.itemId ? { driveId: String(b.driveId), itemId: String(b.itemId), name: String(b.name || '') } : null; }
// หาโฟลเดอร์ทีมที่มีคนแชร์ให้ (ชื่อขึ้นต้น "TRACE ทีม") · หรือจากลิงก์แชร์ที่โต้ส่งให้
async function findTeam() {
  if (TEST) { const r = await tfetch('/_test/drive?p=&list=1', { cache: 'no-store' }); const j = r.ok ? await r.json() : []; return j.filter(x => x.folder && /^TRACE ทีม/.test(x.name)).map(x => ({ name: x.name, driveId: 'test', itemId: x.name })); }
  const r = await gfetch('https://graph.microsoft.com/v1.0/me/drive/sharedWithMe?$top=200'); if (!r.ok) throw await gerr(r);
  return ((await r.json()).value || []).map(x => x.remoteItem || x).filter(x => x && x.folder && /^TRACE ทีม/.test(x.name || '')).map(x => ({ name: x.name, driveId: x.parentReference && x.parentReference.driveId, itemId: x.id })).filter(x => x.driveId && x.itemId);
}
async function resolveLink(url) { // ลิงก์แชร์ → โฟลเดอร์ (redeemSharingLink = รับสิทธิ์ถาวร ครั้งต่อไปเปิดตรงด้วยรหัสโฟลเดอร์ได้)
  const id = 'u!' + btoa(unescape(encodeURIComponent(String(url).trim()))).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  const r = await gfetch(`https://graph.microsoft.com/v1.0/shares/${id}/driveItem`, { headers: { prefer: 'redeemSharingLink' } }); if (!r.ok) throw await gerr(r); const x = await r.json();
  if (!x.folder) throw err('notfolder'); return { name: x.name, driveId: x.parentReference && x.parentReference.driveId, itemId: x.id };
}
// อีเมลบัญชี Microsoft ที่ล็อกอินอยู่ (ใช้ในคำขอเข้าทีม → แอดมินแชร์โฟลเดอร์ให้อีเมลนี้)
async function me() {
  if (TEST) return { email: LS.get('tr-test-email') || 'tester@example.com', name: '' };
  const r = await gfetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName'); if (!r.ok) throw err('net ' + r.status);
  const j = await r.json(); return { email: String(j.mail || j.userPrincipalName || '').toLowerCase(), name: j.displayName || '' };
}
// แอดมิน: แชร์โฟลเดอร์ (ใน OneDrive ตัวเอง) ให้อีเมล แบบแก้ไขได้ ไม่ส่งอีเมลแจ้ง · ถอนแชร์
const SELF = p => `https://graph.microsoft.com/v1.0/me/drive/root:/${enc(p)}:`;
async function shareTo(path, email) {
  if (TEST) { const r = await tfetch('/_test/share?p=' + encodeURIComponent(path) + '&e=' + encodeURIComponent(email), { method: 'POST' }); if (!r.ok) throw err('net ' + r.status); return; }
  const r = await gfetch(`${SELF(path)}/invite`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ recipients: [{ email }], roles: ['write'], requireSignIn: true, sendInvitation: false }) });
  if (!r.ok) throw err('share ' + r.status + ' ' + ((await r.json().catch(() => ({}))).error?.code || ''));
  const j = await r.json().catch(() => ({})), p = (j.value || []).find(x => x && x.link && x.link.webUrl); return { link: p ? p.link.webUrl : '' }; // OneDrive ส่วนตัวมักคืนลิงก์มาด้วย → ใส่ในข้อความอนุมัติ
}
// แอดมิน: รหัสโฟลเดอร์ทีมใน OneDrive ตัวเอง → ใส่ในข้อความอนุมัติ ให้น้องเปิดโฟลเดอร์ตรง ๆ
// (Microsoft เลิก "แชร์กับฉัน" (sharedWithMe) หลัง พ.ย. 2569 — น้องค้นหาโฟลเดอร์ที่แชร์ให้เองไม่ได้แล้ว)
async function selfItem(path) {
  if (TEST) { const n = String(path).split('/').pop(); return { name: n, driveId: 'test', itemId: n }; }
  const r = await gfetch(`${SELF(path)}?$select=id,name,parentReference`); if (!r.ok) throw err('net ' + r.status); const x = await r.json();
  return { name: x.name, driveId: x.parentReference && x.parentReference.driveId, itemId: x.id };
}
async function unshare(path, email) {
  if (TEST) { await tfetch('/_test/share?p=' + encodeURIComponent(path) + '&e=' + encodeURIComponent(email), { method: 'DELETE' }); return 1; }
  const r = await gfetch(`${SELF(path)}/permissions`); if (!r.ok) throw err('net ' + r.status); let n = 0;
  const lo = String(email).toLowerCase(), who = p => [p.grantedToV2?.user?.email, p.grantedTo?.user?.email, p.invitation?.email, ...(p.grantedToIdentitiesV2 || []).map(g => g.user?.email)].filter(Boolean).map(s => s.toLowerCase());
  for (const p of (await r.json()).value || []) if (!(p.roles || []).includes('owner') && who(p).includes(lo)) { const d = await gfetch(`${SELF(path)}/permissions/${encodeURIComponent(p.id)}`, { method: 'DELETE' }); if (d.ok || d.status === 404) n++; }
  return n;
}
async function listDir(path) { // → [{ name, folder }] · null = ไม่มีโฟลเดอร์นี้
  if (TEST) { const r = await tfetch(TD(path, '&list=1'), { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return r.json(); }
  const out = []; let url = `${at(path)}/children?$select=name,folder,file,lastModifiedDateTime&$top=999`;
  while (url) { const r = await gfetch(url); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); const j = await r.json(); for (const x of j.value || []) out.push({ name: x.name, folder: !!x.folder, mod: x.lastModifiedDateTime || '' }); url = j['@odata.nextLink'] || ''; }
  return out;
}
async function mkdirs(path, known = '') { // สร้างทีละชั้น (มีแล้วไม่เป็นไร) · known = ส่วนต้นที่รู้ว่ามีอยู่แล้ว
  if (TEST) { const r = await tfetch(TD(path), { method: 'POST' }); if (!r.ok) throw err('net ' + r.status); return; }
  known = known && path.startsWith(known + '/') ? known : '';
  const seg = path.slice(known ? known.length + 1 : 0).split('/').filter(Boolean); let cur = known;
  for (const s of seg) { const r = await gfetch(`${at(cur)}/children`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: s, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }) });
    if (!r.ok && r.status !== 409) throw err('net ' + r.status); cur = cur ? cur + '/' + s : s; }
}
async function putFile(path, blob) { // ทับไฟล์เดิมชื่อเดียวกัน · ไม่เกิน 4 MB
  if (TEST) { const r = await tfetch(TD(path), { method: 'PUT', headers: { 'content-type': blob.type || 'application/octet-stream' }, body: blob }); if (!r.ok) throw err('net ' + r.status); return; }
  const r = await gfetch(`${at(path)}/content`, { method: 'PUT', headers: { 'content-type': blob.type || 'application/octet-stream' }, body: blob }); if (!r.ok) throw err('net ' + r.status);
}
async function getFile(path) {
  if (TEST) { const r = await tfetch(TD(path), { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw err('net ' + r.status); return r.blob(); }
  const m = await gfetch(at(path)); if (m.status === 404) return null; if (!m.ok) throw await gerr(m);
  const u = (await m.json())['@microsoft.graph.downloadUrl']; const r = u ? await tfetch(u, { cache: 'no-store' }, BIG) : await gfetch(`${at(path)}/content`); if (!r.ok) throw err('net ' + r.status); return r.blob();
}
async function renameFile(path, name) {
  if (TEST) { const r = await tfetch(TD(path, '&to=' + encodeURIComponent(name)), { method: 'PATCH' }); if (r.status === 404) return false; if (!r.ok) throw err('net ' + r.status); return true; }
  const r = await gfetch(at(path), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, '@microsoft.graph.conflictBehavior': 'replace' }) }); if (r.status === 404) return false; if (!r.ok) throw err('net ' + r.status); return true;
}
async function delFile(path) {
  if (TEST) { await tfetch(TD(path), { method: 'DELETE' }); return; }
  const r = await gfetch(at(path), { method: 'DELETE' }); if (!r.ok && r.status !== 404) throw err('net ' + r.status);
}
const drive = { listDir, mkdirs, putFile, getFile, renameFile, delFile };
// สำเนาเข้ารหัสในเครื่อง (ใช้ดูตอนไม่มีเน็ต — อ่านอย่างเดียว)
const cache = { get: () => { try { return JSON.parse(LS.get('tr-cache') || 'null'); } catch { return null; } }, set: (text, etag) => LS.set('tr-cache', JSON.stringify({ text, etag, at: new Date().toISOString() })) };

window.TRACE_STORE = { TEST, me, shareTo, unshare, selfItem, setBase, findTeam, resolveLink, teamMode: () => !!LS.get('tr-team'), setTeamMode: on => on ? LS.set('tr-team', '1') : LS.del('tr-team'), login, handleRedirect, signOut, signedIn, head, load, save, cache, headExtra, loadExtra, saveExtra, drive, configured: TEST || !!C.clientId, file: FILE };
})();
