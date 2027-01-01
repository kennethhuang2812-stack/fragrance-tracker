/* Sales: brand sales in NZ with your brands first, what's coming up, and offers at the fragrance stores.
   Reads sales/data.json, which is refreshed on its own schedule, and sales/overseas/data.json (Travel: Melbourne and Japan), which is only updated by hand. */
(()=>{
const {$,esc,ls,jget,okUrl,P,render}=App;
const TZ='Pacific/Auckland';
const now=()=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date());
const fmt=(iso,o={weekday:'short',day:'numeric',month:'short'})=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-NZ',{...o,timeZone:'UTC'});
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
let D={sales:[],events:[],favourites:[],similar:[],alsoCheck:[]},loaded=false;
const SECS=[['live','On now'],['soon','Coming up'],['frag','Fragrance'],['away','Travel']];
let O={places:[],sales:[]},place=ls('sr-place');
let sec=SECS.some(x=>x[0]===ls('sr-sec'))?ls('sr-sec'):'live',filt=ls('sr-only')==='1'?'mine':ls('sr-gym')==='1'?'gym':'all';

const lists=()=>{const a=jget('sr-fav',[]),b=jget('sr-sim',[]);return{fav:a.length?a:D.favourites||[],sim:b.length?b:D.similar||[]}};
const status=(s,t)=>s.end&&s.end<t?'ended':s.start&&s.start>t?'soon':'live';
/* Favourites first, then similar brands, then the size of the discount, with a lift for the big events. */
function score(s,t,L){const b=(s.brands||[]).map(norm),fav=L.fav.filter(x=>b.includes(norm(x))).length,sim=L.sim.filter(x=>b.includes(norm(x))).length,st=status(s,t);
  let sc=(fav?100+(fav-1)*40:0)+Math.min(sim,3)*25+(s.maxPct||0)/2;if(['Boxing Day','Black Friday','Christmas','Cyber Monday'].includes(s.event))sc+=15;if(st==='soon'&&s.start)sc+=Math.max(0,20-days(t,s.start));return{sc,fav,sim,st}}
const ranked=(st,from=D.sales)=>{const t=now(),L=lists();return(from||[]).map(s=>({s,r:score(s,t,L)})).filter(x=>x.r.st===st).sort((a,b)=>b.r.sc-a.r.sc)};
const inDays=n=>n===0?'today':n===1?'tomorrow':'in '+n+' days';
function when(s,st,t){if(st==='soon'&&s.place&&s.end)return[`${fmt(s.start)} to ${fmt(s.end)}`,true];if(st==='soon')return[`Starts ${s.approxStart?'about ':''}${fmt(s.start)}, ${inDays(days(t,s.start))}`,true];if(!s.end)return['No end date given',false];const n=days(t,s.end);return n<=3?['Ends '+inDays(n),true]:['Ends '+fmt(s.end),false]}
/* One line per sale: who, which of your brands, how much. The rest opens in a sheet. */
const brandsOf=s=>{const L=lists(),F=new Set(L.fav.map(norm)),M=new Set(L.sim.map(norm)),rk=x=>F.has(norm(x))?0:M.has(norm(x))?1:2,br=(s.brands||[]).slice().sort((a,b)=>rk(a)-rk(b));
  return{br,F,one:br.length===1&&norm(s.store).startsWith(norm(br[0]))}};
const pctBox=(n,b='')=>`<div class="end">${n?`<div class="pct"><small>up to</small>${n}%</div>`:''}${b}</div>`;
function saleRow({s,r}){const t=now(),{br,F,one}=brandsOf(s),[w,soon]=when(s,r.st,t),more=br.length-3;
  return`<button type="button" class="row sale" data-sale="${esc(s.id)}"><span class="main"><span class="t">${esc(s.store.replace(/ NZ$/,''))}</span><span class="s">${one||!br.length?esc(s.title):br.slice(0,3).map(x=>F.has(norm(x))?`<b>${esc(x)}</b>`:esc(x)).join(', ')+(more>0?` +${more}`:'')}</span>${s.where?`<span class="s">${esc(s.where)}</span>`:''}${s.end||r.st==='soon'?`<span class="s${soon?' soon':''}">${esc(w)}</span>`:''}</span>${pctBox(s.maxPct)}${App.CHEV}</button>`}
const rows=xs=>`<div class="group">${xs.map(saleRow).join('')}</div>`;
let picked=null;
App.SHEETS.sale=()=>{const s=picked,t=now(),st=status(s,t),{br,F,one}=brandsOf(s),[w,soon]=when(s,st,t),u=okUrl(s.url);
  return`<h2>${esc(s.store.replace(/ NZ$/,''))}</h2><p class="sub">${esc(s.title)}. ${esc(s.discount)}</p>
  <div class="facts"><div><span>When</span><b${soon?' class="soon"':''}>${esc(w)}</b></div>${s.where?`<div><span>Where</span><b>${esc(s.where)}</b></div>`:''}${one||!br.length?'':`<div><span>Brands</span><b>${br.map(x=>F.has(norm(x))?esc(x):`<i>${esc(x)}</i>`).join(', ')}</b></div>`}${(s.categories||[]).length?`<div><span>What's in it</span><b><i>${esc(s.categories.join(', '))}</i></b></div>`:''}${s.notes?`<div><span>${s.place?'Good to know':'Seen in the sale'}</span><b><i>${esc(s.notes)}</i></b></div>`:''}</div>
  ${u?`<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${s.place?'See the details':`Shop at ${esc(s.store.replace(/ NZ$/,''))}`}</a>`:''}<button type="button" class="btn line" data-close>Close</button><p class="fine" style="text-align:center">Checked ${esc(fmt(s.checked,{day:'numeric',month:'short'}))}</p>`};
function nextEvent(){const t=now(),e=(D.events||[]).filter(e=>e.end>=t).sort((a,b)=>a.start.localeCompare(b.start)),n=e.find(x=>x.start>t)||e[0];return n?{e:n,n:days(t,n.start)}:null}
/* The next big sale on a week of days, so "3 days" is something you can see. */
function band(link){const x=nextEvent();if(!x||x.n>45)return'';const t=now(),mine=ranked('live').filter(y=>y.r.fav).length,evs=(D.events||[]).filter(e=>e.end>=t&&!/christmas/i.test(e.name));
  const add=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10),start=x.n>6?add(x.e.start,-6):t;
  const strip=Array.from({length:7},(_,i)=>{const d=add(start,i),on=evs.find(e=>d>=e.start&&d<=e.end);return`<span class="${d===t?'now ':''}${on?d===x.e.start||(x.n===0&&d===t)?'big':'on':''}"><small>${fmt(d,{weekday:'narrow'})}</small><b>${+d.slice(8)}</b></span>`}).join('');
  const tag=link?'button type="button" data-go="sales"':'section';
  return`<${tag} class="card event"><span class="h">${x.n>0?`${esc(x.e.name)} ${x.n===1?'is tomorrow':`in ${x.n} days`}`:esc(x.e.name)+' is on'}</span><span class="d">${mine?`${mine} sales with your brands have already started.`:esc(x.e.note||fmt(x.e.start,{weekday:'long',day:'numeric',month:'long'}))}</span><span class="strip" aria-hidden="true">${strip}</span></${link?'button':'section'}>`}
function offerRow(o){return`<div class="row offer"><div class="main"><div class="t">${esc(o.store)}</div><div class="s">${esc(o.detail||o.title)}</div><div class="s">${esc([o.ends?'Ends '+App.fmtD(o.ends):'',o.yours].filter(Boolean).join('. '))}</div><div class="do">${o.url?`<a class="go" href="${esc(o.url)}" target="_blank" rel="noopener">Shop</a>`:''}${o.code?`<button type="button" class="code" data-code="${esc(o.code)}">${esc(o.code)}<span class="c">Copy</span></button>`:''}</div></div>${pctBox(o.pct)}</div>`}
function calendar(){const t=now();return`<div class="sech"><h2>Sale dates to wait for</h2></div><div class="group">${(D.events||[]).filter(e=>e.end>=t).map(e=>{const n=days(t,e.start);return`<div class="row"><div class="main"><div class="t">${esc(e.name)}</div><div class="s">${e.approx?'About ':''}${esc(e.start!==e.end?fmt(e.start)+' to '+fmt(e.end):fmt(e.start,{weekday:'long',day:'numeric',month:'long'}))}</div></div><div class="end s">${n>0?n+' days':'On now'}</div></div>`}).join('')}</div>`}
/* Yours first under their own heading; everything else after. */
function groups(xs){const a=xs.filter(x=>x.r.fav),b=xs.filter(x=>!x.r.fav);if(!a.length||!b.length||sec!=='live')return rows(xs);
  return`<div class="sech"><h2>With your brands</h2><span class="s">${a.length}</span></div>${rows(a)}<div class="sech"><h2>Everything else</h2><span class="s">${b.length}</span></div>${rows(b)}`}
/* Travel: one place at a time, what's on now and then what starts later. */
function away(){const ps=O.places||[],pl=ps.find(p=>p.id===place)||ps[0];if(!pl)return App.empty('Loading sales','One moment.');
  const at=(O.sales||[]).filter(s=>s.place===pl.id),live=ranked('live',at),soon=ranked('soon',at).sort((a,b)=>a.s.start.localeCompare(b.s.start)||b.r.sc-a.r.sc);
  const part=(n,xs)=>xs.length?`<div class="sech"><h2>${n}</h2><span class="s">${xs.length}</span></div>${rows(xs)}`:'';
  return App.chips('sp',ps.map(p=>[p.id,p.name]),pl.id)+(part('On now',live)+part('Starts later',soon)||App.empty('No sales listed','The ones found here have finished.'))+(pl.note?`<div class="sech"><h2>Getting the tax back</h2></div><p class="note">${esc(pl.note)}</p>`:'')}
/* Melbourne and Japan are rechecked on different days, so Travel shows the date for the place on screen. */
const checkedOn=()=>{if(sec!=='away')return D.updated;const ps=O.places||[],pl=ps.find(p=>p.id===place)||ps[0];return pl?(O.sales||[]).filter(s=>s.place===pl.id).map(s=>s.checked).sort().pop():''};
function home(){let body;
  if(sec==='frag'){const o=App.MODS.fragrance.offers();body=o.length?`<div class="group">${o.map(offerRow).join('')}</div>`:App.empty('No offers right now','Nothing on at the fragrance stores you track.')}
  else if(sec==='away')body=away();
  else if(!loaded)body=App.empty('Loading sales','One moment.');
  else{let xs=ranked(sec);const all=xs.length;if(sec==='live'){if(filt==='mine')xs=xs.filter(x=>x.r.fav||x.r.sim);if(filt==='gym')xs=xs.filter(x=>x.s.gym)}
    body=band()+(sec==='live'?App.chips('sf',[['all','All '+all],['mine','My brands'],['gym','Gym gear']],filt):'')+(xs.length?groups(xs):App.empty(sec==='soon'?'Nothing announced yet':'No sales here',sec==='soon'?'New sales show up here once a store gives a start date.':'Try All, or change your brands in Settings.'));
    if(sec==='soon')body+=calendar();
    if(sec==='live'&&filt==='gym'&&(D.gymTips||[]).length)body+=`<div class="sech"><h2>Tees that stay down on pull-ups</h2></div>${D.gymTips.map(x=>`<p class="note">${esc(x)}</p>`).join('')}`;
    const ac=(D.alsoCheck||[]).filter(a=>okUrl(a.url));if(sec==='live'&&filt!=='gym'&&ac.length)body+=App.acc('also','Stores to check yourself',`<p class="note" style="margin:0 0 8px">Their sites can't be read automatically.</p><div class="group">${ac.map(a=>`<a class="row" href="${esc(a.url)}" target="_blank" rel="noopener"><div class="main"><div class="t">${esc(a.store)}</div><div class="s">${esc(a.brands.join(', '))}</div></div>${App.CHEV}</a>`).join('')}</div>`)}
  return App.wrap(App.head('Sales',App.off()||(checkedOn()?'Checked '+esc(fmt(checkedOn(),{day:'numeric',month:'short'})):''))+App.seg('ss',SECS,sec)+body)}

document.addEventListener('click',e=>{const b=e.target.closest('[data-sale]');if(!b)return;picked=(D.sales||[]).concat(O.sales||[]).find(s=>s.id===b.dataset.sale);if(picked)App.sheet('sale')});
App.on('sales','click',e=>{let b=e.target.closest('[data-ss]');if(b){sec=b.dataset.ss;ls('sr-sec',sec);render();scrollTo(0,0);return}
  b=e.target.closest('[data-sp]');if(b){place=b.dataset.sp;ls('sr-place',place);render();return}
  b=e.target.closest('[data-sf]');if(b){filt=b.dataset.sf;ls('sr-only',filt==='mine'?'1':'0');ls('sr-gym',filt==='gym'?'1':'0');render()}});
App.SHEETS.brands=()=>{const L=lists();return`<h2>My brands</h2><p class="note" style="margin:0 0 16px">One per line. Favourites come first in Sales, then the ones you also like. Saved on this phone.</p>
  <label class="sf"><span>Favourites</span><textarea id="b-fav">${esc(L.fav.join('\n'))}</textarea></label><label class="sf"><span>Also like</span><textarea id="b-sim">${esc(L.sim.join('\n'))}</textarea></label>
  <button type="button" class="btn" id="b-save">Save brands</button><button type="button" class="btn line" id="b-reset">Go back to the usual list</button>`};
document.addEventListener('click',e=>{const s=e.target.closest('#b-save'),r=e.target.closest('#b-reset');if(!s&&!r)return;const p=v=>v.split(/\n|,/).map(x=>x.trim()).filter(Boolean);
  if(s){ls('sr-fav',JSON.stringify(p($('#b-fav').value)));ls('sr-sim',JSON.stringify(p($('#b-sim').value)))}else{ls('sr-fav','[]');ls('sr-sim','[]')}
  $('dialog.sheet').close();render();App.toast(s?'Brands saved':'Brands reset')});
App.source('sales/data.json',null,d=>{if(d&&Array.isArray(d.sales)){D=d;loaded=true}});
App.source('sales/overseas/data.json',null,d=>{if(d&&Array.isArray(d.sales)&&Array.isArray(d.places))O=d});
App.MODS.sales={home,ready:()=>loaded,band,top:n=>ranked('live').filter(x=>x.r.fav||x.r.sim).slice(0,n),rows,checked:()=>D.updated,
  about:()=>'<p class="note"><b>Sales.</b> Stores in New Zealand, or that ship there. Yours come first, then the biggest discounts. Dates are New Zealand time. Travel has sales in Melbourne and Japan, checked on the date shown at the top.</p>',
  search(q){const f=norm(q);return f?ranked('live').concat(ranked('soon'),ranked('live',O.sales),ranked('soon',O.sales)).filter(({s})=>norm(s.store+(s.where||'')+s.brands.join('')+(s.categories||[]).join('')).includes(f)):[]}};
})();
