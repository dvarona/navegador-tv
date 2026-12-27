'use strict';
// Servicio local de la tele. Guarda pestañas, historial y favoritos.
// Las webs solo pueden AVISAR de dónde están; nunca leer los datos (se comprueba Origin y Host).
var http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto'), url = require('url');
var ENV = (typeof process !== 'undefined' && process.env) || {};
var PORT = 8099, HOST = '127.0.0.1:' + PORT, HOME = 'http://' + HOST;
var FILE = ENV.NAV_FILE || '/home/owner/share/navegador-tv.json';
var USB_ROOTS = ENV.NAV_USB ? [ENV.NAV_USB] : ['/opt/media', '/opt/storage', '/media', '/run/media'];
var INICIO = "<!DOCTYPE html><html lang=\"es\"><meta charset=\"utf-8\"><title>Inicio</title><style>\n*{box-sizing:border-box}body{margin:0;background:#14171c;color:#e8eaed;font:28px/1.35 sans-serif;padding:48px 72px;height:100vh;overflow:hidden;display:flex;flex-direction:column;gap:28px}\nbody.incognito,body.hidden{background:#1d1a24}header{display:flex;gap:16px}input{flex:1;min-width:0;font:inherit;color:inherit;background:#2a2f38;border:0;border-radius:12px;padding:18px 24px}\nbutton{font:inherit;color:inherit;background:#2a2f38;border:0;border-radius:12px;padding:18px 24px;text-align:left}button.on{background:#3c4452}:focus{outline:5px solid #8ab4f8;outline-offset:3px}\nnav{display:flex;gap:14px}main{overflow:auto;flex:1;padding:8px;display:flex;flex-direction:column;gap:14px}.f{display:flex;gap:14px}.f>:first-child{flex:1;min-width:0}\nbutton b,button small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}small{font-size:21px;color:#a9b0bb}p{margin:8px 0;color:#b9bfc9}footer{font-size:22px;color:#a9b0bb}\n#dlg{position:fixed;inset:0;background:#000b;display:none;place-items:center}#dlg.v{display:grid}#dlg>div{background:#1c2027;border-radius:18px;padding:36px;width:900px;display:flex;flex-direction:column;gap:18px}\n</style><body><header><input id=\"q\" placeholder=\"Busca o escribe una dirección\" autocomplete=\"off\"><button id=\"ir\">Ir</button></header>\n<nav id=\"nav\"></nav><main id=\"m\"></main><footer>CH ▲▼ cambia de pestaña · mantén CH: inicio normal · sube el puntero arriba del todo: barra · mantén OK: opciones<span id=\"d\" style=\"float:right\"></span></footer><div id=\"dlg\"><div id=\"dc\"></div></div>\n<script>\nvar $ = function (i) { return document.getElementById(i); }, st, sec = 'tabs', azul = 0, azulT;\nfunction api(f, d) { return fetch('/api/' + f, { method: 'POST', body: JSON.stringify(d || {}) }).then(function (r) { return r.json(); }); }\nfunction el(t, x, f, s) { var e = document.createElement(t); if (s) { var b = document.createElement('b'), m = document.createElement('small'); b.textContent = x; m.textContent = s; e.append(b, m); } else e.textContent = x; if (f) e.onclick = f; return e; }\nfunction ve(r) { if (r.go) location.href = r.go; }\nfunction set(r) { if (r.mode) { st = r; pinta(); } }\nfunction abrir(t) { t = t.trim(); if (!t) return; var u = /^https?:\\/\\//i.test(t) ? t : /^[^\\s]+\\.[a-z]{2,}([\\/:?#].*)?$/i.test(t) ? 'https://' + t : 'https://www.google.com/search?q=' + encodeURIComponent(t); api('open', { url: u, same: misma }).then(ve); }\nvar misma = false, canalT = 0, pulsar = 'no';\n// Pulsar el botón de canal: Samsung lo envía como lista de canales o guía. Si la tele deja registrarlo, sirve de pánico.\ntry { if (window.tizen && tizen.tvinputdevice) ['ChannelList', 'Guide'].forEach(function (n) { try { tizen.tvinputdevice.registerKey(n); pulsar = 'sí'; } catch (e) {} }); } catch (e) {}\nfunction diag() { var i = st.iny, a = i.estado === 'activo'; $('d').textContent = 'v' + i.v + ' · mando en webs: ' + (a ? 'listo' : i.estado + ' (' + i.puertos + (i.error ? ', ' + i.error : '') + ')') + ' · salvapantallas en vídeo: ' + i.salva + ' · pulsar canal: ' + pulsar + ' · motor ' + ((/Chrom\\w*\\/(\\d+)/.exec(navigator.userAgent) || /(\\d{2,3})\\.0\\.\\d+/.exec(navigator.userAgent) || [])[1] || '?'); }\nfunction pinta() {\n  diag();\n  document.body.className = st.mode; var n = $('nav'), m = $('m'); n.textContent = m.textContent = '';\n  var S = [['tabs', 'Pestañas (' + st.tabs.length + ')']]; if (st.mode !== 'incognito') S.push(['favs', 'Favoritos'], ['hist', 'Historial']); S.push(['usb', 'Descargas']);\n  if (!S.some(function (s) { return s[0] === sec; })) sec = 'tabs';\n  S.forEach(function (s) { var b = el('button', s[1], function () { sec = s[0]; pinta(); $('nav').querySelector('.on').focus(); }); if (sec === s[0]) b.className = 'on'; n.append(b); });\n  if (st.mode === 'normal') n.append(el('button', 'Incógnito', function () { api('mode', { mode: 'incognito' }).then(set).then(foco); }));\n  else { n.append(el('button', st.mode === 'hidden' ? 'Cerrar perfil' : 'Salir de incógnito', function () { api('mode', { mode: st.mode === 'hidden' ? 'incognito' : 'normal' }).then(set).then(foco); }));\n    if (st.mode === 'incognito') n.append(el('button', 'Borrar esta sesión', function () { api('endincognito').then(set).then(foco); })); }\n  function fila(t, s, f, qt, q) { var d = document.createElement('div'); d.className = 'f'; d.append(el('button', t, f, s)); if (q) d.append(el('button', qt, q)); m.append(d); }\n  if (sec === 'tabs') { if (!st.tabs.length) m.append(el('p', st.mode === 'incognito' ? 'Modo incógnito: no se guarda el historial.' : 'No hay pestañas abiertas.'));\n    st.tabs.slice().reverse().forEach(function (t) { fila((t.id === st.active ? '● ' : '') + t.title, t.url, function () { api('tab', { id: t.id }).then(ve); }, 'Cerrar', function () { api('close', { id: t.id }).then(set).then(foco); }); });\n    if (st.tabs.length > 1) m.append(el('button', 'Cerrar todas', function () { api('close', { all: 1 }).then(set).then(foco); })); }\n  if (sec === 'favs') { if (!st.favs.length) m.append(el('p', 'Para añadir uno, mantén OK dentro de una web y elige «Añadir a favoritos».')); st.favs.forEach(function (f) { fila(f.title, f.url, function () { api('open', { url: f.url }).then(ve); }, 'Quitar', function () { api('unfav', { url: f.url }).then(set).then(foco); }); }); }\n  if (sec === 'hist') { if (st.history.length) m.append(el('button', 'Borrar historial', function () { api('clear').then(set).then(foco); })); else m.append(el('p', 'Historial vacío.')); st.history.forEach(function (h) { fila(h.title, new Date(h.at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) + ' · ' + h.url, function () { api('open', { url: h.url }).then(ve); }); }); }\n  if (sec === 'usb') { if (!st.downloads.length) m.append(el('p', 'Sin descargas. Mantén OK sobre un enlace, una imagen o un vídeo y elige «Guardar en USB».')); st.downloads.forEach(function (d) { m.append(el('button', d.name, null, d.state === 'bajando' ? 'Bajando ' + (d.total ? Math.round(d.got / d.total * 100) + ' %' : Math.round(d.got / 1e6) + ' MB') : d.state)); }); }\n}\nvar hT = 0;\nfunction hecho(a) { if (Date.now() - hT < 500) return; hT = Date.now(); if (a === $('q')) { if (a.value.trim()) abrir(a.value); else foco(); return; } var l = [].slice.call($('dc').querySelectorAll('input')), n = l[l.indexOf(a) + 1]; if (n && !n.value) n.focus(); else { var b = $('dc').querySelector('button'); if (b) b.focus(); } }\nfunction foco() { var e = $('nav').querySelector('.on'); if (e) e.focus(); }\nfunction dlg() { $('dc').textContent = ''; [].forEach.call(arguments, function (e) { $('dc').append(e); }); $('dlg').className = 'v'; var f = $('dc').querySelector('input,button'); if (f) f.focus(); }\nfunction cierra() { $('dlg').className = ''; foco(); }\nfunction clave() {\n  var a = document.createElement('input'), b = document.createElement('input'), e = el('p', ''); a.type = b.type = 'password'; a.placeholder = 'Contraseña'; b.placeholder = 'Repite la contraseña';\n  var ok = el('button', 'Entrar', function () { api('unlock', { pass: a.value, pass2: b.value }).then(function (r) { if (r.error) e.textContent = r.error; else { $('dlg').className = ''; sec = 'tabs'; set(r); foco(); } }); }), no = el('button', 'Cancelar', cierra);\n  if (st.vault) dlg(a, e, ok, no); else dlg(el('p', 'Crea la contraseña. Si la olvidas, no se puede recuperar.'), a, b, e, ok, no);\n}\nfunction nom(u) { var n = u.split(/[?#]/)[0].split('/').pop() || u; try { return decodeURIComponent(n); } catch (e) { return n; } }\nfunction aUsb(u, bl) {\n  api('usb').then(function (r) {\n    var l = [el('p', 'Guardar en USB:'), el('p', (bl ? r.nombre || 'archivo' : nom(u)).slice(0, 80))];\n    r.usb.forEach(function (x) { l.push(x.ok ? el('button', x.name, function () { api('download', { url: u, blob: bl, path: x.path }).then(function (r) { if (r.error) return dlg(el('p', r.error), el('button', 'Cerrar', cierra)); $('dlg').className = ''; sec = 'usb'; set(r); foco(); }); }) : el('p', x.name + ': la tele no deja escribir (' + x.error + ')')); });\n    if (!r.usb.length) l.push(el('p', 'No encuentro ningún USB.')); l.push(el('button', 'Cancelar', cierra)); dlg.apply(null, l);\n  });\n}\nfunction mueve(k) {\n  var a = document.activeElement, r = a.getBoundingClientRect(), base = $('dlg').className ? $('dlg') : document.body, best, bd = 1e9;\n  if (a === document.body) return foco();\n  base.querySelectorAll('button,input').forEach(function (e) {\n    if (e === a) return; var q = e.getBoundingClientRect(), v = k === 38 || k === 40, d = k === 37 ? r.left - q.right : k === 39 ? q.left - r.right : k === 38 ? r.top - q.bottom : q.top - r.bottom;\n    if (d < -4) return; var s = v ? Math.max(0, q.left - r.right, r.left - q.right) + Math.abs(q.left - r.left) * .1 : Math.max(0, q.top - r.bottom, r.top - q.bottom) * 20, t = d + s; if (t < bd) { bd = t; best = e; } });\n  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }\n}\ndocument.addEventListener('keydown', function (e) {\n  var k = e.keyCode, ae = document.activeElement, inp = ae.tagName === 'INPUT';\n  if (k === 65376 && inp) { e.preventDefault(); hecho(ae); return; } // «Hecho» del teclado de la tele\n  if (k === 65385) return;\n  if (k === 403 || k === 10073 || k === 458) { e.preventDefault(); location.replace('/go?c=panic'); return; }\n  if ((k === 427 || k === 428) && !canalT) canalT = setTimeout(function () { location.replace('/go?c=panic'); }, 700);\n  if (k === 428 || (k === 427 && e.repeat)) { e.preventDefault(); return; }\n  if (k === 406 || k === 427) { e.preventDefault(); if (st && st.mode === 'incognito' && !$('dlg').className) { clearTimeout(azulT); azulT = setTimeout(function () { azul = 0; }, 1500); if (++azul >= 3) { azul = 0; clave(); } } return; }\n  if (k === 10009) { e.preventDefault(); if ($('dlg').className) cierra(); else if (inp) foco(); return; } // nunca vuelve a la página anterior\n  if (k === 13 && inp) { e.preventDefault(); if (document.activeElement === $('q')) abrir($('q').value); else mueve(40); return; }\n  if (k >= 37 && k <= 40 && !(inp && (k === 37 || k === 39) && ae.value && !(k === 39 && ae.selectionEnd === ae.value.length))) { e.preventDefault(); mueve(k); }\n});\n$('ir').onclick = function () { abrir($('q').value); };\nvar h = /^#usb=(.+)/.exec(location.hash); var hs = location.hash; if (hs) history.replaceState(null, '', '/');\napi('state').then(function (r) { set(r); foco(); if (hs === '#dir' || hs === '#nueva') { var q = $('q'), a = r.tabs.filter(function (t) { return t.id === r.active; })[0]; if (hs === '#dir' && a) { misma = true; q.value = a.url; } q.focus(); q.select(); } var hb = /^#blob=(\\w+)$/.exec(hs); if (hb) aUsb('', hb[1]); if (h) aUsb(decodeURIComponent(h[1])); });\ndocument.addEventListener('keyup', function (e) { if (e.keyCode === 427 || e.keyCode === 428) { clearTimeout(canalT); canalT = 0; } if (e.keyCode === 65376 && document.activeElement.tagName === 'INPUT') hecho(document.activeElement); });\nsetInterval(function () { if (st && st.iny.estado !== 'activo') api('state').then(function (r) { st.iny = r.iny; diag(); }); }, 2000);\nsetInterval(function () { if (sec === 'usb' && !$('dlg').className) api('state').then(function (r) { var a = document.activeElement, i = [].indexOf.call(document.querySelectorAll('button,input'), a); set(r); var l = document.querySelectorAll('button,input'); if (l[i]) l[i].focus(); }); }, 1500);\nwindow.addEventListener('hashchange', function () { location.reload(); });\n// En el inicio el salvapantallas funciona como siempre\napi('state').then(function (r) { if (r.iny.salva === 'sin usar') return; var f = document.createElement('iframe'); f.src = '/despierta?normal'; f.style.display = 'none'; document.body.append(f); });\nwindow.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });\n</script></body></html>\n", VERSION = "0.1.4";

