import fs from 'node:fs';
const files=fs.readdirSync('dist/assets').filter(n=>/\.(js|css)$/.test(n)).map(n=>'/assets/'+n);
const sw=fs.readFileSync('dist/sw.js','utf8').replace('/* GENERATED_ASSETS */',files.map(n=>JSON.stringify(n)).join(',')+',');
fs.writeFileSync('dist/sw.js',sw);
