// Cache only shell dependencies, not all lazy modules or exports.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const manifestPath = 'dist/.vite/manifest.json';
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entry = Object.keys(manifest).filter(k => manifest[k].isEntry);
if (!entry.length) throw new Error('Entrypoint Vite tidak ditemukan.');
const seen = new Set(), assets = new Set();
function collect(key) {
  if (seen.has(key)) return;
  seen.add(key);
  const item = manifest[key];
  if (!item) throw new Error('Aset shell hilang: ' + key);
  for (const file of [item.file, ...(item.css || []), ...(item.assets || [])]) assets.add('/' + file);
  for (const dependency of item.imports || []) collect(dependency);
}
entry.forEach(collect);
const staticFiles = ['/index.html','/manifest.webmanifest','/icons/icon.svg','/icons/icon-192.png','/icons/icon-512.png','/icons/apple-touch-icon.png','/icons/icon-maskable-512.png','/assets/pagifarm-logo.webp','/assets/denah-asli-bogor.webp'];
const shell = [...new Set([...assets, ...staticFiles])].sort();
const swPath = 'dist/sw.js';
const template = fs.readFileSync(swPath, 'utf8');
const policy = JSON.parse(fs.readFileSync('release-policy.json','utf8'));
const pkg = JSON.parse(fs.readFileSync('package.json','utf8'));
const v=/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const versionNumber=x=>x.split('.').reduce((a,n)=>a*1000000n+BigInt(n),0n);
if(!v.test(policy.version)||!v.test(policy.minimumVersion)||versionNumber(policy.minimumVersion)>versionNumber(policy.version)||pkg.version!==policy.version||
 !Array.isArray(policy.notes)||policy.notes.length>8||!policy.notes.every(n=>typeof n==='string'&&n.trim()&&n.length<=240))throw new Error('release-policy.json tidak valid atau tidak sesuai versi package.');
const hash = createHash('sha256').update(template).update(JSON.stringify(policy));
for (const file of shell) hash.update(file).update(fs.readFileSync(path.join('dist', file)));
 // Include ALL emitted asset contents in release ID even when not pre-cached.
for (const file of fs.readdirSync('dist/assets').sort()) hash.update(file).update(fs.readFileSync(path.join('dist/assets',file)));
const revision = hash.digest('hex').slice(0, 20);
const release = {...policy,revision};
fs.writeFileSync('dist/release.json',JSON.stringify(release)+'\n');
const sw = template.replace('__PAGIFARM_RELEASE__', revision).replace('/* GENERATED_RELEASE */ null', JSON.stringify(release)).replace('/* GENERATED_ASSETS */', shell.map(JSON.stringify).join(',\n  '));
if (sw === template || sw.includes('__PAGIFARM_RELEASE__') || sw.includes('/* GENERATED_ASSETS */') || sw.includes('/* GENERATED_RELEASE */')) throw new Error('Injeksi manifest SW gagal.');
fs.writeFileSync(swPath, sw);
fs.unlinkSync(manifestPath);
console.log('PWA shell:', revision, shell.length, 'files,', shell.reduce((s,f)=>s+fs.statSync(path.join('dist',f)).size,0), 'bytes; lazy chunks on demand.');