function vacio() { return { tabs: [], active: null, history: [], favs: [] }; }
var disk = { normal: vacio(), vault: null };
try { var leido = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (leido && leido.normal) disk = leido; } catch (e) {}
var mode = 'normal', incog = vacio(), hidden = null, key = null, salt = null, fallos = 0, esperaHasta = 0;
var downloads = [], lastId = Date.now();

function S() { return mode === 'hidden' ? hidden : mode === 'incognito' ? incog : disk.normal; }
function id() { return String(++lastId); }
function web(u) { return typeof u === 'string' && u.length < 8000 && /^https?:\/\//i.test(u) && u.indexOf(HOME) !== 0 && u.indexOf('http://127.0.0.1:8081') !== 0; }
function origen(u) { var p = url.parse(u); return p.protocol + '//' + p.host; }

function cifrar() {
  if (!key || !hidden) return;
  var iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  var d = Buffer.concat([c.update(JSON.stringify(hidden), 'utf8'), c.final()]);
  disk.vault = { s: salt.toString('base64'), i: iv.toString('base64'), t: c.getAuthTag().toString('base64'), d: d.toString('base64') };
}
function abrir(clave) {
  var v = disk.vault;
  if (!v) { salt = crypto.randomBytes(16); key = crypto.scryptSync(clave, salt, 32); hidden = vacio(); return true; }
  var s = Buffer.from(v.s, 'base64'), k = crypto.scryptSync(clave, s, 32);
  try {
    var c = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(v.i, 'base64'));
    c.setAuthTag(Buffer.from(v.t, 'base64'));
    var txt = Buffer.concat([c.update(Buffer.from(v.d, 'base64')), c.final()]).toString('utf8');
    hidden = JSON.parse(txt); salt = s; key = k; return true;
  } catch (e) { return false; }
}
var timer = null;
function guardar(ya) {
  if (!ya) { if (!timer) timer = setTimeout(function () { guardar(true); }, 1500); return; }
  clearTimeout(timer); timer = null; cifrar();
  try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(disk), { mode: 384 }); fs.renameSync(FILE + '.tmp', FILE); }
  catch (e) { console.log('No se pudo guardar: ' + e.message); }
}
function bloquear() { guardar(true); hidden = null; key = null; salt = null; }
function salir() { bloquear(); mode = 'normal'; }

function activa() { var s = S(); return s.tabs.filter(function (t) { return t.id === s.active; })[0]; }
function nueva(u, titulo, activar) {
  var s = S(); if (!web(u) || s.tabs.length >= 200) return null;
  var t = { id: id(), url: u, title: String(titulo || u).slice(0, 200), y: 0, t: 0 };
  s.tabs.push(t); if (activar) s.active = t.id; guardar(); return t;
}
function estado(d) { // la página activa informa de su dirección, título, desplazamiento y minuto del vídeo
  if (!web(d.u)) return;
  var t = activa(); if (!t) t = nueva(d.u, d.ti, true); if (!t) return;
  var cambia = t.url !== d.u;
  t.url = d.u; if (d.ti) t.title = String(d.ti).slice(0, 200); else if (cambia) t.title = d.u;
  t.y = Math.max(0, +d.y || 0); t.t = Math.max(0, +d.t || 0);
  if (mode !== 'incognito') {
    var h = S().history;
    if (h[0] && h[0].url === t.url) h[0].title = t.title;
    else { h.unshift({ url: t.url, title: t.title, at: Date.now() }); if (h.length > 2000) h.length = 2000; }
  }
  guardar();
}
function fav(u, ti) {
  if (mode === 'incognito' || !web(u)) return;
  var f = S().favs; if (!f.some(function (x) { return x.url === u; })) f.unshift({ url: u, title: String(ti || u).slice(0, 200) });
  guardar();
}

