'use strict';
// Servicio local de la tele. Guarda pestañas, historial y favoritos.
// Las webs solo pueden AVISAR de dónde están; nunca leer los datos (se comprueba Origin y Host).
var http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto'), url = require('url');
var ENV = (typeof process !== 'undefined' && process.env) || {};
var PORT = 8099, HOST = '127.0.0.1:' + PORT, HOME = 'http://' + HOST;
var FILE = ENV.NAV_FILE || '/home/owner/share/navegador-tv.json';
var USB_ROOTS = ENV.NAV_USB ? [ENV.NAV_USB] : ['/opt/media', '/opt/storage', '/media', '/run/media'];
var INICIO = __INICIO__, VERSION = __VERSION__;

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
var PAGINA = __PAGINA__;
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
