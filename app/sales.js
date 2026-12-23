/* Sales: brand sales in NZ with your brands first, what's coming up, and offers at the fragrance stores.
   Reads sales/data.json, which is refreshed on its own schedule. */
(()=>{
const {$,esc,ls,jget,okUrl,P,render}=App;
const TZ='Pacific/Auckland';
const now=()=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date());
const fmt=(iso,o={weekday:'short',day:'numeric',month:'short'})=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-NZ',{...o,timeZone:'UTC'});
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
let D={sales:[],events:[],favourites:[],similar:[],alsoCheck:[]},loaded=false;
const SECS=[['live','On now'],['soon','Coming up'],['frag','Fragrance stores']];
let sec=SECS.some(x=>x[0]===ls('sr-sec'))?ls('sr-sec'):'live',filt=ls('sr-only')==='1'?'mine':ls('sr-gym')==='1'?'gym':'all';

const lists=()=>{const a=jget('sr-fav',[]),b=jget('sr-sim',[]);return{fav:a.length?a:D.favourites||[],sim:b.length?b:D.similar||[]}};
const status=(s,t)=>s.end&&s.end<t?'ended':s.start&&s.start>t?'soon':'live';
/* Favourites first, then similar brands, then the size of the discount, with a lift for the big events. */
function score(s,t,L){const b=(s.brands||[]).map(norm),fav=L.fav.filter(x=>b.includes(norm(x))).length,sim=L.sim.filter(x=>b.includes(norm(x))).length,st=status(s,t);
  let sc=(fav?100+(fav-1)*40:0)+Math.min(sim,3)*25+(s.maxPct||0)/2;if(['Boxing Day','Black Friday','Christmas','Cyber Monday'].includes(s.event))sc+=15;if(st==='soon'&&s.start)sc+=Math.max(0,20-days(t,s.start));return{sc,fav,sim,st}}
const ranked=st=>{const t=now(),L=lists();return(D.sales||[]).map(s=>({s,r:score(s,t,L)})).filter(x=>x.r.st===st).sort((a,b)=>b.r.sc-a.r.sc)};
const inDays=n=>n===0?'today':n===1?'tomorrow':'in '+n+' days';
function when(s,st,t){if(st==='soon')return[`Starts ${s.approxStart?'about ':''}${fmt(s.start)}, ${inDays(days(t,s.start))}`,true];if(!s.end)return['No end date given',false];const n=days(t,s.end);return n<=3?['Ends '+inDays(n),true]:['Ends '+fmt(s.end),false]}
const pctBox=(n,upTo=true)=>n?`<div class="pct">${upTo?'<small>up to</small>':''}${n}%</div>`:'';
/* Titles are often just "Up to 50% off" or "Sale", which the big number already says. */
function saleRow({s,r}){const t=now(),L=lists(),F=new Set(L.fav.map(norm)),M=new Set(L.sim.map(norm)),rk=x=>F.has(norm(x))?0:M.has(norm(x))?1:2;const[w,soon]=when(s,r.st,t),u=okUrl(s.url);
  const br=(s.brands||[]).slice().sort((a,b)=>rk(a)-rk(b)),more=br.length-6,one=br.length===1&&norm(s.store).startsWith(norm(br[0]));
  return`<article class="sale"><div class="r"><div class="w"><h3>${esc(s.store.replace(/ NZ$/,''))}</h3><div class="d">${esc(s.title)}. ${esc(s.discount)}</div></div>${pctBox(s.maxPct)}</div>
  ${one?'':`<div class="br">${br.slice(0,6).map(x=>F.has(norm(x))?`<b>${esc(x)}</b>`:esc(x)).join(', ')}${more>0?` and ${more} more`:''}</div>`}
  ${s.notes||(s.categories||[]).length?`<details><summary>Details</summary>${(s.categories||[]).length?`<p>${esc(s.categories.join(', '))}</p>`:''}${s.notes?`<p>${esc(s.notes)}</p>`:''}<p>Checked ${esc(fmt(s.checked,{day:'numeric',month:'short'}))}</p></details>`:''}
  <div class="ft"><span${soon?' class="soon"':''}>${esc(w)}</span>${u?`<a class="go" href="${esc(u)}" target="_blank" rel="noopener">Shop</a>`:''}</div></article>`}
function nextEvent(){const t=now(),e=(D.events||[]).filter(e=>e.end>=t).sort((a,b)=>a.start.localeCompare(b.start)),n=e.find(x=>x.start>t)||e[0];return n?{e:n,n:days(t,n.start)}:null}
function band(){const x=nextEvent();if(!x||x.n>45)return'';const mine=ranked('live').filter(y=>y.r.fav).length;
  return`<div class="day">${x.n>0?`<div class="d">${x.n}</div>`:''}<div class="t"><b>${x.n>0?`day${x.n===1?'':'s'} to ${esc(x.e.name)}`:esc(x.e.name)+' is on'}</b><span>${esc(fmt(x.e.start,{weekday:'long',day:'numeric',month:'long'}))}. ${mine?`${mine} sales with your brands have already started.`:esc(x.e.note||'')}</span></div></div>`}
function offerRow(o){const ends=o.ends?'Ends '+App.fmtD(o.ends):'';return`<article class="sale"><div class="r"><div class="w"><h3>${esc(o.store)}</h3><div class="d">${esc(o.title)}</div></div>${pctBox(o.pct)}</div>${o.detail?`<div class="br">${esc(o.detail)}</div>`:''}
  <div class="ft">${o.code?`<button type="button" class="code" data-code="${esc(o.code)}">${esc(o.code)}<span class="c">Copy</span></button>`:`<span>${esc(ends||o.yours)}</span>`}${o.url?`<a class="go" href="${esc(o.url)}" target="_blank" rel="noopener">Shop</a>`:''}</div></article>`}
function calendar(){const t=now();return`<div class="sech"><h2>Sale dates to wait for</h2></div><div class="group">${(D.events||[]).filter(e=>e.end>=t).map(e=>{const n=days(t,e.start);return`<div class="row"><div class="main"><div class="t">${esc(e.name)}</div><div class="s">${e.approx?'About ':''}${esc(e.start!==e.end?fmt(e.start)+' to '+fmt(e.end):fmt(e.start,{weekday:'long',day:'numeric',month:'long'}))}</div></div><div class="end s">${n>0?n+' days':'On now'}</div></div>`}).join('')}</div>`}
function home(){let body;
  if(sec==='frag'){const o=App.MODS.fragrance.offers();body=o.length?o.map(offerRow).join(''):App.empty('No offers right now','Nothing on at the fragrance stores you track.')}
  else if(!loaded)body=App.empty('Loading sales','One moment.');
  else{let xs=ranked(sec);const all=xs.length;if(sec==='live'){if(filt==='mine')xs=xs.filter(x=>x.r.fav||x.r.sim);if(filt==='gym')xs=xs.filter(x=>x.s.gym)}
    body=band()+(sec==='live'?App.chips('sf',[['all','All '+all],['mine','My brands'],['gym','Gym gear']],filt):'')+(xs.length?xs.map(saleRow).join(''):App.empty(sec==='soon'?'Nothing announced yet':'No sales here',sec==='soon'?'New sales show up here once a store gives a start date.':'Try All, or change your brands in Settings.'));
    if(sec==='soon')body+=calendar();
    if(sec==='live'&&filt==='gym'&&(D.gymTips||[]).length)body+=`<div class="sech"><h2>Tees that stay down on pull-ups</h2></div>${D.gymTips.map(x=>`<p class="note">${esc(x)}</p>`).join('')}`;
    const ac=(D.alsoCheck||[]).filter(a=>okUrl(a.url));if(sec==='live'&&filt!=='gym'&&ac.length)body+=App.acc('also','Stores to check yourself',`<p class="note" style="margin:0 0 8px">Their sites can't be read automatically.</p><div class="group">${ac.map(a=>`<a class="row" href="${esc(a.url)}" target="_blank" rel="noopener"><div class="main"><div class="t">${esc(a.store)}</div><div class="s">${esc(a.brands.join(', '))}</div></div>${App.CHEV}</a>`).join('')}</div>`)}
  return App.wrap(App.head('Sales',App.off()||(D.updated?'Checked '+esc(fmt(D.updated,{day:'numeric',month:'short'})):''))+App.seg('ss',SECS,sec)+body)}

App.on('sales','click',e=>{let b=e.target.closest('[data-ss]');if(b){sec=b.dataset.ss;ls('sr-sec',sec);render();scrollTo(0,0);return}
  b=e.target.closest('[data-sf]');if(b){filt=b.dataset.sf;ls('sr-only',filt==='mine'?'1':'0');ls('sr-gym',filt==='gym'?'1':'0');render()}});
App.SHEETS.brands=()=>{const L=lists();return`<h2>My brands</h2><p class="note" style="margin:0 0 16px">One per line. Favourites come first in Sales, then the ones you also like. Saved on this phone.</p>
  <label class="sf"><span>Favourites</span><textarea id="b-fav">${esc(L.fav.join('\n'))}</textarea></label><label class="sf"><span>Also like</span><textarea id="b-sim">${esc(L.sim.join('\n'))}</textarea></label>
  <button type="button" class="btn" id="b-save">Save brands</button><button type="button" class="btn line" id="b-reset">Go back to the usual list</button>`};
document.addEventListener('click',e=>{const s=e.target.closest('#b-save'),r=e.target.closest('#b-reset');if(!s&&!r)return;const p=v=>v.split(/\n|,/).map(x=>x.trim()).filter(Boolean);
  if(s){ls('sr-fav',JSON.stringify(p($('#b-fav').value)));ls('sr-sim',JSON.stringify(p($('#b-sim').value)))}else{ls('sr-fav','[]');ls('sr-sim','[]')}
  $('dialog.sheet').close();render();App.toast(s?'Brands saved':'Brands reset')});
App.source('sales/data.json',null,d=>{if(d&&Array.isArray(d.sales)){D=d;loaded=true}});
App.MODS.sales={home,ready:()=>loaded,band,top:n=>ranked('live').filter(x=>x.r.fav||x.r.sim).slice(0,n).map(saleRow).join(''),checked:()=>D.updated,
  about:()=>'<p class="note"><b>Sales.</b> Stores in New Zealand, or that ship there. Yours come first, then the biggest discounts. Dates are New Zealand time.</p>',
  search(q){const f=norm(q);return f?ranked('live').concat(ranked('soon')).filter(({s})=>norm(s.store+s.brands.join('')+(s.categories||[]).join('')).includes(f)).map(saleRow):[]}};
})();