// ---- USB ----
function usbs() {
  var out = [];
  USB_ROOTS.forEach(function (r) {
    try {
      fs.readdirSync(r).forEach(function (n) {
        var p = path.join(r, n);
        if (r === '/opt/media' && !/usb|sd|removable/i.test(n)) return;
        try {
          if (!fs.statSync(p).isDirectory()) return;
          var prueba = path.join(p, '.nav-prueba'); fs.writeFileSync(prueba, ''); fs.unlinkSync(prueba);
          out.push({ path: p, name: n, ok: true });
        } catch (e) { out.push({ path: p, name: n, ok: false, error: e.code || e.message }); }
      });
    } catch (e) {}
  });
  return out;
}
function nombre(u, cd) {
  var m = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(cd || '') || /filename="?([^";]+)/i.exec(cd || ''), n = m ? m[1] : (url.parse(u).pathname || '').split('/').pop();
  try { n = decodeURIComponent(n); } catch (e) {}
  n = n.replace(/[\\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').slice(-120);
  return n || 'descarga';
}
function libre(dir, d) { // nombre que no pise otro archivo
  var ext = path.extname(d.name), base = d.name.slice(0, d.name.length - ext.length), dest = path.join(dir, d.name), i = 1;
  while (fs.existsSync(dest)) { d.name = base + ' (' + (i++) + ')' + ext; dest = path.join(dir, d.name); }
  return dest;
}
// Archivos que la web genera en la propia página (blob): se guardan aquí hasta que se elige el USB
var TMP = FILE + '.blob', blob = null;
function guardaBlob(dir) {
  var d = { id: id(), name: blob.name, got: blob.size, total: blob.size, state: 'bajando', mode: mode }, dest = libre(dir, d); downloads.unshift(d); blob = null;
  var w = fs.createWriteStream(dest + '.parte'), mal = function (e) { d.state = 'error: ' + (e.code || e.message); try { fs.unlinkSync(dest + '.parte'); } catch (x) {} };
  w.on('error', mal); w.on('finish', function () { try { fs.renameSync(dest + '.parte', dest); fs.unlinkSync(TMP); d.state = 'guardado'; } catch (e) { mal(e); } });
  fs.createReadStream(TMP).on('error', mal).pipe(w);
}
function descargar(u, dir) {
  var d = { id: id(), name: nombre(u), got: 0, total: 0, state: 'bajando', mode: mode };
  downloads.unshift(d);
  var fin = function (m) { if (d.state === 'bajando') d.state = m; };
  var pen = pendiente && pendiente.url === u ? pendiente : null, a0 = activa(), ref = pen && pen.ref || (a0 && a0.url); pendiente = null; if (pen && pen.cd) d.name = nombre(u, pen.cd);
  (function pedir(dirUrl, saltos) { cookies(dirUrl, function (ck) {
    if (saltos > 6) return fin('error: demasiadas redirecciones');
    var o = url.parse(dirUrl); o.headers = { 'User-Agent': iny.ua || 'Mozilla/5.0 (X11; Linux x64) AppleWebKit/537.36 Chrome/120 Safari/537.36', Accept: '*/*' };
    if (ck) o.headers.Cookie = ck; if (ref) o.headers.Referer = origen(ref) + '/';
    var post = saltos === 0 && pen && pen.method === 'POST' && pen.body != null; if (post) { o.method = 'POST'; o.headers['Content-Type'] = pen.tipo || 'application/x-www-form-urlencoded'; o.headers['Content-Length'] = Buffer.byteLength(pen.body); }
    var r = (o.protocol === 'https:' ? https : http).request(o, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); var sig = url.resolve(dirUrl, res.headers.location);
        return web(sig) ? pedir(sig, saltos + 1) : fin('error: redirección no válida');
      }
      if (res.statusCode !== 200) { res.resume(); return fin('error: la web responde ' + res.statusCode); }
      d.total = +res.headers['content-length'] || 0; d.name = nombre(dirUrl, res.headers['content-disposition']);
      var dest = libre(dir, d);
      var w = fs.createWriteStream(dest + '.parte');
      var mal = function (e) { fin('error: ' + (e.code || e.message)); res.destroy(); w.destroy(); try { fs.unlinkSync(dest + '.parte'); } catch (x) {} };
      res.on('data', function (b) { d.got += b.length; }); res.on('aborted', function () { mal({ code: 'conexión cortada' }); });
      res.on('error', mal); w.on('error', mal);
      w.on('finish', function () { if (d.state !== 'bajando') return; try { fs.renameSync(dest + '.parte', dest); fin('guardado'); } catch (e) { mal(e); } });
      res.pipe(w);
    });
    r.on('error', function (e) { fin('error: ' + (e.code || e.message)); });
    r.end(post ? pen.body : undefined);
  }); })(u, 0);
}

// ---- API de la pantalla de inicio ----
function vista() {
  var s = S();
  return { mode: mode, tabs: s.tabs.slice(), active: s.active, favs: s.favs, history: s.history.slice(0, 300), iny: { salva: salva, estado: iny.estado, avisos: iny.avisos, puertos: iny.puertos, error: iny.error, node: process.version, v: VERSION }, vault: mode === 'incognito' ? !!disk.vault : undefined,
    downloads: downloads.filter(function (d) { return d.mode === mode; }).slice(0, 30) };
}
var api = {
  state: function () { return vista(); },
  open: function (d) { var t = d.same && activa(); if (t && web(d.url)) { t.url = d.url; t.title = d.url; t.y = t.t = 0; guardar(); } else t = nueva(d.url, '', true); return { go: t && t.url }; },
  tab: function (d) { var s = S(), t = s.tabs.filter(function (x) { return x.id === d.id; })[0]; if (t) { s.active = t.id; guardar(); } return { go: t && t.url }; },
  close: function (d) { var s = S(); s.tabs = s.tabs.filter(function (t) { return d.all ? false : t.id !== d.id; }); if (!activa()) s.active = null; guardar(); return vista(); },
  unfav: function (d) { var s = S(); s.favs = s.favs.filter(function (f) { return f.url !== d.url; }); guardar(); return vista(); },
  clear: function () { S().history = []; guardar(true); return vista(); },
  mode: function (d) { if (mode === 'hidden') bloquear(); mode = d.mode === 'incognito' ? 'incognito' : 'normal'; return vista(); },
  endincognito: function () { if (mode === 'hidden') bloquear(); incog = vacio(); mode = 'normal'; return vista(); },
  unlock: function (d) {
    if (mode !== 'incognito') return { error: 'no' };
    if (Date.now() < esperaHasta) return { error: 'Espera unos segundos' };
    if (typeof d.pass !== 'string' || d.pass.length < 4) return { error: 'Mínimo 4 caracteres' };
    if (!disk.vault && d.pass !== d.pass2) return { error: 'No coinciden' };
    if (!abrir(d.pass)) { if (++fallos >= 5) { esperaHasta = Date.now() + 30000; fallos = 0; } return { error: 'Incorrecta' }; }
    fallos = 0; mode = 'hidden'; guardar(true); return vista();
  },
  salva: function (d) { salva = String(d.r || '').slice(0, 80); return {}; },
  usb: function () { return { usb: usbs(), nombre: blob && blob.name }; },
  download: function (d) {
    if (d.blob ? !blob || blob.tk !== d.blob : !web(d.url)) return { error: 'Dirección no válida' };
    var u = usbs().filter(function (x) { return x.path === d.path && x.ok; })[0];
    if (!u) return { error: 'No se puede escribir en ese USB' };
    if (d.blob) guardaBlob(u.path); else descargar(d.url, u.path); return vista();
  }
};

// Página auxiliar que las webs cargan oculta mientras hay un vídeo en marcha: pide a la tele que no saque el salvapantallas.
var salva = 'sin usar';
var DESPIERTA = '<!DOCTYPE html><meta charset="utf-8"><script src="$WEBAPIS/webapis/webapis.js"></scr' + 'ipt><script>' +
  'var ult="";function di(t){if(t!==ult){ult=t;fetch("/api/salva",{method:"POST",keepalive:true,body:JSON.stringify({r:t})}).catch(function(){})}}' +
  'function pon(off){var ok=false;try{var a=webapis.appcommon,e=a.AppCommonScreenSaverState||{};a.setScreenSaver(off?(e.SCREEN_SAVER_OFF||0):(e.SCREEN_SAVER_ON||1),function(){di(off?"desactivado":"normal")},function(x){di("error "+(x&&(x.message||x.name)))});ok=true}catch(x){di("no disponible: "+(x&&x.message||x))}' +
  'try{if(window.tizen&&tizen.power){off?tizen.power.request("SCREEN","SCREEN_NORMAL"):tizen.power.release("SCREEN")}}catch(x){}return ok}' +
  'var t;if(location.search==="?normal")pon(false);else{pon(true);t=setInterval(function(){pon(true)},45000)}function fin(){clearInterval(t);pon(false)}' +
  'addEventListener("message",function(e){if(e.source===parent&&e.data==="fin")fin()});addEventListener("pagehide",fin);</scr' + 'ipt>';

