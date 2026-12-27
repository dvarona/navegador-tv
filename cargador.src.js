'use strict';
// Cargador: arranca la última versión publicada en GitHub o, si no hay conexión, la copia incluida.
var COPIA = __NUCLEO__, hecho = false;
function arrancar(codigo) {
  if (hecho) return; hecho = true;
  try { Function('require', codigo)(require); } catch (e) { console.log('navegador-tv: ' + e.message); if (codigo !== COPIA) Function('require', COPIA)(require); }
}
if (typeof process !== 'undefined' && process.env && process.env.NAV_FILE) arrancar(COPIA); else {
  setTimeout(function () { arrancar(COPIA); }, 6000);
  require('https').get('https://raw.githubusercontent.com/dvarona/navegador-tv/main/dist/nucleo.js', function (r) {
    var t = []; r.on('data', function (d) { t.push(d); });
    r.on('end', function () { var c = Buffer.concat(t).toString('utf8'); arrancar(r.statusCode === 200 && /server\.listen\(PORT, '127\.0\.0\.1'\);\s*$/.test(c) ? c : COPIA); });
    r.on('error', function () { arrancar(COPIA); });
  }).on('error', function () { arrancar(COPIA); });
}
