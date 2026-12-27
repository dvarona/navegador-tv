'use strict';
// Servicio local de la tele. Guarda pestañas, historial y favoritos.
// Las webs solo pueden AVISAR de dónde están; nunca leer los datos (se comprueba Origin y Host).
var http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto'), url = require('url');
var ENV = (typeof process !== 'undefined' && process.env) || {};
var PORT = 8099, HOST = '127.0.0.1:' + PORT, HOME = 'http://' + HOST;
var FILE = ENV.NAV_FILE || '/home/owner/share/navegador-tv.json';
var USB_ROOTS = ENV.NAV_USB ? [ENV.NAV_USB] : ['/opt/media', '/opt/storage', '/media', '/run/media'];
var INICIO = "<!DOCTYPE html><html lang=\"es\"><meta charset=\"utf-8\"><title>Inicio</title><style>\n*{box-sizing:border-box}body{margin:0;background:#14171c;color:#e8eaed;font:28px/1.35 sans-serif;padding:48px 72px;height:100vh;overflow:hidden;display:flex;flex-direction:column;gap:28px}\nbody.incognito,body.hidden{background:#1d1a24}header{display:flex;gap:16px}input{flex:1;min-width:0;font:inherit;color:inherit;background:#2a2f38;border:0;border-radius:12px;padding:18px 24px}\nbutton{font:inherit;color:inherit;background:#2a2f38;border:0;border-radius:12px;padding:18px 24px;text-align:left}button.on{background:#3c4452}:focus{outline:5px solid #8ab4f8;outline-offset:3px}\nnav{display:flex;gap:14px}main{overflow:auto;flex:1;padding:8px;display:flex;flex-direction:column;gap:14px}.f{display:flex;gap:14px}.f>:first-child{flex:1;min-width:0}\nbutton b,button small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}small{font-size:21px;color:#a9b0bb}p{margin:8px 0;color:#b9bfc9}footer{font-size:22px;color:#a9b0bb}\n#dlg{position:fixed;inset:0;background:#000b;display:none;place-items:center}#dlg.v{display:grid}#dlg>div{background:#1c2027;border-radius:18px;padding:36px;width:900px;display:flex;flex-direction:column;gap:18px}\n</style><body><header><input id=\"q\" placeholder=\"Busca o escribe una dirección\" autocomplete=\"off\"><button id=\"ir\">Ir</button></header>\n<nav id=\"nav\"></nav><main id=\"m\"></main><footer>CH ▲ pestañas · CH ▼ inicio normal · mantén OK sobre un enlace para más opciones</footer><div id=\"dlg\"><div id=\"dc\"></div></div>\n<script>\nvar $ = function (i) { return document.getElementById(i); }, st, sec = 'tabs', azul = 0, azulT;\nfunction api(f, d) { return fetch('/api/' + f, { method: 'POST', body: JSON.stringify(d || {}) }).then(function (r) { return r.json(); }); }\nfunction el(t, x, f, s) { var e = document.createElement(t); if (s) { var b = document.createElement('b'), m = document.createElement('small'); b.textContent = x; m.textContent = s; e.append(b, m); } else e.textContent = x; if (f) e.onclick = f; return e; }\nfunction ve(r) { if (r.go) location.href = r.go; }\nfunction set(r) { if (r.mode) { st = r; pinta(); } }\nfunction abrir(t) { t = t.trim(); if (!t) return; var u = /^https?:\\/\\//i.test(t) ? t : /^[^\\s]+\\.[a-z]{2,}([\\/:?#].*)?$/i.test(t) ? 'https://' + t : 'https://www.google.com/search?q=' + encodeURIComponent(t); api('open', { url: u }).then(ve); }\nfunction pinta() {\n  document.body.className = st.mode; var n = $('nav'), m = $('m'); n.textContent = m.textContent = '';\n  var S = [['tabs', 'Pestañas (' + st.tabs.length + ')']]; if (st.mode !== 'incognito') S.push(['favs', 'Favoritos'], ['hist', 'Historial']); S.push(['usb', 'Descargas']);\n  if (!S.some(function (s) { return s[0] === sec; })) sec = 'tabs';\n  S.forEach(function (s) { var b = el('button', s[1], function () { sec = s[0]; pinta(); $('nav').querySelector('.on').focus(); }); if (sec === s[0]) b.className = 'on'; n.append(b); });\n  if (st.mode === 'normal') n.append(el('button', 'Incógnito', function () { api('mode', { mode: 'incognito' }).then(set).then(foco); }));\n  else { n.append(el('button', st.mode === 'hidden' ? 'Cerrar perfil' : 'Salir de incógnito', function () { api('mode', { mode: st.mode === 'hidden' ? 'incognito' : 'normal' }).then(set).then(foco); }));\n    if (st.mode === 'incognito') n.append(el('button', 'Borrar esta sesión', function () { api('endincognito').then(set).then(foco); })); }\n  function fila(t, s, f, qt, q) { var d = document.createElement('div'); d.className = 'f'; d.append(el('button', t, f, s)); if (q) d.append(el('button', qt, q)); m.append(d); }\n  if (sec === 'tabs') { if (!st.tabs.length) m.append(el('p', st.mode === 'incognito' ? 'Modo incógnito: no se guarda el historial.' : 'No hay pestañas abiertas.'));\n    st.tabs.slice().reverse().forEach(function (t) { fila((t.id === st.active ? '● ' : '') + t.title, t.url, function () { api('tab', { id: t.id }).then(ve); }, 'Cerrar', function () { api('close', { id: t.id }).then(set).then(foco); }); });\n    if (st.tabs.length > 1) m.append(el('button', 'Cerrar todas', function () { api('close', { all: 1 }).then(set).then(foco); })); }\n  if (sec === 'favs') { if (!st.favs.length) m.append(el('p', 'Para añadir uno, mantén OK dentro de una web y elige «Añadir a favoritos».')); st.favs.forEach(function (f) { fila(f.title, f.url, function () { api('open', { url: f.url }).then(ve); }, 'Quitar', function () { api('unfav', { url: f.url }).then(set).then(foco); }); }); }\n  if (sec === 'hist') { if (st.history.length) m.append(el('button', 'Borrar historial', function () { api('clear').then(set).then(foco); })); else m.append(el('p', 'Historial vacío.')); st.history.forEach(function (h) { fila(h.title, new Date(h.at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) + ' · ' + h.url, function () { api('open', { url: h.url }).then(ve); }); }); }\n  if (sec === 'usb') { if (!st.downloads.length) m.append(el('p', 'Sin descargas. Mantén OK sobre un enlace, una imagen o un vídeo y elige «Guardar en USB».')); st.downloads.forEach(function (d) { m.append(el('button', d.name, null, d.state === 'bajando' ? 'Bajando ' + (d.total ? Math.round(d.got / d.total * 100) + ' %' : Math.round(d.got / 1e6) + ' MB') : d.state)); }); }\n}\nfunction foco() { var e = $('nav').querySelector('.on'); if (e) e.focus(); }\nfunction dlg() { $('dc').textContent = ''; [].forEach.call(arguments, function (e) { $('dc').append(e); }); $('dlg').className = 'v'; var f = $('dc').querySelector('input,button'); if (f) f.focus(); }\nfunction cierra() { $('dlg').className = ''; foco(); }\nfunction clave() {\n  var a = document.createElement('input'), b = document.createElement('input'), e = el('p', ''); a.type = b.type = 'password'; a.placeholder = 'Contraseña'; b.placeholder = 'Repite la contraseña';\n  var ok = el('button', 'Entrar', function () { api('unlock', { pass: a.value, pass2: b.value }).then(function (r) { if (r.error) e.textContent = r.error; else { $('dlg').className = ''; sec = 'tabs'; set(r); foco(); } }); }), no = el('button', 'Cancelar', cierra);\n  if (st.vault) dlg(a, e, ok, no); else dlg(el('p', 'Crea la contraseña. Si la olvidas, no se puede recuperar.'), a, b, e, ok, no);\n}\nfunction aUsb(u) {\n  api('usb').then(function (r) {\n    var l = [el('p', 'Guardar en USB:'), el('p', decodeURIComponent(u.split(/[?#]/)[0].split('/').pop() || u).slice(0, 80))];\n    r.usb.forEach(function (x) { l.push(x.ok ? el('button', x.name, function () { api('download', { url: u, path: x.path }).then(function (r) { if (r.error) return dlg(el('p', r.error), el('button', 'Cerrar', cierra)); $('dlg').className = ''; sec = 'usb'; set(r); foco(); }); }) : el('p', x.name + ': la tele no deja escribir (' + x.error + ')')); });\n    if (!r.usb.length) l.push(el('p', 'No encuentro ningún USB.')); l.push(el('button', 'Cancelar', cierra)); dlg.apply(null, l);\n  });\n}\nfunction mueve(k) {\n  var a = document.activeElement, r = a.getBoundingClientRect(), base = $('dlg').className ? $('dlg') : document.body, best, bd = 1e9;\n  if (a === document.body) return foco();\n  base.querySelectorAll('button,input').forEach(function (e) {\n    if (e === a) return; var q = e.getBoundingClientRect(), v = k === 38 || k === 40, d = k === 37 ? r.left - q.right : k === 39 ? q.left - r.right : k === 38 ? r.top - q.bottom : q.top - r.bottom;\n    if (d < -4) return; var s = v ? Math.max(0, q.left - r.right, r.left - q.right) + Math.abs(q.left - r.left) * .1 : Math.max(0, q.top - r.bottom, r.top - q.bottom) * 20, t = d + s; if (t < bd) { bd = t; best = e; } });\n  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }\n}\ndocument.addEventListener('keydown', function (e) {\n  var k = e.keyCode, inp = document.activeElement.tagName === 'INPUT';\n  if (k === 428 || k === 403) { e.preventDefault(); location.replace('/go?c=panic'); return; }\n  if (k === 406 || k === 427) { e.preventDefault(); if (st && st.mode === 'incognito' && !$('dlg').className) { clearTimeout(azulT); azulT = setTimeout(function () { azul = 0; }, 1500); if (++azul >= 3) { azul = 0; clave(); } } return; }\n  if (k === 10009) { e.preventDefault(); if ($('dlg').className) cierra(); else if (inp) foco(); return; } // nunca vuelve a la página anterior\n  if (k === 13 && inp) { e.preventDefault(); if (document.activeElement === $('q')) abrir($('q').value); else mueve(40); return; }\n  if (k >= 37 && k <= 40 && !(inp && (k === 37 || k === 39) && document.activeElement.value)) { e.preventDefault(); mueve(k); }\n});\n$('ir').onclick = function () { abrir($('q').value); };\nvar h = /^#usb=(.+)/.exec(location.hash); if (h) history.replaceState(null, '', '/');\napi('state').then(function (r) { set(r); foco(); if (h) aUsb(decodeURIComponent(h[1])); });\nsetInterval(function () { if (sec === 'usb' && !$('dlg').className) api('state').then(function (r) { var a = document.activeElement, i = [].indexOf.call(document.querySelectorAll('button,input'), a); set(r); var l = document.querySelectorAll('button,input'); if (l[i]) l[i].focus(); }); }, 1500);\nwindow.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });\n</script></body></html>\n";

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
function descargar(u, dir) {
  var d = { id: id(), name: nombre(u), got: 0, total: 0, state: 'bajando', mode: mode };
  downloads.unshift(d);
  var fin = function (m) { if (d.state === 'bajando') d.state = m; };
  (function pedir(dirUrl, saltos) {
    if (saltos > 6) return fin('error: demasiadas redirecciones');
    var o = url.parse(dirUrl); o.headers = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' };
    var r = (o.protocol === 'https:' ? https : http).get(o, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); var sig = url.resolve(dirUrl, res.headers.location);
        return web(sig) ? pedir(sig, saltos + 1) : fin('error: redirección no válida');
      }
      if (res.statusCode !== 200) { res.resume(); return fin('error: la web responde ' + res.statusCode); }
      d.total = +res.headers['content-length'] || 0; d.name = nombre(dirUrl, res.headers['content-disposition']);
      var ext = path.extname(d.name), base = d.name.slice(0, d.name.length - ext.length), dest = path.join(dir, d.name), i = 1;
      while (fs.existsSync(dest)) { d.name = base + ' (' + (i++) + ')' + ext; dest = path.join(dir, d.name); }
      var w = fs.createWriteStream(dest + '.parte');
      var mal = function (e) { fin('error: ' + (e.code || e.message)); res.destroy(); w.destroy(); try { fs.unlinkSync(dest + '.parte'); } catch (x) {} };
      res.on('data', function (b) { d.got += b.length; }); res.on('aborted', function () { mal({ code: 'conexión cortada' }); });
      res.on('error', mal); w.on('error', mal);
      w.on('finish', function () { if (d.state !== 'bajando') return; try { fs.renameSync(dest + '.parte', dest); fin('guardado'); } catch (e) { mal(e); } });
      res.pipe(w);
    });
    r.on('error', function (e) { fin('error: ' + (e.code || e.message)); });
  })(u, 0);
}

