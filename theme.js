/* TRACE — ธีมสว่าง/มืด: โหลดก่อนหน้าเว็บวาด กันจอกระพริบ (ค่าเริ่มต้น = มืด) เก็บแยกแต่ละเครื่อง */
(function () {
  var K = 'tr-theme', H = document.documentElement;
  function cur() { try { return localStorage.getItem(K) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; } }
  function apply(t) {
    H.classList.toggle('dark', t === 'dark'); H.classList.toggle('light', t !== 'dark');
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#050a14' : '#0b1d3a');
    var b = document.getElementById('themeBtn'); if (b) { b.title = t === 'dark' ? 'สลับเป็นแบบสว่าง' : 'สลับเป็นแบบมืด'; b.setAttribute('aria-label', b.title); b.dataset.t = t; }
    document.querySelectorAll('[data-theme-pick]').forEach(function (x) { x.classList.toggle('on', x.dataset.themePick === t); });
  }
  function set(t) { try { localStorage.setItem(K, t); } catch (e) {} apply(t); }
  apply(cur());
  window.TRACE_THEME = { cur: cur, set: set, apply: apply, toggle: function () { set(cur() === 'dark' ? 'light' : 'dark'); } };
  document.addEventListener('click', function (e) {
    var p = e.target.closest && e.target.closest('[data-theme-pick]'); if (p) { set(p.dataset.themePick); return; }
    if (e.target.closest && e.target.closest('#themeBtn')) window.TRACE_THEME.toggle();
  });
  document.addEventListener('DOMContentLoaded', function () { apply(cur()); });
})();