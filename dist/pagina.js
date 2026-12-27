// Se inyecta en cada web: puntero con el mando, menú, pestañas, saltos de 15 s y pánico.
(function () {
  'use strict';
  var B = 'http://127.0.0.1:8099';
  if (window.__navtv || !/^https?:$/.test(location.protocol) || location.origin === B || location.origin === 'http://127.0.0.1:8081') return;
  try { Object.defineProperty(window, '__navtv', { value: 1 }); } catch (e) { return; }
  var TOP = window.top === window, K = { L: 37, U: 38, R: 39, D: 40, OK: 13, BACK: 10009, CHUP: 427, CHDN: 428, RED: 403, GREEN: 404, YEL: 405, BLUE: 406, PLAY: 415, PAUSE: 19, PP: 10252, STOP: 413, RW: 412, FF: 417, PREV: 10232, NEXT: 10233 };
  var _fetch = window.fetch && window.fetch.bind(window);

  function video() { // el vídeo visible más grande
    var m = null, a = 0; [].forEach.call(document.querySelectorAll('video'), function (v) {
      var r = v.getBoundingClientRect(), s = r.width * r.height; if (s > a && (v.currentSrc || v.src || v.srcObject)) { a = s; m = v; }
    }); return m;
  }
  function marco() { // si no hay vídeo propio, el iframe más grande (reproductores incrustados)
    var m = null, a = 90000; [].forEach.call(document.querySelectorAll('iframe'), function (f) { var r = f.getBoundingClientRect(), s = r.width * r.height; if (s > a) { a = s; m = f; } }); return m;
  }
  function hora(s) { s = Math.floor(s || 0); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  function accion(c, arg) { // órdenes de vídeo; se reenvían al reproductor incrustado si hace falta
    var v = video();
    if (v) {
      if (c === 'seek') { var t = v.currentTime + arg; if (isFinite(v.duration)) t = Math.min(t, v.duration - 0.5); v.currentTime = Math.max(0, t); return { txt: (arg > 0 ? '+' : '−') + Math.abs(arg) + ' s · ' + hora(v.currentTime) }; }
      if (c === 'pp') { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); return { txt: v.paused ? 'Pausa' : 'Reproduciendo' }; }
      if (c === 'stop') { v.pause(); return { txt: 'Pausa' }; }
      if (c === 'fill') { v.style.setProperty('position', 'fixed', 'important'); v.style.setProperty('inset', '0', 'important'); v.style.setProperty('width', '100%', 'important'); v.style.setProperty('height', '100%', 'important'); v.style.setProperty('z-index', '2147483646', 'important'); v.style.setProperty('background', '#000'); return {}; }
    }
    var f = marco(); if (f && f.contentWindow) { f.contentWindow.postMessage({ __navtv: c, a: arg }, '*'); return {}; }
    return null;
  }
  function pulsar(el, x, y) {
    var o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, detail: 1 };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(function (t) { el.dispatchEvent(/^p/.test(t) ? new PointerEvent(t, Object.assign({ pointerId: 1, pointerType: 'mouse', isPrimary: true }, o)) : new MouseEvent(t, o)); });
    var ed = el.closest && el.closest('input,textarea,select,[contenteditable=""],[contenteditable=true]'); if (ed) ed.focus();
    if (el.click) el.click(); else el.dispatchEvent(new MouseEvent('click', o));
  }
  function editable(e) { return e && (/^(TEXTAREA|SELECT)$/.test(e.tagName) || (e.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range|image|reset|file|color)$/i.test(e.type)) || e.isContentEditable); }

  if (!TOP) { // dentro de un reproductor incrustado
    window.addEventListener('message', function (e) {
      var d = e.data; if (!d || !d.__navtv || e.source !== window.parent) return; e.stopImmediatePropagation();
      if (d.__navtv === 'click') { if (!video()) return; var el = document.elementFromPoint(d.x, d.y); if (el) pulsar(el, d.x, d.y); return; } // solo en reproductores
      if (/^(seek|pp|stop|fill)$/.test(d.__navtv)) accion(d.__navtv, d.__navtv === 'seek' ? (d.a < 0 ? -15 : 15) : 0);
    });
    window.addEventListener('keydown', function (e) {
      if (/^(427|428|403|406|10009)$/.test(e.keyCode)) { e.preventDefault(); e.stopImmediatePropagation(); if (editable(document.activeElement)) document.activeElement.blur(); window.top.postMessage({ __navtvKey: e.keyCode }, '*'); }
    }, true);
    return;
  }

  function vt() { var v = video(); return v && isFinite(v.duration) && v.duration > 60 ? Math.floor(v.currentTime) : 0; }
  function info() { return { u: location.href.slice(0, 7900), ti: document.title, y: Math.round(window.scrollY), t: vt() }; }
  function ir(c, x) { var d = Object.assign(info(), x || {}, { c: c }); saliendo = true; location.href = B + '/go?' + Object.keys(d).map(function (k) { return k + '=' + encodeURIComponent(d[k]); }).join('&'); }
  function avisar(c, x) { // Falla si la web prohíbe conexiones (CSP)
    if (!_fetch) return Promise.reject(); return _fetch(B + '/ev', { method: 'POST', body: JSON.stringify(Object.assign(info(), x || {}, { c: c })), credentials: 'omit', keepalive: true }).then(function (r) { return r.json(); });
  }
  var saliendo = false, raiz, sh, cur, toastEl, menuEl, x = innerWidth / 2, y = innerHeight / 2, sel = 0, items = [], toastT, idleT, pantalla = false;

  function montar() {
    if (raiz && raiz.isConnected) return; if (!document.documentElement) return;
    raiz = document.createElement('div'); raiz.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
    sh = raiz.attachShadow({ mode: 'closed' });
    var st = document.createElement('div'); sh.appendChild(st);
    function caja(css) { var d = document.createElement('div'); d.style.cssText = css; st.appendChild(d); return d; }
    cur = caja('position:absolute;width:28px;height:28px;margin:-14px;border-radius:50%;border:4px solid #fff;box-sizing:border-box;box-shadow:0 0 0 3px #111,inset 0 0 0 2px #111');
    toastEl = caja('position:absolute;left:50%;bottom:70px;transform:translateX(-50%);background:#14171c;color:#fff;font:28px sans-serif;padding:16px 28px;border-radius:12px;display:none');
    menuEl = caja('position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:760px;background:#1c2027;color:#e8eaed;font:28px sans-serif;border-radius:16px;padding:16px;display:none;box-shadow:0 0 0 2px #59616e');
    document.documentElement.appendChild(raiz); mover(0, 0);
  }
  function enCapa() { montar(); var f = document.fullscreenElement, p = f && !/^(VIDEO|IFRAME)$/.test(f.tagName) ? f : document.documentElement; if (raiz && raiz.parentNode !== p) p.appendChild(raiz); }
  function toast(t) { enCapa(); if (!toastEl) return; toastEl.textContent = t; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.style.display = 'none'; }, 1800); }
  function mover(dx, dy) {
    var W = innerWidth, H = innerHeight, nx = x + dx, ny = y + dy;
    if (ny < 10 || ny > H - 10) desplazar(0, ny < 10 ? -120 : 120); if (nx < 10 || nx > W - 10) desplazar(nx < 10 ? -120 : 120, 0);
    x = Math.max(10, Math.min(W - 10, nx)); y = Math.max(10, Math.min(H - 10, ny));
    if (!cur) return; cur.style.left = x + 'px'; cur.style.top = y + 'px'; cur.style.display = 'block';
    clearTimeout(idleT); idleT = setTimeout(function () { cur.style.display = 'none'; }, 6000);
    var el = document.elementFromPoint(x, y); if (el) ['mouseover', 'mousemove'].forEach(function (t) { el.dispatchEvent(new MouseEvent(t, { bubbles: true, clientX: x, clientY: y, view: window })); });
  }
  function desplazar(dx, dy) { // desplaza el panel que hay bajo el puntero o, si no, la página
    var e = document.elementFromPoint(x, y);
    while (e && e !== document.body && e !== document.documentElement) { var o = getComputedStyle(e); if (dy && /auto|scroll/.test(o.overflowY) && e.scrollHeight > e.clientHeight + 4) { var a = e.scrollTop; e.scrollTop += dy; if (e.scrollTop !== a) return; } e = e.parentElement; }
    window.scrollBy({ left: dx, top: dy, behavior: 'instant' });
  }
  function enlace() { var e = document.elementFromPoint(x, y), a = e && e.closest && e.closest('a[href]'); return a && /^https?:/.test(a.href) ? a : null; }
  function click() {
    var el = document.elementFromPoint(x, y); if (!el) return;
    if (el.tagName === 'IFRAME') { var r = el.getBoundingClientRect(); el.contentWindow.postMessage({ __navtv: 'click', x: x - r.left, y: y - r.top }, '*'); return; }
    pulsar(el, x, y);
  }
  function nueva(u, t, bg) {
    if (!bg) return ir('new', { n: u, nt: t, bg: 0 });
    avisar('new', { n: u, nt: t }).then(function (r) { toast(r.ok ? 'Abierta en otra pestaña' : 'No se pudo abrir'); }, function () { ir('new', { n: u, nt: t, bg: 1 }); });
  }
  function completa() {
    if (document.fullscreenElement || pantalla) { pantalla = false; if (document.fullscreenElement) document.exitFullscreen(); return; }
    var v = video(), f = v ? null : marco(), e = v || f; if (!e) return toast('No veo ningún vídeo');
    if (f) f.contentWindow.postMessage({ __navtv: 'fill' }, '*');
    pantalla = true; var p = e.requestFullscreen && e.requestFullscreen(); if (p && p.catch) p.catch(function () { toast('Modo vídeo: ◀ ▶ saltan 15 s'); });
    cur.style.display = 'none'; clearTimeout(idleT);
  }
  document.addEventListener('fullscreenchange', function () { pantalla = !!document.fullscreenElement; });

  function menu() {
    enCapa(); var a = enlace(), v = video(), el = document.elementFromPoint(x, y), src = el && /^(IMG|VIDEO|AUDIO)$/.test(el.tagName) ? (el.currentSrc || el.src) : (v && v.currentSrc);
    items = [];
    if (a) { var t = (a.textContent || '').trim(), n = a.href;
      items.push(['Abrir enlace en pestaña nueva', function () { nueva(n, t, true); }], ['Abrir en pestaña nueva e ir a ella', function () { nueva(n, t, false); }], ['Guardar enlace en USB', function () { ir('save', { n: n }); }]); }
    if (src && /^https?:/.test(src)) items.push([(el && el.tagName === 'IMG' ? 'Guardar imagen' : 'Guardar vídeo') + ' en USB', function () { ir('save', { n: src }); }]);
    if (v || marco()) items.push(['Vídeo a pantalla completa', completa]);
    items.push(['Ver pestañas e inicio', function () { ir('home'); }], ['Añadir a favoritos', function () { avisar('fav').then(function (r) { toast(r.ok ? 'Añadida a favoritos' : 'En incógnito no se guardan favoritos'); }, function () { ir('fav'); }); }], ['Volver atrás', function () { history.back(); }], ['Recargar', function () { location.reload(); }]);
    sel = 0; pintar(); menuEl.style.display = 'block';
  }
  function pintar() { menuEl.textContent = ''; items.forEach(function (it, i) { var d = document.createElement('div'); d.textContent = it[0]; d.style.cssText = 'padding:16px 20px;border-radius:10px;' + (i === sel ? 'background:#8ab4f8;color:#10131a' : ''); menuEl.appendChild(d); }); }
  function abierto() { return menuEl && menuEl.style.display === 'block'; }
  function cerrar() { menuEl.style.display = 'none'; }

  var hechoT = 0;
  function hecho() { // «Hecho» del teclado: envía el buscador de la web o, si no, suelta el campo
    var a = document.activeElement; if (!editable(a) || Date.now() - hechoT < 500) return; hechoT = Date.now();
    var f = a.form, n = f ? f.querySelectorAll('input[type=text],input[type=search],input[type=email],input[type=password],input[type=tel],input:not([type])').length : 0;
    if (a.tagName === 'INPUT' && a.value && a.type !== 'password' && (a.type === 'search' || n === 1)) {
      var o = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }, ev = new KeyboardEvent('keydown', o); propio = true;
      try { if (a.dispatchEvent(ev) && f && f.requestSubmit) f.requestSubmit(); } finally { propio = false; }
    }
    a.blur();
  }
  var propio = false, hold = {}, okT = null, okLargo = false, okBajo = false;
  function tecla(k, e) {
    if (k === K.CHDN || k === K.RED) { if (!saliendo) { try { var v = video(); if (v) v.pause(); } catch (x) {} document.documentElement.style.setProperty('visibility', 'hidden', 'important'); ir('panic'); } return true; }
    if (k === K.CHUP || k === K.BLUE) { if (!saliendo) ir('home'); return true; }
    if (abierto()) {
      if (k === K.U || k === K.D) { sel = (sel + (k === K.D ? 1 : items.length - 1)) % items.length; pintar(); return true; }
      if (k === K.OK) { if (!e || !e.repeat) okBajo = 'menu'; return true; }
      if (k === K.BACK) { cerrar(); return true; } return true;
    }
    var r;
    if (k === K.PP || k === K.PLAY || k === K.PAUSE) { r = accion('pp'); if (r && r.txt) toast(r.txt); return true; }
    if (k === K.STOP) { accion('stop'); return true; }
    if (k === K.FF || k === K.NEXT || k === K.RW || k === K.PREV) { r = accion('seek', k === K.FF || k === K.NEXT ? 15 : -15); toast(r && r.txt || (r ? '15 s' : 'No veo ningún vídeo')); return true; }
    if (k === K.YEL) { completa(); return true; }
    if (k === K.GREEN) { var a = enlace(); if (a) nueva(a.href, (a.textContent || '').trim(), true); else toast('Pon el puntero sobre un enlace'); return true; }
    if (k === K.BACK) { if (editable(document.activeElement)) document.activeElement.blur(); else if (pantalla) completa(); else if (history.length > 1) history.back(); else ir('home'); return true; }
    if (editable(document.activeElement)) return false;
    if (pantalla) {
      if (k === K.L || k === K.R) { r = accion('seek', k === K.R ? 15 : -15); if (r && r.txt) toast(r.txt); return true; }
      if (k === K.OK) { if (!e || !e.repeat) { r = accion('pp'); if (r && r.txt) toast(r.txt); } return true; }
      return k === K.U || k === K.D;
    }
    if (k >= 37 && k <= 40) {
      var n = hold[k] = (hold[k] || 0) + 1, p = Math.min(14 + n * 5, 70); montar();
      mover(k === K.L ? -p : k === K.R ? p : 0, k === K.U ? -p : k === K.D ? p : 0); return true;
    }
    if (k === K.OK) { if (!okBajo) { okBajo = true; okLargo = false; okT = setTimeout(function () { okLargo = true; menu(); }, 600); } return true; }
    return false;
  }
  window.addEventListener('keydown', function (e) { if (propio) return; montar(); if (e.keyCode === 65376) { hecho(); return; } if (tecla(e.keyCode, e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  window.addEventListener('keyup', function (e) {
    hold[e.keyCode] = 0; if (e.keyCode === 65376) return hecho();
    if (e.keyCode !== K.OK || !okBajo) return; e.preventDefault(); e.stopImmediatePropagation(); clearTimeout(okT);
    var era = okBajo; okBajo = false; if (era === 'menu') { var it = items[sel]; cerrar(); it[1](); } else if (!okLargo) click();
  }, true);
  window.addEventListener('message', function (e) { var k = e.data && e.data.__navtvKey; if (k) e.stopImmediatePropagation(); if (k && /^(427|428|403|406|10009)$/.test(k)) tecla(k); });

  // Enlaces que piden ventana nueva → pestaña. Las ventanas emergentes de otras webs se bloquean.
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[target]'); if (!a || e.defaultPrevented || !/^https?:/.test(a.href) || /^_(self|top|parent)$/i.test(a.target)) return; e.preventDefault(); nueva(a.href, (a.textContent || '').trim(), true); });
  window.open = function (u) { try { var n = new URL(u, location.href); if (n.origin === location.origin) nueva(n.href, '', true); else toast('Ventana emergente bloqueada: ' + n.hostname); } catch (x) {} return null; };

  function listo() {
    montar(); var u0 = location.href;
    avisar('resume').then(function (r) {
      if (r.y > 0 && !location.hash) { var n = 0, i = setInterval(function () { if (window.scrollY < 5) window.scrollTo(0, r.y); if (window.scrollY > 5 || ++n > 10) clearInterval(i); }, 400); }
      if (r.t > 5) { var m = 0, j = setInterval(function () { var v = video(); if (v && v.readyState > 0) { if (v.currentTime < r.t - 5) v.currentTime = r.t; clearInterval(j); } if (++m > 40) clearInterval(j); }, 500); }
    }).catch(function () {}).then(function () {
      var ult = ''; function rep() { if (saliendo || document.hidden) return; var s = JSON.stringify(info()); if (s !== ult) { ult = s; avisar('at').catch(function () {}); } }
      setTimeout(rep, u0 === location.href ? 1200 : 0); setInterval(rep, 5000);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', listo); else listo();
})();
