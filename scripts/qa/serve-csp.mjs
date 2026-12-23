// Local static SPA server for testing with the same CSP as netlify.toml.
// No credentials, database, API, public binding, or external deployment.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const config=fs.readFileSync('netlify.toml','utf8');
const csp=config.match(/^\s*Content-Security-Policy = "([^"]+)"/m)?.[1];
if(!csp)throw new Error('CSP tidak ditemukan.');
const root=path.resolve('dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
http.createServer((req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=path.resolve(root,'.'+pathname);
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Cache-Control':pathname==='/sw.js'?'no-cache, no-store, must-revalidate':'public, max-age=0'});
  if(req.method==='HEAD'){res.end();return;}
  fs.createReadStream(file).pipe(res);
}).listen(Number(process.env.PF_QA_PORT||4173),'127.0.0.1',()=>console.log('QA localhost CSP server ready'));
