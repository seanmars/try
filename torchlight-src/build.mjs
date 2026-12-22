import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)), out = process.argv[2];
const src = fs.readdirSync(dir + '/src').filter(f => /^\d\d-.*\.js$/.test(f)).sort().map(f => fs.readFileSync(`${dir}/src/${f}`, 'utf8')).join('\n');
const names = [...new Set([...src.matchAll(/\bT\.([A-Z]\w+)/g)].map(m => m[1]))];
fs.writeFileSync(dir + '/three-entry.js', `export { ${names.join(', ')} } from 'three';`);
const r = await build({ entryPoints: [dir + '/three-entry.js'], bundle: true, minify: true, format: 'iife', globalName: 'THREE', write: false, legalComments: 'none', target: 'es2021', charset: 'ascii' });
const three = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync(dir + '/shell.html', 'utf8').replace('/*THREE*/', () => three).replace('/*GAME*/', () => src.replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(out, html); console.log('built', out, (html.length / 1024 | 0) + ' KB, three', (three.length / 1024 | 0) + ' KB', names.length, 'symbols');
