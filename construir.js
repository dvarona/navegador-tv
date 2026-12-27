// node construir.js → mete inicio.html dentro de dist/servicio.js
const fs = require('fs');
const html = JSON.stringify(fs.readFileSync('inicio.html', 'utf8')).replace(/\u2028|\u2029/g, '');
fs.writeFileSync('dist/servicio.js', fs.readFileSync('servicio.src.js', 'utf8').replace('__INICIO__', () => html));