// ---- API de la pantalla de inicio ----
function vista() {
  var s = S();
  return { mode: mode, tabs: s.tabs.slice(), active: s.active, favs: s.favs, history: s.history.slice(0, 300), vault: mode === 'incognito' ? !!disk.vault : undefined,
    downloads: downloads.filter(function (d) { return d.mode === mode; }).slice(0, 30) };
}
var api = {
  state: function () { return vista(); },
  open: function (d) { var t = nueva(d.url, '', true); return { go: t && t.url }; },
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
  usb: function () { return { usb: usbs() }; },
  download: function (d) {
    if (!web(d.url)) return { error: 'Dirección no válida' };
    var u = usbs().filter(function (x) { return x.path === d.path && x.ok; })[0];
    if (!u) return { error: 'No se puede escribir en ese USB' };
    descargar(d.url, u.path); return vista();
  }
};

function pagina(res, cuerpo) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Cross-Origin-Opener-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
  res.end(cuerpo);
}
var server = http.createServer(function (req, res) {
  if (req.headers.host !== HOST) { res.writeHead(403); return res.end(); }
  var p = url.parse(req.url, true), q = p.query, o = req.headers.origin, dest = req.headers['sec-fetch-dest'];
  if (p.pathname === '/ping') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true' }); return res.end(req.method === 'OPTIONS' ? '' : 'navegador-tv'); }
  if (p.pathname === '/' && req.method === 'GET') return pagina(res, INICIO);
  if (p.pathname === '/go' && req.method === 'GET') { // órdenes que llegan navegando: funcionan aunque la web bloquee conexiones
    if (dest && dest !== 'document') { res.writeHead(403); return res.end(); }
    if (q.c === 'start') { if (mode === 'hidden') bloquear(); mode = 'normal'; }
    else {
      if (q.u) estado(q);
      if (q.c === 'panic') salir();
      if (q.c === 'fav') fav(q.u, q.ti);
      if (q.c === 'new' && web(q.n)) { // abre en pestaña nueva; bg=1 deja la actual delante
        var t = nueva(q.n, q.nt, q.bg !== '1'), v = q.bg === '1' ? activa() : t;
        if (v) { res.writeHead(302, { Location: v.url, 'Cache-Control': 'no-store' }); return res.end(); }
      }
    }
    res.writeHead(302, { Location: '/' + (q.c === 'save' && web(q.n) ? '#usb=' + encodeURIComponent(q.n) : ''), 'Cache-Control': 'no-store' }); return res.end();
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
server.on('error', function (e) { console.log('navegador-tv: ' + e.message); });
server.listen(PORT, '127.0.0.1');
