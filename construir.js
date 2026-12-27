// node construir.js → junta inicio.html, dist/pagina.js y servicio.src.js en dist/servicio.js
const fs = require('fs');
const txt = f => JSON.stringify(fs.readFileSync(f, 'utf8')).replace(/[\u2028\u2029]/g, '');
const v = JSON.stringify(require('./package.json').version);
fs.writeFileSync('dist/servicio.js', fs.readFileSync('servicio.src.js', 'utf8').replace('__INICIO__', () => txt('inicio.html')).replace('__VERSION__', () => v).replace('__PAGINA__', () => txt('dist/pagina.js')));
