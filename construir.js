// node construir.js → junta todo en dist/nucleo.js; dist/servicio.js es un cargador que baja el último núcleo
// de GitHub y, si no puede, usa la copia que lleva dentro.
const fs = require('fs');
const txt = f => JSON.stringify(fs.readFileSync(f, 'utf8')).replace(/[\u2028\u2029]/g, '');
const v = JSON.stringify(require('./package.json').version);
const nucleo = fs.readFileSync('servicio.src.js', 'utf8').replace('__INICIO__', () => txt('inicio.html')).replace('__VERSION__', () => v).replace('__PAGINA__', () => txt('dist/pagina.js'));
fs.writeFileSync('dist/nucleo.js', nucleo);
fs.writeFileSync('dist/servicio.js', fs.readFileSync('cargador.src.js', 'utf8').replace('__NUCLEO__', () => JSON.stringify(nucleo).replace(/[\u2028\u2029]/g, '')));
