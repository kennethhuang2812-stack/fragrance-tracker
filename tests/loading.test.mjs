// The page must never sit on "Loading prices" for good (Ken, 25 Dec 2026).
import test from 'node:test';import assert from 'node:assert';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import {execSync} from 'node:child_process';
const {chromium}=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright');
const root=path.resolve(import.meta.dirname,'..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
let mode='ok',srv,b,url;
test.before(async()=>{srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p.endsWith('/')?p+'index.html':p);
  if(p.endsWith('data.json')){if(mode==='hang')return;if(mode==='fail'){r.writeHead(500);return r.end()}}
  fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});await new Promise(k=>srv.listen(0,'127.0.0.1',k));url=`http://127.0.0.1:${srv.address().port}/`;b=await chromium.launch()});
test.after(async()=>{await b.close();srv.closeAllConnections();srv.close()});
const open=async(hash='',o={})=>{const c=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844},...o}),p=await c.newPage();await p.addInitScript(()=>localStorage.setItem('app-tab','fragrance'));return p};
test('failed prices offer another try, which works',async()=>{mode='fail';const p=await open();await p.goto(url);await p.getByText("Couldn't load prices").waitFor({timeout:8000});mode='ok';await p.getByRole('button',{name:'Try again'}).click();await p.getByText('Prices checked').waitFor({timeout:8000});await p.context().close()});
test('a stalled connection gives up instead of loading for good',async()=>{mode='hang';const p=await open();await p.clock.install();await p.goto(url);await p.getByText('Loading prices').first().waitFor();for(let i=0;i<8;i++)await p.clock.runFor(5000);await p.getByText("Couldn't load prices").waitFor({timeout:5000});await p.context().close();mode='ok'});
test('a reader without JavaScript is told where the figures are',async()=>{const p=await open('',{javaScriptEnabled:false});await p.goto(url);assert.match(await p.content(),/The app isn't stuck/);await p.context().close()});
test('New Zealand filter shows NZ stores only',async()=>{const p=await open();await p.goto(url);await p.getByRole('button',{name:'New Zealand'}).click();assert.equal(await p.evaluate(()=>localStorage.getItem('fpt-reg')),'NZ');
  const bad=await p.evaluate(async()=>{const d=await(await fetch('data.json')).json(),nz=new Set(Object.values(d.retailers).filter(r=>r.country==='NZ').map(r=>r.name));return[...new Set(App.MODS.fragrance.deals().map(x=>x.t.at))].filter(n=>n&&!nz.has(n))});assert.deepEqual(bad,[]);await p.context().close()});