function pagina(res, cuerpo) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Cross-Origin-Opener-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'" });
  res.end(cuerpo);
}
var server = http.createServer(function (req, res) {
  if (req.headers.host !== HOST) { res.writeHead(403); return res.end(); }
  var p = url.parse(req.url, true), q = p.query, o = req.headers.origin, dest = req.headers['sec-fetch-dest'];
  if (p.pathname === '/ping') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true' }); return res.end(req.method === 'OPTIONS' ? '' : 'navegador-tv'); }
  if (p.pathname === '/' && req.method === 'GET') return pagina(res, INICIO);
  if (p.pathname === '/despierta' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-inline' file:; connect-src 'self'" });
    return res.end(DESPIERTA);
  }
  if (p.pathname === '/go' && req.method === 'GET') { // órdenes que llegan navegando: funcionan aunque la web bloquee conexiones
    if (dest && dest !== 'document') { res.writeHead(403); return res.end(); }
    if (q.c === 'start') { if (mode === 'hidden') bloquear(); mode = 'normal'; }
    else {
      if (q.u) estado(q);
      if (q.c === 'panic') salir();
      if (q.c === 'fav') fav(q.u, q.ti);
      if (q.c === 'next' || q.c === 'prev' || q.c === 'close') { // cambia o cierra sin enseñar la lista a la web
        var z = S(), i = z.tabs.map(function (x) { return x.id; }).indexOf(z.active), l = z.tabs.length;
        if (q.c !== 'close' && l < 2) { res.writeHead(204); return res.end(); } // solo hay una: se queda donde está
        if (q.c === 'close' && i >= 0) { z.tabs.splice(i, 1); l--; i = Math.min(i, l - 1); } else i = l ? (i + (q.c === 'next' ? 1 : l - 1)) % l : -1;
        z.active = i >= 0 ? z.tabs[i].id : null; guardar();
        if (i >= 0) { res.writeHead(302, { Location: z.tabs[i].url, 'Cache-Control': 'no-store' }); return res.end(); }
      }
      if (q.c === 'new' && web(q.n)) { // abre en pestaña nueva; bg=1 deja la actual delante
        var t = nueva(q.n, q.nt, q.bg !== '1'), v = q.bg === '1' ? activa() : t;
        if (v) { res.writeHead(302, { Location: v.url, 'Cache-Control': 'no-store' }); return res.end(); }
      }
    }
    res.writeHead(302, { Location: '/' + (q.c === 'save' && web(q.n) ? '#usb=' + encodeURIComponent(q.n) : q.c === 'blob' && blob && blob.tk === q.n ? '#blob=' + blob.tk : q.c === 'dir' ? '#dir' : q.c === 'nueva' ? '#nueva' : ''), 'Cache-Control': 'no-store' }); return res.end();
  }
  if (p.pathname === '/blob') { // la web entrega el archivo; no se escribe en el USB hasta confirmarlo en el inicio
    if (!o || o === 'null') { res.writeHead(403); return res.end(); }
    res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Access-Control-Allow-Private-Network', 'true');
    if (req.method !== 'POST') { res.writeHead(204); return res.end(); }
    var tam = 0, bw = fs.createWriteStream(TMP, { mode: 384 }), roto = false, nb = nombre('http://x/' + encodeURIComponent(String(q.n || 'archivo')), '');
    bw.on('error', function () { roto = true; req.destroy(); });
    req.on('data', function (x) { tam += x.length; if (tam > 300e6) { roto = true; req.destroy(); } }); req.pipe(bw);
    return bw.on('finish', function () { if (roto) return; blob = { tk: crypto.randomBytes(8).toString('hex'), name: nb, size: tam }; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ tk: blob.tk })); });
  }
  if (p.pathname === '/ev' || p.pathname.indexOf('/api/') === 0) {
    var propia = o === HOME, ev = p.pathname === '/ev';
    if (ev && o && o !== 'null') { res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Access-Control-Allow-Private-Network', 'true'); }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (req.method !== 'POST' || !o || o === 'null' || (!ev && !propia)) { res.writeHead(403); return res.end(); }
    var b = ''; req.on('data', function (x) { b += x; if (b.length > 65536) req.destroy(); });
    return req.on('end', function () {
      var d, r = {}; try { d = JSON.parse(b || '{}') || {}; } catch (e) { d = {}; }
      if (ev) {
        iny.avisos++;
        if (d.c === 'resume') { var a = activa(); if (a && web(d.u) && a.url === d.u && origen(a.url) === o) r = { y: a.y, t: a.t }; }
        else if (web(d.u) && origen(d.u) === o) {
          if (d.c === 'at') estado(d);
          if (d.c === 'fav') { fav(d.u, d.ti); r.ok = mode !== 'incognito'; }
          if (d.c === 'new') r.ok = !!nueva(d.n, d.nt, false);
        }
      } else { var f = p.pathname.slice(5); r = Object.prototype.hasOwnProperty.call(api, f) ? api[f](d) : { error: '?' }; }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(r));
    });
  }
  res.writeHead(404); res.end();
});

// ---- Inyector propio ----
// TizenBrew a veces no mete la capa del mando en las webs. Aquí se busca su puerto de depuración en la tele
// y se registra la capa para todas las páginas; si la conexión se cae, se vuelve a conectar.
var PAGINA = "// Se inyecta en cada web: puntero con el mando, menú, pestañas, saltos de 15 s y pánico.\n(function () {\n  'use strict';\n  var B = 'http://127.0.0.1:8099';\n  if (window.__navtv || !/^https?:$/.test(location.protocol) || location.origin === B || location.origin === 'http://127.0.0.1:8081') return;\n  try { Object.defineProperty(window, '__navtv', { value: 1 }); } catch (e) { return; }\n  var TOP = window.top === window, K = { L: 37, U: 38, R: 39, D: 40, OK: 13, BACK: 10009, CHUP: 427, CHDN: 428, CHOK: 10073, GUIDE: 458, RED: 403, GREEN: 404, YEL: 405, BLUE: 406, PLAY: 415, PAUSE: 19, PP: 10252, STOP: 413, RW: 412, FF: 417, PREV: 10232, NEXT: 10233 };\n  var RE = /^(427|428|10073|458|403|406|10009)$/;\n  var _fetch = window.fetch && window.fetch.bind(window);\n\n  function video() { // el vídeo visible más grande\n    var m = null, a = 0; [].forEach.call(document.querySelectorAll('video'), function (v) {\n      var r = v.getBoundingClientRect(), s = r.width * r.height; if (s > a && (v.currentSrc || v.src || v.srcObject)) { a = s; m = v; }\n    }); return m;\n  }\n  function marco() { // si no hay vídeo propio, el iframe más grande (reproductores incrustados)\n    var m = null, a = 90000; [].forEach.call(document.querySelectorAll('iframe'), function (f) { var r = f.getBoundingClientRect(), s = r.width * r.height; if (s > a) { a = s; m = f; } }); return m;\n  }\n  function hora(s) { s = Math.floor(s || 0); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }\n  function accion(c, arg) { // órdenes de vídeo; se reenvían al reproductor incrustado si hace falta\n    var v = video();\n    if (v) {\n      if (c === 'seek') { var t = v.currentTime + arg; if (isFinite(v.duration)) t = Math.min(t, v.duration - 0.5); v.currentTime = Math.max(0, t); return { txt: (arg > 0 ? '+' : '−') + Math.abs(arg) + ' s · ' + hora(v.currentTime) }; }\n      if (c === 'pp') { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); return { txt: v.paused ? 'Pausa' : 'Reproduciendo' }; }\n      if (c === 'stop') { v.pause(); return { txt: 'Pausa' }; }\n      if (c === 'fill') { v.style.setProperty('position', 'fixed', 'important'); v.style.setProperty('inset', '0', 'important'); v.style.setProperty('width', '100%', 'important'); v.style.setProperty('height', '100%', 'important'); v.style.setProperty('z-index', '2147483646', 'important'); v.style.setProperty('background', '#000'); return {}; }\n    }\n    var f = marco(); if (f && f.contentWindow) { f.contentWindow.postMessage({ __navtv: c, a: arg }, '*'); return {}; }\n    return null;\n  }\n  function pulsar(el, x, y) {\n    var o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, detail: 1 };\n    ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(function (t) { el.dispatchEvent(/^p/.test(t) ? new PointerEvent(t, Object.assign({ pointerId: 1, pointerType: 'mouse', isPrimary: true }, o)) : new MouseEvent(t, o)); });\n    var ed = el.closest && el.closest('input,textarea,select,[contenteditable=\"\"],[contenteditable=true]'); if (ed) ed.focus();\n    if (el.click) el.click(); else el.dispatchEvent(new MouseEvent('click', o));\n  }\n  function editable(e) { return e && (/^(TEXTAREA|SELECT)$/.test(e.tagName) || (e.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range|image|reset|file|color)$/i.test(e.type)) || e.isContentEditable); }\n\n  // Sin salvapantallas mientras hay un vídeo en marcha; al pausar o acabar vuelve a lo normal (la pantalla es OLED)\n  var guardia = null, cerrojo = null, pidiendo = false;\n  function vigila() {\n    var v = video(), si = !!v && !v.paused && !v.ended && v.readyState > 2 && v.getBoundingClientRect().width >= 300;\n    if (si && !guardia && document.documentElement) {\n      guardia = document.createElement('iframe'); guardia.src = B + '/despierta'; guardia.setAttribute('aria-hidden', 'true'); guardia.tabIndex = -1;\n      guardia.style.cssText = 'position:fixed!important;width:1px!important;height:1px!important;left:-9px!important;top:0!important;border:0!important;opacity:0!important;pointer-events:none!important'; document.documentElement.appendChild(guardia);\n    } else if (!si && guardia) { var g = guardia; guardia = null; try { g.contentWindow.postMessage('fin', B); } catch (e) {} setTimeout(function () { g.remove(); }, 800); }\n    if (navigator.wakeLock) {\n      if (si && !cerrojo && !pidiendo) { pidiendo = true; navigator.wakeLock.request('screen').then(function (c) { pidiendo = false; cerrojo = c; c.addEventListener('release', function () { cerrojo = null; }); }, function () { pidiendo = false; }); }\n      else if (!si && cerrojo) { cerrojo.release(); cerrojo = null; }\n    }\n  }\n  setInterval(vigila, 5000);\n\n  if (!TOP) { // dentro de un reproductor incrustado\n    window.addEventListener('message', function (e) {\n      var d = e.data; if (!d || !d.__navtv || e.source !== window.parent) return; e.stopImmediatePropagation();\n      if (d.__navtv === 'click') { if (!video()) return; var el = document.elementFromPoint(d.x, d.y); if (el) pulsar(el, d.x, d.y); return; } // solo en reproductores\n      if (/^(seek|pp|stop|fill)$/.test(d.__navtv)) accion(d.__navtv, d.__navtv === 'seek' ? (d.a < 0 ? -15 : 15) : 0);\n    });\n    ['keydown', 'keyup'].forEach(function (t) { window.addEventListener(t, function (e) {\n      if (!RE.test(e.keyCode)) return; e.preventDefault(); e.stopImmediatePropagation();\n      if (t === 'keydown' && editable(document.activeElement)) document.activeElement.blur(); window.top.postMessage({ __navtvKey: e.keyCode, sube: t === 'keyup', rep: e.repeat }, '*');\n    }, true); });\n    return;\n  }\n\n  function vt() { var v = video(); return v && isFinite(v.duration) && v.duration > 60 ? Math.floor(v.currentTime) : 0; }\n  function info() { return { u: location.href.slice(0, 7900), ti: document.title, y: Math.round(window.scrollY), t: vt() }; }\n  function ir(c, x) { var d = Object.assign(info(), x || {}, { c: c }); saliendo = true; yendo = c; setTimeout(function () { saliendo = false; yendo = ''; }, 5000); location.href = B + '/go?' + Object.keys(d).map(function (k) { return k + '=' + encodeURIComponent(d[k]); }).join('&'); }\n  function avisar(c, x) { // Falla si la web prohíbe conexiones (CSP)\n    if (!_fetch) return Promise.reject(); return _fetch(B + '/ev', { method: 'POST', body: JSON.stringify(Object.assign(info(), x || {}, { c: c })), credentials: 'omit', keepalive: true }).then(function (r) { return r.json(); });\n  }\n  var yendo = '', barEl, barSel = 3, barIt = [], barT, saliendo = false, raiz, sh, cur, toastEl, menuEl, x = innerWidth / 2, y = innerHeight / 2, sel = 0, items = [], toastT, idleT, pantalla = false;\n\n  function montar() {\n    if (raiz && raiz.isConnected) return; if (!document.documentElement) return;\n    raiz = document.createElement('div'); raiz.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';\n    sh = raiz.attachShadow({ mode: 'closed' });\n    var st = document.createElement('div'); sh.appendChild(st);\n    function caja(css) { var d = document.createElement('div'); d.style.cssText = css; st.appendChild(d); return d; }\n    cur = caja('position:absolute;width:28px;height:28px;margin:-14px;border-radius:50%;border:4px solid #fff;box-sizing:border-box;box-shadow:0 0 0 3px #111,inset 0 0 0 2px #111');\n    toastEl = caja('position:absolute;left:50%;bottom:70px;transform:translateX(-50%);background:#14171c;color:#fff;font:28px sans-serif;padding:16px 28px;border-radius:12px;display:none');\n    menuEl = caja('position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:760px;background:#1c2027;color:#e8eaed;font:28px sans-serif;border-radius:16px;padding:16px;display:none;box-shadow:0 0 0 2px #59616e');\n    barEl = caja('position:absolute;left:0;right:0;top:0;height:92px;background:#1c2027;color:#e8eaed;font:26px sans-serif;display:none;gap:10px;padding:12px 20px;box-sizing:border-box;box-shadow:0 2px 0 #59616e');\n    document.documentElement.appendChild(raiz); mover(0, 0);\n  }\n  function enCapa() { montar(); var f = document.fullscreenElement, p = f && !/^(VIDEO|IFRAME)$/.test(f.tagName) ? f : document.documentElement; if (raiz && raiz.parentNode !== p) p.appendChild(raiz); }\n  function toast(t) { enCapa(); if (!toastEl) return; toastEl.textContent = t; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.style.display = 'none'; }, 1800); }\n  var movido = false, hovT = 0;\n  function mover(dx, dy) {\n    var W = innerWidth, H = innerHeight, nx = x + dx, ny = y + dy;\n    movido = false; if (ny < 10 || ny > H - 10) desplazar(0, ny < 10 ? Math.min(-2, ny - 10) : Math.max(2, ny - H + 10)); if (nx < 10 || nx > W - 10) desplazar(nx < 10 ? nx - 10 : nx - W + 10, 0);\n    x = Math.max(10, Math.min(W - 10, nx)); y = Math.max(10, Math.min(H - 10, ny));\n    if (!cur) return; cur.style.left = x + 'px'; cur.style.top = y + 'px'; cur.style.display = 'block';\n    clearTimeout(idleT); idleT = setTimeout(function () { cur.style.display = 'none'; }, 6000);\n    if (dy < 0 && y <= 11 && !barFoco && !pantalla) barra(false); // al tocar arriba sale la barra\n    if (sobreBarra()) { clearTimeout(barT); var bi = itemBarra(); if (bi >= 0 && bi !== barHov) { barHov = bi; barSel = bi; pintaBarra(); } return; }\n    if (barHov >= 0) { barHov = -1; if (!barFoco) barT = setTimeout(cierraBarra, 600); }\n    if (Date.now() - hovT < 70) return; hovT = Date.now();\n    var el = document.elementFromPoint(x, y); if (el) ['mouseover', 'mousemove'].forEach(function (t) { el.dispatchEvent(new MouseEvent(t, { bubbles: true, clientX: x, clientY: y, view: window })); });\n  }\n  function desplazar(dx, dy) { // desplaza el panel que hay bajo el puntero o, si no, la página\n    var e = document.elementFromPoint(x, y);\n    while (e && e !== document.body && e !== document.documentElement) { var o = getComputedStyle(e); if (dy && /auto|scroll/.test(o.overflowY) && e.scrollHeight > e.clientHeight + 4) { var a = e.scrollTop; e.scrollTop += dy; if (e.scrollTop !== a) { movido = true; return; } } e = e.parentElement; }\n    window.scrollBy({ left: dx, top: dy, behavior: 'instant' });\n  }\n  function enlace() { var e = document.elementFromPoint(x, y), a = e && e.closest && e.closest('a[href]'); return a && /^https?:/.test(a.href) ? a : null; }\n  function click() {\n    ultClic = Date.now();\n    if (sobreBarra()) { var b = barIt[itemBarra()]; if (b) { cierraBarra(); b[2](); } return; }\n    var el = document.elementFromPoint(x, y); if (!el) return;\n    if (el.tagName === 'IFRAME') { var r = el.getBoundingClientRect(); el.contentWindow.postMessage({ __navtv: 'click', x: x - r.left, y: y - r.top }, '*'); return; }\n    pulsar(el, x, y);\n  }\n  function nueva(u, t, bg) {\n    if (!bg) return ir('new', { n: u, nt: t, bg: 0 });\n    avisar('new', { n: u, nt: t }).then(function (r) { toast(r.ok ? 'Abierta en otra pestaña' : 'No se pudo abrir'); }, function () { ir('new', { n: u, nt: t, bg: 1 }); });\n  }\n  function completa() {\n    if (document.fullscreenElement || pantalla) { pantalla = false; if (document.fullscreenElement) document.exitFullscreen(); return; }\n    var v = video(), f = v ? null : marco(), e = v || f; if (!e) return toast('No veo ningún vídeo');\n    if (f) f.contentWindow.postMessage({ __navtv: 'fill' }, '*');\n    pantalla = true; var p = e.requestFullscreen && e.requestFullscreen(); if (p && p.catch) p.catch(function () { toast('Modo vídeo: ◀ ▶ saltan 15 s'); });\n    cur.style.display = 'none'; clearTimeout(idleT);\n  }\n  document.addEventListener('fullscreenchange', function () { pantalla = !!document.fullscreenElement; });\n\n  // Barra superior: se abre subiendo el puntero hasta arriba, con el botón azul o desde el menú de OK\n  function barra(fija) {\n    enCapa(); clearTimeout(barT); if (!barEl || pantalla) return;\n    if (!barraAbierta()) barSel = 3;\n    barIt = [['◀', 'Atrás', function () { history.back(); }], ['⟳', 'Recargar', function () { location.reload(); }], ['‹', 'Pestaña anterior', function () { ir('prev'); }],\n      [location.hostname.replace(/^www\\./, '') + decodeURI(location.pathname).slice(0, 60), 'Cambiar la dirección', function () { ir('dir'); }],\n      ['›', 'Pestaña siguiente', function () { ir('next'); }], ['＋', 'Pestaña nueva', function () { ir('nueva'); }], ['☰', 'Todas las pestañas', function () { ir('home'); }], ['★', 'Añadir a favoritos', favorito], ['✕', 'Cerrar pestaña', function () { ir('close'); }]];\n    if (!fija && barHov >= 0 && barraAbierta()) return; barEl.style.display = 'flex'; pintaBarra(!fija);\n    if (!fija) barT = setTimeout(cierraBarra, 3500);\n  }\n  function pintaBarra(sinSel) {\n    barEl.textContent = '';\n    barIt.forEach(function (it, i) { var s = !sinSel && i === barSel, d = document.createElement('div'); d.textContent = it[0]; d.style.cssText = 'position:relative;white-space:nowrap;border-radius:10px;line-height:68px;text-align:center;' + (i === 3 ? 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;text-align:left;padding:0 20px;' : 'width:68px;') + 'background:' + (s ? '#8ab4f8;color:#10131a' : '#2a2f38'); barEl.appendChild(d); });\n    if (!sinSel) toast(barIt[barSel][1]);\n  }\n  function barraAbierta() { return barEl && barEl.style.display === 'flex'; }\n  var barFoco = false, barHov = -1;\n  function sobreBarra() { return barraAbierta() && !barFoco && y < 92 && cur && cur.style.display === 'block'; }\n  function itemBarra() { for (var i = 0; i < barEl.children.length; i++) { var q = barEl.children[i].getBoundingClientRect(); if (x >= q.left && x <= q.right) return i; } return -1; }\n  function abreBarra() { barFoco = true; barra(true); para(); }\n  function cierraBarra() { barFoco = false; barHov = -1; clearTimeout(barT); if (barEl) barEl.style.display = 'none'; }\n  function favorito() { avisar('fav').then(function (r) { toast(r.ok ? 'Añadida a favoritos' : 'En incógnito no se guardan favoritos'); }, function () { ir('fav'); }); }\n\n  // Movimiento continuo: arranca despacio para afinar y acelera mientras se mantiene la flecha\n  var mv = {}, mvT0 = 0, mvUlt = 0, mvRaf = 0, mvRep = false, mvTecla = 0, tope = 0;\n  function para() { mv = {}; if (mvRaf) cancelAnimationFrame(mvRaf); mvRaf = 0; tope = 0; }\n  function empuja(k) {\n    var a = performance.now(); mvTecla = a; if (mv[k]) { mvRep = true; return; }\n    if (!mvRaf) { mvT0 = mvUlt = a; mvRep = false; tope = 0; }\n    mv[k] = 1; var e = innerWidth / 1920, d = 18 * e; mover(k === K.L ? -d : k === K.R ? d : 0, k === K.U ? -d : k === K.D ? d : 0);\n    if (!mvRaf) mvRaf = requestAnimationFrame(cuadro);\n  }\n  function cuadro(a) {\n    mvRaf = 0; if (a - mvTecla > (mvRep ? 450 : 1000)) return para(); // por si la tele no avisa al soltar\n    var t = Math.max(0, a - mvT0), dt = Math.min(50, Math.max(0, a - mvUlt)) / 1000; mvUlt = a;\n    var v = t < 120 ? 0 : (700 + 2500 * Math.min(1, (t - 120) / 700)) * innerWidth / 1920, dx = ((mv[K.R] || 0) - (mv[K.L] || 0)) * v * dt, dy = ((mv[K.D] || 0) - (mv[K.U] || 0)) * v * dt;\n    if (dx || dy) { var yb = window.scrollY; mover(dx, dy);\n      if (dy < 0 && y <= 11 && window.scrollY === yb && !movido) { tope += dt; if (tope > 0.25) return abreBarra(); } else tope = 0; }\n    if (mv[K.L] || mv[K.R] || mv[K.U] || mv[K.D]) mvRaf = requestAnimationFrame(cuadro);\n  }\n\n  function menu() {\n    enCapa(); var a = enlace(), v = video(), el = document.elementFromPoint(x, y), src = el && /^(IMG|VIDEO|AUDIO)$/.test(el.tagName) ? (el.currentSrc || el.src) : (v && v.currentSrc);\n    items = [];\n    if (a) { var t = (a.textContent || '').trim(), n = a.href;\n      items.push(['Abrir enlace en pestaña nueva', function () { nueva(n, t, true); }], ['Abrir en pestaña nueva e ir a ella', function () { nueva(n, t, false); }], ['Guardar enlace en USB', function () { ir('save', { n: n }); }]); }\n    if (src && /^https?:/.test(src)) items.push([(el && el.tagName === 'IMG' ? 'Guardar imagen' : 'Guardar vídeo') + ' en USB', function () { ir('save', { n: src }); }]);\n    if (v || marco()) items.push(['Vídeo a pantalla completa', completa]);\n    items.push(['Ver pestañas e inicio', function () { ir('home'); }], ['Añadir a favoritos', favorito], ['Barra de direcciones y pestañas', abreBarra], ['Volver atrás', function () { history.back(); }], ['Recargar', function () { location.reload(); }]);\n    sel = 0; pintar(); menuEl.style.display = 'block';\n  }\n  function pintar() { menuEl.textContent = ''; items.forEach(function (it, i) { var d = document.createElement('div'); d.textContent = it[0]; d.style.cssText = 'padding:16px 20px;border-radius:10px;' + (i === sel ? 'background:#8ab4f8;color:#10131a' : ''); menuEl.appendChild(d); }); }\n  function abierto() { return menuEl && menuEl.style.display === 'block'; }\n  function cerrar() { menuEl.style.display = 'none'; }\n\n  var hechoT = 0;\n  function hecho() { // «Hecho» del teclado: envía el buscador de la web o, si no, suelta el campo\n    var a = document.activeElement; if (!editable(a) || Date.now() - hechoT < 500) return; hechoT = Date.now();\n    var f = a.form, n = f ? f.querySelectorAll('input[type=text],input[type=search],input[type=email],input[type=password],input[type=tel],input:not([type])').length : 0;\n    if (a.tagName === 'INPUT' && a.value && a.type !== 'password' && (a.type === 'search' || n === 1)) {\n      var o = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }, ev = new KeyboardEvent('keydown', o); propio = true;\n      try { if (a.dispatchEvent(ev) && f && f.requestSubmit) f.requestSubmit(); } finally { propio = false; }\n    }\n    a.blur();\n  }\n  var canal = 0, canalT;\n  function panico() {\n    canal = 0; clearTimeout(canalT); if (yendo === 'panic') return;\n    try { var v = video(); if (v) v.pause(); } catch (x) {} document.documentElement.style.setProperty('visibility', 'hidden', 'important'); ir('panic');\n  }\n  function soltarCanal(k) { if (canal !== k) return; canal = 0; clearTimeout(canalT); if (saliendo) return; toast(k === K.CHUP ? 'Pestaña siguiente' : 'Pestaña anterior'); ir(k === K.CHUP ? 'next' : 'prev'); }\n  var propio = false, okT = null, okLargo = false, okBajo = false;\n  function tecla(k, e) {\n    if (k === K.CHOK || k === K.GUIDE || k === K.RED) { panico(); return true; }\n    if (k === K.CHUP || k === K.CHDN) { // corto: cambia de pestaña al soltar; mantenido: pánico\n      if (!canal && !saliendo) { canal = k; canalT = setTimeout(panico, 700); } return true; }\n    if (k === K.BLUE) { if (saliendo) return true; if (abierto()) cerrar(); if (barFoco || pantalla) ir('home'); else if (!e || !e.repeat) abreBarra(); return true; }\n    if (barFoco) {\n      if (k === K.L || k === K.R) { barSel = (barSel + (k === K.R ? 1 : barIt.length - 1)) % barIt.length; pintaBarra(); return true; }\n      if (k === K.OK) { if (!e || !e.repeat) okBajo = 'barra'; return true; }\n      if (k === K.D || k === K.BACK) { cierraBarra(); return true; } if (k === K.U) return true; cierraBarra();\n    }\n    if (abierto()) {\n      if (k === K.U || k === K.D) { sel = (sel + (k === K.D ? 1 : items.length - 1)) % items.length; pintar(); return true; }\n      if (k === K.OK) { if (!e || !e.repeat) okBajo = 'menu'; return true; }\n      if (k === K.BACK) { cerrar(); return true; } return true;\n    }\n    var r;\n    if (k === K.PP || k === K.PLAY || k === K.PAUSE) { r = accion('pp'); if (r && r.txt) toast(r.txt); return true; }\n    if (k === K.STOP) { accion('stop'); return true; }\n    if (k === K.FF || k === K.NEXT || k === K.RW || k === K.PREV) { r = accion('seek', k === K.FF || k === K.NEXT ? 15 : -15); toast(r && r.txt || (r ? '15 s' : 'No veo ningún vídeo')); return true; }\n    if (k === K.YEL) { completa(); return true; }\n    if (k === K.GREEN) { var a = enlace(); if (a) nueva(a.href, (a.textContent || '').trim(), true); else toast('Pon el puntero sobre un enlace'); return true; }\n    if (k === K.BACK) { if (editable(document.activeElement)) document.activeElement.blur(); else if (pantalla) completa(); else if (history.length > 1) history.back(); else ir('home'); return true; }\n    if (editable(document.activeElement)) return false;\n    if (pantalla) {\n      if (k === K.L || k === K.R) { r = accion('seek', k === K.R ? 15 : -15); if (r && r.txt) toast(r.txt); return true; }\n      if (k === K.OK) { if (!e || !e.repeat) { r = accion('pp'); if (r && r.txt) toast(r.txt); } return true; }\n      return k === K.U || k === K.D;\n    }\n    if (k >= 37 && k <= 40) {\nmontar(); if (!(e && e.repeat) && k === K.U && y <= 11 && window.scrollY <= 0) { abreBarra(); return true; } empuja(k); return true;\n    }\n    if (k === K.OK) { if (!okBajo) { okBajo = true; okLargo = false; okT = setTimeout(function () { okLargo = true; menu(); }, 600); } return true; }\n    return false;\n  }\n  window.addEventListener('keydown', function (e) { if (propio) return; montar(); if (e.keyCode === 65376) { hecho(); return; } if (tecla(e.keyCode, e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);\n  window.addEventListener('keyup', function (e) {\n    if (e.keyCode === K.CHUP || e.keyCode === K.CHDN) { e.preventDefault(); e.stopImmediatePropagation(); soltarCanal(e.keyCode); return; }\n    if (mv[e.keyCode]) { delete mv[e.keyCode]; if (!mv[K.L] && !mv[K.R] && !mv[K.U] && !mv[K.D]) para(); } if (e.keyCode === 65376) return hecho();\n    if (e.keyCode !== K.OK || !okBajo) return; e.preventDefault(); e.stopImmediatePropagation(); clearTimeout(okT);\n    var era = okBajo; okBajo = false; if (era === 'barra') { if (barFoco) { var b = barIt[barSel]; cierraBarra(); b[2](); } } else if (era === 'menu') { var it = items[sel]; cerrar(); it[1](); } else if (!okLargo) click();\n  }, true);\n  window.addEventListener('message', function (e) {\n    var d = e.data; if (!d || !d.__navtvKey) return; e.stopImmediatePropagation(); if (!RE.test(d.__navtvKey)) return;\n    if (d.sube) soltarCanal(d.__navtvKey); else tecla(d.__navtvKey, { repeat: !!d.rep });\n  });\n\n  // Enlaces que piden ventana nueva → pestaña. Las ventanas emergentes de otras webs se bloquean.\n  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[target]'); if (!a || a.hasAttribute('download') || e.defaultPrevented || !/^https?:/.test(a.href) || /^_(self|top|parent)$/i.test(a.target)) return; e.preventDefault(); nueva(a.href, (a.textContent || '').trim(), true); });\n  // Si la ventana sale justo después de pulsar OK, se pregunta (muchos botones de descarga la usan); si no, se bloquea.\n  var ultClic = 0;\n  function emergente(u) {\n    var n; try { n = new URL(u, location.href); } catch (e) { return; } if (!/^https?:$/.test(n.protocol)) { if (n.protocol === 'blob:') bajaBlob(n.href, ''); return; }\n    if (n.origin === location.origin) return nueva(n.href, '', true);\n    if (Date.now() - ultClic > 3000) return toast('Ventana emergente bloqueada: ' + n.hostname);\n    enCapa(); items = [['Abrir ' + n.hostname.slice(0, 34) + ' en otra pestaña', function () { nueva(n.href, '', false); }], ['Guardar en USB', function () { ir('save', { n: n.href }); }], ['Bloquear', function () {}]]; sel = 0; pintar(); menuEl.style.display = 'block';\n  }\n  window.open = function (u) {\n    if (u && u !== 'about:blank') { emergente(u); return null; }\n    var loc = { assign: emergente, replace: emergente, toString: function () { return 'about:blank'; } }; Object.defineProperty(loc, 'href', { get: function () { return 'about:blank'; }, set: emergente });\n    var v = { closed: false, close: function () {}, focus: function () {}, blur: function () {}, postMessage: function () {}, opener: null, document: { write: function () {}, close: function () {} } };\n    Object.defineProperty(v, 'location', { get: function () { return loc; }, set: emergente }); return v;\n  };\n  // Descargas: la tele no tiene gestor, así que los enlaces de descarga van a «Guardar en USB»\n  function bajaBlob(u, nom) {\n    toast('Preparando el archivo…');\n    _fetch(u).then(function (r) { return r.blob(); }).then(function (b) { return _fetch(B + '/blob?n=' + encodeURIComponent(nom || 'archivo'), { method: 'POST', body: new Blob([b], { type: 'text/plain' }), credentials: 'omit' }); }).then(function (r) { return r.json(); }).then(function (r) { ir('blob', { n: r.tk }); }, function () { toast('Esta web no deja guardar el archivo'); });\n  }\n  function baja(a) { if (/^(blob|data):/.test(a.href)) { bajaBlob(a.href, a.download); return true; } if (/^https?:/.test(a.href)) { ir('save', { n: a.href }); return true; } return false; }\n  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[download]'); if (!a || e.defaultPrevented) return; if (baja(a)) e.preventDefault(); });\n  var _click = HTMLElement.prototype.click;\n  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download') && !this.isConnected && baja(this)) return; return _click.call(this); };\n\n  function listo() {\n    montar(); barra(false); var u0 = location.href;\n    avisar('resume').then(function (r) {\n      if (r.y > 0 && !location.hash) { var n = 0, i = setInterval(function () { if (window.scrollY < 5) window.scrollTo(0, r.y); if (window.scrollY > 5 || ++n > 10) clearInterval(i); }, 400); }\n      if (r.t > 5) { var m = 0, j = setInterval(function () { var v = video(); if (v && v.readyState > 0) { if (v.currentTime < r.t - 5) v.currentTime = r.t; clearInterval(j); } if (++m > 40) clearInterval(j); }, 500); }\n    }).catch(function () {}).then(function () {\n      var ult = ''; function rep() { if (saliendo || document.hidden) return; var s = JSON.stringify(info()); if (s !== ult) { ult = s; avisar('at').catch(function () {}); } }\n      setTimeout(rep, u0 === location.href ? 1200 : 0); setInterval(rep, 5000);\n    });\n  }\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', listo); else listo();\n})();\n";
var iny = { estado: 'buscando', id: null, cerrar: null, avisos: 0, puertos: 0, error: '' }, barrido = 0;
function hexIP(h) { if (h.length !== 8) return null; var b = h.match(/../g).map(function (x) { return parseInt(x, 16); }).reverse(); return b.join('.'); }
function escuchas() {
  var out = [], ips = ['127.0.0.1'];
  if (ENV.NAV_CDP) return [['127.0.0.1', +ENV.NAV_CDP]];
  try { var n = require('os').networkInterfaces(); Object.keys(n).forEach(function (k) { n[k].forEach(function (a) { if ((a.family === 'IPv4' || a.family === 4) && ips.indexOf(a.address) < 0) ips.push(a.address); }); }); } catch (e) {}
  ['/proc/net/tcp', '/proc/net/tcp6'].forEach(function (f) {
    try {
      fs.readFileSync(f, 'utf8').split('\n').slice(1).forEach(function (l) {
        var c = l.trim().split(/\s+/); if (c[3] !== '0A') return;
        var p = parseInt(c[1].split(':')[1], 16), ip = hexIP(c[1].split(':')[0]);
        if (p < 1024 || p === PORT || p === 8081 || p === 8001 || p === 8002) return;
        (ip && ip !== '0.0.0.0' ? [ip] : ips).forEach(function (i) { out.push([i, p]); });
      });
    } catch (e) {}
  });
  return out;
}
function barrer(cb) { // sin /proc: prueba los puertos altos, como mucho una vez cada 30 s
  if (Date.now() - barrido < 30000) return cb([]); barrido = Date.now();
  var net = require('net'), hosts = ['127.0.0.1'], hallados = [], p = 1024, vivos = 0, fin = false;
  try { var n = require('os').networkInterfaces(); Object.keys(n).forEach(function (k) { n[k].forEach(function (a) { if ((a.family === 'IPv4' || a.family === 4) && !a.internal) hosts.push(a.address); }); }); } catch (e) {}
  var cola = []; for (; p < 65536; p++) if ([PORT, 8081, 8001, 8002].indexOf(p) < 0) hosts.forEach(function (h) { cola.push([h, p]); });
  (function mas() {
    while (vivos < 200 && cola.length) (function (t) {
      vivos++; var s = net.connect(t[1], t[0]), ya = false;
      function listo(ok) { if (ya) return; ya = true; if (ok) hallados.push(t); s.destroy(); vivos--; mas(); }
      s.setTimeout(500, function () { listo(false); }); s.on('connect', function () { listo(true); }); s.on('error', function () { listo(false); });
    })(cola.shift());
    if (!cola.length && !vivos && !fin) { fin = true; cb(hallados); }
  })();
}
function destino(cb) {
  function mirar(lista) {
    iny.puertos = lista.length; var i = 0;
    (function otro() {
      if (i >= lista.length) return cb(null);
      var t = lista[i++], ok = false, r = http.get({ host: t[0], port: t[1], path: '/json', headers: { Host: t[0] + ':' + t[1] } }, function (res) {
        var b = ''; res.on('data', function (d) { b += d; if (b.length > 500000) res.destroy(); }); res.on('end', function () { fin(b); }); res.on('error', function () { fin(''); });
      });
      function fin(b) { if (ok) return; ok = true; var j; try { j = JSON.parse(b); } catch (e) {}
        var pg = Array.isArray(j) && j.filter(function (x) { return x && x.type === 'page' && x.id && (String(x.url).indexOf(HOME) === 0 || web(x.url) || String(x.url).indexOf('127.0.0.1:8081') > 0); })[0];
        if (pg) cb({ host: t[0], port: t[1], id: pg.id }); else otro(); }
      r.setTimeout(1200, function () { r.destroy(); fin(''); }); r.on('error', function () { fin(''); });
    })();
  }
  var l = escuchas(); if (l.length) mirar(l); else barrer(mirar);
}
function conectar(t) {
  var n = 0, r = http.request({ host: t.host, port: t.port, path: '/devtools/page/' + t.id, headers: { Host: t.host + ':' + t.port, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64') } });
  function caida(e) { if (iny.id !== t.id) return; iny.id = null; iny.cerrar = null; iny.pide = null; iny.estado = 'buscando'; if (e) iny.error = String(e.code || e.message || e); }
  iny.id = t.id; iny.estado = 'conectando';
  r.setTimeout(5000, function () { if (iny.estado === 'conectando') { r.destroy(); caida('tiempo agotado'); } });
  r.on('error', caida); r.on('response', function (s) { s.resume(); caida('respuesta ' + s.statusCode); });
  r.on('upgrade', function (res, s, resto) {
    s.setTimeout(0); var buf = resto && resto.length ? resto : Buffer.alloc(0), partes = [];
    function env(txt, op) {
      var d = Buffer.from(txt), l = d.length, h = l < 126 ? Buffer.alloc(2) : l < 65536 ? Buffer.alloc(4) : Buffer.alloc(10), m = crypto.randomBytes(4);
      h[0] = 128 | (op || 1); if (l < 126) h[1] = 128 | l; else if (l < 65536) { h[1] = 254; h.writeUInt16BE(l, 2); } else { h[1] = 255; h.writeUInt32BE(l, 6); }
      for (var i = 0; i < l; i++) d[i] ^= m[i & 3]; s.write(Buffer.concat([h, m, d]));
    }
    var esperan = {};
    function pide(metodo, params, cb) { env(JSON.stringify({ id: ++n, method: metodo, params: params || {} })); if (cb) { var k = n; esperan[k] = cb; setTimeout(function () { if (esperan[k]) { delete esperan[k]; cb(null); } }, 1500); } return n; }
    iny.pide = pide;
    iny.estado = 'activo'; iny.error = ''; iny.cerrar = function () { s.destroy(); };
    pide('Page.enable'); var registro = pide('Page.addScriptToEvaluateOnNewDocument', { source: PAGINA });
    pide('Runtime.evaluate', { expression: PAGINA }); // la página que ya esté abierta
    pide('Browser.getVersion', {}, function (v) { if (v && v.userAgent) iny.ua = v.userAgent; });
    pide('Fetch.enable', { patterns: [{ resourceType: 'Document', requestStage: 'Response' }] }); // detecta archivos que la tele no sabe descargar
    pide('Debugger.enable'); pide('Debugger.resume'); // una web con «debugger» no puede dejar la tele congelada
    s.on('data', function (d) {
      buf = Buffer.concat([buf, d]);
      while (buf.length > 1) {
        var op = buf[0] & 15, l = buf[1] & 127, o = 2;
        if (l === 126) { if (buf.length < 4) return; l = buf.readUInt16BE(2); o = 4; } else if (l === 127) { if (buf.length < 10) return; l = buf.readUInt32BE(6); o = 10; }
        if (buf.length < o + l) return;
        var c = buf.slice(o, o + l), ult = buf[0] & 128; buf = buf.slice(o + l);
        if (op === 9) { env(c, 10); continue; } if (op === 8) { s.end(); continue; } if (op > 2) continue;
        partes.push(c); if (!ult) continue;
        var m = null; try { m = JSON.parse(Buffer.concat(partes).toString()); } catch (e) {} partes = []; if (!m) continue;
        if (m.id && esperan[m.id]) { var f = esperan[m.id]; delete esperan[m.id]; f(m.result || null); }
        if (m.method === 'Fetch.requestPaused') documento(m.params, pide);
        if (m.id === registro && m.error) iny.error = String(m.error.message);
        if (m.method === 'Debugger.paused') pide('Debugger.resume');
      }
    });
    s.on('error', function () {}); s.on('close', function () { caida(); });
  });
  r.end();
}
// Un documento que es un archivo (adjunto, zip, instalador…) se desvía a «Guardar en USB»; el resto sigue igual.
var pendiente = null;
function documento(p, pide) {
  try {
    var h = {}; (p.responseHeaders || []).forEach(function (x) { h[x.name.toLowerCase()] = x.value; });
    var tipo = (h['content-type'] || '').split(';')[0].trim().toLowerCase(), adj = /^\s*attachment/i.test(h['content-disposition'] || '');
    var archivo = adj || /^application\/(octet-stream|zip|x-zip|x-rar|vnd\.rar|x-7z|gzip|x-gzip|x-tar|x-bittorrent|x-msdownload|vnd\.|msword|epub|java-archive|pdf|force-download|download)/.test(tipo);
    if (archivo && p.responseStatusCode === 200 && web(p.request.url)) {
      pendiente = { url: p.request.url, method: p.request.method, body: p.request.postData, tipo: p.request.headers['Content-Type'], ref: p.request.headers.Referer, cd: h['content-disposition'] };
      pide('Fetch.failRequest', { requestId: p.requestId, errorReason: 'Aborted' });
      return pide('Page.navigate', { url: HOME + '/#usb=' + encodeURIComponent(p.request.url) });
    }
  } catch (e) {}
  pide('Fetch.continueRequest', { requestId: p.requestId });
}
function cookies(u, cb) { if (!iny.pide) return cb(''); iny.pide('Network.getCookies', { urls: [u] }, function (r) { cb(r && r.cookies ? r.cookies.map(function (c) { return c.name + '=' + c.value; }).join('; ') : ''); }); }

var buscando = false;
setInterval(function () { if (iny.id || buscando) return; buscando = true; destino(function (t) { buscando = false; if (t && !iny.id) conectar(t); else if (!t) iny.estado = 'sin puerto'; }); }, 1500);

server.on('error', function (e) { console.log('navegador-tv: ' + e.message); });
server.listen(PORT, '127.0.0.1');
